import { renderTopBar, renderSidebar } from '/src/client/components/navigation.js';
import { initializeMobileNavigation } from '/src/client/features/mobile-navigation.js';
import { initializeThemeToggle } from '/src/client/features/theme.js';

// Same header as the app; links go back through '/' because this page sits outside the hash router.
document.querySelector('[data-site-chrome]').innerHTML =
  renderTopBar({ basePath: '/', withShopTools: false }) + renderSidebar({ basePath: '/' });
initializeMobileNavigation();
initializeThemeToggle();

const params = new URLSearchParams(window.location.search);
const invoice = (params.get('invoice') ?? '').trim().toUpperCase();
const returnResult = params.get('result') ?? '';
const cartStorageKey = 'goc-setup-cart-v1';
const processedPaymentsKey = 'goc-setup-processed-payments-v1';
const statusTitle = document.querySelector('#payment-status-title');
const statusDescription = document.querySelector('#payment-status-description');
const statusIndicator = document.querySelector('.status-indicator');
const orderCode = document.querySelector('#order-code');
const orderAmount = document.querySelector('#order-amount');
const invoiceDocument = document.querySelector('#invoice-document');
const invoiceCode = document.querySelector('#invoice-code');
const invoicePaidAt = document.querySelector('#invoice-paid-at');
const invoiceStatus = document.querySelector('#invoice-status');
const invoiceItems = document.querySelector('#invoice-items');
const invoiceTotal = document.querySelector('#invoice-total');
const saveInvoiceButton = document.querySelector('#save-invoice');
const pageTitle = document.querySelector('#checkout-page-title');
const introDescription = document.querySelector('#checkout-intro-description');

function formatVnd(amount) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

function setStatus(state, title, description) {
  statusIndicator.dataset.state = state;
  statusTitle.textContent = title;
  statusDescription.textContent = description;
}

function clearPurchasedCartItems(order) {
  try {
    let processed = [];
    try {
      const savedProcessed = JSON.parse(localStorage.getItem(processedPaymentsKey) || '[]');
      if (Array.isArray(savedProcessed)) processed = savedProcessed;
    } catch {
      // A malformed idempotency list should not keep a confirmed purchase in the cart.
    }
    if (processed.includes(order.invoice)) return;

    const previousCart = localStorage.getItem(cartStorageKey);
    const cart = JSON.parse(previousCart || '[]');
    if (!Array.isArray(cart)) return;

    const purchased = new Map(order.items.map((item) => [item.productId, item.quantity]));
    const remaining = cart.flatMap((item) => {
      if (!item || typeof item.productId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1) return [];
      const availableToRemove = purchased.get(item.productId) || 0;
      const removed = Math.min(item.quantity, availableToRemove);
      purchased.set(item.productId, availableToRemove - removed);
      const quantity = item.quantity - removed;
      if (quantity <= 0) return [];
      return [{ productId: item.productId, quantity }];
    });

    localStorage.setItem(cartStorageKey, JSON.stringify(remaining));
    try {
      localStorage.setItem(processedPaymentsKey, JSON.stringify([...processed, order.invoice].slice(-100)));
    } catch (error) {
      if (previousCart === null) localStorage.removeItem(cartStorageKey);
      else localStorage.setItem(cartStorageKey, previousCart);
      throw error;
    }
  } catch {
    // Payment status is authoritative on the server; local cart cleanup is best-effort.
  }
}

function recordConfirmedPayment(order) {
  clearPurchasedCartItems(order);
}

function displayOrder(order) {
  orderCode.textContent = order.invoice;
  orderAmount.textContent = formatVnd(order.amount);
}

