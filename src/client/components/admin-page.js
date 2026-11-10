import { escapeHtml } from '../utils/html.js';
import { isLowStock } from '../utils/inventory.js';
import { formatPrice } from '../utils/pricing.js';
import { renderThemeToggle } from './navigation.js';

const mono = 'text-[11px] uppercase tracking-[0.08em]';
const pillButton = 'inline-flex h-9 shrink-0 items-center justify-center rounded-full px-4 text-sm font-medium transition-transform active:scale-[0.98] disabled:cursor-wait disabled:opacity-60';
const primaryButton = pillButton + ' bg-accent text-accent-text';
const secondaryButton = pillButton + ' border border-line text-ink hover:bg-panel';
const fieldInput = 'h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors focus:border-ink';
const fieldArea = 'min-h-24 w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-sm leading-6 text-ink outline-none transition-colors focus:border-ink';
const stepButton = 'grid h-7 w-7 place-items-center rounded-full border border-line text-sm text-ink transition-colors hover:bg-panel disabled:opacity-40';

export const adminViews = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'products', label: 'Sản phẩm', collection: 'products', singular: 'sản phẩm' },
  { id: 'categories', label: 'Danh mục', collection: 'categories', singular: 'danh mục' },
  { id: 'sales', label: 'Khuyến mãi', collection: 'sales', singular: 'khuyến mãi' },
  { id: 'reports', label: 'Báo cáo' },
];

const fieldLabels = {
  id: 'Mã', slug: 'Slug', legacySlug: 'Slug cũ', name: 'Tên', categoryID: 'Danh mục', image: 'Ảnh sản phẩm',
  imageAlt: 'Mô tả ảnh', description: 'Mô tả chi tiết', features: 'Điểm nổi bật (JSON)', price: 'Giá', amount: 'Giá bán (VND)',
  sourceName: 'Nguồn', sourceUrl: 'Link nguồn', seller: 'Người bán', checkedAt: 'Ngày kiểm tra', note: 'Ghi chú',
  stockQuantity: 'Tồn kho', receivedAt: 'Ngày nhập', index: 'Thứ tự', type: 'Loại', enabled: 'Đang áp dụng',
  maxAgeDays: 'Áp dụng cho hàng nhập trong (ngày)', discountPercent: 'Giảm (%)',
};
// `category` mirrors categoryID, saleId is managed in the product table, processedPaymentInvoices belongs to payments,
// and sold/reviews are written by orders and reviews (the server ignores them on product saves).
const hiddenFields = { products: new Set(['category', 'processedPaymentInvoices', 'saleId', 'sold', 'reviews']) };
// Prices are always VND, so the currency is set on save instead of being edited.
const hiddenChildFields = { products: new Set(['currency']) };
const longTextFields = new Set(['description', 'note', 'imageAlt']);
const defaultRecords = { categories: { id: '', index: '', name: '', description: '', image: '', imageAlt: '' } };

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sampleValue(records, key) {
  return records.map((record) => record?.[key]).find((value) => value !== null && value !== undefined);
}

function kindOf(key, sample) {
  if (key === 'categoryID') return 'select';
  if (typeof sample === 'number') return 'number';
  if (typeof sample === 'boolean') return 'boolean';
  if (typeof sample === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(sample)) return 'date';
    return longTextFields.has(key) || sample.length > 100 ? 'textarea' : 'text';
  }
  return 'json';
}

// Form schema inferred from the record and its siblings, so every collection gets typed inputs.
export function buildFields(collection, records, record) {
  const keys = [...new Set([...Object.keys(record || {}), ...Object.keys(records[0] || {}), ...Object.keys(defaultRecords[collection] || {})])]
    .filter((key) => !hiddenFields[collection]?.has(key));

  return keys.map((key) => {
    const sample = sampleValue(records, key) ?? defaultRecords[collection]?.[key];
    if (isPlainObject(sample) && Object.values(sample).every((value) => !isPlainObject(value) && !Array.isArray(value))) {
      const nested = records.map((item) => item?.[key]).filter(isPlainObject);
      const children = [...new Set(nested.flatMap((value) => Object.keys(value)))]
        .filter((childKey) => !hiddenChildFields[collection]?.has(childKey))
        .map((childKey) => ({ key: childKey, path: key + '.' + childKey, kind: kindOf(childKey, sampleValue(nested, childKey)) }));
      return { key, path: key, kind: 'group', children };
    }
    return { key, path: key, kind: kindOf(key, sample) };
  });
}

function label(key) {
  return fieldLabels[key] || key;
}

