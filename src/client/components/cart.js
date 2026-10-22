// Shown when an anonymous visitor tries to use the cart (see features/cart.js).
function renderLoginPrompt() {
  return (
    '<dialog id="login-required-dialog" class="alert-dialog" aria-labelledby="login-required-title" aria-describedby="login-required-text">' +
    '<div class="grid gap-4 p-5">' +
    '<div class="grid gap-1.5"><h2 id="login-required-title" class="text-lg font-semibold tracking-tight">Cần đăng nhập</h2>' +
    '<p id="login-required-text" class="text-sm text-muted">Bạn cần đăng nhập để dùng giỏ hàng và thêm sản phẩm.</p></div>' +
    '<div class="flex justify-end gap-2">' +
    '<button class="inline-flex h-9 items-center rounded-md border border-line px-4 text-sm font-medium hover:bg-panel" type="button" data-login-dismiss>Để sau</button>' +
    '<a class="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text" href="#/login" data-login-dismiss>Đăng nhập</a>' +
    '</div></div></dialog>'
  );
}

export function renderCartWidget() {
  return (
    '<dialog id="cart-dialog" class="cart-dialog rounded-l-2xl bg-surface text-ink" aria-labelledby="cart-title">' +
    '<div class="flex h-full flex-col">' +
    '<header class="flex items-center justify-between border-b border-line px-5 py-4 sm:px-7">' +
    '<div><h2 id="cart-title" class="text-xl font-medium tracking-[-0.03em]">Giỏ hàng</h2><p class="mt-1 text-xs text-muted" data-cart-summary>0 sản phẩm</p></div>' +
    '<button class="grid h-10 w-10 place-items-center text-2xl text-muted hover:text-ink" type="button" data-cart-close aria-label="Đóng giỏ hàng">×</button>' +
    '</header>' +
    '<div class="flex-1 overflow-y-auto px-5 py-2 sm:px-7" data-cart-items></div>' +
    '<footer class="grid gap-3 border-t border-line px-5 py-4 sm:px-7">' +
    '<div class="grid gap-1" data-cart-total></div>' +
    '<button class="inline-flex h-11 w-full items-center justify-center rounded-full bg-accent font-mono text-[11px] uppercase tracking-[0.08em] text-accent-text transition-transform active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-panel disabled:text-muted" type="button" data-cart-checkout disabled>Đặt hàng</button>' +
    '<p class="text-[11px] leading-5 text-muted">Giỏ hàng được lưu trên trình duyệt này; chưa tích hợp thanh toán.</p>' +
    '</footer>' +
    '</div>' +
    '</dialog>' +
    renderLoginPrompt() +
    '<dialog id="checkout-dialog" class="alert-dialog" aria-labelledby="checkout-title"><div class="grid gap-4 p-5" data-checkout-body></div></dialog>' +
    '<div class="cart-toast" data-cart-toast role="status" aria-live="polite" hidden>' +
    '<span data-toast-text></span>' +
    '<button class="font-semibold underline underline-offset-4" type="button" data-cart-open data-toast-action hidden>Xem giỏ</button>' +
    '</div>'
  );
}
