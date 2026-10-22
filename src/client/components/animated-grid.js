// Spotlight Hover Reveal Grid & Random Twinkling Points
export function renderAnimatedGrid({ id = 'grid-pattern' } = {}) {
  const points = [
    { col: 2, row: 3, delay: 0.2, dur: 4.1 },
    { col: 5, row: 2, delay: 1.5, dur: 3.8 },
    { col: 8, row: 4, delay: 2.8, dur: 4.5 },
    { col: 12, row: 3, delay: 0.9, dur: 3.5 },
    { col: 15, row: 2, delay: 3.2, dur: 4.2 },
    { col: 19, row: 5, delay: 1.8, dur: 4.8 },
    { col: 3, row: 7, delay: 2.4, dur: 3.9 },
    { col: 6, row: 6, delay: 0.4, dur: 4.3 },
    { col: 10, row: 8, delay: 3.6, dur: 3.7 },
    { col: 14, row: 7, delay: 1.1, dur: 4.6 },
    { col: 17, row: 9, delay: 2.7, dur: 4.0 },
    { col: 21, row: 8, delay: 0.7, dur: 3.6 },
    { col: 1, row: 11, delay: 3.9, dur: 4.4 },
    { col: 4, row: 12, delay: 1.3, dur: 3.8 },
    { col: 7, row: 10, delay: 2.1, dur: 4.1 },
    { col: 11, row: 12, delay: 0.5, dur: 4.7 },
    { col: 16, row: 11, delay: 3.4, dur: 3.5 },
    { col: 20, row: 13, delay: 1.9, dur: 4.2 },
    { col: 2, row: 15, delay: 2.6, dur: 4.0 },
    { col: 5, row: 16, delay: 0.8, dur: 4.5 },
    { col: 9, row: 14, delay: 3.1, dur: 3.9 },
    { col: 13, row: 16, delay: 1.6, dur: 4.3 },
    { col: 18, row: 15, delay: 2.9, dur: 3.7 },
    { col: 22, row: 16, delay: 0.3, dur: 4.6 },
    { col: 4, row: 18, delay: 3.7, dur: 4.1 },
    { col: 8, row: 19, delay: 1.4, dur: 3.6 },
    { col: 12, row: 18, delay: 2.3, dur: 4.4 },
    { col: 15, row: 19, delay: 0.6, dur: 4.0 },
    { col: 19, row: 18, delay: 3.3, dur: 4.8 },
  ];

  const pointCircles = points
    .map(
      (pt) =>
        '<circle cx="' + (pt.col * 40) + '" cy="' + (pt.row * 40) + '" r="1.8" class="grid-point" style="animation-delay:' + pt.delay + 's;animation-duration:' + pt.dur + 's" />'
    )
    .join('');

  return (
    '<div class="pointer-events-none absolute inset-0 z-0 overflow-hidden" data-animated-grid aria-hidden="true">' +
    // Layer 1: Spotlight Grid Lines (reveals only around cursor)
    '<div class="spotlight-grid-lines">' +
    '<svg class="absolute inset-0 h-full w-full stroke-ink/[0.14] dark:stroke-ink/[0.22] [stroke-dasharray:3_3]" aria-hidden="true">' +
    '<defs>' +
    '<pattern id="' + id + '" width="40" height="40" patternUnits="userSpaceOnUse" x="-1" y="-1">' +
    '<path d="M.5 40V.5H40" fill="none" stroke-width="1" />' +
    '</pattern>' +
    '</defs>' +
    '<rect width="100%" height="100%" fill="url(#' + id + ')" />' +
    '</svg>' +
    '</div>' +
    // Layer 2: Subtle Random Twinkling Points
    '<svg class="absolute inset-0 h-full w-full overflow-hidden" aria-hidden="true">' +
    pointCircles +
    '</svg>' +
    '</div>'
  );
}