function renderInput(field, value, { categories, readOnly }) {
  const id = 'admin-field-' + field.path.replace('.', '-');
  const common = ' id="' + id + '" name="' + escapeHtml(field.path) + '" data-kind="' + field.kind + '"' + (readOnly ? ' readonly' : '');
  const text = value === null || value === undefined ? '' : String(value);

  if (field.kind === 'boolean') {
    return '<label class="flex items-center justify-between gap-4 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm" for="' + id + '">' +
      '<span>' + escapeHtml(label(field.key)) + '</span>' +
      '<input class="ui-switch" type="checkbox" role="switch"' + common + (value ? ' checked' : '') + ' /></label>';
  }

  let control;
  if (field.kind === 'select') {
    control = '<select class="' + fieldInput + '"' + common + ' required>' +
      '<option value="">Chọn danh mục</option>' +
      categories.map((category) => '<option value="' + escapeHtml(category.id) + '"' + (category.id === value ? ' selected' : '') + '>' + escapeHtml(category.name) + '</option>').join('') +
      '</select>';
  } else if (field.kind === 'textarea') {
    control = '<textarea class="' + fieldArea + '"' + common + '>' + escapeHtml(text) + '</textarea>';
  } else if (field.kind === 'json') {
    control = '<textarea class="' + fieldArea + ' text-xs" spellcheck="false"' + common + '>' + escapeHtml(value === undefined || value === null ? '' : JSON.stringify(value, null, 2)) + '</textarea>';
  } else {
    const type = field.kind === 'number' ? 'number" step="any' : field.kind === 'date' ? 'date' : 'text';
    control = '<input class="' + fieldInput + (readOnly ? ' bg-panel text-muted' : '') + '" type="' + type + '"' + common + ' value="' + escapeHtml(text) + '"' + (field.key === 'id' ? ' required' : '') + ' />';
  }
  if (field.key === 'image' && context.collection === 'products') {
    control += '<div class="mt-2 flex flex-wrap items-center gap-2"><input class="min-w-0 flex-1 text-xs" data-admin-image-file type="file" accept="image/jpeg,image/png,image/webp" />' +
      '<button class="' + secondaryButton + '" type="button" data-admin-image-upload>Tải ảnh lên</button></div>';
    control += '<img class="mt-1 h-28 w-28 rounded-lg border border-line bg-white object-contain p-1' + (text ? '' : ' hidden') + '" src="' + escapeHtml(text) + '" alt="" data-admin-image-preview />';
  }

  return '<div class="grid gap-1.5"><label class="text-sm font-medium" for="' + id + '">' + escapeHtml(label(field.key)) + '</label>' + control + '</div>';
}

export function renderFields(fields, record, context) {
  return fields.map((field) => {
    if (field.kind !== 'group') {
      return renderInput(field, record?.[field.key], { ...context, readOnly: field.key === 'id' && context.mode === 'edit' });
    }
    const group = isPlainObject(record?.[field.key]) ? record[field.key] : {};
    return '<fieldset class="grid gap-3 rounded-xl border border-line p-4">' +
      '<legend class="px-1 text-sm font-medium">' + escapeHtml(label(field.key)) + '</legend>' +
      '<div class="grid gap-3 sm:grid-cols-2">' + field.children.map((child) => renderInput(child, group[child.key], context)).join('') + '</div>' +
      '</fieldset>';
  }).join('');
}

