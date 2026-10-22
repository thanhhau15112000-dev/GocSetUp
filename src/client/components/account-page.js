import { getPurchaseHistory } from '../features/orders.js';
import { escapeHtml } from '../utils/html.js';

const mono = 'font-mono text-[10px] uppercase tracking-[0.1em]';

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Chưa có thời gian'
    : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

function formatVnd(value) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
}

export function renderPurchaseHistory(email) {
  const orders = getPurchaseHistory(email);
  if (orders.length === 0) {
    return '<div class="border-y border-line py-12 text-center"><p class="text-lg font-medium tracking-[-0.02em]">Chưa có đơn hàng nào</p>' +
      '<p class="mt-2 text-sm text-muted">Đơn đã thanh toán sẽ xuất hiện ở đây.</p>' +
      '<a class="mt-5 inline-flex min-h-10 items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-accent-text" href="#featured">Khám phá sản phẩm</a></div>';
  }

  return orders.map((order) => {
    const statusText = order.status === 'paid_stock_issue' ? 'Đã nhận tiền · cần xử lý' : 'Đã thanh toán';
    const statusClass = order.status === 'paid_stock_issue' ? 'text-sale' : 'text-ink';
    const items = order.items.map((item) => (
      '<li class="flex justify-between gap-4 py-2 text-sm"><span class="min-w-0 truncate">' + escapeHtml(item.name) + '</span>' +
      '<span class="shrink-0 text-muted">×' + escapeHtml(item.quantity) + '</span></li>'
    )).join('');
    const invoiceUrl = '/checkout?invoice=' + encodeURIComponent(order.invoice);

    return '<article class="grid gap-4 border-b border-line py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-8">' +
      '<div class="min-w-0"><div class="flex flex-wrap items-center gap-x-3 gap-y-1">' +
      '<span class="' + mono + ' text-muted">' + escapeHtml(order.invoice) + '</span>' +
      '<span class="text-xs ' + statusClass + '">' + statusText + '</span></div>' +
      '<p class="mt-2 text-xs text-muted">' + escapeHtml(formatDate(order.paidAt || order.createdAt)) + '</p>' +
      '<ul class="mt-3 divide-y divide-line">' + items + '</ul></div>' +
      '<div class="flex items-end justify-between gap-4 sm:min-w-40 sm:flex-col sm:items-end">' +
      '<p class="text-base font-semibold tabular-nums">' + escapeHtml(formatVnd(order.amount)) + '</p>' +
      '<a class="text-xs font-medium underline underline-offset-4 hover:text-muted" href="' + invoiceUrl + '">Xem hóa đơn</a></div>' +
      '</article>';
  }).join('');
}

export function renderAccountPage(session) {
  return '<main class="min-h-dvh bg-paper px-4 pb-20 pt-20 text-ink sm:px-6 sm:pt-24">' +
    '<header class="fixed inset-x-0 top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-paper/90 px-4 backdrop-blur sm:px-6">' +
    '<a href="/#overview" class="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">Góc Setup</a>' +
    '<div class="flex items-center gap-4"><a href="/#overview" class="text-xs text-muted transition-colors hover:text-ink">Cửa hàng</a>' +
    '<button class="icon-btn grid h-8 w-8 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-panel" type="button" data-theme-toggle aria-label="Đổi giao diện sáng hoặc tối" title="Đổi giao diện sáng hoặc tối"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/></svg></button></div></header>' +
    '<section class="mx-auto max-w-4xl" aria-labelledby="account-title">' +
    '<p class="' + mono + ' text-muted">TÀI KHOẢN / ĐƠN HÀNG</p>' +
    '<div class="mt-4 flex flex-wrap items-end justify-between gap-5 border-b border-line pb-7">' +
    '<div><h1 id="account-title" class="text-3xl font-medium tracking-[-0.045em] sm:text-4xl">Lịch sử mua hàng</h1>' +
    '<p class="mt-2 text-sm text-muted">' + escapeHtml(session.name) + ' · ' + escapeHtml(session.email) + '</p></div>' +
    '<a class="text-xs text-muted underline underline-offset-4 hover:text-ink" href="#/logout">Đăng xuất</a></div>' +
    '<p class="mt-5 max-w-2xl text-xs leading-5 text-muted">Lịch sử mua hàng được lưu trên trình duyệt này. Đơn chỉ ghi nhận sau khi SePay xác nhận thanh toán.</p>' +
    '<div class="mt-7" data-purchase-history aria-live="polite">' + renderPurchaseHistory(session.email) + '</div>' +
    '</section></main>';
}
