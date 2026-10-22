import { escapeHtml } from '../utils/html.js';
import { formatStock, isLowStock } from '../utils/inventory.js';
import { formatPrice, formatSaleEnd, getPayablePrice } from '../utils/pricing.js';
import { renderAnimatedGrid } from './animated-grid.js';

const mono = 'font-mono text-[11px] uppercase tracking-[0.08em]';

// Two tags: NEW (new arrival) and the discount percentage.
export function renderSaleBadge(sale) {
  if (!sale) return '';
  const tag = 'whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em]';
  return '<span class="inline-flex gap-1"><span class="' + tag + ' bg-accent text-accent-text">New</span><span class="' + tag + ' bg-sale text-sale-text">-' + escapeHtml(sale.percent) + '%</span></span>';
}

export function renderPriceBlock(product, sizeClass = 'text-sm', { compact = false } = {}) {
  const payable = formatPrice(getPayablePrice(product));
  const original = product.sale
    ? '<s class="font-mono text-xs text-muted">' + escapeHtml(formatPrice(product.price)) + '</s>'
    : '';
  // Foreign-currency prices also show an approximate VND value (reference rate, estimate only).
  const payableCurrency = getPayablePrice(product)?.currency;
  const approxVnd = payableCurrency && payableCurrency !== 'VND' && Number.isFinite(product.priceVnd)
    ? '<span class="font-mono text-[10px] text-muted" title="Quy đổi ước tính theo tỷ giá tham khảo">≈ ' + escapeHtml(formatPrice({ amount: product.priceVnd, currency: 'VND' })) + '</span>'
    : '';
  const saleEnd = product.sale && !compact
    ? '<span class="font-mono text-[10px] uppercase text-sale">Đến hết ' + escapeHtml(formatSaleEnd(product.sale.endsOn)) + '</span>'
    : '';

  return (
    '<div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">' +
    '<span class="font-mono font-semibold tabular-nums ' + sizeClass + '">' + escapeHtml(payable) + '</span>' +
    original + approxVnd + saleEnd +
    '</div>'
  );
}

// Compact card: the image takes whatever height the grid row leaves, so the page always fits one viewport.
export function renderProductCard(product) {
  const name = escapeHtml(product.name);
  const productUrl = '#/product/' + encodeURIComponent(product.slug);
  const isOutOfStock = !(product.stockQuantity > 0);
  const image = product.image
    ? '<img class="card-image h-full w-full object-contain p-3" src="' + escapeHtml(product.image) + '" alt="' + name + '" loading="lazy" />'
    : '<div class="flex h-full items-end bg-panel p-3 text-xs text-muted">Chưa có ảnh</div>';

  return (
    '<li class="hcard min-h-0">' +
    '<article class="product-card flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-sm">' +
    '<a class="relative block min-h-0 flex-1 bg-white" href="' + productUrl + '" aria-label="Xem chi tiết ' + name + '">' + image +
    '<span class="absolute left-2 top-2">' + renderSaleBadge(product.sale) + '</span>' +
    '</a>' +
    '<div class="grid gap-1 p-3">' +
    '<p class="hidden items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.06em] text-muted sm:flex"><span class="truncate">' + escapeHtml(product.category) + '</span><span class="shrink-0' + (isLowStock(product.stockQuantity) ? ' font-semibold text-sale' : '') + '">' + (isOutOfStock ? 'Hết hàng' : escapeHtml(formatStock(product.stockQuantity))) + '</span></p>' +
    '<h3 class="truncate text-sm font-medium leading-snug tracking-[-0.01em]"><a href="' + productUrl + '">' + name + '</a></h3>' +
    '<div class="mt-1 flex items-center justify-between gap-2">' + renderPriceBlock(product, 'text-xs', { compact: true }) +
    '<button class="chip-btn inline-flex h-8 shrink-0 items-center rounded-md bg-accent px-3 text-xs font-medium text-accent-text transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-panel disabled:text-muted" type="button" data-magnetic data-cart-add data-product-id="' + escapeHtml(product.id) + '"' + (isOutOfStock ? ' disabled' : '') + '>' + (isOutOfStock ? 'Hết' : 'Thêm') + '</button></div>' +
    '</div>' +
    '</article>' +
    '</li>'
  );
}

// Static shell: toolbar, grid and pager are filled in by features/product-list.js.
export function renderProducts() {
  return (
    '<section id="featured" class="product-page hpanel relative isolate overflow-hidden h-dvh w-screen shrink-0 px-4 pb-12 pt-16 sm:px-6" data-panel="featured" data-panel-label="Sản phẩm" aria-labelledby="featured-title">' +
    renderAnimatedGrid({ id: 'grid-featured', mask: 'radial-gradient(ellipse 950px 750px at 50% 50%,#000 20%,transparent 85%)' }) +
    '<div class="relative z-10 mx-auto flex h-full max-w-7xl flex-col gap-3">' +
    '<header class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">' +
    '<div><p class="' + mono + ' hidden text-muted sm:block">03 / Sản phẩm</p>' +
    '<h2 id="featured-title" class="text-2xl font-medium uppercase leading-none sm:mt-1 tracking-[-0.04em] sm:text-4xl">Sản phẩm</h2></div>' +
    '<div class="flex flex-wrap items-center gap-3">' +
    '<label class="flex items-center gap-2 text-sm"><span class="text-muted">Chỉ hàng giảm giá</span><input class="ui-switch" type="checkbox" role="switch" data-product-sale /></label>' +
    '<label class="sr-only" for="product-sort">Sắp xếp</label>' +
    '<select id="product-sort" class="h-8 rounded-md border border-line bg-surface px-2 text-sm" data-product-sort>' +
    '<option value="default">Mặc định</option><option value="newest">Mới nhập</option><option value="name">Tên A–Z</option><option value="priceAsc">Giá thấp đến cao</option><option value="priceDesc">Giá cao đến thấp</option>' +
    '</select>' +
    '</div>' +
    '</header>' +
    '<div class="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Lọc theo danh mục" data-product-filters></div>' +
    '<ul class="grid min-h-0 flex-1 grid-cols-2 grid-rows-[repeat(2,minmax(0,1fr))] gap-3 lg:grid-cols-4" data-product-grid></ul>' +
    '<footer class="flex h-8 items-center justify-between gap-3"><p class="' + mono + ' text-muted" data-product-count></p>' +
    '<nav class="flex items-center gap-2" aria-label="Phân trang sản phẩm" data-product-pager></nav></footer>' +
    '</div>' +
    '</section>'
  );
}
