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
  });
  if (error) throw error;
}

export async function listAccountPaymentOrders(email) {
  const { data, error } = await getSupabase().from('payment_orders')
    .select('*')
    .eq('account_email', email)
    .in('status', ['paid', 'paid_stock_issue'])
    .order('paid_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data.map(paymentOrderFromRow);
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

