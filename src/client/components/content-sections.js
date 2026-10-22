import { escapeHtml } from '../utils/html.js';
import { renderAnimatedGrid } from './animated-grid.js';

// Category index: a typographic list that fits one viewport (unlike the product cards), with an image preview on hover.
function renderCategoryRow(category, products, isRightColumn = false) {
  const items = products.filter((product) => product.categoryID === category.id);
  const name = escapeHtml(category.name);
  const positionClass = isRightColumn ? 'left-0' : 'right-0';
  const slideClass = isRightColumn ? 'xl:translate-x-2' : 'xl:-translate-x-2';
  const preview = '<img class="pointer-events-none absolute ' + positionClass + ' top-1/2 z-20 hidden h-[min(22rem,52dvh)] w-[min(18rem,20vw)] -translate-y-1/2 ' + slideClass + ' rounded-2xl border border-line bg-white object-contain p-4 shadow-2xl transition-all duration-200 ease-out xl:block xl:invisible xl:scale-95 xl:opacity-0 xl:group-hover:visible xl:group-hover:translate-x-0 xl:group-hover:scale-100 xl:group-hover:opacity-100 xl:group-focus-within:visible xl:group-focus-within:translate-x-0 xl:group-focus-within:scale-100 xl:group-focus-within:opacity-100" src="' + escapeHtml(category.image) + '" alt="" loading="lazy" />';
  const rowClass = 'flex items-baseline gap-3 border-b border-line py-[0.35rem] sm:py-2';
  const index = '<span class="w-6 shrink-0 font-mono text-[10px] tabular-nums text-muted">' + escapeHtml(category.index) + '</span>';
  const title = '<span class="min-w-0 flex-1 truncate text-sm font-medium tracking-[-0.01em] sm:text-lg">' + name + '</span>';

  if (items.length === 0) {
    return '<li class="group">' +
      '<div class="' + rowClass + ' text-muted">' + index + title + '<span class="hidden font-mono text-[10px] uppercase sm:inline">Sắp có</span></div>' +
      preview + '</li>';
  }

  return '<li class="group">' +
    '<a class="' + rowClass + ' transition-colors hover:text-muted" href="#/product/' + encodeURIComponent(items[0].slug) + '" aria-label="' + name + ', ' + items.length + ' sản phẩm">' +
    index + title +
    '<span class="hidden font-mono text-[10px] uppercase tabular-nums sm:inline">' + items.length + ' sản phẩm ↗</span>' +
    '</a>' + preview + '</li>';
}

export function renderCategories(categories, products) {
  const midpoint = Math.ceil(categories.length / 2);
  const rows = categories.map((category, index) => renderCategoryRow(category, products, index >= midpoint)).join('');

  return (
    '<section id="categories" class="hpanel relative isolate overflow-hidden flex h-dvh w-screen shrink-0 flex-col justify-end gap-5 px-4 pb-14 pt-16 sm:px-6 lg:flex-row lg:items-end lg:gap-12" data-panel="categories" data-panel-label="Danh mục" aria-labelledby="categories-title">' +
    renderAnimatedGrid({ id: 'grid-categories', mask: 'radial-gradient(ellipse 750px 650px at 22% 65%,#000 25%,transparent 80%)' }) +
    '<div class="relative z-10 shrink-0 lg:w-[min(24rem,30vw)] lg:pb-2">' +
    '<p class="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">02 / Danh mục</p>' +
    '<h2 id="categories-title" class="mt-3 text-4xl font-medium uppercase leading-none tracking-[-0.04em] sm:text-5xl">Danh mục<br />setup</h2>' +
    '<p class="mt-3 max-w-xs text-sm leading-6 text-muted">' + categories.length + ' nhóm thiết bị và phụ kiện cho góc làm việc hằng ngày.</p>' +
    '</div>' +
    '<ul class="relative z-10 grid min-h-0 flex-1 grid-flow-col grid-cols-2 gap-x-6 xl:mr-[min(19rem,20vw)] lg:self-stretch lg:content-center lg:gap-x-10" style="grid-template-rows:repeat(' + Math.ceil(categories.length / 2) + ',auto)">' + rows + '</ul>' +
    '</section>'
  );
}
