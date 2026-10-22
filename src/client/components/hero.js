import { renderAnimatedGrid } from './animated-grid.js';

const pill = 'inline-flex h-10 items-center justify-center rounded-full px-5 font-mono text-[11px] uppercase tracking-[0.08em] transition-transform active:scale-[0.97]';

// Setup styles shown by the hero carousel (features/carousel.js advances them).
const heroSlides = [
  { src: '/assets/images/photos/hero-japandi-v2.webp', label: 'Japandi', position: '25% center', alt: 'Góc bàn Japandi chụp chéo với gỗ sáng, đèn giấy và phụ kiện màu kem' },
  { src: '/assets/images/photos/hero-industrial-v3.webp', label: 'Industrial', position: '25% center', alt: 'Góc bàn Industrial chụp chéo với gỗ sẫm, kim loại đen và đèn bàn ánh sáng ấm' },
  { src: '/assets/images/photos/hero-gaming-v3.webp', label: 'Gaming', position: '75% center', alt: 'Góc bàn Gaming chụp chéo với màn hình cong, máy tính và ánh sáng xanh cyan' },
  { src: '/assets/images/photos/hero-biophilic-v3.webp', label: 'Biophilic', position: '85% center', alt: 'Góc bàn Biophilic chụp chéo với cây xanh, gỗ sáng và ánh sáng tự nhiên' },
];

// Each letter is its own span so it can bounce on hover (CSS .hero-letter).
function renderLetters(text) {
  return [...text].map((letter) => '<span class="hero-letter">' + letter + '</span>').join('');
}

function renderSlides() {
  return heroSlides
    .map((slide, index) => (
      '<img class="hero-slide absolute inset-0 h-full w-full object-cover" style="object-position:' + slide.position + '" data-slide data-active="' + (index === 0) + '" ' + (index === 0 ? 'src' : 'data-src') + '="' + slide.src + '" alt="' + slide.alt + '"' +
      ' width="1920" height="1080" decoding="async"' + (index === 0 ? ' fetchpriority="high"' : '') + ' />'
    ))
    .join('');
}

function renderDots() {
  return heroSlides
    .map((slide, index) => (
      '<button class="hero-dot h-1.5 rounded-full bg-white/45 transition-all" type="button" data-slide-dot="' + index + '" data-active="' + (index === 0) + '" aria-label="Xem phong cách ' + slide.label + '"></button>'
    ))
    .join('');
}

export function renderHero() {
  return (
    '<section id="overview" class="hpanel relative isolate h-dvh w-screen shrink-0 overflow-hidden px-4 pb-12 pt-16 sm:px-6" data-panel="overview" data-panel-label="Khám phá" aria-label="Góc Setup">' +
    renderAnimatedGrid({ id: 'grid-hero', mask: 'radial-gradient(ellipse 650px 550px at 28% 50%,#000 20%,transparent 80%)' }) +
    '<div class="relative z-10 grid h-full grid-rows-[minmax(0,1fr)_auto] gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-1 lg:gap-8">' +
    '<div class="flex flex-col justify-end pb-2 lg:pb-6">' +
    '<p class="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Thiết bị cho góc làm việc</p>' +
    '<h1 class="mt-3 text-5xl font-medium uppercase leading-[0.95] tracking-[-0.045em] sm:text-7xl xl:text-8xl" aria-label="Góc Setup"><span aria-hidden="true">' + renderLetters('Góc') + '<br />' + renderLetters('Setup') + '</span></h1>' +
    '<p class="mt-4 max-w-sm text-sm leading-6 text-muted">Đồ setup cho một góc làm việc gọn gàng, thoải mái và đúng nhu cầu.</p>' +
    '<div class="mt-5 flex flex-wrap gap-3">' +
    '<a class="' + pill + ' bg-accent text-accent-text" data-magnetic href="#featured">Xem sản phẩm</a>' +
    '<a class="' + pill + ' border border-line bg-surface text-ink hover:bg-panel" data-magnetic href="#/setup-ai">Hỏi chuyên gia AI</a>' +
    '</div>' +
    '</div>' +
    '<figure class="relative order-first min-h-0 overflow-hidden rounded-2xl bg-deep lg:order-none" data-carousel aria-roledescription="carousel" aria-label="Các phong cách góc setup">' +
    renderSlides() +
    '<div class="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/60 to-transparent p-4 text-hero-text">' +
    '<figcaption class="font-mono text-[11px] uppercase tracking-[0.1em]" aria-live="polite"><span class="hidden sm:inline">Phong cách · </span><span data-slide-label>' + heroSlides[0].label + '</span></figcaption>' +
    '<div class="flex items-center gap-1.5">' + renderDots() + '</div>' +
    '</div>' +
    '</figure>' +
    '</div>' +
    '</section>'
  );
}
