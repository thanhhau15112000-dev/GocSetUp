import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const databaseApiRoot = 'http://127.0.0.1:3001';
const paymentOrdersPath = resolve(process.cwd(), 'src/server/data/payment-orders.json');
const checkoutEndpoint = 'https://pay-sandbox.sepay.vn/v1/checkout/init';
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

async function readPaymentOrders() {
  try {
    const contents = await readFile(paymentOrdersPath, 'utf8');
    const orders = JSON.parse(contents);
    if (!orders || typeof orders !== 'object' || Array.isArray(orders)) {
      throw new Error('Invalid payment order store');
    }
    return orders;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function writePaymentOrders(orders) {
  await mkdir(dirname(paymentOrdersPath), { recursive: true });
  const temporaryPath = paymentOrdersPath + '.' + process.pid + '.tmp';
  await writeFile(temporaryPath, JSON.stringify(orders, null, 2), 'utf8');
  await rename(temporaryPath, paymentOrdersPath);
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
      throw new PaymentError(422, 'SePay hiện chỉ thanh toán được sản phẩm có giá VND nguyên. Bỏ sản phẩm ngoại tệ hoặc chưa có giá rồi thử lại.');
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

async function createCheckout(request, response, loadCatalogData) {
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new PaymentError(400, 'Nội dung đặt hàng không hợp lệ.');
  }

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

    const { items, amount } = validateCartItems(body.items, catalog.products);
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

    const orders = await readPaymentOrders();
    orders[invoice] = {
      invoice,
      status: 'pending',
      createdAt,
      amount,
      currency: 'VND',
      items,
    };
    await writePaymentOrders(orders);

    return { action: checkoutEndpoint, fields };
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
    items: order.items.map(({ productId, name, quantity, unitAmount }) => ({
      productId,
      name,
      quantity,
      unitAmount,
    })),
  };
}

async function getPaymentOrder(invoice, response) {
  if (!/^GS[A-F0-9]{24}$/.test(invoice)) {
    sendJson(response, 400, { error: 'Mã đơn không hợp lệ.' });
    return;
  }

  const orders = await readPaymentOrders();
  const order = orders[invoice];
  if (!order) {
    sendJson(response, 404, { error: 'Không tìm thấy đơn hàng.' });
    return;
  }
  sendJson(response, 200, publicOrder(order));
}

function parseVndAmount(value) {
  const text = typeof value === 'number' ? String(value) : value;
  if (typeof text !== 'string' || !/^\d+(?:\.0{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

async function fetchProduct(productId, method = 'GET', patch = undefined) {
  let result;
  try {
    result = await fetch(databaseApiRoot + '/products/' + encodeURIComponent(productId), {
      method,
      headers: {
        Accept: 'application/json',
        ...(patch ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(patch ? { body: JSON.stringify(patch) } : {}),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new PaymentError(503, 'Không kết nối được dịch vụ kho hàng. SePay có thể gửi lại IPN.');
  }

  if (!result.ok) throw new PaymentError(503, 'Không cập nhật được tồn kho. SePay có thể gửi lại IPN.');
  return result.json();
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

  await runSerialized(async () => {
    const orders = await readPaymentOrders();
    const order = orders[invoice];
    if (!order) {
      sendJson(response, 404, { error: 'Không tìm thấy đơn hàng.' });
      return;
    }

    const transactionId = payload.transaction.id;
    const reusedTransaction = Object.values(orders).some((candidate) =>
      candidate.invoice !== invoice && candidate.transactionId === transactionId);
    if (reusedTransaction) {
      sendJson(response, 409, { error: 'Giao dịch đã được gắn với đơn khác.' });
      return;
    }

    const orderAmount = parseVndAmount(payload.order.order_amount);
    const transactionAmount = parseVndAmount(payload.transaction.transaction_amount);
    if (order.amount !== orderAmount || order.amount !== transactionAmount) {
      sendJson(response, 400, { error: 'Số tiền IPN không khớp với đơn hàng.' });
      return;
    }
    if (order.status === 'paid' || order.status === 'paid_stock_issue') {
      sendJson(response, 200, { success: true, duplicate: true, status: order.status });
      return;
    }
    if (order.status !== 'pending') {
      sendJson(response, 409, { error: 'Trạng thái đơn hàng không hợp lệ.' });
      return;
    }

    const products = [];
    for (const item of order.items) {
      const product = await fetchProduct(item.productId);
      const processedInvoices = Array.isArray(product.processedPaymentInvoices)
        ? product.processedPaymentInvoices
        : [];
      if (processedInvoices.includes(invoice)) continue;
      if (!Number.isSafeInteger(product.stockQuantity) || product.stockQuantity < item.quantity) {
        order.status = 'paid_stock_issue';
        order.paidAt = new Date().toISOString();
        order.transactionId = transactionId;
        await writePaymentOrders(orders);
        sendJson(response, 200, { success: true, status: order.status });
        return;
      }
      products.push({ product, item, processedInvoices });
    }

    for (const { product, item, processedInvoices } of products) {
      const updated = await fetchProduct(product.id, 'PATCH', {
        stockQuantity: product.stockQuantity - item.quantity,
        processedPaymentInvoices: [...processedInvoices, invoice],
      });
      const expectedStock = product.stockQuantity - item.quantity;
      if (updated.stockQuantity !== expectedStock
        || !Array.isArray(updated.processedPaymentInvoices)
        || !updated.processedPaymentInvoices.includes(invoice)) {
        throw new PaymentError(503, 'Tồn kho chưa được xác nhận. SePay có thể gửi lại IPN.');
      }
    }

    order.status = 'paid';
    order.paidAt = new Date().toISOString();
    order.transactionId = transactionId;
    await writePaymentOrders(orders);
    sendJson(response, 200, { success: true, status: order.status });
  });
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
  if (pathname !== '/api/payments/checkout' && pathname !== '/api/sepay/ipn' && !orderMatch) return false;

  try {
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
    const status = error instanceof PaymentError ? error.status : 503;
    const message = error instanceof PaymentError ? error.message : 'Không xử lý được thanh toán. Kiểm tra dịch vụ rồi thử lại.';
    if (!response.headersSent) sendJson(response, status, { error: message });
    else response.destroy();
    return true;
  }
}
