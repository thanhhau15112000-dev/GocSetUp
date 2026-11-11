// A small car that rides the storefront's scroll progress line. It turns around when the strip scrolls back,
// and leaves a continuous trail of smoke whose density follows how fast the strip scrolls.
const carWidth = 48;
const maxSpeed = 80;
const turnThreshold = 0.5;

export function createScrollCar(track) {
  if (!track) return { setProgress() {}, addDelta() {}, destroy() {} };

  const car = document.createElement('span');
  car.className = 'pointer-events-none absolute bottom-0 left-0 block w-12';
  car.setAttribute('aria-hidden', 'true');
  car.innerHTML = '<img src="/assets/images/mustang-gt500.png" alt="" class="block h-auto w-full" draggable="false" />';
  track.append(car);
  const image = car.querySelector('img');
  // A quick 3D turn: the artwork spins around its vertical axis, with a small overshoot so the turn snaps.
  image.style.transform = 'perspective(320px) rotateY(0deg)';
  image.style.transition = 'transform 200ms cubic-bezier(0.2, 0.9, 0.3, 1.15)';

  const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let progress = 0;
  let facing = 1;
  let speed = 0; // smoothed scroll speed in px per frame
  let pending = 0; // scroll distance received since the last frame
  let budget = 0; // fractional smoke puffs owed; emitted one by one so the trail never bunches up
  let frame = 0;
  let last = 0;

  function place() {
    const room = Math.max(0, track.clientWidth - carWidth);
    car.style.transform = 'translateX(' + progress * room + 'px)';
  }

  // The artwork faces right. Scrolling back spins it around so the car drives in the direction it is moving.
  function face(direction) {
    if (direction === facing) return;
    facing = direction;
    image.style.transform = 'perspective(320px) rotateY(' + (direction < 0 ? 180 : 0) + 'deg)';
  }

  // Smoke is drawn as thin curling streaks that trail out of the exhaust and fade, not round puffs.
  // It comes from the rear of the car: the left side while facing right, the right side while facing left.
  function emit() {
    const width = 16 + Math.min(34, speed * 0.6) + Math.random() * 6;
    const height = 8 + Math.random() * 4;
    const carLeft = progress * Math.max(0, track.clientWidth - carWidth);
    const rearX = facing > 0 ? 2 : carWidth - 2;
    const left = facing > 0 ? carLeft + rearX - width : carLeft + rearX;
    const mid = height / 2;
    const bend = (Math.random() - 0.5) * height * 1.2;
    const path = 'M0 ' + mid + ' C ' + width * 0.3 + ' ' + (mid + bend) + ', ' + width * 0.6 + ' ' + (mid - bend) + ', ' + width + ' ' + (mid + bend * 0.4);
    const opacity = 0.25 + Math.min(0.45, speed / 70);
    const drift = 10 + speed * 0.4 + Math.random() * 8;
    const rise = 4 + Math.random() * 8;

    const wisp = document.createElement('span');
    wisp.className = 'pointer-events-none absolute';
    wisp.style.cssText = 'left:' + left + 'px;bottom:3px;width:' + width + 'px;height:' + height + 'px;color:var(--color-ink);filter:blur(0.6px);';
    wisp.innerHTML = '<svg width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '" overflow="visible"><path d="' + path + '" fill="none" stroke="currentColor" stroke-width="' + (1.4 + Math.random() * 1.2).toFixed(2) + '" stroke-linecap="round"/></svg>';
    track.append(wisp);
    const animation = wisp.animate([
      { transform: 'translate(0, 0) scaleX(0.6)', opacity },
      { transform: 'translate(' + -facing * drift + 'px, ' + -rise + 'px) scaleX(1.25)', opacity: 0 },
    ], { duration: 900 + Math.random() * 400, easing: 'ease-out' });
    animation.onfinish = () => wisp.remove();
  }

  // Runs every frame: speed follows the scroll input smoothly and decays once it stops, and smoke is emitted
  // at a rate tied to speed, so the trail stays continuous instead of arriving in bursts.
  function loop(now) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    speed += (pending - speed) * 0.25;
    speed = Math.min(maxSpeed, speed * 0.985);
    pending = 0;
    budget += (2.5 + speed * 0.45) * dt;
    while (budget >= 1) {
      budget -= 1;
      emit();
    }
    frame = requestAnimationFrame(loop);
  }
  if (animate) frame = requestAnimationFrame(loop);

  return {
    setProgress(value) {
      progress = Math.min(1, Math.max(0, value));
      place();
    },
    addDelta(delta) {
      if (delta > turnThreshold) face(1);
      else if (delta < -turnThreshold) face(-1);
      pending += Math.abs(delta);
    },
    destroy() {
      cancelAnimationFrame(frame);
      car.remove();
    },
  };
}
