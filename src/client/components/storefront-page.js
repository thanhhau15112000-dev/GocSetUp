import { renderTopBar, renderSidebar } from './navigation.js';
import { renderHero } from './hero.js';
import { renderCategories } from './content-sections.js';
import { renderProducts } from './products.js';
import { renderSetupAdvisor } from './setup-advisor.js';
import { renderFooter } from './footer.js';
import { renderCartWidget } from './cart.js';
import { renderSearchDialog } from './search.js';

function renderScrollIndicator() {
  return (
    '<div class="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex h-12 items-center gap-4 px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-muted sm:px-6" aria-hidden="true">' +
    '<span class="w-24 shrink-0 truncate text-ink" data-panel-name>Khám phá</span>' +
    '<span class="h-px flex-1 bg-line"><span class="block h-px origin-left bg-ink" data-scroll-progress style="transform:scaleX(0)"></span></span>' +
    '<span class="pointer-events-auto flex w-24 shrink-0 justify-end gap-1.5">' +
    '<button class="pointer-events-auto icon-btn grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-ink transition-colors hover:bg-panel disabled:opacity-40" type="button" data-page-step="-1" aria-label="Trang trước">‹</button>' +
    '<button class="pointer-events-auto icon-btn grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-ink transition-colors hover:bg-panel disabled:opacity-40" type="button" data-page-step="1" aria-label="Trang sau">›</button>' +
    '</span>' +
    '</div>'
  );
}

export function renderStorefrontPage(catalog) {
  return [
    '<a class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-3 focus:text-sm" href="#main-content">Bỏ qua điều hướng</a>',
    renderTopBar({ withMenu: true }),
    renderSidebar(),
    '<main id="main-content" class="hscroll" tabindex="-1">',
    renderHero(),
    renderCategories(catalog.categories, catalog.products),
    renderProducts(),
    renderSetupAdvisor(),
    renderFooter(),
    '</main>',
    renderScrollIndicator(),
    renderCartWidget(),
    renderSearchDialog(),
  ].join('');
}
