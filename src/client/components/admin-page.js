import { escapeHtml } from '../utils/html.js';
import { isLowStock } from '../utils/inventory.js';
import { formatPrice } from '../utils/pricing.js';
import { ghnStatusLabel } from '../utils/ghn-status.js';
import { renderGhnTrackingTimeline } from './order-tracking.js';

const mono = 'text-[11px] uppercase tracking-[0.08em]';
const pillButton = 'inline-flex h-9 shrink-0 items-center justify-center rounded-full px-4 text-sm font-medium transition-transform active:scale-[0.98] disabled:cursor-wait disabled:opacity-60';
const primaryButton = pillButton + ' bg-accent text-accent-text';
const secondaryButton = pillButton + ' border border-line text-ink hover:bg-panel';
const fieldInput = 'h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors focus:border-ink';
const fieldArea = 'min-h-24 w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-sm leading-6 text-ink outline-none transition-colors focus:border-ink';
const stepButton = 'grid h-7 w-7 place-items-center rounded-full border border-line text-sm font-medium text-ink transition-colors hover:bg-panel disabled:opacity-40';
const returnableGhnStatuses = new Set(['delivery_fail', 'storing', 'waiting_to_return', 'return']);
const filterInput = 'h-9 shrink-0 rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors focus:border-ink';

export const adminViews = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'orders', label: 'Đơn hàng', collection: 'orders', singular: 'đơn hàng' },
  { id: 'products', label: 'Sản phẩm', collection: 'products', singular: 'sản phẩm' },
  { id: 'categories', label: 'Danh mục', collection: 'categories', singular: 'danh mục' },
  { id: 'sales', label: 'Khuyến mãi', collection: 'sales', singular: 'khuyến mãi' },
  { id: 'accounts', label: 'Tài khoản', collection: 'accounts', singular: 'tài khoản' },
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
const hiddenFields = {
  products: new Set(['category', 'processedPaymentInvoices', 'saleId', 'sold', 'reviews']),
  accounts: new Set(['id']),
  orders: new Set(['id']),
};
// Prices are always VND, so the currency is set on save instead of being edited.
const hiddenChildFields = { products: new Set(['currency']) };
const longTextFields = new Set(['description', 'note', 'imageAlt']);
const defaultRecords = {
  categories: { id: '', index: '', name: '', description: '', image: '', imageAlt: '' },
  sales: { id: '', name: '', type: 'new-arrival', enabled: true, scheduled: false, startsAt: '', endsAt: '', discountPercent: null, maxAgeDays: null, couponCode: '', couponKind: 'fixed', discountAmount: null, maxDiscount: null, minOrderAmount: 0, weekdays: [], specialDates: [], stackable: true, usageLimit: null, usedCount: 0 },
  accounts: { email: '', name: '', role: 'user', avatarId: '' },
};
// Sales form only: labels, input kinds, row order, and the rule types a campaign can apply by.
const salesLabels = {
  enabled: 'Áp dụng ngay', scheduled: 'Theo khung thời gian', startsAt: 'Bắt đầu', endsAt: 'Kết thúc',
  type: 'Áp dụng khi', name: 'Tên chương trình', id: 'Mã hệ thống (ID)', discountPercent: '% giảm giá',
  maxAgeDays: 'Áp dụng cho hàng nhập trong (ngày)', couponCode: 'Mã giảm giá (khách nhập khi thanh toán)', couponKind: 'Kiểu giảm',
  discountAmount: 'Số tiền giảm (VND)', maxDiscount: 'Giảm tối đa (VND)', minOrderAmount: 'Áp dụng từ đơn (VND)',
  weekdays: 'Thứ áp dụng', specialDates: 'Ngày đặc biệt', stackable: 'Dùng chung với sale sản phẩm', usageLimit: 'Số lượng phiếu (lượt dùng)',
};
const salesFieldKinds = {
  enabled: 'boolean', scheduled: 'boolean', startsAt: 'datetime', endsAt: 'datetime', type: 'sale-type',
  discountPercent: 'number', maxAgeDays: 'number', name: 'text', id: 'text', couponCode: 'text',
  couponKind: 'coupon-kind', discountAmount: 'number', maxDiscount: 'number', minOrderAmount: 'number',
  weekdays: 'weekdays', specialDates: 'dates', stackable: 'boolean', usageLimit: 'number',
};
const salesFieldOrder = [
  'enabled', 'scheduled', 'startsAt', 'endsAt', 'type', 'name', 'id', 'couponCode', 'couponKind', 'discountAmount',
  'discountPercent', 'maxDiscount', 'minOrderAmount', 'usageLimit', 'weekdays', 'specialDates', 'stackable', 'maxAgeDays',
];
const accountFieldOrder = ['email', 'name', 'role', 'avatarId'];
const windowKeys = new Set(['startsAt', 'endsAt']);
const weekdayChoices = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [0, 'CN']];
export const saleTypeOptions = [

  { value: 'manual', label: 'Gán thủ công cho từng sản phẩm' },
  { value: 'new-arrival', label: 'Hàng mới về (tự động theo ngày nhập)' },


];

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
// Ordering keys for specific collections; unknown keys stay at the end.
function fieldOrder(collection, keys) {
  if (collection === 'sales') {
    const rank = (key) => (salesFieldOrder.includes(key) ? salesFieldOrder.indexOf(key) : salesFieldOrder.length);
    return [...keys].sort((a, b) => rank(a) - rank(b));
  }
  if (collection === 'accounts') {
    const rank = (key) => (accountFieldOrder.includes(key) ? accountFieldOrder.indexOf(key) : accountFieldOrder.length);
    return [...keys].sort((a, b) => rank(a) - rank(b));
  }
  return keys;
}


