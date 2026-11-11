// A small car that rides the storefront's scroll progress line. It turns around when the strip scrolls back.
const carWidth = 60;
const turnThreshold = 0.5;

export function createScrollCar(track) {
  if (!track) return { setProgress() {}, addDelta() {}, destroy() {} };

  const car = document.createElement('span');
  car.className = 'pointer-events-none absolute bottom-0 left-0 block w-15';
  car.setAttribute('aria-hidden', 'true');
  car.innerHTML = '<img src="/assets/images/mustang-gt500.svg" alt="" class="block h-auto w-full" draggable="false" />';
  track.append(car);
  const image = car.querySelector('img');
  // A quick 3D turn: the artwork spins around its vertical axis, with a small overshoot so the turn snaps.
  image.style.transform = 'perspective(320px) rotateY(0deg)';
  image.style.transition = 'transform 200ms cubic-bezier(0.2, 0.9, 0.3, 1.15)';
  // A soft grey shadow keeps the dark parts of the car readable on a dark background.
  image.style.filter = 'drop-shadow(0 0 4px rgb(160 160 160 / 0.5))';

  let progress = 0;
  let facing = 1;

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

  return {
    setProgress(value) {
      progress = Math.min(1, Math.max(0, value));
      place();
    },
    addDelta(delta) {
      if (delta > turnThreshold) face(1);
      else if (delta < -turnThreshold) face(-1);
    },
    destroy() {
      car.remove();
    },
  };
}
