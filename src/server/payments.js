import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getActiveUserSession } from './auth.js';
import { createAccountReturnRequest, getAccount, getDefaultDeliveryAddress, getPaymentOrder as fetchPaymentOrder, getSupabase, listAccountPaymentOrders, listAccountReturnRequests, listCatalogRecords, listGhnTrackingEvents, listLegacyPurchaseHistory, listPaymentOrders, saveDefaultDeliveryAddress, savePaymentOrder } from './supabase.js';
import { estimateGhnParcel, getGhnProvinces, getGhnWards, normalizeGhnId, previewGhnShipment, GhnError } from './ghn.js';
import { quoteCoupon, resolveCoupon } from './sales.js';
import { publicReview, reviewAccountKey, saveAccountReview } from './reviews.js';
const reviewableStatuses = ['paid', 'paid_stock_issue'];
const checkoutEndpoint = 'https://pay-sandbox.sepay.vn/v1/checkout/init';
const demoProductImageIds = new Map([
  ['demo-mechanical-keyboard', 'prod-silentkey-ts01'],
]);
const signedFields = [
  'order_amount',
  'merchant',
  'currency',
  'operation',
  'order_description',
  'order_invoice_number',
  'customer_id',
  'payment_method',
  'success_url',
  'error_url',
  'cancel_url',
];

let paymentQueue = Promise.resolve();

class PaymentError extends Error {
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

async function readJsonBody(request, limit = 64 * 1024) {
  const contentType = request.headers['content-type'] || '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw new PaymentError(415, 'Yêu cầu cần gửi JSON.');
  }

  const declaredLength = Number(request.headers['content-length']);
  if (Number.isFinite(declaredLength) && declaredLength > limit) {
    throw new PaymentError(413, 'Dữ liệu gửi lên quá lớn.');
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.byteLength;
    if (size > limit) throw new PaymentError(413, 'Dữ liệu gửi lên quá lớn.');
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new PaymentError(400, 'Nội dung JSON không hợp lệ.');
  }
}

function runSerialized(operation) {
  const result = paymentQueue.then(operation, operation);
  paymentQueue = result.catch(() => {});
  return result;
}

export async function readPaymentOrders() {
  return Object.fromEntries((await listPaymentOrders()).map((order) => [order.invoice, order]));
}

export async function listPurchaseOrders(email) {
  const [orders, legacy] = await Promise.all([listAccountPaymentOrders(email), listLegacyPurchaseHistory(email)]);
  const invoices = new Set(orders.map((order) => order.invoice));
  return [...orders, ...legacy.filter((order) => !invoices.has(order.invoice))]
    .sort((left, right) => String(right.paidAt || '').localeCompare(String(left.paidAt || '')));
}

