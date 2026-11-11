import { getSession, hasAdminSession } from '../features/auth-storage.js';
import { escapeHtml } from '../utils/html.js';

const navigationItems = [
  { id: 'overview', index: '01', label: 'Khám phá', href: '#overview' },
  { id: 'categories', index: '02', label: 'Danh mục', href: '#categories' },
  { id: 'featured', index: '03', label: 'Sản phẩm', href: '#featured' },
  { id: 'setup-ai', index: '04', label: 'Chuyên gia AI', href: '#/setup-ai' },
  { id: 'studio', index: '05', label: 'Studio', href: '#/studio' },
];
const adminItem = { id: 'admin', index: '06', label: 'Quản trị', href: '#/admin' };

// The admin tab only shows for a signed-in admin; the server still checks every admin request.
function visibleNavigationItems() {
  return hasAdminSession() ? [...navigationItems, adminItem] : navigationItems;
}

const monoLabel = 'text-[11px] font-medium uppercase tracking-[0.08em]';
const navLinkLabel = 'text-xs font-extrabold uppercase tracking-[0.08em]';

function renderAccountLinks(className, basePath) {
  const session = getSession();
  return session
    ? '<span class="hidden max-w-32 truncate text-ink sm:inline">' + escapeHtml(session.name) + '</span><a class="' + className + '" href="' + basePath + '#/profile">Hồ sơ</a><a class="' + className + '" href="' + basePath + '#/account">Đơn hàng của tôi</a><a class="' + className + '" href="' + basePath + '#/logout">Đăng xuất</a>'
    : '<a class="' + className + '" href="' + basePath + '#/login">Đăng nhập</a>';
}

const userIcon = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="5.5" r="2.75"/><path d="M2.5 14c.6-2.6 2.9-4 5.5-4s4.9 1.4 5.5 4"/></svg>';
const iconButton = 'icon-btn grid h-8 w-8 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-panel';

// Anonymous visitors go straight to login; signed-in users get account and logout links in the popover.
function renderAccountButton(basePath) {
  const session = getSession();
  if (!session) {
    return '<a class="' + iconButton + '" href="' + basePath + '#/login" aria-label="Đăng nhập" title="Đăng nhập">' + userIcon + '</a>';
  }
  const isAdmin = hasAdminSession();

  return (
    '<button class="' + iconButton + ' overflow-hidden bg-panel" type="button" popovertarget="account-menu" data-account-button aria-label="Tài khoản của ' + escapeHtml(session.name) + '" title="' + escapeHtml(session.name) + '">' +
    '<span class="grid place-items-center" data-account-icon>' + userIcon + '</span>' +
    '<img class="h-full w-full rounded-full object-cover" data-account-avatar alt="" hidden />' +
    '</button>' +
    '<div id="account-menu" popover class="account-menu">' +
    '<p class="truncate text-sm font-medium">' + escapeHtml(session.name) + '</p>' +
    '<p class="truncate text-xs text-muted">' + escapeHtml(session.email ?? '') + '</p>' +
    '<a class="mt-3 inline-flex h-8 w-full items-center justify-center rounded-md border border-line text-xs font-medium hover:bg-panel" href="' + basePath + '#/profile">Hồ sơ</a>' +
    '<a class="mt-2 inline-flex h-8 w-full items-center justify-center rounded-md border border-line text-xs font-medium hover:bg-panel" href="' + basePath + '#/account">Lịch sử mua hàng</a>' +
    (isAdmin ? '<a class="mt-2 inline-flex h-8 w-full items-center justify-center rounded-md border border-line text-xs font-medium hover:bg-panel" href="' + basePath + '#/admin">Quản trị</a>' : '<a class="mt-2 inline-flex h-8 w-full items-center justify-center rounded-md border border-line text-xs font-medium hover:bg-panel" href="' + basePath + '#/account?delete=1">Xóa tài khoản</a>') +
    '<a class="mt-2 inline-flex h-8 w-full items-center justify-center rounded-md border border-line text-xs font-medium hover:bg-panel" href="' + basePath + '#/logout">Đăng xuất</a>' +
    '</div>'
  );
}

function renderSearchButton() {
  return (
    '<button class="icon-btn grid h-8 w-8 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-panel" type="button" data-search-open aria-label="Tìm kiếm sản phẩm" title="Tìm kiếm (Ctrl K)" aria-keyshortcuts="Control+K">' +
    '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>' +
    '</button>'
  );
}

function renderCartButton() {
  return (
    '<button class="relative icon-btn grid h-8 w-8 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-panel active:scale-[0.94]" type="button" data-cart-open aria-label="Mở giỏ hàng, 0 sản phẩm" title="Giỏ hàng">' +
    '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 2h2l1.4 7h7.2l1.4-5H4.2"/><circle cx="6" cy="12.5" r="1"/><circle cx="11" cy="12.5" r="1"/></svg>' +
    '<span class="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none tabular-nums text-accent-text" data-cart-count hidden>0</span>' +
    '</button>'
  );
}