// Form schema inferred from the record and its siblings, so every collection gets typed inputs.
export function buildFields(collection, records, record) {
  const keys = [...new Set([...Object.keys(record || {}), ...Object.keys(records[0] || {}), ...Object.keys(defaultRecords[collection] || {})])]
    .filter((key) => !hiddenFields[collection]?.has(key));

  return fieldOrder(collection, keys).map((key) => {
    if (collection === 'sales' && salesFieldKinds[key]) return { key, path: key, kind: salesFieldKinds[key] };
    if (collection === 'accounts') {
      if (key === 'role') return { key, path: key, kind: 'account-role' };
      if (key === 'avatarId') return { key, path: key, kind: 'account-avatar' };
    }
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

function label(key, collection, isCoupon = false) {
  if (collection === 'sales') {
    if (isCoupon && key === 'name') return 'Tên gợi nhớ (tùy chọn)';
    if (salesLabels[key]) return salesLabels[key];
  }
  return fieldLabels[key] || key;
}

// Seven day checkboxes; no day checked means every day.
function renderWeekdays(name, value) {
  const selected = Array.isArray(value) ? value : [];
  return '<fieldset class="grid gap-2"><legend class="text-sm font-medium">' + escapeHtml(name) + '</legend><div class="flex flex-wrap gap-1.5">' +
    weekdayChoices.map(([day, short]) => '<label class="inline-flex h-8 cursor-pointer items-center rounded-full border border-line px-3 text-xs font-medium has-checked:border-ink has-checked:bg-ink has-checked:text-paper">' +
      '<input class="sr-only" type="checkbox" name="weekday" value="' + day + '"' + (selected.includes(day) ? ' checked' : '') + ' />' + short + '</label>').join('') +
    '</div><p class="text-xs text-muted">Không chọn thứ nào nghĩa là áp dụng mọi ngày.</p></fieldset>';
}

// The star marks a required field. Time-window stars only show while the window switch is on.
function requiredMark({ onlyWhenScheduled = false, scheduled = false } = {}) {
  const attrs = onlyWhenScheduled ? ' data-admin-window-star' + (scheduled ? '' : ' hidden') : '';
  return '<span class="text-sale"' + attrs + ' aria-hidden="true"> *</span>';
}

function renderInput(field, value, { categories, readOnly, collection, scheduled = false, record }) {
  const id = 'admin-field-' + field.path.replace('.', '-');
  const isSale = collection === 'sales';
  const isAccount = collection === 'accounts';
  const generatedId = isSale && field.key === 'id';
  const lockedEmail = isAccount && field.key === 'email';
  const locked = readOnly || generatedId || lockedEmail;
  const common = ' id="' + id + '" name="' + escapeHtml(field.path) + '" data-kind="' + field.kind + '"' + (locked ? ' readonly' : '');
  const text = Array.isArray(value) ? value.join(', ') : value === null || value === undefined ? '' : String(value);
  const isCoupon = isSale && record?.type === 'coupon';
  const name = label(field.key, collection, isCoupon);
  if (field.kind === 'weekdays') return renderWeekdays(name, value);

  if (field.kind === 'boolean') {
    return '<label class="flex items-center justify-between gap-4 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm" for="' + id + '">' +
      '<span>' + escapeHtml(name) + '</span>' +
      '<input class="ui-switch" type="checkbox" role="switch"' + common + (value ? ' checked' : '') + ' /></label>';
  }

  let mark = '';
  if (isCoupon && field.key === 'couponCode') mark = requiredMark();
  if (!isCoupon && isSale && field.key === 'name') mark = requiredMark();
  if (isSale && windowKeys.has(field.key)) mark = requiredMark({ onlyWhenScheduled: true, scheduled });
  const requiredNow = (isCoupon && field.key === 'couponCode')
    || (!isCoupon && isSale && field.key === 'name')
    || (isSale && windowKeys.has(field.key) && scheduled)
    || (!isSale && !isAccount && field.key === 'id');
  const requiredAttr = requiredNow ? ' required' : '';

  let control;
  if (field.kind === 'sale-type') {
    const selected = saleTypeOptions.some((opt) => opt.value === value) ? value : 'none';
    control = '<select class="' + fieldInput + '"' + common + '>' +
      saleTypeOptions.map((option) => '<option value="' + option.value + '"' + (option.value === selected ? ' selected' : '') + '>' + escapeHtml(option.label) + '</option>').join('') +
      '</select>';
  } else if (field.kind === 'account-role') {
    const selected = value === 'admin' ? 'admin' : 'user';
    control = '<select class="' + fieldInput + '"' + common + '>' +
      '<option value="admin"' + (selected === 'admin' ? ' selected' : '') + '>Quản trị viên (admin)</option>' +
      '<option value="user"' + (selected === 'user' ? ' selected' : '') + '>Người dùng (user)</option>' +
      '</select>';
  } else if (field.kind === 'account-avatar') {
    const avatarUrl = value ? escapeHtml(value) : '';
    const initial = (record?.name || record?.email || 'U').charAt(0).toUpperCase();
    const avatarPreview = avatarUrl
      ? '<span class="relative inline-flex">' +
        '<img class="h-20 w-20 rounded-full border border-line object-cover" src="' + avatarUrl + '" alt="Avatar" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\';" />' +
        '<span class="grid h-20 w-20 place-items-center rounded-full border border-line bg-panel text-2xl font-bold text-ink" style="display:none;">' + escapeHtml(initial) + '</span>' +
        '</span>'
      : '<span class="grid h-20 w-20 place-items-center rounded-full border border-line bg-panel text-2xl font-bold text-ink">' + escapeHtml(initial) + '</span>';
    return '<div class="grid gap-1.5"><label class="text-sm font-medium">' + escapeHtml(name) + '</label>' +
      '<div class="flex items-center gap-4 py-1.5">' + avatarPreview +
      '<span class="text-xs text-muted">Admin chỉ có quyền xem ảnh đại diện của người dùng.</span></div>' +
      '<input type="hidden" name="avatarId" value="' + escapeHtml(value || '') + '" /></div>';
  } else if (field.kind === 'coupon-kind') {
    const selected = value === 'percent' ? 'percent' : 'fixed';
    control = '<select class="' + fieldInput + '"' + common + '>' +
      '<option value="fixed"' + (selected === 'fixed' ? ' selected' : '') + '>Giảm số tiền cố định</option>' +
      '<option value="percent"' + (selected === 'percent' ? ' selected' : '') + '>Giảm theo phần trăm</option>' +
      '</select>';
  } else if (field.kind === 'select') {
    control = '<select class="' + fieldInput + '"' + common + ' required>' +
      '<option value="">Chọn danh mục</option>' +
      categories.map((category) => '<option value="' + escapeHtml(category.id) + '"' + (category.id === value ? ' selected' : '') + '>' + escapeHtml(category.name) + '</option>').join('') +
      '</select>';
  } else if (field.kind === 'textarea') {
    control = '<textarea class="' + fieldArea + '"' + common + '>' + escapeHtml(text) + '</textarea>';
  } else if (field.kind === 'json') {
    control = '<textarea class="' + fieldArea + ' text-xs" spellcheck="false"' + common + '>' + escapeHtml(value === undefined || value === null ? '' : JSON.stringify(value, null, 2)) + '</textarea>';
  } else {
    const type = field.kind === 'number' ? 'number" step="any' : field.kind === 'date' ? 'date' : field.kind === 'datetime' ? 'datetime-local' : 'text';
    const placeholder = field.kind === 'dates' ? ' placeholder="Ví dụ: 2026-11-11, 2026-12-12"' : field.key === 'couponCode' ? ' placeholder="Ví dụ: SALE50K, BANMOI, TET2026..."' : field.key === 'usageLimit' ? ' placeholder="Để trống nếu không giới hạn số phiếu"' : generatedId ? ' placeholder="Tự tạo khi lưu, dạng S-xxxx"' : '';
    control = '<input class="' + fieldInput + (locked ? ' bg-panel text-muted' : '') + '" type="' + type + '"' + common + ' value="' + escapeHtml(text) + '"' + placeholder + requiredAttr + ' />';
  }
  if (field.key === 'image' && collection === 'products') {
    control += '<div class="mt-2 flex flex-wrap items-center gap-2">' +
      '<input class="sr-only" data-admin-image-file type="file" accept="image/jpeg,image/png,image/webp" />' +
      '<button class="' + secondaryButton + ' inline-flex items-center gap-2" type="button" data-admin-image-upload>' +
      '<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>' +
      '<span>Tải ảnh từ máy tính</span></button>' +
      '<span class="text-xs text-muted" data-admin-image-status>Hỗ trợ JPG, PNG, WebP &le; 5MB</span></div>';
    control += '<img class="mt-2 h-28 w-28 rounded-lg border border-line bg-white object-contain p-1' + (text ? '' : ' hidden') + '" src="' + escapeHtml(text) + '" alt="" data-admin-image-preview />';
  }

  return '<div class="grid gap-1.5"><label class="text-sm font-medium" for="' + id + '">' + escapeHtml(name) + mark + '</label>' + control + '</div>';
}

export function renderFields(fields, record, context) {
  if (context.collection === 'sales') return renderSaleFields(fields, record, context);
  return fields.map((field) => {
    if (field.kind !== 'group') {
      return renderInput(field, record?.[field.key], { ...context, readOnly: field.key === 'id' && context.mode === 'edit', record });
    }
    const group = isPlainObject(record?.[field.key]) ? record[field.key] : {};
    return '<fieldset class="grid gap-3 rounded-xl border border-line p-4">' +
      '<legend class="px-1 text-sm font-medium">' + escapeHtml(label(field.key)) + '</legend>' +
      '<div class="grid gap-3 sm:grid-cols-2">' + field.children.map((child) => renderInput(child, group[child.key], context)).join('') + '</div>' +
      '</fieldset>';
  }).join('');
}

// Sales form, top to bottom: apply now, time window, rule type, name, code, percent, days.
// Sales form, top to bottom. Fields that only one kind uses carry data-admin-show-when; admin.js shows them by kind.
function renderSaleFields(fields, record, context) {
  const byKey = new Map(fields.map((field) => [field.key, field]));
  const scheduled = Boolean(record?.scheduled);
  const isCoupon = record?.type === 'coupon';
  const single = (key, showWhen = '') => {
    if (!byKey.has(key)) return '';
    if (key === 'id' && context.mode === 'create') return '';
    const markup = renderInput(byKey.get(key), record?.[key], { ...context, scheduled, record });
    return showWhen ? '<div data-admin-show-when="' + showWhen + '">' + markup + '</div>' : markup;
  };
  const windowBlock = '<fieldset class="grid gap-3 rounded-xl border border-line p-4">' +
    '<legend class="px-1 text-sm font-medium">Thời gian</legend>' +
    single('scheduled') +
    '<div class="grid gap-3 sm:grid-cols-2">' + single('startsAt') + single('endsAt') + '</div></fieldset>';
  if (isCoupon) {
    const isFixed = record?.couponKind === 'fixed';
    const kindToggle = '<label class="flex items-center justify-between rounded-lg border border-line bg-surface p-3 cursor-pointer select-none">' +
      '<div><span class="block text-sm font-medium">Giảm theo số tiền VND (trừ thẳng)</span>' +
      '<span class="block text-xs text-muted">Mặc định tắt: giảm theo phần trăm (%)</span></div>' +
      '<input type="checkbox" name="couponKindToggle" data-admin-coupon-kind-toggle class="peer sr-only"' + (isFixed ? ' checked' : '') + ' />' +
      '<span class="h-5 w-9 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent relative inline-flex items-center"><span class="h-3.5 w-3.5 rounded-full bg-surface transition-transform translate-x-1 peer-checked:translate-x-4"></span></span>' +
      '</label>' +
      '<input type="hidden" name="couponKind" value="' + (isFixed ? 'fixed' : 'percent') + '" />' +
      '<input type="hidden" name="type" value="coupon" />';

    const discountBlock = '<fieldset class="grid gap-3 rounded-xl border border-line p-4">' +
      '<legend class="px-1 text-sm font-medium">Mức giảm giá</legend>' +
      kindToggle +
      '<div data-admin-show-when="coupon-percent" class="grid gap-3 sm:grid-cols-2">' + single('discountPercent') + single('maxDiscount') + '</div>' +
      '<div data-admin-show-when="coupon-fixed">' + single('discountAmount') + '</div>' +
      '</fieldset>';

    const conditionsBlock = '<fieldset class="grid gap-3 rounded-xl border border-line p-4">' +
      '<legend class="px-1 text-sm font-medium">Điều kiện áp dụng</legend>' +
      single('minOrderAmount') +
      single('usageLimit') +
      single('stackable') +
      single('weekdays') +
      single('specialDates') +
      '</fieldset>';

    return single('enabled') + windowBlock + single('couponCode') + single('name') + single('id') +
      discountBlock +
      conditionsBlock;
  }

  return single('enabled') + windowBlock + single('type') + single('name') + single('id') +
    single('discountPercent') + single('maxAgeDays', 'new-arrival');
}

const trashSvgIcon = '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/></svg>';
const filterResetButton = (actionAttr) => (
  '<span ' + actionAttr + '-wrapper hidden>' +
  '<button class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-surface text-muted transition-colors hover:border-sale hover:bg-sale/10 hover:text-sale" type="button" ' + actionAttr + ' aria-label="Xóa bộ lọc" title="Xóa bộ lọc">' +
  trashSvgIcon +
  '</button></span>'
);

export function renderAdminPage(session) {
  const navItem = (view, extra) => (
    '<button class="' + extra + '" type="button" data-admin-view="' + view.id + '">' +
    '<span>' + view.label + '</span><span class="text-[11px] tabular-nums opacity-70" data-admin-count="' + view.id + '"></span></button>'
  );
  const sideNav = adminViews.map((view) => navItem(view, 'flex h-9 items-center justify-between rounded-lg px-3 text-left text-sm font-medium text-muted transition-colors hover:bg-panel hover:text-ink aria-[current=page]:bg-panel aria-[current=page]:font-medium aria-[current=page]:text-ink')).join('');
  const topNav = adminViews.map((view) => navItem(view, 'inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-sm font-medium text-muted aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-accent-text')).join('');

  return (
    '<div class="min-h-dvh bg-paper text-ink lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]" data-admin-page>' +
    '<aside class="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-4 py-5 lg:flex" aria-label="Quản trị">' +
    '<a class="' + mono + ' inline-flex items-center gap-2 px-3 font-semibold tracking-[0.14em]" href="#overview"><span class="brand-mark h-7 w-7 shrink-0" aria-hidden="true"></span><span>Góc Setup</span></a>' +
    '<p class="mt-1 px-3 text-xs text-muted">Quản trị</p>' +
    '<nav class="mt-8 grid gap-1" aria-label="Mục quản trị">' + sideNav + '</nav>' +
    '<div class="mt-auto grid gap-1 border-t border-line pt-4 text-sm">' +
    '<p class="truncate px-3 pb-2 text-xs text-muted">' + escapeHtml(session?.email || '') + '</p>' +
    '<a class="flex h-9 items-center rounded-lg px-3 text-muted transition-colors hover:bg-panel hover:text-ink" href="#overview">Xem cửa hàng</a>' +
    '<a class="flex h-9 items-center rounded-lg px-3 font-medium text-muted transition-colors hover:bg-panel hover:text-ink" href="#/logout">Đăng xuất</a>' +
    '</div></aside>' +

    '<div class="min-w-0">' +
    '<header class="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur lg:hidden">' +
    '<div class="flex h-14 items-center justify-between px-4">' +
    '<a class="' + mono + ' inline-flex items-center gap-2 font-semibold tracking-[0.14em]" href="#overview"><span class="brand-mark h-7 w-7 shrink-0" aria-hidden="true"></span><span>Góc Setup</span></a>' +
    '<span class="flex items-center gap-3"><a class="text-sm font-medium text-muted hover:text-ink" href="#/logout">Đăng xuất</a></span></div>' +
    '<nav class="flex gap-2 overflow-x-auto px-4 pb-3" aria-label="Mục quản trị">' + topNav + '</nav></header>' +

    '<main class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">' +
    '<div class="grid gap-3">' +
    '<h1 class="text-2xl font-semibold tracking-[-0.03em] sm:text-3xl" data-admin-title>Tổng quan</h1>' +
    '<div class="flex w-full flex-wrap items-center gap-2.5" data-admin-tools>' +
    '<div class="inline-flex items-center gap-2" data-admin-product-filters hidden>' +
    '<div class="relative shrink-0" data-admin-category-container>' +
    '<button type="button" class="flex h-9 w-44 shrink-0 items-center justify-between rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors hover:border-ink/40 focus:border-ink" data-admin-category-trigger aria-haspopup="listbox" aria-expanded="false">' +
    '<span class="truncate text-left text-sm" data-admin-category-label>Tất cả danh mục</span>' +
    '<svg class="h-4 w-4 shrink-0 text-muted" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" /></svg>' +
    '</button>' +
    '<div class="absolute left-0 top-full z-30 mt-1 hidden max-h-64 w-56 overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-xl" data-admin-category-menu role="listbox"></div>' +
    '</div>' +
    '<label class="sr-only" for="admin-product-stock">Trạng thái tồn kho</label>' +
    '<select id="admin-product-stock" class="' + filterInput + ' w-36" data-admin-product-filter="stock">' +
    '<option value="all">Mọi mức tồn kho</option><option value="in-stock">Còn hàng</option><option value="low-stock">Sắp hết</option><option value="out-of-stock">Hết hàng</option></select>' +
    '<label class="sr-only" for="admin-product-sale">Trạng thái sale</label>' +
    '<select id="admin-product-sale" class="' + filterInput + ' w-36" data-admin-product-filter="sale">' +
    '<option value="all">Mọi trạng thái sale</option><option value="assigned">Đã gán sale</option><option value="unassigned">Chưa gán sale</option></select>' +
    '<span class="shrink-0" data-admin-filter-reset-wrapper hidden><button class="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-sale/40 bg-sale/5 px-3 text-xs font-semibold text-sale transition-colors hover:bg-sale hover:text-white" type="button" data-admin-filter-reset>Xóa bộ lọc</button></span>' +
    '</div>' +
    '<div class="inline-flex items-center gap-2" data-admin-sales-filters hidden>' +
    '<label class="sr-only" for="admin-sales-kind">Loại khuyến mãi</label>' +
    '<select id="admin-sales-kind" class="' + filterInput + ' w-36" data-admin-sales-filter="kind">' +
    '<option value="all">Tất cả loại</option><option value="coupon">Phiếu giảm giá</option><option value="campaign">Chương trình</option></select>' +
    '<label class="sr-only" for="admin-sales-discount">Mức giảm</label>' +
    '<select id="admin-sales-discount" class="' + filterInput + ' w-36" data-admin-sales-filter="discount">' +
    '<option value="all">Mọi mức giảm</option><option value="under-20">Dưới 20%</option><option value="20-50">20% – 50%</option><option value="over-50">Trên 50%</option><option value="fixed">Giảm tiền VND</option></select>' +
    '<div class="inline-flex shrink-0 items-center gap-1">' +
    '<input type="date" class="' + filterInput + ' text-xs w-32" data-admin-sales-filter="from" title="Từ ngày" />' +
    '<span class="shrink-0 text-xs text-muted">→</span>' +
    '<input type="date" class="' + filterInput + ' text-xs w-32" data-admin-sales-filter="to" title="Đến ngày" /></div>' +
    '<span class="shrink-0" data-admin-sales-filter-reset-wrapper hidden><button class="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-sale/40 bg-sale/5 px-3 text-xs font-semibold text-sale transition-colors hover:bg-sale hover:text-white" type="button" data-admin-sales-filter-reset>Xóa lọc</button></span>' +
    '</div>' +
    '<div class="inline-flex items-center gap-2" data-admin-orders-filters hidden>' +
    '<label class="sr-only" for="admin-orders-status">Trạng thái đơn hàng</label>' +
    '<select id="admin-orders-status" class="' + filterInput + ' w-44" data-admin-orders-filter="status">' +
    '<option value="all">Tất cả trạng thái</option>' +
    '<option value="paid">Đã thanh toán</option>' +
    '<option value="paid_stock_issue">Thiếu tồn kho</option>' +
    '<option value="pending">Chờ thanh toán</option>' +
    '</select>' +
    '<span class="shrink-0" data-admin-orders-filter-reset-wrapper hidden><button class="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-sale/40 bg-sale/5 px-3 text-xs font-semibold text-sale transition-colors hover:bg-sale hover:text-white" type="button" data-admin-orders-filter-reset>Xóa lọc</button></span>' +
    '</div>' +
    '<div class="inline-flex items-center gap-2" data-admin-accounts-filters hidden>' +
    '<label class="sr-only" for="admin-accounts-role">Vai trò</label>' +
    '<select id="admin-accounts-role" class="' + filterInput + ' w-44" data-admin-accounts-filter="role">' +
    '<option value="all">Tất cả vai trò</option>' +
    '<option value="admin">Quản trị viên (admin)</option>' +
    '<option value="user">Người dùng (user)</option></select>' +
    '<span class="shrink-0" data-admin-accounts-filter-reset-wrapper hidden><button class="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-sale/40 bg-sale/5 px-3 text-xs font-semibold text-sale transition-colors hover:bg-sale hover:text-white" type="button" data-admin-accounts-filter-reset>Xóa lọc</button></span>' +
    '</div>' +
    '<div class="relative min-w-44 flex-1 sm:max-w-md">' +
    '<span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted" aria-hidden="true">' +
    '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg></span>' +
    '<label class="sr-only" for="admin-search">Tìm kiếm</label>' +
    '<input id="admin-search" class="' + filterInput + ' w-full pl-9" type="search" placeholder="Tìm theo tên hoặc mã" autocomplete="off" data-admin-search />' +
    '</div>' +
    '<span data-admin-action-buttons class="ml-auto inline-flex gap-2"><button class="' + primaryButton + '" type="button" data-admin-create>Thêm mới</button></span>' +
    '</div></div>' +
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
  const campaigns = sales.filter((sale) => sale.type !== 'coupon');
  const activeSales = campaigns.filter((sale) => sale.enabled);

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
    statTile('Khuyến mãi đang chạy', activeSales.length, campaigns.length + ' chương trình') +
    '</div>' +
    '<div class="mt-6 grid gap-6 lg:grid-cols-2">' +
    panel('Cần nhập thêm', restockBody) +
    panel('Mới nhập', recentBody) +
    '</div>';
}

export function renderReportsPage() {
  const metric = (labelText, valueAttribute) => '<div class="min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-5">' +
    '<p class="text-sm text-muted">' + labelText + '</p>' +
    '<p class="mt-2 whitespace-nowrap text-base font-semibold tabular-nums tracking-[-0.03em] min-[375px]:text-lg lg:text-xl xl:text-2xl" data-report-value="' + valueAttribute + '">—</p></div>';
  const chartPanel = (title, description, canvasAttribute) => '<section class="overflow-hidden rounded-xl border border-line bg-surface">' +
    '<header class="border-b border-line px-4 py-3"><h2 class="text-sm font-semibold">' + title + '</h2>' +
    '<p class="mt-1 text-xs text-muted">' + description + '</p></header>' +
    '<div class="relative h-72 p-4"><canvas data-report-chart="' + canvasAttribute + '" role="img" aria-label="' + title + '"></canvas>' +
    (canvasAttribute === 'products' ? '<p class="absolute inset-0 hidden place-items-center text-sm text-muted" data-report-chart-empty>Chưa có sản phẩm bán trong khoảng ngày này.</p>' : '') +
    '</div></section>';

  return '<div class="grid gap-6" data-admin-report-page aria-busy="true">' +
    '<section class="min-w-0 overflow-hidden rounded-xl border border-line bg-surface" data-admin-assistant>' +
    '<header class="border-b border-line px-4 py-3"><h2 class="text-sm font-semibold">Hỏi AI về đơn hàng và bán hàng</h2></header>' +
    '<div class="min-w-0 max-h-96 space-y-3 overflow-y-auto p-4" data-admin-assistant-history aria-live="polite"></div>' +
    '<form class="grid min-w-0 gap-2 border-t border-line p-4" data-admin-assistant-form>' +
    '<label class="text-sm font-medium" for="admin-assistant-question">Câu hỏi</label>' +
    '<textarea id="admin-assistant-question" class="' + fieldArea + ' min-h-20" name="question" maxlength="1200" required data-admin-assistant-question placeholder="Hỏi về trạng thái đơn, doanh thu hoặc sản phẩm bán chạy…"></textarea>' +
    '<div class="flex flex-wrap items-center justify-between gap-3"><p class="hidden min-w-0 flex-1 break-words text-sm text-sale [overflow-wrap:anywhere]" data-admin-assistant-error role="alert"></p>' +
    '<button class="' + primaryButton + ' ml-auto min-h-11 shrink-0" type="submit" data-admin-assistant-send>Hỏi AI</button></div></form>' +
    '</section>' +
    '<form class="grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end" data-admin-report-range>' +
    '<label class="grid gap-1.5 text-sm text-muted" for="admin-report-from">Từ ngày<input id="admin-report-from" class="' + fieldInput + '" type="date" name="from" required data-report-from /></label>' +
    '<label class="grid gap-1.5 text-sm text-muted" for="admin-report-to">Đến ngày<input id="admin-report-to" class="' + fieldInput + '" type="date" name="to" required data-report-to /></label>' +
    '<button class="' + primaryButton + '" type="submit" data-report-refresh>Cập nhật</button>' +
    '<button class="' + secondaryButton + '" type="button" data-report-export>Tải Excel</button>' +
    '<p class="text-xs leading-5 text-muted sm:col-span-4">Biểu đồ tính các đơn đã thanh toán theo ngày thanh toán tại Việt Nam.</p></form>' +
    '<p class="text-sm text-muted" data-report-loading>Đang tải báo cáo…</p>' +
    '<p class="hidden rounded-lg border border-sale/30 bg-sale/10 px-4 py-3 text-sm text-sale" data-report-error role="alert"></p>' +
    '<section class="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4" aria-live="polite">' +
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
    '</div>' +
    '<section class="overflow-hidden rounded-xl border border-line bg-surface">' +
    '<header class="flex items-center justify-between border-b border-line px-4 py-3">' +
    '<div><h2 class="text-sm font-semibold">Top sản phẩm đã bán</h2>' +
    '<p class="mt-1 text-xs text-muted">Xếp hạng chi tiết theo số lượng và doanh thu trong khoảng ngày đã chọn.</p></div>' +
    '<span class="rounded-full bg-panel px-2.5 py-0.5 text-xs font-medium text-muted" data-report-top-products-count>0 sản phẩm</span>' +
    '</header>' +
    '<div class="overflow-x-auto"><table class="w-full min-w-[38rem] text-sm"><thead class="border-b border-line text-left text-xs text-muted"><tr>' +
    '<th class="w-16 px-4 py-3 text-center font-medium">Thứ hạng</th>' +
    '<th class="px-4 py-3 font-medium">Sản phẩm</th>' +
    '<th class="px-4 py-3 font-medium">Mã sản phẩm</th>' +
    '<th class="px-4 py-3 text-right font-medium">Đã bán</th>' +
    '<th class="px-4 py-3 text-right font-medium">Doanh thu</th>' +
    '<th class="px-4 py-3 text-right font-medium">Tỷ trọng</th>' +
    '</tr></thead>' +
    '<tbody class="divide-y divide-line" data-report-top-products-rows></tbody></table></div>' +
    '<p class="hidden px-4 py-8 text-center text-sm text-muted" data-report-top-products-empty>Không có sản phẩm nào bán ra trong khoảng ngày này.</p></section>' +
    '</div>';
}

// The name column absorbs the remaining width and truncates, so the narrow columns stay visible on phones.
const nameColumn = 'w-full max-w-0 text-left';
const copyIcon = '<svg aria-hidden="true" class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>';

const columns = {
  orders: [
    {
      head: 'Mã hóa đơn',
      className: 'w-40 text-left',
      cell: (order) => '<span class="inline-flex items-center gap-2">' +
        '<span class="font-bold font-mono text-xs text-ink">' + escapeHtml(order.invoice) + '</span>' +
        (order.legacy ? '<span class="rounded bg-panel px-1.5 py-0.5 text-[10px] text-muted">Cũ</span>' : '') +
        '<button class="grid size-7 shrink-0 place-items-center rounded-md text-muted opacity-100 transition-colors hover:bg-surface hover:text-ink focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 sm:group-focus-within:pointer-events-auto sm:group-focus-within:opacity-100" type="button" data-admin-copy-invoice="' + escapeHtml(order.invoice || '') + '" aria-label="Sao chép mã đơn ' + escapeHtml(order.invoice || '') + '" title="Sao chép mã đơn">' + copyIcon + '</button></span>',
    },
    {
      head: 'Khách hàng',
      className: 'w-48 text-left',
      cell: (order) => '<span class="block truncate text-xs text-muted font-mono" title="' + escapeHtml(order.accountEmail || '') + '">' + escapeHtml(order.accountEmail || 'Khách vãng lai') + '</span>',
    },
    {
      head: 'Thời gian',
      className: 'w-36 text-left text-xs text-muted whitespace-nowrap',
      cell: (order) => {
        const time = order.paidAt || order.createdAt;
        if (!time) return '—';
        try {
          return new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
          }).format(new Date(time));
        } catch {
          return escapeHtml(String(time));
        }
      },
    },
    {
      head: 'Sản phẩm',
      className: nameColumn,
      cell: (order) => {
        const items = Array.isArray(order.items) ? order.items : [];
        if (!items.length) return '<span class="text-xs text-muted">Không có sản phẩm</span>';
        const summary = items.map((i) => (i.name || i.productId) + ' × ' + (i.quantity || 1)).join(', ');
        return '<span class="block truncate text-xs" title="' + escapeHtml(summary) + '">' + escapeHtml(summary) + '</span>';
      },
    },
    {
      head: 'Tổng tiền',
      className: 'w-32 text-right whitespace-nowrap',
      cell: (order) => '<span class="font-semibold tabular-nums text-ink">' + Number(order.amount || 0).toLocaleString('vi-VN') + ' ₫</span>',
    },
    {
      head: 'Thanh toán / GHN',
      className: 'w-44 text-right whitespace-nowrap',
      cell: (order) => {
        const status = order.status;
        let paymentBadge;
        if (status === 'paid') {
          paymentBadge = '<span class="text-emerald-600">Đã thanh toán</span>';
        } else if (status === 'paid_stock_issue') {
          paymentBadge = '<span class="text-amber-600">Thiếu tồn kho</span>';
        } else if (status === 'pending') {
          paymentBadge = '<span class="text-sky-600">Chờ thanh toán</span>';
        } else paymentBadge = '<span>' + escapeHtml(status || '—') + '</span>';
        const deliveryStatus = escapeHtml(ghnStatusLabel(order.ghnStatus, order.ghnOrderCode ? 'Đang chờ GHN cập nhật' : 'Chưa tạo vận đơn'));
        return '<span class="inline-flex flex-col items-end gap-1 text-xs">' +
          (order.isDemo ? '<span class="border border-line bg-panel px-2 py-0.5 text-[10px] text-muted">Mô phỏng</span>' : '') +
          '<span>' + paymentBadge + '</span>' +
          '<span class="text-muted">GHN: ' + deliveryStatus + '</span>' +
          (order.returnRequest?.status === 'requested' ? '<span class="font-medium text-amber-700">Yêu cầu trả hàng · chờ xử lý</span>' : '') + '</span>';
      },
    },
  ],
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
      const nonAssignableSale = selectedSale && selectedSale.type !== 'manual'
        ? '<option value="' + escapeHtml(selectedSale.id) + '" selected disabled>' +
          escapeHtml((selectedSale.name || selectedSale.id) + (selectedSale.type === 'new-arrival' ? ' · tự động theo ngày nhập' : ' · không gán thủ công')) + '</option>'
        : '';
      const options = sales.filter((sale) => sale.type === 'manual').map((sale) => '<option value="' + escapeHtml(sale.id) + '"' + (sale.id === product.saleId ? ' selected' : '') + '>' +
        escapeHtml((sale.name || sale.id) + (sale.enabled ? '' : ' · Đã tắt')) + '</option>').join('');
      return '<span class="inline-flex" data-admin-inline><select class="h-9 w-28 max-w-full rounded-lg border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-ink" aria-label="Chương trình sale cho ' + escapeHtml(product.name || product.id) + '" data-admin-sale data-admin-id="' + escapeHtml(product.id) + '">' +
        '<option value=""' + (!product.saleId ? ' selected' : '') + '>None</option>' + missingSale + nonAssignableSale + options + '</select></span>';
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
    {
      head: 'Khuyến mãi / Mã',
      className: 'text-left w-3/5 min-w-[16rem]',
      cell: (sale) => {
        if (sale.type === 'coupon') {
          return '<div class="flex flex-wrap items-center gap-2">' +
            '<span class="inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Phiếu giảm giá</span>' +
            '<span class="font-bold font-mono text-sm tracking-wide text-ink">' + escapeHtml(sale.couponCode || sale.id) + '</span>' +
            (sale.name ? '<span class="text-xs text-muted truncate">(' + escapeHtml(sale.name) + ')</span>' : '') +
            '</div>';
        }
        return '<div class="flex flex-wrap items-center gap-2">' +
          '<span class="inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200">Chương trình</span>' +
          '<span class="font-semibold text-sm text-ink truncate">' + escapeHtml(sale.name || sale.id) + '</span>' +
          '<span class="text-xs text-muted truncate">(' + (sale.type === 'new-arrival' ? 'Hàng mới về ' + (sale.maxAgeDays || 0) + ' ngày' : 'Gán thủ công') + ')</span>' +
          '</div>';
      },
    },
    {
      head: 'Mức giảm',
      className: 'text-left w-1/4 whitespace-nowrap min-w-[10rem]',
      cell: (sale) => {
        if (sale.type === 'coupon') {
          const discountText = sale.couponKind === 'fixed'
            ? '<span class="font-bold text-emerald-600">-' + escapeHtml(formatPrice({ amount: sale.discountAmount, currency: 'VND' })) + '</span>'
            : '<span class="font-bold text-emerald-600">-' + escapeHtml(sale.discountPercent) + '%</span>' + (sale.maxDiscount ? ' <span class="text-xs text-muted">(tối đa ' + escapeHtml(formatPrice({ amount: sale.maxDiscount, currency: 'VND' })) + ')</span>' : '');
          const cond = sale.minOrderAmount ? '<span class="text-xs text-muted ml-2">Đơn từ ' + escapeHtml(formatPrice({ amount: sale.minOrderAmount, currency: 'VND' })) + '</span>' : '';
          return '<div class="flex flex-wrap items-center">' + discountText + cond + '</div>';
        }
        return '<span class="font-bold tabular-nums text-sale">-' + (Number.isFinite(sale.discountPercent) ? escapeHtml(sale.discountPercent) + '%' : '-') + '</span>';
      },
    },
    {
      head: 'Trạng thái',
      className: 'text-right w-28 whitespace-nowrap',
      cell: (sale) => '<span class="inline-flex" data-admin-inline><input class="ui-switch" type="checkbox" role="switch" aria-label="Bật hoặc tắt ' + escapeHtml(sale.name || sale.id) + '" data-admin-toggle="enabled" data-admin-id="' + escapeHtml(sale.id) + '"' + (sale.enabled ? ' checked' : '') + ' /></span>',
    },
  ],
  accounts: [
    {
      head: 'Người dùng',
      className: 'text-left w-3/5 min-w-[16rem]',
      cell: (account) => {
        const initial = (account.name || account.email || 'U').charAt(0).toUpperCase();
        const avatarHtml = account.avatarId
          ? '<span class="relative grid h-9 w-9 shrink-0 place-items-center">' +
            '<img class="h-9 w-9 shrink-0 rounded-full object-cover border border-line" src="' + escapeHtml(account.avatarId) + '" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\';" />' +
            '<span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-panel text-xs font-bold text-ink border border-line" style="display:none;">' + escapeHtml(initial) + '</span>' +
            '</span>'
          : '<span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-panel text-xs font-bold text-ink border border-line">' + escapeHtml(initial) + '</span>';
        return '<div class="flex items-center gap-3">' + avatarHtml +
          '<div class="min-w-0 flex-1">' +
          '<span class="block truncate text-sm font-semibold text-ink">' + escapeHtml(account.name || 'Người dùng') + '</span>' +
          '<span class="block truncate text-xs text-muted font-mono">' + escapeHtml(account.email) + '</span>' +
          '</div></div>';
      },
    },
    {
      head: 'Vai trò',
      className: 'text-left w-2/5 min-w-[12rem]',
      cell: (account, context) => {
        const isSelf = Boolean(context.currentEmail && account.email.toLowerCase() === context.currentEmail.toLowerCase());
        const selectClass = 'h-9 w-36 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink outline-none transition-colors focus:border-ink cursor-pointer';
        return '<span class="inline-flex items-center gap-2" data-admin-inline>' +
          '<select class="' + selectClass + '" data-admin-account-role data-admin-email="' + escapeHtml(account.email) + '"' + (isSelf ? ' disabled title="Không thể tự đổi vai trò của chính mình"' : '') + '>' +
          '<option value="admin"' + (account.role === 'admin' ? ' selected' : '') + '>Quản trị viên</option>' +
          '<option value="user"' + (account.role === 'user' ? ' selected' : '') + '>Người dùng</option>' +
          '</select>' +
          (isSelf ? '<span class="text-[11px] font-semibold text-accent">(Bạn)</span>' : '') +
          '</span>';
      },
    },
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

export const pageIcons = {
  first: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m11 5-7 7 7 7"/><path d="m20 5-7 7 7 7"/></svg>',
  previous: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
  next: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>',
  last: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m13 5 7 7-7 7"/><path d="m4 5 7 7-7 7"/></svg>',
};

export function pageButton(icon, action, ariaLabel, disabled) {
  return '<button class="grid h-8 w-8 shrink-0 place-items-center text-ink transition-colors hover:bg-panel disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed" type="button" data-admin-page-nav="' + action + '" aria-label="' + ariaLabel + '"' + (disabled ? ' disabled' : '') + '>' + icon + '</button>';
}

export function pageIndicator(page, pageCount) {
  return '<button class="grid h-8 w-8 shrink-0 place-items-center bg-ink text-xs font-bold tabular-nums text-paper transition-colors" type="button" data-admin-page-edit aria-label="Chọn trang ' + page + ' trên ' + pageCount + '">' + page + '</button>';
}

export function pageInput(page, pageCount) {
  return '<label class="inline-flex h-8 shrink-0 items-center"><input class="h-8 w-11 bg-panel px-1 text-center text-xs font-bold tabular-nums text-ink outline-none ring-2 ring-accent" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="9" value="' + page + '" aria-label="Nhập số trang, từ 1 đến ' + pageCount + '" data-admin-page-input /></label>';
}

export function renderTable(view, records, context = {}) {
  if (records.length === 0) {
    const hasCriteria = Boolean(context.query || context.hasFilters);
    return '<div class="rounded-xl border border-dashed border-line p-10 text-center">' +
      '<p class="font-medium">' + (hasCriteria ? 'Không có kết quả phù hợp' : 'Chưa có ' + view.singular + ' nào') + '</p>' +
      (context.hasFilters
        ? '<button class="inline-flex h-9 items-center justify-center rounded-lg border border-sale/40 bg-sale/5 px-4 text-xs font-semibold text-sale transition-colors hover:bg-sale hover:text-white mt-5" type="button" ' + (view.id === 'sales' ? 'data-admin-sales-filter-reset' : (view.id === 'accounts' ? 'data-admin-accounts-filter-reset' : (view.id === 'orders' ? 'data-admin-orders-filter-reset' : 'data-admin-filter-reset'))) + '>Xóa bộ lọc</button>'
        : hasCriteria ? '' : (view.id === 'sales'
          ? '<div class="mt-5 flex justify-center gap-2"><button class="' + secondaryButton + '" type="button" data-admin-create-sale>Tạo chương trình</button><button class="' + primaryButton + '" type="button" data-admin-create-coupon>Tạo mã giảm giá</button></div>'
          : (view.id === 'accounts' || view.id === 'orders' ? '' : '<button class="' + primaryButton + ' mt-5" type="button" data-admin-create>Thêm ' + view.singular + '</button>'))) +
      '</div>';
  }

  const pageSize = context.pageSize || 10;
  const total = records.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(Math.max(1, context.page || 1), pageCount);
  const from = (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, total);
  const pagedRecords = records.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const viewColumns = columns[view.id];
  const head = viewColumns.map((column) => '<th scope="col" class="px-4 py-3 font-medium ' + (column.className || 'text-left') + '">' + column.head + '</th>').join('');
  const rows = pagedRecords.map((record) => (
    '<tr class="' + (view.id === 'products' ? '' : 'group cursor-pointer ') + 'transition-colors hover:bg-panel"' + (view.id === 'products' ? '' : ' data-admin-open="' + view.id + '" data-admin-id="' + escapeHtml(record.id) + '" tabindex="0"') + '>' +
    viewColumns.map((column) => '<td class="whitespace-nowrap px-4 py-3 ' + (column.className || '') + '">' + column.cell(record, context) + '</td>').join('') +
    '</tr>'
  )).join('');

  const pagerMarkup =
    '<div class="inline-flex items-center gap-1.5 p-1" data-admin-pager>' +
    pageButton(pageIcons.first, 'first', 'Trang đầu', currentPage === 1) +
    pageButton(pageIcons.previous, '-1', 'Trang trước', currentPage === 1) +
    pageIndicator(currentPage, pageCount) +
    pageButton(pageIcons.next, '1', 'Trang sau', currentPage === pageCount) +
    pageButton(pageIcons.last, 'last', 'Trang cuối', currentPage === pageCount) +
    '</div>';

  return '<div class="overflow-x-auto overscroll-x-contain rounded-xl border border-line bg-surface" role="region" aria-label="Bảng ' + escapeHtml(view.label) + '" tabindex="0">' +
    '<table class="w-full text-sm"><thead class="border-b border-line ' + mono + ' text-muted"><tr>' + head + '</tr></thead>' +
    '<tbody class="divide-y divide-line">' + rows + '</tbody></table></div>' +
    '<div class="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">' +
    '<p class="text-xs text-muted">Hiển thị <span class="font-medium text-ink tabular-nums">' + from + '–' + to + '</span> trên tổng số <span class="font-medium text-ink tabular-nums">' + total + '</span> ' + view.singular + '</p>' +
    pagerMarkup +
    '</div>';
}

function renderOrderDrawer(order) {
  const time = (t) => {
    if (!t) return '—';
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
      }).format(new Date(t));
    } catch {
      return escapeHtml(String(t));
    }
  };

  const items = Array.isArray(order?.items) ? order.items : [];
  const address = order?.shippingAddressSnapshot;
  const returnReasons = { damaged: 'Sản phẩm bị hỏng', wrong_item: 'Nhận sai sản phẩm', not_as_described: 'Sản phẩm không như mô tả', other: 'Lý do khác' };
  const returnStatusLabels = { requested: 'Chờ xác nhận', approved: 'Đã chấp nhận', rejected: 'Không chấp nhận', received: 'Đã nhận hàng trả', refunded: 'Đã hoàn tiền' };
  const nextReturnStatuses = { requested: ['approved', 'rejected'], approved: ['received'], received: ['refunded'], rejected: [], refunded: [] };
  const returnStatusOptions = (nextReturnStatuses[order?.returnRequest?.status] || []).map((status) =>
    '<option value="' + status + '">' + returnStatusLabels[status] + '</option>').join('');
  const returnRequestDetails = order?.returnRequest
    ? '<section class="grid gap-2 rounded-xl border border-line bg-surface p-4 text-sm"><h3 class="font-semibold">Yêu cầu trả hàng của khách</h3>' +
      '<div class="flex justify-between gap-3"><span class="text-muted">Trạng thái</span><span class="font-medium">' + escapeHtml(returnStatusLabels[order.returnRequest.status] || order.returnRequest.status) + '</span></div>' +
      '<div class="flex justify-between gap-3"><span class="text-muted">Lý do</span><span>' + escapeHtml(returnReasons[order.returnRequest.reason] || order.returnRequest.reason || '—') + '</span></div>' +
      '<p class="text-xs text-muted">Gửi lúc ' + time(order.returnRequest.createdAt) + '</p>' +
      (order.returnRequest.details ? '<p class="whitespace-pre-wrap rounded-lg border border-line p-3">' + escapeHtml(order.returnRequest.details) + '</p>' : '') +
      (returnStatusOptions ? '<div class="flex flex-wrap gap-2 pt-2"><select class="min-h-9 flex-1 rounded-lg border border-line bg-paper px-2 text-xs" data-admin-customer-return-status><option value="">Chọn cập nhật</option>' + returnStatusOptions + '</select>' +
        '<button class="' + secondaryButton + '" type="button" data-admin-customer-return-save data-admin-invoice="' + escapeHtml(order.invoice || '') + '">Cập nhật</button></div>' : '') + '</section>'
    : '';
  const paymentStatus = order?.status === 'paid' ? 'Đã thanh toán'
    : order?.status === 'paid_stock_issue' ? 'Đã thanh toán · thiếu tồn kho'
      : order?.status === 'pending' ? 'Chờ thanh toán' : order?.status || '—';
  const shipmentDetails = order?.ghnOrderCode
    ? '<section class="grid gap-3 rounded-xl border border-line bg-surface p-4 text-sm">' +
      '<div class="flex flex-wrap items-center justify-between gap-2"><h3 class="font-semibold">Vận đơn GHN</h3>' + (order.isDemo ? '<span class="border border-line bg-panel px-2 py-1 text-[10px] text-muted">Mô phỏng</span>' : '') + '</div>' +
      '<div class="flex justify-between gap-3"><span class="text-muted">Trạng thái giao hàng</span><span class="font-medium">' + escapeHtml(ghnStatusLabel(order.ghnStatus, 'Đang chờ GHN cập nhật')) + '</span></div>' +
      '<div class="flex justify-between gap-3"><span class="text-muted">Mã vận đơn</span><span class="font-mono">' + escapeHtml(order.ghnOrderCode) + '</span></div>' +
      (Number.isSafeInteger(order.ghnParcel?.feeQuote?.amount) ? '<div class="flex justify-between gap-3"><span class="text-muted">Phí GHN tạm tính lúc checkout</span><span>' + order.ghnParcel.feeQuote.amount.toLocaleString('vi-VN') + ' ₫</span></div>' : '') +
      '<div class="flex justify-between gap-3"><span class="text-muted">Phí GHN cửa hàng</span><span>' + (Number.isSafeInteger(order.ghnShippingFee) ? order.ghnShippingFee.toLocaleString('vi-VN') + ' ₫' : 'Chưa có') + '</span></div>' +
      '<div class="flex justify-between gap-3"><span class="text-muted">Dự kiến giao</span><span>' + time(order.ghnExpectedDeliveryAt) + '</span></div>' +
      '<p class="text-xs text-muted">Cập nhật trạng thái: ' + time(order.ghnStatusUpdatedAt) + '</p>' +
      renderGhnTrackingTimeline(order.trackingEvents, order.ghnStatus, { demo: order.isDemo }) +
      (order.isDemo ? '<p class="text-xs text-muted">Đơn mô phỏng không gửi yêu cầu đến GHN.</p>' :
        '<div class="flex flex-wrap gap-2"><button class="' + secondaryButton + ' justify-self-start" type="button" data-admin-ghn-sync data-admin-invoice="' + escapeHtml(order.invoice || '') + '">Đồng bộ trạng thái GHN</button>' +
        '<button class="' + secondaryButton + ' justify-self-start" type="button" data-admin-ghn-label data-admin-invoice="' + escapeHtml(order.invoice || '') + '">In nhãn GHN</button>' +
        (order.ghnStatus !== 'return' && returnableGhnStatuses.has(order.ghnStatus) ? '<button class="' + secondaryButton + ' justify-self-start" type="button" data-admin-ghn-return data-admin-invoice="' + escapeHtml(order.invoice || '') + '">Yêu cầu hoàn hàng qua GHN</button>' : '') + '</div>') + '</section>'
    : order?.isDemo
      ? '<section class="grid gap-2 rounded-xl border border-line bg-surface p-4 text-sm"><h3 class="font-semibold">Vận chuyển</h3>' + renderGhnTrackingTimeline(order.trackingEvents, order.ghnStatus, { demo: true }) + '<p class="text-xs text-muted">Đơn mô phỏng không tạo vận đơn thật.</p></section>'
      : order?.legacy || order?.status !== 'paid' || !address
      ? '<p class="rounded-lg border border-line bg-panel/40 p-3 text-sm text-muted">' + (order?.legacy
        ? 'Đơn lịch sử cũ chưa có địa chỉ nhận hàng để tạo vận đơn.'
        : order?.status !== 'paid' ? 'Chỉ đơn đã thanh toán và đủ tồn kho mới có thể tạo vận đơn.'
          : 'Đơn chưa có địa chỉ nhận hàng đã lưu.') + '</p>'
      : renderGhnShipmentForm(order, items);

  const productRows = items.map((item) => {
    const unitPrice = Number(item.unitAmount ?? item.price ?? 0);
    const qty = Number(item.quantity ?? 1);
    const lineTotal = unitPrice * qty;
    return '<tr>' +
      '<td class="py-2.5 px-3 text-left font-medium">' + escapeHtml(item.name || item.productId || 'Sản phẩm') +
      (item.productId ? '<span class="block text-xs font-mono text-muted">' + escapeHtml(item.productId) + '</span>' : '') + '</td>' +
      '<td class="py-2.5 px-3 text-right tabular-nums text-muted">' + unitPrice.toLocaleString('vi-VN') + ' ₫</td>' +
      '<td class="py-2.5 px-3 text-right tabular-nums font-semibold">' + qty + '</td>' +
      '<td class="py-2.5 px-3 text-right tabular-nums font-medium">' + lineTotal.toLocaleString('vi-VN') + ' ₫</td>' +
      '</tr>';
  }).join('');

  return '<header class="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">' +
    '<div><h2 id="admin-drawer-title" class="text-base font-semibold">Đơn hàng ' + escapeHtml(order?.invoice || '') + '</h2></div>' +
    '<button class="grid h-8 w-8 place-items-center rounded-full text-lg text-muted hover:bg-panel hover:text-ink" type="button" data-admin-close aria-label="Đóng">×</button></header>' +
    '<div class="flex min-h-0 flex-1 flex-col" data-admin-order-view="' + escapeHtml(order?.invoice || '') + '">' +
    '<div class="grid flex-1 content-start gap-4 overflow-y-auto px-5 py-5">' +
    '<div class="rounded-xl border border-line bg-surface p-4 grid gap-2.5 text-sm">' +
    '<div class="flex justify-between py-1 border-b border-line/60"><span class="text-muted">Mã hóa đơn:</span><span class="font-mono font-bold text-ink">' + escapeHtml(order?.invoice || '') + '</span></div>' +
    '<div class="flex justify-between py-1 border-b border-line/60"><span class="text-muted">Khách hàng:</span><span class="font-mono text-ink">' + escapeHtml(order?.accountEmail || 'Khách vãng lai') + '</span></div>' +
    '<div class="flex justify-between py-1 border-b border-line/60"><span class="text-muted">Thời gian tạo:</span><span>' + time(order?.createdAt) + '</span></div>' +
    '<div class="flex justify-between py-1 border-b border-line/60"><span class="text-muted">Thời gian thanh toán:</span><span>' + time(order?.paidAt) + '</span></div>' +
    '<div class="flex justify-between py-1 border-b border-line/60"><span class="text-muted">Trạng thái thanh toán</span><span class="font-medium">' + escapeHtml(paymentStatus) + '</span></div>' +
    '<div class="flex justify-between py-1"><span class="text-muted">Mã giao dịch SePay:</span><span class="font-mono text-xs text-muted">' + escapeHtml(order?.transactionId || '—') + '</span></div></div>' +
    '<section class="grid gap-2 rounded-xl border border-line bg-surface p-4 text-sm"><h3 class="font-semibold">Địa chỉ nhận hàng</h3>' +
    (address ? '<p class="font-medium">' + escapeHtml(address.recipientName || '') + ' · ' + escapeHtml(address.recipientPhone || '') + '</p>' +
      '<p class="text-muted">' + escapeHtml([address.addressLine, address.wardName, address.provinceName].filter(Boolean).join(', ')) + '</p>'
      : '<p class="text-muted">Chưa có địa chỉ.</p>') + '</section>' +
    returnRequestDetails + shipmentDetails +
    '<div class="rounded-xl border border-line bg-surface overflow-hidden">' +
    '<div class="px-4 py-2.5 border-b border-line font-medium text-xs text-muted uppercase tracking-wider">Danh sách sản phẩm</div>' +
    '<table class="w-full text-xs"><thead class="border-b border-line text-muted"><tr>' +
    '<th class="py-2 px-3 text-left font-medium">Sản phẩm</th>' +
    '<th class="py-2 px-3 text-right font-medium">Đơn giá</th>' +
    '<th class="py-2 px-3 text-right font-medium">SL</th>' +
    '<th class="py-2 px-3 text-right font-medium">Thành tiền</th>' +
    '</tr></thead>' +
    '<tbody class="divide-y divide-line">' + (productRows || '<tr><td colspan="4" class="p-4 text-center text-muted">Không có sản phẩm</td></tr>') + '</tbody>' +
    '</table>' +
    '<div class="flex justify-between items-center px-4 py-3 border-t border-line bg-panel/30 text-sm">' +
    '<span class="font-medium">Tổng thanh toán:</span>' +
    '<span class="text-base font-bold text-accent tabular-nums">' + Number(order?.amount || 0).toLocaleString('vi-VN') + ' ₫</span>' +
    '</div></div>' +
    '</div>' +
    '<footer class="flex shrink-0 items-center justify-between gap-2 border-t border-line px-5 py-4">' +
    (order?.ghnOrderCode && !order?.isDemo ? '<span></span>' : '<button class="' + pillButton + ' px-3 text-sale hover:bg-panel" type="button" data-admin-delete-order data-admin-invoice="' + escapeHtml(order?.invoice || '') + '">Xóa đơn hàng</button>') +
    '<span class="flex gap-2"><button class="' + secondaryButton + '" type="button" data-admin-close>Đóng</button></span></footer></div>';
}