export function renderAdminPage(session) {
  const navItem = (view, extra) => (
    '<button class="' + extra + '" type="button" data-admin-view="' + view.id + '">' +
    '<span>' + view.label + '</span><span class="text-[11px] tabular-nums opacity-70" data-admin-count="' + view.id + '"></span></button>'
  );
  const sideNav = adminViews.map((view) => navItem(view, 'flex h-9 items-center justify-between rounded-lg px-3 text-left text-sm text-muted transition-colors hover:bg-panel hover:text-ink aria-[current=page]:bg-panel aria-[current=page]:font-medium aria-[current=page]:text-ink')).join('');
  const topNav = adminViews.map((view) => navItem(view, 'inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-sm text-muted aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-accent-text')).join('');

  return (
    '<div class="min-h-dvh bg-paper text-ink lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]" data-admin-page>' +
    '<aside class="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-4 py-5 lg:flex" aria-label="Quản trị">' +
    '<a class="' + mono + ' inline-flex items-center gap-2 px-3 font-semibold tracking-[0.14em]" href="#overview"><img src="/assets/app-logo.svg" alt="" width="28" height="28" class="h-7 w-7 shrink-0 rounded-md" /><span>Góc Setup</span></a>' +
    '<p class="mt-1 px-3 text-xs text-muted">Quản trị</p>' +
    '<nav class="mt-8 grid gap-1" aria-label="Mục quản trị">' + sideNav + '</nav>' +
    '<div class="mt-auto grid gap-1 border-t border-line pt-4 text-sm">' +
    '<p class="truncate px-3 pb-2 text-xs text-muted">' + escapeHtml(session?.email || '') + '</p>' +
    '<a class="flex h-9 items-center rounded-lg px-3 text-muted transition-colors hover:bg-panel hover:text-ink" href="#overview">Xem cửa hàng</a>' +
    '<a class="flex h-9 items-center rounded-lg px-3 text-muted transition-colors hover:bg-panel hover:text-ink" href="#/logout">Đăng xuất</a>' +
    '</div></aside>' +

    '<div class="min-w-0">' +
    '<header class="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur lg:hidden">' +
    '<div class="flex h-14 items-center justify-between px-4">' +
    '<a class="' + mono + ' inline-flex items-center gap-2 font-semibold tracking-[0.14em]" href="#overview"><img src="/assets/app-logo.svg" alt="" width="28" height="28" class="h-7 w-7 shrink-0 rounded-md" /><span>Góc Setup</span></a>' +
    '<span class="flex items-center gap-3"><a class="text-sm text-muted hover:text-ink" href="#/logout">Đăng xuất</a>' + renderThemeToggle() + '</span></div>' +
    '<nav class="flex gap-2 overflow-x-auto px-4 pb-3" aria-label="Mục quản trị">' + topNav + '</nav></header>' +

    '<main class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">' +
    '<div class="grid gap-3">' +
    '<span class="flex items-center gap-3"><h1 class="text-2xl font-semibold tracking-[-0.03em] sm:text-3xl" data-admin-title>Tổng quan</h1>' +
    '<span class="hidden lg:inline-flex">' + renderThemeToggle() + '</span></span>' +
    '<div class="flex w-full flex-wrap items-center gap-2" data-admin-tools hidden>' +
    '<div class="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto" data-admin-product-filters hidden>' +
    '<label class="sr-only" for="admin-product-category">Danh mục sản phẩm</label>' +
    '<select id="admin-product-category" class="' + fieldInput + ' col-span-2 h-9 sm:col-span-1 sm:w-44" data-admin-product-filter="category"><option value="">Tất cả danh mục</option></select>' +
    '<label class="sr-only" for="admin-product-stock">Trạng thái tồn kho</label>' +
    '<select id="admin-product-stock" class="' + fieldInput + ' h-9 sm:w-36" data-admin-product-filter="stock">' +
    '<option value="all">Mọi mức tồn kho</option><option value="in-stock">Còn hàng</option><option value="low-stock">Sắp hết</option><option value="out-of-stock">Hết hàng</option></select>' +
    '<label class="sr-only" for="admin-product-sale">Trạng thái sale</label>' +
    '<select id="admin-product-sale" class="' + fieldInput + ' h-9 sm:w-36" data-admin-product-filter="sale">' +
    '<option value="all">Mọi trạng thái sale</option><option value="assigned">Đã gán sale</option><option value="unassigned">Chưa gán sale</option></select>' +
    '<span data-admin-filter-reset-wrapper hidden><button class="' + secondaryButton + ' h-9 px-3" type="button" data-admin-filter-reset>Xóa bộ lọc</button></span>' +
    '</div>' +
    '<label class="sr-only" for="admin-search">Tìm kiếm</label>' +
    '<input id="admin-search" class="' + fieldInput + ' h-9 min-w-0 flex-1 rounded-full sm:w-64" type="search" placeholder="Tìm theo tên hoặc mã" autocomplete="off" data-admin-search />' +
    '<button class="' + primaryButton + '" type="button" data-admin-create>Thêm mới</button></div></div>' +
    '<div class="mt-6" data-admin-content aria-live="polite"></div>' +
    '</main></div>' +

    '<div class="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px]" data-admin-backdrop hidden></div>' +
    '<aside class="fixed inset-y-0 right-0 z-40 flex w-full max-w-lg flex-col border-l border-line bg-paper shadow-xl" role="dialog" aria-modal="true" aria-labelledby="admin-drawer-title" data-admin-drawer hidden></aside>' +
    '<p class="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-accent px-4 py-2 text-sm text-accent-text shadow-lg" role="status" aria-live="polite" data-admin-toast hidden></p>' +
    '<div class="fixed inset-0 z-50 bg-black/40 p-4" data-admin-delete-modal hidden>' +
    '<section class="absolute left-1/2 top-1/2 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-paper p-5 shadow-xl" role="alertdialog" aria-modal="true" aria-labelledby="admin-delete-title" aria-describedby="admin-delete-message">' +
    '<h2 id="admin-delete-title" class="text-lg font-semibold">Xác nhận xóa</h2>' +
    '<p id="admin-delete-message" class="mt-2 text-sm text-muted" data-admin-delete-message></p>' +
    '<p class="hidden mt-3 text-sm text-sale" data-admin-delete-error role="alert"></p>' +
    '<footer class="mt-5 flex justify-end gap-2"><button class="' + secondaryButton + '" type="button" data-admin-delete-cancel>Hủy</button>' +
    '<button class="' + pillButton + ' bg-sale text-sale-text" type="button" data-admin-delete-confirm>Xóa</button></footer>' +
    '</section></div>' +
    '<div class="fixed inset-0 z-50 bg-black/40 p-4" data-admin-bulk-modal hidden>' +
    '<section class="absolute left-1/2 top-1/2 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-paper p-5 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="admin-bulk-title" aria-describedby="admin-bulk-count">' +
    '<h2 id="admin-bulk-title" class="text-lg font-semibold" data-admin-bulk-title></h2>' +
    '<p id="admin-bulk-count" class="mt-1 text-sm text-muted" data-admin-bulk-count></p>' +
    '<form class="mt-4 grid gap-4" data-admin-bulk-form>' +
    '<div class="grid gap-3" data-admin-bulk-body></div>' +
    '<p class="text-sm text-sale" data-admin-bulk-error role="alert" hidden></p>' +
    '<footer class="flex justify-end gap-2"><button class="' + secondaryButton + '" type="button" data-admin-bulk-cancel>Hủy</button>' +
    '<button class="' + primaryButton + '" type="submit" data-admin-bulk-apply>Áp dụng</button></footer></form>' +
    '</section></div>' +
    '</div>'
  );
}

