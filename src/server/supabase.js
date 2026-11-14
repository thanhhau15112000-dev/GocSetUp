import { createClient } from '@supabase/supabase-js';
import { toProxyImageUrl } from './product-images.js';

let client;

export function getSupabase() {
  if (client) return client;
  const url = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey || serviceKey.startsWith('replace_')) {
    throw new Error('Supabase chưa được cấu hình. Thêm SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY vào .env.');
  }
  client = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  return client;
}

export async function selectAll(table, columns = '*') {
  const rows = [];
  const pageSize = 1000;
  const orderColumn = table === 'accounts' ? 'email' : table === 'payment_orders' ? 'invoice' : 'id';
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await getSupabase().from(table).select(columns)
      .order(orderColumn).range(start, start + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

function rowToCatalogRecord(collection, row) {
  if (collection !== 'products') return row.record;
  return {
    ...row.record,
    id: row.id,
    image: toProxyImageUrl(row.record.image, process.env.SUPABASE_URL?.trim()),
    stockQuantity: row.stock_quantity,
    processedPaymentInvoices: row.processed_payment_invoices || [],
  };
}

export async function listCatalogRecords(collection) {
  const table = collection;
  const { data, error } = await getSupabase().from(table).select('*').order('position').order('id');
  if (error) throw error;
  return data.map((row) => rowToCatalogRecord(collection, row));
}

export async function getCatalogRecord(collection, id) {
  const { data, error } = await getSupabase().from(collection).select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? rowToCatalogRecord(collection, data) : null;
}

function catalogRecordToRow(collection, record, position) {
  if (collection !== 'products') return { id: record.id, position, record };
  const storedRecord = { ...record };
  delete storedRecord.id;
  delete storedRecord.stockQuantity;
  delete storedRecord.processedPaymentInvoices;
  return {
    id: record.id,
    slug: record.slug,
    category_id: record.categoryID,
    stock_quantity: record.stockQuantity,
    processed_payment_invoices: Array.isArray(record.processedPaymentInvoices) ? record.processedPaymentInvoices : [],
    position,
    record: storedRecord,
  };
}

export async function saveCatalogRecord(collection, record, { position, insert = false } = {}) {
  const supabase = getSupabase();
  if (!Number.isSafeInteger(position)) {
    const items = await listCatalogRecords(collection);
    position = insert ? (items.length ? items.length : 0) : Math.max(0, items.findIndex((item) => item.id === record.id));
  }
  const query = insert
    ? supabase.from(collection).insert(catalogRecordToRow(collection, record, position))
    : supabase.from(collection).upsert(catalogRecordToRow(collection, record, position), { onConflict: 'id' });
  const { error } = await query;
  if (error) throw error;
  return record;
}

export async function deleteCatalogRecord(collection, id) {
  const { error } = await getSupabase().from(collection).delete().eq('id', id);
  if (error) throw error;
}

function accountFromRow(row) {
  if (!row) return null;
  return {
    email: row.email,
    name: row.name,
    role: row.role,
    salt: row.password_salt,
    passwordHash: row.password_hash,
    ...(row.avatar_path ? { avatarId: row.avatar_path } : {}),
  };
}

export async function getAccount(email) {
  const { data, error } = await getSupabase().from('accounts').select('*').eq('email', email).maybeSingle();
  if (error) throw error;
  return accountFromRow(data);
}

export async function saveAccount(account) {
  const row = {
    email: account.email,
    name: account.name,
    role: account.role === 'admin' ? 'admin' : 'user',
    password_salt: account.salt,
    password_hash: account.passwordHash,
    avatar_path: account.avatarId || null,
  };
  const { error } = await getSupabase().from('accounts').upsert(row, { onConflict: 'email' });
  if (error) throw error;
}

export async function createAccount(account) {
  const { error } = await getSupabase().from('accounts').insert({
    email: account.email,
    name: account.name,
    role: account.role === 'admin' ? 'admin' : 'user',
    password_salt: account.salt,
    password_hash: account.passwordHash,
    avatar_path: account.avatarId || null,
  });
  if (error) throw error;
}

export async function removeAccount(email) {
  const { error } = await getSupabase().from('accounts').delete().eq('email', email);
  if (error) throw error;
}

function paymentOrderFromRow(row) {
  return {
    invoice: row.invoice,
    status: row.status,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    amount: Number(row.amount),
    currency: row.currency,
    transactionId: row.transaction_id,
    accountEmail: row.account_email,
    items: row.items,
    isDemo: Boolean(row.is_demo),
    shippingAddressSnapshot: row.shipping_address_snapshot || null,
    ghnOrderCode: row.ghn_order_code || null,
    ghnStatus: row.ghn_status || null,
    ghnStatusUpdatedAt: row.ghn_status_updated_at || null,
    ghnShippingFee: row.ghn_shipping_fee === null || row.ghn_shipping_fee === undefined ? null : Number(row.ghn_shipping_fee),
    ghnExpectedDeliveryAt: row.ghn_expected_delivery_at || null,
    ghnParcel: row.ghn_parcel || null,
  };
}

export async function listPaymentOrders() {
  return (await selectAll('payment_orders')).map(paymentOrderFromRow);
}

export async function getPaymentOrder(invoice) {
  const { data, error } = await getSupabase().from('payment_orders').select('*').eq('invoice', invoice).maybeSingle();
  if (error) throw error;
  return data ? paymentOrderFromRow(data) : null;
}

export async function listGhnTrackingEvents(invoices) {
  const keys = [...new Set((Array.isArray(invoices) ? invoices : []).filter((invoice) => typeof invoice === 'string' && invoice))];
  if (keys.length === 0) return new Map();
  const { data, error } = await getSupabase().from('ghn_tracking_events')
    .select('invoice,event_key,event_type,status,occurred_at')
    .in('invoice', keys)
    .order('occurred_at', { ascending: true })
    .order('event_key', { ascending: true });
  if (error) throw error;
  const events = new Map();
  for (const row of data) {
    if (!events.has(row.invoice)) events.set(row.invoice, []);
    events.get(row.invoice).push({
      eventKey: row.event_key,
      eventType: row.event_type,
      status: row.status,
      occurredAt: row.occurred_at,
    });
  }
  return events;
}

export async function listGhnTrackingEventsForOrder(invoice) {
  const events = await listGhnTrackingEvents([invoice]);
  return events.get(invoice) || [];
}

export async function recordGhnTrackingEvent({ invoice, orderCode, eventKey, eventType, status, occurredAt }) {
  const { data, error } = await getSupabase().rpc('record_ghn_tracking_event', {
    p_invoice: invoice,
    p_order_code: orderCode,
    p_event_key: eventKey,
    p_event_type: eventType,
    p_status: status,
    p_occurred_at: occurredAt,
  });
  if (error) throw error;
  return data === true;
}

export async function readAdminAssistantData({ topic, query, invoice, from, to, limit, includeDemo }) {
  const { data, error } = await getSupabase().rpc('admin_ai_read', {
    p_topic: topic,
    p_query: query || null,
    p_invoice: invoice || null,
    p_from: from || null,
    p_to: to || null,
    p_limit: limit,
    p_include_demo: includeDemo === true,
  });
  if (error) throw error;
  return data;
}

export async function getDefaultDeliveryAddress(email) {
  const { data, error } = await getSupabase().from('delivery_addresses').select('*').eq('account_email', email).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    recipientName: data.recipient_name,
    recipientPhone: data.recipient_phone,
    addressLine: data.address_line,
    provinceId: data.province_id,
    provinceName: data.province_name,
    wardId: data.ward_id,
    wardName: data.ward_name,
    updatedAt: data.updated_at,
  };
}

export async function saveDefaultDeliveryAddress(email, address) {
  const { error } = await getSupabase().from('delivery_addresses').upsert({
    account_email: email,
    recipient_name: address.recipientName,
    recipient_phone: address.recipientPhone,
    address_line: address.addressLine,
    province_id: address.provinceId,
    province_name: address.provinceName,
    ward_id: address.wardId,
    ward_name: address.wardName,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'account_email' });
  if (error) throw error;
  return address;
}

export async function savePaymentOrder(order) {
  const { error } = await getSupabase().from('payment_orders').insert({
    invoice: order.invoice,
    account_email: order.accountEmail || null,
    status: order.status,
    created_at: order.createdAt,
    paid_at: order.paidAt || null,
    amount: order.amount,
    currency: order.currency,
    transaction_id: order.transactionId || null,
    items: order.items,
    shipping_address_snapshot: order.shippingAddressSnapshot || null,
    ghn_parcel: order.ghnParcel || null,
  });
  if (error) throw error;
}

export async function listAccountPaymentOrders(email) {
  const { data, error } = await getSupabase().from('payment_orders')
    .select('*')
    .eq('account_email', email)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data.map(paymentOrderFromRow);
}

function customerReturnRequestFromRow(row) {
  return {
    invoice: row.invoice,
    reason: row.reason,
    details: row.details || '',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listAccountReturnRequests(email) {
  const { data, error } = await getSupabase().from('customer_return_requests')
    .select('invoice,reason,details,status,created_at,updated_at')
    .eq('account_email', email)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(customerReturnRequestFromRow);
}

export async function createAccountReturnRequest({ email, invoice, reason, details }) {
  const { data, error } = await getSupabase().from('customer_return_requests')
    .insert({ account_email: email, invoice, reason, details, status: 'requested' })
    .select('invoice,reason,details,status,created_at,updated_at')
    .single();
  if (error) throw error;
  return customerReturnRequestFromRow(data);
}

export async function listCustomerReturnRequests() {
  const { data, error } = await getSupabase().from('customer_return_requests')
    .select('invoice,reason,details,status,created_at,updated_at');
  if (error) throw error;
  return data.map(customerReturnRequestFromRow);
}

export async function updateCustomerReturnRequestStatus(invoice, status, expectedStatus) {
  const { data, error } = await getSupabase().from('customer_return_requests')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('invoice', invoice)
    .eq('status', expectedStatus)
    .select('invoice,reason,details,status,created_at,updated_at')
    .maybeSingle();
  if (error) throw error;
  return data ? customerReturnRequestFromRow(data) : null;
}

export async function listLegacyPurchaseHistory(email) {
  const { data, error } = await getSupabase().from('legacy_purchase_history')
    .select('*').eq('account_email', email).order('paid_at', { ascending: false }).limit(100);
  if (error) throw error;
  return data.map((row) => ({
    invoice: row.invoice,
    status: row.status,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    amount: Number(row.amount),
    currency: row.currency,
    items: row.items,
    legacy: true,
  }));
}

