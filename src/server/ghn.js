import { timingSafeEqual } from 'node:crypto';
import { getSupabase, recordGhnTrackingEvent } from './supabase.js';

const stagingBaseUrl = 'https://dev-online-gateway.ghn.vn/shiip/public-api';
const productionBaseUrl = 'https://online-gateway.ghn.vn/shiip/public-api';
const masterDataCache = new Map();
const masterDataCacheMs = 15 * 60 * 1000;

export class GhnError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function ghnConfig() {
  const token = process.env.GHN_TOKEN?.trim();
  const shopId = Number(process.env.GHN_SHOP_ID?.trim());
  const baseUrl = (process.env.GHN_API_BASE_URL?.trim() || stagingBaseUrl).replace(/\/+$/, '');
  if (!token || token.startsWith('replace_') || !Number.isSafeInteger(shopId) || shopId <= 0) {
    throw new GhnError(503, 'Thiếu GHN_TOKEN hoặc GHN_SHOP_ID trong cấu hình máy chủ.');
  }
  if (baseUrl !== stagingBaseUrl && baseUrl !== productionBaseUrl) {
    throw new GhnError(500, 'GHN_API_BASE_URL cần trỏ tới gateway staging hoặc production chính thức của GHN.');
  }
  return { token, shopId, baseUrl };
}

