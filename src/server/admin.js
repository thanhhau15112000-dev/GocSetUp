import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import * as XLSX from 'xlsx';
import { readPaymentOrders } from './payments.js';
import { hasActiveAdminSession } from './auth.js';
import { deleteCatalogRecord, getCatalogRecord, getSupabase, listCatalogRecords, saveCatalogRecord } from './supabase.js';

const listCollections = new Set(['categories', 'products', 'sales']);
// Payment idempotency state and sales/review counters: written only by the IPN handler or the review flow,
// never by admin product edits (a product form round-trip must not reset or inflate them).
const protectedProductFields = ['processedPaymentInvoices', 'sold', 'reviews'];

function isValidReview(review) {
  return isPlainObject(review)
    && typeof review.id === 'string' && review.id.length > 0
    && typeof review.author === 'string' && review.author.trim().length > 0 && review.author.length <= 80
    && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5
    && typeof review.comment === 'string' && review.comment.length <= 1000
    && typeof review.createdAt === 'string' && Number.isFinite(Date.parse(review.createdAt));
}

class AdminError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, payload) {
  const contents = Buffer.from(JSON.stringify(payload));
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Length': contents.byteLength,
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(contents);
}

function digest(value) {
  return createHash('sha256').update(value).digest();
}

// The single admin account comes from .env and is checked on every request (HTTP Basic username/email:password).
function isAuthorized(request) {
  if (hasActiveAdminSession(request)) return true;
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();
  if ((!username && !email) || !password || password === 'replace_with_admin_password') {
    throw new AdminError(503, 'Chưa cấu hình ADMIN_USERNAME (hoặc ADMIN_EMAIL) và ADMIN_PASSWORD. Thêm vào .env rồi khởi động lại máy chủ.');
  }
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/.exec(request.headers.authorization || '');
  if (!match) return false;
  const credentials = Buffer.from(match[1], 'base64').toString('utf8');
  const separator = credentials.indexOf(':');
  if (separator < 0) return false;
  const loginId = credentials.slice(0, separator).trim().toLowerCase();
  const usernameMatches = username ? timingSafeEqual(digest(loginId), digest(username)) : false;
  const emailMatches = email ? timingSafeEqual(digest(loginId), digest(email)) : false;
  const passwordMatches = timingSafeEqual(digest(credentials.slice(separator + 1)), digest(password));
  return (usernameMatches || emailMatches) && passwordMatches;
}

export function isAuthorizedAdminRequest(request) {
  try {
    return isAuthorized(request);
  } catch {
    return false;
  }
}

async function readJsonBody(request, limit = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.byteLength;
    if (size > limit) throw new AdminError(413, 'Dữ liệu gửi lên quá lớn.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AdminError(400, 'JSON không hợp lệ.');
  }
}

async function database(path, method = 'GET', body = undefined) {
  const [collection, id] = path.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
  if (!listCollections.has(collection)) throw new AdminError(404, 'Collection không tồn tại.');
  try {
    if (method === 'GET') {
      if (id === undefined) return await listCatalogRecords(collection);
      const record = await getCatalogRecord(collection, id);
      if (!record) throw new AdminError(404, 'Không tìm thấy bản ghi.');
      return record;
    }
    if (method === 'POST') {
      const records = await listCatalogRecords(collection);
      return await saveCatalogRecord(collection, body, { position: records.length, insert: true });
    }
    if (method === 'PUT') {
      const records = await listCatalogRecords(collection);
      const position = Math.max(0, records.findIndex((record) => record.id === id));
      await saveCatalogRecord(collection, body, { position });
      return body;
    }
    if (method === 'DELETE') {
      await deleteCatalogRecord(collection, id);
      return { ok: true };
    }
    throw new AdminError(405, 'Thao tác không được hỗ trợ.');
  } catch (error) {
    if (error instanceof AdminError) throw error;
    if (error?.code === '23505') throw new AdminError(409, 'id hoặc slug đã tồn tại.');
    if (error?.code === '23503') throw new AdminError(409, 'Không thể xóa bản ghi đang được tham chiếu.');
    if (error?.code === 'PGRST116') throw new AdminError(404, 'Không tìm thấy bản ghi.');
    throw new AdminError(503, 'Không thể đọc hoặc cập nhật dữ liệu Supabase. Kiểm tra kết nối và schema.');
  }
}

const imageLimit = 5 * 1024 * 1024;

