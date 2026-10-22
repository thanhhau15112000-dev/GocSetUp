import { getPayablePrice } from '../utils/pricing.js';

const storageKey = 'goc-setup-orders-v1';
const purchaseHistoryKey = 'goc-setup:purchase-history:v1';
const paymentOwnersKey = 'goc-setup:payment-owners:v1';
const maxStoredOrders = 50;
const maxStoredPayments = 100;

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

// Pure: turn the cart into an order record. Prices are the ones paid at this moment (sale price when on sale).
export function buildOrder({ cart, productsById, email, now = new Date(), random = Math.random }) {
  const items = [];
  const totals = {};

  cart.forEach((entry) => {
    const product = productsById.get(entry.productId);
    if (!product || !Number.isInteger(entry.quantity) || entry.quantity < 1) return;

    const unit = getPayablePrice(product);
    items.push({ productId: product.id, name: product.name, quantity: entry.quantity, unit });
    if (unit) totals[unit.currency] = Math.round(((totals[unit.currency] ?? 0) + unit.amount * entry.quantity) * 100) / 100;
  });

  const suffix = Math.floor(random() * 36 * 36).toString(36).toUpperCase().padStart(2, '0');
  return {
    id: 'GS-' + now.getTime().toString(36).toUpperCase().slice(-5) + suffix,
    email,
    createdAt: now.toISOString(),
    items,
    totals,
  };
}

// Orders are only kept in this browser (no backend yet); the most recent ones win.
export function saveOrder(order) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
    const orders = Array.isArray(saved) ? saved : [];
    window.localStorage.setItem(storageKey, JSON.stringify([...orders, order].slice(-maxStoredOrders)));
    return true;
  } catch {
    return false;
  }
}

// Payment ownership stays on this browser because account sessions are browser-local too.
export function rememberPaymentOwner(invoice, email) {
  const cleanEmail = normalizeEmail(email);
  if (typeof invoice !== 'string' || !/^GS[A-F0-9]{24}$/.test(invoice) || !cleanEmail) return false;

  try {
    const saved = JSON.parse(window.localStorage.getItem(paymentOwnersKey) || '{}');
    const owners = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    owners[invoice] = cleanEmail;
    const entries = Object.entries(owners).slice(-maxStoredPayments);
    window.localStorage.setItem(paymentOwnersKey, JSON.stringify(Object.fromEntries(entries)));
    return true;
  } catch {
    return false;
  }
}

export function saveConfirmedPayment(order) {
  if (!order || !['paid', 'paid_stock_issue'].includes(order.status)
    || typeof order.invoice !== 'string' || !/^GS[A-F0-9]{24}$/.test(order.invoice)
    || !Number.isSafeInteger(order.amount) || !Array.isArray(order.items)) return false;

  try {
    const rawOwners = JSON.parse(window.localStorage.getItem(paymentOwnersKey) || '{}');
    const owners = rawOwners && typeof rawOwners === 'object' && !Array.isArray(rawOwners) ? rawOwners : {};
    const email = normalizeEmail(owners[order.invoice]);
    if (!email) return false;

    const rawHistory = JSON.parse(window.localStorage.getItem(purchaseHistoryKey) || '[]');
    const history = Array.isArray(rawHistory) ? rawHistory : [];
    const items = order.items.map((item) => {
      if (!item || typeof item.productId !== 'string' || typeof item.name !== 'string'
        || !Number.isSafeInteger(item.quantity) || item.quantity < 1
        || !Number.isSafeInteger(item.unitAmount) || item.unitAmount < 0) {
        throw new Error('Invalid payment item');
      }
      return {
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        unitAmount: item.unitAmount,
      };
    });
    const record = {
      invoice: order.invoice,
      email,
      status: order.status,
      createdAt: typeof order.createdAt === 'string' ? order.createdAt : '',
      paidAt: typeof order.paidAt === 'string' ? order.paidAt : '',
      amount: order.amount,
      currency: 'VND',
      items,
    };
    const nextHistory = [record, ...history.filter((entry) => entry?.invoice !== order.invoice)].slice(0, maxStoredPayments);
    window.localStorage.setItem(purchaseHistoryKey, JSON.stringify(nextHistory));
    delete owners[order.invoice];
    window.localStorage.setItem(paymentOwnersKey, JSON.stringify(owners));
    return true;
  } catch {
    return false;
  }
}

export function getPurchaseHistory(email) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return [];

  try {
    const saved = JSON.parse(window.localStorage.getItem(purchaseHistoryKey) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter((order) => order?.email === cleanEmail && typeof order.invoice === 'string'
      && Number.isSafeInteger(order.amount) && ['paid', 'paid_stock_issue'].includes(order.status)
      && Array.isArray(order.items)).map((order) => ({
      ...order,
      items: order.items.filter((item) => item && typeof item.name === 'string'
        && Number.isSafeInteger(item.quantity) && item.quantity > 0),
    }));
  } catch {
    return [];
  }
}
