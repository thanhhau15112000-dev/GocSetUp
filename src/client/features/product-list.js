import { escapeHtml } from '../utils/html.js';
import { renderProductCard } from '../components/products.js';
import { getPayablePrice } from '../utils/pricing.js';

const allCategories = 'all';
const sorters = {
  default: null,
  newest: (a, b) => String(b.receivedAt ?? '').localeCompare(String(a.receivedAt ?? '')),
  name: (a, b) => a.name.localeCompare(b.name, 'vi'),
  priceAsc: (a, b) => comparePrice(a, b, 1),
  priceDesc: (a, b) => comparePrice(a, b, -1),
};

// Orders by the payable VND price (sale price when on sale); products without a price always go last.
function comparePrice(a, b, direction) {
  const aAmount = getPayablePrice(a)?.amount;
  const bAmount = getPayablePrice(b)?.amount;
  const aMissing = !Number.isFinite(aAmount);
  const bMissing = !Number.isFinite(bAmount);
  if (aMissing || bMissing) return Number(aMissing) - Number(bMissing);
  return (aAmount - bAmount) * direction;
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

const pageIcons = {
  first: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m11 5-7 7 7 7"/><path d="m20 5-7 7 7 7"/></svg>',
  previous: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
  next: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>',
  last: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m13 5 7 7-7 7"/><path d="m4 5 7 7-7 7"/></svg>',
};

function pageButton(icon, page, ariaLabel, disabled) {
  return '<button class="grid h-7 w-7 shrink-0 place-items-center text-ink transition-colors hover:bg-panel disabled:opacity-40" type="button" data-page="' + page + '" aria-label="' + ariaLabel + '"' + (disabled ? ' disabled' : '') + '>' + icon + '</button>';
}

function pageIndicator(page, pageCount) {
  return '<button class="grid h-7 min-w-8 shrink-0 place-items-center bg-accent px-2 text-xs font-semibold tabular-nums text-accent-text transition-colors" type="button" data-page-edit aria-label="Chọn trang ' + page + ' trên ' + pageCount + '">' + page + '</button>';
}

function pageInput(page, pageCount) {
  return '<label class="inline-flex h-7 shrink-0 items-center"><input class="h-7 w-10 bg-panel px-1 text-center text-xs tabular-nums text-ink focus-visible:ring-2 focus-visible:ring-accent" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="9" value="' + page + '" aria-label="Nhập số trang, từ 1 đến ' + pageCount + '" data-page-input /></label>';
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
      escapeHtml(option.label) + '<span class="text-[10px] tabular-nums opacity-70">' + option.count + '</span></button>'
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

    count.textContent = result.total + ' sản phẩm';
    pager.innerHTML = result.pageCount > 1
      ? '<div class="inline-flex items-center gap-1 p-1">' +
        pageButton(pageIcons.first, 'first', 'Trang đầu', result.page === 1) +
        pageButton(pageIcons.previous, '-1', 'Trang trước', result.page === 1) +
        pageIndicator(result.page, result.pageCount) +
        pageButton(pageIcons.next, '1', 'Trang sau', result.page === result.pageCount) +
        pageButton(pageIcons.last, 'last', 'Trang cuối', result.page === result.pageCount) +
        '</div>'
      : '';
  }

  function commitPageInput(input) {
    const { pageCount } = selectProducts(products, { ...state, pageSize: pageSize() });
    const value = input.value.trim();
    if (!/^\d{1,9}$/.test(value)) {
      input.closest('label').outerHTML = pageIndicator(state.page, pageCount);
      return;
    }
    const requestedPage = Number(value);
    if (!Number.isSafeInteger(requestedPage)) {
      input.closest('label').outerHTML = pageIndicator(state.page, pageCount);
      return;
    }

    const nextPage = Math.min(Math.max(1, requestedPage), pageCount);
    if (nextPage === state.page) {
      input.closest('label').outerHTML = pageIndicator(state.page, pageCount);
      return;
    }
    state.page = nextPage;
    render();
  }

  function handleClick(event) {
    const pageEditor = event.target.closest('[data-page-edit]');
    if (pageEditor) {
      const { pageCount } = selectProducts(products, { ...state, pageSize: pageSize() });
      pageEditor.outerHTML = pageInput(state.page, pageCount);
      const input = pager.querySelector('[data-page-input]');
      input?.focus();
      input?.select();
      return;
    }

    const filter = event.target.closest('[data-filter]');
    const page = event.target.closest('[data-page]');
    const reset = event.target.closest('[data-product-reset]');
    const filterId = filter?.dataset.filter;
    const pageAction = page?.dataset.page;
    if (!filter && !page && !reset) {
      const input = pager.querySelector('[data-page-input]');
      if (input && !pager.contains(event.target)) {
        window.setTimeout(() => {
          if (input.isConnected) commitPageInput(input);
        }, 0);
      }
      return;
    }

    const input = pager.querySelector('[data-page-input]');
    if (input) commitPageInput(input);

    if (filter) Object.assign(state, { category: filterId, page: 1 });
    else if (pageAction === 'first') state.page = 1;
    else if (pageAction === 'last') state.page = selectProducts(products, { ...state, pageSize: pageSize() }).pageCount;
    else if (pageAction) state.page += Number(pageAction);
    else if (reset) Object.assign(state, { category: allCategories, saleOnly: false, sort: 'default', page: 1 });

    saleSwitch.checked = state.saleOnly;
    sortSelect.value = state.sort;
    render();
  }

  function handlePageFocusout(event) {
    const input = event.target.closest('[data-page-input]');
    if (!input) return;

    window.setTimeout(() => {
      if (!input.isConnected || section.contains(document.activeElement)) return;
      commitPageInput(input);
    }, 0);
  }

  function handlePageKeydown(event) {
    const input = event.target.closest('[data-page-input]');
    if (!input) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      commitPageInput(input);
      pager.querySelector('[data-page-edit]')?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      render();
      pager.querySelector('[data-page-edit]')?.focus();
    }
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
  pager.addEventListener('focusout', handlePageFocusout);
  pager.addEventListener('keydown', handlePageKeydown);
  sortSelect.addEventListener('change', handleSort);
  saleSwitch.addEventListener('change', handleSale);
  wideLayout.addEventListener('change', render);
  render();

  return function cleanupProductList() {
    section.removeEventListener('click', handleClick);
    pager.removeEventListener('focusout', handlePageFocusout);
    pager.removeEventListener('keydown', handlePageKeydown);
    sortSelect.removeEventListener('change', handleSort);
    saleSwitch.removeEventListener('change', handleSale);
    wideLayout.removeEventListener('change', render);
  };
}
