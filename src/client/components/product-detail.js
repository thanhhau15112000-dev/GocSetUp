import { escapeHtml } from '../utils/html.js';
import { formatPrice } from '../utils/pricing.js';
import { formatStock, isLowStock } from '../utils/inventory.js';
import { renderCartWidget } from './cart.js';
import { renderSearchDialog } from './search.js';
import { renderTopBar } from './navigation.js';
import { renderPriceBlock, renderSaleBadge } from './products.js';
import { formatSaleEnd } from '../utils/pricing.js';
import { renderAnimatedGrid } from './animated-grid.js';

const mono = 'font-mono text-[11px] uppercase tracking-[0.08em]';

function renderNotFound() {
  return (
    '<main class="flex h-dvh flex-col overflow-hidden bg-paper">' +
    renderTopBar() +
    '<section class="flex min-h-0 flex-1 flex-col items-start justify-center px-5 pt-14 sm:px-10" aria-labelledby="missing-product-title">' +
    '<p class="' + mono + ' text-muted">Không tìm thấy sản phẩm</p>' +
    '<h1 id="missing-product-title" class="mt-3 max-w-2xl text-3xl font-medium uppercase leading-tight tracking-[-0.04em] sm:text-5xl">Sản phẩm này chưa có trong danh mục.</h1>' +
    '<a class="' + mono + ' mt-6 inline-flex h-10 items-center rounded-full bg-accent px-5 text-accent-text" href="#featured">Quay lại sản phẩm</a>' +
    '</section>' +
    '</main>' +
    renderCartWidget() +
    renderSearchDialog()
  );
}

// Strip across the top of the product image, only while a sale applies; features/countdown.js ticks the time.
function renderSaleStrip(product) {
  if (!product.sale) return '';
  return (
    '<div class="absolute inset-x-0 top-0 flex items-center justify-between gap-3 border-b border-sale/30 bg-sale/10 px-3 py-2 sm:px-4" role="status">' +
    renderSaleBadge(product.sale) +
    '<p class="' + mono + ' truncate text-right text-sale"><span data-countdown-label>Hết sau</span> <time class="font-semibold tabular-nums" data-countdown-end="' + escapeHtml(product.sale.endsAt) + '" datetime="' + escapeHtml(product.sale.endsAt) + '" title="Đến hết ngày ' + escapeHtml(formatSaleEnd(product.sale.endsOn)) + '">…</time></p>' +
    '</div>'
  );
}

function renderPager(product, products) {
  const index = products.findIndex((item) => item.id === product.id);
  if (index < 0) return '';

  const link = (target, label, symbol, rel) => (target
    ? '<a class="icon-btn grid h-8 w-8 place-items-center rounded-full border border-line bg-surface hover:bg-panel" href="#/product/' + encodeURIComponent(target.slug) + '" aria-label="' + label + ' ' + escapeHtml(target.name) + '" data-product-nav="' + rel + '">' + symbol + '</a>'
    : '<span class="icon-btn grid h-8 w-8 place-items-center rounded-full border border-line text-muted/40" aria-hidden="true">' + symbol + '</span>');

  return (
    '<nav class="flex items-center gap-3" aria-label="Chuyển sản phẩm">' +
    link(products[index - 1], 'Sản phẩm trước:', '‹', 'prev') +
    '<span class="' + mono + ' tabular-nums text-muted">' + (index + 1) + ' / ' + products.length + '</span>' +
    link(products[index + 1], 'Sản phẩm sau:', '›', 'next') +
    '</nav>'
  );
}

