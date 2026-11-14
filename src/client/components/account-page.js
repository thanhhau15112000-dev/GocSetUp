import { escapeHtml } from '../utils/html.js';
import { renderAppShell } from './app-shell.js';
import { ghnStatusLabel } from '../utils/ghn-status.js';
import { renderGhnTrackingTimeline } from './order-tracking.js';

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Chưa có thời gian'
    : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

function formatVnd(value) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
}

function expectedDeliveryFor(order) {
  const terminalOrReturningStatuses = new Set([
    'delivered', 'delivery_fail', 'waiting_to_return', 'return', 'return_transporting',
    'return_sorting', 'returning', 'return_fail', 'returned', 'cancel',
  ]);
  if (terminalOrReturningStatuses.has(order.ghnStatus)) return null;
  if (!order.isDemo) return order.ghnExpectedDeliveryAt || null;

  const hoursByStatus = {
    ready_to_pick: 48, picking: 36, money_collect_picking: 36,
    picked: 36, storing: 24, sorting: 24, transporting: 24,
    delivering: 6, money_collect_delivering: 6,
  };
  const hours = hoursByStatus[order.ghnStatus];
  return Number.isInteger(hours) ? new Date(Date.now() + hours * 60 * 60 * 1000).toISOString() : null;
}

const dialogButton = 'inline-flex h-9 items-center rounded-md border border-line px-4 text-sm font-medium hover:bg-panel';
const dialogPrimaryButton = 'inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text disabled:opacity-50';

// One dialog for writing or editing a review; features/account.js fills it from the clicked item.
function renderReviewDialog() {
  const stars = [1, 2, 3, 4, 5].map((value) =>
    '<button type="button" class="text-2xl leading-none text-muted" data-review-star="' + value + '" aria-label="' + value + ' sao">★</button>').join('');
  return '<dialog data-review-dialog class="alert-dialog review-dialog" aria-labelledby="review-dialog-title">' +
    '<div class="grid w-full gap-4 p-6">' +
    '<div data-review-view-mode class="grid gap-4" hidden>' +
    '<div class="grid gap-1"><h2 class="text-lg font-semibold tracking-tight">Đánh giá của bạn</h2>' +
    '<p class="text-sm text-muted" data-review-product></p></div>' +
    '<div class="grid gap-1"><p class="text-xs uppercase tracking-wider text-muted font-medium">Số sao</p>' +
    '<div class="flex gap-1 text-2xl leading-none" data-review-view-stars></div></div>' +
    '<div class="grid gap-1"><p class="text-xs uppercase tracking-wider text-muted font-medium">Nhận xét</p>' +
    '<div class="rounded-lg border border-line bg-panel/40 p-3.5 text-sm text-ink whitespace-pre-wrap min-h-16" data-review-view-comment></div></div>' +
    '<div class="flex justify-end gap-2 pt-2"><button type="button" class="' + dialogButton + '" data-review-close>Đóng</button>' +
    '<button type="button" class="' + dialogPrimaryButton + '" data-review-edit-btn>Sửa đánh giá</button></div></div>' +
    '<form data-review-form class="grid w-full gap-4" novalidate>' +
    '<div class="grid gap-1"><h2 id="review-dialog-title" class="text-lg font-semibold tracking-tight" data-review-title>Viết đánh giá</h2>' +
    '<p class="text-sm text-muted" data-review-product></p></div>' +
    '<div class="grid gap-2"><p class="text-sm font-medium">Số sao</p><div class="flex gap-1" role="group" aria-label="Số sao">' + stars + '</div></div>' +
    '<label class="grid gap-2 text-sm">Nhận xét<textarea name="comment" rows="4" maxlength="1000" class="w-full box-border rounded-lg border border-line bg-transparent px-3 py-2 text-sm outline-none focus:border-ink"></textarea></label>' +
    '<p data-review-feedback role="status" aria-live="polite" class="min-h-5 text-sm text-muted"></p>' +
    '<div class="flex justify-end gap-2"><button type="button" class="' + dialogButton + '" data-review-cancel>Hủy</button>' +
    '<button type="submit" class="' + dialogPrimaryButton + '" data-review-submit>Lưu đánh giá</button></div>' +
    '</form></div></dialog>';
}

