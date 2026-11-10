import { renderAnimatedGrid } from './animated-grid.js';

export function renderAuthPage(mode) {
  const isRegister = mode === 'register';
  const isReset = mode === 'reset';
  const heading = isRegister ? 'Tạo tài khoản' : isReset ? 'Đặt lại mật khẩu' : 'Đăng nhập';
  const fields = isReset
    ? '<label class="grid gap-1.5 text-sm" for="auth-email">Email<input id="auth-email" name="email" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none" type="email" autocomplete="email" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-password">Mật khẩu mới<input id="auth-password" name="password" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none" type="password" autocomplete="new-password" minlength="8" maxlength="128" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-confirm-password">Nhập lại mật khẩu<input id="auth-confirm-password" name="confirmPassword" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none" type="password" autocomplete="new-password" minlength="8" maxlength="128" required /></label>'
    : isRegister
    ? '<label class="grid gap-1.5 text-sm" for="auth-name">Họ và tên<input id="auth-name" name="name" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="text" autocomplete="name" maxlength="80" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-email">Email<input id="auth-email" name="email" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="email" autocomplete="email" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-password">Mật khẩu<input id="auth-password" name="password" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="password" autocomplete="new-password" minlength="8" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-confirm-password">Nhập lại mật khẩu<input id="auth-confirm-password" name="confirmPassword" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="password" autocomplete="new-password" minlength="8" required /></label>'
    : '<label class="grid gap-1.5 text-sm" for="auth-email">Email hoặc tên đăng nhập<input id="auth-email" name="email" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="text" autocomplete="username" required /></label>' +
      '<label class="grid gap-1.5 text-sm" for="auth-password">Mật khẩu<input id="auth-password" name="password" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none focus:border-accent sm:min-h-11" type="password" autocomplete="current-password" required /></label>';

  return (
    '<main class="auth-page grid h-dvh overflow-hidden bg-paper lg:grid-cols-2" data-mode="' + mode + '">' +
    '<section class="relative hidden h-dvh overflow-hidden bg-deep text-hero-text lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">' +
    '<img class="absolute inset-0 h-full w-full object-cover opacity-55" src="/assets/images/setup-hero.png" alt="" />' +
    '<div class="absolute inset-0 bg-deep/50"></div>' +
    '<a class="relative z-10 inline-flex w-fit items-center gap-2 text-sm font-semibold tracking-[0.08em]" href="#overview"><img src="/assets/app-logo.svg" alt="" width="32" height="32" class="h-8 w-8 rounded-md" /><span>GÓC SETUP</span></a>' +
    '<div class="relative z-10 max-w-lg pb-6">' +
    '<p class="text-[10px] font-medium uppercase tracking-[0.2em] text-hero-text/70">Thiết bị cho góc làm việc</p>' +
    '<p class="mt-5 text-4xl font-medium leading-tight tracking-[-0.035em] xl:text-5xl">Một góc làm việc phù hợp với nhu cầu.</p>' +
    '</div>' +
    '</section>' +
    '<section class="auth-panel relative isolate flex h-dvh min-h-0 flex-col overflow-hidden px-5 py-2 sm:px-10 sm:py-3 lg:px-14 xl:px-24">' +
    renderAnimatedGrid({ id: 'grid-auth', mask: 'radial-gradient(ellipse 600px 500px at 50% 50%,#000 20%,transparent 80%)' }) +
    '<a class="relative z-10 inline-flex w-fit shrink-0 items-center gap-2 text-xs font-semibold tracking-[0.08em] text-ink lg:hidden" href="#overview"><img src="/assets/app-logo.svg" alt="" width="28" height="28" class="h-7 w-7 rounded-md" /><span>GÓC SETUP</span></a>' +
    '<div class="relative z-10 my-auto w-full max-w-md self-center py-1 sm:py-2">' +
    '<a class="text-xs text-muted transition-colors hover:text-ink" href="#overview">← Về trang chủ</a>' +
    '<h1 class="mt-4 text-2xl font-medium tracking-[-0.035em] sm:mt-5 sm:text-3xl md:text-4xl">' + heading + '</h1>' +
    '<form id="auth-form" class="auth-form mt-4 grid gap-2 sm:mt-5 sm:gap-3" data-mode="' + mode + '">' +
    fields +
    (mode !== 'login' ? '<label hidden class="hidden gap-1.5 text-sm" for="auth-code">Mã xác nhận<input id="auth-code" name="code" class="min-h-10 border-b border-line bg-transparent px-1 text-ink outline-none" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" /></label><button hidden class="hidden w-fit text-xs text-ink underline underline-offset-4 disabled:cursor-wait disabled:opacity-60" type="button" data-auth-resend>Gửi mã mới</button>' : '<a class="text-xs text-muted underline underline-offset-4" href="#/reset">Quên mật khẩu?</a>') +
    '<p id="auth-feedback" class="min-h-4 text-xs" style="display:none;margin-top:.25rem;padding:.7rem .8rem;border:1px solid transparent;border-radius:.6rem;font-size:.82rem;line-height:1.45" role="status" aria-live="polite"></p>' +
    '<button class="inline-flex min-h-10 items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-accent-text transition-transform active:scale-[0.98] disabled:cursor-wait disabled:opacity-60 sm:min-h-11" type="submit">' + (mode === 'login' ? heading : 'Gửi mã xác nhận') + '</button>' +
    '</form>' +
    '<p class="mt-4 text-xs text-muted sm:mt-5 sm:text-sm">' +
    (isRegister || isReset
      ? 'Đã có tài khoản? <a class="font-medium text-ink underline underline-offset-4" href="#/login">Đăng nhập</a>'
      : 'Chưa có tài khoản? <a class="font-medium text-ink underline underline-offset-4" href="#/register">Đăng ký</a>') +
    '</p>' +
    '</div>' +
    '</section>' +
    '</main>'
  );
}
