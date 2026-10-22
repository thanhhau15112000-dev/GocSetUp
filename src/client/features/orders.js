import { getPayablePrice } from '../utils/pricing.js';

const storageKey = 'goc-setup-orders-v1';
const maxStoredOrders = 50;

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
