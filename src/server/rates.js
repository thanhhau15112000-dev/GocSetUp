// Reference exchange rates are only used to order products by price across currencies; they are never displayed.
export function parseRates(raw) {
  const rates = {};
  if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([currency, value]) => {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) rates[currency] = value;
    });
  }
  return rates;
}

// Adds priceVnd: the amount the customer pays (sale price when on sale) converted to VND, or null if the rate is unknown.
export function withReferencePrices(products, rates) {
  return products.map((product) => {
    const payable = product.sale ?? product.price;
    const rate = payable ? rates[payable.currency] : undefined;
    return { ...product, priceVnd: rate ? Math.round(payable.amount * rate) : null };
  });
}
