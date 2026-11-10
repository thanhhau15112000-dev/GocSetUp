import { getAuthToken, hasAdminSession } from '../features/auth-storage.js';
import { escapeHtml } from '../utils/html.js';
import { renderAppShell } from './app-shell.js';

const mono = 'text-[10px] uppercase tracking-[0.1em]';

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Chưa có thời gian'
    : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

function formatVnd(value) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
}

export function renderPurchaseHistory(orders = []) {
  if (orders.length === 0) {
    return '<div class="border-y border-line py-12 text-center"><p class="text-lg font-medium tracking-[-0.02em]">Chưa có đơn hàng nào</p>' +
      '<p class="mt-2 text-sm text-muted">Đơn đã thanh toán sẽ xuất hiện ở đây.</p>' +
      '<a class="mt-5 inline-flex min-h-10 items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-accent-text" href="#featured">Khám phá sản phẩm</a></div>';
  }

  return orders.map((order) => {
    const statusText = order.legacy ? 'Lịch sử cũ · chưa xác minh'
      : order.status === 'paid_stock_issue' ? 'Đã thanh toán · đang xử lý' : 'Đã thanh toán';
    const statusClass = order.legacy || order.status === 'paid_stock_issue' ? 'text-sale' : 'text-ink';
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
      (order.legacy ? '<span class="text-xs text-muted">Đã nhập từ thiết bị</span>'
        : '<a class="text-xs font-medium underline underline-offset-4 hover:text-muted" href="' + invoiceUrl + '">Xem hóa đơn</a>') + '</div>' +
      '</article>';
  }).join('');
}

export function renderAccountPage(session) {
  const initial = Array.from(session.name.trim())[0] || 'U';
  const avatarControls = getAuthToken()
    ? '<a href="#/profile" class="min-h-10 shrink-0 rounded-full border border-line px-4 py-2 text-sm font-medium hover:bg-quiet">Hồ sơ</a>'
    : '';
  return renderAppShell(
    '<main class="min-h-dvh bg-paper px-4 pb-20 pt-20 text-ink sm:px-6 sm:pt-24">' +
    '<section class="mx-auto max-w-4xl" aria-labelledby="account-title">' +
    '<p class="' + mono + ' text-muted">TÀI KHOẢN / ĐƠN HÀNG</p>' +
    '<div class="mt-4 flex flex-wrap items-center gap-4 border-b border-line pb-7">' +
    '<div class="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-quiet text-lg font-medium text-ink" data-avatar-frame>' +
    '<img data-avatar-image alt="" class="hidden size-full object-cover" />' +
    '<span data-avatar-fallback aria-hidden="true">' + escapeHtml(initial) + '</span></div>' +
    '<div class="min-w-0 flex-1 basis-40"><h1 id="account-title" class="text-3xl font-medium tracking-[-0.045em] sm:text-4xl">Lịch sử mua hàng</h1>' +
    '<p class="mt-2 break-words text-sm text-muted">' + escapeHtml(session.name) + ' · ' + escapeHtml(session.email) + '</p></div>' + avatarControls + '</div>' +
    '<div class="mt-7" data-purchase-history aria-live="polite"><p class="py-8 text-sm text-muted">Đang tải lịch sử mua hàng…</p></div>' +
    (hasAdminSession() ? '' : '<button type="button" data-delete-open class="mt-8 text-sm underline underline-offset-4">Xóa tài khoản</button>' +
    '<dialog data-delete-dialog class="alert-dialog"><form data-delete-form class="grid gap-4 p-6">' +
    '<h2 class="text-lg font-semibold">Xóa tài khoản?</h2><p class="text-sm text-muted">Nhập mật khẩu để xác nhận. Tài khoản sẽ bị xóa.</p>' +
    '<label class="grid gap-2 text-sm">Mật khẩu<input name="password" type="password" autocomplete="current-password" required minlength="8" maxlength="128" class="min-h-10 border border-line bg-transparent px-3" /></label>' +
    '<p data-delete-feedback role="status" aria-live="polite" class="text-sm text-muted"></p><div class="flex gap-3">' +
    '<button type="button" data-delete-cancel class="rounded-full border border-line px-4 py-2 text-sm">Hủy</button>' +
    '<button type="submit" class="rounded-full bg-accent px-4 py-2 text-sm text-accent-text">Xác nhận xóa</button></div></form></dialog>') +
    '</section></main>',
  );
}
