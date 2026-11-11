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

const dialogButton = 'inline-flex h-9 items-center rounded-md border border-line px-4 text-sm font-medium hover:bg-panel';
const dialogPrimaryButton = 'inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text disabled:opacity-50';

// One dialog for writing or editing a review; features/account.js fills it from the clicked item.
function renderReviewDialog() {
  const stars = [1, 2, 3, 4, 5].map((value) =>
    '<button type="button" class="text-2xl leading-none text-muted" data-review-star="' + value + '" aria-label="' + value + ' sao">★</button>').join('');
  return '<dialog data-review-dialog class="alert-dialog" aria-labelledby="review-dialog-title">' +
    '<form data-review-form class="grid w-[min(92vw,28rem)] gap-4 p-5">' +
    '<div class="grid gap-1"><h2 id="review-dialog-title" class="text-lg font-semibold tracking-tight" data-review-title>Viết đánh giá</h2>' +
    '<p class="text-sm text-muted" data-review-product></p></div>' +
    '<div class="grid gap-2"><p class="text-sm font-medium">Số sao</p><div class="flex gap-1" role="group" aria-label="Số sao">' + stars + '</div></div>' +
    '<label class="grid gap-2 text-sm">Nhận xét<textarea name="comment" rows="4" maxlength="1000" class="border border-line bg-transparent px-3 py-2"></textarea></label>' +
    '<p data-review-feedback role="status" aria-live="polite" class="min-h-5 text-sm text-muted"></p>' +
    '<div class="flex justify-end gap-2"><button type="button" class="' + dialogButton + '" data-review-cancel>Hủy</button>' +
    '<button type="submit" class="' + dialogPrimaryButton + '" data-review-submit>Lưu đánh giá</button></div>' +
    '</form></dialog>';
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
    const reviewable = !order.legacy && (order.status === 'paid' || order.status === 'paid_stock_issue');
    const items = order.items.map((item) => {
      const reviewButton = reviewable && item.productId
        ? '<button type="button" class="text-xs font-medium underline underline-offset-4 hover:text-muted" data-review-open' +
          ' data-product-id="' + escapeHtml(item.productId) + '" data-product-name="' + escapeHtml(item.name) + '"' +
          ' data-rating="' + (item.review ? escapeHtml(item.review.rating) : '0') + '"' +
          ' data-comment="' + escapeHtml(item.review ? item.review.comment : '') + '">' +
          (item.review ? 'Chỉnh sửa đánh giá' : 'Viết đánh giá') + '</button>'
        : '';
      return '<li class="flex items-center justify-between gap-4 py-2 text-sm"><span class="min-w-0 truncate">' + escapeHtml(item.name) + '</span>' +
        '<span class="flex shrink-0 items-center gap-4"><span class="text-muted">×' + escapeHtml(item.quantity) + '</span>' + reviewButton + '</span></li>';
    }).join('');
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
    renderReviewDialog() +
    '<p data-review-toast role="status" aria-live="polite" hidden class="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-accent px-4 py-2 text-sm text-accent-text shadow-lg"></p>' +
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