function renderPurchaseOrder(order) {
  const statusText = order.legacy ? 'Lịch sử cũ · chưa xác minh'
    : order.status === 'pending' ? 'Chờ thanh toán'
      : order.status === 'paid_stock_issue' ? 'Đã thanh toán · đang xử lý'
        : order.status === 'paid' ? 'Đã thanh toán' : order.status || 'Chưa rõ trạng thái';
  const statusClass = order.legacy || order.status === 'paid_stock_issue' ? 'text-sale'
    : order.status === 'paid' ? 'text-success' : 'text-muted';
  const reviewable = !order.legacy && !order.isDemo && (order.status === 'paid' || order.status === 'paid_stock_issue');
  const items = (Array.isArray(order.items) ? order.items : []).map((item) => {
    const itemName = item.name || item.productId || 'Sản phẩm';
    const itemImage = typeof item.image === 'string' && item.image
      ? '<img class="size-12 shrink-0 rounded-lg border border-line bg-white object-contain p-1" src="' + escapeHtml(item.image) + '" alt="' + escapeHtml(itemName) + '" loading="lazy" />'
      : '<span class="grid size-12 shrink-0 place-items-center rounded-lg border border-line bg-panel text-[10px] text-muted" aria-hidden="true">Ảnh</span>';
    const reviewButton = reviewable && item.productId
      ? '<button type="button" class="whitespace-nowrap text-xs font-medium underline underline-offset-4 hover:text-muted" data-review-open' +
        ' data-product-id="' + escapeHtml(item.productId) + '" data-product-name="' + escapeHtml(item.name || '') + '"' +
        ' data-rating="' + (item.review ? escapeHtml(item.review.rating) : '0') + '"' +
        ' data-comment="' + escapeHtml(item.review ? item.review.comment : '') + '"' +
        ' data-has-review="' + Boolean(item.review) + '">' +
        (item.review ? 'Xem đánh giá' : 'Viết đánh giá') + '</button>'
      : '';
    return '<li class="flex min-w-0 items-center gap-3 py-3 text-sm">' + itemImage +
      '<span class="min-w-0 flex-1 truncate" title="' + escapeHtml(itemName) + '">' + escapeHtml(itemName) + '</span>' +
      '<span class="flex shrink-0 flex-wrap items-center justify-end gap-3"><span class="text-muted">×' + escapeHtml(item.quantity || 1) + '</span>' + reviewButton + '</span></li>';
  }).join('');
  const invoiceUrl = '/checkout?invoice=' + encodeURIComponent(order.invoice);
  const expectedDeliveryAt = expectedDeliveryFor(order);
  const delivery = order.ghnOrderCode
    ? '<div class="mt-4 grid gap-3"><div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel/40 px-3 py-2 text-xs">' +
      '<span class="text-muted">Mã vận đơn</span><span class="font-mono font-medium text-ink">' + escapeHtml(order.ghnOrderCode) + '</span></div>' +
      (expectedDeliveryAt ? '<p class="text-xs text-muted">' + (order.isDemo ? 'Dự kiến giao (ước tính): ' : 'Dự kiến giao: ') + escapeHtml(formatDate(expectedDeliveryAt)) + '</p>' : '') +
      renderGhnTrackingTimeline(order.trackingEvents, order.ghnStatus, { demo: order.isDemo, showDemoBadge: false }) + '</div>'
    : order.status === 'pending'
      ? '<p class="mt-4 rounded-lg border border-line bg-panel/40 px-3 py-2 text-xs text-muted">Đơn đang chờ thanh toán; chưa có vận đơn.</p>'
      : '<p class="mt-4 rounded-lg border border-line bg-panel/40 px-3 py-2 text-xs text-muted">Cửa hàng sẽ bổ sung mã vận đơn sau khi xác nhận đơn.</p>';
  const address = order.shippingAddressSnapshot;
  const returnReasons = { damaged: 'Sản phẩm bị hỏng', wrong_item: 'Nhận sai sản phẩm', not_as_described: 'Sản phẩm không như mô tả', other: 'Lý do khác' };
  const returnAction = order.returnRequest
    ? '<div class="rounded-lg border border-line bg-panel/40 px-3 py-2 text-xs"><p class="font-medium">Trả hàng · ' + escapeHtml(returnRequestLabel(order.returnRequest.status)) + '</p>' +
      '<p class="mt-1 text-muted">' + escapeHtml(returnReasons[order.returnRequest.reason] || 'Lý do khác') + '</p>' +
      (order.returnRequest.details ? '<p class="mt-1 whitespace-pre-wrap text-muted">' + escapeHtml(order.returnRequest.details) + '</p>' : '') +
      '<p class="mt-1 text-muted">Cập nhật: ' + escapeHtml(formatDate(order.returnRequest.updatedAt || order.returnRequest.createdAt)) + '</p></div>'
    : order.ghnStatus === 'delivered' && order.status === 'paid' && !order.isDemo && !order.legacy && order.returnRequestsEnabled !== false
      ? '<button class="inline-flex min-h-9 items-center justify-center border border-line px-3 text-xs font-medium hover:bg-panel" type="button" data-order-return data-invoice="' + escapeHtml(order.invoice) + '">Yêu cầu trả hàng</button>'
      : order.ghnStatus === 'delivered' && order.status === 'paid' && !order.isDemo && !order.legacy && order.returnRequestsEnabled === false
        ? '<p class="text-xs text-muted">Yêu cầu trả hàng tạm thời chưa khả dụng.</p>'
      : '';
  const isGhnReturning = ['waiting_to_return', 'return', 'return_transporting', 'return_sorting', 'returning', 'return_fail', 'returned'].includes(order.ghnStatus);
  return '<article class="grid gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5" aria-label="Đơn hàng ' + escapeHtml(order.invoice) + '">' +
    '<header class="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">' +
    '<div class="min-w-0"><p class="text-[10px] font-medium uppercase tracking-[0.1em] text-muted">MÃ HÓA ĐƠN</p>' +
    '<p class="mt-1 break-all font-mono text-sm font-semibold">' + escapeHtml(order.invoice) + '</p>' +
    '<p class="mt-1 text-xs text-muted">' + escapeHtml(formatDate(order.paidAt || order.createdAt)) + '</p></div>' +
    '<div class="flex flex-wrap items-center gap-2">' +
    '<span class="inline-flex items-center border border-line px-2.5 py-1 text-xs font-medium ' + statusClass + '">' + escapeHtml(statusText) + '</span>' +
    (order.ghnOrderCode ? '<span class="inline-flex items-center border border-line px-2.5 py-1 text-xs font-medium text-ink">' + escapeHtml(ghnStatusLabel(order.ghnStatus, 'Chờ GHN')) + '</span>' : '') +
    '</div></header>' +
    '<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_15rem]">' +
    '<div class="min-w-0"><h3 class="text-sm font-semibold">Sản phẩm</h3><ul class="mt-2 divide-y divide-line">' + items + '</ul>' +
    (address ? '<div class="mt-4 border-t border-line pt-3"><p class="text-[10px] font-medium uppercase tracking-[0.1em] text-muted">ĐỊA CHỈ NHẬN</p>' +
      '<p class="mt-1 text-sm font-medium">' + escapeHtml(address.recipientName || '') + ' · ' + escapeHtml(address.recipientPhone || '') + '</p>' +
      '<p class="mt-1 text-xs leading-5 text-muted">' + escapeHtml([address.addressLine, address.wardName, address.provinceName].filter(Boolean).join(', ')) + '</p></div>' : '') +
    '</div><aside class="grid content-start gap-3 border-t border-line pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">' +
    '<div><p class="text-xs text-muted">Tổng thanh toán</p><p class="mt-1 text-lg font-semibold tabular-nums">' + escapeHtml(formatVnd(Number(order.amount) || 0)) + '</p>' +
      (Number.isSafeInteger(order.shippingFeeQuote) ? '<p class="mt-1 text-xs text-muted">Phí GHN tạm tính · cửa hàng hỗ trợ: ' + escapeHtml(formatVnd(order.shippingFeeQuote)) + '</p>' : '') + '</div>' +
    (order.legacy ? '<span class="text-xs text-muted">Đã nhập từ thiết bị</span>'
      : '<a class="inline-flex min-h-9 items-center justify-center border border-line px-3 text-xs font-medium hover:bg-panel" href="' + invoiceUrl + '">Xem hóa đơn</a>') +
    returnAction + '</aside></div>' +
    (isGhnReturning ? '<p class="rounded-lg border border-line bg-panel/40 px-3 py-2 text-xs text-muted">GHN đang hoàn vận đơn về shop; đây không phải yêu cầu trả hàng của khách.</p>' : '') +
    delivery + '</article>';
}

