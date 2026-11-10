const dateFormatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });

function isReview(review) {
  return Boolean(review)
    && typeof review.id === 'string'
    && typeof review.author === 'string' && review.author.trim() !== ''
    && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5
    && typeof review.comment === 'string'
    && typeof review.createdAt === 'string';
}

// Reviews and sold come from the product record; missing or malformed data renders as "no reviews / 0 sold"
// instead of taking the page down.
export function summarizeReviews(product) {
  const reviews = (Array.isArray(product?.reviews) ? product.reviews.filter(isReview) : [])
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : left.createdAt > right.createdAt ? -1 : 0));
  const counts = [0, 0, 0, 0, 0, 0];
  let total = 0;
  for (const review of reviews) {
    counts[review.rating] += 1;
    total += review.rating;
  }
  return {
    reviews,
    count: reviews.length,
    average: reviews.length ? total / reviews.length : 0,
    counts,
    sold: Number.isSafeInteger(product?.sold) && product.sold >= 0 ? product.sold : 0,
  };
}

export function formatAverage(value) {
  return value.toFixed(1).replace('.', ',');
}

export function formatReviewDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormatter.format(date);
}

export function formatSold(sold) {
  return 'Đã bán ' + sold.toLocaleString('vi-VN');
}
