import { escapeHtml } from '../utils/html.js';
import { renderProductCard } from '../components/products.js';

const allCategories = 'all';
const sorters = {
  default: null,
  newest: (a, b) => String(b.receivedAt ?? '').localeCompare(String(a.receivedAt ?? '')),
  name: (a, b) => a.name.localeCompare(b.name, 'vi'),
  priceAsc: (a, b) => comparePrice(a, b, 1),
  priceDesc: (a, b) => comparePrice(a, b, -1),
};

// priceVnd is the payable price converted with reference rates (server side), so mixed currencies can be ordered.
// Products without a usable price always go last, in both directions.
function comparePrice(a, b, direction) {
  const aMissing = !Number.isFinite(a.priceVnd);
  const bMissing = !Number.isFinite(b.priceVnd);
  if (aMissing || bMissing) return Number(aMissing) - Number(bMissing);
  return (a.priceVnd - b.priceVnd) * direction;
}

export const priceSorts = ['priceAsc', 'priceDesc'];

// Pure: filter, sort and paginate.
export function selectProducts(products, { category, sort, saleOnly, page, pageSize }) {
  let list = products.filter((product) => (category === allCategories || product.categoryID === category) && (!saleOnly || product.sale));
  const sorter = sorters[sort];
  if (sorter) list = [...list].sort(sorter);

  const pageCount = Math.max(1, Math.ceil(list.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  return { items: list.slice((currentPage - 1) * pageSize, currentPage * pageSize), total: list.length, page: currentPage, pageCount };
}

function categoryOptions(products) {
  const counts = new Map();
  products.forEach((product) => {
    const entry = counts.get(product.categoryID) ?? { id: product.categoryID, label: product.category, count: 0 };
    entry.count += 1;
    counts.set(product.categoryID, entry);
  });
  return [{ id: allCategories, label: 'Tất cả', count: products.length }, ...counts.values()];
}

const stateKey = 'goc-setup-products-v1';

// The filter/sort/page choice survives a trip to a product page and back (tab-scoped, never trusted blindly).
function loadSavedState(options) {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(stateKey) || 'null');
    if (!saved || typeof saved !== 'object') return null;
    return {
      category: options.some((option) => option.id === saved.category) ? saved.category : allCategories,
      sort: Object.hasOwn(sorters, saved.sort) ? saved.sort : 'default',
      saleOnly: saved.saleOnly === true,
      page: Number.isInteger(saved.page) && saved.page > 0 ? saved.page : 1,
    };
  } catch {
    return null;
  }
}

function saveState(state) {
  try {
    window.sessionStorage.setItem(stateKey, JSON.stringify(state));
  } catch {
    // The choice just won't be remembered.
  }
}

export function initializeProductList(products) {
  const section = document.querySelector('#featured');
  const filters = section?.querySelector('[data-product-filters]');
  const grid = section?.querySelector('[data-product-grid]');
  const count = section?.querySelector('[data-product-count]');
  const pager = section?.querySelector('[data-product-pager]');
  const sortSelect = section?.querySelector('[data-product-sort]');
  const saleSwitch = section?.querySelector('[data-product-sale]');
  if (!section || !filters || !grid || !count || !pager || !sortSelect || !saleSwitch) return;

  const wideLayout = window.matchMedia('(min-width: 64rem)');
  const options = categoryOptions(products);
  const state = loadSavedState(options) ?? { category: allCategories, sort: 'default', saleOnly: false, page: 1 };
  sortSelect.value = state.sort;
  saleSwitch.checked = state.saleOnly;

  // 4 columns x 2 rows on wide screens, 2 x 2 otherwise: the grid always fills exactly one viewport.
  const pageSize = () => (wideLayout.matches ? 8 : 4);

  function renderFilters() {
    filters.innerHTML = options.map((option) => (
      '<button class="chip-btn inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ' +
      (option.id === state.category ? 'border-accent bg-accent text-accent-text' : 'border-line bg-surface text-muted hover:bg-panel hover:text-ink') +
      '" type="button" data-filter="' + escapeHtml(option.id) + '" aria-pressed="' + (option.id === state.category) + '">' +
      escapeHtml(option.label) + '<span class="font-mono text-[10px] tabular-nums opacity-70">' + option.count + '</span></button>'
    )).join('');
  }

  function render() {
    const result = selectProducts(products, { ...state, pageSize: pageSize() });
    state.page = result.page;
    saveState(state);
    renderFilters();

    grid.innerHTML = result.items.length > 0
      ? result.items.map(renderProductCard).join('')
      : '<li class="col-span-full row-span-2 grid place-items-center rounded-xl border border-dashed border-line text-center text-sm text-muted"><div class="grid gap-3 p-6"><p>Không có sản phẩm phù hợp bộ lọc.</p>' +
        '<button class="mx-auto inline-flex h-8 items-center rounded-md border border-line px-3 text-xs font-medium hover:bg-panel" type="button" data-product-reset>Xóa bộ lọc</button></div></li>';

    count.textContent = result.total + ' sản phẩm' + (priceSorts.includes(state.sort) ? ' · giá quy đổi ước tính theo VND' : '');
    pager.innerHTML = result.pageCount > 1
      ? '<button class="icon-btn grid h-8 w-8 place-items-center rounded-md border border-line hover:bg-panel disabled:opacity-40" type="button" data-page="-1" aria-label="Trang trước"' + (result.page === 1 ? ' disabled' : '') + '>‹</button>' +
        '<span class="font-mono text-[11px] tabular-nums text-muted">' + result.page + ' / ' + result.pageCount + '</span>' +
        '<button class="icon-btn grid h-8 w-8 place-items-center rounded-md border border-line hover:bg-panel disabled:opacity-40" type="button" data-page="1" aria-label="Trang sau"' + (result.page === result.pageCount ? ' disabled' : '') + '>›</button>'
      : '';
  }

  function handleClick(event) {
    const filter = event.target.closest('[data-filter]');
    const page = event.target.closest('[data-page]');
    if (filter) Object.assign(state, { category: filter.dataset.filter, page: 1 });
    else if (page) state.page += Number(page.dataset.page);
    else if (event.target.closest('[data-product-reset]')) Object.assign(state, { category: allCategories, saleOnly: false, sort: 'default', page: 1 });
    else return;

    saleSwitch.checked = state.saleOnly;
    sortSelect.value = state.sort;
    render();
  }

  function handleSort() {
    state.sort = sortSelect.value;
    state.page = 1;
    render();
  }

  function handleSale() {
    state.saleOnly = saleSwitch.checked;
    state.page = 1;
    render();
  }

  section.addEventListener('click', handleClick);
  sortSelect.addEventListener('change', handleSort);
  saleSwitch.addEventListener('change', handleSale);
  wideLayout.addEventListener('change', render);
  render();

  return function cleanupProductList() {
    section.removeEventListener('click', handleClick);
    sortSelect.removeEventListener('change', handleSort);
    saleSwitch.removeEventListener('change', handleSale);
    wideLayout.removeEventListener('change', render);
  };
}