function returnRequestLabel(status) {
  return ({ requested: 'Chờ cửa hàng xác nhận', approved: 'Đã chấp nhận', rejected: 'Không được chấp nhận', received: 'Cửa hàng đã nhận hàng', refunded: 'Đã hoàn tiền' })[status] || 'Đang xử lý';
}

function orderFilterRows(rows, filter) {
  if (filter === 'pending') return rows.filter((order) => order.status === 'pending');
  if (filter === 'pickup') return rows.filter((order) => !order.returnRequest && order.status === 'paid' && (!order.ghnStatus || ['ready_to_pick', 'picking', 'money_collect_picking'].includes(order.ghnStatus)));
  if (filter === 'transit') return rows.filter((order) => !order.returnRequest && ['picked', 'storing', 'sorting', 'transporting'].includes(order.ghnStatus));
  if (filter === 'delivering') return rows.filter((order) => !order.returnRequest && ['delivering', 'money_collect_delivering'].includes(order.ghnStatus));
  if (filter === 'delivered') return rows.filter((order) => !order.returnRequest && order.ghnStatus === 'delivered');
  if (filter === 'returns') return rows.filter((order) => Boolean(order.returnRequest));
  return rows;
}

export function renderOrderList(orders = [], filter = 'all') {
  const rows = orderFilterRows(Array.isArray(orders) ? orders : [], filter);
  if (!rows.length) {
    const migrationPending = filter === 'returns' && Array.isArray(orders) && orders.some((order) => order.returnRequestsEnabled === false);
    const emptyText = migrationPending ? 'Yêu cầu trả hàng hiện chưa khả dụng.' : filter === 'returns' ? 'Chưa có yêu cầu trả hàng nào.' : 'Không có đơn hàng trong mục này.';
    return '<div class="rounded-xl border border-line bg-surface px-5 py-10 text-center"><p class="text-sm text-muted">' + emptyText + '</p>' +
      (filter === 'all' ? '<a class="mt-4 inline-flex min-h-10 items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-accent-text" href="#featured">Xem sản phẩm</a>' : '') + '</div>';
  }
  return rows.map(renderPurchaseOrder).join('');
}