function renderGhnShipmentForm(order, items) {
  const parcel = order?.ghnParcel || {};
  const parcelInput = (label, name, value, max, required = true) => '<label class="grid gap-1 text-xs">' + label +
    '<input class="' + fieldInput + '" name="' + name + '" type="number" min="1" max="' + max + '" step="1" value="' + escapeHtml(value ?? '') + '"' + (required ? ' required' : '') + ' /></label>';
  const itemDimensions = items.map((item) => {
    const saved = parcel.items?.find((row) => row.productId === item.productId) || {};
    return '<fieldset class="grid gap-2 rounded-lg border border-line p-3" data-ghn-item data-product-id="' + escapeHtml(item.productId || '') + '">' +
      '<legend class="px-1 text-xs font-medium">' + escapeHtml(item.name || item.productId || 'Sản phẩm') + ' × ' + escapeHtml(item.quantity || 1) + '</legend>' +
      '<div class="grid grid-cols-2 gap-2">' +
      parcelInput('Cân nặng mỗi sản phẩm (g)', 'weight', saved.weight, 50000, false) +
      parcelInput('Dài (cm)', 'length', saved.length, 200, false) +
      parcelInput('Rộng (cm)', 'width', saved.width, 200, false) +
      parcelInput('Cao (cm)', 'height', saved.height, 200, false) + '</div></fieldset>';
  }).join('');
  return '<form class="grid gap-3 rounded-xl border border-line bg-surface p-4" data-admin-form="order-ghn" novalidate>' +
    '<h3 class="font-semibold">Tạo vận đơn GHN</h3>' +
    '<p class="text-xs text-muted">Cửa hàng thanh toán phí GHN. Mã đơn hàng dùng làm mã đối soát khi gửi lại yêu cầu.</p>' +
    (Number.isSafeInteger(parcel.feeQuote?.amount) ? '<p class="text-xs text-muted">Phí GHN tạm tính lúc checkout: ' + parcel.feeQuote.amount.toLocaleString('vi-VN') + ' ₫.</p>' : '') +
    '<label class="grid gap-1.5 text-sm">Dịch vụ GHN<select class="' + fieldInput + '" name="serviceTypeId">' +
    '<option value="2"' + (Number(parcel.serviceTypeId || 2) === 2 ? ' selected' : '') + '>Dưới 20 kg · mã 2</option>' +
    '<option value="5"' + (Number(parcel.serviceTypeId) === 5 ? ' selected' : '') + '>Từ 20 kg hoặc nhiều kiện · mã 5</option></select></label>' +
    '<div class="grid grid-cols-2 gap-2">' +
    parcelInput('Tổng cân nặng (g)', 'parcelWeight', parcel.weight, 50000) +
    parcelInput('Dài kiện (cm)', 'parcelLength', parcel.length, 200) +
    parcelInput('Rộng kiện (cm)', 'parcelWidth', parcel.width, 200) +
    parcelInput('Cao kiện (cm)', 'parcelHeight', parcel.height, 200) + '</div>' +
    '<label class="grid gap-1.5 text-sm">Quy định xem hàng<select class="' + fieldInput + '" name="requiredNote">' +
    '<option value="CHOTHUHANG"' + (parcel.requiredNote === 'CHOTHUHANG' || !parcel.requiredNote ? ' selected' : '') + '>Cho thử hàng</option>' +
    '<option value="CHOXEMHANGKHONGTHU"' + (parcel.requiredNote === 'CHOXEMHANGKHONGTHU' ? ' selected' : '') + '>Cho xem, không cho thử</option>' +
    '<option value="KHONGCHOXEMHANG"' + (parcel.requiredNote === 'KHONGCHOXEMHANG' ? ' selected' : '') + '>Không cho xem</option></select></label>' +
    '<div class="grid gap-2"><p class="text-xs text-muted">Kích thước từng sản phẩm chỉ bắt buộc với dịch vụ hàng nặng/nhiều kiện (mã 5).</p>' + itemDimensions + '</div>' +
    '<p class="min-h-5 text-sm text-sale" data-admin-form-error role="alert"></p>' +
    '<button class="' + primaryButton + ' justify-self-start" type="submit">Tạo vận đơn</button></form>';
}