export function renderSkeleton() {
  const row = '<div class="skeleton h-12 rounded-lg"></div>';
  return '<div class="grid gap-2" aria-busy="true"><span class="sr-only">Đang tải…</span>' + row.repeat(6) + '</div>';
}

export function renderLoadError(message) {
  return '<div class="rounded-xl border border-line bg-surface p-8 text-center">' +
    '<p class="font-medium">Chưa tải được dữ liệu</p>' +
    '<p class="mt-1 text-sm text-muted">' + escapeHtml(message) + '</p>' +
    '<button class="' + secondaryButton + ' mt-5" type="button" data-admin-retry>Thử lại</button></div>';
}

function priceText(product) {
  return product.price ? formatPrice(product.price) : 'Chưa có giá';
}

function stockBadge(stock) {
  if (!Number.isSafeInteger(stock)) return '<span class="text-muted">-</span>';
  const tone = stock === 0 ? 'bg-sale text-sale-text' : isLowStock(stock) ? 'border border-sale text-sale' : 'bg-panel text-ink';
  return '<span class="inline-flex min-w-9 justify-center rounded-full px-2 py-0.5 text-xs tabular-nums ' + tone + '">' + escapeHtml(stock) + '</span>';
}

// Either inventory control opens the quantity input; Enter applies the chosen direction.
function stockStepper(product) {
  const stock = product.stockQuantity;
  const id = escapeHtml(product.id);
  return '<div class="relative inline-flex items-center gap-1.5" data-admin-inline data-admin-stock-stepper>' +
    '<button class="' + stepButton + '" type="button" data-admin-stock-open data-admin-stock="-1" data-admin-id="' + id + '" aria-label="Giảm tồn kho"' + (stock > 0 ? '' : ' disabled') + '>−</button>' +
    stockBadge(stock) +
    '<button class="' + stepButton + '" type="button" data-admin-stock-open data-admin-stock="1" data-admin-id="' + id + '" aria-label="Tăng tồn kho">+</button>' +
    '<div class="absolute right-0 top-0 z-20 w-36 rounded-lg border border-line bg-surface p-2 shadow-lg" data-admin-stock-editor hidden>' +
    '<span class="inline-flex items-center gap-1">' +
    '<label class="sr-only" for="admin-stock-amount-' + id + '">Số lượng điều chỉnh</label>' +
    '<input id="admin-stock-amount-' + id + '" class="h-8 w-16 rounded-lg border border-line bg-surface px-1 text-center text-sm text-ink outline-none focus:border-ink" type="number" min="1" step="1" inputmode="numeric" placeholder="SL" data-admin-stock-amount data-admin-id="' + id + '" aria-label="Số lượng điều chỉnh tồn kho cho ' + escapeHtml(product.name || product.id) + '" />' +
    '<button class="grid h-8 w-8 place-items-center rounded-full border border-line text-sm text-muted hover:bg-panel hover:text-ink" type="button" data-admin-stock-cancel aria-label="Hủy điều chỉnh tồn kho">×</button>' +
    '</span><p class="mt-1 text-xs text-sale" data-admin-stock-error role="alert" hidden></p></div></div>';
}

