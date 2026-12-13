const ACCEL = 'cubic-bezier(.3333333333,0,.6666666667,.3333333333)';
const DECEL = 'cubic-bezier(.3333333333,.6666666667,.6666666667,1)';
const BOUNCES = [[4.5, 200], [1.5, 115], [0.42, 65]];
let stopCurrent;

function animateDoors(root, direction, travel, animations) {
  const duration = travel + BOUNCES.reduce((sum, [, ms]) => sum + ms, 0);
  for (const side of ['old', 'new']) {
    // Both surfaces follow the same edge, exactly one viewport apart.
    const origin = side === 'old' ? -100 : 0;
    const frame = (ms, edge, easing = 'linear') => ({
      offset: ms / duration, easing,
      transform: `translateX(${direction * (origin + edge)}%)`,
    });
    let time = travel;
    const frames = [frame(0, 100, ACCEL)];
    for (const [height, ms] of BOUNCES) {
      frames.push(frame(time, 0, DECEL), frame(time + ms / 2, height, ACCEL));
      time += ms;
    }
    frames.push(frame(duration, 0));
    const animation = root.animate(frames, {
      duration, fill: 'both', pseudoElement: `::view-transition-${side}(root)`,
    });
    animations.push(animation);
    animation.finished.catch(() => {}); // Cancellation is handled by the pair below.
  }
}

export function slideDoor(entering, commit, impact) {
  stopCurrent?.();
  const doc = globalThis.document;
  const root = doc?.documentElement;
  if (!doc?.startViewTransition || !root?.animate || !root.classList?.add ||
      !root.classList.remove || !globalThis.requestAnimationFrame ||
      !globalThis.cancelAnimationFrame ||
      globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    commit();
    impact();
    return;
  }

  const travel = globalThis.matchMedia?.('(max-width: 720px)').matches ? 420 : 520;
  const animations = [];
  let transition, raf, committed = false, impacted = false;
  const current = () => stopCurrent === stop;
  function update() {
    if (!current() || committed) return;
    committed = true;
    commit();
  }
  function hit() {
    if (!current() || impacted) return;
    impacted = true;
    impact();
  }
  function stop() {
    if (!current()) return;
    stopCurrent = undefined;
    if (raf != null) globalThis.cancelAnimationFrame(raf);
    for (const animation of animations) animation.cancel();
    transition?.skipTransition?.();
    root.classList.remove('door-moving');
  }
  function finish() {
    if (!current()) return;
    try {
      update();
      hit();
    } finally {
      stop();
    }
  }
  function checkEdge() {
    if (!current()) return;
    if (animations[1].currentTime >= travel) hit();
    else raf = globalThis.requestAnimationFrame(checkEdge);
  }

  stopCurrent = stop;
  root.classList.add('door-moving');
  try {
    transition = doc.startViewTransition(update);
  } catch {
    finish();
    return;
  }
  transition.finished.then(finish, finish);
  transition.ready.then(() => {
    if (!current()) return;
    animateDoors(root, entering ? 1 : -1, travel, animations);
    raf = globalThis.requestAnimationFrame(checkEdge);
    return Promise.all(animations.map(animation => animation.finished));
  }).then(finish, finish);
}
