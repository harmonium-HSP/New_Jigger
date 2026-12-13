const WHEEL_DISTANCE = 210;
const WHEEL_GAP = 320;
const PULL_DISTANCE = 70;
const MOMENTUM_MS = 900;
const EPSILON = 1;

export function installRulesResistance({panel, edge, back}) {
  let pressure = 0;
  let lastWheel = 0;
  let touch = null;
  let guardUntil = 0;
  let returningUntil = 0;

  // Call before programmatic navigation, including Escape and direct entry.
  function reset() {
    pressure = 0;
    touch = null;
    guardUntil = returningUntil = 0;
  }

  function leave() {
    reset();
    returningUntil = performance.now() + WHEEL_GAP;
    back();
  }

  function align(bottom) {
    window.scrollTo({top: Math.ceil(window.scrollY + bottom), behavior: 'instant'});
  }

  // A native fling may cross the edge after touchend or a non-cancelable wheel.
  function guardScroll() {
    if (!guardUntil) return;
    if (performance.now() > guardUntil || !panel.getClientRects().length) return reset();
    const bottom = edge();
    if (bottom > EPSILON) {
      guardUntil = 0;
      align(bottom);
    }
  }

  function wheel(event) {
    if (event.defaultPrevented || event.ctrlKey || event.deltaY >= 0 ||
        Math.abs(event.deltaX) > -event.deltaY) return reset();
    const now = performance.now();
    const bottom = edge();
    if (bottom > EPSILON) return reset();
    if (now < returningUntil) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    touch = null;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    const excess = -event.deltaY * unit + Math.min(0, bottom);
    guardUntil = now + WHEEL_GAP;
    if (excess <= 0) {
      pressure = 0;
      return;
    }
    if (event.cancelable) event.preventDefault();
    if (bottom < -EPSILON) align(bottom);
    pressure = (now - lastWheel <= WHEEL_GAP ? pressure : 0) + excess;
    lastWheel = now;
    if (pressure >= WHEEL_DISTANCE) leave();
  }

  function start(event) {
    reset();
    if (event.touches.length !== 1 || event.defaultPrevented) return;
    const bottom = edge();
    if (bottom > EPSILON) return;
    const {clientX: x, clientY: y} = event.touches[0];
    touch = {x, y, depth: Math.max(0, -bottom)};
  }

  function move(event) {
    if (!touch) return;
    if (event.touches.length !== 1 || event.defaultPrevented) return reset();
    const {clientX, clientY} = event.touches[0];
    const dy = clientY - touch.y;
    if (dy <= 0 || Math.abs(clientX - touch.x) > dy) return reset();
    guardUntil = performance.now() + MOMENTUM_MS;
    const pull = dy - touch.depth;
    if (pull <= 0) return;
    if (event.cancelable) event.preventDefault();
    const bottom = edge();
    if (Math.abs(bottom) > EPSILON) align(bottom);
    if (pull >= PULL_DISTANCE) leave();
  }

  panel.addEventListener('wheel', wheel, {passive: false});
  panel.addEventListener('touchstart', start, {passive: true});
  panel.addEventListener('touchmove', move, {passive: false});
  panel.addEventListener('touchend', () => { touch = null; }, {passive: true});
  panel.addEventListener('touchcancel', reset, {passive: true});
  window.addEventListener('scroll', guardScroll, {passive: true});
  window.addEventListener('keydown', reset, {capture: true, passive: true});
  window.addEventListener('pointerdown', reset, {capture: true, passive: true});
  return reset;
}