function productActions(product) {
  const id = escapeHtml(product.id);
  const name = escapeHtml(product.name || product.id);
  const buttonClass = 'grid h-8 w-8 place-items-center rounded-full transition-colors hover:bg-panel';
  return '<span class="inline-flex items-center gap-1" data-admin-inline>' +
    '<button class="' + buttonClass + ' text-muted hover:text-ink" type="button" data-admin-product-edit data-admin-id="' + id + '" aria-label="Sửa ' + name + '" title="Sửa sản phẩm">' +
    '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button>' +
    '<button class="' + buttonClass + ' text-sale hover:bg-sale/10 hover:text-sale" type="button" data-admin-product-delete data-admin-id="' + id + '" aria-label="Xóa ' + name + '" title="Xóa sản phẩm">' +
    '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/></svg></button></span>';
}

function categoryActions(category) {
  const id = escapeHtml(category.id);
  const name = escapeHtml(category.name || category.id);
  const buttonClass = 'grid h-8 w-8 place-items-center rounded-full transition-colors hover:bg-panel';
  return '<span class="inline-flex items-center justify-end gap-1" data-admin-inline>' +
    '<button class="' + buttonClass + ' text-muted hover:text-ink" type="button" data-admin-category-edit data-admin-id="' + id + '" aria-label="Sửa ' + name + '" title="Sửa danh mục">' +
    '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button>' +
    '<button class="' + buttonClass + ' text-sale hover:bg-sale/10 hover:text-sale" type="button" data-admin-category-delete data-admin-id="' + id + '" aria-label="Xóa ' + name + '" title="Xóa danh mục">' +
    '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/></svg></button></span>';
}

function statTile(labelText, value, note = '') {
  return '<div class="rounded-xl border border-line bg-surface p-4 sm:p-5">' +
    '<p class="text-sm text-muted">' + labelText + '</p>' +
    '<p class="mt-2 text-3xl font-semibold tabular-nums tracking-[-0.03em]">' + escapeHtml(value) + '</p>' +
    (note ? '<p class="mt-1 text-xs text-muted">' + note + '</p>' : '') + '</div>';
}

function thumbnail(product) {
  return product.image
    ? '<img class="h-10 w-10 shrink-0 rounded-md border border-line bg-white object-contain p-0.5" src="' + escapeHtml(product.image) + '" alt="" loading="lazy" />'
    : '<span class="h-10 w-10 shrink-0 rounded-md bg-panel"></span>';
}

function productRow(product, categoryNames, trailing) {
  return '<div class="flex items-center gap-3 px-4 py-3">' +
    '<button class="flex min-w-0 flex-1 items-center gap-3 text-left" type="button" data-admin-open="products" data-admin-id="' + escapeHtml(product.id) + '">' +
    thumbnail(product) + '<span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium hover:underline">' + escapeHtml(product.name || product.id) + '</span>' +
    '<span class="block truncate text-xs text-muted">' + escapeHtml(categoryNames.get(product.categoryID) || product.categoryID || '') + '</span></span></button>' +
    trailing + '</div>';
}

export function renderOverview({ products, categories, sales }) {
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const totalStock = products.reduce((sum, product) => sum + (Number.isSafeInteger(product.stockQuantity) ? product.stockQuantity : 0), 0);
  const outOfStock = products.filter((product) => product.stockQuantity === 0).length;
  const needsRestock = products
    .filter((product) => product.stockQuantity === 0 || isLowStock(product.stockQuantity))
    .sort((left, right) => left.stockQuantity - right.stockQuantity);
  const recent = products
    .filter((product) => typeof product.receivedAt === 'string')
    .sort((left, right) => right.receivedAt.localeCompare(left.receivedAt))
    .slice(0, 5);
  const activeSales = sales.filter((sale) => sale.enabled);

  const panel = (title, body) => '<section class="overflow-hidden rounded-xl border border-line bg-surface">' +
    '<h2 class="border-b border-line px-4 py-3 text-sm font-semibold">' + title + '</h2>' + body + '</section>';
  const restockBody = needsRestock.length
    ? '<div class="divide-y divide-line">' + needsRestock.slice(0, 6).map((product) => productRow(product, categoryNames, stockStepper(product))).join('') + '</div>'
    : '<p class="px-4 py-8 text-center text-sm text-muted">Tồn kho đang ổn.</p>';
  const recentBody = recent.length
    ? '<div class="divide-y divide-line">' + recent.map((product) => productRow(product, categoryNames, '<span class="shrink-0 text-xs text-muted">' + escapeHtml(product.receivedAt) + '</span>')).join('') + '</div>'
    : '<p class="px-4 py-8 text-center text-sm text-muted">Chưa có dữ liệu ngày nhập.</p>';

  return '<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">' +
    statTile('Sản phẩm', products.length, categories.length + ' danh mục') +
    statTile('Tổng tồn kho', totalStock.toLocaleString('vi-VN')) +
    statTile('Cần nhập thêm', needsRestock.length, outOfStock + ' sản phẩm hết hàng') +
    statTile('Khuyến mãi đang chạy', activeSales.length, sales.length + ' chương trình') +
    '</div>' +
    '<div class="mt-6 grid gap-6 lg:grid-cols-2">' +
    panel('Cần nhập thêm', restockBody) +
    panel('Mới nhập', recentBody) +
    '</div>';
}

