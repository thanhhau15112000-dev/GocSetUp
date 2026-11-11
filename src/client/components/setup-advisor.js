import { advisorPurposes, budgetRange, defaultBudget, defaultPurpose } from '../features/advisor.js';
import { formatPrice } from '../utils/pricing.js';
import { renderAnimatedGrid } from './animated-grid.js';

const mono = 'text-[11px] uppercase tracking-[0.08em]';

function renderPurposeTabs() {
  return advisorPurposes
    .map((purpose) => (
      '<label class="flex-1">' +
      '<input class="peer sr-only" type="radio" name="purpose" value="' + purpose.id + '"' + (purpose.id === defaultPurpose ? ' checked' : '') + ' />' +
      '<span class="flex h-7 cursor-pointer items-center justify-center rounded-md px-2 text-xs font-medium text-muted transition-colors peer-checked:bg-surface peer-checked:text-ink peer-checked:shadow-sm peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">' + purpose.label + '</span>' +
      '</label>'
    ))
    .join('');
}

// Starts a fresh conversation in the full AI chat with the current advisor choices as context.
function renderChatPrompt() {
  return (
    '<form class="grid shrink-0 gap-1.5 border-t border-line px-4 py-2 sm:px-5" data-advisor-chat-form>' +
    '<div class="mx-auto grid w-full max-w-3xl gap-1">' +
    '<p class="text-[11px] text-sale" data-advisor-chat-notice role="status" aria-live="polite"></p>' +
    '<div class="rounded-lg border border-line bg-paper shadow-sm transition-colors focus-within:border-ink/40">' +
    '<label class="sr-only" for="advisor-chat-input">Tin nhắn mở phiên chat mới với chuyên gia AI</label>' +
    '<textarea class="block max-h-16 min-h-10 w-full resize-none bg-transparent px-3 pt-2 text-sm leading-5 outline-none placeholder:text-muted/80" id="advisor-chat-input" name="message" rows="1" maxlength="4000" placeholder="Mô tả góc setup hoặc điều bạn muốn thay đổi…"></textarea>' +
    '<div class="flex min-h-8 items-center justify-between gap-3 px-2 pb-1">' +
    '<span class="px-2 text-[10px] text-muted">Enter để gửi · Shift + Enter để xuống dòng</span>' +
    '<button class="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-accent px-2.5 text-sm font-semibold text-accent-text transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40" type="submit" aria-label="Mở phiên chat mới với chuyên gia AI">↑</button>' +
    '</div></div>' +
    '<p class="advisor-chat-disclaimer text-center text-[9px] leading-3 text-muted">AI có thể nhầm. Kiểm tra thông tin sản phẩm trước khi mua.</p>' +
    '</div>' +
    '</form>'
  );
}

