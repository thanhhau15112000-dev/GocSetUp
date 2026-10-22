import { createHash, timingSafeEqual } from 'node:crypto';

const databaseApiRoot = 'http://127.0.0.1:3001';
const listCollections = new Set(['categories', 'products', 'sales']);
const objectCollections = new Set(['exchangeRates']);
// Payment idempotency state: written only by the IPN handler, never by admin edits.
const protectedProductFields = ['processedPaymentInvoices'];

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

// The single admin account comes from .env and is checked on every request (HTTP Basic email:password).
function isAuthorized(request) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!email || !password || password === 'replace_with_admin_password') {
    throw new AdminError(503, 'Chưa cấu hình ADMIN_EMAIL và ADMIN_PASSWORD. Thêm vào .env rồi khởi động lại máy chủ.');
  }
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/.exec(request.headers.authorization || '');
  if (!match) return false;
  const credentials = Buffer.from(match[1], 'base64').toString('utf8');
  const separator = credentials.indexOf(':');
  if (separator < 0) return false;
  const emailMatches = timingSafeEqual(digest(credentials.slice(0, separator).trim().toLowerCase()), digest(email));
  const passwordMatches = timingSafeEqual(digest(credentials.slice(separator + 1)), digest(password));
  return emailMatches && passwordMatches;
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
  let result;
  try {
    result = await fetch(databaseApiRoot + path, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AdminError(503, 'Không kết nối được JSON Server. Chạy npm run db rồi thử lại.');
  }
  if (result.status === 404) throw new AdminError(404, 'Không tìm thấy bản ghi.');
  if (!result.ok) throw new AdminError(502, 'JSON Server từ chối thao tác.');
  return result.json();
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
    const price = product.price;
    if (price !== null && !(isPlainObject(price)
      && Number.isFinite(price.amount) && price.amount >= 0
      && typeof price.currency === 'string'
      && typeof price.sourceUrl === 'string')) {
      return 'price của ' + product.id + ' phải là null hoặc có amount ≥ 0, currency và sourceUrl.';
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
    const record = withoutProtectedFields(collection, await readJsonBody(request));
    if (!isPlainObject(record) || typeof record.id !== 'string' || !record.id.trim()) {
      throw new AdminError(400, 'Bản ghi mới cần là object JSON có id dạng chuỗi.');
    }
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
    await assertCatalogStaysValid(collection, items.filter((item) => item.id !== id), 409);
    await database(itemPath, 'DELETE');
    sendJson(response, 200, { ok: true });
    return;
  }
  throw new AdminError(405, 'Thao tác không được hỗ trợ.');
}

async function handleObject(collection, id, method, request, response) {
  if (id !== null) throw new AdminError(404, 'Không tìm thấy bản ghi.');
  if (method === 'GET') {
    sendJson(response, 200, await database('/' + collection));
    return;
  }
  if (method === 'PUT') {
    const payload = await readJsonBody(request);
    if (!isPlainObject(payload)) throw new AdminError(400, 'Dữ liệu cần là object JSON.');
    sendJson(response, 200, await database('/' + collection, 'PUT', payload));
    return;
  }
  throw new AdminError(405, 'Thao tác không được hỗ trợ.');
}

export async function handleAdminRequest(pathname, request, response) {
  if (pathname !== '/api/admin' && !pathname.startsWith('/api/admin/')) return false;

  try {
    if (!isAuthorized(request)) throw new AdminError(401, 'Email hoặc mật khẩu quản trị không đúng.');

    const segments = pathname.slice('/api/admin'.length).split('/').filter(Boolean);
    if (segments.length === 0 || (segments.length === 1 && segments[0] === 'collections')) {
      if (request.method !== 'GET') throw new AdminError(405, 'Thao tác không được hỗ trợ.');
      sendJson(response, 200, {
        collections: [
          ...[...listCollections].map((name) => ({ name, type: 'list' })),
          ...[...objectCollections].map((name) => ({ name, type: 'object' })),
        ],
      });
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
    else if (objectCollections.has(collection)) await handleObject(collection, id, request.method, request, response);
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
