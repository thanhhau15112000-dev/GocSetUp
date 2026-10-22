export function formatPrice(price) {
  if (!price) return 'Giá đang cập nhật';

  try {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: price.currency,
      maximumFractionDigits: price.currency === 'VND' ? 0 : 2,
    }).format(price.amount);
  } catch {
    return price.amount + ' ' + price.currency;
  }
}

// Price the customer pays: the sale price when a sale applies, otherwise the listed price.
export function getPayablePrice(product) {
  if (product.sale) return { amount: product.sale.amount, currency: product.sale.currency };
  return product.price ? { amount: product.price.amount, currency: product.price.currency } : null;
}

export function formatSaleEnd(isoDay) {
  const [year, month, day] = String(isoDay).split('-');
  return day + '/' + month + '/' + year;
}