export function renderDrawer(view, record, { mode, records, categories }) {
  if (view.collection === 'orders') return renderOrderDrawer(record);
  const fields = buildFields(view.collection, records, record);
  const isCoupon = view.collection === 'sales' && record?.type === 'coupon';
  const isSale = view.collection === 'sales' && !isCoupon;
  const isAccount = view.collection === 'accounts';
  let title = (mode === 'create' ? 'Thêm ' : 'Sửa ') + view.singular;
  if (isCoupon) title = (mode === 'create' ? 'Tạo ' : 'Sửa ') + 'mã giảm giá';
  else if (isSale) title = (mode === 'create' ? 'Tạo ' : 'Sửa ') + 'chương trình giảm giá';
  return '<header class="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">' +
    '<h2 id="admin-drawer-title" class="text-base font-semibold">' + title + '</h2>' +
    '<button class="grid h-8 w-8 place-items-center rounded-full text-lg text-muted hover:bg-panel hover:text-ink" type="button" data-admin-close aria-label="Đóng">×</button></header>' +
    '<form class="flex min-h-0 flex-1 flex-col" data-admin-form="' + mode + '" novalidate>' +
    '<div class="grid flex-1 content-start gap-4 overflow-y-auto px-5 py-5">' + renderFields(fields, record, { categories, mode, collection: view.collection }) +
    '<p class="min-h-5 text-sm text-sale" data-admin-form-error role="alert"></p></div>' +
    '<footer class="flex shrink-0 items-center justify-between gap-2 border-t border-line px-5 py-4">' +
    (mode === 'edit'
      ? '<span class="flex gap-1">' +
        (!isAccount ? '<button class="' + pillButton + ' px-3 text-sale hover:bg-panel" type="button" data-admin-delete>Xóa</button>' : '') +
        (!isAccount ? '<button class="' + pillButton + ' px-3 text-muted hover:bg-panel hover:text-ink" type="button" data-admin-duplicate>Nhân bản</button>' : '') +
        '</span>'
      : '<span></span>') +
    '<span class="flex gap-2"><button class="' + secondaryButton + '" type="button" data-admin-close>Hủy</button>' +
    '<button class="' + primaryButton + '" type="submit">' + (mode === 'create' ? 'Thêm' : 'Lưu') + '</button></span></footer></form>';
}
