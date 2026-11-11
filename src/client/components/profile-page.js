import { getAuthToken } from '../features/auth-storage.js';
import { escapeHtml } from '../utils/html.js';
import { renderAppShell } from './app-shell.js';

const mono = 'text-[10px] uppercase tracking-[0.1em]';
const buttonClass = 'min-h-10 rounded-full border border-line px-4 text-sm font-medium hover:bg-quiet disabled:opacity-50';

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
    '<a href="#/account" class="mt-8 inline-block text-sm underline underline-offset-4">Lịch sử mua hàng</a>' +
    '</section></main>',
  );
}
