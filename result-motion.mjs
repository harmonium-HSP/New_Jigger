const noop = () => {};
const easeOut = p => 1 - (1 - p) ** 3;

// Prime before paint. Completion and interruption share the same final frame.
function onEntry(target, tracks) {
  if (!tracks.length) return noop;
  let frame;
  let start;
  let pending = tracks;
  const observer = new IntersectionObserver(entries => {
    if (!pending.length || start !== undefined || target.closest('[hidden]')) return;
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    start = performance.now();
    frame = requestAnimationFrame(tick);
  });

  function tick(now) {
    const elapsed = now - start;
    pending = pending.filter(({ delay, duration, draw }) => {
      if (elapsed <= delay) return true;
      const progress = Math.min(1, (elapsed - delay) / duration);
      draw(progress);
      return progress < 1;
    });
    if (pending.length) frame = requestAnimationFrame(tick);
  }

  for (const track of tracks) track.draw(0);
  observer.observe(target);
  return () => {
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    for (const track of pending) track.draw(1);
    pending = [];
  };
}

function pie(stage) {
  const key = 'maskImage' in stage.style ? 'maskImage' : 'webkitMaskImage';
  return [{ delay: 0, duration: 950, draw(p) {
    stage.style[key] = p === 1 ? '' : `conic-gradient(from 0deg at center, #000 ${360 * p}deg, transparent 0deg)`;
  } }];
}

function stagger(index, count, gap, limit) {
  return index * Math.min(gap, limit / Math.max(1, count - 1));
}

function merchants(list) {
  const grouped = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return Array.from(list.querySelectorAll('.merchant-row')).map((row, i, rows) => {
    const name = row.querySelector('.merchant-row-name');
    const amount = row.querySelector('.merchant-row-amt');
    const original = amount.textContent;
    const cents = Math.round(Number(original.replace(/[\u00a5\uffe5,\s]/gu, '')) * 100);
    return { delay: stagger(i, rows.length, 85, 720), duration: 540, draw(p) {
      const progress = easeOut(p);
      name.style.clipPath = p === 1 ? '' : `inset(0 ${100 * (1 - progress)}% 0 0)`;
      if (!Number.isSafeInteger(cents)) return;
      const value = Math.round(cents * progress) / 100;
      const digits = original.includes(',') ? grouped.format(value) : value.toFixed(2);
      const text = p === 1 ? original : `\u00a5${digits}`;
      if (amount.textContent !== text) amount.textContent = text;
    } };
  });
}

function trend(plot) {
  return Array.from(plot.querySelectorAll('.trend-bar')).map((bar, i, bars) => ({
    delay: stagger(i, bars.length, 24, 360), duration: 570,
    draw(p) {
      bar.style.clipPath = p === 1 ? '' : `inset(${100 * (1 - easeOut(p))}% 0 0)`;
    },
  }));
}

function flowTracks(flow) {
  const tracks = [];
  let delay = 0;
  for (const step of flow.children) {
    if (!step.matches('.cartoon-arrow')) {
      const duration = 175;
      tracks.push({ delay, duration, draw(p) {
        // Independent translate leaves the photo's CSS rotation intact.
        step.style.translate = p === 1 ? '' : `0 ${8 * (1 - easeOut(p))}px`;
        step.style.opacity = p === 1 ? '' : String(easeOut(p));
      } });
      delay += duration;
      continue;
    }
    for (const path of step.querySelectorAll('.ca-shaft, .ca-head')) {
      const length = path.getTotalLength();
      const duration = path.matches('.ca-shaft') ? 135 : 70;
      tracks.push({ delay, duration, draw(p) {
        path.style.opacity = p === 0 ? '0' : '';
        path.style.strokeDasharray = p === 1 ? '' : String(length);
        path.style.strokeDashoffset = p === 1 ? '' : String(length * (1 - p));
      } });
      delay += duration;
    }
  }
  return tracks;
}

function watchUsage(panel, reduced) {
  let stops = [];
  function reset() {
    stops.forEach(stop => stop());
    stops = [];
  }
  function sync() {
    reset();
    if (panel.hidden || reduced?.matches) return;
    stops = Array.from(panel.querySelectorAll('.bili-flow, .step-strip'),
      flow => onEntry(flow, flowTracks(flow)));
  }
  const visibility = new MutationObserver(sync);
  visibility.observe(panel, { attributeFilter: ['hidden'] });
  sync();
  return () => {
    visibility.disconnect();
    reset();
  };
}

export function initResultMotion(results) {
  if (!results || typeof IntersectionObserver !== 'function' || typeof MutationObserver !== 'function'
      || typeof requestAnimationFrame !== 'function') return noop;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let stops = [];
  function clear() {
    stops.forEach(stop => stop());
    stops = [];
  }
  function rebuild() {
    clear();
    if (reduced?.matches) return;
    for (const [selector, tracks] of [['.pie-stage', pie], ['.merchant-list', merchants], ['.trend-bars', trend]]) {
      for (const target of results.querySelectorAll(selector)) stops.push(onEntry(target, tracks(target)));
    }
    for (const panel of results.querySelectorAll('.guide-panel-usage')) stops.push(watchUsage(panel, reduced));
  }
  // renderResult replaces direct children. Nested amount and table changes are not new bills.
  const bills = new MutationObserver(rebuild);
  bills.observe(results, { childList: true });
  reduced?.addEventListener?.('change', clear);
  rebuild();
  return () => {
    bills.disconnect();
    reduced?.removeEventListener?.('change', clear);
    clear();
  };
}