async function getAccountOrders(request, response) {
  const session = getActiveUserSession(request);
  if (!session) { sendJson(response, 401, { error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' }); return; }
  const [orders, products] = await Promise.all([listPurchaseOrders(session.email), listCatalogRecords('products')]);
  let returnRequests = [];
  let returnRequestsEnabled = true;
  try {
    returnRequests = await listAccountReturnRequests(session.email);
  } catch {
    // Existing order history remains available until the return-request migration is applied.
    returnRequestsEnabled = false;
  }
  const returnRequestsByInvoice = new Map(returnRequests.map((returnRequest) => [returnRequest.invoice, returnRequest]));
  const productsById = new Map(products.map((product) => [product.id, product]));
  let trackingEvents = new Map();
  try {
    trackingEvents = await listGhnTrackingEvents(orders.filter((order) => order.ghnOrderCode).map((order) => order.invoice));
  } catch {
    // Preserve order history if tracking storage is temporarily unavailable.
  }
  const accountKey = reviewAccountKey(session.email);
  const ownReviews = new Map(products.map((product) => [product.id, (product.reviews || []).find((review) => review.accountKey === accountKey)]));
  sendJson(response, 200, {
    returnRequestsEnabled,
    orders: orders.map((order) => {
      const view = publicOrder(order);
      const reviewable = !order.legacy && !order.isDemo && reviewableStatuses.includes(order.status);
      return {
        ...view,
        ...(order.legacy ? { legacy: true } : {}),
        isDemo: Boolean(order.isDemo),
        returnRequestsEnabled,
        returnRequest: returnRequestsByInvoice.get(order.invoice) || null,
        ...(!order.legacy ? {
          shippingAddressSnapshot: order.shippingAddressSnapshot || null,
          ghnStatus: order.ghnStatus || null,
          ghnOrderCode: order.ghnOrderCode || null,
          ghnExpectedDeliveryAt: order.ghnExpectedDeliveryAt || null,
          trackingEvents: trackingEvents.get(order.invoice) || [],
        } : {}),
        items: view.items.map((item) => ({
          ...item,
          image: productImageForOrderItem(item, productsById),
          review: reviewable && ownReviews.get(item.productId) ? publicReview(ownReviews.get(item.productId)) : null,
        })),
      };
    }),
  });
}

async function submitReturnRequest(invoice, request, response) {
  const session = getActiveUserSession(request);
  if (!session) { sendJson(response, 401, { error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' }); return; }
  const body = await readJsonBody(request, 16 * 1024);
  const reason = typeof body?.reason === 'string' ? body.reason : '';
  const details = typeof body?.details === 'string' ? body.details.trim() : '';
  if (!['damaged', 'wrong_item', 'not_as_described', 'other'].includes(reason)) throw new PaymentError(400, 'Chọn lý do trả hàng hợp lệ.');
  if (details.length > 1000) throw new PaymentError(400, 'Thông tin thêm tối đa 1000 ký tự.');

  const order = (await listPurchaseOrders(session.email)).find((item) => item.invoice === invoice);
  if (!order || order.legacy || order.isDemo) throw new PaymentError(404, 'Không tìm thấy đơn hàng hợp lệ.');
  if (!reviewableStatuses.includes(order.status) || order.ghnStatus !== 'delivered') {
    throw new PaymentError(409, 'Chỉ có thể yêu cầu trả hàng sau khi đơn đã được giao.');
  }
  const existing = await listAccountReturnRequests(session.email);
  if (existing.some((item) => item.invoice === invoice)) throw new PaymentError(409, 'Đơn này đã có yêu cầu trả hàng.');

  try {
    const returnRequest = await createAccountReturnRequest({ email: session.email, invoice, reason, details });
    sendJson(response, 201, { returnRequest });
  } catch (error) {
    if (error?.code === '23505') throw new PaymentError(409, 'Đơn này đã có yêu cầu trả hàng.');
    throw error;
  }
}

async function saveReviewRequest(productId, request, response) {
  const session = getActiveUserSession(request);
  if (!session) { sendJson(response, 401, { error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' }); return; }
  const body = await readJsonBody(request, 16 * 1024);
  const rating = body?.rating;
  const comment = typeof body?.comment === 'string' ? body.comment.trim() : '';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new PaymentError(400, 'Chọn số sao từ 1 đến 5.');
  if (comment.length > 1000) throw new PaymentError(400, 'Nội dung đánh giá tối đa 1000 ký tự.');

  // Only a verified paid order (not an unverified legacy import) entitles the account to review the product.
  const orders = await listPurchaseOrders(session.email);
  const bought = orders.some((order) => !order.legacy && !order.isDemo && reviewableStatuses.includes(order.status)
    && order.items.some((item) => item.productId === productId));
  if (!bought) throw new PaymentError(403, 'Chỉ khách đã mua sản phẩm này mới được đánh giá.');

  const account = await getAccount(session.email);
  if (!account) throw new PaymentError(401, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
  const review = await saveAccountReview({ email: session.email, name: account.name, productId, rating, comment });
  if (!review) throw new PaymentError(404, 'Không tìm thấy sản phẩm.');
  sendJson(response, 200, { review });
}

async function importLegacyOrders(request, response) {
  const session = getActiveUserSession(request);
  if (!session) { sendJson(response, 401, { error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' }); return; }
  const body = await readJsonBody(request, 256 * 1024);
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || !Array.isArray(body.orders) || body.orders.length > 50) throw new PaymentError(400, 'Lịch sử cũ không hợp lệ.');
  const rows = [];
  for (const order of body.orders) {
    if (!order || !['paid', 'paid_stock_issue'].includes(order.status)
      || typeof order.invoice !== 'string' || !/^[A-Z0-9-]{4,40}$/.test(order.invoice)
      || !Number.isSafeInteger(order.amount) || order.amount <= 0 || !Array.isArray(order.items) || order.items.length > 100) continue;
    const items = [];
    for (const item of order.items) {
      if (!item || typeof item.productId !== 'string' || typeof item.name !== 'string'
        || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 100
        || !Number.isSafeInteger(item.unitAmount) || item.unitAmount < 0) { items.length = 0; break; }
      items.push({ productId: item.productId.slice(0, 120), name: item.name.slice(0, 200), quantity: item.quantity, unitAmount: item.unitAmount });
    }
    const total = items.reduce((sum, item) => sum + item.quantity * item.unitAmount, 0);
    if (!items.length || !Number.isSafeInteger(total) || total !== order.amount) continue;
    const dateValue = (value) => {
      if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
      return new Date(value).toISOString();
    };
    rows.push({
      account_email: session.email,
      invoice: order.invoice,
      status: order.status,
      created_at: dateValue(order.createdAt),
      paid_at: dateValue(order.paidAt),
      amount: order.amount,
      currency: 'VND',
      items,
    });
  }
  if (rows.length) {
    const { error } = await getSupabase().from('legacy_purchase_history')
      .upsert(rows, { onConflict: 'account_email,invoice', ignoreDuplicates: true });
    if (error) throw new PaymentError(503, 'Không thể chuyển lịch sử đơn hàng cũ lên Supabase.');
  }
  sendJson(response, 200, { imported: rows.length, rejected: body.orders.length - rows.length });
}

function requireUserSession(request) {
  const session = getActiveUserSession(request);
  if (!session) throw new PaymentError(401, 'Đăng nhập trước khi quản lý địa chỉ nhận hàng.');
  return session;
}

function normalizeDeliveryAddress(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new PaymentError(400, 'Địa chỉ nhận hàng không hợp lệ.');
  const recipientName = typeof body.recipientName === 'string' ? body.recipientName.trim() : '';
  const recipientPhone = typeof body.recipientPhone === 'string' ? body.recipientPhone.replace(/[\s()+-]/g, '') : '';
  const addressLine = typeof body.addressLine === 'string' ? body.addressLine.trim() : '';
  const provinceId = normalizeGhnId(body.provinceId);
  const wardId = normalizeGhnId(body.wardId);
  if (recipientName.length < 2 || recipientName.length > 120) throw new PaymentError(400, 'Tên người nhận cần từ 2 đến 120 ký tự.');
  if (!/^\d{9,15}$/.test(recipientPhone)) throw new PaymentError(400, 'Số điện thoại người nhận cần có từ 9 đến 15 chữ số.');
  if (addressLine.length < 5 || addressLine.length > 300) throw new PaymentError(400, 'Địa chỉ cụ thể cần từ 5 đến 300 ký tự.');
  if (!provinceId || !wardId) throw new PaymentError(400, 'Hãy chọn tỉnh/thành và phường/xã nhận hàng.');
  return { recipientName, recipientPhone, addressLine, provinceId, wardId };
}

async function resolveDeliveryAddress(body) {
  const input = normalizeDeliveryAddress(body);
  const [provinces, wards] = await Promise.all([getGhnProvinces(), getGhnWards(input.provinceId)]);
  const province = provinces.find((row) => row.id === input.provinceId);
  const ward = wards.find((row) => row.id === input.wardId);
  if (!province || !ward) throw new PaymentError(400, 'Tỉnh/thành hoặc phường/xã không còn hợp lệ. Hãy chọn lại địa chỉ.');
  return { ...input, provinceName: province.name, wardName: ward.name };
}

async function sendGhnProvinces(request, response) {
  requireUserSession(request);
  const provinces = await getGhnProvinces();
  sendJson(response, 200, { provinces });
}

async function sendGhnWards(request, response) {
  requireUserSession(request);
  const url = new URL(request.url, 'http://127.0.0.1');
  const provinceId = normalizeGhnId(url.searchParams.get('provinceId'));
  if (!provinceId) throw new PaymentError(400, 'Mã tỉnh/thành không hợp lệ.');
  const wards = await getGhnWards(provinceId);
  sendJson(response, 200, { wards });
}

async function handleDefaultAddress(request, response) {
  const session = requireUserSession(request);
  if (request.method === 'GET') {
    const address = await getDefaultDeliveryAddress(session.email);
    sendJson(response, 200, { address });
    return;
  }
  if (request.method !== 'PUT') {
    response.writeHead(405, { Allow: 'GET, PUT', 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const address = await resolveDeliveryAddress(await readJsonBody(request, 16 * 1024));
  await saveDefaultDeliveryAddress(session.email, address);
  sendJson(response, 200, { address });
}

function requireCredentials() {
  const merchantId = process.env.SEPAY_MERCHANT_ID?.trim();
  const secretKey = process.env.SEPAY_SECRET_KEY?.trim();
  if (!merchantId || !secretKey || merchantId.startsWith('replace_') || secretKey.startsWith('replace_')) {
    throw new PaymentError(503, 'Chưa cấu hình Merchant ID và Secret Key SePay trong .env.');
  }
  return { merchantId, secretKey };
}

function requirePublicBaseUrl() {
  const configuredUrl = process.env.SEPAY_PUBLIC_BASE_URL?.trim();
  if (!configuredUrl) {
    throw new PaymentError(503, 'Cần cấu hình SEPAY_PUBLIC_BASE_URL bằng URL HTTPS công khai của website.');
  }

  let url;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new PaymentError(503, 'SEPAY_PUBLIC_BASE_URL không phải URL hợp lệ.');
  }

  const host = url.hostname.toLowerCase();
  const isLocalHost = host === 'localhost'
    || host.endsWith('.localhost')
    || host === '127.0.0.1'
    || host === '[::1]';
  if (url.protocol !== 'https:' || isLocalHost || url.username || url.password
    || url.pathname !== '/' || url.search || url.hash) {
    throw new PaymentError(503, 'SEPAY_PUBLIC_BASE_URL cần là domain HTTPS công khai, không kèm path hoặc query.');
  }

  return url.origin;
}

function makeSignature(fields, secretKey) {
  const signedString = signedFields
    .filter((field) => fields[field] !== undefined)
    .map((field) => field + '=' + fields[field])
    .join(',');
  return createHmac('sha256', secretKey).update(signedString).digest('base64');
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function payablePrice(product) {
  return product.sale ?? product.price ?? null;
}

function validateCartItems(value, products) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) {
    throw new PaymentError(400, 'Giỏ hàng không hợp lệ hoặc có quá nhiều sản phẩm.');
  }

  const quantities = new Map();
  for (const item of value) {
    if (!item || typeof item.productId !== 'string' || item.productId.length > 120
      || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      throw new PaymentError(400, 'Sản phẩm hoặc số lượng trong giỏ không hợp lệ.');
    }
    const totalQuantity = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (totalQuantity > 99) throw new PaymentError(400, 'Số lượng vượt giới hạn cho phép.');
    quantities.set(item.productId, totalQuantity);
  }

  const productsById = new Map(products.map((product) => [product.id, product]));
  const items = [];
  let amount = 0;
  for (const [productId, quantity] of quantities) {
    const product = productsById.get(productId);
    if (!product) throw new PaymentError(400, 'Có sản phẩm trong giỏ không còn tồn tại.');
    if (!Number.isSafeInteger(product.stockQuantity) || quantity > product.stockQuantity) {
      throw new PaymentError(409, 'Số lượng tồn kho không đủ cho ' + product.name + '.');
    }

    const price = payablePrice(product);
    if (!price || price.currency !== 'VND' || !Number.isSafeInteger(price.amount) || price.amount <= 0) {
      throw new PaymentError(422, 'Giỏ hàng có sản phẩm chưa có giá. Bỏ sản phẩm đó rồi thử lại.');
    }

    const lineAmount = price.amount * quantity;
    if (!Number.isSafeInteger(lineAmount) || !Number.isSafeInteger(amount + lineAmount)) {
      throw new PaymentError(422, 'Tổng tiền đơn hàng vượt giới hạn hỗ trợ.');
    }
    amount += lineAmount;
    items.push({
      productId,
      slug: product.slug,
      name: product.name,
      quantity,
      unitAmount: price.amount,
    });
  }

  return { items, amount };
}

// One place decides whether a typed code applies to this cart; the preview and the checkout both use it.
async function couponForCart(code, items, subtotal, products) {
  const resolved = resolveCoupon(await listCatalogRecords('sales'), code);
  if (resolved.error) throw new PaymentError(400, resolved.error);
  const hasSaleItem = items.some((item) => products.find((product) => product.id === item.productId)?.sale);
  const quote = quoteCoupon(resolved.coupon, subtotal, hasSaleItem);
  if (quote.error) throw new PaymentError(400, quote.error);
  return { code: resolved.coupon.couponCode, discount: quote.discount };
}

async function previewCoupon(request, response, loadCatalogData) {
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new PaymentError(400, 'Nội dung không hợp lệ.');
  }
  const session = getActiveUserSession(request);
  if (!session) throw new PaymentError(401, 'Đăng nhập trước khi dùng mã giảm giá.');

  let catalog;
  try {
    catalog = await loadCatalogData();
  } catch {
    throw new PaymentError(503, 'Không đọc được danh mục và tồn kho. Kiểm tra dịch vụ dữ liệu rồi thử lại.');
  }
  const { items, amount } = validateCartItems(body.items, catalog.products);
  const applied = await couponForCart(body.code, items, amount, catalog.products);
  sendJson(response, 200, { code: applied.code, subtotal: amount, discount: applied.discount, total: amount - applied.discount });
}

async function previewCheckoutQuote(request, response, loadCatalogData) {
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new PaymentError(400, 'Nội dung không hợp lệ.');
  }
  const session = getActiveUserSession(request);
  if (!session) throw new PaymentError(401, 'Đăng nhập trước khi xem phí giao hàng.');

  let catalog;
  try {
    catalog = await loadCatalogData();
  } catch {
    throw new PaymentError(503, 'Không đọc được danh mục và tồn kho. Kiểm tra dịch vụ dữ liệu rồi thử lại.');
  }
  const { items, amount: subtotal } = validateCartItems(body.items, catalog.products);
  const address = await resolveDeliveryAddress(body.address);
  let code = null;
  let discount = 0;
  if (body.couponCode !== undefined && body.couponCode !== null && body.couponCode !== '') {
    if (typeof body.couponCode !== 'string') throw new PaymentError(400, 'Mã giảm giá không hợp lệ.');
    const applied = await couponForCart(body.couponCode, items, subtotal, catalog.products);
    code = applied.code;
    discount = applied.discount;
  }
  const parcel = estimateGhnParcel(items);
  const shipping = await previewGhnShipment({ items, amount: subtotal - discount }, address, parcel);
  sendJson(response, 200, {
    ...(code ? { code } : {}),
    subtotal,
    shippingFee: shipping.shippingFee,
    expectedDeliveryAt: shipping.expectedDeliveryAt,
    discount,
    total: subtotal - discount,
  });
}

async function createCheckout(request, response, loadCatalogData) {
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new PaymentError(400, 'Nội dung đặt hàng không hợp lệ.');
  }
  const session = getActiveUserSession(request);
  if (!session) throw new PaymentError(401, 'Đăng nhập trước khi thanh toán.');

  let shippingAddress;
  try {
    shippingAddress = await getDefaultDeliveryAddress(session.email);
  } catch {
    throw new PaymentError(503, 'Không đọc được địa chỉ nhận hàng. Kiểm tra dịch vụ dữ liệu rồi thử lại.');
  }
  if (!shippingAddress) throw new PaymentError(409, 'Hãy lưu địa chỉ nhận hàng mặc định trước khi thanh toán.');

  const { merchantId, secretKey } = requireCredentials();
  const baseUrl = requirePublicBaseUrl();
  if (request.headers.origin !== baseUrl) {
    throw new PaymentError(400, 'Hãy mở cửa hàng bằng URL công khai trong SEPAY_PUBLIC_BASE_URL rồi thử lại.');
  }

  const checkout = await runSerialized(async () => {
    let catalog;
    try {
      catalog = await loadCatalogData();
    } catch {
      throw new PaymentError(503, 'Không đọc được danh mục và tồn kho. Kiểm tra dịch vụ dữ liệu rồi thử lại.');
    }

    const { items, amount: subtotal } = validateCartItems(body.items, catalog.products);
    let amount = subtotal;
    let discount = 0;
    if (body.couponCode !== undefined && body.couponCode !== null && body.couponCode !== '') {
      if (typeof body.couponCode !== 'string') throw new PaymentError(400, 'Mã giảm giá không hợp lệ.');
      const applied = await couponForCart(body.couponCode, items, subtotal, catalog.products);
      discount = applied.discount;
      amount = subtotal - discount;
    }
    let parcel = null;
    try {
      parcel = estimateGhnParcel(items);
      const shipping = await previewGhnShipment({ items, amount }, shippingAddress, parcel);
      parcel = {
        ...parcel,
        feeQuote: {
          amount: shipping.shippingFee,
          expectedDeliveryAt: shipping.expectedDeliveryAt,
          quotedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      if (!(error instanceof GhnError)) throw error;
      // Shipping is paid by the store, so a temporary GHN quote failure must not block payment.
    }
    const invoice = 'GS' + randomBytes(12).toString('hex').toUpperCase();
    const createdAt = new Date().toISOString();
    const successUrl = baseUrl + '/checkout?invoice=' + invoice + '&result=success';
    const errorUrl = baseUrl + '/checkout?invoice=' + invoice + '&result=error';
    const cancelUrl = baseUrl + '/checkout?invoice=' + invoice + '&result=cancelled';
    const fields = {
      order_amount: String(amount),
      merchant: merchantId,
      currency: 'VND',
      operation: 'PURCHASE',
      order_description: 'Don hang ' + invoice,
      order_invoice_number: invoice,
      payment_method: 'BANK_TRANSFER',
      success_url: successUrl,
      error_url: errorUrl,
      cancel_url: cancelUrl,
    };
    fields.signature = makeSignature(fields, secretKey);

    await savePaymentOrder({
      invoice,
      accountEmail: session.email,
      status: 'pending',
      createdAt,
      amount,
      currency: 'VND',
      items,
      shippingAddressSnapshot: shippingAddress,
      ghnParcel: parcel,
    });

    return {
      action: checkoutEndpoint,
      fields,
      shippingFee: parcel?.feeQuote?.amount ?? null,
      expectedDeliveryAt: parcel?.feeQuote?.expectedDeliveryAt ?? null,
    };
  });

  sendJson(response, 201, checkout);
}

function publicOrder(order) {
  return {
    invoice: order.invoice,
    status: order.status,
    createdAt: order.createdAt,
    paidAt: order.paidAt ?? null,
    amount: order.amount,
    currency: order.currency,
    shippingFeeQuote: Number.isSafeInteger(order.ghnParcel?.feeQuote?.amount) ? order.ghnParcel.feeQuote.amount : null,
    items: order.items.map(({ productId, name, quantity, unitAmount }) => ({
      productId,
      name,
      quantity,
      unitAmount,
    })),
  };
}

function productImageForOrderItem(item, productsById) {
  const product = productsById.get(item.productId)
    || productsById.get(demoProductImageIds.get(item.productId));
  return product?.image || '';
}

async function getPaymentOrder(invoice, response) {
  if (!/^GS[A-F0-9]{24}$/.test(invoice)) {
    sendJson(response, 400, { error: 'Mã đơn không hợp lệ.' });
    return;
  }

  const order = await fetchPaymentOrder(invoice);
  if (!order) {
    sendJson(response, 404, { error: 'Không tìm thấy đơn hàng.' });
    return;
  }

  let productsById = new Map();
  try {
    const products = await listCatalogRecords('products');
    productsById = new Map(products.map((product) => [product.id, product]));
  } catch {
    // The receipt remains available if catalog images cannot be read temporarily.
  }

  const view = publicOrder(order);
  sendJson(response, 200, {
    ...view,
    items: view.items.map((item) => ({
      ...item,
      image: productImageForOrderItem(item, productsById),
    })),
  });
}

function parseVndAmount(value) {
  const text = typeof value === 'number' ? String(value) : value;
  if (typeof text !== 'string' || !/^\d+(?:\.0{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function validIpn(payload) {
  const order = payload?.order;
  const transaction = payload?.transaction;
  if (payload?.notification_type !== 'ORDER_PAID'
    || order?.order_status !== 'CAPTURED'
    || order?.order_currency !== 'VND'
    || transaction?.transaction_type !== 'PAYMENT'
    || transaction?.transaction_status !== 'APPROVED'
    || transaction?.transaction_currency !== 'VND'
    || typeof transaction?.id !== 'string'
    || !transaction.id) return false;

  const orderAmount = parseVndAmount(order.order_amount);
  const transactionAmount = parseVndAmount(transaction.transaction_amount);
  return orderAmount !== null && transactionAmount === orderAmount;
}

async function applyPaidIpn(payload, response) {
  const invoice = payload.order.order_invoice_number;
  if (typeof invoice !== 'string' || !/^GS[A-F0-9]{24}$/.test(invoice) || !validIpn(payload)) {
    sendJson(response, 400, { error: 'IPN thanh toán không hợp lệ.' });
    return;
  }

  const order = await fetchPaymentOrder(invoice);
  if (!order) { sendJson(response, 404, { error: 'Không tìm thấy đơn hàng.' }); return; }
  const amount = parseVndAmount(payload.order.order_amount);
  if (order.amount !== amount || order.amount !== parseVndAmount(payload.transaction.transaction_amount)) {
    sendJson(response, 400, { error: 'Số tiền IPN không khớp với đơn hàng.' });
    return;
  }

  const { data, error } = await getSupabase().rpc('apply_paid_order', {
    p_invoice: invoice,
    p_transaction_id: payload.transaction.id,
    p_amount: amount,
    p_paid_at: new Date().toISOString(),
  });
  if (error) throw new PaymentError(503, 'Chưa cập nhật được thanh toán và tồn kho. SePay có thể gửi lại IPN.');
  if (data?.reason === 'not_found') { sendJson(response, 404, { error: 'Không tìm thấy đơn hàng.' }); return; }
  if (data?.reason === 'transaction_reused') { sendJson(response, 409, { error: 'Giao dịch đã được gắn với đơn khác.' }); return; }
  if (data?.reason === 'already_paid') { sendJson(response, 409, { error: 'Đơn hàng đã được thanh toán bằng giao dịch khác.' }); return; }
  if (data?.reason === 'amount_or_status') { sendJson(response, 409, { error: 'Số tiền hoặc trạng thái đơn hàng không hợp lệ.' }); return; }
  if (!data?.ok || !['paid', 'paid_stock_issue'].includes(data.status)) throw new PaymentError(503, 'Không xác định được trạng thái thanh toán. SePay có thể gửi lại IPN.');
  sendJson(response, 200, { success: true, duplicate: data.duplicate === true, status: data.status });
}

async function receiveIpn(request, response) {
  const expectedSecret = process.env.SEPAY_SECRET_KEY?.trim();
  const suppliedSecret = request.headers['x-secret-key'];
  if (!expectedSecret || typeof suppliedSecret !== 'string' || !safeEqual(suppliedSecret, expectedSecret)) {
    sendJson(response, 401, { error: 'IPN không được xác thực.' });
    return;
  }

  const payload = await readJsonBody(request);
  if (payload?.notification_type !== 'ORDER_PAID') {
    sendJson(response, 200, { success: true, ignored: true });
    return;
  }
  if (!payload?.order || !payload?.transaction) {
    throw new PaymentError(400, 'IPN thiếu thông tin đơn hàng hoặc giao dịch.');
  }

  await applyPaidIpn(payload, response);
}

export async function handlePaymentRequest(pathname, request, response, { loadCatalogData }) {
  const orderMatch = /^\/api\/payments\/([A-Z0-9]+)$/.exec(pathname);
  const reviewMatch = /^\/api\/account\/reviews\/([A-Za-z0-9-]{1,120})$/.exec(pathname);
  const returnRequestMatch = /^\/api\/account\/orders\/([A-Z0-9-]{4,40})\/return-request$/.exec(pathname);
  if (pathname !== '/api/payments/checkout' && pathname !== '/api/payments/coupon' && pathname !== '/api/payments/quote' && pathname !== '/api/sepay/ipn'
    && pathname !== '/api/account/orders' && pathname !== '/api/account/orders/import-legacy'
    && pathname !== '/api/account/address' && pathname !== '/api/ghn/provinces' && pathname !== '/api/ghn/wards'
    && !orderMatch && !reviewMatch && !returnRequestMatch) return false;

  try {
    if (pathname === '/api/ghn/provinces' || pathname === '/api/ghn/wards') {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET', 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return true;
      }
      if (pathname.endsWith('/provinces')) await sendGhnProvinces(request, response);
      else await sendGhnWards(request, response);
      return true;
    }
    if (pathname === '/api/account/address') {
      await handleDefaultAddress(request, response);
      return true;
    }
    if (reviewMatch) {
      if (request.method !== 'PUT') {
        response.writeHead(405, { Allow: 'PUT', 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return true;
      }
      await saveReviewRequest(reviewMatch[1], request, response);
      return true;
    }
    if (returnRequestMatch) {
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return true;
      }
      await submitReturnRequest(returnRequestMatch[1], request, response);
      return true;
    }
    if (pathname === '/api/account/orders' || pathname === '/api/account/orders/import-legacy') {
      if (pathname.endsWith('/import-legacy')) {
        if (request.method !== 'POST') {
          response.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
          response.end(JSON.stringify({ error: 'Method not allowed' }));
          return true;
        }
        await importLegacyOrders(request, response);
        return true;
      }
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET', 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return true;
      }
      await getAccountOrders(request, response);
      return true;
    }
    if (pathname === '/api/payments/coupon') {
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return true;
      }
      await previewCoupon(request, response, loadCatalogData);
      return true;
    }
    if (pathname === '/api/payments/quote') {
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return true;
      }
      await previewCheckoutQuote(request, response, loadCatalogData);
      return true;
    }
    if (pathname === '/api/payments/checkout') {
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return true;
      }
      await createCheckout(request, response, loadCatalogData);
      return true;
    }

    if (pathname === '/api/sepay/ipn') {
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return true;
      }
      await receiveIpn(request, response);
      return true;
    }

    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET', 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'Method not allowed' }));
      return true;
    }
    await getPaymentOrder(orderMatch[1], response);
    return true;
  } catch (error) {
    const status = error instanceof PaymentError || error instanceof GhnError ? error.status : 503;
    const message = error instanceof PaymentError || error instanceof GhnError ? error.message : 'Không xử lý được yêu cầu. Kiểm tra dịch vụ rồi thử lại.';
    if (!response.headersSent) sendJson(response, status, { error: message });
    else response.destroy();
    return true;
  }
}
