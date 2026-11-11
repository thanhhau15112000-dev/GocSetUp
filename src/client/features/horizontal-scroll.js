import { createScrollCar } from './scroll-car.js';

const lineHeight = 16;
const easing = 0.16;
const snapDelay = 220;

function isTypingTarget(element) {
  return element instanceof HTMLElement && (element.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName));
}

export const snapReachRatio = 0.3;

// Pure "arrival" magnet. It only ever pulls toward a page the strip is already heading to:
// - the page must be ahead of the scroll direction (never behind, so it can never undo a scroll);
// - and close, within snapReachRatio (30%) of the viewport, i.e. the gesture already covered about 70% of the way;
// - otherwise null: the strip stays exactly where the visitor left it.
export function findSnapPoint({ position, travel, points, viewport }) {
  const direction = Math.sign(travel);
  if (direction === 0) return null;

  const reach = viewport * snapReachRatio;
  const ahead = points.filter((point) => (direction > 0 ? point >= position : point <= position) && Math.abs(point - position) <= reach);
  if (ahead.length === 0) return null;
  return ahead.reduce((best, point) => (Math.abs(point - position) < Math.abs(best - position) ? point : best));
}

// Maps vertical wheel input to horizontal scrolling on the storefront strip and keeps the panel indicator in sync.
export function initializeHorizontalScroll() {
  const strip = document.querySelector('#main-content');
  if (!strip) return;

  const panels = [...strip.querySelectorAll('[data-panel]')];
  const progressBar = document.querySelector('[data-scroll-progress]');
  const car = createScrollCar(document.querySelector('[data-scroll-track]'));
  const navLinks = document.querySelectorAll('[data-nav-link]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let target = strip.scrollLeft;
  let frame = 0;
  let lastSet = strip.scrollLeft;
  let gestureActive = false;
  let gestureTravel = 0;
  let lastSeen = strip.scrollLeft;
  let snapping = false;
  let snapTimer = 0;
  let activeIndex = 0;

  const maxScroll = () => Math.max(0, strip.scrollWidth - strip.clientWidth);
  const clamp = (value) => Math.min(maxScroll(), Math.max(0, value));
  const isModalOpen = () => Boolean(document.querySelector('dialog[open]'));

  function advisorScroller(target) {
    if (!(target instanceof Element)) return null;
    return target.closest('[data-panel="advisor"]')?.querySelector('.advisor-card') ?? null;
  }

  function canScrollVertically(element, delta) {
    if (!element || !delta || !['auto', 'scroll'].includes(window.getComputedStyle(element).overflowY)) return false;
    if (element.scrollHeight <= element.clientHeight + 1) return false;
    return delta < 0
      ? element.scrollTop > 0
      : element.scrollTop + element.clientHeight < element.scrollHeight - 1;
  }

  function updateIndicator() {
    const max = maxScroll();
    if (progressBar) progressBar.style.transform = 'scaleX(' + (max > 0 ? strip.scrollLeft / max : 0) + ')';
    car.setProgress(max > 0 ? strip.scrollLeft / max : 0);

    const probe = strip.scrollLeft + strip.clientWidth * 0.4;
    const active = panels.filter((panel) => panel.offsetLeft <= probe).pop() ?? panels[0];
    activeIndex = Math.max(0, panels.indexOf(active));
    // One-way flag: a panel's content animates in the first time it is mostly on screen.
    panels.forEach((panel) => {
      const rect = panel.getBoundingClientRect();
      if (rect.left < strip.clientWidth * 0.65 && rect.right > strip.clientWidth * 0.35) panel.dataset.inview = 'true';
    });
    navLinks.forEach((link) => {
      const isMatch = link.dataset.navLink === active?.id || (active?.id === 'advisor' && link.dataset.navLink === 'setup-ai');
      link.dataset.active = String(isMatch);
    });
  }

  function step() {
    // Someone else (anchor link, touch, scrollbar) moved the strip since our last write: stop animating.
    if (Math.abs(strip.scrollLeft - lastSet) > 2) {
      target = strip.scrollLeft;
      frame = 0;
      return;
    }
    const before = strip.scrollLeft;
    const distance = target - before;
    if (Math.abs(distance) < 1) {
      strip.scrollLeft = target;
      lastSet = strip.scrollLeft;
      frame = 0;
      return;
    }

    // At least one pixel per frame: on screens with fractional pixel ratios a smaller step rounds to nothing and the loop would stall.
    const move = distance * easing;
    strip.scrollLeft = before + (Math.abs(move) < 1 ? Math.sign(distance) : move);
    if (Math.abs(strip.scrollLeft - before) < 0.01) {
      strip.scrollLeft = target;
      lastSet = strip.scrollLeft;
      frame = 0;
      return;
    }
    lastSet = strip.scrollLeft;
    frame = requestAnimationFrame(step);
  }

  function scrollToTarget(next) {
    target = clamp(next);
    if (reducedMotion.matches) {
      strip.scrollLeft = target;
      lastSet = strip.scrollLeft;
      return;
    }
    if (!frame) frame = requestAnimationFrame(step);
  }

  // Viewport magnet: once input pauses, finish an arrival at a page (see findSnapPoint). Never moves backwards.
  function snapToNearestPanel() {
    gestureActive = false;
    const position = frame ? target : strip.scrollLeft;
    const best = findSnapPoint({
      position,
      travel: gestureTravel,
      points: panels.map((panel) => clamp(panel.offsetLeft)),
      viewport: strip.clientWidth,
    });
    if (best !== null && Math.abs(best - position) > 0.5) {
      snapping = true;
      scrollToTarget(best);
    }
  }

  function noteGesture(delta) {
    if (!gestureActive) {
      gestureActive = true;
      gestureTravel = 0;
    }
    gestureTravel += delta;
    clearTimeout(snapTimer);
    snapTimer = setTimeout(snapToNearestPanel, snapDelay);
  }

  function handleWheel(event) {
    if (event.ctrlKey || isModalOpen()) return;
    if (Math.abs(event.deltaY) >= Math.abs(event.deltaX) && canScrollVertically(advisorScroller(event.target), event.deltaY)) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (delta === 0) return;

    const pixels = event.deltaMode === 1 ? delta * lineHeight : event.deltaMode === 2 ? delta * strip.clientWidth : delta;
    event.preventDefault();

    // New input always wins over a magnet animation that is still sliding: continue from where the strip is now.
    if (snapping && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      target = strip.scrollLeft;
      lastSet = strip.scrollLeft;
    }
    snapping = false;

    noteGesture(pixels);
    scrollToTarget((frame ? target : strip.scrollLeft) + pixels);
  }

  // Jump a whole page from the keyboard: relative to the page showing now, bypassing the magnet.
  function goToPage(delta) {
    const index = Math.max(0, Math.min(panels.length - 1, activeIndex + delta));
    clearTimeout(snapTimer);
    gestureActive = false;
    snapping = false;
    scrollToTarget(clamp(panels[index].offsetLeft));
  }

  // After a window resize the old pixel offset no longer matches page boundaries: realign to the page that was showing.
  function handleResize() {
    const aligned = clamp(panels[activeIndex]?.offsetLeft ?? 0);
    cancelAnimationFrame(frame);
    frame = 0;
    strip.scrollLeft = aligned;
    target = aligned;
    lastSet = aligned;
    updateIndicator();
  }

  function handleScroll() {
    // Native scrolling (touch, scrollbar, anchors) moves the strip outside our animation: re-sync the target
    // and treat it like a wheel gesture so the arrival magnet also works for touch and trackpad momentum.
    const delta = strip.scrollLeft - lastSeen;
    lastSeen = strip.scrollLeft;
    car.addDelta(delta);
    if (!frame) {
      target = strip.scrollLeft;
      lastSet = strip.scrollLeft;
      if (Math.abs(delta) >= 1) noteGesture(delta);
    }
    updateIndicator();
  }

  function handleKeydown(event) {
    if (isModalOpen() || isTypingTarget(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;

    const advisor = advisorScroller(event.target);
    if (event.key === 'PageDown' && canScrollVertically(advisor, 1)) {
      advisor.scrollBy({ top: Math.max(120, advisor.clientHeight * 0.8), behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      event.preventDefault();
      return;
    }
    if (event.key === 'PageUp' && canScrollVertically(advisor, -1)) {
      advisor.scrollBy({ top: -Math.max(120, advisor.clientHeight * 0.8), behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      event.preventDefault();
      return;
    }

    if (event.target instanceof HTMLElement && event.target.closest('button, a, summary')) {
      if (event.key !== 'Home' && event.key !== 'End') return;
    }

    const steps = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1, ' ': event.shiftKey ? -1 : 1 };
    if (event.key === 'Home') goToPage(-panels.length);
    else if (event.key === 'End') goToPage(panels.length);
    else if (event.key in steps) goToPage(steps[event.key]);
    else return;
    event.preventDefault();
  }

  strip.addEventListener('wheel', handleWheel, { passive: false });
  strip.addEventListener('scroll', handleScroll, { passive: true });
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('resize', handleResize);
  updateIndicator();

  return function cleanupHorizontalScroll() {
    car.destroy();
    clearTimeout(snapTimer);
    cancelAnimationFrame(frame);
    strip.removeEventListener('wheel', handleWheel);
    strip.removeEventListener('scroll', handleScroll);
    document.removeEventListener('keydown', handleKeydown);
    window.removeEventListener('resize', handleResize);
  };
}