export function renderReportsPage() {
  const metric = (labelText, valueAttribute) => '<div class="rounded-xl border border-line bg-surface p-4 sm:p-5">' +
    '<p class="text-sm text-muted">' + labelText + '</p>' +
    '<p class="mt-2 text-2xl font-semibold tabular-nums tracking-[-0.03em]" data-report-value="' + valueAttribute + '">—</p></div>';
  const chartPanel = (title, description, canvasAttribute) => '<section class="overflow-hidden rounded-xl border border-line bg-surface">' +
    '<header class="border-b border-line px-4 py-3"><h2 class="text-sm font-semibold">' + title + '</h2>' +
    '<p class="mt-1 text-xs text-muted">' + description + '</p></header>' +
    '<div class="relative h-72 p-4"><canvas data-report-chart="' + canvasAttribute + '" role="img" aria-label="' + title + '"></canvas>' +
    (canvasAttribute === 'products' ? '<p class="absolute inset-0 hidden place-items-center text-sm text-muted" data-report-chart-empty>Chưa có sản phẩm bán trong khoảng ngày này.</p>' : '') +
    '</div></section>';

  return '<div class="grid gap-6" data-admin-report-page aria-busy="true">' +
    '<form class="grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end" data-admin-report-range>' +
    '<label class="grid gap-1.5 text-sm text-muted" for="admin-report-from">Từ ngày<input id="admin-report-from" class="' + fieldInput + '" type="date" name="from" required data-report-from /></label>' +
    '<label class="grid gap-1.5 text-sm text-muted" for="admin-report-to">Đến ngày<input id="admin-report-to" class="' + fieldInput + '" type="date" name="to" required data-report-to /></label>' +
    '<button class="' + primaryButton + '" type="submit" data-report-refresh>Cập nhật</button>' +
    '<button class="' + secondaryButton + '" type="button" data-report-export>Tải Excel</button>' +
    '<p class="text-xs leading-5 text-muted sm:col-span-4">Biểu đồ tính các đơn đã thanh toán theo ngày thanh toán tại Việt Nam.</p></form>' +
    '<p class="text-sm text-muted" data-report-loading>Đang tải báo cáo…</p>' +
    '<p class="hidden rounded-lg border border-sale/30 bg-sale/10 px-4 py-3 text-sm text-sale" data-report-error role="alert"></p>' +
    '<section class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-live="polite">' +
    metric('Đơn đã thanh toán', 'orders') + metric('Doanh thu', 'revenue') +
    metric('Sản phẩm đã bán', 'units') + metric('Trung bình mỗi đơn', 'average') + '</section>' +
    '<div class="grid gap-4 xl:grid-cols-2">' +
    chartPanel('Doanh thu theo ngày', 'Số tiền VND ghi nhận theo ngày thanh toán.', 'revenue') +
    chartPanel('Đơn thanh toán theo ngày', 'Số lượng đơn đã thanh toán trong ngày.', 'orders') +
    '</div>' +
    '<div class="grid gap-4 xl:grid-cols-2">' +
    chartPanel('Sản phẩm đã bán', 'Mười sản phẩm có số lượng bán cao nhất trong khoảng ngày.', 'products') +
    '<section class="overflow-hidden rounded-xl border border-line bg-surface">' +
    '<header class="border-b border-line px-4 py-3"><h2 class="text-sm font-semibold">Đơn hàng gần đây</h2>' +
    '<p class="mt-1 text-xs text-muted" data-report-period></p></header>' +
    '<div class="overflow-x-auto"><table class="w-full min-w-[38rem] text-sm"><thead class="border-b border-line text-left text-xs text-muted"><tr>' +
    '<th class="px-4 py-3 font-medium">Mã hóa đơn</th><th class="px-4 py-3 font-medium">Ngày thanh toán</th>' +
    '<th class="px-4 py-3 font-medium">Sản phẩm</th><th class="px-4 py-3 text-right font-medium">Tổng tiền</th></tr></thead>' +
    '<tbody class="divide-y divide-line" data-report-orders-rows></tbody></table></div>' +
    '<p class="hidden px-4 py-8 text-center text-sm text-muted" data-report-orders-empty>Không có đơn đã thanh toán trong khoảng ngày này.</p></section>' +
    '</div></div>';
}

