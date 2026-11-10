import { getPayablePrice } from '../utils/pricing.js';

const purchaseHistoryKey = 'goc-setup:purchase-history:v1';

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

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

// Old versions cached paid order history in this browser. It is sent once to the
// authenticated server and stored as unverified legacy history, never as revenue.
export function readLegacyPurchaseHistory(email) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(purchaseHistoryKey) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter((order) => order?.email === cleanEmail && typeof order.invoice === 'string'
      && Number.isSafeInteger(order.amount) && order.amount > 0
      && ['paid', 'paid_stock_issue'].includes(order.status) && Array.isArray(order.items));
  } catch {
    return [];
  }
}

export function clearLegacyPurchaseHistory(email) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return false;
  try {
    const saved = JSON.parse(window.localStorage.getItem(purchaseHistoryKey) || '[]');
    if (!Array.isArray(saved)) return false;
    window.localStorage.setItem(purchaseHistoryKey, JSON.stringify(saved.filter((order) => order?.email !== cleanEmail)));
    return true;
  } catch {
    return false;
  }
}
