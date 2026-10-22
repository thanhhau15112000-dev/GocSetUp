const storageKey = 'goc-setup-theme';

function effectiveTheme() {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(next) {
  document.documentElement.dataset.theme = next;
  try {
    window.localStorage.setItem(storageKey, next);
  } catch {
    // The choice still applies for this page view when storage is unavailable.
  }
}

// One document-level listener: the top bar is re-rendered on every page, so the toggle is found by delegation.
export function initializeThemeToggle() {
  document.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-theme-toggle]');
    if (!toggle) return;

    const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      applyTheme(next);
      return;
    }

    toggle.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(180deg)' }], { duration: 360, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });

    // The new theme spreads as a circle from the button; browsers without View Transitions just switch.
    if (!document.startViewTransition) {
      applyTheme(next);
      return;
    }

    const box = toggle.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    document.documentElement.dataset.themeSwitching = 'true';
    const transition = document.startViewTransition(() => applyTheme(next));
    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 600, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
    transition.finished.finally(() => {
      delete document.documentElement.dataset.themeSwitching;
    });
  });
}