export function renderPurchaseHistory(orders = []) {
  const rows = Array.isArray(orders) ? orders : [];
  const refreshButton = '<button class="inline-flex h-9 items-center rounded-full border border-line px-4 text-sm font-medium transition-colors hover:bg-panel disabled:opacity-50" type="button" data-account-orders-refresh>Làm mới</button>';
  const filters = [
    ['all', 'Tất cả'], ['pending', 'Chờ thanh toán'], ['pickup', 'Chờ lấy hàng'],
    ['transit', 'Đang vận chuyển'], ['delivering', 'Đang giao'], ['delivered', 'Đã giao'], ['returns', 'Trả hàng'],
  ];
  const tabs = filters.map(([id, label]) => {
    const count = orderFilterRows(rows, id).length;
    return '<button type="button" role="tab" aria-selected="' + (id === 'all') + '" class="shrink-0 rounded-full border border-line px-4 py-2 text-sm transition-colors hover:bg-panel aria-selected:bg-ink aria-selected:text-paper" data-order-filter="' + id + '">' +
      label + ' <span class="ml-1 text-xs opacity-70">' + count + '</span></button>';
  }).join('');
  return '<section class="grid gap-4" aria-labelledby="purchase-history-title">' +
    '<header class="flex flex-wrap items-end justify-between gap-3"><div><p class="text-[10px] font-medium uppercase tracking-[0.1em] text-muted">TÀI KHOẢN</p>' +
    '<h2 id="purchase-history-title" class="mt-1 text-3xl font-medium tracking-[-0.045em] sm:text-4xl">Đơn hàng của tôi</h2>' +
    '<p class="mt-2 text-sm text-muted">Theo dõi thanh toán, giao hàng và yêu cầu trả hàng.</p></div>' + refreshButton + '</header>' +
    '<div class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" role="tablist" aria-label="Lọc đơn hàng">' + tabs + '</div>' +
    '<div class="grid gap-3" data-order-list aria-live="polite">' + renderOrderList(rows) + '</div></section>';
}

