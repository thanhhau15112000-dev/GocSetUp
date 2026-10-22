const intervalMs = 5000;

// Pure: next slide index with wrap-around (direction +1 or -1).
export function nextIndex(current, count, direction = 1) {
  if (count <= 0) return 0;
  return (current + direction + count) % count;
}

// Auto-advancing crossfade carousel. Pauses on hover/focus and while the tab is hidden;
// users who prefer reduced motion get no autoplay (the dots still work).
export function initializeCarousel() {
  const root = document.querySelector('[data-carousel]');
  const slides = root ? [...root.querySelectorAll('[data-slide]')] : [];
  const dots = root ? [...root.querySelectorAll('[data-slide-dot]')] : [];
  const label = root?.querySelector('[data-slide-label]');
  if (!root || slides.length < 2) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let timer = 0;

  // Only the first image is in the markup with a src; the others load just before they are needed.
  function ensureLoaded(index) {
    const slide = slides[nextIndex(index, slides.length, 0)];
    if (slide?.dataset.src) {
      slide.src = slide.dataset.src;
      delete slide.dataset.src;
    }
  }

  function show(index) {
    current = nextIndex(index, slides.length, 0);
    ensureLoaded(current);
    ensureLoaded(current + 1);
    slides.forEach((slide, slideIndex) => { slide.dataset.active = String(slideIndex === current); });
    dots.forEach((dot, dotIndex) => { dot.dataset.active = String(dotIndex === current); });
    if (label) label.textContent = dots[current]?.getAttribute('aria-label')?.replace('Xem phong cách ', '') ?? '';
  }

  function stop() {
    clearInterval(timer);
    timer = 0;
  }

  function start() {
    stop();
    if (reducedMotion.matches || document.hidden) return;
    timer = setInterval(() => show(nextIndex(current, slides.length)), intervalMs);
  }

  function handleDotClick(event) {
    const dot = event.target.closest('[data-slide-dot]');
    if (!dot) return;
    show(Number(dot.dataset.slideDot));
    start();
  }

  ensureLoaded(1);
  root.addEventListener('click', handleDotClick);
  root.addEventListener('pointerenter', stop);
  root.addEventListener('pointerleave', start);
  root.addEventListener('focusin', stop);
  root.addEventListener('focusout', start);
  document.addEventListener('visibilitychange', start);
  start();

  return function cleanupCarousel() {
    stop();
    root.removeEventListener('click', handleDotClick);
    root.removeEventListener('pointerenter', stop);
    root.removeEventListener('pointerleave', start);
    root.removeEventListener('focusin', stop);
    root.removeEventListener('focusout', start);
    document.removeEventListener('visibilitychange', start);
  };
}
