import { renderTopBar, renderSidebar } from './navigation.js';
import { renderCartWidget } from './cart.js';
import { renderSearchDialog } from './search.js';
import { renderAnimatedGrid } from './animated-grid.js';

export function renderStudioPage() {
  return (
    '<div class="relative isolate flex h-dvh flex-col overflow-hidden bg-paper text-ink">' +
    renderTopBar({ withMenu: true, activeHref: '#/studio' }) +
    renderSidebar() +
    renderAnimatedGrid({ id: 'grid-studio', mask: 'radial-gradient(ellipse 950px 750px at 50% 50%,#000 15%,transparent 85%)' }) +
    '<div class="relative z-10 mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-4 pb-4 pt-[4.25rem] sm:px-6 sm:pb-6">' +
    '<div class="grid min-h-0 flex-1 grid-rows-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-4 lg:grid-cols-[380px_minmax(0,1fr)] lg:grid-rows-1 lg:gap-8">' +

    // Left Card: Studio Controls (shadcn Card style)
    '<aside class="flex min-h-0 flex-col rounded-2xl border border-line bg-surface p-5 shadow-sm" aria-label="Bảng điều khiển 3D">' +
    '<header class="shrink-0 pb-3 border-b border-line">' +
    '<p class="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">05 / Studio 3D</p>' +
    '<h1 class="mt-1 text-2xl font-semibold leading-tight tracking-[-0.03em] text-ink">Thiết kế góc của bạn.</h1>' +
    '<p class="mt-1 text-xs leading-5 text-muted">Không gian 3D tương tác. Tùy chỉnh góc nhìn, ánh sáng và bố cục các món đồ.</p>' +
    '</header>' +

    '<div class="flex-1 min-h-0 overflow-y-auto py-3 space-y-4 pr-1">' +
    // Camera views
    '<div>' +
    '<div class="flex items-center justify-between">' +
    '<span class="font-mono text-[10px] uppercase tracking-[0.08em] text-muted font-medium">Góc nhìn</span>' +
    '<span class="font-mono text-[10px] text-muted">01 — 03</span>' +
    '</div>' +
    '<div class="view-list mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-panel p-1" role="group" aria-label="Chọn góc nhìn">' +
    '<button class="view-button is-active" data-view="corner" type="button">Góc phòng</button>' +
    '<button class="view-button" data-view="front" type="button">Chính diện</button>' +
    '<button class="view-button" data-view="side" type="button">Bên cạnh</button>' +
    '</div>' +
    '</div>' +

    // Lighting modes
    '<div>' +
    '<div class="flex items-center justify-between">' +
    '<span class="font-mono text-[10px] uppercase tracking-[0.08em] text-muted font-medium">Mô phỏng ánh sáng</span>' +
    '<span class="font-mono text-[10px] text-muted" id="lighting-mode-label">BAN NGÀY</span>' +
    '</div>' +
    '<div class="light-modes mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-panel p-1" role="group" aria-label="Chế độ ánh sáng">' +
    '<button class="light-mode is-active" data-mode="day" type="button">Ngày</button>' +
    '<button class="light-mode" data-mode="sunset" type="button">Chiều</button>' +
    '<button class="light-mode" data-mode="night" type="button">Đêm</button>' +
    '<button class="light-mode custom-mode" data-mode="custom" type="button" aria-pressed="false">Tùy biến</button>' +
    '</div>' +
    '</div>' +

    // Lighting controls
    '<div class="light-controls rounded-xl border border-line bg-panel/40 p-3 space-y-2.5">' +
    '<div class="range-control">' +
    '<div class="range-heading"><span>Cường độ sáng</span><output id="strength-value" for="light-strength">72%</output></div>' +
    '<input class="ui-range" id="light-strength" type="range" min="0" max="100" value="72" />' +
    '</div>' +
    '<div class="range-control">' +
    '<div class="range-heading"><span>Nhiệt màu</span><output id="temperature-value" for="light-temperature">5.600 K</output></div>' +
    '<input class="ui-range" id="light-temperature" type="range" min="3000" max="7500" step="100" value="5600" />' +
    '</div>' +
    '<div class="range-control">' +
    '<div class="range-heading"><span>Hướng chiếu</span><output id="direction-value" for="light-direction">+32°</output></div>' +
    '<input class="ui-range" id="light-direction" type="range" min="-70" max="70" step="1" value="32" />' +
    '</div>' +
    '<div class="grid grid-cols-2 gap-2 pt-2 border-t border-line/60">' +
    '<button class="lamp-switch" id="lamp-switch" type="button" aria-pressed="false">' +
    '<span class="text-xs font-medium">Đèn bàn</span>' +
    '<span class="switch-track"><span></span></span>' +
    '</button>' +
    '<button class="lamp-switch" id="led-switch" type="button" aria-pressed="true">' +
    '<span class="text-xs font-medium">LED viền</span>' +
    '<span class="switch-track"><span></span></span>' +
    '</button>' +
    '</div>' +
    '<div class="led-controls hidden space-y-2 pt-2 border-t border-line/60">' +
    '<div class="range-control">' +
    '<div class="range-heading"><span>Cường độ LED</span><output id="led-strength-value" for="led-strength">100%</output></div>' +
    '<input class="ui-range" id="led-strength" type="range" min="0" max="100" value="100" />' +
    '</div>' +
    '<div class="range-control">' +
    '<div class="range-heading"><span>Nhiệt màu LED</span><output id="led-temperature-value" for="led-temperature">4.000 K</output></div>' +
    '<input class="ui-range" id="led-temperature" type="range" min="2700" max="6500" step="100" value="4000" />' +
    '</div>' +
    '</div>' +
    '</div>' +

    // Components toggles
    '<div>' +
    '<div class="flex items-center justify-between">' +
    '<span class="font-mono text-[10px] uppercase tracking-[0.08em] text-muted font-medium">Thành phần phòng</span>' +
    '<span class="font-mono text-[10px] text-muted" id="item-count">05 MÓN</span>' +
    '</div>' +
    '<div class="object-list mt-1.5 flex flex-wrap gap-1.5" id="object-list"></div>' +
    '</div>' +
    '</div>' +

    // Card footer
    '<footer class="mt-auto shrink-0 pt-3 border-t border-line flex items-center gap-2">' +
    '<button class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-line bg-surface text-xs font-medium text-ink transition-colors hover:bg-panel" id="reset-view" type="button">' +
    'Đặt lại góc nhìn ↺' +
    '</button>' +
    '<a class="inline-flex h-9 flex-1 items-center justify-center rounded-full bg-accent text-xs font-medium text-accent-text transition-colors hover:opacity-90" href="#featured">' +
    'Mua đồ setup →' +
    '</a>' +
    '</footer>' +
    '</aside>' +

    // Right Card: 3D Stage Card
    '<figure class="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm flex flex-col" aria-label="Không gian setup 3D">' +
    '<div class="absolute inset-x-0 top-0 z-10 flex items-center justify-between p-4 pointer-events-none">' +
    '<div class="flex items-center gap-2 rounded-full border border-line/80 bg-surface/85 px-3 py-1 backdrop-blur shadow-sm pointer-events-auto">' +
    '<span class="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true"></span>' +
    '<span class="font-mono text-[10px] uppercase tracking-[0.1em] font-semibold text-ink">Không gian 3D tương tác</span>' +
    '</div>' +
    '<div class="flex items-center gap-1.5 rounded-full border border-line/80 bg-surface/85 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-muted backdrop-blur shadow-sm pointer-events-auto">' +
    '<span>Rê chuột để xoay 360°</span>' +
    '</div>' +
    '</div>' +

    '<div id="stage" class="stage h-full w-full flex-1 cursor-grab active:cursor-grabbing">' +
    '<div class="stage-loading absolute inset-0 z-20 flex items-center justify-center gap-2 bg-surface" id="stage-status">' +
    '<span class="loading-mark"></span>' +
    '<span class="font-mono text-xs uppercase tracking-[0.1em] text-muted">Đang dựng không gian 3D…</span>' +
    '</div>' +
    '</div>' +

    '<div class="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between p-4 pointer-events-none">' +
    '<div class="rounded-xl border border-line/80 bg-surface/85 px-3 py-1.5 backdrop-blur shadow-sm pointer-events-auto font-mono text-[10px] uppercase tracking-[0.1em] text-muted">' +
    '<span>Phòng setup tham chiếu</span> <span class="text-line mx-1">·</span> <span class="text-ink font-semibold">Tỷ lệ 1:1</span>' +
    '</div>' +
    '<div class="rounded-xl border border-line/80 bg-surface/85 px-3 py-1.5 backdrop-blur shadow-sm pointer-events-auto font-mono text-[10px] uppercase tracking-[0.1em] text-muted">' +
    'WebGL 3D' +
    '</div>' +
    '</div>' +
    '<div class="mobile-controls hidden" id="mobile-controls"></div>' +
    '</figure>' +

    '</div>' +
    '</div>' +
    renderCartWidget() +
    renderSearchDialog() +
    '</div>'
  );
}