// The name column absorbs the remaining width and truncates, so the narrow columns stay visible on phones.
const nameColumn = 'w-full max-w-0 text-left';

const columns = {
  products: [
    { head: 'Sản phẩm',
    className: nameColumn, cell: (product, context) => '<span class="flex min-w-0 items-center gap-3">' +
      '<input class="h-4 w-4 shrink-0 cursor-pointer" style="accent-color:var(--color-accent)" type="checkbox" data-admin-product-select data-admin-id="' + escapeHtml(product.id) + '" aria-label="Chọn ' + escapeHtml(product.name || product.id) + '"' +
      (context.selectedProductIds?.has(product.id) ? ' checked' : '') + ' />' + thumbnail(product) +
      '<span class="min-w-0"><span class="block truncate font-medium">' + escapeHtml(product.name || product.id) + '</span><span class="block truncate text-[11px] text-muted">' + escapeHtml(product.slug || product.id) + '</span></span></span>' },
    { head: 'Sale', className: 'hidden md:table-cell', cell: (product, { sales }) => {
      const selectedSale = sales.find((sale) => sale.id === product.saleId);
      const missingSale = product.saleId && !selectedSale
        ? '<option value="' + escapeHtml(product.saleId) + '" selected>Không tồn tại: ' + escapeHtml(product.saleId) + '</option>'
        : '';
      const options = sales.map((sale) => '<option value="' + escapeHtml(sale.id) + '"' + (sale.id === product.saleId ? ' selected' : '') + '>' +
        escapeHtml((sale.name || sale.id) + (sale.enabled ? '' : ' · Đã tắt')) + '</option>').join('');
      return '<span class="inline-flex" data-admin-inline><select class="h-9 w-28 max-w-full rounded-lg border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-ink" aria-label="Chương trình sale cho ' + escapeHtml(product.name || product.id) + '" data-admin-sale data-admin-id="' + escapeHtml(product.id) + '">' +
        '<option value=""' + (!product.saleId ? ' selected' : '') + '>None</option>' + missingSale + options + '</select></span>';
    } },
    { head: 'Danh mục', className: 'hidden md:table-cell', cell: (product, { categoryNames }) => escapeHtml(categoryNames.get(product.categoryID) || product.categoryID || '') },
    { head: 'Giá', className: 'hidden sm:table-cell text-right', cell: (product) => '<span class="tabular-nums">' + escapeHtml(priceText(product)) + '</span>' },
    { head: 'Tồn kho', className: 'text-right', cell: (product) => stockStepper(product) },
    { head: 'Thao tác', className: 'w-20 text-right', cell: (product) => productActions(product) },
  ],
  categories: [
    { head: 'Thứ tự', className: 'w-20', cell: (category) => '<span class="text-muted tabular-nums">' + escapeHtml(category.index ?? '') + '</span>' },
    { head: 'Danh mục', className: nameColumn, cell: (category) => '<span class="block truncate font-medium">' + escapeHtml(category.name || category.id) + '</span><span class="block truncate text-[11px] text-muted">' + escapeHtml(category.id) + '</span>' },
    { head: 'Sản phẩm', className: 'text-right', cell: (category, { productCounts }) => '<span class="tabular-nums">' + escapeHtml(productCounts.get(category.id) || 0) + '</span>' },
    { head: 'Thao tác', className: 'w-20 text-right', cell: categoryActions },
  ],
  sales: [
    { head: 'Chương trình', className: nameColumn, cell: (sale) => '<span class="block truncate font-medium">' + escapeHtml(sale.name || sale.id) + '</span><span class="block truncate text-[11px] text-muted">' + escapeHtml(sale.id) + '</span>' },
    { head: 'Giảm', className: 'text-right', cell: (sale) => '<span class="tabular-nums">' + (Number.isFinite(sale.discountPercent) ? escapeHtml(sale.discountPercent) + '%' : '-') + '</span>' },
    { head: 'Đang chạy', className: 'text-right', cell: (sale) => '<span class="inline-flex" data-admin-inline><input class="ui-switch" type="checkbox" role="switch" aria-label="Bật hoặc tắt ' + escapeHtml(sale.name || sale.id) + '" data-admin-toggle="enabled" data-admin-id="' + escapeHtml(sale.id) + '"' + (sale.enabled ? ' checked' : '') + ' /></span>' },
  ],
};

