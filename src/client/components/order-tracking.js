import { escapeHtml } from '../utils/html.js';
import { ghnStatusLabel } from '../utils/ghn-status.js';

function formatEventTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa có thời gian';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}

export function renderGhnTrackingTimeline(events = [], currentStatus = null, { demo = false, showDemoBadge = true } = {}) {
  const timeline = (Array.isArray(events) ? events : [])
    .filter((event) => event && typeof event.status === 'string' && event.status.trim())
    .sort((left, right) => {
      const leftTime = Date.parse(left.occurredAt) || 0;
      const rightTime = Date.parse(right.occurredAt) || 0;
      return leftTime - rightTime || String(left.eventKey || '').localeCompare(String(right.eventKey || ''));
    });
  const status = currentStatus || timeline.at(-1)?.status || null;
  const currentLabel = status ? ghnStatusLabel(status, 'Đang chờ GHN cập nhật') : 'Đang chờ GHN cập nhật';
  const demoBadge = demo && showDemoBadge
    ? '<span class="inline-flex items-center border border-line bg-panel px-2 py-1 text-[10px] font-medium text-muted">Mô phỏng</span>'
    : '';
  const eventsHtml = timeline.length
    ? '<ol class="mt-4 grid border-l border-line pl-4" aria-label="Các mốc vận chuyển">' + timeline.map((event, index) => {
      const latest = index === timeline.length - 1;
      const source = event.eventType === 'sync' ? 'Đồng bộ từ GHN'
        : event.eventType === 'return_request' ? 'Yêu cầu hoàn hàng đã gửi đến GHN'
          : event.eventType === 'demo' ? 'Cập nhật mô phỏng' : 'Cập nhật từ GHN';
      return '<li class="relative pb-4 last:pb-0">' +
        '<span class="absolute -left-[21px] top-1.5 size-2.5 rounded-full border ' +
        (latest ? 'border-accent bg-accent' : 'border-line bg-surface') + '" aria-hidden="true"></span>' +
        '<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">' +
        '<p class="text-sm font-medium ' + (latest ? 'text-ink' : 'text-muted') + '">' + escapeHtml(ghnStatusLabel(event.status)) + '</p>' +
        '<time class="text-xs tabular-nums text-muted"' + (Number.isFinite(Date.parse(event.occurredAt)) ? ' datetime="' + escapeHtml(new Date(event.occurredAt).toISOString()) + '"' : '') + '>' + escapeHtml(formatEventTime(event.occurredAt)) + '</time>' +
        '</div><p class="mt-1 text-[11px] text-muted">' + source + '</p></li>';
    }).join('') + '</ol>'
    : '<p class="mt-3 text-sm text-muted">' + (status
      ? 'Chưa có lịch sử cập nhật chi tiết. Trạng thái hiện tại sẽ được bổ sung khi GHN gửi mốc mới.'
      : 'GHN chưa gửi trạng thái vận chuyển cho đơn này.') + '</p>';

  return '<section class="rounded-xl border border-line bg-surface p-4" aria-label="Theo dõi giao hàng">' +
    '<div class="flex flex-wrap items-start justify-between gap-3">' +
    '<div><p class="text-[10px] font-medium uppercase tracking-[0.1em] text-muted">VẬN CHUYỂN</p>' +
    '<h3 class="mt-1 text-sm font-semibold">' + escapeHtml(currentLabel) + '</h3></div>' + demoBadge + '</div>' +
    eventsHtml + '</section>';
}