async function callGhn(path, { method = 'GET', body } = {}) {
  const config = ghnConfig();
  let response;
  try {
    response = await fetch(config.baseUrl + path, {
      method,
      headers: {
        Token: config.token,
        ShopId: String(config.shopId),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new GhnError(502, 'Không kết nối được GHN. Thử lại sau.');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || Number(payload.code) !== 200 || payload.data === null || payload.data === undefined) {
    const message = typeof payload.message === 'string' && payload.message.trim()
      ? payload.message.trim().slice(0, 300)
      : 'GHN từ chối yêu cầu. Kiểm tra địa chỉ, mã shop và quyền API.';
    throw new GhnError(response.status >= 400 && response.status < 500 ? 422 : 502, message);
  }
  return payload.data;
}

async function cachedMasterData(key, load) {
  const cached = masterDataCache.get(key);
  if (cached && Date.now() - cached.loadedAt < masterDataCacheMs) return cached.value;
  const value = await load();
  masterDataCache.set(key, { loadedAt: Date.now(), value });
  return value;
}

export function normalizeGhnId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function getGhnProvinces() {
  return cachedMasterData('provinces', async () => {
    const rows = await getPagedMasterData('/v3/master-data/province/all');
    if (!Array.isArray(rows)) throw new GhnError(502, 'GHN chưa trả về danh sách tỉnh/thành hợp lệ.');
    return rows.filter((row) => row?.status === 1 && normalizeGhnId(row._id) && typeof row.name === 'string')
      .map((row) => ({ id: normalizeGhnId(row._id), name: row.name }));
  });
}

export async function getGhnWards(provinceId) {
  const id = normalizeGhnId(provinceId);
  if (!id) throw new GhnError(400, 'Mã tỉnh/thành không hợp lệ.');
  return cachedMasterData('wards:' + id, async () => {
    const rows = await getPagedMasterData('/v3/master-data/ward/all-by-province-id?province_id=' + id);
    if (!Array.isArray(rows)) throw new GhnError(422, 'GHN không tìm thấy phường/xã của tỉnh/thành đã chọn.');
    return rows.filter((row) => row?.status === 1 && Number(row.parent_id) === id && normalizeGhnId(row._id) && typeof row.name === 'string')
      .map((row) => ({ id: normalizeGhnId(row._id), name: row.name }));
  });
}

export function estimateGhnParcel(items) {
  if (!Array.isArray(items) || items.length === 0) throw new GhnError(400, 'Đơn hàng không có sản phẩm để tính phí GHN.');
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const weight = totalQuantity * 500;
  if (!Number.isSafeInteger(weight) || weight < 1 || weight > 50000) {
    throw new GhnError(422, 'GHN chỉ hỗ trợ kiện hàng tối đa 50 kg. Hãy giảm số lượng sản phẩm hoặc liên hệ cửa hàng.');
  }

  const serviceTypeId = weight >= 20000 ? 5 : 2;
  const parcel = {
    serviceTypeId,
    requiredNote: 'CHOTHUHANG',
    weight,
    length: 25,
    width: 20,
    height: 8,
  };
  if (serviceTypeId === 5) {
    parcel.items = items.map((item) => ({
      productId: item.productId,
      weight: 500,
      length: 25,
      width: 20,
      height: 8,
    }));
  }
  return parcel;
}

async function getPagedMasterData(path) {
  const rows = [];
  const pageSize = 200;
  for (let offset = 0; offset < 5000; offset += pageSize) {
    const separator = path.includes('?') ? '&' : '?';
    const page = await callGhn(path + separator + 'offset=' + offset + '&limit=' + pageSize);
    if (!Array.isArray(page)) throw new GhnError(502, 'GHN chưa trả về danh sách địa chỉ hợp lệ.');
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
  throw new GhnError(502, 'Danh sách địa chỉ GHN vượt giới hạn tải an toàn.');
}

function buildGhnShipmentPayload(order, address, parcel) {
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) throw new GhnError(400, 'Đơn hàng không có sản phẩm để gửi GHN.');

  const payloadItems = items.map((item) => {
    const row = {
      name: String(item.name || item.productId || 'Sản phẩm').slice(0, 512),
      code: String(item.productId || '').slice(0, 50),
      quantity: item.quantity,
      price: Number.isSafeInteger(item.unitAmount) ? item.unitAmount : 0,
    };
    if (parcel.serviceTypeId === 5) {
      const dimensions = parcel.items?.find((entry) => entry.productId === item.productId);
      if (!dimensions) throw new GhnError(400, 'Thiếu kích thước kiện cho sản phẩm ' + row.name + '.');
      Object.assign(row, {
        length: dimensions.length,
        width: dimensions.width,
        height: dimensions.height,
        weight: dimensions.weight,
      });
    }
    return row;
  });
  const content = items.map((item) => String(item.name || item.productId || 'Sản phẩm').slice(0, 120) + ' x' + item.quantity).join(', ').slice(0, 2000);
  const body = {
    ...(order.invoice ? { client_order_code: order.invoice } : {}),
    to_name: address.recipientName,
    to_phone: address.recipientPhone,
    to_address: [address.addressLine, address.wardName, address.provinceName].filter(Boolean).join(', ').slice(0, 1024),
    to_ward_name: address.wardName,
    to_province_name: address.provinceName,
    is_new_to_address: true,
    service_type_id: parcel.serviceTypeId,
    payment_type_id: 1,
    required_note: parcel.requiredNote,
    cod_amount: 0,
    order_value: order.amount,
    insurance_value: Math.min(order.amount, 5000000),
    content,
    weight: parcel.weight,
    length: parcel.length,
    width: parcel.width,
    height: parcel.height,
    items: payloadItems,
  };
  return body;
}

function shippingResult(result) {
  if (!Number.isSafeInteger(result.total_fee) || result.total_fee < 0) {
    throw new GhnError(502, 'GHN chưa trả về phí vận chuyển hợp lệ.');
  }
  return {
    shippingFee: result.total_fee,
    expectedDeliveryAt: typeof result.expected_delivery_time === 'string' ? result.expected_delivery_time : null,
  };
}

export async function previewGhnShipment(order, address, parcel) {
  const result = await callGhn('/v2/shipping-order/preview', {
    method: 'POST',
    body: buildGhnShipmentPayload(order, address, parcel),
  });
  return shippingResult(result);
}

export async function createGhnShipment(order, address, parcel) {
  const result = await callGhn('/v2/shipping-order/create', {
    method: 'POST',
    body: buildGhnShipmentPayload(order, address, parcel),
  });
  if (typeof result.order_code !== 'string' || !result.order_code.trim()) {
    throw new GhnError(502, 'GHN tạo đơn nhưng chưa trả về mã vận đơn.');
  }
  const fee = shippingResult(result);
  return {
    orderCode: result.order_code,
    ...fee,
  };
}

export async function getGhnShipmentDetail(orderCode) {
  if (typeof orderCode !== 'string' || !/^[A-Z0-9]{4,40}$/.test(orderCode)) {
    throw new GhnError(400, 'Mã vận đơn GHN không hợp lệ.');
  }
  return callGhn('/v2/shipping-order/detail?order_code=' + encodeURIComponent(orderCode));
}

export async function requestGhnReturn(orderCode) {
  if (typeof orderCode !== 'string' || !/^[A-Z0-9]{4,40}$/.test(orderCode)) {
    throw new GhnError(400, 'Mã vận đơn GHN không hợp lệ.');
  }
  const results = await callGhn('/v2/switch-status/return', {
    method: 'POST',
    body: { order_codes: [orderCode] },
  });
  if (!Array.isArray(results)) throw new GhnError(502, 'GHN chưa trả về kết quả hoàn hàng hợp lệ.');
  const result = results.find((item) => item?.order_code === orderCode);
  if (!result) throw new GhnError(502, 'GHN chưa trả kết quả cho mã vận đơn này.');
  if (result.result !== true) {
    const message = typeof result.message === 'string' && result.message.trim()
      ? result.message.trim().slice(0, 300)
      : 'GHN không chấp nhận yêu cầu hoàn hàng cho vận đơn này.';
    throw new GhnError(422, message);
  }
  return { orderCode, accepted: true };
}

export async function createGhnPrintUrl(orderCode) {
  if (typeof orderCode !== 'string' || !/^[A-Z0-9]{4,40}$/.test(orderCode)) {
    throw new GhnError(400, 'Mã vận đơn GHN không hợp lệ.');
  }
  const token = await callGhn('/v2/a5/gen-token', { method: 'POST', body: { order_codes: [orderCode] } });
  if (typeof token.token !== 'string' || !/^[A-Za-z0-9-]{12,120}$/.test(token.token)) {
    throw new GhnError(502, 'GHN chưa trả về token in nhãn hợp lệ.');
  }
  const origin = new URL(ghnConfig().baseUrl).origin;
  return origin + '/a5/public-api/printA5?token=' + encodeURIComponent(token.token);
}

function sendJson(response, status, payload) {
  response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(payload));
}

function matchesSecret(supplied, expected) {
  if (typeof supplied !== 'string' || !expected) return false;
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.byteLength === right.byteLength && timingSafeEqual(left, right);
}

async function readWebhookBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.byteLength;
    if (size > 64 * 1024) throw new GhnError(413, 'Webhook GHN gửi dữ liệu quá lớn.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new GhnError(400, 'Webhook GHN gửi JSON không hợp lệ.');
  }
}

export async function handleGhnWebhook(pathname, request, response) {
  if (pathname !== '/api/ghn/webhook') return false;
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ error: 'Method not allowed' }));
    return true;
  }

  try {
    const config = ghnConfig();
    const webhookSecret = process.env.GHN_WEBHOOK_SECRET?.trim();
    if (!webhookSecret || webhookSecret.startsWith('replace_') || webhookSecret.length < 32) {
      sendJson(response, 503, { error: 'Cần cấu hình GHN_WEBHOOK_SECRET dài tối thiểu 32 ký tự.' });
      return true;
    }
    if (!matchesSecret(request.headers['x-ghn-webhook-secret'], webhookSecret)) {
      sendJson(response, 401, { error: 'Webhook GHN không được xác thực.' });
      return true;
    }
    const event = await readWebhookBody(request);
    if (!event || typeof event !== 'object' || Array.isArray(event) || Number(event.ShopID) !== config.shopId) {
      sendJson(response, 400, { error: 'Webhook GHN không hợp lệ hoặc không thuộc shop đã cấu hình.' });
      return true;
    }
    if (!['create', 'switch_status'].includes(event.Type)) {
      sendJson(response, 200, { success: true, ignored: true });
      return true;
    }
    if (typeof event.OrderCode !== 'string' || !/^[A-Z0-9]{4,40}$/.test(event.OrderCode)
      || typeof event.Status !== 'string' || !event.Status.trim() || event.Status.length > 80
      || typeof event.Time !== 'string' || !Number.isFinite(Date.parse(event.Time))) {
      sendJson(response, 400, { error: 'Webhook GHN thiếu thông tin đơn hàng hoặc trạng thái hợp lệ.' });
      return true;
    }

    const invoice = typeof event.ClientOrderCode === 'string' && /^GS[A-F0-9]{24}$/i.test(event.ClientOrderCode)
      ? event.ClientOrderCode.toUpperCase()
      : '';
    const supabase = getSupabase();
    let query = supabase.from('payment_orders').select('invoice,status,ghn_order_code,is_demo');
    query = invoice ? query.eq('invoice', invoice) : query.eq('ghn_order_code', event.OrderCode);
    const { data: order, error: readError } = await query.maybeSingle();
    if (readError) throw new GhnError(503, 'Không đọc được đơn hàng từ cơ sở dữ liệu.');
    if (!order) {
      sendJson(response, 404, { error: 'Chưa tìm thấy đơn hàng GHN tương ứng.' });
      return true;
    }
    if (order.status !== 'paid' || order.is_demo || (order.ghn_order_code && order.ghn_order_code !== event.OrderCode)) {
      sendJson(response, 200, { success: true, ignored: true });
      return true;
    }

    const eventTime = new Date(event.Time).toISOString();
    const eventKey = [event.OrderCode, event.Type, event.Time].join('|');
    const inserted = await recordGhnTrackingEvent({
      invoice: order.invoice,
      orderCode: event.OrderCode,
      eventKey,
      eventType: event.Type,
      status: event.Status.trim(),
      occurredAt: eventTime,
    });
    sendJson(response, 200, { success: true, ...(inserted ? {} : { duplicate: true }) });
  } catch (error) {
    const status = error instanceof GhnError ? error.status : 503;
    const message = error instanceof GhnError ? error.message : 'Không xử lý được webhook GHN.';
    if (!response.headersSent) sendJson(response, status, { error: message });
  }
  return true;
}
