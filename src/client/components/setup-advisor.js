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

// Layout is built from shadcn-style Card / Tabs / Slider / Switch / Badge patterns, as plain Tailwind classes.
export function renderSetupAdvisor() {
  return (
    '<section id="advisor" class="advisor hpanel relative isolate overflow-hidden h-dvh w-screen shrink-0 px-4 pb-12 pt-16 sm:px-6" data-panel="advisor" data-panel-label="Tư vấn" data-view="form" aria-labelledby="advisor-title">' +
    renderAnimatedGrid({ id: 'grid-advisor', mask: 'radial-gradient(ellipse 950px 750px at 50% 50%,#000 20%,transparent 85%)' }) +
    '<div class="relative z-10 mx-auto flex h-full max-w-6xl flex-col gap-3">' +
    '<div class="inline-flex h-9 w-full items-center rounded-lg bg-panel p-1 md:hidden" role="group" aria-label="Chuyển bước tư vấn">' +
    '<button class="h-7 flex-1 rounded-md text-sm font-medium data-[active=true]:bg-surface data-[active=true]:shadow-sm" type="button" data-advisor-view="form" data-active="true">Nhu cầu</button>' +
    '<button class="h-7 flex-1 rounded-md text-sm font-medium text-muted data-[active=true]:bg-surface data-[active=true]:text-ink data-[active=true]:shadow-sm" type="button" data-advisor-view="results" data-active="false">Gợi ý</button>' +
    '</div>' +
    '<div class="grid min-h-0 flex-1 gap-4 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">' +

    '<form class="advisor-form flex min-h-0 flex-col rounded-xl border border-line bg-surface shadow-sm" id="advisor-form" onsubmit="return false">' +
    '<header class="flex flex-col gap-1.5 p-5 pb-4">' +
    '<p class="' + mono + ' text-muted">04 / Tư vấn</p>' +
    '<h2 id="advisor-title" class="text-2xl font-semibold leading-none tracking-tight">Sắp xếp góc làm việc</h2>' +
    '<p class="text-sm text-muted">Chọn nhu cầu và ngân sách, gợi ý được lọc từ sản phẩm đang có.</p>' +
    '</header>' +
    '<div class="flex min-h-0 flex-1 flex-col gap-5 px-5 pb-5">' +
    '<div class="grid gap-2"><span class="text-sm font-medium" id="purpose-label">Nhu cầu chính</span>' +
    '<div class="flex rounded-lg bg-panel p-1" role="radiogroup" aria-labelledby="purpose-label">' + renderPurposeTabs() + '</div></div>' +
    '<div class="grid gap-3"><div class="flex items-center justify-between"><label class="text-sm font-medium" for="advisor-budget">Ngân sách (VND)</label>' +
    '<output class="font-mono text-sm font-semibold tabular-nums" id="advisor-budget-value" for="advisor-budget">' + formatPrice({ amount: defaultBudget, currency: 'VND' }) + '</output></div>' +
    '<input class="ui-range" id="advisor-budget" name="budget" type="range" min="' + budgetRange.min + '" max="' + budgetRange.max + '" step="' + budgetRange.step + '" value="' + defaultBudget + '" />' +
    '<div class="flex justify-between font-mono text-[10px] text-muted"><span>' + formatPrice({ amount: budgetRange.min, currency: 'VND' }) + '</span><span>' + formatPrice({ amount: budgetRange.max, currency: 'VND' }) + '</span></div></div>' +
    '<label class="flex items-center justify-between gap-4 rounded-lg border border-line p-3">' +
    '<span class="grid gap-0.5"><span class="text-sm font-medium">Chỉ hàng đang giảm giá</span><span class="text-xs text-muted">Hàng mới về trong 7 ngày</span></span>' +
    '<input class="ui-switch" id="advisor-sale-only" name="saleOnly" type="checkbox" role="switch" />' +
    '</label>' +
    '</div>' +
    '<footer class="mt-auto border-t border-line px-5 py-3 text-xs leading-5 text-muted">Lọc nhanh theo ngân sách và nhu cầu. <a class="font-medium text-ink underline underline-offset-2" href="#/setup-ai">Muốn gửi ảnh hoặc trò chuyện? Hỏi chuyên gia AI.</a></footer>' +
    '</form>' +

    '<section class="advisor-results flex min-h-0 flex-col rounded-xl border border-line bg-surface shadow-sm" aria-labelledby="advisor-results-title" aria-live="polite">' +
    '<header class="flex items-start justify-between gap-3 p-5 pb-3">' +
    '<div class="grid gap-1.5"><h3 id="advisor-results-title" class="text-lg font-semibold leading-none tracking-tight">Gợi ý cho bạn</h3>' +
    '<p class="text-sm text-muted" data-advisor-summary></p></div>' +
    '<span class="' + mono + ' inline-flex h-6 items-center rounded-full border border-line px-2.5 tabular-nums" data-advisor-count>0</span>' +
    '</header>' +
    '<ul class="flex min-h-0 flex-1 flex-col divide-y divide-line overflow-hidden px-5" data-advisor-list></ul>' +
    '<footer class="grid gap-1 border-t border-line px-5 py-3" data-advisor-totals></footer>' +
    '</section>' +

    '</div>' +
    '</div>' +
    '</section>'
  );
}
