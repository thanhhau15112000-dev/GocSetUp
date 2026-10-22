import { renderAnimatedGrid } from './animated-grid.js';

export function renderAuthPage(mode) {
  const isRegister = mode === 'register';
  const heading = isRegister ? 'Tạo tài khoản' : 'Đăng nhập';
  const description = isRegister
    ? 'Lưu thông tin tài khoản trên trình duyệt đang sử dụng.'
    : 'Đăng nhập để tiếp tục với Góc Setup.';
  const fields = isRegister
    ? '<label class="grid gap-1.5 text-sm" for="auth-name">Họ và tên<input id="auth-name" name="name" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="text" autocomplete="name" maxlength="80" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-email">Email<input id="auth-email" name="email" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="email" autocomplete="email" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-password">Mật khẩu<input id="auth-password" name="password" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="password" autocomplete="new-password" minlength="8" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-confirm-password">Nhập lại mật khẩu<input id="auth-confirm-password" name="confirmPassword" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="password" autocomplete="new-password" minlength="8" required /></label>'
    : '<label class="grid gap-1.5 text-sm" for="auth-email">Email<input id="auth-email" name="email" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="email" autocomplete="email" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-password">Mật khẩu<input id="auth-password" name="password" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="password" autocomplete="current-password" required /></label>';

  return (
    '<main class="auth-page grid h-dvh overflow-hidden bg-paper lg:grid-cols-2" data-mode="' + mode + '">' +
    '<section class="relative hidden h-dvh overflow-hidden bg-deep text-hero-text lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">' +
    '<img class="absolute inset-0 h-full w-full object-cover opacity-55" src="/assets/images/setup-hero.png" alt="" />' +
    '<div class="absolute inset-0 bg-deep/50"></div>' +
    '<a class="relative z-10 w-fit text-sm font-semibold tracking-[0.08em]" href="#overview">GÓC SETUP</a>' +
    '<div class="relative z-10 max-w-lg pb-6">' +
    '<p class="text-[10px] font-medium uppercase tracking-[0.2em] text-hero-text/70">Thiết bị cho góc làm việc</p>' +
    '<p class="mt-5 text-4xl font-medium leading-tight tracking-[-0.035em] xl:text-5xl">Một góc làm việc phù hợp với nhu cầu.</p>' +
    '</div>' +
    '</section>' +
    '<section class="auth-panel relative isolate flex h-dvh min-h-0 flex-col overflow-hidden px-5 py-2 sm:px-10 sm:py-3 lg:px-14 xl:px-24">' +
    renderAnimatedGrid({ id: 'grid-auth', mask: 'radial-gradient(ellipse 600px 500px at 50% 50%,#000 20%,transparent 80%)' }) +
    '<a class="relative z-10 w-fit shrink-0 text-xs font-semibold tracking-[0.08em] text-ink lg:hidden" href="#overview">GÓC SETUP</a>' +
    '<div class="relative z-10 my-auto w-full max-w-md self-center py-1 sm:py-2">' +
    '<a class="text-xs text-muted transition-colors hover:text-ink" href="#overview">← Về trang chủ</a>' +
    '<h1 class="mt-4 text-2xl font-medium tracking-[-0.035em] sm:mt-5 sm:text-3xl md:text-4xl">' + heading + '</h1>' +
    '<p class="mt-2 text-xs leading-5 text-muted sm:text-sm sm:leading-6">' + description + '</p>' +
    '<form id="auth-form" class="auth-form mt-4 grid gap-2 sm:mt-5 sm:gap-3" data-mode="' + mode + '">' +
    fields +
    '<p id="auth-feedback" class="min-h-4 text-xs text-muted" role="status" aria-live="polite"></p>' +
    '<button class="inline-flex min-h-10 items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-accent-text transition-transform active:scale-[0.98] disabled:cursor-wait disabled:opacity-60 sm:min-h-11" type="submit">' + heading + '</button>' +
    '</form>' +
    '<p class="mt-4 text-xs text-muted sm:mt-5 sm:text-sm">' +
    (isRegister
      ? 'Đã có tài khoản? <a class="font-medium text-ink underline underline-offset-4" href="#/login">Đăng nhập</a>'
      : 'Chưa có tài khoản? <a class="font-medium text-ink underline underline-offset-4" href="#/register">Đăng ký</a>') +
    '</p>' +
    '</div>' +
    '<p class="mt-auto shrink-0 py-1 text-[10px] text-muted sm:text-xs">Thông tin đăng ký chỉ được lưu trên trình duyệt này.</p>' +
    '</section>' +
    '</main>'
  );
}
