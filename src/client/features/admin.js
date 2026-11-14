import { adminViews, buildFields, pageIndicator, pageInput, renderDrawer, renderLoadError, renderOverview, renderProductBulkToolbar, renderReportsPage, renderSkeleton, renderTable } from '../components/admin-page.js';
import { resetCatalog } from '../data/catalog.js';
import { clearAdminToken, getAdminAuthorization } from './auth-storage.js';
import { escapeHtml } from '../utils/html.js';
import { isLowStock } from '../utils/inventory.js';

const collections = adminViews.filter((view) => view.collection).map((view) => view.collection);
// Starting values for a new record: a new sale is active until the admin turns it off.
const createDefaults = { sales: { enabled: true, scheduled: false, type: 'new-arrival' } };
let chartLibraryPromise = null;

function loadChartLibrary() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (chartLibraryPromise) return chartLibraryPromise;

  chartLibraryPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/chart/chart.umd.min.js';
    script.async = true;
    script.onload = () => {
      if (window.Chart) resolve(window.Chart);
      else {
        chartLibraryPromise = null;
        reject(new Error('Không tải được thư viện biểu đồ.'));
      }
    };
    script.onerror = () => {
      chartLibraryPromise = null;
      script.remove();
      reject(new Error('Không tải được thư viện biểu đồ.'));
    };
    document.head.append(script);
  });
  return chartLibraryPromise;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isHttpUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function readViewFromHash() {
  const view = new URLSearchParams(window.location.hash.split('?')[1] || '').get('view');
  return adminViews.some((item) => item.id === view) ? view : 'overview';
}

function readControl(form, field, previous) {
  const control = form.elements.namedItem(field.path);
  if (!control) return previous;
  if (field.kind === 'boolean') return control.checked;

  const raw = control.value.trim();
  if (field.kind === 'number') {
    if (raw === '') return null;
    const number = Number(raw);
    if (!Number.isFinite(number)) throw new Error('Trường ' + field.key + ' cần là số.');
    return number;
  }
  if (field.kind === 'json') {
    if (raw === '') return null;
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error('Trường ' + field.key + ' chưa đúng định dạng JSON.');
    }
  }
  return raw === '' && previous === null ? null : raw;
}

