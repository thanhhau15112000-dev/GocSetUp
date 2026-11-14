import { escapeHtml } from '../utils/html.js';
import { formatStock } from '../utils/inventory.js';
import { getAuthToken, getSession } from './auth-storage.js';
import { clearReturnTarget, readReturnTarget, rememberReturnTarget } from './return-target.js';
import { formatPrice, getPayablePrice } from '../utils/pricing.js';
import { renderPriceBlock } from '../components/products.js';
import { loadShippingAddressChoices, renderShippingAddressFields, saveShippingAddress } from '../components/shipping-address.js';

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

function renderTotals(items, productsById, quote = null, includeShipping = false) {
  let total = 0;
  let priced = 0;
  let unpriced = 0;
  items.forEach((item) => {
    const price = getPayablePrice(productsById.get(item.productId) ?? {});
    if (!price) {
      unpriced += 1;
      return;
    }
    priced += 1;
    total += price.amount * item.quantity;
  });

  const lines = priced > 0
    ? ['<p class="flex items-baseline justify-between text-sm"><span class="text-[11px] uppercase text-muted">Tạm tính</span><span class="font-semibold tabular-nums">' + escapeHtml(formatPrice({ amount: total, currency: 'VND' })) + '</span></p>']
    : [];
  if (includeShipping) {
    lines.push('<p class="flex items-baseline justify-between gap-3 text-sm"><span class="text-muted">Phí giao hàng GHN · cửa hàng hỗ trợ</span><span class="shrink-0 tabular-nums">' +
      (Number.isSafeInteger(quote?.shippingFee) ? escapeHtml(formatPrice({ amount: quote.shippingFee, currency: 'VND' })) : 'Chưa tính được') + '</span></p>');
    if (Number.isSafeInteger(quote?.discount) && quote.discount > 0) {
      lines.push('<p class="flex items-baseline justify-between gap-3 text-sm"><span class="text-muted">Giảm mã ' + escapeHtml(quote.code || '') + '</span><span class="shrink-0 tabular-nums">−' + escapeHtml(formatPrice({ amount: quote.discount, currency: 'VND' })) + '</span></p>');
    }
    if (Number.isSafeInteger(quote?.total)) {
      lines.push('<p class="flex items-baseline justify-between gap-3 border-t border-line pt-2 text-sm font-semibold"><span>Tổng thanh toán</span><span class="shrink-0 tabular-nums">' + escapeHtml(formatPrice({ amount: quote.total, currency: 'VND' })) + '</span></p>');
    } else {
      lines.push('<p class="flex items-baseline justify-between gap-3 border-t border-line pt-2 text-sm font-semibold"><span>Tạm tính · chưa gồm giao hàng</span><span class="shrink-0 tabular-nums">' + escapeHtml(formatPrice({ amount: total, currency: 'VND' })) + '</span></p>');
    }
  }
  if (unpriced > 0) lines.push('<p class="text-[11px] text-muted">' + unpriced + ' sản phẩm chưa có giá.</p>');
  return lines.join('');
}

