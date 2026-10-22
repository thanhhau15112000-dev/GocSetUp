export function initializeSpotlight() {
  if (typeof window === 'undefined') return () => {};
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};

  let idleTimer = 0;
  let activeGrid = null;

  function onPointerMove(event) {
    const container = event.target instanceof Element
      ? event.target.closest('.hpanel, main, .setup-chat-shell, .auth-page, [data-grid-container]')
      : null;
    const grid = container
      ? container.querySelector('[data-animated-grid]')
      : document.querySelector('[data-animated-grid]');

    if (!grid) return;

    if (activeGrid && activeGrid !== grid) {
      activeGrid.style.setProperty('--spotlight-opacity', '0');
    }
    activeGrid = grid;

    const rect = (container || grid).getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    grid.style.setProperty('--spotlight-x', `${x}px`);
    grid.style.setProperty('--spotlight-y', `${y}px`);
    grid.style.setProperty('--spotlight-opacity', '1');

    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      grid.style.setProperty('--spotlight-opacity', '0');
    }, 1800);
  }

  function onPointerLeave() {
    clearTimeout(idleTimer);
    if (activeGrid) {
      activeGrid.style.setProperty('--spotlight-opacity', '0');
      activeGrid = null;
    }
  }

  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave, { passive: true });

  return function cleanupSpotlight() {
    clearTimeout(idleTimer);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerleave', onPointerLeave);
  };
}
