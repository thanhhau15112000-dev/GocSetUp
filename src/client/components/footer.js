import { getSession } from '../features/auth-storage.js';
import { renderAnimatedGrid } from './animated-grid.js';

const mono = 'font-mono text-[11px] uppercase tracking-[0.08em]';
const link = 'w-fit transition-colors hover:text-ink';

// Separate full-viewport page after the advisor: only reached by scrolling past it.
export function renderFooter() {
  const accountLinks = getSession()
    ? '<a class="' + link + '" href="#/account">Lịch sử mua hàng</a><a class="' + link + '" href="#/logout">Đăng xuất</a>'
    : '<a class="' + link + '" href="#/login">Đăng nhập</a><a class="' + link + '" href="#/register">Đăng ký</a>';

  return (
    '<footer id="about" class="hpanel relative isolate flex h-dvh w-screen shrink-0 flex-col justify-between overflow-hidden px-4 pb-14 pt-20 sm:px-6" data-panel="about" data-panel-label="Về dự án">' +
    renderAnimatedGrid({ id: 'grid-about', mask: 'radial-gradient(ellipse 750px 650px at 25% 65%,#000 25%,transparent 80%)' }) +
    '<div class="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-[min(44%,56rem)] md:block" aria-hidden="true">' +
    '<img class="h-full w-full object-cover object-center" style="-webkit-mask-image:linear-gradient(to right,transparent,#000 40%);mask-image:linear-gradient(to right,transparent,#000 40%)" src="/assets/images/photos/style-rustic.jpg" alt="" loading="lazy" />' +
    '</div>' +
    '<div class="grid gap-8 ' + mono + ' text-muted sm:grid-cols-3 sm:gap-10 md:max-w-3xl">' +
    '<div class="grid content-start gap-3"><p class="text-ink">Khám phá</p><a class="' + link + '" href="#categories">Danh mục</a><a class="' + link + '" href="#featured">Sản phẩm</a><a class="' + link + '" href="#/setup-ai">Chuyên gia AI</a></div>' +
    '<div class="grid content-start gap-3"><p class="text-ink">Tài khoản</p>' + accountLinks + '</div>' +
    '<div class="grid content-start gap-3"><p class="text-ink">Liên hệ</p><a class="' + link + '" href="mailto:hello@gocsetup.local">hello@gocsetup.local</a></div>' +
    '</div>' +
    '<div>' +
    '<p class="max-w-sm text-sm leading-6 text-muted">Đồ setup cho góc làm việc hằng ngày. Giá sản phẩm là giá tham khảo từ các trang bán hàng.</p>' +
    '<p class="mt-6 text-[clamp(3rem,9vw,8.5rem)] font-medium uppercase leading-[0.9] tracking-[-0.05em]">Góc Setup</p>' +
    '<a class="' + mono + ' mt-5 inline-block text-muted transition-colors hover:text-ink" href="#overview">← Về đầu trang</a>' +
    '</div>' +
    '</footer>'
  );
}