function renderCheckoutItems(items, productsById) {
  return items.map((item) => {
    const product = productsById.get(item.productId);
    if (!product) return '';
    const price = getPayablePrice(product);
    const lineAmount = price ? formatPrice({ amount: price.amount * item.quantity, currency: price.currency || 'VND' }) : 'Chưa có giá';
    return '<li class="flex items-start justify-between gap-3 border-b border-line py-2.5 last:border-b-0">' +
      '<span class="min-w-0"><span class="block truncate text-sm font-medium">' + escapeHtml(product.name || 'Sản phẩm') + '</span>' +
      '<span class="mt-1 block text-xs text-muted">Số lượng ' + item.quantity + '</span></span>' +
      '<span class="shrink-0 text-right text-sm font-medium tabular-nums">' + escapeHtml(lineAmount) + '</span></li>';
  }).join('');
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

// Coupon field in the confirm dialog. The server checks the code; the client only shows the result.
function renderCouponForm() {
  return '<form class="grid gap-2" data-checkout-coupon-form>' +
    '<label class="text-xs font-medium" for="checkout-coupon-code">Mã giảm giá</label>' +
    '<div class="flex gap-2"><input class="h-9 min-w-0 flex-1 rounded-md border border-line bg-surface px-3 text-sm uppercase outline-none focus:border-ink" id="checkout-coupon-code" name="code" maxlength="30" autocomplete="off" spellcheck="false" />' +
    '<button class="inline-flex h-9 shrink-0 items-center rounded-md border border-line px-4 text-sm font-medium hover:bg-panel" type="submit">Áp dụng</button></div>' +
    '<p class="min-h-4 text-xs text-muted" data-checkout-coupon-status role="status" aria-live="polite"></p></form>';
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
  let checkoutAddressFallback = false;
  let checkoutFallbackAddress = null;
  let checkoutQuote = null;
  let checkoutQuoteRequest = 0;
  let checkoutQuoteTimer = 0;

  if (!app || !dialog || !itemList || !summary || !totalBox || !countBadges?.length || !openButtons?.length) return;

  const productsById = new Map(products.map((product) => [product.id, product]));
  let cart = safeReadCart(products);
  let previousCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  let appliedCoupon = null; // Checked by the server again at checkout.

  function readCheckoutAddress() {
    if (checkoutAddressFallback) return checkoutFallbackAddress;
    const container = checkoutBody?.querySelector('[data-checkout-address-fields]');
    if (!container) return null;
    const field = (name) => container.querySelector('[name="' + name + '"]')?.value?.trim() ?? '';
    return {
      recipientName: field('recipientName'),
      recipientPhone: field('recipientPhone'),
      addressLine: field('addressLine'),
      provinceId: field('provinceId'),
      wardId: field('wardId'),
    };
  }

  function addressHasRequiredValues(address) {
    return Boolean(address?.recipientName && address?.recipientPhone && address?.addressLine && address?.provinceId && address?.wardId);
  }

  function setCheckoutQuoteStatus(message, tone = 'muted') {
    const status = checkoutBody?.querySelector('[data-checkout-shipping-status]');
    if (!status) return;
    status.textContent = message;
    status.className = 'min-h-5 text-xs leading-5 ' + (tone === 'error' ? 'text-sale' : tone === 'success' ? 'text-success' : 'text-muted');
  }

  function setCouponStatus(message, tone = 'muted') {
    const status = checkoutBody?.querySelector('[data-checkout-coupon-status]');
    if (!status) return;
    status.textContent = message;
    status.className = 'min-h-4 text-xs ' + (tone === 'error' ? 'text-sale' : tone === 'success' ? 'text-success' : 'text-muted');
  }

  function updateCheckoutTotals() {
    const totals = checkoutBody?.querySelector('[data-checkout-totals]');
    if (totals) totals.innerHTML = renderTotals(cart, productsById, checkoutQuote, true);
  }

  async function requestCheckoutQuote(couponCode) {
    const address = readCheckoutAddress();
    if (!addressHasRequiredValues(address)) throw new Error('Nhập đủ địa chỉ nhận hàng để tính phí GHN.');
    const response = await fetch('/api/payments/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + getAuthToken() },
      body: JSON.stringify({
        items: cart.map(({ productId, quantity }) => ({ productId, quantity })),
        address,
        ...(couponCode ? { couponCode } : {}),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || 'Chưa tính được phí GHN.');
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function quotedDeliveryLabel(result) {
    if (!result.expectedDeliveryAt || !Number.isFinite(Date.parse(result.expectedDeliveryAt))) return 'Phí GHN tạm tính; cửa hàng thanh toán phí vận chuyển.';
    const date = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium' }).format(new Date(result.expectedDeliveryAt));
    return 'Phí GHN tạm tính · dự kiến giao ' + date + ' · cửa hàng thanh toán phí vận chuyển.';
  }

  async function refreshCheckoutQuote() {
    const requestId = ++checkoutQuoteRequest;
    const address = readCheckoutAddress();
    const confirmButton = checkoutBody?.querySelector('[data-checkout-confirm]');
    const retryButton = checkoutBody?.querySelector('[data-checkout-quote-retry]');
    if (!addressHasRequiredValues(address)) {
      checkoutQuote = null;
      updateCheckoutTotals();
      setCheckoutQuoteStatus('Nhập đủ địa chỉ nhận hàng để tính phí GHN.');
      if (confirmButton) confirmButton.disabled = true;
      if (retryButton) retryButton.hidden = true;
      return;
    }

    checkoutQuote = null;
    updateCheckoutTotals();
    setCheckoutQuoteStatus('Đang lấy phí GHN theo địa chỉ…');
    if (confirmButton) confirmButton.disabled = true;
    if (retryButton) retryButton.hidden = true;
    try {
      const result = await requestCheckoutQuote(appliedCoupon);
      if (requestId !== checkoutQuoteRequest || !checkoutDialog?.open) return;
      checkoutQuote = result;
      appliedCoupon = result.code || null;
      updateCheckoutTotals();
      setCheckoutQuoteStatus(quotedDeliveryLabel(result), 'success');
      if (retryButton) retryButton.hidden = true;
      if (confirmButton) confirmButton.disabled = false;
    } catch (error) {
      if (requestId !== checkoutQuoteRequest || !checkoutDialog?.open) return;
      checkoutQuote = null;
      updateCheckoutTotals();
      setCheckoutQuoteStatus((error instanceof Error ? error.message : 'Chưa tính được phí GHN.') + ' Checkout vẫn dùng được vì cửa hàng thanh toán phí vận chuyển.', 'error');
      if (retryButton) retryButton.hidden = false;
      if (confirmButton) confirmButton.disabled = false;
    }
  }

  function scheduleCheckoutQuote() {
    if (!checkoutDialog?.open) return;
    checkoutQuoteRequest += 1;
    clearTimeout(checkoutQuoteTimer);
    checkoutQuote = null;
    updateCheckoutTotals();
    setCheckoutQuoteStatus('Địa chỉ vừa thay đổi. Đang chờ tính lại phí GHN…');
    const confirmButton = checkoutBody?.querySelector('[data-checkout-confirm]');
    if (confirmButton) confirmButton.disabled = true;
    checkoutQuoteTimer = setTimeout(() => { void refreshCheckoutQuote(); }, 450);
  }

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

  async function showCheckoutConfirm() {
    if (!checkoutDialog || !checkoutBody || cart.length === 0) return;
    appliedCoupon = null;
    checkoutAddressFallback = false;
    checkoutFallbackAddress = null;
    checkoutQuote = null;

    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    checkoutBody.innerHTML =
      '<header class="checkout-confirm-heading"><div><p class="text-[10px] font-medium uppercase tracking-[0.1em] text-muted">HOÀN TẤT ĐƠN HÀNG</p>' +
      '<h2 id="checkout-title" class="mt-1 text-xl font-semibold tracking-[-0.03em]">Xác nhận đơn hàng</h2>' +
      '<p class="mt-1 text-sm text-muted">' + count + ' sản phẩm · kiểm tra địa chỉ trước khi thanh toán</p></div>' +
      '<button class="grid h-9 w-9 shrink-0 place-items-center rounded-full text-xl text-muted hover:bg-panel hover:text-ink" type="button" data-checkout-close aria-label="Đóng xác nhận đơn">×</button></header>' +
      '<div class="checkout-confirm-layout">' +
      '<div class="checkout-confirm-main">' +
      '<section class="grid gap-3 rounded-xl border border-line bg-surface p-4" aria-labelledby="checkout-address-title">' +
      '<div><p class="text-[10px] font-medium uppercase tracking-[0.1em] text-muted">GIAO HÀNG</p><h3 id="checkout-address-title" class="mt-1 text-sm font-semibold">Địa chỉ nhận hàng</h3>' +
      '<p class="mt-1 text-xs text-muted">Địa chỉ này sẽ được lưu làm địa chỉ mặc định cho tài khoản.</p></div>' +
      '<div data-checkout-address-fields><p class="text-sm text-muted">Đang tải địa chỉ…</p></div>' +
      '<p class="min-h-5 text-xs leading-5 text-muted" data-checkout-shipping-status role="status" aria-live="polite">Nhập địa chỉ để xem phí GHN tạm tính.</p>' +
      '<p class="text-xs leading-5 text-muted">Ước tính theo gói chuẩn 500 g mỗi sản phẩm, 25 × 20 × 8 cm; phí thực tế được cửa hàng xác nhận khi đóng gói.</p>' +
      '<button class="justify-self-start text-xs text-muted underline underline-offset-4 hover:text-ink" type="button" data-checkout-quote-retry hidden>Thử tính lại phí GHN</button></section>' +
      '<section class="grid gap-3 rounded-xl border border-line bg-surface p-4" aria-label="Mã giảm giá">' + renderCouponForm() + '</section>' +
      '<p class="text-xs leading-5 text-muted">Thanh toán bằng chuyển khoản qua SePay. Phí GHN hiển thị để tham khảo; cửa hàng thanh toán phí vận chuyển.</p></div>' +
      '<aside class="checkout-confirm-summary" aria-labelledby="checkout-summary-title">' +
      '<div class="flex items-center justify-between gap-3"><h3 id="checkout-summary-title" class="text-sm font-semibold">Tóm tắt đơn</h3><span class="text-xs text-muted">' + count + ' sản phẩm</span></div>' +
      '<ul class="checkout-confirm-items">' + renderCheckoutItems(cart, productsById) + '</ul>' +
      '<div class="grid gap-2 border-t border-line pt-3" data-checkout-totals>' + renderTotals(cart, productsById, null, true) + '</div>' +
      '<div class="mt-4 flex items-center gap-2 border-t border-line pt-3 text-xs text-muted"><span class="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line font-mono text-[9px]">SP</span><span>Thanh toán bảo mật qua SePay</span></div></aside></div>' +
      '<footer class="checkout-confirm-actions"><button class="' + dialogButton + ' border border-line hover:bg-panel" type="button" data-checkout-cancel>Quay lại giỏ hàng</button>' +
      '<button class="inline-flex min-h-10 items-center justify-center rounded-md bg-accent px-5 text-sm font-medium text-accent-text hover:opacity-90 disabled:cursor-wait disabled:opacity-50" type="button" data-checkout-confirm disabled>Đang tải địa chỉ…</button></footer>';
    dialog.close();
    checkoutDialog.showModal();
    const addressFields = checkoutBody.querySelector('[data-checkout-address-fields]');
    const confirmButton = checkoutBody.querySelector('[data-checkout-confirm]');
    let savedAddress = null;
    try {
      const response = await fetch('/api/account/address', {
        headers: { Authorization: 'Bearer ' + getAuthToken(), Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Không tải được địa chỉ nhận hàng.');
      savedAddress = payload.address || null;
      if (!checkoutDialog.open || !addressFields || !confirmButton) return;
      addressFields.innerHTML = renderShippingAddressFields(savedAddress);
      await loadShippingAddressChoices(addressFields, getAuthToken(), savedAddress);
      if (!checkoutDialog.open) return;
      confirmButton.textContent = savedAddress ? 'Lưu địa chỉ và tiếp tục' : 'Lưu địa chỉ và thanh toán';
      await refreshCheckoutQuote();
    } catch (error) {
      if (!checkoutDialog.open || !addressFields || !confirmButton) return;
      if (savedAddress) {
        checkoutAddressFallback = true;
        checkoutFallbackAddress = savedAddress;
        addressFields.innerHTML = '<div class="grid gap-1 text-sm"><p class="font-medium">' + escapeHtml(savedAddress.recipientName || '') + ' · ' +
          escapeHtml(savedAddress.recipientPhone || '') + '</p><p>' + escapeHtml([savedAddress.addressLine, savedAddress.wardName, savedAddress.provinceName].filter(Boolean).join(', ')) +
          '</p><p class="text-xs text-muted" role="status">Đang dùng địa chỉ đã lưu. Danh mục địa chỉ GHN chưa tải được nên chưa thể sửa.</p></div>';
        confirmButton.textContent = 'Tiếp tục thanh toán';
        await refreshCheckoutQuote();
        return;
      }
      addressFields.innerHTML = '<p class="text-sm text-sale" role="alert">' + escapeHtml(error.message || 'Không tải được địa chỉ nhận hàng.') +
        ' Hãy kiểm tra kết nối GHN rồi thử lại.</p>';
      confirmButton.disabled = true;
      confirmButton.textContent = 'Chưa thể tiếp tục';
      setCheckoutQuoteStatus('Chưa tải được danh mục tỉnh/thành và phường/xã của GHN.', 'error');
    }
  }

  async function confirmCheckout(button) {
    const session = getSession();
    if (!session || !checkoutBody || cart.length === 0) return;

    const addressFields = checkoutBody.querySelector('[data-checkout-address-fields]');
    const controls = [...(addressFields?.querySelectorAll('input, select') ?? [])];
    if (!addressFields || (checkoutAddressFallback
      ? !addressHasRequiredValues(checkoutFallbackAddress)
      : !controls.length || !controls.every((control) => control.reportValidity()))) return;

    button.disabled = true;
    button.textContent = 'Đang kết nối…';
    try {
      if (!checkoutAddressFallback) await saveShippingAddress(addressFields, getAuthToken());
      const response = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + getAuthToken() },
        body: JSON.stringify({ items: cart.map(({ productId, quantity }) => ({ productId, quantity })), ...(appliedCoupon ? { couponCode: appliedCoupon } : {}) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Chưa tạo được đơn thanh toán. Thử lại nhé.');
      if (result.action !== 'https://pay-sandbox.sepay.vn/v1/checkout/init'
        || !result.fields || typeof result.fields !== 'object') {
        throw new Error('Chưa tạo được đơn thanh toán. Thử lại nhé.');
      }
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
      void showCheckoutConfirm();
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

  function handleShippingAddressChange(event) {
    if (event.target.closest?.('[data-shipping-address-fields]')) scheduleCheckoutQuote();
  }

  function handleCheckoutQuoteRetry(event) {
    if (event.target.closest?.('[data-checkout-quote-retry]')) void refreshCheckoutQuote();
  }

  app.addEventListener('click', handleClick);
  checkoutBody?.addEventListener('submit', handleCheckoutBodySubmit);
  checkoutBody?.addEventListener('input', handleShippingAddressChange);
  checkoutBody?.addEventListener('change', handleShippingAddressChange);
  checkoutBody?.addEventListener('click', handleCheckoutQuoteRetry);
  dialog.addEventListener('click', handleBackdropClick);
  // Asks the server whether the typed code applies to the cart, then shows the discount in the dialog.
  async function applyCoupon(form) {
    const button = form.querySelector('button[type="submit"]');
    const code = String(form.elements.namedItem('code')?.value ?? '').trim();
    if (!checkoutBody?.querySelector('[data-checkout-totals]')) return;
    const previousCoupon = appliedCoupon;
    clearTimeout(checkoutQuoteTimer);
    if (!code) {
      appliedCoupon = null;
      setCouponStatus('Đã bỏ mã giảm giá.', 'muted');
      await refreshCheckoutQuote();
      return;
    }
    const requestId = ++checkoutQuoteRequest;
    button.disabled = true;
    setCouponStatus('Đang kiểm tra mã và cập nhật tổng đơn…', 'muted');
    try {
      const result = await requestCheckoutQuote(code);
      if (requestId !== checkoutQuoteRequest) return;
      appliedCoupon = result.code;
      checkoutQuote = result;
      updateCheckoutTotals();
      setCheckoutQuoteStatus(quotedDeliveryLabel(result), 'success');
      setCouponStatus('Đã áp dụng mã ' + result.code + '.', 'success');
    } catch (error) {
      if (requestId === checkoutQuoteRequest) {
        appliedCoupon = previousCoupon;
        setCouponStatus(error instanceof Error ? error.message : 'Không áp dụng được mã này.', 'error');
        if (!checkoutQuote && addressHasRequiredValues(readCheckoutAddress())) await refreshCheckoutQuote();
      }
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  }

  function handleCheckoutBodySubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('[data-checkout-coupon-form]')) return;
    event.preventDefault();
    void applyCoupon(form);
  }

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
    clearTimeout(checkoutQuoteTimer);
    checkoutQuoteRequest += 1;
    app.removeEventListener('click', handleClick);
    dialog.removeEventListener('click', handleBackdropClick);
    checkoutBody?.removeEventListener('submit', handleCheckoutBodySubmit);
    checkoutBody?.removeEventListener('input', handleShippingAddressChange);
    checkoutBody?.removeEventListener('change', handleShippingAddressChange);
    checkoutBody?.removeEventListener('click', handleCheckoutQuoteRetry);
    window.removeEventListener('storage', handleStorage);
  };
}