export function renderProductDetail(product, products = []) {
  if (!product) return renderNotFound();

  const name = escapeHtml(product.name);
  const category = escapeHtml(product.category);
  const description = escapeHtml(product.description || 'Thông tin sản phẩm đang được cập nhật.');
  const image = escapeHtml(product.image);
  const stock = formatStock(product.stockQuantity);
  const isOutOfStock = !(product.stockQuantity > 0);
  const priceSource = product.price
    ? '<a class="underline underline-offset-4 hover:text-ink" href="' + escapeHtml(product.price.sourceUrl) + '" target="_blank" rel="noreferrer">' + escapeHtml(product.price.sourceName) + ' · giá tham khảo</a>' +
      (product.price.checkedAt ? ' · tra cứu ' + escapeHtml(product.price.checkedAt) : '')
    : 'Chưa tìm thấy giá phù hợp';
  const payableLabel = product.price ? escapeHtml(formatPrice(product.sale ? { amount: product.sale.amount, currency: product.sale.currency } : product.price)) : '';

  return (
    '<main class="relative isolate flex h-dvh flex-col overflow-hidden bg-paper">' +
    renderTopBar() +
    renderAnimatedGrid({ id: 'grid-detail', mask: 'radial-gradient(ellipse 950px 750px at 50% 50%,#000 15%,transparent 85%)' }) +
    '<div class="relative z-10 mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-4 pb-4 pt-[4.25rem] sm:px-6 sm:pb-6">' +
    '<section class="product-detail-layout product-detail-stage grid min-h-0 flex-1 grid-rows-[minmax(0,0.8fr)_minmax(0,1fr)] gap-4 lg:grid-cols-[1.1fr_0.9fr] lg:grid-rows-1 lg:gap-10" aria-labelledby="product-title">' +
    '<figure class="relative min-h-0 overflow-hidden rounded-2xl border border-line bg-white">' +
    '<img class="h-full w-full object-contain p-4 sm:p-8" src="' + image + '" alt="' + name + '" fetchpriority="high" />' +
    renderSaleStrip(product) +
    '</figure>' +
    '<div class="product-detail-copy flex min-h-0 flex-col overflow-hidden">' +
    '<nav class="' + mono + ' flex min-w-0 items-center gap-2 overflow-hidden text-muted" aria-label="Đường dẫn">' +
    '<a class="shrink-0 hover:text-ink" href="#overview">Trang chủ</a><span aria-hidden="true">/</span><a class="shrink-0 hover:text-ink" href="#featured">Sản phẩm</a><span aria-hidden="true">/</span><span class="truncate text-ink">' + category + '</span>' +
    '</nav>' +
    '<h1 id="product-title" class="product-detail-title mt-3 line-clamp-3 text-3xl font-medium uppercase leading-[1] tracking-[-0.04em] sm:text-5xl lg:text-6xl">' + name + '</h1>' +
    '<p class="product-detail-description mt-3 line-clamp-2 max-w-md text-sm leading-6 text-muted">' + description + '</p>' +
    '<div class="mt-4 border-y border-line py-3">' +
    renderPriceBlock(product, 'text-xl sm:text-2xl', { compact: true }) +
    '<p class="mt-2 text-[10px] leading-4 text-muted">' + priceSource + '</p>' +
    '</div>' +
    '<div class="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">' +
    '<p class="' + mono + ' ' + (isLowStock(product.stockQuantity) ? 'font-semibold text-sale' : 'text-muted') + '">' + escapeHtml(stock) + '</p>' +
    '<a class="' + mono + ' text-muted underline decoration-line underline-offset-4 hover:text-ink" href="#/setup-ai?product=' + encodeURIComponent(product.slug) + '">Hỏi AI về sản phẩm này</a>' +
    '</div>' +
    '<div class="mt-auto flex flex-col gap-3 pt-4">' +
    '<button class="' + mono + ' inline-flex h-12 w-full items-center justify-between rounded-full bg-accent px-5 text-accent-text transition-transform active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-panel disabled:text-muted" type="button" data-cart-add data-product-id="' + escapeHtml(product.id) + '"' + (isOutOfStock ? ' disabled' : '') + '><span>' + (isOutOfStock ? 'Hết hàng' : 'Thêm vào giỏ') + '</span><span class="tabular-nums">' + payableLabel + '</span></button>' +
    '<div class="flex items-center justify-between gap-4">' +
    '<a class="' + mono + ' text-muted underline decoration-line underline-offset-4 hover:text-ink" href="#featured">← Danh sách</a>' +
    renderPager(product, products) +
    '</div>' +
    '</div>' +
    '</div>' +
    '</section>' +
    '</div>' +
    '</main>' +
    renderCartWidget() +
    renderSearchDialog()
  );
}
