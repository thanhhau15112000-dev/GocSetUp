// A small car that rides the storefront's scroll progress line. It turns around when the strip scrolls back.
// Behind it runs one continuous smoke ribbon: the car emits a point every frame, the points drift backwards and
// rise while they fade, so the trail never breaks into pieces. Its thickness and drift follow the scroll speed.
const carWidth = 48;
const smokeHeight = 28;
const smokeLife = 1.3; // seconds a point stays visible
const turnThreshold = 0.5;
const maxSpeed = 80;

export function createScrollCar(track) {
  if (!track) return { setProgress() {}, addDelta() {}, destroy() {} };

  const smoke = document.createElement('canvas');
  smoke.className = 'pointer-events-none absolute bottom-0 left-0';
  smoke.style.width = '100%';
  smoke.style.height = smokeHeight + 'px';
  smoke.setAttribute('aria-hidden', 'true');
  track.append(smoke);
  const ctx = smoke.getContext('2d');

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
  let trail = []; // emitted smoke points: { x, y, t } in track pixels and seconds
  let canvasWidth = 0;
  let frame = 0;

  function room() {
    return Math.max(0, track.clientWidth - carWidth);
  }

  function place() {
    car.style.transform = 'translateX(' + progress * room() + 'px)';
  }

  // The artwork faces right. Scrolling back spins it around so the car drives in the direction it is moving.
  function face(direction) {
    if (direction === facing) return;
    facing = direction;
    image.style.transform = 'perspective(320px) rotateY(' + (direction < 0 ? 180 : 0) + 'deg)';
  }

  function sizeCanvas() {
    const width = track.clientWidth;
    if (width === canvasWidth) return;
    canvasWidth = width;
    const dpr = window.devicePixelRatio || 1;
    smoke.width = Math.round(width * dpr);
    smoke.height = Math.round(smokeHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    trail = [];
  }

  // Each point moves backwards and up with its age, plus a slow sway. Older points are fainter and wider.
  function draw(time) {
    ctx.clearRect(0, 0, canvasWidth, smokeHeight);
    if (trail.length < 2) return;

    const ink = getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim() || '#0e0e0e';
    const drift = 10 + speed * 3;
    const rise = 7;
    const sway = 1 + speed * 0.2;
    const projectPoint = (point) => {
      const age = time - point.t;
      return {
        x: point.x - facing * drift * age + Math.sin(point.t * 8 + point.x * 0.04) * sway,
        y: point.y - rise * age + Math.sin(point.t * 6 + 1.3) * sway * 0.5,
        life: Math.max(0, 1 - age / smokeLife),
      };
    };

    ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const strength = 0.2 + Math.min(0.45, speed / 60);
    let previous = projectPoint(trail[0]);
    for (let i = 1; i < trail.length; i++) {
      const current = projectPoint(trail[i]);
      const life = current.life;
      if (life > 0) {
        ctx.globalAlpha = Math.pow(life, 1.5) * strength;
        ctx.lineWidth = 1.2 + (1 - life) * (2 + speed * 0.1);
        ctx.beginPath();
        ctx.moveTo(previous.x, previous.y);
        ctx.lineTo(current.x, current.y);
        ctx.stroke();
      }
      previous = current;
    }
    ctx.globalAlpha = 1;
  }

  // Runs every frame: speed follows the scroll input smoothly and decays once it stops, and the car leaves one
  // new smoke point per frame at its exhaust, so the ribbon is always continuous.
  function loop(now) {
    const time = now / 1000;
    speed += (pending - speed) * 0.25;
    speed = Math.min(maxSpeed, speed * 0.985);
    pending = 0;

    sizeCanvas();
    const carLeft = progress * room();
    trail.push({ x: carLeft + (facing > 0 ? 6 : carWidth - 6), y: smokeHeight - 6, t: time });
    while (trail.length && time - trail[0].t > smokeLife) trail.shift();
    draw(time);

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
      smoke.remove();
    },
  };
}