export function initializeAdminPage() {
  const page = document.querySelector('[data-admin-page]');
  const title = page?.querySelector('[data-admin-title]');
  const tools = page?.querySelector('[data-admin-tools]');
  const productFilterBar = page?.querySelector('[data-admin-product-filters]');
  const salesFilterBar = page?.querySelector('[data-admin-sales-filters]');
  const accountsFilterBar = page?.querySelector('[data-admin-accounts-filters]');
  const ordersFilterBar = page?.querySelector('[data-admin-orders-filters]');
  const search = page?.querySelector('[data-admin-search]');
  const content = page?.querySelector('[data-admin-content]');
  const drawer = page?.querySelector('[data-admin-drawer]');
  const backdrop = page?.querySelector('[data-admin-backdrop]');
  const toastElement = page?.querySelector('[data-admin-toast]');
  const deleteModal = page?.querySelector('[data-admin-delete-modal]');
  const deleteMessage = page?.querySelector('[data-admin-delete-message]');
  const deleteError = page?.querySelector('[data-admin-delete-error]');
  const deleteConfirm = page?.querySelector('[data-admin-delete-confirm]');
  const deleteCancel = page?.querySelector('[data-admin-delete-cancel]');
  const bulkModal = page?.querySelector('[data-admin-bulk-modal]');
  const bulkTitle = page?.querySelector('[data-admin-bulk-title]');
  const bulkCount = page?.querySelector('[data-admin-bulk-count]');
  const bulkForm = page?.querySelector('[data-admin-bulk-form]');
  const bulkBody = page?.querySelector('[data-admin-bulk-body]');
  const bulkError = page?.querySelector('[data-admin-bulk-error]');
  const bulkApply = page?.querySelector('[data-admin-bulk-apply]');
  const bulkCancel = page?.querySelector('[data-admin-bulk-cancel]');
  if (!page || !title || !tools || !productFilterBar || !salesFilterBar || !accountsFilterBar || !ordersFilterBar || !search || !content || !drawer || !backdrop || !toastElement
    || !deleteModal || !deleteMessage || !deleteError || !deleteConfirm || !deleteCancel
    || !bulkModal || !bulkTitle || !bulkCount || !bulkForm || !bulkBody || !bulkError || !bulkApply || !bulkCancel) return;

  const state = {
    view: readViewFromHash(), data: null, query: '', page: 1, pageSize: 10,
    productFilters: { categories: new Set(), stock: 'all', sale: 'all' },
    salesFilters: { kind: 'all', discount: 'all', from: '', to: '' },
    accountFilters: { role: 'all' },
    ordersFilters: { status: 'all' },
    drawer: null, deleteTarget: null, selectedProductIds: new Set(), bulkTarget: null,
  };
  const reportCharts = { revenue: null, orders: null, products: null };
  let reportRequestId = 0;
  let assistantMessages = [];
  let disposed = false;
  let toastTimer = 0;
  let lastFocus = null;
  let deleteFocus = null;
  let bulkFocus = null;

  async function request(path, { method = 'GET', body } = {}) {
    const response = await fetch('/api/admin' + path, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: getAdminAuthorization(),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) {
      clearAdminToken();
      window.location.hash = '#/login';
      throw new Error('Phiên quản trị đã hết hạn. Đăng nhập lại.');
    }
    if (!response.ok) throw new Error(payload.error || 'Yêu cầu thất bại.');
    return payload;
  }

  function showToast(message) {
    toastElement.textContent = message;
    toastElement.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastElement.hidden = true;
    }, 2600);
  }

  async function copyInvoice(invoice) {
    if (!invoice) return;
    const fallbackCopy = () => {
      const field = document.createElement('textarea');
      field.value = invoice;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      let copied = false;
      try {
        copied = document.execCommand('copy');
      } finally {
        field.remove();
      }
      return copied;
    };
    try {
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(invoice);
        } catch {
          if (!fallbackCopy()) throw new Error('Clipboard unavailable');
        }
      } else {
        if (!fallbackCopy()) throw new Error('Clipboard unavailable');
      }
      showToast('Đã sao chép mã đơn ' + invoice + '.');
    } catch {
      showToast('Không sao chép được mã đơn. Thử lại hoặc sao chép thủ công.');
    }
  }

  async function downloadExport(path, filename, button) {
    if (button) button.disabled = true;
    try {
      const response = await fetch(path, {
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          Authorization: getAdminAuthorization(),
        },
      });
      if (response.status === 401) {
        clearAdminToken();
        window.location.hash = '#/login';
        throw new Error('Phiên quản trị đã hết hạn. Đăng nhập lại.');
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || 'Không xuất được file Excel.');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (!disposed) showToast('Đã tải file Excel.');
    } catch (error) {
      if (!disposed) showToast(error.message || 'Không xuất được file Excel.');
    } finally {
      if (button?.isConnected) button.disabled = false;
    }
  }

  function currentView() {
    return adminViews.find((view) => view.id === state.view);
  }

  function hasSalesFilters() {
    const f = state.salesFilters;
    return Boolean(f.kind !== 'all' || f.discount !== 'all' || f.from || f.to);
  }

  function resetSalesFilters() {
    state.salesFilters = { kind: 'all', discount: 'all', from: '', to: '' };
    for (const input of salesFilterBar.querySelectorAll('[data-admin-sales-filter]')) {
      if (input.dataset.adminSalesFilter === 'kind' || input.dataset.adminSalesFilter === 'discount') input.value = 'all';
      else input.value = '';
    }
    state.query = '';
    search.value = '';
    state.page = 1;
    renderContent();
    renderNav();
  }

  function hasAccountFilters() {
    return state.accountFilters.role !== 'all';
  }

  function resetAccountFilters() {
    state.accountFilters = { role: 'all' };
    const select = accountsFilterBar.querySelector('[data-admin-accounts-filter="role"]');
    if (select) select.value = 'all';
    state.query = '';
    search.value = '';
    state.page = 1;
    renderContent();
    renderNav();
  }

  function hasOrdersFilters() {
    return state.ordersFilters.status !== 'all';
  }

  function resetOrdersFilters() {
    state.ordersFilters = { status: 'all' };
    const select = ordersFilterBar.querySelector('[data-admin-orders-filter="status"]');
    if (select) select.value = 'all';
    state.query = '';
    search.value = '';
    state.page = 1;
    renderContent();
    renderNav();
  }

  function renderNav() {
    productFilterBar.hidden = state.view !== 'products' || !state.data;
    salesFilterBar.hidden = state.view !== 'sales' || !state.data;
    accountsFilterBar.hidden = state.view !== 'accounts' || !state.data;
    ordersFilterBar.hidden = state.view !== 'orders' || !state.data;
    const clearFiltersControl = productFilterBar.querySelector('[data-admin-filter-reset-wrapper]');
    if (clearFiltersControl) clearFiltersControl.hidden = !(state.query.trim() || hasProductFilters());
    const clearSalesControl = salesFilterBar.querySelector('[data-admin-sales-filter-reset-wrapper]');
    if (clearSalesControl) clearSalesControl.hidden = !(state.query.trim() || hasSalesFilters());
    const clearAccountsControl = accountsFilterBar.querySelector('[data-admin-accounts-filter-reset-wrapper]');
    if (clearAccountsControl) clearAccountsControl.hidden = !(state.query.trim() || hasAccountFilters());
    const clearOrdersControl = ordersFilterBar.querySelector('[data-admin-orders-filter-reset-wrapper]');
    if (clearOrdersControl) clearOrdersControl.hidden = !(state.query.trim() || hasOrdersFilters());

    for (const button of page.querySelectorAll('[data-admin-view]')) {
      if (button.dataset.adminView === state.view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    for (const count of page.querySelectorAll('[data-admin-count]')) {
      const view = adminViews.find((item) => item.id === count.dataset.adminCount);
      const records = view?.collection ? state.data?.[view.collection] : null;
      count.textContent = Array.isArray(records) ? String(records.length) : '';
    }
  }

  function tableContext() {
    const productCounts = new Map();
    for (const product of (state.data?.products || [])) productCounts.set(product.categoryID, (productCounts.get(product.categoryID) || 0) + 1);
    const currentEmail = document.querySelector('aside [href="#/logout"]')?.previousElementSibling?.previousElementSibling?.textContent?.trim() || '';
    return {
      categoryNames: new Map((state.data?.categories || []).map((category) => [category.id, category.name])),
      productCounts,
      sales: state.data?.sales || [],
      selectedProductIds: state.selectedProductIds,
      query: state.query.trim(),
      hasFilters: (state.view === 'products' && hasProductFilters()) || (state.view === 'sales' && hasSalesFilters()) || (state.view === 'accounts' && hasAccountFilters()) || (state.view === 'orders' && hasOrdersFilters()),
      page: state.page,
      pageSize: state.pageSize,
      currentEmail,
    };
  }

  function syncProductSelectionControls() {
    const rowCheckboxes = [...content.querySelectorAll('[data-admin-product-select]')];
    const selectedCount = rowCheckboxes.reduce((count, checkbox) => {
      const selected = state.selectedProductIds.has(checkbox.dataset.adminId);
      checkbox.checked = selected;
      return count + Number(selected);
    }, 0);
    const selectAll = content.querySelector('[data-admin-select-all-products]');
    if (selectAll) {
      const allSelected = rowCheckboxes.length > 0 && selectedCount === rowCheckboxes.length;
      const partiallySelected = selectedCount > 0 && selectedCount < rowCheckboxes.length;
      selectAll.disabled = rowCheckboxes.length === 0;
      selectAll.checked = allSelected;
      selectAll.indeterminate = partiallySelected;
      selectAll.setAttribute('aria-checked', partiallySelected ? 'mixed' : String(allSelected));
    }
    const selectedTotal = state.selectedProductIds.size;
    const selectedCountLabel = content.querySelector('[data-admin-selected-count]');
    if (selectedCountLabel) selectedCountLabel.textContent = selectedTotal + ' đã chọn';
    for (const action of content.querySelectorAll('[data-admin-requires-selection]')) action.disabled = selectedTotal === 0;
  }

  function hasProductFilters() {
    const filters = state.productFilters;
    return Boolean(filters.categories.size > 0 || filters.stock !== 'all' || filters.sale !== 'all');
  }

  function renderProductFilterOptions() {
    const menu = productFilterBar.querySelector('[data-admin-category-menu]');
    const label = productFilterBar.querySelector('[data-admin-category-label]');
    if (!menu || !label) return;

    const categories = state.data?.categories || [];
    for (const id of state.productFilters.categories) {
      if (!categories.some((category) => category.id === id)) {
        state.productFilters.categories.delete(id);
      }
    }

    const selectedSize = state.productFilters.categories.size;
    if (selectedSize === 0) {
      label.textContent = 'Tất cả danh mục';
    } else if (selectedSize === 1) {
      const selectedId = [...state.productFilters.categories][0];
      const found = categories.find((cat) => cat.id === selectedId);
      label.textContent = found?.name || selectedId;
    } else {
      label.textContent = selectedSize + ' danh mục';
    }

    const allChecked = selectedSize === 0;
    menu.innerHTML =
      '<label class="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted hover:bg-panel cursor-pointer">' +
      '<input type="checkbox" data-admin-category-all class="h-4 w-4 rounded" style="accent-color:var(--color-accent)"' + (allChecked ? ' checked' : '') + ' />' +
      '<span>Tất cả danh mục</span></label>' +
      '<div class="my-1 border-t border-line"></div>' +
      categories.map((category) => {
        const checked = state.productFilters.categories.has(category.id);
        return '<label class="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-ink hover:bg-panel cursor-pointer">' +
          '<input type="checkbox" data-admin-category-item="' + escapeHtml(category.id) + '" class="h-4 w-4 rounded" style="accent-color:var(--color-accent)"' + (checked ? ' checked' : '') + ' />' +
          '<span class="truncate">' + escapeHtml(category.name || category.id) + '</span></label>';
      }).join('');

    for (const filter of productFilterBar.querySelectorAll('[data-admin-product-filter]')) {
      filter.value = state.productFilters[filter.dataset.adminProductFilter];
    }
  }

  function filtered(records) {
    const query = state.query.trim().toLowerCase();
    if (!query) return records;
    return records.filter((record) => {
      const basicMatch = [record.id, record.name, record.slug, record.category, record.couponCode, record.email, record.invoice, record.accountEmail, record.transactionId]
        .some((value) => typeof value === 'string' && value.toLowerCase().includes(query));
      if (basicMatch) return true;
      if (Array.isArray(record.items)) {
        return record.items.some((item) => typeof item.name === 'string' && item.name.toLowerCase().includes(query));
      }
      return false;
    });
  }

  function filteredAccounts() {
    const { role } = state.accountFilters;
    return filtered(state.data?.accounts || []).filter((account) => {
      if (role !== 'all' && account.role !== role) return false;
      return true;
    });
  }

  function filteredOrders() {
    const { status } = state.ordersFilters;
    return filtered(state.data?.orders || []).filter((order) => {
      if (status !== 'all' && order.status !== status) return false;
      return true;
    });
  }

  function currentRecords() {
    const view = currentView();
    if (!view?.collection || !state.data) return [];
    if (view.id === 'orders') return filteredOrders();
    if (view.id === 'products') return filteredProducts();
    if (view.id === 'sales') return filteredSales();
    if (view.id === 'accounts') return filteredAccounts();
    return filtered(state.data[view.collection] || []);
  }

  function currentPageCount() {
    const records = currentRecords();
    return Math.max(1, Math.ceil(records.length / state.pageSize));
  }

  function commitPageInput(input) {
    const pageCount = currentPageCount();
    const value = input.value.trim();
    const parent = input.closest('label');
    if (!/^\d{1,9}$/.test(value)) {
      if (parent) parent.outerHTML = pageIndicator(state.page, pageCount);
      return;
    }
    const requested = Number(value);
    if (!Number.isSafeInteger(requested)) {
      if (parent) parent.outerHTML = pageIndicator(state.page, pageCount);
      return;
    }
    const nextPage = Math.min(Math.max(1, requested), pageCount);
    if (nextPage === state.page) {
      if (parent) parent.outerHTML = pageIndicator(state.page, pageCount);
      return;
    }
    state.page = nextPage;
    renderContent();
  }

  function filteredSales() {
    const { kind, discount, from, to } = state.salesFilters;
    return filtered(state.data.sales).filter((sale) => {
      if (kind === 'coupon' && sale.type !== 'coupon') return false;
      if (kind === 'campaign' && sale.type === 'coupon') return false;
      if (discount === 'under-20') {
        if (sale.type === 'coupon' && sale.couponKind === 'fixed') return false;
        if (!Number.isFinite(sale.discountPercent) || sale.discountPercent >= 20) return false;
      } else if (discount === '20-50') {
        if (sale.type === 'coupon' && sale.couponKind === 'fixed') return false;
        if (!Number.isFinite(sale.discountPercent) || sale.discountPercent < 20 || sale.discountPercent > 50) return false;
      } else if (discount === 'over-50') {
        if (sale.type === 'coupon' && sale.couponKind === 'fixed') return false;
        if (!Number.isFinite(sale.discountPercent) || sale.discountPercent <= 50) return false;
      } else if (discount === 'fixed') {
        if (sale.type !== 'coupon' || sale.couponKind !== 'fixed') return false;
      }
      if (from) {
        const end = sale.scheduled && sale.endsAt ? sale.endsAt.slice(0, 10) : null;
        if (end && end < from) return false;
      }
      if (to) {
        const start = sale.scheduled && sale.startsAt ? sale.startsAt.slice(0, 10) : null;
        if (start && start > to) return false;
      }
      return true;
    });
  }

  function filteredProducts() {
    const { categories, stock, sale } = state.productFilters;
    return filtered(state.data.products).filter((product) => {
      if (categories.size > 0 && !categories.has(product.categoryID)) return false;
      if (stock === 'in-stock' && !(Number.isSafeInteger(product.stockQuantity) && product.stockQuantity > 0)) return false;
      if (stock === 'low-stock' && !isLowStock(product.stockQuantity)) return false;
      if (stock === 'out-of-stock' && product.stockQuantity !== 0) return false;
      if (sale === 'assigned' && !product.saleId) return false;
      if (sale === 'unassigned' && product.saleId) return false;
      return true;
    });
  }

  function destroyReportCharts() {
    for (const chart of Object.values(reportCharts)) chart?.destroy();
    reportCharts.revenue = null;
    reportCharts.orders = null;
    reportCharts.products = null;
  }

  function defaultReportRange() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const to = values.year + '-' + values.month + '-' + values.day;
    const fromDate = new Date(to + 'T00:00:00.000Z');
    fromDate.setUTCDate(fromDate.getUTCDate() - 29);
    return { from: fromDate.toISOString().slice(0, 10), to };
  }

  function renderReportSummary(report) {
    const summary = report.summary || {};
    const number = (value) => Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString('vi-VN') : '0';
    const currency = (value) => number(value) + ' ₫';
    const values = {
      orders: number(summary.orderCount),
      revenue: currency(summary.revenue),
      units: number(summary.units),
      average: currency(summary.averageOrderValue),
    };
    for (const [key, value] of Object.entries(values)) {
      const element = content.querySelector('[data-report-value="' + key + '"]');
      if (element) element.textContent = value;
    }
    const period = content.querySelector('[data-report-period]');
    if (period) period.textContent = report.from + ' đến ' + report.to;
  }

  function renderReportOrders(report) {
    const rows = content.querySelector('[data-report-orders-rows]');
    const empty = content.querySelector('[data-report-orders-empty]');
    if (!rows || !empty) return;
    const orders = Array.isArray(report.orders) ? report.orders.slice(-8).reverse() : [];
    const dateFormat = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
    });
    rows.innerHTML = orders.map((order) => {
      const itemText = (Array.isArray(order.items) ? order.items : [])
        .map((item) => item.name + ' × ' + item.quantity).join(', ');
      const paidAt = new Date(order.paidAt);
      return '<tr><td class="whitespace-nowrap px-4 py-3 font-medium">' + escapeHtml(order.invoice) + '</td>' +
        '<td class="whitespace-nowrap px-4 py-3 text-muted">' + escapeHtml(dateFormat.format(paidAt)) + '</td>' +
        '<td class="max-w-72 truncate px-4 py-3">' + escapeHtml(itemText) + '</td>' +
        '<td class="whitespace-nowrap px-4 py-3 text-right tabular-nums">' + escapeHtml(Number(order.amount).toLocaleString('vi-VN')) + ' ₫</td></tr>';
    }).join('');
    empty.hidden = orders.length > 0;
    empty.classList.toggle('hidden', orders.length > 0);
  }

  function renderReportTopProducts(report) {
    const rows = content.querySelector('[data-report-top-products-rows]');
    const empty = content.querySelector('[data-report-top-products-empty]');
    const count = content.querySelector('[data-report-top-products-count]');
    if (!rows || !empty) return;
    const products = Array.isArray(report.products) ? report.products : [];
    if (count) count.textContent = products.length + ' sản phẩm';
    const totalRev = report.summary?.revenue || products.reduce((acc, p) => acc + (p.revenue || 0), 0) || 1;
    rows.innerHTML = products.map((product, index) => {
      let rankBadge;
      if (index === 0) rankBadge = '<span class="inline-grid h-6 w-6 place-items-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-500">1</span>';
      else if (index === 1) rankBadge = '<span class="inline-grid h-6 w-6 place-items-center rounded-full bg-slate-400/25 text-xs font-bold text-slate-300">2</span>';
      else if (index === 2) rankBadge = '<span class="inline-grid h-6 w-6 place-items-center rounded-full bg-amber-700/25 text-xs font-bold text-amber-600">3</span>';
      else rankBadge = '<span class="inline-grid h-6 w-6 place-items-center text-xs font-medium text-muted">' + (index + 1) + '</span>';

      const share = ((Number(product.revenue || 0) / totalRev) * 100).toFixed(1);
      return '<tr>' +
        '<td class="whitespace-nowrap px-4 py-3 text-center">' + rankBadge + '</td>' +
        '<td class="px-4 py-3 font-medium text-ink">' + escapeHtml(product.name || '—') + '</td>' +
        '<td class="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">' + escapeHtml(product.productId || '—') + '</td>' +
        '<td class="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">' + Number(product.units || 0).toLocaleString('vi-VN') + '</td>' +
        '<td class="whitespace-nowrap px-4 py-3 text-right tabular-nums">' + Number(product.revenue || 0).toLocaleString('vi-VN') + ' ₫</td>' +
        '<td class="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-muted">' + share + '%</td>' +
        '</tr>';
    }).join('');
    empty.hidden = products.length > 0;
    empty.classList.toggle('hidden', products.length > 0);
  }

  function drawReportCharts(Chart, report) {
    const daily = Array.isArray(report.daily) ? report.daily : [];
    const products = Array.isArray(report.products) ? report.products.slice(0, 10) : [];
    const textColor = getComputedStyle(document.body).color;
    const compactCurrency = (value) => new Intl.NumberFormat('vi-VN', {
      notation: 'compact', maximumFractionDigits: 1,
    }).format(value) + ' ₫';
    const baseOptions = {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      plugins: { legend: { labels: { color: textColor } } },
      scales: {
        x: { ticks: { color: textColor, maxTicksLimit: 10 }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: textColor } },
      },
    };

    const revenueCanvas = content.querySelector('[data-report-chart="revenue"]');
    const revenueOptions = structuredClone(baseOptions);
    revenueOptions.scales.y.ticks.callback = compactCurrency;
    revenueOptions.plugins.tooltip = {
      callbacks: { label: (context) => ' Doanh thu: ' + Number(context.parsed.y).toLocaleString('vi-VN') + ' ₫' },
    };
    reportCharts.revenue = new Chart(revenueCanvas, {
      type: 'line',
      data: {
        labels: daily.map((row) => row.date),
        datasets: [{
          label: 'Doanh thu',
          data: daily.map((row) => row.revenue),
          borderColor: '#8b6245',
          backgroundColor: 'rgba(139, 98, 69, 0.12)',
          fill: true,
          tension: 0.28,
          pointRadius: daily.length > 60 ? 0 : 2,
          pointHoverRadius: 4,
        }],
      },
      options: revenueOptions,
    });

    const ordersCanvas = content.querySelector('[data-report-chart="orders"]');
    const ordersOptions = structuredClone(baseOptions);
    ordersOptions.plugins.legend.display = false;
    reportCharts.orders = new Chart(ordersCanvas, {
      type: 'bar',
      data: {
        labels: daily.map((row) => row.date),
        datasets: [{ label: 'Đơn hàng', data: daily.map((row) => row.orderCount), backgroundColor: 'rgba(139, 98, 69, 0.72)', borderRadius: 4 }],
      },
      options: ordersOptions,
    });

    const productsCanvas = content.querySelector('[data-report-chart="products"]');
    const productsEmpty = content.querySelector('[data-report-chart-empty]');
    productsCanvas.hidden = products.length === 0;
    if (productsEmpty) {
      productsEmpty.hidden = products.length > 0;
      productsEmpty.classList.toggle('hidden', products.length > 0);
      productsEmpty.classList.toggle('grid', products.length === 0);
    }
    const productOptions = structuredClone(baseOptions);
    productOptions.indexAxis = 'y';
    productOptions.plugins.legend.display = false;
    productOptions.scales.x.ticks.callback = (value) => Number(value).toLocaleString('vi-VN');
    productOptions.scales.y.ticks = { color: textColor, autoSkip: false };
    if (products.length) {
      reportCharts.products = new Chart(productsCanvas, {
        type: 'bar',
        data: {
          labels: products.map((product) => product.name),
          datasets: [{ label: 'Số lượng', data: products.map((product) => product.units), backgroundColor: 'rgba(139, 98, 69, 0.72)', borderRadius: 4 }],
        },
        options: productOptions,
      });
    }
  }

  function clearAssistantConversation() {
    assistantMessages = [];
    const history = content.querySelector('[data-admin-assistant-history]');
    if (!history) return;
    history.replaceChildren();
  }

  function appendAssistantMessage(role, text) {
    const history = content.querySelector('[data-admin-assistant-history]');
    if (!history) return;
    const article = document.createElement('article');
    article.dataset.adminAssistantMessage = role;
    article.className = role === 'assistant'
      ? 'min-w-0 max-w-full max-w-3xl break-words rounded-xl border border-line bg-paper px-4 py-3 text-sm [overflow-wrap:anywhere]'
      : 'ml-auto min-w-0 max-w-full max-w-3xl break-words rounded-xl bg-panel px-4 py-3 text-sm [overflow-wrap:anywhere]';
    const label = document.createElement('p');
    label.className = 'mb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted';
    label.textContent = role === 'assistant' ? 'Trợ lý AI' : 'Bạn';
    const message = document.createElement('p');
    message.className = 'min-w-0 max-w-full whitespace-pre-wrap break-words leading-6 [overflow-wrap:anywhere]';
    message.textContent = text;
    article.append(label, message);
    history.append(article);
    history.scrollTop = history.scrollHeight;
  }

  async function submitAssistantQuestion(form) {
    const questionInput = form.querySelector('[data-admin-assistant-question]');
    const submitButton = form.querySelector('[data-admin-assistant-send]');
    const error = form.querySelector('[data-admin-assistant-error]');
    const question = questionInput?.value.trim() || '';
    if (!question || !submitButton || !error) return;
    const from = content.querySelector('[data-report-from]')?.value || '';
    const to = content.querySelector('[data-report-to]')?.value || '';
    error.textContent = '';
    error.hidden = true;
    error.classList.add('hidden');
    if (!from || !to || from > to) {
      error.textContent = 'Chọn khoảng ngày hợp lệ trước khi hỏi AI.';
      error.hidden = false;
      error.classList.remove('hidden');
      return;
    }

    const requestMessages = [...assistantMessages.slice(-6), { role: 'user', content: question }];
    appendAssistantMessage('user', question);
    questionInput.value = '';
    submitButton.disabled = true;
    submitButton.textContent = 'Đang hỏi…';
    try {
      const result = await request('/assistant', {
        method: 'POST',
        body: { from, to, messages: requestMessages },
      });
      if (disposed || !form.isConnected) return;
      const answer = typeof result.reply === 'string' ? result.reply : '';
      if (!answer) throw new Error('AI chưa trả về câu trả lời.');
      assistantMessages = [...requestMessages, { role: 'assistant', content: answer }].slice(-8);
      appendAssistantMessage('assistant', answer);
    } catch (requestError) {
      if (!disposed && form.isConnected) {
        const history = content.querySelector('[data-admin-assistant-history]');
        if (history?.lastElementChild?.dataset.adminAssistantMessage === 'user') history.lastElementChild.remove();
        questionInput.value = question;
        error.textContent = requestError.message || 'Không hỏi được AI. Thử lại sau.';
        error.hidden = false;
        error.classList.remove('hidden');
      }
    } finally {
      if (!disposed && submitButton.isConnected) {
        submitButton.disabled = false;
        submitButton.textContent = 'Hỏi AI';
      }
    }
  }

  async function loadReport(from, to, button) {
    const reportPage = content.querySelector('[data-admin-report-page]');
    if (!reportPage) return;
    clearAssistantConversation();
    const requestId = ++reportRequestId;
    const error = reportPage.querySelector('[data-report-error]');
    const loading = reportPage.querySelector('[data-report-loading]');
    const orderRows = reportPage.querySelector('[data-report-orders-rows]');
    const ordersEmpty = reportPage.querySelector('[data-report-orders-empty]');
    const topProductsRows = reportPage.querySelector('[data-report-top-products-rows]');
    const topProductsEmpty = reportPage.querySelector('[data-report-top-products-empty]');
    const topProductsCount = reportPage.querySelector('[data-report-top-products-count]');
    error.hidden = true;
    error.classList.add('hidden');
    loading.hidden = false;
    reportPage.setAttribute('aria-busy', 'true');
    destroyReportCharts();
    for (const value of reportPage.querySelectorAll('[data-report-value]')) value.textContent = '—';
    if (orderRows) orderRows.innerHTML = '';
    if (ordersEmpty) ordersEmpty.hidden = false;
    if (topProductsRows) topProductsRows.innerHTML = '';
    if (topProductsEmpty) topProductsEmpty.hidden = false;
    if (topProductsCount) topProductsCount.textContent = '0 sản phẩm';
    if (button) button.disabled = true;
    try {
      const params = new URLSearchParams({ from, to });
      const report = await request('/reports/payments?' + params.toString());
      if (disposed || requestId !== reportRequestId || !reportPage.isConnected) return;
      const Chart = await loadChartLibrary();
      if (disposed || requestId !== reportRequestId || !reportPage.isConnected) return;
      destroyReportCharts();
      renderReportSummary(report);
      renderReportOrders(report);
      renderReportTopProducts(report);
      drawReportCharts(Chart, report);
      loading.hidden = true;
    } catch (loadError) {
      if (!disposed && requestId === reportRequestId && reportPage.isConnected) {
        destroyReportCharts();
        error.textContent = loadError.message || 'Không tải được báo cáo.';
        error.hidden = false;
        error.classList.remove('hidden');
        loading.hidden = true;
      }
    } finally {
      if (requestId === reportRequestId && reportPage.isConnected) reportPage.setAttribute('aria-busy', 'false');
      if (button?.isConnected) button.disabled = false;
    }
  }

  function renderContent() {
    reportRequestId += 1;
    destroyReportCharts();
    const view = currentView();
    title.textContent = view.label;
    const toolsHidden = view.id === 'overview' || view.id === 'reports';
    tools.classList.toggle('invisible', toolsHidden);
    tools.inert = toolsHidden;
    const actionContainer = tools.querySelector('[data-admin-action-buttons]');
    if (actionContainer) {
      if (view.id === 'sales') {
        actionContainer.innerHTML =
          '<button class="inline-flex h-9 items-center rounded-md border border-line px-3 text-sm font-medium hover:bg-panel" type="button" data-admin-create-sale>+ Tạo chương trình</button>' +
          '<button class="inline-flex h-9 items-center rounded-md bg-accent px-3 text-sm font-medium text-accent-text hover:opacity-90" type="button" data-admin-create-coupon>+ Tạo mã giảm giá</button>';
      } else if (view.id === 'accounts' || view.id === 'orders') {
        actionContainer.innerHTML = '';
      } else {
        actionContainer.innerHTML = '<button class="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text hover:opacity-90" type="button" data-admin-create>Thêm mới</button>';
      }
    }
    renderNav();
    if (!state.data) return;

    if (view.id === 'overview') content.innerHTML = renderOverview(state.data);
    else if (view.id === 'reports') {
      content.innerHTML = renderReportsPage();
      const dateRange = defaultReportRange();
      content.querySelector('[data-report-from]').value = dateRange.from;
      content.querySelector('[data-report-to]').value = dateRange.to;
      loadReport(dateRange.from, dateRange.to);
    }
    else if (view.id === 'orders') {
      content.innerHTML = renderTable(view, filteredOrders(), tableContext());
    }
    else if (view.id === 'products') {
      renderProductFilterOptions();
      content.innerHTML = renderProductBulkToolbar() + renderTable(view, filteredProducts(), tableContext());
    }
    else if (view.id === 'sales') {
      content.innerHTML = renderTable(view, filteredSales(), tableContext());
    }
    else if (view.id === 'accounts') {
      content.innerHTML = renderTable(view, filteredAccounts(), tableContext());
    }
    else content.innerHTML = renderTable(view, filtered(state.data[view.collection] || []), tableContext());
    syncProductSelectionControls();
  }

  async function refresh() {
    const results = await Promise.all(collections.map((collection) => request('/' + collection)));
    if (disposed) return;
    state.data = Object.fromEntries(collections.map((collection, index) => [collection, results[index]]));
    const currentProductIds = new Set(state.data.products.map((product) => product.id));
    for (const productId of state.selectedProductIds) {
      if (!currentProductIds.has(productId)) state.selectedProductIds.delete(productId);
    }
    renderContent();
  }

  async function start() {
    const view = currentView();
    title.textContent = view.label;
    const toolsHidden = view.id === 'overview' || view.id === 'reports';
    tools.classList.toggle('invisible', toolsHidden);
    tools.inert = toolsHidden;
    const actionContainer = tools.querySelector('[data-admin-action-buttons]');
    if (actionContainer) {
      if (view.id === 'sales') {
        actionContainer.innerHTML =
          '<button class="inline-flex h-9 items-center rounded-md border border-line px-3 text-sm font-medium hover:bg-panel" type="button" data-admin-create-sale>+ Tạo chương trình</button>' +
          '<button class="inline-flex h-9 items-center rounded-md bg-accent px-3 text-sm font-medium text-accent-text hover:opacity-90" type="button" data-admin-create-coupon>+ Tạo mã giảm giá</button>';
      } else if (view.id === 'accounts' || view.id === 'orders') {
        actionContainer.innerHTML = '';
      } else {
        actionContainer.innerHTML = '<button class="inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text hover:opacity-90" type="button" data-admin-create>Thêm mới</button>';
      }
    }
    renderNav();
    content.innerHTML = renderSkeleton();
    try {
      await refresh();
    } catch (error) {
      if (!disposed) content.innerHTML = renderLoadError(error.message);
    }
  }

  function setView(viewId) {
    state.view = viewId;
    state.query = '';
    state.page = 1;
    search.value = '';
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/admin' + (viewId === 'overview' ? '' : '?view=' + viewId));
    // Cross-fade the content on view switches instead of replacing it in a single frame.
    if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const transition = document.startViewTransition(renderContent);
      transition.ready.catch(() => {});
      transition.updateCallbackDone.catch(() => {});
    } else renderContent();
  }

  // Every write reloads all collections so counts, tables and the storefront cache stay in sync.
  async function commit(action, message) {
    await action();
    resetCatalog();
    await refresh();
    if (!disposed) showToast(message);
  }

  function collect(form, view, original, mode) {
    const record = { ...(original || {}) };
    for (const field of buildFields(view.collection, state.data[view.collection], original)) {
      if (field.kind !== 'group') {
        record[field.key] = readControl(form, field, original?.[field.key]);
        continue;
      }
      const group = { ...(isPlainObject(original?.[field.key]) ? original[field.key] : {}) };
      let filled = false;
      for (const child of field.children) {
        group[child.key] = readControl(form, child, group[child.key] ?? null);
        if (group[child.key] !== null && group[child.key] !== '') filled = true;
      }
      // An empty group (a product without a price) is stored as null.
      record[field.key] = filled ? group : null;
    }
    if (view.collection === 'products') {
      const category = state.data.categories.find((item) => item.id === record.categoryID);
      if (category) record.category = category.name;
      if (record.price) record.price.currency = 'VND';
      if (mode === 'create') {
        delete record.processedPaymentInvoices;
        delete record.sold;
        delete record.reviews;
      }
    }
    return record;
  }

  function openDrawer(viewId, mode, record) {
    const view = adminViews.find((item) => item.id === viewId);
    state.drawer = { view, mode, record };
    if (drawer.hidden) lastFocus = document.activeElement;
    drawer.innerHTML = renderDrawer(view, record, { mode, records: state.data[view.collection], categories: state.data.categories });
    if (view.collection === 'sales') { const saleForm = drawer.querySelector('[data-admin-form]'); syncSaleFields(saleForm); syncSaleWindow(saleForm); }
    drawer.hidden = false;
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    drawer.querySelector('input:not([readonly]), select, textarea')?.focus();
  }

  function closeDrawer() {
    drawer.hidden = true;
    backdrop.hidden = true;
    drawer.innerHTML = '';
    state.drawer = null;
    document.body.style.overflow = deleteModal.hidden ? '' : 'hidden';
    if (lastFocus?.isConnected) lastFocus.focus();
  }

  function openDeleteModal(view, record) {
    const records = Array.isArray(record) ? record : [record];
    state.deleteTarget = { view, records };
    deleteFocus = document.activeElement;
    deleteMessage.textContent = records.length === 1
      ? 'Xóa "' + (records[0].name || records[0].id) + '"? Thao tác này không thể hoàn tác.'
      : 'Xóa ' + records.length + ' sản phẩm đã chọn? Thao tác này không thể hoàn tác.';
    deleteError.textContent = '';
    deleteError.classList.add('hidden');
    deleteModal.hidden = false;
    document.body.style.overflow = 'hidden';
    deleteCancel.focus();
  }

  function closeDeleteModal() {
    if (deleteConfirm.disabled) return;
    deleteModal.hidden = true;
    state.deleteTarget = null;
    deleteError.textContent = '';
    deleteError.classList.add('hidden');
    document.body.style.overflow = state.drawer ? 'hidden' : '';
    const focusTarget = deleteFocus;
    deleteFocus = null;
    if (focusTarget?.isConnected) focusTarget.focus();
    else if (!state.drawer) search.focus();
  }

  async function confirmDelete() {
    const target = state.deleteTarget;
    if (!target || deleteConfirm.disabled) return;
    const requestedRecords = [...target.records];
    const itemLabel = target.view.singular;
    deleteConfirm.disabled = true;
    deleteCancel.disabled = true;
    deleteError.textContent = '';
    deleteError.classList.add('hidden');
    const failed = [];
    let deleted = 0;
    try {
      for (const record of target.records) {
        try {
          await request('/' + target.view.collection + '/' + encodeURIComponent(record.id), { method: 'DELETE' });
          deleted += 1;
          if (target.view.collection === 'products') state.selectedProductIds.delete(record.id);
        } catch (error) {
          failed.push({ record, error });
        }
      }

      target.records = failed.map((item) => item.record);
      const wasSingleDrawerDelete = requestedRecords.length === 1 && state.drawer?.view.id === target.view.id
        && state.drawer.record.id === requestedRecords[0].id;
      if (deleted > 0 && wasSingleDrawerDelete) closeDrawer();
      let refreshError = null;
      if (deleted > 0) {
        resetCatalog();
        try {
          await refresh();
        } catch (error) {
          refreshError = error;
          const deletedIds = new Set(requestedRecords.filter((record) => !failed.some((item) => item.record.id === record.id)).map((record) => record.id));
          if (Array.isArray(state.data?.[target.view.collection])) {
            state.data[target.view.collection] = state.data[target.view.collection].filter((record) => !deletedIds.has(record.id));
            renderContent();
          }
        }
      }
      if (failed.length) {
        const firstError = failed[0].error.message || 'Yêu cầu thất bại.';
        deleteMessage.textContent = failed.length === 1
          ? 'Còn "' + (failed[0].record.name || failed[0].record.id) + '" chưa xóa được.'
          : 'Còn ' + failed.length + ' ' + itemLabel + ' chưa xóa được.';
        deleteError.textContent = refreshError
          ? firstError + ' Danh sách chưa tải lại được: ' + (refreshError.message || 'Yêu cầu thất bại.')
          : firstError;
        deleteError.classList.remove('hidden');
      } else {
        if (!disposed) showToast(refreshError
          ? 'Đã xóa ' + deleted + ' ' + itemLabel + ', nhưng danh sách chưa tải lại: ' + (refreshError.message || 'Yêu cầu thất bại.')
          : deleted === 1 ? 'Đã xóa ' + itemLabel + '.' : 'Đã xóa ' + deleted + ' ' + itemLabel + '.');
        deleteConfirm.disabled = false;
        deleteCancel.disabled = false;
        closeDeleteModal();
      }
    } catch (error) {
      deleteError.textContent = deleted > 0
        ? 'Đã xóa ' + deleted + ' ' + itemLabel + ' nhưng không tải lại được danh sách: ' + (error.message || 'Yêu cầu thất bại.')
        : error.message || 'Yêu cầu thất bại.';
      deleteError.classList.remove('hidden');
    } finally {
      deleteConfirm.disabled = false;
      deleteCancel.disabled = false;
    }
  }

  function selectedProducts() {
    if (!state.data) return [];
    const selectedIds = state.selectedProductIds;
    return state.data.products.filter((product) => selectedIds.has(product.id));
  }

  function openBulkModal(kind) {
    const products = selectedProducts();
    if (products.length === 0) return;
    state.bulkTarget = { kind, products };
    bulkFocus = document.activeElement;
    bulkError.textContent = '';
    bulkError.hidden = true;
    bulkError.classList.add('hidden');
    bulkApply.disabled = false;
    bulkCount.textContent = products.length + ' sản phẩm đã chọn';

    if (kind === 'sale') {
      bulkTitle.textContent = 'Thêm sale hàng loạt';
      let clearSaleValue = '__none__';
      while (state.data.sales.some((sale) => sale.id === clearSaleValue)) clearSaleValue = '_' + clearSaleValue;
      state.bulkTarget.clearSaleValue = clearSaleValue;
      bulkBody.innerHTML = '<label class="grid gap-1.5 text-sm" for="admin-bulk-sale">Chương trình sale' +
        '<select id="admin-bulk-sale" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink" name="saleId" required>' +
        '<option value="" selected disabled>Chọn chương trình sale</option><option value="' + escapeHtml(clearSaleValue) + '">None (gỡ sale)</option>' + state.data.sales.filter((sale) => sale.type === 'manual').map((sale) => '<option value="' + escapeHtml(sale.id) + '">' +
          escapeHtml((sale.name || sale.id) + (sale.enabled ? '' : ' · Đã tắt')) + '</option>').join('') + '</select></label>';
    } else {
      bulkTitle.textContent = 'Sửa hàng loạt';
      bulkBody.innerHTML = '<label class="grid gap-1.5 text-sm" for="admin-bulk-category">Danh mục' +
        '<select id="admin-bulk-category" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink" name="categoryID">' +
        '<option value="">Không đổi</option>' + state.data.categories.map((category) => '<option value="' + escapeHtml(category.id) + '">' + escapeHtml(category.name || category.id) + '</option>').join('') + '</select></label>' +
        '<label class="grid gap-1.5 text-sm" for="admin-bulk-price">Giá (VND), để trống nếu không đổi' +
        '<input id="admin-bulk-price" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink" type="number" min="0" step="1" name="priceAmount" inputmode="numeric" /></label>' +
        '<label class="grid gap-1.5 text-sm" for="admin-bulk-price-url">Link nguồn giá, nếu cần thay đổi' +
        '<input id="admin-bulk-price-url" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink" type="url" name="priceSourceUrl" /></label>' +
        '<label class="grid gap-1.5 text-sm" for="admin-bulk-stock">Tồn kho, để trống nếu không đổi' +
        '<input id="admin-bulk-stock" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink" type="number" min="0" step="1" name="stockQuantity" inputmode="numeric" /></label>' +
        '<label class="grid gap-1.5 text-sm" for="admin-bulk-received">Ngày nhập, để trống nếu không đổi' +
        '<input id="admin-bulk-received" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink" type="date" name="receivedAt" /></label>';
    }

    bulkModal.hidden = false;
    document.body.style.overflow = 'hidden';
    bulkBody.querySelector('select, input')?.focus();
  }

  function closeBulkModal() {
    if (bulkApply.disabled) return;
    bulkModal.hidden = true;
    state.bulkTarget = null;
    bulkError.textContent = '';
    bulkError.hidden = true;
    bulkError.classList.add('hidden');
    document.body.style.overflow = state.drawer || !deleteModal.hidden ? 'hidden' : '';
    const focusTarget = bulkFocus;
    bulkFocus = null;
    if (focusTarget?.isConnected) focusTarget.focus();
    else search.focus();
  }

  async function applyBulkAction(form) {
    const target = state.bulkTarget;
    if (!target || bulkApply.disabled) return;
    bulkError.textContent = '';
    bulkError.hidden = true;
    bulkError.classList.add('hidden');

    let updates;
    let saleToActivate = null;
    if (target.kind === 'sale') {
      const selectedSaleId = form.elements.namedItem('saleId')?.value || '';
      if (!selectedSaleId) {
        bulkError.textContent = 'Chọn chương trình sale cần gán.';
        bulkError.hidden = false;
        bulkError.classList.remove('hidden');
        return;
      }
      const existingSale = state.data.sales.find((sale) => sale.id === selectedSaleId);
      const saleId = existingSale ? existingSale.id : selectedSaleId === target.clearSaleValue ? null : undefined;
      if (saleId === undefined) {
        bulkError.textContent = 'Chương trình sale đã chọn không còn tồn tại.';
        bulkError.hidden = false;
        bulkError.classList.remove('hidden');
        return;
      }
      if (existingSale && existingSale.type !== 'manual') {
        bulkError.textContent = existingSale.type === 'new-arrival'
          ? '“Hàng mới về” tự áp dụng theo ngày nhập, không thể gán thủ công. Dùng chương trình loại “Gán thủ công cho từng sản phẩm”.'
          : 'Chỉ chương trình loại “Gán thủ công cho từng sản phẩm” mới gán được cho sản phẩm.';
        bulkError.hidden = false;
        bulkError.classList.remove('hidden');
        return;
      }
      saleToActivate = existingSale && !existingSale.enabled ? existingSale : null;
      updates = target.products.map((product) => ({ ...product, saleId }));
    } else {
      const categoryID = form.elements.namedItem('categoryID')?.value || '';
      const priceRaw = form.elements.namedItem('priceAmount')?.value.trim() || '';
      const priceSourceUrl = form.elements.namedItem('priceSourceUrl')?.value.trim() || '';
      const stockRaw = form.elements.namedItem('stockQuantity')?.value.trim() || '';
      const receivedAt = form.elements.namedItem('receivedAt')?.value || '';
      const priceAmount = priceRaw === '' ? null : Number(priceRaw);
      const stockQuantity = stockRaw === '' ? null : Number(stockRaw);
      const receivedDate = new Date(receivedAt + 'T00:00:00.000Z');
      if (!categoryID && priceRaw === '' && !priceSourceUrl && stockRaw === '' && !receivedAt) {
        bulkError.textContent = 'Chọn hoặc nhập ít nhất một trường cần cập nhật.';
      } else if (categoryID && !state.data.categories.some((category) => category.id === categoryID)) {
        bulkError.textContent = 'Danh mục đã chọn không còn tồn tại.';
      } else if (priceRaw !== '' && (!Number.isSafeInteger(priceAmount) || priceAmount < 0)) {
        bulkError.textContent = 'Giá phải là số nguyên VND không âm.';
      } else if (stockRaw !== '' && (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0)) {
        bulkError.textContent = 'Tồn kho phải là số nguyên không âm.';
      } else if (receivedAt && !/^\d{4}-\d{2}-\d{2}$/.test(receivedAt)) {
        bulkError.textContent = 'Ngày nhập không hợp lệ.';
      } else if (receivedAt && (Number.isNaN(receivedDate.getTime()) || receivedDate.toISOString().slice(0, 10) !== receivedAt)) {
        bulkError.textContent = 'Ngày nhập không hợp lệ.';
      } else if (priceSourceUrl && !isHttpUrl(priceSourceUrl)) {
        bulkError.textContent = 'Link nguồn giá phải bắt đầu bằng http:// hoặc https://.';
      } else if (priceRaw !== '' && target.products.some((product) => !product.price?.sourceUrl && !priceSourceUrl)) {
        bulkError.textContent = 'Nhập link nguồn giá cho các sản phẩm chưa có giá.';
      } else if (priceSourceUrl && priceRaw === '' && target.products.some((product) => !product.price)) {
        bulkError.textContent = 'Nhập giá khi thêm link cho sản phẩm chưa có giá.';
      }
      if (bulkError.textContent) {
        bulkError.hidden = false;
        bulkError.classList.remove('hidden');
        return;
      }
      updates = target.products.map((product) => {
        const next = { ...product };
        if (categoryID) {
          next.categoryID = categoryID;
          next.category = state.data.categories.find((category) => category.id === categoryID).name;
        }
        if (priceRaw !== '' || priceSourceUrl) {
          next.price = { ...(product.price || {}), ...(priceRaw !== '' ? { amount: priceAmount } : {}), currency: 'VND' };
          if (priceSourceUrl) next.price.sourceUrl = priceSourceUrl;
        }
        if (stockRaw !== '') next.stockQuantity = stockQuantity;
        if (receivedAt) next.receivedAt = receivedAt;
        return next;
      });
    }

    bulkApply.disabled = true;
    bulkCancel.disabled = true;
    const failures = [];
    let updated = 0;
    try {
      // Same rule as a single assignment: a paused sale that is set on products is turned on first.
      if (saleToActivate) await request('/sales/' + encodeURIComponent(saleToActivate.id), { method: 'PUT', body: { ...saleToActivate, enabled: true } });
      for (const product of updates) {
        try {
          await request('/products/' + encodeURIComponent(product.id), { method: 'PUT', body: product });
          updated += 1;
          state.selectedProductIds.delete(product.id);
        } catch (error) {
          failures.push({ product, error });
        }
      }
      target.products = failures.map((item) => item.product);
      let refreshError = null;
      if (updated > 0) {
        resetCatalog();
        try {
          await refresh();
        } catch (error) {
          refreshError = error;
          const successfulUpdates = new Map(updates.filter((product) => !failures.some((item) => item.product.id === product.id)).map((product) => [product.id, product]));
          if (Array.isArray(state.data?.products)) {
            state.data.products = state.data.products.map((product) => successfulUpdates.get(product.id) || product);
            renderContent();
          }
        }
      }
      if (failures.length) {
        bulkCount.textContent = failures.length + ' sản phẩm chưa cập nhật được';
        bulkError.textContent = (failures[0].error.message || 'Yêu cầu thất bại.') + (refreshError
          ? ' Danh sách chưa tải lại được: ' + (refreshError.message || 'Yêu cầu thất bại.')
          : '');
        bulkError.hidden = false;
        bulkError.classList.remove('hidden');
      } else {
        if (!disposed) showToast(refreshError
          ? 'Đã cập nhật ' + updated + ' sản phẩm, nhưng danh sách chưa tải lại: ' + (refreshError.message || 'Yêu cầu thất bại.')
          : 'Đã cập nhật ' + updated + ' sản phẩm.');
        bulkApply.disabled = false;
        bulkCancel.disabled = false;
        closeBulkModal();
      }
    } catch (error) {
      bulkError.textContent = updated > 0
        ? 'Đã cập nhật ' + updated + ' sản phẩm nhưng không tải lại được danh sách: ' + (error.message || 'Yêu cầu thất bại.')
        : error.message || 'Yêu cầu thất bại.';
      bulkError.hidden = false;
      bulkError.classList.remove('hidden');
    } finally {
      bulkApply.disabled = false;
      bulkCancel.disabled = false;
    }
  }

  async function changeAccountRole(select) {
    const email = select.dataset.adminEmail;
    const newRole = select.value;
    const prevRole = newRole === 'admin' ? 'user' : 'admin';
    select.disabled = true;
    try {
      await request('/accounts/' + encodeURIComponent(email) + '/role', {
        method: 'PATCH',
        body: { role: newRole },
      });
      const account = state.data?.accounts?.find((acc) => acc.email.toLowerCase() === email.toLowerCase());
      if (account) account.role = newRole;
      showToast('Đã đổi vai trò ' + email + ' thành ' + (newRole === 'admin' ? 'Quản trị viên' : 'Người dùng') + '.');
    } catch (error) {
      select.value = prevRole;
      showToast(error.message || 'Không đổi được vai trò.');
    } finally {
      if (select.isConnected) select.disabled = false;
    }
  }

  async function submitDrawer(form) {
    const { view, mode, record: original } = state.drawer;
    const errorText = form.querySelector('[data-admin-form-error]');
    const submit = form.querySelector('button[type="submit"]');
    errorText.textContent = '';
    submit.disabled = true;
    try {
      if (view.collection === 'orders') {
        const invoice = original.invoice;
        if (form.dataset.adminForm !== 'order-ghn') throw new Error('Trạng thái thanh toán chỉ được cập nhật từ xác nhận của cổng thanh toán.');
        const serviceTypeId = Number(form.elements.namedItem('serviceTypeId')?.value);
        const controls = [...form.querySelectorAll('input[required]')];
        if (!controls.every((control) => control.reportValidity())) return;
        const parcel = {
          serviceTypeId,
          requiredNote: form.elements.namedItem('requiredNote')?.value,
          weight: Number(form.elements.namedItem('parcelWeight')?.value),
          length: Number(form.elements.namedItem('parcelLength')?.value),
          width: Number(form.elements.namedItem('parcelWidth')?.value),
          height: Number(form.elements.namedItem('parcelHeight')?.value),
        };
        if (serviceTypeId === 5) {
          const productFields = [...form.querySelectorAll('[data-ghn-item] input')];
          productFields.forEach((control) => { control.required = true; });
          const validProductFields = productFields.every((control) => control.reportValidity());
          productFields.forEach((control) => { control.required = false; });
          if (!validProductFields) return;
          parcel.items = [...form.querySelectorAll('[data-ghn-item]')].map((fieldset) => ({
            productId: fieldset.dataset.productId,
            weight: Number(fieldset.querySelector('[name="weight"]')?.value),
            length: Number(fieldset.querySelector('[name="length"]')?.value),
            width: Number(fieldset.querySelector('[name="width"]')?.value),
            height: Number(fieldset.querySelector('[name="height"]')?.value),
          }));
        }
        await commit(
          () => request('/orders/' + encodeURIComponent(invoice) + '/ghn', { method: 'POST', body: parcel }),
          'Đã tạo vận đơn GHN cho đơn ' + invoice + '.',
        );
        if (!disposed) closeDrawer();
        return;
      }
      const record = collect(form, view, original, mode);
      if (view.collection === 'accounts') {
        const email = original.email;
        const role = record.role;
        await commit(
          () => request('/accounts/' + encodeURIComponent(email) + '/role', { method: 'PATCH', body: { role } }),
          'Đã cập nhật vai trò cho ' + email + '.',
        );
        if (!disposed) closeDrawer();
        return;
      }
      if (view.collection === 'sales') {
        record.weekdays = [...form.querySelectorAll('input[name="weekday"]:checked')].map((input) => Number(input.value));
        record.specialDates = String(form.elements.namedItem('specialDates')?.value ?? '').split(/[\s,]+/).filter(Boolean);
      }
      if (view.collection === 'categories') {
        if (mode === 'create' && typeof record.id === 'string') record.id = record.id.trim();
        if (typeof record.name !== 'string' || !record.name.trim()) throw new Error('Nhập tên danh mục.');
        record.name = record.name.trim();
      }
      if (view.collection === 'sales') {
        if (record.type === 'coupon') {
          record.couponCode = typeof record.couponCode === 'string' ? record.couponCode.trim().toUpperCase() : '';
          if (!record.couponCode) throw new Error('Nhập mã giảm giá.');
          if (!record.name || !record.name.trim()) record.name = 'Mã ' + record.couponCode;
        }
        record.name = typeof record.name === 'string' ? record.name.trim() : '';
        if (!record.name) throw new Error('Nhập tên chương trình.');
        if (record.scheduled) {
          if (!record.startsAt) throw new Error('Chọn giờ bắt đầu cho khung thời gian.');
          if (!record.endsAt) throw new Error('Chọn giờ kết thúc cho khung thời gian.');
          if (record.startsAt >= record.endsAt) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
        }
      }
      if (mode === 'create' && view.collection !== 'sales' && !record.id) throw new Error('Nhập mã cho ' + view.singular + ' mới.');
      const base = '/' + view.collection;
      await commit(
        () => (mode === 'create'
          ? request(base, { method: 'POST', body: record })
          : request(base + '/' + encodeURIComponent(original.id), { method: 'PUT', body: record })),
        mode === 'create' ? 'Đã thêm ' + view.singular + '.' : 'Đã lưu thay đổi.',
      );
      if (!disposed) closeDrawer();
    } catch (error) {
      if (form.isConnected) errorText.textContent = error.message;
    } finally {
      if (submit.isConnected) submit.disabled = false;
    }
  }

  async function adjustStock(amountInput) {
    const product = state.data?.products.find((item) => item.id === amountInput.dataset.adminId);
    const stepper = amountInput.closest('[data-admin-stock-stepper]');
    const error = stepper?.querySelector('[data-admin-stock-error]');
    const direction = Number(stepper?.dataset.adminStockDirection);
    const rawAmount = amountInput.value.trim();
    const amount = Number(rawAmount);
    if (!product || !error || ![-1, 1].includes(direction)) return;

    error.textContent = '';
    error.hidden = true;
    if (!rawAmount || !Number.isSafeInteger(amount) || amount < 1) {
      error.textContent = 'Nhập số nguyên lớn hơn 0.';
      error.hidden = false;
      amountInput.focus();
      return;
    }

    const nextStock = product.stockQuantity + direction * amount;
    if (!Number.isSafeInteger(nextStock)) {
      error.textContent = 'Tồn kho sau điều chỉnh vượt giới hạn.';
      error.hidden = false;
      amountInput.focus();
      return;
    }
    if (nextStock < 0) {
      error.textContent = 'Số lượng giảm không được vượt tồn kho hiện tại (' + product.stockQuantity + ').';
      error.hidden = false;
      amountInput.focus();
      return;
    }

    amountInput.disabled = true;
    try {
      await commit(
        () => request('/products/' + encodeURIComponent(product.id), { method: 'PUT', body: { ...product, stockQuantity: nextStock } }),
        (product.name || product.id) + ': còn ' + nextStock,
      );
    } catch (error) {
      if (!disposed) showToast(error.message);
      if (amountInput.isConnected) {
        amountInput.disabled = false;
        amountInput.focus();
      }
    }
  }

  function openStockEditor(button) {
    const stepper = button.closest('[data-admin-stock-stepper]');
    const editor = stepper?.querySelector('[data-admin-stock-editor]');
    const amount = editor?.querySelector('[data-admin-stock-amount]');
    const error = editor?.querySelector('[data-admin-stock-error]');
    if (!stepper || !editor || !amount || !error) return;
    stepper.dataset.adminStockDirection = button.dataset.adminStock;
    amount.value = '';
    amount.disabled = false;
    error.textContent = '';
    error.hidden = true;
    editor.hidden = false;
    amount.focus();
  }

  function closeStockEditor(control) {
    const stepper = control.closest('[data-admin-stock-stepper]');
    const editor = stepper?.querySelector('[data-admin-stock-editor]');
    const amount = editor?.querySelector('[data-admin-stock-amount]');
    const error = editor?.querySelector('[data-admin-stock-error]');
    if (!stepper || !editor || !amount || !error) return;
    amount.value = '';
    amount.disabled = false;
    error.textContent = '';
    error.hidden = true;
    editor.hidden = true;
    stepper.querySelector('[data-admin-stock="' + stepper.dataset.adminStockDirection + '"]')?.focus();
  }

  async function assignProductSale(select) {
    const product = state.data?.products.find((item) => item.id === select.dataset.adminId);
    if (!product) return;
    const saleId = select.value || null;
    if ((product.saleId ?? null) === saleId) return;

    const sale = state.data.sales.find((item) => item.id === saleId);
    if (saleId && !sale) {
      select.value = product.saleId || '';
      showToast('Chương trình sale không còn tồn tại. Tải lại trang quản trị rồi thử lại.');
      return;
    }
    if (sale && sale.type !== 'manual') {
      select.value = product.saleId || '';
      showToast(sale.type === 'new-arrival'
        ? '“Hàng mới về” tự áp dụng theo ngày nhập, không thể gán thủ công. Dùng chương trình loại “Gán thủ công cho từng sản phẩm”.'
        : 'Chỉ chương trình loại “Gán thủ công cho từng sản phẩm” mới gán được cho sản phẩm.');
      return;
    }
    const activatesSale = Boolean(sale && !sale.enabled);
    select.disabled = true;
    try {
      await commit(
        async () => {
          // Assigning a paused sale turns it on, so the discount set on the product actually applies.
          if (activatesSale) await request('/sales/' + encodeURIComponent(sale.id), { method: 'PUT', body: { ...sale, enabled: true } });
          await request('/products/' + encodeURIComponent(product.id), { method: 'PUT', body: { ...product, saleId } });
        },
        (product.name || product.id) + (sale ? ': đã chọn ' + (sale.name || sale.id) + (activatesSale ? ' và bật chương trình' : '') : ': đã bỏ chương trình sale'),
      );
    } catch (error) {
      if (select.isConnected) {
        select.value = product.saleId || '';
        select.disabled = false;
      }
      if (!disposed) showToast(error.message);
    }
  }

  async function toggleField(input) {
    const view = currentView();
    const record = state.data?.[view.collection]?.find((item) => item.id === input.dataset.adminId);
    if (!record) return;
    const field = input.dataset.adminToggle;
    input.disabled = true;
    try {
      await commit(
        () => request('/' + view.collection + '/' + encodeURIComponent(record.id), { method: 'PUT', body: { ...record, [field]: input.checked } }),
        (record.name || record.id) + (input.checked ? ': đã bật' : ': đã tắt'),
      );
    } catch (error) {
      if (input.isConnected) {
        input.checked = !input.checked;
        input.disabled = false;
      }
      if (!disposed) showToast(error.message);
    }
  }

  function openRecord(trigger) {
    const view = adminViews.find((item) => item.id === trigger.dataset.adminOpen);
    const record = state.data?.[view?.collection]?.find((item) => item.id === trigger.dataset.adminId);
    if (record) openDrawer(view.id, 'edit', record);
  }

  async function uploadProductImageFile(file) {
    const imageInput = drawer.querySelector('[name="image"]');
    const imagePreview = drawer.querySelector('[data-admin-image-preview]');
    const statusText = drawer.querySelector('[data-admin-image-status]');
    const uploadBtn = drawer.querySelector('[data-admin-image-upload]');
    if (!file || !imageInput) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Chỉ nhận ảnh JPG, PNG hoặc WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ảnh cần nhỏ hơn 5 MB.');
      return;
    }

    if (uploadBtn) uploadBtn.disabled = true;
    if (statusText) statusText.textContent = 'Đang tải ảnh lên…';
    try {
      const response = await fetch('/api/admin/product-image', {
        method: 'POST',
        headers: { Authorization: getAdminAuthorization(), 'Content-Type': file.type },
        body: file,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.url !== 'string') throw new Error(payload.error || 'Không tải được ảnh lên.');
      imageInput.value = payload.url;
      imageInput.dispatchEvent(new Event('input', { bubbles: true }));
      if (imagePreview) {
        imagePreview.src = payload.url;
        imagePreview.classList.remove('hidden');
      }
      if (statusText) statusText.textContent = 'Đã tải ảnh lên thành công.';
      showToast('Đã tải ảnh lên thành công. Bấm "Lưu" để áp dụng.');
    } catch (error) {
      if (statusText) statusText.textContent = error.message || 'Lỗi tải ảnh.';
      showToast(error.message || 'Không tải được ảnh lên.');
    } finally {
      if (uploadBtn && uploadBtn.isConnected) uploadBtn.disabled = false;
    }
  }

  function handlePageClick(event) {
    const copyInvoiceButton = event.target.closest('[data-admin-copy-invoice]');
    if (copyInvoiceButton) {
      void copyInvoice(copyInvoiceButton.dataset.adminCopyInvoice);
      return;
    }
    const categoryTrigger = event.target.closest('[data-admin-category-trigger]');
    if (categoryTrigger) {
      const menu = productFilterBar.querySelector('[data-admin-category-menu]');
      if (menu) {
        const isClosed = menu.classList.contains('hidden');
        menu.classList.toggle('hidden', !isClosed);
        categoryTrigger.setAttribute('aria-expanded', String(isClosed));
      }
      return;
    }
    if (!event.target.closest('[data-admin-category-container]')) {
      const menu = productFilterBar.querySelector('[data-admin-category-menu]');
      const catTrigger = productFilterBar.querySelector('[data-admin-category-trigger]');
      if (menu && !menu.classList.contains('hidden')) {
        menu.classList.add('hidden');
        catTrigger?.setAttribute('aria-expanded', 'false');
      }
    }

    if (event.target.closest('[data-admin-filter-reset]')) {
      resetProductFilters();
      return;
    }
    if (event.target.closest('[data-admin-sales-filter-reset]')) {
      resetSalesFilters();
      return;
    }
    if (event.target.closest('[data-admin-accounts-filter-reset]')) {
      resetAccountFilters();
      return;
    }
    if (event.target.closest('[data-admin-orders-filter-reset]')) {
      resetOrdersFilters();
      return;
    }
    const pageEditor = event.target.closest('[data-admin-page-edit]');
    if (pageEditor) {
      const pageCount = currentPageCount();
      pageEditor.outerHTML = pageInput(state.page, pageCount);
      const input = content.querySelector('[data-admin-page-input]');
      input?.focus();
      input?.select();
      return;
    }
    const pageNav = event.target.closest('[data-admin-page-nav]');
    if (pageNav) {
      const action = pageNav.dataset.adminPageNav;
      const pageCount = currentPageCount();
      if (action === 'first') state.page = 1;
      else if (action === 'last') state.page = pageCount;
      else if (action) state.page = Math.min(Math.max(1, state.page + Number(action)), pageCount);
      renderContent();
      return;
    }
    const activePageInput = content.querySelector('[data-admin-page-input]');
    if (activePageInput && !event.target.closest('[data-admin-pager]')) {
      commitPageInput(activePageInput);
    }
    if (event.target.closest('[data-admin-delete-confirm]')) {
      confirmDelete();
      return;
    }
    if (event.target.closest('[data-admin-delete-cancel]')) {
      closeDeleteModal();
      return;
    }
    if (event.target === deleteModal) {
      closeDeleteModal();
      return;
    }
    if (event.target.closest('[data-admin-bulk-cancel]')) {
      closeBulkModal();
      return;
    }
    if (event.target === bulkModal) {
      closeBulkModal();
      return;
    }
    if (bulkModal.contains(event.target)) return;
    if (event.target.closest('[data-admin-bulk-delete]')) {
      const products = selectedProducts();
      if (products.length) openDeleteModal(adminViews.find((view) => view.id === 'products'), products);
      return;
    }
    if (event.target.closest('[data-admin-bulk-edit]')) {
      openBulkModal('edit');
      return;
    }
    if (event.target.closest('[data-admin-bulk-sale]')) {
      openBulkModal('sale');
      return;
    }
    if (drawer.contains(event.target)) return;
    const exportReport = event.target.closest('[data-report-export]');
    if (exportReport) {
      const from = content.querySelector('[data-report-from]')?.value || '';
      const to = content.querySelector('[data-report-to]')?.value || '';
      if (!from || !to || from > to) {
        showToast('Chọn khoảng ngày hợp lệ trước khi tải báo cáo.');
        return;
      }
      const params = new URLSearchParams({ from, to });
      downloadExport('/api/admin/export/period?' + params.toString(), 'thong-ke-thanh-toan-' + from + '-' + to + '.xlsx', exportReport);
      return;
    }
    const viewButton = event.target.closest('[data-admin-view]');
    if (viewButton) {
      setView(viewButton.dataset.adminView);
      return;
    }
    if (event.target.closest('[data-admin-retry]')) {
      start();
      return;
    }
    if (event.target.closest('[data-admin-create-sale]') && state.data) {
      openDrawer('sales', 'create', { enabled: true, scheduled: false, type: 'manual', discountPercent: 10 });
      return;
    }
    if (event.target.closest('[data-admin-create-coupon]') && state.data) {
      openDrawer('sales', 'create', { enabled: true, scheduled: false, type: 'coupon', couponKind: 'percent', stackable: true, discountPercent: 10, minOrderAmount: 0 });
      return;
    }
    if (event.target.closest('[data-admin-create]') && state.data) {
      openDrawer(state.view, 'create', { ...createDefaults[state.view] });
      return;
    }
    const editProductButton = event.target.closest('[data-admin-product-edit]');
    if (editProductButton) {
      const product = state.data?.products.find((item) => item.id === editProductButton.dataset.adminId);
      if (product) openDrawer('products', 'edit', product);
      return;
    }
    const editCategoryButton = event.target.closest('[data-admin-category-edit]');
    if (editCategoryButton) {
      const category = state.data?.categories.find((item) => item.id === editCategoryButton.dataset.adminId);
      if (category) openDrawer('categories', 'edit', category);
      return;
    }
    const deleteCategoryButton = event.target.closest('[data-admin-category-delete]');
    if (deleteCategoryButton) {
      const category = state.data?.categories.find((item) => item.id === deleteCategoryButton.dataset.adminId);
      const view = adminViews.find((item) => item.id === 'categories');
      if (category && view) openDeleteModal(view, category);
      return;
    }
    const deleteProductButton = event.target.closest('[data-admin-product-delete]');
    if (deleteProductButton) {
      const product = state.data?.products.find((item) => item.id === deleteProductButton.dataset.adminId);
      const view = adminViews.find((item) => item.id === 'products');
      if (product) openDeleteModal(view, product);
      return;
    }
    const stockOpenButton = event.target.closest('[data-admin-stock-open]');
    if (stockOpenButton) {
      openStockEditor(stockOpenButton);
      return;
    }
    const stockCancelButton = event.target.closest('[data-admin-stock-cancel]');
    if (stockCancelButton) {
      closeStockEditor(stockCancelButton);
      return;
    }
    // Inline controls (stock stepper, switches) act on their own and do not open the editor.
    if (event.target.closest('[data-admin-inline]')) return;
    const openTrigger = event.target.closest('[data-admin-open]');
    if (openTrigger) openRecord(openTrigger);
  }

  // Shows the fields that belong to the chosen kind: product campaigns, coupon by amount, or coupon by percent.
  function syncSaleFields(form) {
    if (!form) return;
    const isCoupon = form.elements.namedItem('type')?.value === 'coupon';
    if (isCoupon) {
      const kind = form.elements.namedItem('couponKind')?.value || 'percent';
      for (const element of form.querySelectorAll('[data-admin-show-when]')) {
        const allowed = element.dataset.adminShowWhen.split(' ');
        if (allowed.includes('coupon-percent')) {
          element.hidden = kind !== 'percent';
        } else if (allowed.includes('coupon-fixed')) {
          element.hidden = kind !== 'fixed';
        } else if (allowed.includes('coupon')) {
          element.hidden = false;
        } else {
          element.hidden = true;
        }
      }
      return;
    }
    const type = form.elements.namedItem('type')?.value;
    for (const element of form.querySelectorAll('[data-admin-show-when]')) {
      const allowed = element.dataset.adminShowWhen.split(' ');
      element.hidden = !allowed.includes(type);
    }
  }

  // Time-window switch on a sale: show the red stars and mark the two dates required only while it is on.
  function syncSaleWindow(form) {
    const scheduled = form.elements.namedItem('scheduled')?.checked === true;
    for (const star of form.querySelectorAll('[data-admin-window-star]')) star.hidden = !scheduled;
    for (const name of ['startsAt', 'endsAt']) {
      const input = form.elements.namedItem(name);
      if (input) input.required = scheduled;
    }
  }

  function handlePageChange(event) {
    if (event.target.matches('[data-admin-account-role]')) {
      changeAccountRole(event.target);
      return;
    }
    if (event.target.matches('[data-admin-accounts-filter]')) {
      state.accountFilters.role = event.target.value;
      state.page = 1;
      renderContent();
      renderNav();
      return;
    }
    if (event.target.matches('[data-admin-orders-filter]')) {
      state.ordersFilters.status = event.target.value;
      state.page = 1;
      renderContent();
      renderNav();
      return;
    }
    if (event.target.matches('[data-admin-image-file]')) {
      const file = event.target.files?.[0];
      if (file) uploadProductImageFile(file);
      return;
    }
    if (event.target.matches('[data-admin-category-all]')) {
      state.productFilters.categories.clear();
      state.page = 1;
      renderProductFilterOptions();
      renderContent();
      renderNav();
      return;
    }
    if (event.target.matches('[data-admin-category-item]')) {
      const id = event.target.dataset.adminCategoryItem;
      if (event.target.checked) state.productFilters.categories.add(id);
      else state.productFilters.categories.delete(id);
      state.page = 1;
      renderProductFilterOptions();
      renderContent();
      renderNav();
      return;
    }
    if (event.target.matches('[data-admin-sales-filter]')) {
      state.salesFilters[event.target.dataset.adminSalesFilter] = event.target.value;
      state.page = 1;
      renderContent();
      renderNav();
      return;
    }
    if (event.target.matches('[data-admin-coupon-kind-toggle]') && event.target.form) {
      const hiddenInput = event.target.form.elements.namedItem('couponKind');
      if (hiddenInput) hiddenInput.value = event.target.checked ? 'fixed' : 'percent';
      syncSaleFields(event.target.form);
      return;
    }
    if ((event.target.name === 'type' || event.target.name === 'couponKind') && event.target.form?.hasAttribute('data-admin-form')) {
      syncSaleFields(event.target.form);
      return;
    }
    if (event.target.name === 'scheduled' && event.target.form) {
      syncSaleWindow(event.target.form);
      return;
    }
    if (event.target.matches('[data-admin-select-all-products]')) {
      for (const checkbox of content.querySelectorAll('[data-admin-product-select]')) {
        if (event.target.checked) state.selectedProductIds.add(checkbox.dataset.adminId);
        else state.selectedProductIds.delete(checkbox.dataset.adminId);
      }
      syncProductSelectionControls();
    } else if (event.target.matches('[data-admin-product-select]')) {
      if (event.target.checked) state.selectedProductIds.add(event.target.dataset.adminId);
      else state.selectedProductIds.delete(event.target.dataset.adminId);
      syncProductSelectionControls();
    } else if (event.target.matches('[data-admin-product-filter]')) {
      state.productFilters[event.target.dataset.adminProductFilter] = event.target.value;
      state.page = 1;
      renderContent();
      renderNav();
    } else if (event.target.matches('[data-admin-sale]')) assignProductSale(event.target);
    else if (event.target.matches('[data-admin-toggle]')) toggleField(event.target);
  }

  function handlePageSubmit(event) {
    event.preventDefault();
    if (event.target.matches('[data-admin-assistant-form]')) {
      submitAssistantQuestion(event.target);
      return;
    }
    if (event.target.matches('[data-admin-report-range]')) {
      const from = event.target.querySelector('[data-report-from]').value;
      const to = event.target.querySelector('[data-report-to]').value;
      if (from > to) {
        showToast('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
        return;
      }
      loadReport(from, to, event.submitter || event.target.querySelector('[data-report-refresh]'));
      return;
    }
    if (event.target.matches('[data-admin-bulk-form]')) {
      applyBulkAction(event.target);
      return;
    }
    if (event.target.matches('[data-admin-form]') && state.drawer) submitDrawer(event.target);
  }

  function handlePageKeydown(event) {
    if (!bulkModal.hidden && event.key === 'Escape') {
      event.preventDefault();
      closeBulkModal();
      return;
    }
    if (!deleteModal.hidden && event.key === 'Escape') {
      event.preventDefault();
      closeDeleteModal();
      return;
    }
    if (event.target.matches('[data-admin-page-input]')) {
      if (event.key === 'Enter') {
        event.preventDefault();
        commitPageInput(event.target);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        const parent = event.target.closest('label');
        if (parent) parent.outerHTML = pageIndicator(state.page, currentPageCount());
        return;
      }
    }
    if (event.key === 'Escape' && event.target.matches('[data-admin-stock-amount]')) {
      event.preventDefault();
      closeStockEditor(event.target);
      return;
    }
    if (event.key === 'Enter' && event.target.matches('[data-admin-stock-amount]')) {
      event.preventDefault();
      adjustStock(event.target);
      return;
    }
    if (event.key === 'Escape' && state.drawer) {
      closeDrawer();
      return;
    }
    if (event.key === 'Enter' && event.target.matches('tr[data-admin-open]')) {
      event.preventDefault();
      openRecord(event.target);
    }
  }

  function handlePageFocusout(event) {
    const input = event.target.closest('[data-admin-page-input]');
    if (!input) return;
    window.setTimeout(() => {
      if (!input.isConnected) return;
      const pager = content.querySelector('[data-admin-pager]');
      if (pager && pager.contains(document.activeElement)) return;
      commitPageInput(input);
    }, 0);
  }

  function handleSearch() {
    state.query = search.value;
    state.page = 1;
    renderContent();
    renderNav();
  }

  function resetProductFilters() {
    state.query = '';
    search.value = '';
    state.page = 1;
    state.productFilters = { categories: new Set(), stock: 'all', sale: 'all' };
    renderProductFilterOptions();
    renderContent();
    renderNav();
  }

  function handleDrawerClick(event) {
    const uploadButton = event.target.closest('[data-admin-image-upload]');
    if (uploadButton) {
      const fileInput = drawer.querySelector('[data-admin-image-file]');
      if (fileInput) fileInput.click();
      return;
    }
    if (event.target.closest('[data-admin-close]')) {
      closeDrawer();
      return;
    }
    const customerReturnButton = event.target.closest('[data-admin-customer-return-save]');
    if (customerReturnButton) {
      const invoice = customerReturnButton.dataset.adminInvoice;
      const status = drawer.querySelector('[data-admin-customer-return-status]')?.value;
      if (!invoice || !status) { showToast('Chọn trạng thái cần cập nhật.'); return; }
      if (status === 'rejected' && !window.confirm('Từ chối yêu cầu trả hàng của đơn ' + invoice + '?')) return;
      customerReturnButton.disabled = true;
      commit(
        () => request('/orders/' + encodeURIComponent(invoice) + '/return-request', { method: 'PATCH', body: { status } }),
        'Đã cập nhật yêu cầu trả hàng cho đơn ' + invoice + '.',
      ).then(() => {
        if (!disposed) closeDrawer();
      }).catch((error) => {
        showToast(error.message || 'Không cập nhật được yêu cầu trả hàng.');
      }).finally(() => {
        if (customerReturnButton.isConnected) customerReturnButton.disabled = false;
      });
      return;
    }
    const returnButton = event.target.closest('[data-admin-ghn-return]');
    if (returnButton) {
      const invoice = returnButton.dataset.adminInvoice;
      if (!invoice || !window.confirm('Gửi yêu cầu hoàn vận đơn ' + invoice + ' về người gửi qua GHN?')) return;
      returnButton.disabled = true;
      commit(
        () => request('/orders/' + encodeURIComponent(invoice) + '/ghn/return', { method: 'POST' }),
        'GHN đã nhận yêu cầu hoàn hàng cho đơn ' + invoice + '. Trạng thái tiếp theo sẽ hiện khi GHN cập nhật.',
      ).then(() => {
        if (!disposed) closeDrawer();
      }).catch((error) => {
        showToast(error.message || 'Không gửi được yêu cầu hoàn hàng đến GHN.');
      }).finally(() => {
        if (returnButton.isConnected) returnButton.disabled = false;
      });
      return;
    }
    const labelButton = event.target.closest('[data-admin-ghn-label]');
    if (labelButton) {
      const invoice = labelButton.dataset.adminInvoice;
      if (!invoice) return;
      const labelWindow = window.open('', '_blank');
      if (!labelWindow) {
        showToast('Trình duyệt đã chặn cửa sổ in nhãn. Cho phép cửa sổ bật lên rồi thử lại.');
        return;
      }
      labelWindow.opener = null;
      labelButton.disabled = true;
      request('/orders/' + encodeURIComponent(invoice) + '/ghn/label', { method: 'POST' })
        .then((payload) => {
          const labelUrl = new URL(payload.labelUrl);
          if (labelUrl.protocol !== 'https:') throw new Error('Đường dẫn nhãn GHN không hợp lệ.');
          labelWindow.location.assign(labelUrl.href);
        })
        .catch((error) => {
          labelWindow.close();
          showToast(error.message || 'Không mở được nhãn GHN.');
        })
        .finally(() => {
          if (labelButton.isConnected) labelButton.disabled = false;
        });
      return;
    }
    const syncGhnButton = event.target.closest('[data-admin-ghn-sync]');
    if (syncGhnButton) {
      const invoice = syncGhnButton.dataset.adminInvoice;
      if (!invoice) return;
      syncGhnButton.disabled = true;
      commit(
        () => request('/orders/' + encodeURIComponent(invoice) + '/ghn/sync', { method: 'POST' }),
        'Đã đồng bộ trạng thái GHN cho đơn ' + invoice + '.',
      ).then(() => {
        if (!disposed) closeDrawer();
      }).catch((error) => {
        showToast(error.message || 'Không đồng bộ được trạng thái GHN.');
      }).finally(() => {
        if (syncGhnButton.isConnected) syncGhnButton.disabled = false;
      });
      return;
    }
    const deleteOrderButton = event.target.closest('[data-admin-delete-order]');
    if (deleteOrderButton) {
      const invoice = deleteOrderButton.dataset.adminInvoice;
      if (!invoice) return;
      if (!window.confirm('Bạn có chắc chắn muốn xóa đơn hàng ' + invoice + ' không?')) return;
      deleteOrderButton.disabled = true;
      commit(
        () => request('/orders/' + encodeURIComponent(invoice), { method: 'DELETE' }),
        'Đã xóa đơn hàng ' + invoice + '.',
      ).then(() => {
        if (!disposed) closeDrawer();
      }).catch((err) => {
        showToast(err.message || 'Không thể xóa đơn hàng.');
      }).finally(() => {
        if (deleteOrderButton.isConnected) deleteOrderButton.disabled = false;
      });
      return;
    }
    const deleteButton = event.target.closest('[data-admin-delete]');
    if (deleteButton) {
      if (state.drawer) openDeleteModal(state.drawer.view, state.drawer.record);
      return;
    }
    if (event.target.closest('[data-admin-duplicate]') && state.drawer) {
      const { view, record } = state.drawer;
      const copy = { ...record, id: record.id + '-copy' };
      if (typeof copy.slug === 'string') copy.slug += '-copy';
      if (typeof copy.name === 'string') copy.name += ' (bản sao)';
      delete copy.processedPaymentInvoices;
      delete copy.sold;
      delete copy.reviews;
      openDrawer(view.id, 'create', copy);
    }
  }

  function handleDrawerInput(event) {
    if (event.target.name !== 'image') return;
    const preview = drawer.querySelector('[data-admin-image-preview]');
    if (!preview) return;
    const path = event.target.value.trim();
    preview.hidden = !path;
    preview.classList.toggle('hidden', !path);
    if (path) preview.src = path;
  }

  page.addEventListener('click', handlePageClick);
  page.addEventListener('change', handlePageChange);
  page.addEventListener('focusout', handlePageFocusout);
  page.addEventListener('submit', handlePageSubmit);
  page.addEventListener('keydown', handlePageKeydown);
  search.addEventListener('input', handleSearch);
  drawer.addEventListener('click', handleDrawerClick);
  drawer.addEventListener('input', handleDrawerInput);
  backdrop.addEventListener('click', closeDrawer);
  start();

  return () => {
    disposed = true;
    reportRequestId += 1;
    destroyReportCharts();
    window.clearTimeout(toastTimer);
    document.body.style.overflow = '';
    page.removeEventListener('click', handlePageClick);
    page.removeEventListener('change', handlePageChange);
    page.removeEventListener('focusout', handlePageFocusout);
    page.removeEventListener('submit', handlePageSubmit);
    page.removeEventListener('keydown', handlePageKeydown);
    search.removeEventListener('input', handleSearch);
    drawer.removeEventListener('click', handleDrawerClick);
    drawer.removeEventListener('input', handleDrawerInput);
    backdrop.removeEventListener('click', closeDrawer);
  };
}