export function renderProductBulkToolbar() {
  return '<section class="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3" data-admin-bulk-toolbar aria-label="Thao tác hàng loạt">' +
    '<label class="inline-flex items-center gap-2 text-sm"><input class="h-4 w-4 shrink-0 cursor-pointer" style="accent-color:var(--color-accent)" type="checkbox" data-admin-select-all-products aria-label="Chọn tất cả sản phẩm đang hiển thị" /><span>Chọn tất cả đang hiển thị</span></label>' +
    '<span class="text-xs text-muted" data-admin-selected-count aria-live="polite">0 đã chọn</span>' +
    '<span class="ml-auto flex flex-wrap gap-2">' +
    '<button class="' + secondaryButton + ' px-3 text-sale" type="button" data-admin-bulk-delete data-admin-requires-selection disabled>Xóa đã chọn</button>' +
    '<button class="' + secondaryButton + ' px-3" type="button" data-admin-bulk-edit data-admin-requires-selection disabled>Sửa hàng loạt</button>' +
    '<button class="' + primaryButton + ' px-3" type="button" data-admin-bulk-sale data-admin-requires-selection disabled>Thêm sale hàng loạt</button>' +
    '</span></section>';
}

export function renderTable(view, records, context) {
  if (records.length === 0) {
    const hasCriteria = Boolean(context.query || context.hasFilters);
    return '<div class="rounded-xl border border-dashed border-line p-10 text-center">' +
      '<p class="font-medium">' + (hasCriteria ? 'Không có kết quả phù hợp' : 'Chưa có ' + view.singular + ' nào') + '</p>' +
      (context.hasFilters
        ? '<button class="' + secondaryButton + ' mt-5" type="button" data-admin-filter-reset>Xóa bộ lọc</button>'
        : hasCriteria ? '' : '<button class="' + primaryButton + ' mt-5" type="button" data-admin-create>Thêm ' + view.singular + '</button>') +
      '</div>';
  }

  const viewColumns = columns[view.id];
  const head = viewColumns.map((column) => '<th scope="col" class="px-4 py-3 font-medium ' + (column.className || 'text-left') + '">' + column.head + '</th>').join('');
  const rows = records.map((record) => (
    '<tr class="' + (view.id === 'products' ? '' : 'cursor-pointer ') + 'transition-colors hover:bg-panel"' + (view.id === 'products' ? '' : ' data-admin-open="' + view.id + '" data-admin-id="' + escapeHtml(record.id) + '" tabindex="0"') + '>' +
    viewColumns.map((column) => '<td class="whitespace-nowrap px-4 py-3 ' + (column.className || '') + '">' + column.cell(record, context) + '</td>').join('') +
    '</tr>'
  )).join('');

  return '<div class="overflow-x-auto overscroll-x-contain rounded-xl border border-line bg-surface" role="region" aria-label="Bảng ' + escapeHtml(view.label) + '" tabindex="0">' +
    '<table class="w-full text-sm"><thead class="border-b border-line ' + mono + ' text-muted"><tr>' + head + '</tr></thead>' +
    '<tbody class="divide-y divide-line">' + rows + '</tbody></table></div>' +
    '<p class="mt-3 text-xs text-muted">' + records.length + ' ' + view.singular + '</p>';
}

export function renderDrawer(view, record, { mode, records, categories }) {
  const fields = buildFields(view.collection, records, record);
  const title = (mode === 'create' ? 'Thêm ' : 'Sửa ') + view.singular;
  return '<header class="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">' +
    '<h2 id="admin-drawer-title" class="text-base font-semibold">' + title + '</h2>' +
    '<button class="grid h-8 w-8 place-items-center rounded-full text-lg text-muted hover:bg-panel hover:text-ink" type="button" data-admin-close aria-label="Đóng">×</button></header>' +
    '<form class="flex min-h-0 flex-1 flex-col" data-admin-form="' + mode + '" novalidate>' +
    '<div class="grid flex-1 content-start gap-4 overflow-y-auto px-5 py-5">' + renderFields(fields, record, { categories, mode, collection: view.collection }) +
    '<p class="min-h-5 text-sm text-sale" data-admin-form-error role="alert"></p></div>' +
    '<footer class="flex shrink-0 items-center justify-between gap-2 border-t border-line px-5 py-4">' +
    (mode === 'edit'
      ? '<span class="flex gap-1"><button class="' + pillButton + ' px-3 text-sale hover:bg-panel" type="button" data-admin-delete>Xóa</button>' +
        '<button class="' + pillButton + ' px-3 text-muted hover:bg-panel hover:text-ink" type="button" data-admin-duplicate>Nhân bản</button></span>'
      : '<span></span>') +
    '<span class="flex gap-2"><button class="' + secondaryButton + '" type="button" data-admin-close>Hủy</button>' +
    '<button class="' + primaryButton + '" type="submit">' + (mode === 'create' ? 'Thêm' : 'Lưu') + '</button></span></footer></form>';
}
