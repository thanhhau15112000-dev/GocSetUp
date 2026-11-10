import { renderAppShell } from './app-shell.js';
import { renderAnimatedGrid } from './animated-grid.js';

const suggestions = [
  'Mình muốn góc làm việc gọn hơn, nên bắt đầu từ đâu?',
  'Gợi ý setup gaming dưới 5 triệu.',
  'Xem ảnh góc bàn và góp ý giúp mình.',
];

function renderSuggestionButtons(className) {
  return suggestions
    .map((suggestion) => '<button class="' + className + '" type="button" data-chat-suggestion="' + suggestion + '">' + suggestion + '</button>')
    .join('');
}

export function renderSetupChatPage() {
  return renderAppShell(
    '<div class="setup-chat-shell relative isolate flex h-dvh flex-col overflow-hidden bg-paper text-ink">' +
    renderAnimatedGrid({ id: 'grid-chat', mask: 'radial-gradient(ellipse 900px 700px at 50% 50%,#000 15%,transparent 85%)' }) +
    '<div class="relative z-10 grid min-h-0 flex-1 pt-14 md:grid-cols-[18rem_minmax(0,1fr)] overflow-hidden">' +
    '<aside class="hidden h-full min-h-0 flex-col border-r border-line bg-surface px-4 py-4 md:flex overflow-hidden">' +
    '<div class="flex items-center justify-between pb-3 border-b border-line">' +
    '<span class="text-[10px] uppercase tracking-[0.14em] text-muted font-medium">Lịch sử tư vấn</span>' +
    '<span class="text-[10px] text-muted tabular-nums" data-chat-session-count></span>' +
    '</div>' +
    '<button class="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-panel" type="button" data-chat-new>' +
    '<span class="text-base leading-none font-bold" aria-hidden="true">+</span> Cuộc trò chuyện mới' +
    '</button>' +
    '<div class="mt-3 min-h-0 flex-1 overflow-y-auto pr-1" data-chat-session-list role="list" aria-label="Lịch sử trò chuyện"></div>' +
    '<div class="shrink-0 border-t border-line pt-3 mt-auto">' +
    '<p class="text-[10px] uppercase tracking-[0.12em] text-muted">Gợi ý bắt đầu</p>' +
    '<div class="mt-2 grid gap-1.5">' +
    renderSuggestionButtons('rounded-lg px-2.5 py-1.5 text-left text-xs leading-snug text-muted transition-colors hover:bg-panel hover:text-ink') +
    '</div>' +
    '</div>' +
    '</aside>' +

    '<main class="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">' +
    '<header class="flex h-11 shrink-0 items-center justify-between border-b border-line bg-paper/60 px-4 sm:px-6">' +
    '<div class="flex items-center gap-2 text-[10px] uppercase tracking-[0.1em] text-muted">' +
    '<span>04 / Chuyên gia AI</span>' +
    '<span class="text-line">•</span>' +
    '<span class="text-ink font-semibold">Tư vấn không gian làm việc</span>' +
    '</div>' +
    '<div class="flex items-center gap-1 md:hidden">' +
    '<button class="inline-flex h-7 items-center rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-panel" type="button" data-chat-new>+ Mới</button>' +
    '<details class="relative">' +
    '<summary class="inline-flex h-7 cursor-pointer list-none items-center rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-muted transition-colors hover:bg-panel hover:text-ink">Lịch sử</summary>' +
    '<div class="absolute right-0 top-9 z-40 w-[min(19rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-3 shadow-xl" data-chat-mobile-history>' +
    '<p class="mb-2 text-[10px] uppercase tracking-[0.12em] text-muted">Cuộc trò chuyện đã lưu</p>' +
    '<div class="max-h-[60dvh] overflow-y-auto" data-chat-session-list role="list" aria-label="Lịch sử trò chuyện"></div>' +
    '</div>' +
    '</details>' +
    '</div>' +
    '</header>' +

    '<section class="flex min-h-0 flex-1 flex-col overflow-hidden px-4 sm:px-6" aria-label="Cuộc trò chuyện với chuyên gia setup">' +
    '<div class="mx-auto flex w-full max-w-3xl flex-1 min-h-0 flex-col justify-center overflow-y-auto py-6" data-chat-empty>' +
    '<p class="text-[10px] uppercase tracking-[0.14em] text-muted">Gợi ý góc setup</p>' +
    '<div class="hidden" data-chat-product-context></div>' +
    '<h1 class="mt-3 max-w-2xl text-2xl font-semibold leading-tight tracking-[-0.04em] sm:text-3xl" data-chat-heading>Góc của bạn đang cần thay đổi điều gì?</h1>' +
    '<p class="mt-2.5 max-w-xl text-sm leading-6 text-muted" data-chat-intro>Gửi ảnh góc bàn hoặc mô tả nhu cầu để nhận gợi ý.</p>' +
    '<div class="mt-6 grid gap-2 sm:grid-cols-3">' +
    renderSuggestionButtons('min-h-16 rounded-xl border border-line bg-surface p-3 text-left text-sm leading-5 transition-colors hover:border-ink/30 hover:bg-panel') +
    '</div>' +
    '</div>' +
    '<div class="mx-auto hidden w-full max-w-3xl flex-1 min-h-0 overflow-y-auto overscroll-contain py-6" data-chat-feed aria-live="polite" aria-relevant="additions text"></div>' +
    '</section>' +

    '<div class="w-full shrink-0 px-4 pb-3 sm:px-6">' +
    '<form class="mx-auto w-full max-w-3xl rounded-xl border border-line bg-surface focus-within:border-ink/40 shadow-sm" data-chat-form>' +
    '<div class="hidden px-3 pt-3" data-chat-image-preview></div>' +
    '<label class="sr-only" for="setup-chat-input">Tin nhắn cho chuyên gia setup</label>' +
    '<textarea class="block max-h-36 min-h-12 w-full resize-none bg-transparent px-4 pt-3 text-sm leading-6 outline-none placeholder:text-muted/80" id="setup-chat-input" name="message" rows="1" maxlength="4000" placeholder="Kể mình nghe góc của bạn hoặc điều bạn muốn thay đổi…"></textarea>' +
    '<div class="flex min-h-11 items-center justify-between gap-3 px-2 pb-2">' +
    '<div class="flex min-w-0 items-center gap-2">' +
    '<input class="sr-only" type="file" accept="image/jpeg,image/png,image/webp" data-chat-file />' +
    '<button class="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-muted transition-colors hover:bg-panel hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" type="button" data-chat-upload><span class="text-base leading-none" aria-hidden="true">+</span> Thêm ảnh</button>' +
    '<span class="truncate text-[11px] text-muted" data-chat-notice role="status" aria-live="polite"></span>' +
    '</div>' +
    '<button class="inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg bg-accent px-3 text-sm font-semibold text-accent-text transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40" type="submit" data-chat-send aria-label="Gửi tin nhắn" disabled>↑</button>' +
    '</div>' +
    '</form>' +
    '<p class="mx-auto mt-2 max-w-3xl text-center text-[10px] leading-4 text-muted">AI có thể nhầm. Kiểm tra thông tin sản phẩm trước khi mua.</p>' +
    '</div>' +
    '</main>' +
    '</div>' +
    '<dialog class="alert-dialog" data-chat-login-dialog aria-labelledby="chat-login-title" aria-describedby="chat-login-description">' +
    '<div class="grid gap-4 p-5">' +
    '<div class="grid gap-1.5"><h2 id="chat-login-title" class="text-lg font-semibold tracking-tight">Cần đăng nhập</h2>' +
    '<p id="chat-login-description" class="text-sm text-muted">Đăng nhập để trò chuyện với chuyên gia AI.</p></div>' +
    '<div class="flex justify-end gap-2">' +
    '<a class="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text" href="#/login" data-chat-login>Đăng nhập</a>' +
    '</div></div></dialog>' +
    '</div>',
    { activeHref: '#/setup-ai' },
  );
}
