import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { basename, extname, relative, resolve, sep } from 'node:path';
import { getSupabase } from '../src/server/supabase.js';
import { productImageUrl } from '../src/server/product-images.js';

const root = process.cwd();
const supabase = getSupabase();

async function readOptionalJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

function asDate(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

function assertRows(operation, error) {
  if (error) throw new Error(operation + ' failed: ' + (error.message || 'Supabase request failed'));
}

async function migrateCatalog() {
  const catalog = await readOptionalJson(resolve(root, 'src/server/data/db.json'), {});
  if (!Array.isArray(catalog.categories) || !Array.isArray(catalog.products) || !Array.isArray(catalog.sales)) {
    throw new Error('src/server/data/db.json needs categories, products, and sales arrays.');
  }

  const categoryRows = catalog.categories.map((record, position) => ({ id: record.id, position, record }));
  const { error: categoriesError } = await supabase.from('categories').upsert(categoryRows, { onConflict: 'id', ignoreDuplicates: true });
  assertRows('categories import', categoriesError);

  const productRows = [];
  for (let position = 0; position < catalog.products.length; position += 1) {
    const source = catalog.products[position];
    const record = { ...source };
    if (typeof record.image === 'string' && record.image.startsWith('/assets/images/products/')) {
      const imageName = decodeURIComponent(record.image.slice('/assets/images/products/'.length));
      const imageRoot = resolve(root, 'public/assets/images/products');
      const imagePath = resolve(imageRoot, imageName);
      const withinRoot = relative(imageRoot, imagePath);
      if (!withinRoot || withinRoot.startsWith('..' + sep) || withinRoot === '..' || imagePath === imageRoot) {
        throw new Error('A product image path resolves outside public/assets/images/products.');
      }
      const image = await readFile(imagePath);
      if (image.byteLength > 5 * 1024 * 1024) throw new Error('Product image exceeds the configured 5 MB Storage limit: ' + basename(imagePath));
      const ext = extname(imagePath).toLowerCase();
      const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : null;
      if (!mime) throw new Error('Unsupported product image format: ' + basename(imagePath));
      const storagePath = 'products/catalog/' + record.id + ext;
      const { error: uploadError } = await supabase.storage.from('product-images').upload(storagePath, image, {
        contentType: mime,
        cacheControl: '3600',
        upsert: true,
      });
      assertRows('product image upload', uploadError);
      record.image = productImageUrl(storagePath);
    }

    const processedInvoices = Array.isArray(record.processedPaymentInvoices) ? record.processedPaymentInvoices : [];
    delete record.id;
    delete record.stockQuantity;
    delete record.processedPaymentInvoices;
    productRows.push({
      id: source.id,
      slug: source.slug,
      category_id: source.categoryID,
      stock_quantity: source.stockQuantity,
      processed_payment_invoices: processedInvoices,
      position,
      record,
    });
  }
  const { error: productsError } = await supabase.from('products').upsert(productRows, { onConflict: 'id', ignoreDuplicates: true });
  assertRows('products import', productsError);

  const saleRows = catalog.sales.map((record, position) => ({ id: record.id, position, record }));
  const { error: salesError } = await supabase.from('sales').upsert(saleRows, { onConflict: 'id', ignoreDuplicates: true });
  assertRows('sales import', salesError);
  return { categories: categoryRows.length, products: productRows.length, sales: saleRows.length };
}

async function migrateAccounts() {
  const rows = await readOptionalJson(resolve(root, 'src/server/data/accounts.json'), []);
  if (!Array.isArray(rows)) throw new Error('The local account store must be an array.');
  const avatarRoot = resolve(root, 'src/server/data/avatars');
  const accounts = [];
  let avatars = 0;
  for (const account of rows) {
    if (!account || typeof account.email !== 'string' || typeof account.name !== 'string'
      || typeof account.salt !== 'string' || typeof account.passwordHash !== 'string') continue;
    const email = account.email.trim().toLowerCase();
    let avatarPath = null;
    const oldAvatar = typeof account.avatarId === 'string' ? basename(account.avatarId) : '';
    if (/^[a-f0-9]{64}\.(?:jpg|png|webp)$/.test(oldAvatar)) {
      const sourcePath = resolve(avatarRoot, oldAvatar);
      try {
        await access(sourcePath);
        const image = await readFile(sourcePath);
        if (image.byteLength > 5 * 1024 * 1024) throw new Error('Avatar exceeds the configured 5 MB Storage limit.');
        const ext = extname(oldAvatar).slice(1);
        const mime = ext === 'jpg' ? 'image/jpeg' : 'image/' + ext;
        avatarPath = createHash('sha256').update(email).digest('hex') + '/legacy-' + oldAvatar;
        const { error } = await supabase.storage.from('avatars').upload(avatarPath, image, {
          contentType: mime,
          cacheControl: '3600',
          upsert: true,
        });
        assertRows('avatar upload', error);
        avatars += 1;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    accounts.push({
      email,
      name: account.name,
      role: account.role === 'admin' ? 'admin' : 'user',
      password_salt: account.salt,
      password_hash: account.passwordHash,
      avatar_path: avatarPath,
    });
  }
  if (accounts.length) {
    const { error } = await supabase.from('accounts').upsert(accounts, { onConflict: 'email', ignoreDuplicates: true });
    assertRows('accounts import', error);
  }
  return { accounts: accounts.length, avatars, emails: new Set(accounts.map((account) => account.email)) };
}

async function migratePaymentOrders(accountEmails) {
  const source = await readOptionalJson(resolve(root, 'src/server/data/payment-orders.json'), {});
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('The local payment order store must be an object.');
  const orders = [];
  for (const [key, order] of Object.entries(source)) {
    const invoice = typeof order?.invoice === 'string' ? order.invoice : key;
    if (!/^[A-Z0-9]{6,40}$/.test(invoice) || !Number.isSafeInteger(order?.amount) || order.amount <= 0
      || !Array.isArray(order.items) || !['pending', 'paid', 'paid_stock_issue'].includes(order.status)) continue;
    const items = order.items.filter((item) => item && typeof item.productId === 'string' && typeof item.name === 'string'
      && Number.isSafeInteger(item.quantity) && item.quantity > 0
      && Number.isSafeInteger(item.unitAmount) && item.unitAmount >= 0);
    const total = items.reduce((sum, item) => sum + item.quantity * item.unitAmount, 0);
    if (!items.length || !Number.isSafeInteger(total) || total !== order.amount) continue;
    const accountEmail = typeof order.accountEmail === 'string' ? order.accountEmail.trim().toLowerCase() : '';
    orders.push({
      invoice,
      account_email: accountEmails.has(accountEmail) ? accountEmail : null,
      status: order.status,
      created_at: asDate(order.createdAt) || new Date().toISOString(),
      paid_at: asDate(order.paidAt),
      amount: order.amount,
      currency: order.currency === 'VND' ? 'VND' : 'VND',
      transaction_id: typeof order.transactionId === 'string' && order.transactionId ? order.transactionId : null,
      items,
    });
  }
  if (orders.length) {
    const { error } = await supabase.from('payment_orders').upsert(orders, { onConflict: 'invoice', ignoreDuplicates: true });
    assertRows('payment order import', error);
  }
  return orders.length;
}

const catalog = await migrateCatalog();
const accounts = await migrateAccounts();
const paymentOrders = await migratePaymentOrders(accounts.emails);
console.log(JSON.stringify({ catalog, accounts: { accounts: accounts.accounts, avatars: accounts.avatars }, paymentOrders }, null, 2));
