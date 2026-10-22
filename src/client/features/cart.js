import { escapeHtml } from '../utils/html.js';
import { formatStock } from '../utils/inventory.js';
import { getSession } from './auth-storage.js';
import { clearReturnTarget, readReturnTarget, rememberReturnTarget } from './return-target.js';
import { formatPrice, getPayablePrice } from '../utils/pricing.js';
import { renderPriceBlock } from '../components/products.js';
import { rememberPaymentOwner } from './orders.js';

const storageKey = 'goc-setup-cart-v1';
const maxQuantity = 99;
let fallbackCart = [];

export function initializeCartLoginPrompt() {
  const app = document.querySelector('#app');
  const loginDialog = app?.querySelector('#login-required-dialog');
  if (!app || !loginDialog) return;

  let pendingHash = null;
  function handleClick(event) {
    const clickedCart = event.target.closest?.('[data-cart-open]');
    if (clickedCart && !getSession()) {
      pendingHash = window.location.hash;
      if (!loginDialog.open) loginDialog.showModal();
      return;
    }

    const dismiss = event.target.closest?.('[data-login-dismiss]');
    if (!dismiss) return;
    if (dismiss.matches('a') && pendingHash) rememberReturnTarget({ hash: pendingHash, productId: null });
    else clearReturnTarget();
    pendingHash = null;
    loginDialog.close();
  }

  app.addEventListener('click', handleClick);
  return function cleanupCartLoginPrompt() {
    app.removeEventListener('click', handleClick);
  };
}

function cartLimit(product) {
  return Math.min(maxQuantity, product.stockQuantity);
}

function safeReadCart(products) {
  try {
    const savedCart = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(savedCart)) return [];

    const productsById = new Map(products.map((product) => [product.id, product]));
    const merged = new Map();
    savedCart.forEach((item) => {
      if (!item || typeof item.productId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1) return;
      const product = productsById.get(item.productId);
      if (!product) return;
      const limit = cartLimit(product);
      if (limit < 1) return;
      merged.set(item.productId, Math.min((merged.get(item.productId) || 0) + item.quantity, limit));
    });
    fallbackCart = [...merged].map(([productId, quantity]) => ({ productId, quantity }));
    return fallbackCart.map((item) => ({ ...item }));
  } catch {
    return fallbackCart.map((item) => ({ ...item }));
  }
}

// Totals are kept per currency because the catalog mixes VND and USD prices.
function renderTotals(items, productsById) {
  const totals = new Map();
  let unpriced = 0;
  items.forEach((item) => {
    const price = getPayablePrice(productsById.get(item.productId) ?? {});
    if (!price) {
      unpriced += 1;
      return;
    }
    totals.set(price.currency, (totals.get(price.currency) ?? 0) + price.amount * item.quantity);
  });

  const lines = [...totals].map(([currency, amount]) => (
    '<p class="flex items-baseline justify-between font-mono text-sm"><span class="text-[11px] uppercase text-muted">Tạm tính</span><span class="font-semibold tabular-nums">' + escapeHtml(formatPrice({ amount: Math.round(amount * 100) / 100, currency })) + '</span></p>'
  ));
  if (unpriced > 0) lines.push('<p class="text-[11px] text-muted">' + unpriced + ' sản phẩm chưa có giá nên chưa tính vào tạm tính.</p>');
  return lines.join('');
}

function renderItems(items, productsById) {
  if (items.length === 0) {
    return '<p class="py-10 text-center text-sm text-muted">Giỏ hàng đang trống.</p>';
  }

  return items.map((item) => {
    const product = productsById.get(item.productId);
    if (!product) return '';

    const name = escapeHtml(product.name);
    const image = escapeHtml(product.image || '');
    const stock = escapeHtml(formatStock(product.stockQuantity));
    const limit = cartLimit(product);

    return (
      '<article class="flex gap-3 border-b border-line py-4">' +
      '<img class="h-20 w-20 shrink-0 rounded-lg border border-line bg-white object-contain" src="' + image + '" alt="" loading="lazy" />' +
      '<div class="min-w-0 flex-1">' +
      '<h3 class="text-sm font-medium leading-5">' + name + '</h3>' +
      '<div class="mt-1">' + renderPriceBlock(product, 'text-xs') + '</div>' +
      '<p class="mt-1 text-[10px] text-muted">' + stock + '</p>' +
      '<div class="mt-3 flex items-center justify-between gap-3">' +
      '<div class="inline-flex h-8 items-center rounded-full border border-line">' +
      '<button class="icon-btn h-8 w-8 text-sm" type="button" data-cart-quantity="-1" data-product-id="' + escapeHtml(item.productId) + '" aria-label="Giảm số lượng ' + name + '">−</button>' +
      '<span class="min-w-8 text-center text-xs tabular-nums" aria-label="Số lượng">' + item.quantity + '</span>' +
      '<button class="icon-btn h-8 w-8 text-sm" type="button" data-cart-quantity="1" data-product-id="' + escapeHtml(item.productId) + '" aria-label="Tăng số lượng ' + name + '"' + (item.quantity >= limit ? ' disabled' : '') + '>+</button>' +
      '</div>' +
      '<button class="text-xs text-muted underline underline-offset-4 hover:text-ink" type="button" data-cart-remove data-product-id="' + escapeHtml(item.productId) + '">Xóa</button>' +
      '</div>' +
      '</div>' +
      '</article>'
    );
  }).join('');
}

