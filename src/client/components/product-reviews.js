import { escapeHtml } from '../utils/html.js';
import { formatAverage, formatReviewDate, summarizeReviews } from '../utils/reviews.js';

export function renderStars(rating, className = 'text-base') {
  const filled = Math.round(rating);
  return '<span class="' + className + ' leading-none tracking-[0.12em]" role="img" aria-label="' + formatAverage(rating) + ' trên 5 sao">' +
    '<span class="text-ink">' + '★'.repeat(filled) + '</span><span class="text-line">' + '★'.repeat(5 - filled) + '</span></span>';
}

function renderDistribution(summary) {
  return '<ul class="grid gap-1.5" aria-label="Phân bố số sao">' + [5, 4, 3, 2, 1].map((star) => {
    const share = summary.count ? Math.round((summary.counts[star] / summary.count) * 100) : 0;
    return '<li class="grid grid-cols-[1.5rem_1fr_2rem] items-center gap-2 text-xs text-muted">' +
      '<span class="tabular-nums">' + star + ' ★</span>' +
      '<span class="h-1.5 overflow-hidden rounded-full bg-quiet"><span class="block h-full rounded-full bg-ink" style="width:' + share + '%"></span></span>' +
      '<span class="text-right tabular-nums">' + summary.counts[star] + '</span></li>';
  }).join('') + '</ul>';
}

export function renderReviewsPanel(product) {
  const summary = summarizeReviews(product);
  if (!summary.count) {
    return '<p class="py-10 text-sm text-muted">Sản phẩm này chưa có đánh giá.</p>';
  }
  const items = summary.reviews.map((review) =>
    '<li class="py-5 first:pt-0">' +
    '<div class="flex flex-wrap items-center gap-x-3 gap-y-1">' + renderStars(review.rating, 'text-sm') +
    '<span class="text-sm font-medium">' + escapeHtml(review.author) + '</span>' +
    '<time class="text-xs text-muted" datetime="' + escapeHtml(review.createdAt) + '">' + escapeHtml(formatReviewDate(review.createdAt)) + '</time></div>' +
    '<p class="mt-2 max-w-2xl whitespace-pre-line text-sm leading-6 text-muted">' + escapeHtml(review.comment) + '</p></li>').join('');
  return '<div class="grid gap-8 py-8 md:grid-cols-[16rem_1fr] md:gap-12">' +
    '<div class="grid content-start gap-4"><div class="flex items-end gap-3"><p class="text-5xl font-medium leading-none tracking-[-0.04em] tabular-nums">' + formatAverage(summary.average) + '</p>' +
    '<div class="grid gap-1 pb-1">' + renderStars(summary.average) + '<p class="text-xs text-muted">' + summary.count + ' đánh giá</p></div></div>' +
    renderDistribution(summary) + '</div>' +
    '<ul class="divide-y divide-line">' + items + '</ul></div>';
}