async function readProductImage(request) {
  const contentType = String(request.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) throw new AdminError(400, 'Chỉ nhận ảnh JPG, PNG hoặc WebP.');
  const declaredLength = Number(request.headers['content-length']);
  if (Number.isFinite(declaredLength) && declaredLength > imageLimit) throw new AdminError(413, 'Ảnh cần nhỏ hơn 5 MB.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.byteLength;
    if (size > imageLimit) throw new AdminError(413, 'Ảnh cần nhỏ hơn 5 MB.');
    chunks.push(chunk);
  }
  if (size === 0) throw new AdminError(400, 'Hãy chọn một ảnh để tải lên.');
  const image = Buffer.concat(chunks, size);
  const valid = contentType === 'image/png'
    ? image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    : contentType === 'image/jpeg'
      ? image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
      : image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw new AdminError(400, 'Không đọc được ảnh này. Chọn ảnh JPG, PNG hoặc WebP.');
  return { image, contentType, ext: contentType === 'image/jpeg' ? 'jpg' : contentType.slice('image/'.length) };
}

async function uploadProductImage(request, response) {
  const { image, contentType, ext } = await readProductImage(request);
  const path = 'products/' + randomUUID() + '.' + ext;
  const { error } = await getSupabase().storage.from('product-images').upload(path, image, {
    contentType,
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw new AdminError(503, 'Không tải được ảnh lên Supabase Storage.');
  const { data } = getSupabase().storage.from('product-images').getPublicUrl(path);
  sendJson(response, 201, { path, url: data.publicUrl });
}

const workbookMimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const paidStatuses = new Set(['paid', 'paid_stock_issue']);
const dayMilliseconds = 24 * 60 * 60 * 1000;
const storeDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});

function appendWorksheet(workbook, name, headers, rows) {
  const values = rows.map((row) => row.map((value) => value ?? ''));
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...values]);
  sheet['!cols'] = headers.map((header) => ({ wch: Math.min(42, Math.max(12, String(header).length + 4)) }));
  XLSX.utils.book_append_sheet(workbook, sheet, name);
}

function sendWorkbook(response, workbook, filename) {
  const contents = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer', compression: true });
  response.writeHead(200, {
    'Cache-Control': 'no-store',
    'Content-Disposition': 'attachment; filename="' + filename + '"',
    'Content-Length': contents.byteLength,
    'Content-Type': workbookMimeType,
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(contents);
}

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(value + 'T00:00:00.000Z');
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) return null;
  return Math.floor(timestamp / dayMilliseconds);
}

function dateInStoreTimezone(date) {
  const parts = Object.fromEntries(storeDateFormatter.formatToParts(date).map((part) => [part.type, part.value]));
  return parts.year + '-' + parts.month + '-' + parts.day;
}

