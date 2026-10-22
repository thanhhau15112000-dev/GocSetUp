const magnetStrength = 0.06;
const magnetMax = 2;
const tiltMax = 3;
const brandClicksNeeded = 5;
const brandClickWindowMs = 1600;
const rainLetters = 'GÓCSETUP';

const keyLabels = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ' ': '␣', Enter: '↵', Escape: 'Esc', Backspace: '⌫', Tab: 'Tab' };

// Pure: label shown on the keycap for a keydown, or null when the key should not be echoed.
export function keycapLabel(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (keyLabels[event.key]) return keyLabels[event.key];
  return event.key.length === 1 ? event.key.toUpperCase() : null;
}

function isTypingTarget(element) {
  return element instanceof HTMLElement && (element.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName));
}

function createKeycap(label, className) {
  const cap = document.createElement('span');
  cap.className = className;
  cap.textContent = label;
  return cap;
}

// Small toys: magnetic buttons, tilting hero image, keycap echo while typing, and a keycap rain when the logo is clicked fast.
// Everything is skipped for users who prefer reduced motion; hover toys also need a fine pointer.
export function initializePlayful() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const cleanups = [];
  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    cleanups.push(() => target.removeEventListener(type, handler, options));
  };

  // 1. Magnetic elements lean toward the pointer.
  if (finePointer) {
    let magnet = null;
    const release = () => {
      if (magnet) magnet.style.translate = '';
      magnet = null;
    };

    listen(document, 'pointermove', (event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-magnetic]') : null;
      if (target !== magnet) release();
      if (!target) return;

      magnet = target;
      const box = target.getBoundingClientRect();
      const dx = Math.max(-magnetMax, Math.min(magnetMax, (event.clientX - (box.left + box.width / 2)) * magnetStrength));
      const dy = Math.max(-magnetMax, Math.min(magnetMax, (event.clientY - (box.top + box.height / 2)) * magnetStrength));
      target.style.translate = dx + 'px ' + dy + 'px';
    });
    listen(document, 'pointerleave', release);
    cleanups.push(release);

    // 2. The hero carousel tilts toward the pointer.
    const carousel = document.querySelector('[data-carousel]');
    if (carousel) {
      carousel.style.transition = 'transform 250ms ease-out';
      listen(carousel, 'pointermove', (event) => {
        const box = carousel.getBoundingClientRect();
        const px = (event.clientX - box.left) / box.width - 0.5;
        const py = (event.clientY - box.top) / box.height - 0.5;
        carousel.style.transform = 'perspective(900px) rotateY(' + (px * tiltMax * 2).toFixed(2) + 'deg) rotateX(' + (-py * tiltMax * 2).toFixed(2) + 'deg)';
      });
      listen(carousel, 'pointerleave', () => { carousel.style.transform = ''; });
      cleanups.push(() => {
        carousel.style.transform = '';
        carousel.style.transition = '';
      });
    }
  }

  // 3. Typing shows a keycap that presses down in the corner.
  const echo = createKeycap('', 'keycap-echo');
  echo.setAttribute('aria-hidden', 'true');
  document.body.append(echo);
  cleanups.push(() => echo.remove());
  let echoTimer = 0;
  listen(document, 'keydown', (event) => {
    if (isTypingTarget(event.target) || document.querySelector('dialog[open]')) return;

    const label = keycapLabel(event);
    if (!label) return;

    echo.textContent = label;
    echo.classList.remove('is-pressed');
    void echo.offsetWidth;
    echo.classList.add('is-pressed');
    clearTimeout(echoTimer);
    echoTimer = setTimeout(() => echo.classList.remove('is-pressed'), 900);
  });
  cleanups.push(() => clearTimeout(echoTimer));

  // 4. Clicking the logo five times quickly rains keycaps.
  let clicks = [];
  listen(document, 'click', (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('[data-brand]')) return;

    const now = Date.now();
    clicks = clicks.filter((time) => now - time < brandClickWindowMs).concat(now);
    if (clicks.length < brandClicksNeeded) return;

    clicks = [];
    rain();
  });

  return function cleanupPlayful() {
    cleanups.forEach((cleanup) => cleanup());
  };
}

function rain() {
  const layer = document.createElement('div');
  layer.className = 'pointer-events-none fixed inset-0 z-50 overflow-hidden';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);

  for (let index = 0; index < 28; index += 1) {
    const cap = createKeycap(rainLetters[index % rainLetters.length], 'keycap-rain');
    cap.style.left = Math.random() * 96 + '%';
    layer.append(cap);

    const duration = 1400 + Math.random() * 1200;
    const spin = (Math.random() - 0.5) * 540;
    cap.animate(
      [
        { transform: 'translateY(-60px) rotate(0deg)', opacity: 1 },
        { transform: 'translateY(' + (window.innerHeight + 80) + 'px) rotate(' + spin + 'deg)', opacity: 1 },
      ],
      { duration, delay: Math.random() * 600, easing: 'cubic-bezier(0.45, 0, 0.9, 0.6)', fill: 'both' },
    );
  }

  setTimeout(() => layer.remove(), 3600);
}
