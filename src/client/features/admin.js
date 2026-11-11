import { adminViews, buildFields, renderDrawer, renderLoadError, renderOverview, renderProductBulkToolbar, renderReportsPage, renderSkeleton, renderTable } from '../components/admin-page.js';
import { resetCatalog } from '../data/catalog.js';
import { clearAdminToken, getAdminAuthorization } from './auth-storage.js';
import { escapeHtml } from '../utils/html.js';
import { isLowStock } from '../utils/inventory.js';

const collections = adminViews.filter((view) => view.collection).map((view) => view.collection);
// Starting values for a new record: a new sale is active until the admin turns it off.
const createDefaults = { sales: { enabled: true } };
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
  if (!page || !title || !tools || !productFilterBar || !search || !content || !drawer || !backdrop || !toastElement
    || !deleteModal || !deleteMessage || !deleteError || !deleteConfirm || !deleteCancel
    || !bulkModal || !bulkTitle || !bulkCount || !bulkForm || !bulkBody || !bulkError || !bulkApply || !bulkCancel) return;

  const state = {
    view: readViewFromHash(), data: null, query: '',
    productFilters: { category: '', stock: 'all', sale: 'all' },
    drawer: null, deleteTarget: null, selectedProductIds: new Set(), bulkTarget: null,
  };
  const reportCharts = { revenue: null, orders: null, products: null };
  let reportRequestId = 0;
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

  function renderNav() {
    // Hide with `invisible`, not `hidden`: the box keeps its height so switching views does not shift the table.
    productFilterBar.classList.toggle('invisible', state.view !== 'products' || !state.data);
    const clearFiltersControl = productFilterBar.querySelector('[data-admin-filter-reset-wrapper]');
    if (clearFiltersControl) clearFiltersControl.hidden = !(state.query.trim() || hasProductFilters());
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
    for (const product of state.data.products) productCounts.set(product.categoryID, (productCounts.get(product.categoryID) || 0) + 1);
    return {
      categoryNames: new Map(state.data.categories.map((category) => [category.id, category.name])),
      productCounts,
      sales: state.data.sales,
      selectedProductIds: state.selectedProductIds,
      query: state.query.trim(),
      hasFilters: state.view === 'products' && hasProductFilters(),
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
    return Boolean(filters.category || filters.stock !== 'all' || filters.sale !== 'all');
  }

  function renderProductFilterOptions() {
    const categorySelect = productFilterBar.querySelector('[data-admin-product-filter="category"]');
    if (!categorySelect) return;

    const categories = state.data.categories;
    if (state.productFilters.category && !categories.some((category) => category.id === state.productFilters.category)) {
      state.productFilters.category = '';
    }
    categorySelect.innerHTML = '<option value="">Tất cả danh mục</option>' + categories.map((category) => (
      '<option value="' + escapeHtml(category.id) + '">' + escapeHtml(category.name || category.id) + '</option>'
    )).join('');
    categorySelect.value = state.productFilters.category;

    for (const filter of productFilterBar.querySelectorAll('[data-admin-product-filter]')) {
      if (filter.dataset.adminProductFilter !== 'category') filter.value = state.productFilters[filter.dataset.adminProductFilter];
    }
  }

  function filtered(records) {
    const query = state.query.trim().toLowerCase();
    if (!query) return records;
    return records.filter((record) => [record.id, record.name, record.slug, record.category]
      .some((value) => typeof value === 'string' && value.toLowerCase().includes(query)));
  }

  function filteredProducts() {
    const { category, stock, sale } = state.productFilters;
    return filtered(state.data.products).filter((product) => {
      if (category && product.categoryID !== category) return false;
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

  async function loadReport(from, to, button) {
    const reportPage = content.querySelector('[data-admin-report-page]');
    if (!reportPage) return;
    const requestId = ++reportRequestId;
    const error = reportPage.querySelector('[data-report-error]');
    const loading = reportPage.querySelector('[data-report-loading]');
    const orderRows = reportPage.querySelector('[data-report-orders-rows]');
    const ordersEmpty = reportPage.querySelector('[data-report-orders-empty]');
    error.hidden = true;
    error.classList.add('hidden');
    loading.hidden = false;
    reportPage.setAttribute('aria-busy', 'true');
    destroyReportCharts();
    for (const value of reportPage.querySelectorAll('[data-report-value]')) value.textContent = '—';
    if (orderRows) orderRows.innerHTML = '';
    if (ordersEmpty) ordersEmpty.hidden = false;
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
    else if (view.id === 'products') {
      renderProductFilterOptions();
      content.innerHTML = renderProductBulkToolbar() + renderTable(view, filteredProducts(), tableContext());
    }
    else content.innerHTML = renderTable(view, filtered(state.data[view.collection]), tableContext());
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
        '<option value="" selected disabled>Chọn chương trình sale</option><option value="' + escapeHtml(clearSaleValue) + '">None (gỡ sale)</option>' + state.data.sales.map((sale) => '<option value="' + escapeHtml(sale.id) + '">' +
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

  async function submitDrawer(form) {
    const { view, mode, record: original } = state.drawer;
    const errorText = form.querySelector('[data-admin-form-error]');
    const submit = form.querySelector('button[type="submit"]');
    errorText.textContent = '';
    submit.disabled = true;
    try {
      const record = collect(form, view, original, mode);
      if (view.collection === 'categories') {
        if (mode === 'create' && typeof record.id === 'string') record.id = record.id.trim();
        if (typeof record.name !== 'string' || !record.name.trim()) throw new Error('Nhập tên danh mục.');
        record.name = record.name.trim();
      }
      if (mode === 'create' && !record.id) throw new Error('Nhập mã cho ' + view.singular + ' mới.');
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

  async function uploadProductImage(button) {
    const fileInput = drawer.querySelector('[data-admin-image-file]');
    const imageInput = drawer.querySelector('[name="image"]');
    const file = fileInput?.files?.[0];
    if (!file || !imageInput) { showToast('Chọn ảnh sản phẩm trước khi tải lên.'); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { showToast('Chỉ nhận ảnh JPG, PNG hoặc WebP.'); return; }
    if (file.size > 5 * 1024 * 1024) { showToast('Ảnh cần nhỏ hơn 5 MB.'); return; }

    button.disabled = true;
    button.textContent = 'Đang tải…';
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
      fileInput.value = '';
      showToast('Đã tải ảnh lên. Lưu sản phẩm để áp dụng.');
    } catch (error) {
      showToast(error.message || 'Không tải được ảnh lên.');
    } finally {
      if (button.isConnected) { button.disabled = false; button.textContent = 'Tải ảnh lên'; }
    }
  }

  function handlePageClick(event) {
    if (event.target.closest('[data-admin-filter-reset]')) {
      resetProductFilters();
      return;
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

  function handlePageChange(event) {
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
      renderContent();
    } else if (event.target.matches('[data-admin-sale]')) assignProductSale(event.target);
    else if (event.target.matches('[data-admin-toggle]')) toggleField(event.target);
  }

  function handlePageSubmit(event) {
    event.preventDefault();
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

  function handleSearch() {
    state.query = search.value;
    renderContent();
  }

  function resetProductFilters() {
    state.query = '';
    search.value = '';
    state.productFilters = { category: '', stock: 'all', sale: 'all' };
    renderContent();
  }

  function handleDrawerClick(event) {
    const uploadButton = event.target.closest('[data-admin-image-upload]');
    if (uploadButton) {
      uploadProductImage(uploadButton);
      return;
    }
    if (event.target.closest('[data-admin-close]')) {
      closeDrawer();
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
    page.removeEventListener('submit', handlePageSubmit);
    page.removeEventListener('keydown', handlePageKeydown);
    search.removeEventListener('input', handleSearch);
    drawer.removeEventListener('click', handleDrawerClick);
    drawer.removeEventListener('input', handleDrawerInput);
    backdrop.removeEventListener('click', closeDrawer);
  };
}
