let catalogRequest;

function isValidSale(sale, price) {
  if (sale === null || sale === undefined) return true;
  const hasExpiry = sale.endsOn !== undefined || sale.endsAt !== undefined;
  const validExpiry = !hasExpiry || (typeof sale.endsOn === 'string' && Number.isFinite(Date.parse(sale.endsAt)));
  return Boolean(price)
    && Number.isFinite(sale.amount) && sale.amount >= 0
    && sale.amount <= sale.originalAmount
    && sale.originalAmount === price.amount
    && sale.currency === price.currency
    && Number.isFinite(sale.percent)
    && typeof sale.label === 'string'
    && (sale.type === undefined || typeof sale.type === 'string')
    && validExpiry;
}

function isValidCatalog(catalog) {
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.categories) || !Array.isArray(catalog.products)) return false;

  const categoryIds = new Set(catalog.categories.map((category) => category.id));
  const productIds = new Set();

  return catalog.products.every((product) => {
    if (!product.id
      || productIds.has(product.id)
      || !product.slug
      || !categoryIds.has(product.categoryID)
      || !Number.isSafeInteger(product.stockQuantity)
      || product.stockQuantity < 0
      || (product.features !== undefined && (!Array.isArray(product.features)
        || product.features.some((feature) => typeof feature !== 'string')))) return false;
    productIds.add(product.id);
    if (!isValidSale(product.sale, product.price)) return false;
    return product.price === null || (
      Number.isFinite(product.price?.amount)
      && product.price.amount >= 0
      && typeof product.price.currency === 'string'
      && typeof product.price.sourceUrl === 'string'
    );
  });
}

// Drop the cached response so the next page render reads the catalog after an admin edit.
export function resetCatalog() {
  catalogRequest = undefined;
}

export function loadCatalog() {
  if (!catalogRequest) {
    catalogRequest = fetch('/api/catalog', { headers: { Accept: 'application/json' } })
      .then((response) => {
        if (!response.ok) throw new Error('Catalog request failed');
        return response.json();
      })
      .then((catalog) => {
        if (!isValidCatalog(catalog)) throw new Error('Catalog data is incomplete');
        return catalog;
      });
  }

  return catalogRequest;
}