function parseReportRange(searchParams) {
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const firstDay = parseDateOnly(from);
  const lastDay = parseDateOnly(to);
  if (firstDay === null || lastDay === null) throw new AdminError(400, 'Chọn khoảng ngày hợp lệ.');
  if (firstDay > lastDay) throw new AdminError(400, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  if (lastDay - firstDay > 366 * 5) throw new AdminError(400, 'Khoảng thống kê tối đa là 5 năm.');
  return { from, to, firstDay, lastDay };
}

function paidOrderForReport(order, invoiceKey, range) {
  if (!isPlainObject(order) || !paidStatuses.has(order.status)) return null;
  if (order.currency !== 'VND' || !Number.isSafeInteger(order.amount) || order.amount <= 0 || typeof order.paidAt !== 'string') return null;
  const paidDate = new Date(order.paidAt);
  if (!Number.isFinite(paidDate.getTime())) return null;
  const paidDay = dateInStoreTimezone(paidDate);
  if (paidDay < range.from || paidDay > range.to) return null;

  const items = Array.isArray(order.items) ? order.items.filter((item) => isPlainObject(item)
    && typeof item.name === 'string'
    && Number.isSafeInteger(item.quantity) && item.quantity > 0
    && Number.isSafeInteger(item.unitAmount) && item.unitAmount >= 0) : [];
  return { invoice: typeof order.invoice === 'string' ? order.invoice : invoiceKey, paidAt: order.paidAt, paidDay, amount: order.amount, status: order.status, items };
}

function paymentReport(range, paymentOrders) {
  const dailyStats = new Map();
  for (let day = range.firstDay; day <= range.lastDay; day += 1) {
    const date = new Date(day * dayMilliseconds).toISOString().slice(0, 10);
    dailyStats.set(date, { orders: 0, revenue: 0, units: 0 });
  }

  const orders = Object.entries(paymentOrders)
    .map(([invoice, order]) => paidOrderForReport(order, invoice, range))
    .filter(Boolean)
    .sort((left, right) => left.paidAt.localeCompare(right.paidAt));
  const productStats = new Map();
  let revenue = 0;
  let units = 0;
  for (const order of orders) {
    const day = dailyStats.get(order.paidDay);
    if (!day) continue;
    day.orders += 1;
    day.revenue += order.amount;
    revenue += order.amount;
    for (const item of order.items) {
      const lineRevenue = item.unitAmount * item.quantity;
      if (!Number.isSafeInteger(lineRevenue)) continue;
      const itemUnits = day.units + item.quantity;
      const totalUnits = units + item.quantity;
      if (!Number.isSafeInteger(itemUnits) || !Number.isSafeInteger(totalUnits)) continue;
      day.units = itemUnits;
      units = totalUnits;
      const key = String(item.productId || item.name);
      const stats = productStats.get(key) || { productId: item.productId || '', name: item.name, units: 0, revenue: 0 };
      const nextUnits = stats.units + item.quantity;
      const nextRevenue = stats.revenue + lineRevenue;
      if (Number.isSafeInteger(nextUnits) && Number.isSafeInteger(nextRevenue)) {
        stats.units = nextUnits;
        stats.revenue = nextRevenue;
        productStats.set(key, stats);
      }
    }
  }

  return {
    from: range.from,
    to: range.to,
    summary: {
      orderCount: orders.length,
      revenue,
      units,
      averageOrderValue: orders.length ? Math.round(revenue / orders.length) : 0,
    },
    daily: [...dailyStats.entries()].map(([date, stats]) => ({
      date,
      orderCount: stats.orders,
      revenue: stats.revenue,
      units: stats.units,
    })),
    orders: orders.map((order) => ({
      invoice: order.invoice,
      paidAt: order.paidAt,
      paidDay: order.paidDay,
      status: order.status,
      amount: order.amount,
      items: order.items.map((item) => ({
        productId: item.productId || '',
        name: item.name,
        quantity: item.quantity,
        unitAmount: item.unitAmount,
      })),
    })),
    products: [...productStats.values()].sort((left, right) => right.units - left.units),
  };
}

function paymentReportWorkbook(report) {
  const workbook = XLSX.utils.book_new();
  appendWorksheet(workbook, 'Tổng quan', ['Chỉ số', 'Giá trị'], [
    ['Từ ngày', report.from],
    ['Đến ngày', report.to],
    ['Đơn đã thanh toán', report.summary.orderCount],
    ['Doanh thu (VND)', report.summary.revenue],
    ['Sản phẩm đã bán', report.summary.units],
    ['Giá trị đơn trung bình (VND)', report.summary.averageOrderValue],
    ['Cách tính', 'Dựa trên thời điểm paidAt theo múi giờ Việt Nam; gồm paid và paid_stock_issue.'],
  ]);
  appendWorksheet(workbook, 'Theo ngày', ['Ngày', 'Số đơn', 'Doanh thu (VND)', 'Số sản phẩm'],
    report.daily.map((row) => [row.date, row.orderCount, row.revenue, row.units]));
  appendWorksheet(workbook, 'Đơn hàng', ['Mã hóa đơn', 'Ngày thanh toán', 'Trạng thái', 'Tổng tiền (VND)', 'Sản phẩm'],
    report.orders.map((order) => [order.invoice, order.paidAt, order.status, order.amount,
      order.items.map((item) => item.name + ' × ' + item.quantity).join('; ')]));
  appendWorksheet(workbook, 'Sản phẩm', ['Mã sản phẩm', 'Sản phẩm', 'Số lượng', 'Doanh thu (VND)'],
    report.products.map((stats) => [stats.productId, stats.name, stats.units, stats.revenue]));
  return workbook;
}

async function buildPaymentReport(request) {
  const url = new URL(request.url, 'http://127.0.0.1');
  const range = parseReportRange(url.searchParams);
  const paymentOrders = await readPaymentOrders();
  return paymentReport(range, paymentOrders);
}

async function sendPaymentReport(request, response) {
  sendJson(response, 200, await buildPaymentReport(request));
}

async function exportPeriod(request, response) {
  const report = await buildPaymentReport(request);
  sendWorkbook(response, paymentReportWorkbook(report), 'thong-ke-thanh-toan-' + report.from + '-' + report.to + '.xlsx');
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

// Same invariants the storefront depends on (server loadCatalogData + client isValidCatalog);
// a write that breaks them would take the whole catalog offline.
function findCatalogError(categories, products) {
  const categoryIds = new Set();
  for (const category of categories) {
    if (typeof category.id !== 'string' || !category.id) return 'Danh mục cần có id.';
    if (categoryIds.has(category.id)) return 'Trùng id danh mục: ' + category.id;
    if (typeof category.name !== 'string' || !category.name.trim()) return 'Danh mục cần có tên.';
    categoryIds.add(category.id);
  }

  const productIds = new Set();
  const slugs = new Set();
  for (const product of products) {
    if (typeof product.id !== 'string' || !product.id) return 'Sản phẩm cần có id.';
    if (productIds.has(product.id)) return 'Trùng id sản phẩm: ' + product.id;
    productIds.add(product.id);
    if (typeof product.slug !== 'string' || !product.slug) return 'Sản phẩm ' + product.id + ' cần có slug.';
    if (slugs.has(product.slug)) return 'Trùng slug sản phẩm: ' + product.slug;
    slugs.add(product.slug);
    if (!categoryIds.has(product.categoryID)) return 'Sản phẩm ' + product.id + ' tham chiếu categoryID không tồn tại: ' + product.categoryID;
    if (!Number.isSafeInteger(product.stockQuantity) || product.stockQuantity < 0) return 'stockQuantity của ' + product.id + ' phải là số nguyên ≥ 0.';
    if (product.features !== undefined && (!Array.isArray(product.features)
      || product.features.some((feature) => typeof feature !== 'string' || feature.length > 240))) {
      return 'features của ' + product.id + ' phải là danh sách văn bản ngắn.';
    }
    if (product.sold !== undefined && (!Number.isSafeInteger(product.sold) || product.sold < 0)) {
      return 'sold của ' + product.id + ' phải là số nguyên ≥ 0.';
    }
    if (product.reviews !== undefined) {
      if (!Array.isArray(product.reviews) || !product.reviews.every(isValidReview)) return 'reviews của ' + product.id + ' không hợp lệ.';
      if (new Set(product.reviews.map((review) => review.id)).size !== product.reviews.length) return 'reviews của ' + product.id + ' bị trùng id.';
      // Only buyers review, so a product cannot have more reviews than units sold.
      if (product.reviews.length > (product.sold ?? 0)) return 'Số đánh giá của ' + product.id + ' không được vượt số lượt đã bán.';
    }
    const price = product.price;
    if (price !== null && !(isPlainObject(price)
      && Number.isSafeInteger(price.amount) && price.amount >= 0
      && price.currency === 'VND'
      && typeof price.sourceUrl === 'string')) {
      return 'Giá của ' + product.id + ' phải là số nguyên VND (không âm) và có link nguồn.';
    }
  }
  return null;
}

async function assertCatalogStaysValid(collection, nextItems, status = 422) {
  if (collection !== 'categories' && collection !== 'products') return;
  const [categories, products] = await Promise.all([
    collection === 'categories' ? nextItems : database('/categories'),
    collection === 'products' ? nextItems : database('/products'),
  ]);
  const error = findCatalogError(categories, products);
  if (error) throw new AdminError(status, error);
}

function withoutProtectedFields(collection, record) {
  if (collection !== 'products') return record;
  const copy = { ...record };
  for (const field of protectedProductFields) delete copy[field];
  return copy;
}

function withProtectedFields(collection, record, current) {
  if (collection !== 'products' || !current) return record;
  const copy = { ...record };
  for (const field of protectedProductFields) {
    if (current[field] !== undefined) copy[field] = current[field];
  }
  return copy;
}

async function handleList(collection, id, method, request, response) {
  const itemPath = '/' + collection + '/' + encodeURIComponent(id ?? '');

  if (method === 'GET') {
    sendJson(response, 200, await database(id === null ? '/' + collection : itemPath));
    return;
  }
  if (method === 'POST' && id === null) {
    const payload = withoutProtectedFields(collection, await readJsonBody(request));
    if (!isPlainObject(payload) || typeof payload.id !== 'string' || !payload.id.trim()) {
      throw new AdminError(400, 'Bản ghi mới cần là object JSON có id dạng chuỗi.');
    }
    // A new product starts with no sales and no reviews.
    const record = collection === 'products' ? { ...payload, sold: 0, reviews: [] } : payload;
    const items = await database('/' + collection);
    if (items.some((item) => item.id === record.id)) throw new AdminError(409, 'id đã tồn tại: ' + record.id);
    await assertCatalogStaysValid(collection, [...items, record]);
    sendJson(response, 201, await database('/' + collection, 'POST', record));
    return;
  }
  if (method === 'PUT' && id !== null) {
    const payload = await readJsonBody(request);
    if (!isPlainObject(payload) || payload.id !== id) throw new AdminError(400, 'Bản ghi cần là object JSON và giữ nguyên id.');
    const items = await database('/' + collection);
    const current = items.find((item) => item.id === id);
    if (!current) throw new AdminError(404, 'Không tìm thấy bản ghi.');
    const record = withProtectedFields(collection, withoutProtectedFields(collection, payload), current);
    await assertCatalogStaysValid(collection, items.map((item) => (item.id === id ? record : item)));
    sendJson(response, 200, await database(itemPath, 'PUT', record));
    return;
  }
  if (method === 'DELETE' && id !== null) {
    const items = await database('/' + collection);
    if (!items.some((item) => item.id === id)) throw new AdminError(404, 'Không tìm thấy bản ghi.');
    if (collection === 'categories') {
      const productCount = (await database('/products')).filter((product) => product.categoryID === id).length;
      if (productCount > 0) {
        throw new AdminError(409, 'Danh mục còn ' + productCount + ' sản phẩm. Chuyển các sản phẩm sang danh mục khác trước khi xóa.');
      }
    }
    await assertCatalogStaysValid(collection, items.filter((item) => item.id !== id), 409);
    await database(itemPath, 'DELETE');
    sendJson(response, 200, { ok: true });
    return;
  }
  throw new AdminError(405, 'Thao tác không được hỗ trợ.');
}

export async function handleAdminRequest(pathname, request, response) {
  if (pathname !== '/api/admin' && !pathname.startsWith('/api/admin/')) return false;

  try {
    if (!isAuthorized(request)) throw new AdminError(401, 'Tên đăng nhập/email hoặc mật khẩu quản trị không đúng.');

    const segments = pathname.slice('/api/admin'.length).split('/').filter(Boolean);
    if (segments[0] === 'product-image') {
      if (segments.length !== 1 || request.method !== 'POST') throw new AdminError(405, 'Thao tác không được hỗ trợ.');
      await uploadProductImage(request, response);
      return true;
    }
    if (segments[0] === 'reports') {
      if (request.method !== 'GET') throw new AdminError(405, 'Thao tác không được hỗ trợ.');
      if (segments.length !== 2 || segments[1] !== 'payments') throw new AdminError(404, 'Không tìm thấy báo cáo.');
      await sendPaymentReport(request, response);
      return true;
    }
    if (segments[0] === 'export') {
      if (request.method !== 'GET') throw new AdminError(405, 'Thao tác không được hỗ trợ.');
      if (segments.length !== 2 || segments[1] !== 'period') throw new AdminError(404, 'Không tìm thấy báo cáo.');
      await exportPeriod(request, response);
      return true;
    }
    if (segments.length === 0 || (segments.length === 1 && segments[0] === 'collections')) {
      if (request.method !== 'GET') throw new AdminError(405, 'Thao tác không được hỗ trợ.');
      sendJson(response, 200, { collections: [...listCollections].map((name) => ({ name, type: 'list' })) });
      return true;
    }

    if (segments.length > 2) throw new AdminError(404, 'Không tìm thấy bản ghi.');
    const [collection, rawId] = segments;
    let id = null;
    if (rawId !== undefined) {
      try {
        id = decodeURIComponent(rawId);
      } catch {
        throw new AdminError(400, 'id không hợp lệ.');
      }
    }

    if (listCollections.has(collection)) await handleList(collection, id, request.method, request, response);
    else throw new AdminError(404, 'Collection không tồn tại.');
    return true;
  } catch (error) {
    const status = error instanceof AdminError ? error.status : 500;
    const message = error instanceof AdminError ? error.message : 'Không xử lý được yêu cầu quản trị.';
    if (!response.headersSent) sendJson(response, status, { error: message });
    else response.destroy();
    return true;
  }
}