// Keep the setup controls, suggestions, and chat handoff in the horizontal panel's single viewport.
export function renderSetupAdvisor() {
  return (
    '<section id="advisor" class="advisor hpanel relative isolate overflow-hidden h-dvh w-screen shrink-0 px-4 pb-6 pt-14 sm:px-6" data-panel="advisor" data-panel-label="Tư vấn" aria-labelledby="advisor-title">' +
    renderAnimatedGrid({ id: 'grid-advisor', mask: 'radial-gradient(ellipse 950px 750px at 50% 50%,#000 20%,transparent 85%)' }) +
    '<div class="relative z-10 mx-auto flex h-full max-w-6xl flex-col gap-3">' +
    '<section class="advisor-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-sm" aria-label="Tư vấn setup và gợi ý sản phẩm">' +
    '<div class="advisor-main-grid grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)]">' +

    '<div class="advisor-form flex flex-col">' +
    '<header class="flex flex-col gap-1 px-4 pb-2 pt-3 sm:px-5">' +
    '<p class="' + mono + ' text-muted">04 / Tư vấn</p>' +
    '<h2 id="advisor-title" class="text-xl font-semibold leading-none tracking-tight sm:text-2xl">Sắp xếp góc làm việc</h2>' +
    '</header>' +
    '<form class="grid gap-3 px-4 pb-3 sm:px-5" id="advisor-form" onsubmit="return false">' +
    '<div class="grid gap-1.5"><span class="text-xs font-medium" id="purpose-label">Nhu cầu chính</span>' +
    '<div class="flex rounded-lg bg-panel p-1" role="radiogroup" aria-labelledby="purpose-label">' + renderPurposeTabs() + '</div></div>' +
    '<div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,14rem)] sm:items-center sm:gap-4">' +
    '<div class="grid min-w-0 gap-2"><div class="flex items-center justify-between"><label class="text-xs font-medium" for="advisor-budget">Ngân sách (VND)</label>' +
    '<output class="text-xs font-semibold tabular-nums" id="advisor-budget-value" for="advisor-budget">' + formatPrice({ amount: defaultBudget, currency: 'VND' }) + '</output></div>' +
    '<input class="ui-range" id="advisor-budget" name="budget" type="range" min="' + budgetRange.min + '" max="' + budgetRange.max + '" step="' + budgetRange.step + '" value="' + defaultBudget + '" />' +
    '<div class="flex justify-between text-[9px] text-muted"><span>' + formatPrice({ amount: budgetRange.min, currency: 'VND' }) + '</span><span>' + formatPrice({ amount: budgetRange.max, currency: 'VND' }) + '</span></div></div>' +
    '<label class="flex w-full max-w-56 min-w-0 items-center justify-between gap-2 justify-self-end rounded-lg border border-line p-2">' +
    '<span class="min-w-0 text-xs font-medium">Chỉ hàng đang giảm giá</span>' +
    '<input class="ui-switch shrink-0" id="advisor-sale-only" name="saleOnly" type="checkbox" role="switch" />' +
    '</label></div>' +
    '</form>' +
    '</div>' +

    '<section class="advisor-results grid min-h-0 grid-cols-[minmax(0,1fr)_minmax(8.5rem,0.32fr)] border-t border-line" aria-labelledby="advisor-results-title" aria-live="polite">' +
    '<div class="flex min-h-0 min-w-0 flex-col">' +
    '<header class="flex shrink-0 items-start gap-3 px-4 pb-2 pt-3 sm:px-5">' +
    '<div class="grid gap-1"><h3 id="advisor-results-title" class="text-base font-semibold leading-none tracking-tight">Gợi ý cho bạn</h3>' +
    '<p class="text-xs text-muted" data-advisor-summary></p></div>' +
    '</header>' +
    '<ul class="flex min-h-0 flex-1 flex-col divide-y divide-line px-3 sm:px-5" data-advisor-list></ul>' +
    '</div>' +
    '<aside class="flex min-h-0 min-w-0 flex-col border-l border-line px-3 py-3 sm:px-4" aria-label="Tổng kết ngân sách">' +
    '<div class="flex justify-end"><span class="' + mono + ' inline-flex h-6 items-center rounded-full border border-line px-2.5 tabular-nums" data-advisor-count>0</span></div>' +
    '<footer class="mt-auto grid gap-3 border-t border-line pt-3" data-advisor-totals></footer>' +
    '</aside>' +
    '</section>' +
    renderChatPrompt() +
    '</div>' +

    '</section>' +
    '</div>' +
    '<dialog class="alert-dialog" data-advisor-login-dialog aria-labelledby="advisor-login-title" aria-describedby="advisor-login-description">' +
    '<div class="grid gap-4 p-5">' +
    '<div class="grid gap-1.5"><h2 id="advisor-login-title" class="text-lg font-semibold tracking-tight">Cần đăng nhập</h2>' +
    '<p id="advisor-login-description" class="text-sm text-muted">Đăng nhập để tiếp tục câu hỏi với chuyên gia AI.</p></div>' +
    '<div class="flex justify-end gap-2"><button class="inline-flex h-9 items-center rounded-md border border-line px-4 text-sm font-medium hover:bg-panel" type="button" data-advisor-login-dismiss>Để sau</button>' +
    '<a class="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text" href="#/login" data-advisor-login>Đăng nhập</a></div>' +
    '</div></dialog>' +
    '</section>'
  );
}
