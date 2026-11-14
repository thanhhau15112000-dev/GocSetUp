import { getAuthToken, hasAdminSession } from '../features/auth-storage.js';
import { escapeHtml } from '../utils/html.js';
import { renderAppShell } from './app-shell.js';
import { renderShippingAddressFields } from './shipping-address.js';

const mono = 'text-[10px] uppercase tracking-[0.1em]';
const buttonClass = 'min-h-10 rounded-full border border-line px-4 text-sm font-medium hover:bg-quiet disabled:opacity-50';
const primaryButton = 'inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text disabled:opacity-50';

export function renderProfilePage(session) {
  const initial = Array.from(session.name.trim())[0] || 'U';
  const controls = getAuthToken()
    ? '<div class="flex gap-2"><button type="button" data-avatar-open class="' + buttonClass + '">Đổi ảnh</button>' +
      '<button type="button" data-avatar-remove hidden class="' + buttonClass + '">Gỡ ảnh</button></div>' +
      '<input data-avatar-input type="file" accept="image/jpeg,image/png,image/webp" hidden />' +
      '<p class="text-xs text-muted">JPG, PNG hoặc WebP, tối đa 5 MB.</p>' +
      '<p data-avatar-feedback role="status" aria-live="polite" class="text-sm text-muted"></p>' +
      '<p data-avatar-toast role="status" aria-live="polite" hidden class="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-accent px-4 py-2 text-sm text-accent-text shadow-lg"></p>'
    : '<p class="text-sm text-muted">Đăng nhập lại để đổi ảnh đại diện.</p>';
  return renderAppShell(
    '<main class="min-h-dvh bg-paper px-4 pb-20 pt-20 text-ink sm:px-6 sm:pt-24">' +
    '<section class="mx-auto max-w-4xl" aria-labelledby="profile-title">' +
    '<p class="' + mono + ' text-muted">TÀI KHOẢN / HỒ SƠ</p>' +
    '<h1 id="profile-title" class="mt-4 text-3xl font-medium tracking-[-0.045em] sm:text-4xl">Hồ sơ</h1>' +
    '<div class="mt-8 flex flex-wrap items-center gap-6 border-y border-line py-8">' +
    '<div class="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full bg-quiet text-3xl font-medium text-ink">' +
    '<img data-avatar-image alt="Ảnh đại diện" class="hidden size-full object-cover" />' +
    '<span data-avatar-fallback aria-hidden="true">' + escapeHtml(initial) + '</span></div>' +
    '<div class="grid gap-2">' + controls + '</div></div>' +
    '<dl class="mt-8 grid gap-4 text-sm"><div><dt class="text-muted">Tên</dt><dd class="mt-1 break-words">' + escapeHtml(session.name) + '</dd></div>' +
    '<div><dt class="text-muted">Email</dt><dd class="mt-1 break-words">' + escapeHtml(session.email) + '</dd></div></dl>' +
    '<section class="mt-8 grid gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5" aria-labelledby="delivery-address-title">' +
    '<div><p class="' + mono + ' text-muted">GIAO HÀNG</p><h2 id="delivery-address-title" class="mt-1 text-base font-semibold">Địa chỉ nhận hàng mặc định</h2>' +
    '<p class="mt-1 text-sm text-muted">Đơn hàng mới sẽ dùng địa chỉ này. Có thể cập nhật bất cứ lúc nào.</p></div>' +
    '<form data-account-address-form class="grid gap-3" novalidate>' +
    '<div data-account-address-fields>' + renderShippingAddressFields() + '</div>' +
    '<div class="flex flex-wrap items-center justify-between gap-3"><p class="min-h-5 text-sm text-muted" data-account-address-status role="status" aria-live="polite">Đang tải địa chỉ…</p>' +
    '<button class="' + primaryButton + '" type="submit" data-account-address-save>Lưu địa chỉ</button></div></form></section>' +
    (hasAdminSession() ? '' : '<button type="button" data-delete-open class="mt-8 text-sm underline underline-offset-4">Xóa tài khoản</button>' +
    '<dialog data-delete-dialog class="alert-dialog"><form data-delete-form class="grid gap-4 p-6">' +
    '<h2 class="text-lg font-semibold">Xóa tài khoản?</h2><p class="text-sm text-muted">Nhập mật khẩu để xác nhận. Tài khoản sẽ bị xóa.</p>' +
    '<label class="grid gap-2 text-sm">Mật khẩu<input name="password" type="password" autocomplete="current-password" required minlength="8" maxlength="128" class="min-h-10 border border-line bg-transparent px-3" /></label>' +
    '<p data-delete-feedback role="status" aria-live="polite" class="text-sm text-muted"></p><div class="flex gap-3">' +
    '<button type="button" data-delete-cancel class="rounded-full border border-line px-4 py-2 text-sm">Hủy</button>' +
    '<button type="submit" class="rounded-full bg-accent px-4 py-2 text-sm text-accent-text">Xác nhận xóa</button></div></form></dialog>') +
    '</section></main>',
  );
}