function renderInvoice(order) {
  if (!Array.isArray(order.items) || !Number.isSafeInteger(order.amount)
    || order.items.some((item) => !item || typeof item.name !== 'string'
      || !Number.isSafeInteger(item.quantity) || item.quantity < 1
      || !Number.isSafeInteger(item.unitAmount) || item.unitAmount < 0)) return false;

  const itemsTotal = order.items.reduce((sum, item) => sum + item.quantity * item.unitAmount, 0);
  if (!Number.isSafeInteger(itemsTotal) || itemsTotal !== order.amount) return false;

  invoiceCode.textContent = order.invoice;
  const paidAt = new Date(order.paidAt);
  invoicePaidAt.textContent = Number.isNaN(paidAt.getTime())
    ? 'Chưa có thời gian thanh toán'
    : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(paidAt);
  invoiceStatus.textContent = order.status === 'paid'
    ? 'Đã thanh toán'
    : 'Đã thanh toán · đang xử lý';
  invoiceItems.replaceChildren(...order.items.map((item) => {
    const row = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    const product = document.createElement('span');
    product.className = 'invoice-product';
    if (typeof item.image === 'string' && item.image) {
      const image = document.createElement('img');
      image.className = 'invoice-product-image';
      image.src = item.image;
      image.alt = item.name;
      image.loading = 'eager';
      image.addEventListener('error', () => image.remove(), { once: true });
      product.append(image);
    }
    const productName = document.createElement('span');
    productName.textContent = item.name;
    product.append(productName);
    name.append(product);
    const quantity = document.createElement('td');
    quantity.textContent = String(item.quantity);
    const unitAmount = document.createElement('td');
    unitAmount.textContent = formatVnd(item.unitAmount);
    const lineTotal = document.createElement('td');
    lineTotal.textContent = formatVnd(item.unitAmount * item.quantity);
    row.append(name, quantity, unitAmount, lineTotal);
    return row;
  }));
  invoiceTotal.textContent = formatVnd(order.amount);
  invoiceDocument.hidden = false;
  document.body.dataset.checkoutView = 'invoice';
  saveInvoiceButton.hidden = false;
  return true;
}

saveInvoiceButton?.addEventListener('click', () => window.print());

async function pollPaymentStatus() {
  if (!/^GS[A-F0-9]{24}$/.test(invoice)) {
    orderCode.textContent = 'Chưa có mã đơn';
    orderAmount.textContent = 'Chưa có số tiền';
    setStatus('error', 'Không tìm thấy mã đơn', 'Quay lại cửa hàng và tạo đơn thanh toán mới.');
    return;
  }

  orderCode.textContent = invoice;
  if (returnResult === 'cancelled') {
    setStatus('pending', 'Đang chờ xác nhận', 'Nếu bạn đã chuyển khoản, trạng thái sẽ tự cập nhật.');
  } else if (returnResult === 'error') {
    setStatus('pending', 'Đang kiểm tra giao dịch', 'Trạng thái sẽ tự cập nhật.');
  } else {
    setStatus('pending', 'Đang chờ xác nhận', 'Trạng thái sẽ tự cập nhật.');
  }

  let attempt = 0;
  while (true) {
    try {
      const response = await fetch('/api/payments/' + encodeURIComponent(invoice), {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      const order = await response.json().catch(() => ({}));
      if (response.status === 404) {
        setStatus('error', 'Không tìm thấy đơn hàng', 'Tạo lại đơn từ giỏ hàng rồi thử thanh toán lần nữa.');
        return;
      }
      if (!response.ok) throw new Error(order.error || 'Không kiểm tra được trạng thái đơn.');

      displayOrder(order);
      if (order.status === 'paid') {
        recordConfirmedPayment(order);
        renderInvoice(order);
        pageTitle.textContent = 'Thanh toán thành công';
        introDescription.textContent = 'Cảm ơn bạn đã mua hàng.';
        setStatus('paid', 'Đã thanh toán', 'Đơn hàng đã được xác nhận.');
        return;
      }
      if (order.status === 'paid_stock_issue') {
        recordConfirmedPayment(order);
        renderInvoice(order);
        pageTitle.textContent = 'Đã nhận thanh toán';
        introDescription.textContent = 'Một số sản phẩm vừa hết hàng.';
        setStatus('error', 'Đơn cần xử lý', 'Liên hệ cửa hàng kèm mã đơn để được hỗ trợ.');
        return;
      }
      if (order.status !== 'pending') {
        setStatus('error', 'Trạng thái đơn không xác định', 'Liên hệ cửa hàng kèm mã đơn để được hỗ trợ.');
        return;
      }
    } catch {
      // A temporary network error does not change payment state; retry while the page is open.
    }

    attempt += 1;
    await new Promise((resolve) => setTimeout(resolve, attempt < 30 ? 2000 : 5000));
  }
}

void pollPaymentStatus();
