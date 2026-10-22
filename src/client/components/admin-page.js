import { escapeHtml } from '../utils/html.js';

const mono = 'font-mono text-[10px] uppercase tracking-[0.1em]';
const button = 'inline-flex min-h-9 items-center justify-center rounded-full px-4 text-xs font-medium transition-transform active:scale-[0.98] disabled:cursor-wait disabled:opacity-60';
const primaryButton = button + ' bg-accent text-accent-text';
const secondaryButton = button + ' border border-line text-ink hover:bg-ink/5';
const textarea = 'min-h-56 w-full resize-y rounded-lg border border-line bg-transparent p-3 font-mono text-xs leading-5 text-ink outline-none focus:border-accent';

export function renderAdminPage() {
  return (
    '<main class="min-h-dvh bg-paper px-4 pb-20 pt-10 text-ink sm:px-6 sm:pt-14">' +
    '<section class="mx-auto max-w-5xl" aria-labelledby="admin-title">' +
    '<div class="flex flex-wrap items-center justify-between gap-3">' +
    '<a class="text-xs text-muted transition-colors hover:text-ink" href="#overview">← Về trang chủ</a>' +
    '<a class="hidden text-xs text-muted underline underline-offset-4 hover:text-ink" href="#/logout" data-admin-logout>Đăng xuất</a></div>' +
    '<p class="mt-6 ' + mono + ' text-muted">QUẢN TRỊ / DỮ LIỆU</p>' +
    '<h1 id="admin-title" class="mt-3 text-3xl font-medium tracking-[-0.045em] sm:text-4xl">Quản lý dữ liệu</h1>' +
    '<form class="mt-8 grid max-w-sm gap-3" data-admin-login>' +
    '<label class="grid gap-1.5 text-sm" for="admin-email">Email<input id="admin-email" name="email" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent" type="email" autocomplete="email" required /></label>' +
    '<label class="grid gap-1.5 text-sm" for="admin-password">Mật khẩu<input id="admin-password" name="password" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent" type="password" autocomplete="current-password" required /></label>' +
    '<button class="' + primaryButton + ' min-h-10" type="submit">Đăng nhập quản trị</button></form>' +
    '<p class="mt-4 min-h-4 text-xs text-muted" data-admin-feedback role="status" aria-live="polite"></p>' +
    '<div class="hidden" data-admin-workspace>' +
    '<nav class="mt-2 flex flex-wrap gap-2 border-b border-line pb-4" aria-label="Collections" data-admin-tabs></nav>' +
    '<div class="mt-6" data-admin-collection aria-live="polite"></div></div>' +
    '</section></main>'
  );
}

export function renderAdminTabs(collections, activeName) {
  return collections.map((collection) => (
    '<button class="' + (collection.name === activeName ? primaryButton : secondaryButton) + '" type="button" data-admin-tab="' + escapeHtml(collection.name) + '"' +
    (collection.name === activeName ? ' aria-current="page"' : '') + '>' + escapeHtml(collection.name) + '</button>'
  )).join('');
}

function recordLabel(record) {
  return record.name || record.slug || record.id;
}

function renderEditor(value, actions) {
  return '<textarea class="' + textarea + '" spellcheck="false" data-admin-json>' + escapeHtml(JSON.stringify(value, null, 2)) + '</textarea>' +
    '<div class="mt-3 flex flex-wrap gap-2">' + actions + '</div>';
}

export function renderAdminCollection(collection, data) {
  if (collection.type === 'object') {
    return '<form class="grid" data-admin-form="save-object">' +
      renderEditor(data, '<button class="' + primaryButton + '" type="submit">Lưu</button>') + '</form>';
  }

  const templateRecord = data[0] ? Object.fromEntries(Object.keys(data[0]).map((key) => [key, key === 'id' ? '' : data[0][key]])) : { id: '' };
  delete templateRecord.processedPaymentInvoices;
  const createForm = '<details class="border-y border-line py-4"><summary class="cursor-pointer text-sm font-medium">+ Thêm bản ghi</summary>' +
    '<form class="mt-4 grid" data-admin-form="create">' +
    renderEditor(templateRecord, '<button class="' + primaryButton + '" type="submit">Tạo</button>') + '</form></details>';

  const rows = data.map((record) => (
    '<details class="border-b border-line py-4"><summary class="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1">' +
    '<span class="text-sm font-medium">' + escapeHtml(recordLabel(record)) + '</span>' +
    '<span class="' + mono + ' text-muted">' + escapeHtml(record.id) + '</span></summary>' +
    '<form class="mt-4 grid" data-admin-form="update" data-admin-id="' + escapeHtml(record.id) + '">' +
    renderEditor(record, '<button class="' + primaryButton + '" type="submit">Lưu</button>' +
      '<button class="' + secondaryButton + ' text-sale" type="button" data-admin-delete>Xóa</button>') +
    '</form></details>'
  )).join('');

  return '<p class="' + mono + ' mb-4 text-muted">' + escapeHtml(data.length) + ' bản ghi</p>' + createForm + rows;
}