// Shared top bar for every page. basePath points hash links back at the app when rendered outside it (checkout);
// Handled globally by features/theme.js through the data-theme-toggle attribute.
export function renderThemeToggle() {
  return '<button class="icon-btn grid h-8 w-8 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-panel" type="button" data-theme-toggle aria-label="Đổi giao diện sáng hoặc tối" title="Đổi giao diện sáng hoặc tối">' +
    '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/></svg>' +
    '</button>';
}

// withShopTools is off there because search and cart only run inside the router.
export function renderTopBar({ activeHref = '', basePath = '', withShopTools = true } = {}) {
  const links = visibleNavigationItems()
    .map((item) => {
      const isActive = activeHref ? (item.href === activeHref || item.id === activeHref) : false;
      const activeClass = isActive ? ' text-ink' : ' text-muted hover:text-ink';
      const currentAttr = isActive ? ' aria-current="page" data-active="true"' : '';
      return '<a class="nav-link ' + navLinkLabel + activeClass + ' transition-colors" href="' + basePath + item.href + '" data-nav-link="' + item.id + '"' + currentAttr + '>' + item.label + '</a>';
    })
    .join('');
  const menuButton = '<button id="menu-toggle" class="' + monoLabel + ' icon-btn grid h-8 w-8 place-items-center text-ink lg:hidden" type="button" aria-controls="site-sidebar" aria-expanded="false" aria-label="Mở điều hướng"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2 5h12M2 11h12"/></svg></button>';

  return (
    '<header class="fixed inset-x-0 top-0 z-20 flex h-14 items-center justify-between gap-4 bg-paper/85 px-4 backdrop-blur sm:px-6">' +
    '<div class="flex items-center gap-10">' +
    '<a href="/#overview" data-brand class="' + monoLabel + ' inline-flex items-center gap-2 whitespace-nowrap font-semibold tracking-[0.14em] text-ink"><img src="/assets/app-logo.svg" alt="" width="28" height="28" class="h-7 w-7 shrink-0 rounded-md" /><span>Góc Setup</span></a>' +
    '<nav class="hidden items-center gap-7 lg:flex" aria-label="Điều hướng chính">' + links + '</nav>' +
    '</div>' +
    '<div class="flex items-center gap-2 sm:gap-3 ' + monoLabel + ' text-muted">' +
    (withShopTools ? renderSearchButton() : '') +
    '<span class="hidden lg:inline-flex">' + renderThemeToggle() + '</span>' +
    menuButton +
    (withShopTools ? renderCartButton() : '') +
    '<span class="hidden lg:inline-flex">' + renderAccountButton(basePath) + '</span>' +
    '</div>' +
    '</header>'
  );
}

// Drawer used below the lg breakpoint, where the inline nav links are hidden.
export function renderSidebar({ basePath = '' } = {}) {
  const links = visibleNavigationItems()
    .map((item) => (
      '<a class="flex items-baseline gap-4 border-b border-line py-3 text-lg font-medium tracking-[-0.02em] text-ink" href="' + basePath + item.href + '">' +
      '<span class="w-6 text-[10px] tabular-nums text-muted">' + item.index + '</span>' +
      item.label +
      '</a>'
    ))
    .join('');

  return (
    '<div id="sidebar-backdrop" class="sidebar-backdrop fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] lg:hidden" hidden></div>' +
    '<aside id="site-sidebar" class="site-sidebar fixed inset-y-0 left-0 z-40 flex w-[19rem] max-w-[88vw] flex-col rounded-r-2xl border-r border-line bg-surface px-6 py-6 lg:hidden" data-open="false" aria-label="Điều hướng chính" aria-hidden="true">' +
    '<header class="flex shrink-0 items-center justify-between gap-3">' +
    '<p class="' + monoLabel + ' inline-flex items-center gap-2 font-semibold tracking-[0.14em] text-ink"><img src="/assets/app-logo.svg" alt="" width="28" height="28" class="h-7 w-7 shrink-0 rounded-md" /><span>Góc Setup</span></p>' +
    '<button class="icon-btn grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-ink hover:bg-panel" type="button" data-sidebar-close aria-label="Đóng điều hướng"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg></button>' +
    '</header>' +
    '<nav class="mt-10 flex flex-col" aria-label="Mục lục trang">' + links + '</nav>' +
    '<div class="mt-auto grid gap-4 border-t border-line pt-4">' +
    '<div class="flex items-center justify-between gap-4 text-sm"><span class="text-muted">Giao diện</span>' + renderThemeToggle() + '</div>' +
    '<div class="flex flex-wrap items-center gap-x-5 gap-y-2 ' + monoLabel + ' text-muted">' +
    renderAccountLinks('transition-colors hover:text-ink', basePath) +
    (getSession() ? '' : '<a class="transition-colors hover:text-ink" href="' + basePath + '#/register">Đăng ký</a>') +
    '<a class="transition-colors hover:text-ink" href="mailto:hello@gocsetup.local">Liên hệ</a>' +
    '</div></div>' +
    '</aside>'
  );
}