export function initializeCart(products) {
  const dialog = document.querySelector('#cart-dialog');
  const app = document.querySelector('#app');
  const itemList = dialog?.querySelector('[data-cart-items]');
  const summary = dialog?.querySelector('[data-cart-summary]');
  const totalBox = dialog?.querySelector('[data-cart-total]');
  const loginDialog = app?.querySelector('#login-required-dialog');
  const toast = app?.querySelector('[data-cart-toast]');
  const checkoutDialog = app?.querySelector('#checkout-dialog');
  const checkoutBody = checkoutDialog?.querySelector('[data-checkout-body]');
  const checkoutButton = dialog?.querySelector('[data-cart-checkout]');
  const countBadges = app?.querySelectorAll('[data-cart-count]');
  const openButtons = app?.querySelectorAll('[data-cart-open]');

  if (!app || !dialog || !itemList || !summary || !totalBox || !countBadges?.length || !openButtons?.length) return;

  const productsById = new Map(products.map((product) => [product.id, product]));
  let cart = safeReadCart(products);
  let previousCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  function persist() {
    fallbackCart = cart.map((item) => ({ ...item }));
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(cart));
    } catch {
      // Keep the cart usable in memory when storage is unavailable.
    }
  }

  function render() {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    const countLabel = count + ' sản phẩm';
    countBadges.forEach((badge) => {
      badge.textContent = String(count);
      badge.hidden = count === 0;
      if (count > previousCount) {
        badge.classList.remove('count-pop');
        void badge.offsetWidth;
        badge.classList.add('count-pop');
      }
    });
    previousCount = count;
    summary.textContent = countLabel;
    openButtons.forEach((button) => { button.setAttribute('aria-label', 'Mở giỏ hàng, ' + countLabel); });
    itemList.innerHTML = renderItems(cart, productsById);
    totalBox.innerHTML = renderTotals(cart, productsById);
    if (checkoutButton) checkoutButton.disabled = cart.length === 0;
  }

  let toastTimer = 0;
  function showToast(message, withAction = false) {
    if (!toast) return;
    toast.querySelector('[data-toast-text]').textContent = message;
    toast.querySelector('[data-toast-action]').hidden = !withAction;
    toast.hidden = false;
    toast.classList.remove('is-visible');
    void toast.offsetWidth;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3400);
  }

  // Adding never opens the drawer: the visitor keeps browsing and gets a small confirmation instead.
  function addProduct(productId) {
    const product = productsById.get(productId);
    if (!product) return;

    const limit = cartLimit(product);
    if (limit < 1) {
      showToast('Sản phẩm này hiện đã hết hàng.');
      return;
    }

    const existing = cart.find((item) => item.productId === productId);
    if (existing && existing.quantity >= limit) {
      showToast('Đã đạt số lượng tồn kho của sản phẩm này.');
      return;
    }
    if (existing) existing.quantity += 1;
    else cart.push({ productId, quantity: 1 });
    persist();
    render();
    showToast('Đã thêm ' + product.name + ' vào giỏ.', true);
  }

  // The visitor chose "Đăng nhập" in the prompt: remember the page and the product they wanted.
  let pendingTarget = null;

  const dialogButton = 'inline-flex h-9 items-center rounded-md px-4 text-sm font-medium';

  function showCheckoutConfirm() {
    if (!checkoutDialog || !checkoutBody || cart.length === 0) return;

    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    checkoutBody.innerHTML =
      '<div class="grid gap-1.5"><h2 id="checkout-title" class="text-lg font-semibold tracking-tight">Tạm tính đơn hàng</h2>' +
      '<p class="text-sm text-muted">' + count + ' sản phẩm trong đơn.</p></div>' +
      '<div class="grid gap-1 rounded-lg border border-line p-3">' + renderTotals(cart, productsById) + '</div>' +
      '<p class="text-xs text-muted">M sẽ hoàn tất thanh toán trên SePay Sandbox. Tồn kho chỉ trừ sau khi SePay xác nhận giao dịch.</p>' +
      '<div class="flex justify-end gap-2"><button class="' + dialogButton + ' border border-line hover:bg-panel" type="button" data-checkout-cancel>Quay lại</button>' +
      '<button class="' + dialogButton + ' bg-accent text-accent-text" type="button" data-checkout-confirm>Tiếp tục thanh toán</button></div>';
    dialog.close();
    checkoutDialog.showModal();
  }

  async function confirmCheckout(button) {
    const session = getSession();
    if (!session || !checkoutBody || cart.length === 0) return;

    button.disabled = true;
    button.textContent = 'Đang kết nối…';
    try {
      const response = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ items: cart.map(({ productId, quantity }) => ({ productId, quantity })) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Chưa tạo được đơn thanh toán. Thử lại nhé.');
      if (result.action !== 'https://pay-sandbox.sepay.vn/v1/checkout/init'
        || !result.fields || typeof result.fields !== 'object') {
        throw new Error('Phản hồi checkout SePay không hợp lệ.');
      }
      rememberPaymentOwner(result.fields.order_invoice_number, session.email);

      const form = document.createElement('form');
      form.method = 'POST';
      form.action = result.action;
      form.hidden = true;
      Object.entries(result.fields).forEach(([name, value]) => {
        if (typeof value !== 'string') return;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.append(input);
      });
      document.body.append(form);
      form.submit();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Chưa tạo được đơn thanh toán. Thử lại nhé.';
      checkoutBody.querySelector('[data-checkout-error]')?.remove();
      const notice = document.createElement('p');
      notice.className = 'rounded-md border border-sale bg-panel p-3 text-sm text-sale';
      notice.dataset.checkoutError = '';
      notice.setAttribute('role', 'alert');
      notice.textContent = message;
      checkoutBody.prepend(notice);
      button.disabled = false;
      button.textContent = 'Thử lại';
    }
  }

  function openDialog() {
    if (!dialog.open) dialog.showModal();
  }

  function handleClick(event) {
    const dismiss = event.target.closest('[data-login-dismiss]');
    if (dismiss) {
      if (dismiss.matches('a') && pendingTarget) rememberReturnTarget(pendingTarget);
      else clearReturnTarget();
      pendingTarget = null;
      loginDialog?.close();
      return;
    }

    const target = event.target.closest('button');
    if (!target) return;

    const cartTrigger = event.target.closest('[data-cart-open]');
    if (cartTrigger && !getSession()) {
      pendingTarget = { hash: window.location.hash, productId: null };
      if (loginDialog && !loginDialog.open) loginDialog.showModal();
      return;
    }

    if (target.matches('[data-checkout-cancel], [data-checkout-close]')) {
      checkoutDialog?.close();
      if (target.matches('[data-checkout-cancel]')) openDialog();
      return;
    }
    if (target.matches('[data-checkout-confirm]')) {
      void confirmCheckout(target);
      return;
    }
    if (target.matches('[data-cart-checkout]')) {
      showCheckoutConfirm();
      return;
    }

    // Anonymous visitors can browse, but the cart (opening it or adding to it) needs an account.
    if (!getSession() && target.matches('[data-cart-add]')) {
      pendingTarget = { hash: window.location.hash, productId: target.matches('[data-cart-add]') ? target.dataset.productId : null };
      if (loginDialog && !loginDialog.open) loginDialog.showModal();
      return;
    }

    if (target.matches('[data-cart-open]')) {
      openDialog();
      return;
    }

    if (target.matches('[data-cart-close]')) {
      dialog.close();
      return;
    }

    if (target.matches('[data-cart-add]')) {
      addProduct(target.dataset.productId);
      return;
    }

    if (target.matches('[data-cart-quantity]')) {
      const item = cart.find((entry) => entry.productId === target.dataset.productId);
      if (!item) return;
      const product = productsById.get(item.productId);
      if (!product) return;
      item.quantity = Math.min(item.quantity + Number(target.dataset.cartQuantity), cartLimit(product));
      cart = cart.filter((entry) => entry.quantity > 0);
      persist();
      render();
      return;
    }

    if (target.matches('[data-cart-remove]')) {
      cart = cart.filter((item) => item.productId !== target.dataset.productId);
      persist();
      render();
    }
  }

  function handleBackdropClick(event) {
    if (event.target === dialog) dialog.close();
  }

  app.addEventListener('click', handleClick);
  dialog.addEventListener('click', handleBackdropClick);
  function handleStorage(event) {
    if (event.key !== storageKey) return;
    cart = safeReadCart(products);
    render();
  }
  window.addEventListener('storage', handleStorage);
  persist();
  render();

  // Returning from the login page: add the product the visitor was trying to add, once.
  const returnTarget = readReturnTarget();
  if (returnTarget && getSession()) {
    clearReturnTarget();
    if (returnTarget.productId) addProduct(returnTarget.productId);
  }

  return function cleanupCart() {
    clearTimeout(toastTimer);
    app.removeEventListener('click', handleClick);
    dialog.removeEventListener('click', handleBackdropClick);
    window.removeEventListener('storage', handleStorage);
  };
}
