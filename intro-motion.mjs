const STEP = 500;
const LINE_DELAY = 140;
const TOTAL = 1200;
const STILL = { play() {}, finish() {} };

// Measure the final digits in place without duplicating selectable text.
function counter(node, start, end) {
  const text = node.textContent;
  const match = /-?\d+(?:\.\d+)?/.exec(text);
  if (!match) return null;
  const [digits] = match;
  const decimals = digits.includes('.') ? 2 : 0;
  const units = Math.round(Number(digits) * 10 ** decimals);
  if (!Number.isSafeInteger(units) || !units) return null;

  const originalLabel = node.getAttribute('aria-label');
  const live = document.createElement('span');
  live.style.display = 'inline-block';
  live.style.fontVariantNumeric = 'tabular-nums';
  live.style.textAlign = 'right';
  live.textContent = digits;
  live.setAttribute('aria-hidden', 'true');
  node.setAttribute('aria-label', text);
  node.replaceChildren(text.slice(0, match.index), live, text.slice(match.index + digits.length));
  const width = live.getBoundingClientRect().width;
  if (width > 0) live.style.width = width + 'px';

  return time => {
    if (live.parentNode !== node) return;
    if (time >= end) {
      node.textContent = text;
      if (originalLabel === null) node.removeAttribute('aria-label');
      else node.setAttribute('aria-label', originalLabel);
      return;
    }
    const t = Math.max(0, (time - start) / (end - start));
    const value = Math.trunc(units * (1 - (1 - t) ** 3));
    const label = (value / 10 ** decimals).toFixed(decimals);
    if (live.textContent !== label) live.textContent = label;
  };
}

function reveal(node, delay, title = false) {
  const from = { opacity: 0, translate: title ? '0 20px' : '0 8px' };
  if (title) from.filter = 'blur(6px)';
  const animation = node.animate([from, {}], {
    delay, duration: title ? 550 : 250, fill: 'backwards', easing: 'cubic-bezier(.22,1,.36,1)',
  });
  animation.pause();
  animation.currentTime = 0;
  return animation;
}

function prepare(row, lines, offset, breakdown = null) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !Element.prototype.animate) return STILL;
  const buttons = [...row?.querySelectorAll('button:not([hidden])') ?? []]
    .filter(button => getComputedStyle(button).display !== 'none');
  if (buttons.includes(document.activeElement)) return STILL;

  const events = new AbortController();
  const animations = lines.map((line, i) => reveal(line, i * LINE_DELAY, true));
  const counters = lines.map((line, i) => counter(line.querySelector('.jh-number') ?? line, i * LINE_DELAY, TOTAL)).filter(Boolean);
  if (breakdown && !breakdown.hidden) {
    const delay = lines.length * LINE_DELAY;
    animations.push(reveal(breakdown, delay));
    for (const label of breakdown.querySelectorAll('.jh-number')) {
      const update = counter(label, delay, TOTAL);
      if (update) counters.push(update);
    }
  }
  const stop = Math.max(lines.length ? TOTAL : 0, offset + buttons.length * STEP);
  let frame;
  let origin;

  buttons.forEach((button, i) => {
    const delay = offset + i * STEP;
    animations.push(reveal(button, delay));
    const sep = button.previousElementSibling;
    if (i && sep?.matches('.hero-sep:not([hidden]), .jinge-sep:not([hidden])')) {
      animations.push(reveal(sep, offset));
    }
    if (button.id === 'jinge-go-unclear') {
      for (const label of button.querySelectorAll('.hero-link-base, .hero-link-fx')) {
        const update = counter(label, delay, delay + STEP);
        if (update) counters.push(update);
      }
    }
  });
  buttons.forEach(button => {
    for (const type of ['pointermove', 'pointerdown', 'focus', 'click']) {
      button.addEventListener(type, finish, { signal: events.signal });
    }
  });
  reduced.addEventListener('change', finish, { signal: events.signal });
  counters.forEach(update => update(0));

  function finish() {
    if (events.signal.aborted) return;
    events.abort();
    cancelAnimationFrame(frame);
    animations.forEach(animation => animation.cancel());
    counters.forEach(update => update(stop));
    buttons.forEach(button => button.classList.remove('is-intro-lit'));
  }

  function tick(now) {
    const elapsed = Math.max(0, now - origin);
    if (elapsed >= stop) return finish();
    counters.forEach(update => update(elapsed));
    buttons.forEach((button, i) => {
      const age = elapsed - offset - i * STEP;
      button.classList.toggle('is-intro-lit', age >= 100 && age < STEP);
    });
    frame = requestAnimationFrame(tick);
  }

  function play() {
    if (origin !== undefined || events.signal.aborted) return;
    origin = performance.now();
    animations.forEach(animation => animation.play());
    frame = requestAnimationFrame(tick);
  }
  return { play, finish };
}

export function prepareHeroLinks() {
  return prepare(document.querySelector('.hero-actions'), [], 0);
}

export function prepareOverview(result) {
  const title = document.getElementById('jinge-headline');
  const row = document.getElementById(result ? 'jinge-sub-filled' : 'jinge-sub-empty');
  const lines = [...title?.querySelectorAll('.jh-clause') ?? []];
  return prepare(row, title && !lines.length ? [title] : lines, 690, document.getElementById('jh-breakdown'));
}