function renderReturnRequestDialog() {
  return '<dialog data-return-dialog class="alert-dialog"><form data-return-form class="grid gap-4 p-5 sm:p-6" novalidate>' +
    '<div><h2 class="text-lg font-semibold">Yêu cầu trả hàng</h2><p class="mt-1 text-sm text-muted">Chỉ gửi yêu cầu cho đơn đã giao. Nếu chỉ trả một vài sản phẩm, ghi tên sản phẩm ở phần thông tin thêm.</p></div>' +
    '<input type="hidden" name="invoice" />' +
    '<label class="grid gap-2 text-sm">Lý do trả hàng<select name="reason" required class="min-h-10 rounded-lg border border-line bg-paper px-3 text-ink">' +
    '<option value="">Chọn lý do</option><option value="damaged">Sản phẩm bị hỏng</option><option value="wrong_item">Nhận sai sản phẩm</option><option value="not_as_described">Sản phẩm không như mô tả</option><option value="other">Lý do khác</option></select></label>' +
    '<label class="grid gap-2 text-sm">Thông tin thêm (không bắt buộc)<textarea name="details" rows="3" maxlength="1000" class="w-full rounded-lg border border-line bg-transparent px-3 py-2"></textarea></label>' +
    '<p data-return-feedback role="status" aria-live="polite" class="min-h-5 text-sm text-muted"></p>' +
    '<div class="flex justify-end gap-2"><button type="button" class="' + dialogButton + '" data-return-cancel>Đóng</button><button type="submit" class="' + dialogPrimaryButton + '" data-return-submit>Gửi yêu cầu</button></div>' +
    '</form></dialog>';
}

export function renderAccountPage(session) {
  return renderAppShell(
    '<main class="min-h-dvh bg-paper px-4 pb-20 pt-20 text-ink sm:px-6 sm:pt-24">' +
    '<section class="mx-auto max-w-6xl" aria-label="Đơn hàng của ' + escapeHtml(session.name) + '">' +
    '<div class="mt-5" data-purchase-history aria-live="polite"><p class="rounded-xl border border-line bg-surface px-4 py-8 text-sm text-muted">Đang tải đơn hàng…</p></div>' +
    renderReviewDialog() +
    '<p data-review-toast role="status" aria-live="polite" hidden class="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-accent px-4 py-2 text-sm text-accent-text shadow-lg"></p>' +
    renderReturnRequestDialog() +
    '</section></main>',
    { activeHref: 'orders' },
  );
}
