const secondInMs = 1000;

const pad = (value) => String(value).padStart(2, '0');

// Pure: "2 ngày 04:12:09" while at least a day is left, "04:12:09" afterwards, null once the time has passed.
export function formatRemaining(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return null;

  const totalSeconds = Math.ceil(ms / secondInMs);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const clock = pad(hours) + ':' + pad(minutes) + ':' + pad(seconds);
  return days > 0 ? days + ' ngày ' + clock : clock;
}

// Ticks every [data-countdown-end] element once per second. The end time comes from the server (sale.endsAt);
// the comparison uses the visitor's clock, so a wrong device clock shifts the countdown, not the price.
export function initializeCountdown() {
  const timers = [...document.querySelectorAll('[data-countdown-end]')];
  if (timers.length === 0) return;

  let interval = 0;

  function tick() {
    let anyRunning = false;
    timers.forEach((timer) => {
      const text = formatRemaining(Date.parse(timer.dataset.countdownEnd) - Date.now());
      const label = timer.parentElement?.querySelector('[data-countdown-label]');
      if (text === null) {
        timer.textContent = '';
        if (label) label.textContent = 'Đã hết khuyến mãi';
        return;
      }
      anyRunning = true;
      timer.textContent = text;
    });
    if (!anyRunning) clearInterval(interval);
  }

  tick();
  interval = setInterval(tick, secondInMs);
  return function cleanupCountdown() {
    clearInterval(interval);
  };
}
