import { escapeHtml } from '../utils/html.js';
import { formatPrice } from '../utils/pricing.js';
import { formatStock, isLowStock } from '../utils/inventory.js';
import { renderAppShell } from './app-shell.js';
import { renderPriceBlock, renderSaleBadge } from './products.js';
import { formatSaleEnd } from '../utils/pricing.js';
import { renderAnimatedGrid } from './animated-grid.js';
import { renderReviewsPanel, renderStars } from './product-reviews.js';
import { formatAverage, formatSold, summarizeReviews } from '../utils/reviews.js';

const mono = 'text-[11px] uppercase tracking-[0.08em]';

function renderRatingLine(product) {
  const summary = summarizeReviews(product);
  const rating = summary.count
    ? renderStars(summary.average, 'text-sm') + '<span class="tabular-nums text-ink">' + formatAverage(summary.average) + '</span><span>(' + summary.count + ' đánh giá)</span>'
    : '<span>Chưa có đánh giá</span>';
  return '<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">' +
    '<button type="button" class="inline-flex items-center gap-2 hover:text-ink" data-reviews-jump>' + rating + '</button>' +
    '<span class="' + mono + ' tabular-nums">' + escapeHtml(formatSold(summary.sold)) + '</span></div>';
}

// Tab row at the bottom of the detail page; the first screen (product stage) stays exactly one viewport tall.
function renderReviewsSection(product) {
  const summary = summarizeReviews(product);
  return '<section id="product-reviews" class="relative z-10 mx-auto w-full max-w-7xl scroll-mt-20 px-4 pb-20 sm:px-6" aria-labelledby="product-reviews-tab">' +
    '<div role="tablist" aria-label="Thông tin sản phẩm" class="flex gap-6 border-b border-line">' +
    '<button type="button" role="tab" id="product-reviews-tab" aria-selected="true" aria-controls="product-reviews-panel" class="' + mono + ' -mb-px border-b-2 border-ink pb-3 text-ink">Đánh giá (' + summary.count + ')</button>' +
    '</div>' +
    '<div role="tabpanel" id="product-reviews-panel" aria-labelledby="product-reviews-tab">' + renderReviewsPanel(product) + '</div>' +
    '</section>';
}

function renderNotFound() {
  return renderAppShell(
    '<main class="flex h-dvh flex-col overflow-hidden bg-paper">' +
    '<section class="flex min-h-0 flex-1 flex-col items-start justify-center px-5 pt-14 sm:px-10" aria-labelledby="missing-product-title">' +
    '<p class="' + mono + ' text-muted">Không tìm thấy sản phẩm</p>' +
    '<h1 id="missing-product-title" class="mt-3 max-w-2xl text-3xl font-medium uppercase leading-tight tracking-[-0.04em] sm:text-5xl">Sản phẩm này chưa có trong danh mục.</h1>' +
    '<a class="' + mono + ' mt-6 inline-flex h-10 items-center rounded-full bg-accent px-5 text-accent-text" href="#featured">Quay lại sản phẩm</a>' +
    '</section>' +
    '</main>',
  );
}

// Sale tag over the top-left corner of the product image, only while a sale applies; features/countdown.js ticks the time.
function renderSaleStrip(product) {
  if (!product.sale) return '';
  const countdown = product.sale.endsOn && product.sale.endsAt
    ? '<span class="' + mono + ' rounded-full border border-line bg-surface/90 px-2.5 py-1 text-ink"><span data-countdown-label>Hết sau</span> <time class="font-semibold tabular-nums" data-countdown-end="' + escapeHtml(product.sale.endsAt) + '" datetime="' + escapeHtml(product.sale.endsAt) + '" title="Đến hết ngày ' + escapeHtml(formatSaleEnd(product.sale.endsOn)) + '">…</time></span>'
    : '';
  return (
    '<div class="absolute left-3 top-3 flex flex-wrap items-center gap-2 sm:left-4 sm:top-4" role="status">' +
    renderSaleBadge(product.sale) +
    countdown +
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
  const features = Array.isArray(product.features)
    ? product.features.filter((feature) => typeof feature === 'string' && feature.trim()).slice(0, 12)
    : [];
  const featureList = features.length
    ? '<section class="mt-5" aria-labelledby="product-features-title"><h2 id="product-features-title" class="text-sm font-medium">Điểm nổi bật</h2>' +
      '<ul class="mt-2 grid gap-2 text-sm leading-6 text-muted">' + features.map((feature) => '<li class="flex gap-2"><span class="shrink-0 text-ink" aria-hidden="true">·</span><span>' + escapeHtml(feature) + '</span></li>').join('') + '</ul></section>'
    : '';
  const image = escapeHtml(product.image);
  const stock = formatStock(product.stockQuantity);
  const isOutOfStock = !(product.stockQuantity > 0);
  const payableLabel = product.price ? escapeHtml(formatPrice(product.sale ? { amount: product.sale.amount, currency: product.sale.currency } : product.price)) : '';

  return renderAppShell(
    '<main class="relative isolate min-h-dvh bg-paper">' +
    renderAnimatedGrid({ id: 'grid-detail', mask: 'radial-gradient(ellipse 950px 750px at 50% 50%,#000 15%,transparent 85%)' }) +
    '<div class="relative z-10 mx-auto flex h-[88dvh] min-h-[28rem] w-full max-w-7xl flex-col px-4 pb-4 pt-[4.25rem] sm:px-6 sm:pb-6">' +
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
    renderRatingLine(product) +
    '<div class="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">' +
    '<p class="product-detail-description max-w-2xl whitespace-pre-line text-sm leading-6 text-muted">' + description + '</p>' + featureList + '</div>' +
    '<div class="mt-4 border-y border-line py-3">' +
    renderPriceBlock(product, 'text-xl sm:text-2xl', { compact: true }) +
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
    renderReviewsSection(product) +
    '</main>',
  );
}
