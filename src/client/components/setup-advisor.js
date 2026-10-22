import { advisorPurposes, budgetRange, defaultBudget, defaultPurpose } from '../features/advisor.js';
import { formatPrice } from '../utils/pricing.js';
import { renderAnimatedGrid } from './animated-grid.js';

const mono = 'font-mono text-[11px] uppercase tracking-[0.08em]';

function renderPurposeTabs() {
  return advisorPurposes
    .map((purpose) => (
      '<label class="flex-1">' +
      '<input class="peer sr-only" type="radio" name="purpose" value="' + purpose.id + '"' + (purpose.id === defaultPurpose ? ' checked' : '') + ' />' +
      '<span class="flex h-8 cursor-pointer items-center justify-center rounded-md px-3 text-sm font-medium text-muted transition-colors peer-checked:bg-surface peer-checked:text-ink peer-checked:shadow-sm peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">' + purpose.label + '</span>' +
      '</label>'
    ))
    .join('');
}

// Sits under the filters, level with the totals footer, and hands the question to the full AI chat.
function renderChatPrompt() {
  return (
    '<form class="relative grid min-h-[4.25rem] shrink-0 content-center border-t border-line px-5 py-3 sm:px-7" data-advisor-chat-form>' +
    '<p class="absolute bottom-full left-5 mb-1.5 text-[11px] text-sale sm:left-7" data-advisor-chat-notice role="status" aria-live="polite"></p>' +
    '<div class="flex items-center gap-2 rounded-lg border border-line bg-paper p-1 transition-colors focus-within:border-ink/40">' +
    '<label class="' + mono + ' flex h-8 shrink-0 items-center border-r border-line pl-1.5 pr-2.5 text-muted" for="advisor-chat-input">Hỏi AI</label>' +
    '<input class="h-8 min-w-0 flex-1 text-ellipsis bg-transparent text-sm outline-none placeholder:text-muted/80" id="advisor-chat-input" name="message" type="text" maxlength="4000" autocomplete="off" placeholder="Bàn nhỏ, setup dưới 3 triệu…" />' +
    '<button class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent text-sm font-semibold text-accent-text transition-opacity hover:opacity-80" type="submit" aria-label="Gửi câu hỏi cho chuyên gia AI">↑</button>' +
    '</div>' +
    '</form>'
  );
}

// One shared card contains the current rule-based advisor and a prompt handoff to the full AI chat.
export function renderSetupAdvisor() {
  return (
    '<section id="advisor" class="advisor hpanel relative isolate overflow-hidden h-dvh w-screen shrink-0 px-4 pb-12 pt-16 sm:px-6" data-panel="advisor" data-panel-label="Tư vấn" data-view="form" aria-labelledby="advisor-title">' +
    renderAnimatedGrid({ id: 'grid-advisor', mask: 'radial-gradient(ellipse 950px 750px at 50% 50%,#000 20%,transparent 85%)' }) +
    '<div class="relative z-10 mx-auto flex h-full max-w-6xl flex-col gap-3">' +
    '<section class="advisor-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-sm" aria-label="Tư vấn setup và gợi ý sản phẩm">' +
    '<div class="inline-flex h-9 shrink-0 items-center rounded-lg bg-panel p-1 md:hidden" role="group" aria-label="Chuyển bước tư vấn">' +
    '<button class="h-7 flex-1 rounded-md text-sm font-medium data-[active=true]:bg-surface data-[active=true]:shadow-sm" type="button" data-advisor-view="form" data-active="true">Nhu cầu</button>' +
    '<button class="h-7 flex-1 rounded-md text-sm font-medium text-muted data-[active=true]:bg-surface data-[active=true]:text-ink data-[active=true]:shadow-sm" type="button" data-advisor-view="results" data-active="false">Gợi ý</button>' +
    '</div>' +
    '<div class="advisor-main-grid grid min-h-0 flex-1 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">' +

    '<div class="advisor-form flex min-h-0 flex-col md:border-r md:border-line">' +
    '<header class="flex flex-col gap-1.5 px-5 pb-4 pt-5 sm:px-7">' +
    '<p class="' + mono + ' text-muted">04 / Tư vấn</p>' +
    '<h2 id="advisor-title" class="text-2xl font-semibold leading-none tracking-tight">Sắp xếp góc làm việc</h2>' +
    '<p class="text-sm text-muted">Chọn nhu cầu và ngân sách để lọc sản phẩm đang có.</p>' +
    '</header>' +
    '<form class="flex min-h-0 flex-1 flex-col gap-5 px-5 pb-5 sm:px-7" id="advisor-form" onsubmit="return false">' +
    '<div class="grid gap-2"><span class="text-sm font-medium" id="purpose-label">Nhu cầu chính</span>' +
    '<div class="flex rounded-lg bg-panel p-1" role="radiogroup" aria-labelledby="purpose-label">' + renderPurposeTabs() + '</div></div>' +
    '<div class="grid gap-3"><div class="flex items-center justify-between"><label class="text-sm font-medium" for="advisor-budget">Ngân sách (VND)</label>' +
    '<output class="font-mono text-sm font-semibold tabular-nums" id="advisor-budget-value" for="advisor-budget">' + formatPrice({ amount: defaultBudget, currency: 'VND' }) + '</output></div>' +
    '<input class="ui-range" id="advisor-budget" name="budget" type="range" min="' + budgetRange.min + '" max="' + budgetRange.max + '" step="' + budgetRange.step + '" value="' + defaultBudget + '" />' +
    '<div class="flex justify-between font-mono text-[10px] text-muted"><span>' + formatPrice({ amount: budgetRange.min, currency: 'VND' }) + '</span><span>' + formatPrice({ amount: budgetRange.max, currency: 'VND' }) + '</span></div></div>' +
    '<label class="flex items-center justify-between gap-4 rounded-lg border border-line p-3">' +
    '<span class="grid gap-0.5"><span class="text-sm font-medium">Chỉ hàng đang giảm giá</span><span class="text-xs text-muted">Lọc theo sản phẩm đang giảm giá</span></span>' +
    '<input class="ui-switch" id="advisor-sale-only" name="saleOnly" type="checkbox" role="switch" />' +
    '</label>' +
    '</form>' +
    renderChatPrompt() +
    '</div>' +

    '<section class="advisor-results flex min-h-0 flex-col" aria-labelledby="advisor-results-title" aria-live="polite">' +
    '<header class="flex items-start justify-between gap-3 px-5 pb-3 pt-5 sm:px-7">' +
    '<div class="grid gap-1.5"><h3 id="advisor-results-title" class="text-lg font-semibold leading-none tracking-tight">Gợi ý cho bạn</h3>' +
    '<p class="text-sm text-muted" data-advisor-summary></p></div>' +
    '<span class="' + mono + ' inline-flex h-6 items-center rounded-full border border-line px-2.5 tabular-nums" data-advisor-count>0</span>' +
    '</header>' +
    '<ul class="flex min-h-0 flex-1 flex-col divide-y divide-line overflow-y-auto px-5 sm:px-7" data-advisor-list></ul>' +
    '<footer class="grid min-h-[4.25rem] shrink-0 content-center gap-1 border-t border-line px-5 py-3 sm:px-7" data-advisor-totals></footer>' +
    '</section>' +
    '</div>' +

    '</section>' +
    '</div>' +
    '</section>'
  );
}
