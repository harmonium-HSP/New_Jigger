import { utils, write } from './vendor/xlsx.mjs';

const columns = ['判断','交易时间','交易类型','交易对方','商品','金额','支付方式','当前状态','交易单号','商户单号','品类','加重标记','对上的词'];
const displayColumns = ['交易时间','交易对方','商品','支付方式','金额'];

// 10 色复古版画油墨闭合色环：朱砂红起首 → 暖色过渡 → 中部冷色强对比 → 梅子/胭脂柔和回扣朱砂红
const chartPalette = [
  '#B83226', // 朱砂红
  '#D45B2A', // 柿橘
  '#C27B14', // 琥珀金
  '#648E34', // 苔绿
  '#1D8372', // 孔雀翠
  '#1E5E8F', // 普鲁士蓝
  '#3B4D9B', // 靛青
  '#6E3E8C', // 葡萄紫
  '#9E356A', // 梅子绛
  '#B5314B', // 胭脂红
];

const SVG_NS = 'http://www.w3.org/2000/svg';
const ODOMETER_SLOT_EM = 1.15;
const ODOMETER_VIEW_EM = 1.68;

const money = value => Number(value ?? 0).toFixed(2);
const levelLabels = { all: '全部', priority: '重点核对', general: '一般核对' };
const levelOf = row => row.判断 === '高度疑似' ? 'priority' : 'general';
const values = row => columns.map(key => {
  if (key === '金额') return money(row[key]);
  if (key === '判断' && ['高度疑似', '待核对'].includes(row.判断)) return levelLabels[levelOf(row)];
  return Array.isArray(row[key]) ? row[key].join('、') : String(row[key] ?? '');
});
const platformDisplayName = name => (name === 'B站' ? 'BiliBili' : name);
const platformGuideId = name => `wb-guide-platform-${platformDisplayName(name)}`;

function platformRowCents(row) {
  if (Number.isFinite(Number(row?.金额))) return Math.round(Number(row.金额) * 100);
  const raw = String(row?.['金额(元)'] ?? '').replace(/^[￥¥,\s]+|,/gu, '').trim();
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function svgEl(tag, attrs = {}) {
  if (typeof document.createElementNS !== 'function') return node('span');
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function setStyle(el, prop, value) {
  if (el?.style) el.style[prop] = value;
}

function setVar(el, prop, value) {
  if (el?.style?.setProperty) el.style.setProperty(prop, value);
}

function toggleClass(el, name, active) {
  if (el?.classList) {
    el.classList.toggle(name, Boolean(active));
  } else if (el) {
    const list = new Set(String(el.className || '').split(/\s+/).filter(Boolean));
    if (active) list.add(name);
    else list.delete(name);
    el.className = [...list].join(' ');
  }
}

function reducedMotion() {
  try {
    return Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function csvCell(value) {
  const safe = /^[\s\uFEFF]*[=+@\-＝＋－＠]|^[\r\n\t]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"','""')}"`;
}

export function evidenceRows(result) {
  return [...result.groups.flatMap(g => g.rows), ...result.refunds];
}

export function evidenceCsv(rows) {
  return [columns, ...rows.map(values)].map(line => line.map(csvCell).join(',')).join('\r\n');
}

export function evidenceWorkbook(rows) {
  const sheet = utils.aoa_to_sheet([columns,...rows.map(row => values(row).map((value,index) =>
    columns[index] === '金额' ? row.金额 : String(value ?? '')))]);
  sheet['!cols'] = columns.map(key => ({wch: key.endsWith('单号')
    ? rows.reduce((width,row) => Math.max(width,(row[key]?.length ?? 0) + 3), 24)
    : key === '交易时间' ? 22 : 16}));
  for (let i = 0; i < rows.length; i++) sheet[`F${i + 2}`].z = '0.00';
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook,sheet,'证据清单');
  return write(workbook,{type:'array',bookType:'xlsx'});
}

function parseTimeParts(text) {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})/.exec(String(text || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  if (hour > 23 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const pad = n => String(n).padStart(2, '0');
  return {
    year,
    month,
    day,
    dateKey: `${year}-${pad(month)}-${pad(day)}`,
    shortDate: `${pad(month)}-${pad(day)}`,
  };
}

function merchantName(row) {
  const raw = String(row?.交易对方 ?? '').trim();
  return raw || '未标注商户';
}

function centsOf(row) {
  const n = Number(row?.金额);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function buildMerchantStats(rows) {
  const map = new Map();
  let totalCents = 0;
  for (const row of rows) {
    const name = merchantName(row);
    const cents = centsOf(row);
    totalCents += cents;
    const item = map.get(name) || { name, cents: 0, count: 0, isPlatform: Boolean(row?._isPlatform) };
    item.cents += cents;
    item.count += 1;
    if (row?._isPlatform) item.isPlatform = true;
    map.set(name, item);
  }
  const items = [...map.values()]
    .sort((a, b) => b.cents - a.cents || b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    .map((item, idx) => ({
      ...item,
      amount: item.cents / 100,
      share: totalCents > 0 ? item.cents / totalCents : 0,
      color: chartPalette[idx % chartPalette.length],
    }));
  return { items, totalCents, totalAmount: totalCents / 100, totalCount: rows.length };
}

function buildTimeStats(rows) {
  const byDay = new Map();
  for (const row of rows) {
    const parts = parseTimeParts(row.交易时间);
    const cents = centsOf(row);
    if (!parts) continue;
    const slot = byDay.get(parts.dateKey) || {
      dateKey: parts.dateKey,
      shortDate: parts.shortDate,
      month: parts.month,
      day: parts.day,
      cents: 0,
      count: 0,
    };
    slot.cents += cents;
    slot.count += 1;
    byDay.set(parts.dateKey, slot);
  }

  const days = [...byDay.values()]
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map(d => ({ ...d, amount: d.cents / 100 }));
  const maxDayCents = days.reduce((max, d) => Math.max(max, d.cents), 0);
  return { days, maxDayCents };
}

/* ==========================================================================
   可变力度回弹数字滚轮（参考 obsidian-time-note/src/lap-entry-ui.ts Odometer）
   ========================================================================== */
function odometerOffsetEm(index) {
  return (ODOMETER_VIEW_EM - ODOMETER_SLOT_EM) / 2 - index * ODOMETER_SLOT_EM;
}

function odometerMotion(steps) {
  const count = Math.max(0, Math.trunc(steps));
  if (count === 0) return { durationMs: 0, overshootEm: 0 };
  let overshootEm = 0.07;
  if (count >= 10) overshootEm = 0.31;
  else if (count >= 3) overshootEm = 0.17;
  return {
    durationMs: Math.min(820, 300 + 13 * (count - 1)),
    overshootEm,
  };
}

class OdometerUnit {
  constructor(parent, base, value, padLen = 1, offsetVal = 0) {
    this.base = base;
    this.offsetVal = offsetVal;
    this.padLen = padLen;
    this.current = value;
    this.lastValues = [];
    this.animation = null;
    this.root = node('span', undefined, 'odo-unit');
    this.strip = node('span', undefined, 'odo-strip');
    this.root.append(this.strip);
    parent.append(this.root);
    this.renderSlots([this.prevVal(value), value, this.nextVal(value)], true);
  }

  wrap(v) {
    const shifted = v - this.offsetVal;
    return (((shifted % this.base) + this.base) % this.base) + this.offsetVal;
  }

  prevVal(v) {
    return this.wrap(v - 1);
  }

  nextVal(v) {
    return this.wrap(v + 1);
  }

  fmt(v) {
    return String(v).padStart(this.padLen, '0');
  }

  setImmediate(value) {
    this.stopAnimation();
    this.current = this.wrap(value);
    this.settle();
  }

  rollTo(nextRaw, direction, forcedSteps = null) {
    const next = this.wrap(nextRaw);
    const prev = this.current;
    if (next === prev && !forcedSteps) {
      if (this.animation === null) this.settle();
      return;
    }
    this.current = next;
    const liveOffset = this.currentOffsetEm();
    this.stopAnimation();

    const dir = direction === 'down' ? 'down' : 'up';
    const rawDiff = dir === 'up'
      ? (next - prev + this.base) % this.base
      : (prev - next + this.base) % this.base;
    const steps = forcedSteps !== null ? Math.max(rawDiff, Math.min(20, forcedSteps)) : rawDiff;

    if (steps === 0 || reducedMotion() || typeof this.strip.animate !== 'function') {
      this.settle();
      return;
    }

    const anchor = liveOffset === null ? prev : (this.valueAtOffset(liveOffset) ?? prev);
    const baseTravel = dir === 'up'
      ? (next - anchor + this.base) % this.base
      : (anchor - next + this.base) % this.base;
    const extraTurns = steps > this.base ? Math.floor((steps - 1) / this.base) * this.base : 0;
    const travel = Math.min(20, baseTravel + extraTurns);
    if (travel === 0) {
      this.settle();
      return;
    }

    const motion = odometerMotion(travel);
    const startIndex = dir === 'up' ? 1 : travel + 1;
    const endIndex = dir === 'up' ? travel + 1 : 1;
    const vals = [];
    if (dir === 'up') {
      for (let i = -1; i <= travel + 1; i++) vals.push(this.wrap(anchor + i));
    } else {
      for (let i = travel + 1; i >= -1; i--) vals.push(this.wrap(anchor - i));
    }
    this.renderSlots(vals, false);

    const startY = odometerOffsetEm(startIndex);
    const endY = odometerOffsetEm(endIndex);
    const overshootY = endY + (dir === 'up' ? -motion.overshootEm : motion.overshootEm);
    const bounceY = endY + (dir === 'up' ? motion.overshootEm : -motion.overshootEm) * 0.16;

    setStyle(this.strip, 'transform', `translateY(${startY}em)`);
    const anim = this.strip.animate(
      [
        { transform: `translateY(${startY}em)`, offset: 0, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        { transform: `translateY(${overshootY}em)`, offset: 0.6, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' },
        { transform: `translateY(${endY}em)`, offset: 0.75, easing: 'cubic-bezier(0.33, 0, 0.67, 1)' },
        { transform: `translateY(${bounceY}em)`, offset: 0.87, easing: 'ease-in-out' },
        { transform: `translateY(${endY}em)`, offset: 1 },
      ],
      { duration: motion.durationMs, fill: 'forwards' },
    );
    anim.onfinish = () => {
      if (this.animation !== anim) return;
      this.stopAnimation();
      this.settle();
    };
    this.animation = anim;
  }

  settle() {
    setStyle(this.strip, 'transform', '');
    this.renderSlots([this.prevVal(this.current), this.current, this.nextVal(this.current)], true);
  }

  stopAnimation() {
    const anim = this.animation;
    this.animation = null;
    try { anim?.cancel?.(); } catch { /* ignore */ }
  }

  currentOffsetEm() {
    if (this.animation === null || typeof window === 'undefined' || !window.getComputedStyle) return null;
    try {
      const style = window.getComputedStyle(this.strip);
      const match = /^matrix\(([^)]+)\)$/.exec(style.transform);
      if (!match) return null;
      const translateY = Number(match[1].split(',')[5]);
      const fontSize = Number.parseFloat(style.fontSize);
      if (!Number.isFinite(translateY) || !Number.isFinite(fontSize) || fontSize <= 0) return null;
      return translateY / fontSize;
    } catch {
      return null;
    }
  }

  valueAtOffset(offsetEm) {
    if (!this.lastValues.length) return null;
    const index = Math.round((odometerOffsetEm(0) - offsetEm) / ODOMETER_SLOT_EM);
    const v = this.lastValues[index];
    return v === undefined ? null : v;
  }

  renderSlots(vals, ghostEdges) {
    this.lastValues = vals;
    const last = vals.length - 1;
    const kids = vals.map((v, idx) => {
      const ghost = ghostEdges && (idx === 0 || idx === last);
      return node('span', this.fmt(v), ghost ? 'odo-slot odo-slot-ghost' : 'odo-slot');
    });
    this.strip.replaceChildren(...kids);
  }
}

function createTimeReadout(maxCents) {
  const root = node('div', undefined, 'time-readout');
  root.setAttribute('aria-live', 'polite');

  const dateWrap = node('span', undefined, 'time-readout-date');
  const monthOdo = new OdometerUnit(dateWrap, 12, 1, 2, 1);
  dateWrap.append(node('span', '月', 'odo-sep'));
  const dayOdo = new OdometerUnit(dateWrap, 31, 1, 2, 1);
  dateWrap.append(node('span', '日', 'odo-sep'));

  const amtWrap = node('span', undefined, 'time-readout-amt');
  amtWrap.append(node('span', '¥', 'odo-currency'));

  const maxYuanStr = String(Math.max(1, Math.floor(maxCents / 100)));
  const intSlotsCount = Math.max(1, maxYuanStr.length);
  const intUnits = [];
  for (let i = 0; i < intSlotsCount; i++) {
    intUnits.push(new OdometerUnit(amtWrap, 10, 0, 1, 0));
  }
  amtWrap.append(node('span', '.', 'odo-dot'));
  const centUnits = [
    new OdometerUnit(amtWrap, 10, 0, 1, 0),
    new OdometerUnit(amtWrap, 10, 0, 1, 0),
  ];

  root.append(dateWrap, amtWrap);

  let visible = false;
  let lastDay = null;

  function show(dayObj) {
    if (!dayObj) return;
    const yuan = Math.floor(dayObj.cents / 100);
    const cents = dayObj.cents % 100;
    const yuanDigits = String(yuan).padStart(intSlotsCount, '0').split('').map(Number);
    const centDigits = [Math.floor(cents / 10), cents % 10];

    if (!visible || !lastDay) {
      monthOdo.setImmediate(dayObj.month);
      dayOdo.setImmediate(dayObj.day);
      intUnits.forEach((u, i) => u.setImmediate(yuanDigits[i]));
      centUnits.forEach((u, i) => u.setImmediate(centDigits[i]));
      visible = true;
      toggleClass(root, 'is-visible', true);
    } else if (lastDay.dateKey !== dayObj.dateKey) {
      const dateDir = dayObj.dateKey > lastDay.dateKey ? 'up' : 'down';
      const amtDir = dayObj.cents >= lastDay.cents ? 'up' : 'down';
      const yuanDiff = Math.abs(Math.floor(dayObj.cents / 100) - Math.floor(lastDay.cents / 100));

      monthOdo.rollTo(dayObj.month, dateDir);
      dayOdo.rollTo(dayObj.day, dateDir);

      // 按金额变化幅度给出不同力度的滚轮回弹：变化越大低位转动步数越强、回弹越有弹性
      intUnits.forEach((u, idx) => {
        const placePow = Math.pow(10, intSlotsCount - 1 - idx);
        const placeDelta = Math.floor(yuanDiff / placePow);
        const boost = placeDelta >= 10 ? 12 : placeDelta >= 3 ? Math.min(9, placeDelta) : null;
        u.rollTo(yuanDigits[idx], amtDir, boost);
      });
      centUnits.forEach((u, idx) => {
        const centDiff = Math.abs(dayObj.cents - lastDay.cents);
        const boost = idx === 1 && centDiff >= 500 ? 6 : null;
        u.rollTo(centDigits[idx], amtDir, boost);
      });
    }
    lastDay = dayObj;
  }

  function hide() {
    visible = false;
    lastDay = null;
    toggleClass(root, 'is-visible', false);
  }

  return { root, show, hide };
}

/* ==========================================================================
   实心饼状图（无缝拼接 + 静止极坐标防抖感应 + 外缘引线占比递增动画）
   ========================================================================== */
function buildSolidPie(merchantStats, onHover, onLeave, onSelect) {
  const wrap = node('div', undefined, 'pie-stage');
  const size = 480;
  const cx = 240;
  const cy = 240;
  const radius = 236;
  const popDist = 16;

  const svg = svgEl('svg', {
    class: 'pie-svg',
    viewBox: `0 0 ${size} ${size}`,
    role: 'img',
    'aria-label': '商户支出分布饼状图',
  });

  const slicesGroup = svgEl('g', { class: 'pie-slices' });
  const calloutGroup = svgEl('g', { class: 'pie-callout' });
  const calloutLine = svgEl('polyline', { class: 'pie-callout-line', fill: 'none' });
  const calloutDot = svgEl('circle', { class: 'pie-callout-dot', r: '3' });
  const calloutText = svgEl('text', { class: 'pie-callout-text' });
  calloutGroup.append(calloutLine, calloutDot, calloutText);

  const items = merchantStats.items;
  const sliceEntries = [];
  let cursorAngle = -Math.PI / 2;

  items.forEach((item, idx) => {
    const sweep = items.length === 1 ? Math.PI * 2 : item.share * Math.PI * 2;
    const startAngle = cursorAngle;
    const endAngle = cursorAngle + sweep;
    const midAngle = startAngle + sweep / 2;
    cursorAngle = endAngle;

    let shape;
    if (items.length === 1 || item.share >= 0.9999) {
      shape = svgEl('circle', {
        class: 'pie-slice',
        cx,
        cy,
        r: radius,
        fill: item.color,
        stroke: item.color,
      });
    } else {
      const x1 = cx + radius * Math.cos(startAngle);
      const y1 = cy + radius * Math.sin(startAngle);
      const x2 = cx + radius * Math.cos(endAngle);
      const y2 = cy + radius * Math.sin(endAngle);
      const largeArc = sweep > Math.PI ? 1 : 0;
      const d = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
      shape = svgEl('path', {
        class: 'pie-slice',
        d,
        fill: item.color,
        stroke: item.color,
      });
    }

    shape.setAttribute('tabindex', '0');
    shape.setAttribute('role', 'button');
    shape.setAttribute('aria-label', `${item.name}：¥${money(item.amount)}，占比 ${(item.share * 100).toFixed(1)}%`);

    const dx = Math.cos(midAngle) * popDist;
    const dy = Math.sin(midAngle) * popDist;

    shape.addEventListener('focus', () => onHover(idx, 'pie'));
    shape.addEventListener('blur', () => onLeave(idx));
    shape.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect(item.name);
      }
    });

    slicesGroup.append(shape);
    sliceEntries.push({
      item,
      shape,
      startNorm: startAngle + Math.PI / 2,
      endNorm: endAngle + Math.PI / 2,
      midAngle,
      dx,
      dy,
    });
  });

  svg.append(slicesGroup, calloutGroup);
  wrap.append(svg);

  let countRaf = 0;
  let activeIndex = -1;
  let pointerHoverIdx = -1;

  // 基于静止圆面的极坐标命中检测：扇区边界与圆心零空隙，且扇区凸出后不会反向移开鼠标导致抽搐
  function hitIndexAtEvent(event) {
    if (!sliceEntries.length || typeof svg.getBoundingClientRect !== 'function') return -1;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    const mx = ((event.clientX - rect.left) / rect.width) * size;
    const my = ((event.clientY - rect.top) / rect.height) * size;
    const rx = mx - cx;
    const ry = my - cy;
    const dist = Math.hypot(rx, ry);
    if (dist > radius + popDist + 2) return -1;

    // 圆心极近处保持当前或首块命中，杜绝圆心空隙闪烁
    if (dist < 1.5) {
      return pointerHoverIdx >= 0 ? pointerHoverIdx : 0;
    }

    // 归一化到 [0, 2π)，以正上方（-π/2）为 0 顺时针递增
    let theta = Math.atan2(ry, rx) + Math.PI / 2;
    if (theta < 0) theta += Math.PI * 2;

    let hit = sliceEntries.length - 1;
    for (let i = 0; i < sliceEntries.length; i++) {
      if (theta >= sliceEntries[i].startNorm && theta < sliceEntries[i].endNorm) {
        hit = i;
        break;
      }
    }

    // 外圈凸出带仅对当前已凸出的那一块生效，避免未凸出区域提前触发
    if (dist > radius + 2 && hit !== activeIndex) return -1;
    return hit;
  }

  svg.addEventListener('mousemove', event => {
    const idx = hitIndexAtEvent(event);
    if (idx === pointerHoverIdx) return;
    const prev = pointerHoverIdx;
    pointerHoverIdx = idx;
    if (idx >= 0) {
      onHover(idx, 'pie');
    } else if (prev >= 0) {
      onLeave(prev);
    }
  });

  svg.addEventListener('mouseleave', () => {
    if (pointerHoverIdx >= 0) {
      const prev = pointerHoverIdx;
      pointerHoverIdx = -1;
      onLeave(prev);
    }
  });

  svg.addEventListener('click', event => {
    const idx = hitIndexAtEvent(event);
    if (idx >= 0 && sliceEntries[idx]) {
      onSelect(sliceEntries[idx].item.name);
    }
  });

  function stopCount() {
    if (countRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(countRaf);
      countRaf = 0;
    }
  }

  function updateCallout(idx, animateNumber) {
    stopCount();
    if (idx < 0 || !sliceEntries[idx]) {
      toggleClass(calloutGroup, 'is-visible', false);
      return;
    }
    const { item, midAngle, dx, dy } = sliceEntries[idx];
    const cos = Math.cos(midAngle);
    const sin = Math.sin(midAngle);
    const rightSide = cos >= 0;

    // 起点在凸出后的扇区外缘
    const p1x = cx + dx + (radius + 3) * cos;
    const p1y = cy + dy + (radius + 3) * sin;
    const p2x = cx + dx + (radius + 20) * cos;
    const p2y = cy + dy + (radius + 20) * sin;
    const shelf = 16;
    const p3x = rightSide ? p2x + shelf : p2x - shelf;

    calloutLine.setAttribute('points', `${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)} ${p3x.toFixed(1)},${p2y.toFixed(1)}`);
    calloutLine.setAttribute('stroke', item.color);
    calloutDot.setAttribute('cx', p1x.toFixed(1));
    calloutDot.setAttribute('cy', p1y.toFixed(1));
    calloutDot.setAttribute('fill', item.color);

    calloutText.setAttribute('x', (rightSide ? p3x + 6 : p3x - 6).toFixed(1));
    calloutText.setAttribute('y', (p2y + 5).toFixed(1));
    calloutText.setAttribute('text-anchor', rightSide ? 'start' : 'end');
    calloutText.setAttribute('fill', item.color);

    const targetPct = item.share * 100;
    const fmtPct = v => `${v.toFixed(1)}%`;

    toggleClass(calloutGroup, 'is-visible', false);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => toggleClass(calloutGroup, 'is-visible', true));
    } else {
      toggleClass(calloutGroup, 'is-visible', true);
    }

    if (!animateNumber || reducedMotion() || typeof requestAnimationFrame !== 'function') {
      calloutText.textContent = fmtPct(targetPct);
      return;
    }

    const startTime = performance.now();
    const duration = 360;
    const tick = now => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      calloutText.textContent = fmtPct(targetPct * eased);
      if (t < 1) {
        countRaf = requestAnimationFrame(tick);
      } else {
        countRaf = 0;
      }
    };
    calloutText.textContent = '0.0%';
    countRaf = requestAnimationFrame(tick);
  }

  function setHighlight(hoveredIdx, selectedName) {
    const targetIdx = hoveredIdx >= 0
      ? hoveredIdx
      : (selectedName ? sliceEntries.findIndex(e => e.item.name === selectedName) : -1);

    const changed = targetIdx !== activeIndex;
    activeIndex = targetIdx;

    sliceEntries.forEach((entry, idx) => {
      const isPopped = idx === targetIdx;
      toggleClass(entry.shape, 'is-popped', isPopped);
      toggleClass(entry.shape, 'is-muted', targetIdx >= 0 && !isPopped);
      setStyle(entry.shape, 'transform', isPopped ? `translate(${entry.dx.toFixed(2)}px, ${entry.dy.toFixed(2)}px)` : '');
    });

    if (changed) {
      updateCallout(targetIdx, hoveredIdx >= 0);
    }
  }

  return { wrap, setHighlight };
}

function cellClass(column) {
  if (column === '金额') return 'col-num';
  if (column === '交易对方') return 'col-merchant';
  if (column === '商品') return 'col-product';
  if (column === '交易时间') return 'col-mono';
  if (column === '支付方式') return 'col-nowrap';
  return '';
}

function displayRowCells(row) {
  return [
    row.交易时间 || '—',
    row.交易对方 || '—',
    row.商品 || '—',
    row.支付方式 || '—',
    row.金额 === null || row.金额 === undefined ? '—' : `¥${money(row.金额)}`,
  ];
}

function tableScroll(rows, labels, label) {
  const wrap = node('div', undefined, 'table-scroll');
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', label);
  const table = node('table');
  const header = table.createTHead().insertRow();
  labels.forEach(text => {
    const th = node('th', text, text === '金额' ? 'col-num' : '');
    th.scope = 'col';
    header.append(th);
  });
  const body = table.createTBody();
  rows.forEach(cells => {
    const tr = body.insertRow();
    cells.forEach((value, idx) => {
      const col = labels[idx];
      const td = node('td', value, cellClass(col));
      tr.append(td);
    });
  });
  wrap.append(table);
  return wrap;
}

const PLATFORM_PHOTO_STEPS = {
  抖音: [
    { src: './assets/guide/douyin/01.webp', caption: '点左上角菜单', alt: '抖音首页左上角菜单位置示意' },
    { src: './assets/guide/douyin/02.webp', caption: '点「钻石小助手」', alt: '通知消息中的钻石小助手示意' },
    { src: './assets/guide/douyin/03.webp', caption: '点「查看详情」', alt: '钻石小助手通知中的查看详情按钮示意' },
    { src: './assets/guide/douyin/04.webp', caption: '查看「钻石明细」', alt: '抖音钻石明细页面示意' },
  ],
  斗鱼: [
    { src: './assets/guide/douyu/01.webp', caption: '点右下角「我的」', alt: '斗鱼底部栏我的入口示意' },
    { src: './assets/guide/douyu/02.webp', caption: '点「我的钱包」', alt: '斗鱼个人页我的钱包入口示意' },
    { src: './assets/guide/douyu/03.webp', caption: '点「消费记录」', alt: '我的钱包里的消费记录入口示意' },
    { src: './assets/guide/douyu/04.webp', caption: '查看消费记录', alt: '斗鱼消费记录页面示意' },
  ],
};

function shuffledArrowOrder() {
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function cartoonArrowSvg(variant = 0) {
  const wrap = node('span', undefined, `cartoon-arrow cartoon-arrow-${variant % 3}`);
  wrap.setAttribute('aria-hidden', 'true');
  if (typeof document.createElementNS !== 'function') {
    wrap.textContent = '→';
    return wrap;
  }
  const paths = [
    // 0: 轻快波浪弯箭头
    [
      'M 6 28 C 18 11, 34 11, 44 23 C 53 33, 64 27, 75 20',
      'M 64 14 C 69 17, 72 19, 76 20 C 72 24, 68 28, 66 32',
    ],
    // 1: 俏皮打圈绕一圈再指向下一步
    [
      'M 5 27 C 20 31, 44 26, 46 14 C 48 6, 36 5, 34 14 C 32 23, 46 31, 76 22',
      'M 65 15 C 70 18, 73 20, 77 22 C 72 26, 68 29, 66 33',
    ],
    // 2: 下探轻跳再拐向箭头
    [
      'M 6 17 C 19 35, 36 35, 48 21 C 57 11, 66 15, 75 23',
      'M 64 25 C 69 24, 73 23, 76 23 C 73 18, 71 14, 70 10',
    ],
  ];
  const [shaftD, headD] = paths[variant % paths.length];
  const svg = svgEl('svg', { viewBox: '0 0 84 44', class: 'cartoon-arrow-svg', focusable: 'false' });
  svg.append(
    svgEl('path', { d: shaftD, class: 'ca-shaft' }),
    svgEl('path', { d: headD, class: 'ca-head' }),
  );
  wrap.append(svg);
  return wrap;
}

const chartScope = '相关支出及平台虚拟币充值，已剔除退款，重复记录只计一次';

function mergeChartRows(activeRows, platforms) {
  const rows = [];
  const ids = new Set();
  const maxCounts = new Map();
  // 明细优先。无单号时仅抵消不同来源间的重叠，保留同一来源的重复消费。
  function addSource(source, platform) {
    const counts = new Map();
    for (const row of source) {
      if (row.判断 === '已退款' || /退款|退还/.test(row.当前状态 ?? '')) continue;
      const id = String(row.交易单号 ?? '').trim();
      const cents = platformRowCents(row);
      if (id && id !== '/' && id !== '-') {
        if (ids.has(id)) continue;
        ids.add(id);
      } else {
        const key = JSON.stringify([row.交易时间, row.交易对方, cents, row.商品]);
        const count = (counts.get(key) ?? 0) + 1;
        counts.set(key, count);
        if (count <= (maxCounts.get(key) ?? 0)) continue;
        maxCounts.set(key, count);
      }
      rows.push(platform ? {
        交易时间: row.交易时间, 交易对方: platformDisplayName(platform.name),
        金额: cents / 100, _isPlatform: true,
      } : row);
    }
  }
  addSource(activeRows);
  for (const group of platforms) addSource(group.rows ?? [], group);
  return rows;
}

function evidenceHeading() {
  return node('h2', '相关支出明细', 'reveal-title');
}

// 每次只观察选中栏的金额：工作台隐藏或横向滚出时不消耗动画时间。
function evidenceCounter() {
  let stop = () => {};
  return (amount, cents) => {
    stop();
    const paint = value => { amount.textContent = `¥${money(value / 100)}`; };
    if (!cents || reducedMotion() || typeof requestAnimationFrame !== 'function' ||
        typeof IntersectionObserver !== 'function' || !amount.getBoundingClientRect) {
      paint(cents);
      return;
    }
    paint(0);
    let frame = 0;
    let start;
    let stopped = false;
    const observer = new IntersectionObserver(entries => {
      if (stopped) return;
      const visible = entries[entries.length - 1]?.isIntersecting;
      if (!visible) {
        if (frame) globalThis.cancelAnimationFrame?.(frame);
        frame = 0;
        start = undefined;
        paint(0);
      } else if (!frame) frame = requestAnimationFrame(tick);
    }, { threshold: 0.1 });
    stop = () => {
      stopped = true;
      observer.disconnect();
      if (frame) globalThis.cancelAnimationFrame?.(frame);
    };
    function tick(now) {
      if (stopped) return;
      start ??= now;
      const t = reducedMotion() ? 1 : Math.min(1, (now - start) / 480);
      paint(t === 1 ? cents : Math.round(cents * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
      else stop();
    }
    observer.observe(amount);
  };
}

function buildChartsAndDetails(result, bridge = {}) {
  const activeGroups = result.groups.filter(g => g.rows.length > 0);
  const activeRows = activeGroups.flatMap(g => g.rows);
  const refunds = result.refunds ?? [];
  const chartRows = mergeChartRows(activeRows, result.platformRecharges ?? []);
  const platformNameSet = new Set(chartRows.filter(r => r._isPlatform).map(r => r.交易对方));
  const hasEvidence = activeRows.length > 0 || refunds.length > 0;
  const hasChart = chartRows.length > 0;

  if (!hasEvidence && !hasChart) {
    const emptySec = node('section', undefined, 'res-section res-first');
    emptySec.id = 'wb-evidence';
    emptySec.append(evidenceHeading());
    emptySec.append(node('p', result.message || '这份对账文件里没有发现疑似支出。规则没覆盖到的消费不会出现在清单里。', 'empty'));
    return [emptySec];
  }

  const tabs = activeRows.length ? Object.entries(levelLabels).map(([key, label]) => ({
    key, label, rows: key === 'all' ? activeRows : activeRows.filter(row => levelOf(row) === key),
  })) : [];
  if (refunds.length) tabs.push({ key: 'refunds', label: '已退款', rows: refunds, refunded: true });

  const state = {
    tab: tabs[0]?.key || '',
    category: '',
    merchant: '',
    hoveredMerchantIdx: -1,
  };

  const merchantRows = [];
  const tabButtons = [];
  const countAmount = evidenceCounter();
  let categorySelect = null;
  let pieCtrl = null;
  let listHost = null;
  let detailSwitcher = null;
  let detailSlider = null;
  let chartSecRef = null;
  let detailSec = null;
  let filterWings = [];
  let filterActionBtns = [];
  let sliderTrackRaf = 0;
  let prevTabKey = '';
  let prevHasMerchant = false;

  function stopSliderTrack() {
    if (sliderTrackRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(sliderTrackRaf);
      sliderTrackRaf = 0;
    }
  }

  function syncDetailSlider(instant = false) {
    if (!detailSlider) return;
    const active = tabButtons.find(item => item.key === state.tab) || tabButtons[0];
    if (!active) return;
    const target = active.btn;
    const width = target.offsetWidth || 0;
    if (!width) return;
    const left = target.offsetLeft || 0;
    if (instant || reducedMotion()) {
      setStyle(detailSlider, 'transition', 'none');
      setStyle(detailSlider, 'width', `${width}px`);
      setStyle(detailSlider, 'transform', `translate3d(${left}px, 0, 0)`);
      toggleClass(detailSlider, 'is-ready', true);
      void detailSlider.offsetWidth;
      setStyle(detailSlider, 'transition', '');
    } else {
      setStyle(detailSlider, 'width', `${width}px`);
      setStyle(detailSlider, 'transform', `translate3d(${left}px, 0, 0)`);
      toggleClass(detailSlider, 'is-ready', true);
    }
  }

  function trackSliderDuringWing(durationMs = 560) {
    stopSliderTrack();
    if (reducedMotion() || typeof requestAnimationFrame !== 'function') {
      syncDetailSlider(true);
      return;
    }
    const start = performance.now();
    const tick = now => {
      syncDetailSlider(true);
      if (now - start < durationMs) {
        sliderTrackRaf = requestAnimationFrame(tick);
      } else {
        sliderTrackRaf = 0;
        syncDetailSlider(true);
      }
    };
    sliderTrackRaf = requestAnimationFrame(tick);
  }

  function syncMerchantHighlight() {
    const selectedName = state.merchant || bridge.getPlatformMerchant?.() || '';
    merchantRows.forEach((item, idx) => {
      const isHovered = idx === state.hoveredMerchantIdx;
      const isSelected = item.name === selectedName;
      toggleClass(item.btn, 'is-hovered', isHovered);
      toggleClass(item.btn, 'is-selected', isSelected);
      item.btn.setAttribute('aria-pressed', String(isSelected));
    });
    pieCtrl?.setHighlight(state.hoveredMerchantIdx, selectedName);
  }

  bridge.syncMerchantHighlight = syncMerchantHighlight;
  bridge.clearEvidenceMerchant = () => {
    if (!state.merchant) return;
    state.merchant = '';
    if (tabs.length) syncView();
  };
  bridge.scrollToCharts = () => {
    if (chartSecRef && typeof chartSecRef.scrollIntoView === 'function') {
      chartSecRef.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  };

  function syncView() {
    const currentTab = tabs.find(t => t.key === state.tab) || tabs[0];
    const hasMerchant = Boolean(state.merchant);
    const tabChanged = Boolean(prevTabKey) && prevTabKey !== currentTab.key;
    const merchantChanged = prevHasMerchant !== hasMerchant;

    const matchesMerchant = row => !hasMerchant || merchantName(row) === state.merchant;
    const categoryRows = state.category
      ? new Set(activeGroups.find(group => group.name === state.category)?.rows) : null;
    let filtered = [];
    tabButtons.forEach(item => {
      const tabRows = item.tab.rows.filter(row => matchesMerchant(row) &&
        (item.tab.refunded || !categoryRows || categoryRows.has(row)));
      const tabSumCents = tabRows.reduce((sum, row) => sum + centsOf(row), 0);
      const isSelected = item.key === currentTab.key;
      if (isSelected) filtered = tabRows;
      item.btn.setAttribute('aria-selected', String(isSelected));
      toggleClass(item.btn, 'is-active', isSelected);
      item.head.textContent = `${item.tab.label}(${tabRows.length}笔)`;
      if (isSelected) countAmount(item.amount, tabSumCents);
      else item.amount.textContent = `¥${money(tabSumCents / 100)}`;
    });

    if (detailSwitcher) {
      toggleClass(detailSwitcher, 'is-filtered', hasMerchant);
    }
    filterWings.forEach(wing => {
      wing.setAttribute('aria-hidden', String(!hasMerchant));
    });
    filterActionBtns.forEach(btn => {
      btn.tabIndex = hasMerchant ? 0 : -1;
    });

    if (merchantChanged) {
      trackSliderDuringWing(560);
    } else if (tabChanged) {
      stopSliderTrack();
      syncDetailSlider(false);
    } else {
      syncDetailSlider(true);
    }

    prevTabKey = currentTab.key;
    prevHasMerchant = hasMerchant;

    syncMerchantHighlight();

    if (listHost) {
      if (!filtered.length) {
        const scope = hasMerchant ? `商户「${state.merchant}」` : '';
        listHost.replaceChildren(node('p', `「${currentTab.label}」下${scope}暂无记录。`, 'empty'));
      } else {
        listHost.replaceChildren(
          tableScroll(
            filtered.map(displayRowCells),
            displayColumns,
            `${currentTab.label}筛选明细`,
          ),
        );
      }
    }
  }

  const sections = [];

  // 1. 统计图表区（各占一整行，线条画框，无卡片底色；同步纳入游戏充值与虚拟币充值平台）
  if (hasChart) {
    const chartSec = node('section', undefined, 'res-section res-first wb-charts');
    chartSec.id = 'wb-charts';
    chartSecRef = chartSec;

    const stack = node('div', undefined, 'chart-stack');

    // 1A. 商户支出分布（放大版内切圆实心饼状图 + 右侧单栏跨行分色滑块列表）
    const merchantStats = buildMerchantStats(chartRows);
    const merchantFrame = node('article', undefined, 'chart-frame chart-frame-merchant');
    const merchantHead = node('div', undefined, 'chart-head');
    merchantHead.append(node('h2', '商户支出分布', 'reveal-title'));

    const merchantBody = node('div', undefined, 'merchant-chart-body');

    const listEl = node('div', undefined, 'merchant-list');
    listEl.setAttribute('role', 'group');
    listEl.setAttribute('aria-label', '商户支出列表');

    // 跨行分色滑动背景块：窗口随 hover 上下滑动，内部反向平移全量色带，使移动中自然同时呈现两种颜色
    const pillEl = node('div', undefined, 'merchant-pill');
    pillEl.setAttribute('aria-hidden', 'true');
    const pillCanvas = node('div', undefined, 'merchant-pill-canvas');
    const pillBands = merchantStats.items.map(item => {
      const band = node('div', undefined, 'merchant-pill-band');
      setStyle(band, 'backgroundColor', item.color);
      return band;
    });
    pillCanvas.append(...pillBands);
    pillEl.append(pillCanvas);
    listEl.append(pillEl);

    let pillShown = false;
    let pillCurY = 0;
    let pillCurH = 60;
    let pillTargetIdx = -1;
    let pillRaf = 0;

    const syncPillBands = () => {
      merchantRows.forEach((entry, idx) => {
        const h = entry.btn.offsetHeight || 60;
        if (pillBands[idx]) setStyle(pillBands[idx], 'height', `${h}px`);
      });
    };

    const applyPillFrame = (y, h, visible) => {
      setStyle(pillEl, 'height', `${h}px`);
      setStyle(pillEl, 'transform', `translate3d(0, ${y.toFixed(2)}px, 0)`);
      setStyle(pillCanvas, 'transform', `translate3d(0, ${(-y).toFixed(2)}px, 0)`);
      const top = y;
      const bottom = y + h;
      merchantRows.forEach(entry => {
        if (!visible) {
          toggleClass(entry.btn, 'is-covered', false);
          return;
        }
        const rTop = entry.btn.offsetTop;
        const rH = entry.btn.offsetHeight || 60;
        const overlap = Math.max(0, Math.min(bottom, rTop + rH) - Math.max(top, rTop));
        toggleClass(entry.btn, 'is-covered', overlap >= rH * 0.45);
      });
    };

    const stopPillAnim = () => {
      if (pillRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(pillRaf);
        pillRaf = 0;
      }
    };

    const moveMerchantPill = idx => {
      pillTargetIdx = idx;
      if (idx < 0 || !merchantRows[idx]) {
        stopPillAnim();
        pillShown = false;
        toggleClass(pillEl, 'is-visible', false);
        merchantRows.forEach(entry => toggleClass(entry.btn, 'is-covered', false));
        return;
      }
      syncPillBands();
      const targetBtn = merchantRows[idx].btn;
      const targetY = targetBtn.offsetTop;
      const targetH = targetBtn.offsetHeight || 60;

      if (!pillShown || reducedMotion() || typeof requestAnimationFrame !== 'function') {
        stopPillAnim();
        pillCurY = targetY;
        pillCurH = targetH;
        pillShown = true;
        applyPillFrame(pillCurY, pillCurH, true);
        toggleClass(pillEl, 'is-visible', true);
        return;
      }

      stopPillAnim();
      const startY = pillCurY;
      const startH = pillCurH;
      const dy = targetY - startY;
      const dh = targetH - startH;
      if (Math.abs(dy) < 0.5 && Math.abs(dh) < 0.5) {
        pillCurY = targetY;
        pillCurH = targetH;
        applyPillFrame(pillCurY, pillCurH, true);
        toggleClass(pillEl, 'is-visible', true);
        return;
      }

      const duration = Math.min(440, Math.max(220, 190 + Math.abs(dy) * 0.32));
      const t0 = performance.now();
      const step = now => {
        if (pillTargetIdx !== idx) {
          pillRaf = 0;
          return;
        }
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        pillCurY = startY + dy * eased;
        pillCurH = startH + dh * eased;
        applyPillFrame(pillCurY, pillCurH, true);
        if (p < 1) {
          pillRaf = requestAnimationFrame(step);
        } else {
          pillRaf = 0;
        }
      };
      toggleClass(pillEl, 'is-visible', true);
      pillRaf = requestAnimationFrame(step);
    };

    // 右侧列表平滑滚动到被左侧饼图 hover 的不可见栏目（非瞬移、不干扰外层页面滚动）
    let listScrollRaf = 0;
    const stopListScroll = () => {
      if (listScrollRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(listScrollRaf);
        listScrollRaf = 0;
      }
    };

    // 右侧列表仅越界上下自动推滚（滑块稳固钉在可视底边/顶边，无回弹，行间实时双色切分）
    let listEngaged = false;
    let listPanDir = 0;
    let listPanSpeed = 0;
    let listPanRaf = 0;
    let lastListPanTs = 0;

    const stopListPan = () => {
      listPanDir = 0;
      listPanSpeed = 0;
      if (listPanRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(listPanRaf);
        listPanRaf = 0;
      }
    };

    listEl.addEventListener('wheel', () => {
      stopListScroll();
      stopListPan();
    }, { passive: true });
    listEl.addEventListener('pointerdown', () => {
      stopListScroll();
      stopListPan();
    }, { passive: true });

    const scrollMerchantRowIntoView = idx => {
      const entry = merchantRows[idx];
      if (!entry || !listEl || listEl.scrollHeight <= listEl.clientHeight + 2) return;
      const rowTop = entry.btn.offsetTop;
      const rowHeight = entry.btn.offsetHeight;
      const rowBottom = rowTop + rowHeight;
      const viewTop = listEl.scrollTop;
      const viewBottom = viewTop + listEl.clientHeight;
      const pad = 16;
      if (rowTop >= viewTop + pad && rowBottom <= viewBottom - pad) return;

      const maxScroll = Math.max(0, listEl.scrollHeight - listEl.clientHeight);
      const rawTarget = rowTop - (listEl.clientHeight - rowHeight) / 2;
      const snapped = rowHeight > 0 ? Math.round(rawTarget / rowHeight) * rowHeight : rawTarget;
      const target = Math.max(0, Math.min(maxScroll, snapped));
      stopListScroll();

      if (reducedMotion() || typeof requestAnimationFrame !== 'function') {
        listEl.scrollTop = target;
        return;
      }

      const start = listEl.scrollTop;
      const delta = target - start;
      if (Math.abs(delta) < 1) return;
      const duration = Math.min(460, Math.max(220, Math.abs(delta) * 0.55));
      const t0 = performance.now();
      const step = now => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        listEl.scrollTop = start + delta * eased;
        if (p < 1) {
          listScrollRaf = requestAnimationFrame(step);
        } else {
          listScrollRaf = 0;
        }
      };
      listScrollRaf = requestAnimationFrame(step);
    };

    const toggleSelectMerchant = name => {
      if (platformNameSet.has(name)) {
        if (state.merchant) {
          state.merchant = '';
          if (tabs.length) syncView();
        }
        bridge.selectPlatform?.(name);
        syncMerchantHighlight();
        return;
      }
      if (!tabs.length) return;
      bridge.clearPlatformMerchant?.();
      const nextMerchant = state.merchant === name ? '' : name;
      state.merchant = nextMerchant;
      if (state.tab === 'refunds' && state.merchant) state.tab = tabs[0].key;
      syncView();
      if (nextMerchant && detailSec && typeof detailSec.scrollIntoView === 'function') {
        detailSec.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      }
    };

    const updateMerchantHover = (idx, source) => {
      state.hoveredMerchantIdx = idx;
      syncMerchantHighlight();
      moveMerchantPill(idx);
      if (idx >= 0 && source === 'pie') scrollMerchantRowIntoView(idx);
    };

    const rowIndexAtY = y => {
      if (!merchantRows.length) return -1;
      for (let i = 0; i < merchantRows.length; i++) {
        const top = merchantRows[i].btn.offsetTop;
        const h = merchantRows[i].btn.offsetHeight || 60;
        if (y >= top && y < top + h) return i;
      }
      return y < 0 ? 0 : merchantRows.length - 1;
    };

    const rowIndexAtClientY = clientY => {
      if (!merchantRows.length || typeof listEl.getBoundingClientRect !== 'function') return -1;
      const rect = listEl.getBoundingClientRect();
      return rowIndexAtY(clientY - rect.top + listEl.scrollTop);
    };

    const stepListPan = now => {
      if (!listEngaged || listPanDir === 0) {
        listPanRaf = 0;
        return;
      }
      const dt = Math.min(48, Math.max(0, now - lastListPanTs));
      lastListPanTs = now;
      const maxScroll = Math.max(0, listEl.scrollHeight - listEl.clientHeight);
      if (maxScroll > 0 && merchantRows.length) {
        syncPillBands();
        const prevTop = listEl.scrollTop;
        const nextTop = Math.max(0, Math.min(maxScroll, prevTop + listPanDir * listPanSpeed * (dt / 1000)));
        const scrolledDelta = nextTop - prevTop;
        listEl.scrollTop = nextTop;

        const rowH = merchantRows[0].btn.offsetHeight || 60;
        const edgeY = listPanDir > 0
          ? Math.max(0, Math.min(listEl.scrollHeight - rowH, nextTop + listEl.clientHeight - rowH))
          : nextTop;

        // 随滚动量同步推进 + 无过冲临界阻尼贴合边缘：滑块在屏幕坐标中稳固不动、零回弹
        pillCurH = rowH;
        if (!pillShown) {
          pillCurY = edgeY;
          pillShown = true;
        } else {
          pillCurY += scrolledDelta;
          const remain = edgeY - pillCurY;
          pillCurY = Math.abs(remain) < 0.5 ? edgeY : pillCurY + remain * (1 - Math.exp(-dt * 0.022));
        }
        toggleClass(pillEl, 'is-visible', true);
        applyPillFrame(pillCurY, pillCurH, true);

        const activeIdx = rowIndexAtY(pillCurY + pillCurH * 0.5);
        if (activeIdx >= 0 && activeIdx !== state.hoveredMerchantIdx) {
          state.hoveredMerchantIdx = activeIdx;
          pillTargetIdx = activeIdx;
          syncMerchantHighlight();
        }
      }
      listPanRaf = requestAnimationFrame(stepListPan);
    };

    const startListPan = (dir, overflowPx) => {
      stopListScroll();
      stopPillAnim();
      listPanDir = dir;
      listPanSpeed = Math.min(540, 210 + overflowPx * 2.0);
      if (!listPanRaf && typeof requestAnimationFrame === 'function') {
        lastListPanTs = performance.now();
        listPanRaf = requestAnimationFrame(stepListPan);
      }
    };

    const disengageList = () => {
      if (!listEngaged) return;
      listEngaged = false;
      stopListPan();
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('mousemove', onListWindowMove);
        window.removeEventListener('blur', disengageList);
        document.documentElement?.removeEventListener?.('mouseleave', disengageList);
      }
      updateMerchantHover(-1, 'list');
    };

    const onListWindowMove = event => {
      if (!listEngaged) return;
      if (typeof listEl.getBoundingClientRect !== 'function') return;
      const rect = listEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        disengageList();
        return;
      }
      const inHorizBand = event.clientX >= rect.left - 8 && event.clientX <= rect.right + 8;
      if (!inHorizBand) {
        disengageList();
        return;
      }

      const maxScroll = Math.max(0, listEl.scrollHeight - listEl.clientHeight);
      if (event.clientY > rect.bottom) {
        if (event.clientY - rect.bottom > 180) {
          disengageList();
          return;
        }
        if (maxScroll > 0) {
          startListPan(1, event.clientY - rect.bottom);
        } else {
          stopListPan();
          updateMerchantHover(merchantRows.length - 1, 'list');
        }
      } else if (event.clientY < rect.top) {
        if (rect.top - event.clientY > 180) {
          disengageList();
          return;
        }
        if (maxScroll > 0) {
          startListPan(-1, rect.top - event.clientY);
        } else {
          stopListPan();
          updateMerchantHover(0, 'list');
        }
      } else {
        stopListPan();
        const idx = rowIndexAtClientY(event.clientY);
        if (idx >= 0 && idx !== state.hoveredMerchantIdx) {
          updateMerchantHover(idx, 'list');
        }
      }
    };

    const engageList = event => {
      stopListScroll();
      stopListPan();
      if (!listEngaged) {
        listEngaged = true;
        if (typeof window !== 'undefined' && window.addEventListener) {
          window.addEventListener('mousemove', onListWindowMove);
          window.addEventListener('blur', disengageList);
          document.documentElement?.addEventListener?.('mouseleave', disengageList);
        }
      }
      if (event && typeof event.clientY === 'number') {
        const idx = rowIndexAtClientY(event.clientY);
        if (idx >= 0 && idx !== state.hoveredMerchantIdx) {
          updateMerchantHover(idx, 'list');
        }
      }
    };

    pieCtrl = buildSolidPie(
      merchantStats,
      (idx, source) => {
        if (listEngaged) {
          listEngaged = false;
          stopListPan();
          if (typeof window !== 'undefined' && window.removeEventListener) {
            window.removeEventListener('mousemove', onListWindowMove);
            window.removeEventListener('blur', disengageList);
            document.documentElement?.removeEventListener?.('mouseleave', disengageList);
          }
        }
        updateMerchantHover(idx, source);
      },
      idx => {
        if (state.hoveredMerchantIdx === idx) updateMerchantHover(-1, 'pie');
      },
      toggleSelectMerchant,
    );

    merchantStats.items.forEach((item, idx) => {
      const btn = node('button', undefined, 'merchant-row');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', 'false');
      setVar(btn, '--slice-color', item.color);

      btn.append(
        node('span', item.name, 'merchant-row-name'),
        node('strong', `¥${money(item.amount)}`, 'merchant-row-amt'),
      );

      btn.addEventListener('mouseenter', event => {
        engageList(event);
        if (state.hoveredMerchantIdx !== idx) updateMerchantHover(idx, 'list');
      });
      btn.addEventListener('focus', () => {
        updateMerchantHover(idx, 'list');
      });
      btn.addEventListener('blur', event => {
        if (!listEl.contains?.(event.relatedTarget) && state.hoveredMerchantIdx === idx) {
          updateMerchantHover(-1, 'list');
        }
      });
      btn.addEventListener('click', () => toggleSelectMerchant(item.name));

      merchantRows.push({ name: item.name, btn });
      listEl.append(btn);
    });

    listEl.addEventListener('mouseenter', engageList);
    listEl.addEventListener('mousemove', engageList);

    merchantBody.append(pieCtrl.wrap, listEl);
    merchantFrame.append(merchantHead, merchantBody, node('p', chartScope, 'chart-scope'));

    // 1B. 消费时间分布（居中大标题 + 右侧 Odometer 滚轮 + 左右滑动稳固阴影 + 仅越界推滚）
    const timeStats = buildTimeStats(chartRows);
    const timeFrame = node('article', undefined, 'chart-frame chart-frame-time');
    const timeHead = node('div', undefined, 'chart-head chart-head-time');
    timeHead.append(node('h2', '消费时间分布', 'reveal-title'));
    const readout = createTimeReadout(timeStats.maxDayCents);
    timeHead.append(readout.root);

    const trendBlock = node('div', undefined, 'trend-block');
    if (timeStats.days.length > 0) {
      const plotWrap = node('div', undefined, 'trend-scroll');
      const plot = node('div', undefined, timeStats.days.length > 18 ? 'trend-bars is-wide' : 'trend-bars');
      const hoverBand = node('div', undefined, 'trend-hover-band');
      hoverBand.setAttribute('aria-hidden', 'true');
      plot.append(hoverBand);

      const showEvery = timeStats.days.length > 18 ? 2 : 1;

      const colNodes = timeStats.days.map((d, idx) => {
        const col = node('div', undefined, 'trend-col');
        const track = node('div', undefined, 'trend-track');
        const bar = node('span', undefined, 'trend-bar');
        const pct = timeStats.maxDayCents > 0 ? Math.max(6, (d.cents / timeStats.maxDayCents) * 100) : 6;
        setStyle(bar, 'height', `${pct.toFixed(1)}%`);
        track.append(bar);

        const showLabel = idx === 0 || idx === timeStats.days.length - 1 || idx % showEvery === 0;
        const lbl = node('span', d.shortDate, showLabel ? 'trend-date' : 'trend-date is-minor');
        col.append(track, lbl);
        plot.append(col);
        return { el: col, day: d };
      });

      plotWrap.append(plot);
      trendBlock.append(plotWrap);

      // 全高灵敏交互 + 临界阻尼平滑左右滑动阴影 + 仅越界稳固横向推滚（无回弹）
      let activeColIdx = -1;
      let bandVisible = false;
      let bandCurX = 0;
      let bandCurW = 48;
      let bandRaf = 0;
      let chartEngaged = false;
      let panDir = 0;
      let panSpeed = 0;
      let panRaf = 0;
      let lastPanTs = 0;

      const applyBandFrame = (x, w) => {
        setStyle(hoverBand, 'width', `${w.toFixed(2)}px`);
        setStyle(hoverBand, 'transform', `translate3d(${x.toFixed(2)}px, 0, 0)`);
      };

      const stopBandAnim = () => {
        if (bandRaf && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(bandRaf);
          bandRaf = 0;
        }
      };

      const moveHoverBand = idx => {
        if (idx < 0 || !colNodes[idx]) {
          stopBandAnim();
          bandVisible = false;
          toggleClass(hoverBand, 'is-visible', false);
          return;
        }
        const targetEl = colNodes[idx].el;
        const targetX = targetEl.offsetLeft || 0;
        const targetW = targetEl.offsetWidth || 48;

        if (!bandVisible || reducedMotion() || typeof requestAnimationFrame !== 'function') {
          stopBandAnim();
          bandCurX = targetX;
          bandCurW = targetW;
          bandVisible = true;
          applyBandFrame(bandCurX, bandCurW);
          toggleClass(hoverBand, 'is-visible', true);
          return;
        }

        stopBandAnim();
        const startX = bandCurX;
        const startW = bandCurW;
        const dx = targetX - startX;
        const dw = targetW - startW;
        if (Math.abs(dx) < 0.5 && Math.abs(dw) < 0.5) {
          bandCurX = targetX;
          bandCurW = targetW;
          applyBandFrame(bandCurX, bandCurW);
          toggleClass(hoverBand, 'is-visible', true);
          return;
        }

        const duration = Math.min(260, Math.max(150, 130 + Math.abs(dx) * 0.25));
        const t0 = performance.now();
        const step = now => {
          if (activeColIdx !== idx || panDir !== 0) {
            bandRaf = 0;
            return;
          }
          const p = Math.min(1, (now - t0) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          bandCurX = startX + dx * eased;
          bandCurW = startW + dw * eased;
          applyBandFrame(bandCurX, bandCurW);
          if (p < 1) {
            bandRaf = requestAnimationFrame(step);
          } else {
            bandRaf = 0;
          }
        };
        toggleClass(hoverBand, 'is-visible', true);
        bandRaf = requestAnimationFrame(step);
      };

      const setActiveCol = (idx, updateBand = true) => {
        if (idx === activeColIdx) return;
        if (activeColIdx >= 0 && colNodes[activeColIdx]) {
          toggleClass(colNodes[activeColIdx].el, 'is-hovered', false);
        }
        activeColIdx = idx;
        if (updateBand) moveHoverBand(idx);
        if (idx >= 0 && colNodes[idx]) {
          toggleClass(colNodes[idx].el, 'is-hovered', true);
          readout.show(colNodes[idx].day);
        } else {
          readout.hide();
        }
      };

      const pickColAtX = x => {
        if (!colNodes.length) return -1;
        for (let i = 0; i < colNodes.length; i++) {
          const left = colNodes[i].el.offsetLeft || 0;
          const w = colNodes[i].el.offsetWidth || 48;
          if (x >= left && x < left + w) return i;
        }
        return x < 0 ? 0 : colNodes.length - 1;
      };

      const pickColAtClientX = clientX => {
        if (!colNodes.length || typeof plotWrap.getBoundingClientRect !== 'function') return -1;
        const rect = plotWrap.getBoundingClientRect();
        return pickColAtX(clientX - rect.left + plotWrap.scrollLeft);
      };

      const stopPan = () => {
        panDir = 0;
        panSpeed = 0;
        if (panRaf && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(panRaf);
          panRaf = 0;
        }
      };

      const stepPan = now => {
        if (!chartEngaged || panDir === 0) {
          panRaf = 0;
          return;
        }
        const dt = Math.min(48, Math.max(0, now - lastPanTs));
        lastPanTs = now;
        const maxScroll = Math.max(0, plotWrap.scrollWidth - plotWrap.clientWidth);
        if (maxScroll > 0 && colNodes.length) {
          const prevLeft = plotWrap.scrollLeft;
          const nextLeft = Math.max(0, Math.min(maxScroll, prevLeft + panDir * panSpeed * (dt / 1000)));
          const scrolledDelta = nextLeft - prevLeft;
          plotWrap.scrollLeft = nextLeft;

          const colW = colNodes[0].el.offsetWidth || 48;
          const edgeX = panDir > 0
            ? Math.max(0, Math.min(plotWrap.scrollWidth - colW, nextLeft + plotWrap.clientWidth - colW))
            : nextLeft;

          // 阴影块随滚动量同步推进 + 无过冲阻尼贴合边缘，在屏幕上稳固停留、零左右回弹
          bandCurW = colW;
          if (!bandVisible) {
            bandCurX = edgeX;
            bandVisible = true;
          } else {
            bandCurX += scrolledDelta;
            const remain = edgeX - bandCurX;
            bandCurX = Math.abs(remain) < 0.5 ? edgeX : bandCurX + remain * (1 - Math.exp(-dt * 0.022));
          }
          toggleClass(hoverBand, 'is-visible', true);
          applyBandFrame(bandCurX, bandCurW);

          const activeIdx = pickColAtX(bandCurX + bandCurW * 0.5);
          if (activeIdx >= 0) setActiveCol(activeIdx, false);
        }
        panRaf = requestAnimationFrame(stepPan);
      };

      const startPan = (dir, overflowPx) => {
        stopBandAnim();
        panDir = dir;
        panSpeed = Math.min(580, 240 + overflowPx * 2.0);
        if (!panRaf && typeof requestAnimationFrame === 'function') {
          lastPanTs = performance.now();
          panRaf = requestAnimationFrame(stepPan);
        }
      };

      const disengage = () => {
        if (!chartEngaged) return;
        chartEngaged = false;
        stopPan();
        setActiveCol(-1, true);
        if (typeof window !== 'undefined' && window.removeEventListener) {
          window.removeEventListener('mousemove', onWindowMove);
          window.removeEventListener('blur', disengage);
          document.documentElement?.removeEventListener?.('mouseleave', disengage);
        }
      };

      const onWindowMove = event => {
        if (!chartEngaged) return;
        if (typeof plotWrap.getBoundingClientRect !== 'function') return;
        const rect = plotWrap.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          disengage();
          return;
        }
        // 垂直范围：消费时间分布标题之下至柱状图底部之上
        const inVerticalBand = event.clientY >= rect.top - 4 && event.clientY <= rect.bottom + 4;
        if (!inVerticalBand) {
          disengage();
          return;
        }

        const maxScroll = Math.max(0, plotWrap.scrollWidth - plotWrap.clientWidth);
        if (event.clientX > rect.right) {
          if (maxScroll > 0) {
            startPan(1, event.clientX - rect.right);
          } else {
            stopPan();
            setActiveCol(colNodes.length - 1, true);
          }
        } else if (event.clientX < rect.left) {
          if (maxScroll > 0) {
            startPan(-1, rect.left - event.clientX);
          } else {
            stopPan();
            setActiveCol(0, true);
          }
        } else {
          stopPan();
          setActiveCol(pickColAtClientX(event.clientX), true);
        }
      };

      const engage = event => {
        if (!chartEngaged) {
          chartEngaged = true;
          if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('mousemove', onWindowMove);
            window.addEventListener('blur', disengage);
            document.documentElement?.addEventListener?.('mouseleave', disengage);
          }
        }
        stopPan();
        setActiveCol(pickColAtClientX(event.clientX), true);
      };

      plotWrap.addEventListener('mouseenter', engage);
      plotWrap.addEventListener('mousemove', engage);

      // 触摸端轻点也能看当天日期与金额
      plotWrap.addEventListener('click', event => {
        const idx = pickColAtClientX(event.clientX);
        if (idx >= 0) setActiveCol(idx, true);
      });
    } else {
      trendBlock.append(node('p', '暂无可解析的交易日期。', 'note'));
    }

    timeFrame.append(timeHead, trendBlock, node('p', chartScope, 'chart-scope'));

    stack.append(merchantFrame, timeFrame);
    chartSec.append(stack);
    sections.push(chartSec);
  }

  // 2. 分类明细表区（居中大标题 + 居中竖线文字切换栏 + 共享滑动横线 + 精简 5 列表；仅虚拟币充值时省略）
  if (!hasEvidence) return sections;

  detailSec = node('section', undefined, sections.length ? 'res-section' : 'res-section res-first');
  detailSec.id = 'wb-evidence';

  detailSec.append(evidenceHeading());
  const detailBar = node('div', undefined, 'detail-bar');
  detailSwitcher = node('div', undefined, 'detail-switcher');
  detailSwitcher.setAttribute('role', 'tablist');
  detailSwitcher.setAttribute('aria-label', '按核对等级或退款状态查看明细');

  const makeSep = (extraClass = '') => {
    const sep = node('span', '|', extraClass ? `detail-sep ${extraClass}` : 'detail-sep');
    sep.setAttribute('aria-hidden', 'true');
    return sep;
  };

  if (activeGroups.length > 1) {
    categorySelect = node('select', undefined, 'detail-category');
    categorySelect.setAttribute('aria-label', '支出品类（不含退款）');
    for (const name of ['', ...activeGroups.map(group => group.name)]) {
      const option = node('option', name || '全部品类');
      option.value = name;
      categorySelect.append(option);
    }
    categorySelect.addEventListener('change', () => {
      state.category = categorySelect.value;
      if (state.tab === 'refunds') state.tab = 'all';
      syncView();
    });
    detailSec.append(categorySelect);
  }
  bridge.selectLevel = level => {
    if (!Object.hasOwn(levelLabels, level) || !activeRows.length) return;
    bridge.clearPlatformMerchant?.();
    state.merchant = '';
    state.tab = level;
    state.category = '';
    if (categorySelect) categorySelect.value = '';
    syncView();
    // 外部等级入口可能先选中，再取消工作台的 hidden。
    const revealSelection = () => {
      const selected = tabButtons.find(item => item.key === state.tab)?.btn;
      if (!selected || !detailBar.clientWidth) return;
      detailBar.scrollLeft = Math.max(0, selected.offsetLeft + (selected.offsetWidth - detailBar.clientWidth) / 2);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(revealSelection);
    else revealSelection();
  };

  const makeTabButton = t => {
    const btn = node('button', undefined, 'detail-tab');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    if (!t.refunded) btn.setAttribute('data-level', t.key);
    btn.setAttribute('aria-selected', String(t.key === state.tab));
    const head = node('span', `${t.label}(${t.rows.length}笔)`, 'detail-tab-head');
    const meta = node('span', undefined, 'detail-tab-meta');
    const amount = node('span', '¥0.00', 'detail-tab-amount');
    meta.append(amount);
    btn.append(head, meta);
    btn.addEventListener('click', () => {
      if (state.tab === t.key) return;
      state.tab = t.key;
      syncView();
    });
    tabButtons.push({ key: t.key, tab: t, btn, head, amount });
    return btn;
  };

  const leftTabs = tabs.filter(t => !t.refunded);
  const rightTabs = tabs.filter(t => t.refunded);

  leftTabs.forEach((t, idx) => {
    if (idx > 0) detailSwitcher.append(makeSep());
    detailSwitcher.append(makeTabButton(t));
  });

  if (activeRows.length > 0) {
    const clearBtn = node('button', '显示全部商户', 'detail-action-link');
    clearBtn.type = 'button';
    clearBtn.tabIndex = -1;
    clearBtn.addEventListener('click', () => {
      state.merchant = '';
      syncView();
    });

    const backBtn = node('button', '返回', 'detail-action-link');
    backBtn.type = 'button';
    backBtn.tabIndex = -1;
    backBtn.addEventListener('click', () => {
      if (chartSecRef && typeof chartSecRef.scrollIntoView === 'function') {
        chartSecRef.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      }
    });

    filterActionBtns = [clearBtn, backBtn];

    if (rightTabs.length > 0) {
      // 四段文字三条竖线：点击「显示全部商户」时左右两翼淡出收拢，保留最中间一条竖线
      const leftWing = node('span', undefined, 'detail-mid-wing detail-mid-left');
      leftWing.setAttribute('aria-hidden', 'true');
      const leftInner = node('span', undefined, 'detail-mid-inner');
      leftInner.append(makeSep(), clearBtn);
      leftWing.append(leftInner);

      const rightWing = node('span', undefined, 'detail-mid-wing detail-mid-right');
      rightWing.setAttribute('aria-hidden', 'true');
      const rightInner = node('span', undefined, 'detail-mid-inner');
      rightInner.append(backBtn, makeSep());
      rightWing.append(rightInner);

      filterWings = [leftWing, rightWing];
      detailSwitcher.append(leftWing, makeSep('detail-sep-center'), rightWing);
    } else {
      const tailWing = node('span', undefined, 'detail-mid-wing detail-mid-tail');
      tailWing.setAttribute('aria-hidden', 'true');
      const tailInner = node('span', undefined, 'detail-mid-inner');
      tailInner.append(makeSep(), clearBtn, makeSep(), backBtn);
      tailWing.append(tailInner);

      filterWings = [tailWing];
      detailSwitcher.append(tailWing);
    }
  }

  rightTabs.forEach((t, idx) => {
    if (idx > 0) detailSwitcher.append(makeSep());
    detailSwitcher.append(makeTabButton(t));
  });

  const rules = node('button', undefined, 'detail-tab detail-rules');
  rules.type = 'button';
  rules.setAttribute('data-open-rules', '');
  const hint = node('span', '点击跳转', 'detail-tab-meta');
  hint.setAttribute('aria-hidden', 'true');
  rules.append(node('span', '判断依据', 'detail-tab-head'), hint);
  detailSwitcher.append(makeSep(), rules);

  detailSlider = node('span', undefined, 'detail-tab-slider');
  detailSlider.setAttribute('aria-hidden', 'true');
  detailSwitcher.append(detailSlider);

  detailBar.append(detailSwitcher);

  listHost = node('div', undefined, 'detail-list-host');

  detailSec.append(detailBar, listHost);
  sections.push(detailSec);

  syncView();

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (!sliderTrackRaf) syncDetailSlider(true);
    });
    ro.observe(detailSwitcher);
  }

  return sections;
}

function buildPlatformUsageBlock(group) {
  const displayName = platformDisplayName(group.name);
  const block = node('div', undefined, 'platform-usage-block');
  block.id = platformGuideId(group.name);

  const heading = node('h3', displayName, 'platform-usage-title');
  if (group.currencyLabel) {
    heading.append(node('span', `（${group.currencyLabel}）`, 'sr-only'));
  }
  block.append(heading);

  const arrowOrder = shuffledArrowOrder();

  if (group.url) {
    // BiliBili 网页直达大字流程：点击网址（超链接）→ 登录账号 → 查看「消费明细」→ 调整消费时间
    const flow = node('div', undefined, 'bili-flow');
    const link = node('a', '点击网址', 'bili-flow-link');
    link.href = group.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    flow.append(
      link,
      cartoonArrowSvg(arrowOrder[0]),
      node('span', '登录账号', 'bili-flow-step'),
      cartoonArrowSvg(arrowOrder[1]),
      node('span', '查看「消费明细」', 'bili-flow-step'),
      cartoonArrowSvg(arrowOrder[2]),
      node('span', '调整消费时间', 'bili-flow-step'),
    );
    block.append(flow);
    if (group.name === 'B站') {
      block.append(node('span', '打开 B站交易记录页', 'sr-only'));
    }
    return block;
  }

  const photoSteps = PLATFORM_PHOTO_STEPS[displayName];
  if (photoSteps) {
    const stripWrap = node('div', undefined, 'step-strip-scroll');
    const strip = node('div', undefined, 'step-strip');
    photoSteps.forEach((step, idx) => {
      if (idx > 0) strip.append(cartoonArrowSvg(arrowOrder[(idx - 1) % arrowOrder.length]));
      const card = node('figure', undefined, `step-photo-card step-tilt-${idx}`);
      const frame = node('div', undefined, 'step-photo-frame');
      const img = node('img', undefined, 'step-photo-img');
      img.src = step.src;
      img.alt = step.alt;
      img.loading = 'lazy';
      frame.append(img);
      const cap = node('figcaption', step.caption, 'step-photo-caption');
      card.append(frame, cap);
      strip.append(card);
    });
    stripWrap.append(strip);
    block.append(stripWrap);
    return block;
  }

  const steps = node('ol', undefined, 'guide-steps');
  for (const step of group.steps ?? []) steps.append(node('li', String(step)));
  block.append(steps);
  return block;
}

function guideSection(result, bridge = {}) {
  const platformGuides = result.platformRecharges ?? [];
  if (!platformGuides.length) return null;

  const allRows = platformGuides
    .flatMap(group => {
      const displayName = platformDisplayName(group.name);
      return (group.rows ?? []).map(row => ({
        交易时间: row.交易时间 || '',
        交易对方: row.交易对方 || displayName,
        商品: row.商品 || '',
        支付方式: row.支付方式 || '—',
        金额: platformRowCents(row) / 100,
        _platformName: displayName,
      }));
    })
    .sort((a, b) => String(b.交易时间).localeCompare(String(a.交易时间)));

  const section = node('section', undefined, 'res-section wb-guide-section');
  section.id = 'wb-guide';
  section.append(node('span', '看到虚拟货币充值', 'sr-only'));
  section.append(node('h2', '虚拟币账单核对', 'reveal-title'));

  const sub = node('p', undefined, 'guide-subtitle');
  sub.append(
    node('span', '现金账单只查到了购买虚拟币记录'),
    node('span', '虚拟币的用途需要在对应平台上进一步查询'),
  );
  section.append(sub);

  const gState = {
    tab: 'records',
    merchant: '',
  };
  let prevTab = '';
  let prevHasMerchant = false;
  let enteredView = reducedMotion() || typeof IntersectionObserver !== 'function';
  let sliderTrackRaf = 0;
  let amountRaf = 0;
  let displayedCents = 0;
  let targetCents = 0;

  const detailBar = node('div', undefined, 'detail-bar guide-switch-bar');
  const switcher = node('div', undefined, enteredView ? 'detail-switcher guide-switcher' : 'detail-switcher guide-switcher is-amount-pending');
  switcher.setAttribute('role', 'tablist');
  switcher.setAttribute('aria-label', '切换虚拟币交易记录与用途查询');

  const makeSep = (extraClass = '') => {
    const sep = node('span', '|', extraClass ? `detail-sep ${extraClass}` : 'detail-sep');
    sep.setAttribute('aria-hidden', 'true');
    return sep;
  };

  // 左 tab：交易记录（选中时横线下显示总金额并伴随数字增加动画）
  const recBtn = node('button', undefined, 'detail-tab guide-tab');
  recBtn.type = 'button';
  recBtn.setAttribute('role', 'tab');
  recBtn.setAttribute('aria-selected', 'true');
  const recHead = node('span', `交易记录(${allRows.length}笔)`, 'detail-tab-head');
  const recMeta = node('span', undefined, 'detail-tab-meta');
  const recAmount = node('span', '¥0.00', 'detail-tab-amount');
  recMeta.append(recAmount);
  recBtn.append(recHead, recMeta);

  // 右 tab：用途查询（无金额行）
  const usageBtn = node('button', undefined, 'detail-tab guide-tab');
  usageBtn.type = 'button';
  usageBtn.setAttribute('role', 'tab');
  usageBtn.setAttribute('aria-selected', 'false');
  const usageHead = node('span', '用途查询', 'detail-tab-head');
  usageBtn.append(usageHead);

  // 中间商户筛选两翼：显示全部商户 | 返回（与相关支出明细完全一致的两阶段动效）
  const clearBtn = node('button', '显示全部商户', 'detail-action-link');
  clearBtn.type = 'button';
  clearBtn.tabIndex = -1;

  const backBtn = node('button', '返回', 'detail-action-link');
  backBtn.type = 'button';
  backBtn.tabIndex = -1;

  const leftWing = node('span', undefined, 'detail-mid-wing detail-mid-left');
  leftWing.setAttribute('aria-hidden', 'true');
  const leftInner = node('span', undefined, 'detail-mid-inner');
  leftInner.append(makeSep(), clearBtn);
  leftWing.append(leftInner);

  const rightWing = node('span', undefined, 'detail-mid-wing detail-mid-right');
  rightWing.setAttribute('aria-hidden', 'true');
  const rightInner = node('span', undefined, 'detail-mid-inner');
  rightInner.append(backBtn, makeSep());
  rightWing.append(rightInner);

  const slider = node('span', undefined, 'detail-tab-slider');
  slider.setAttribute('aria-hidden', 'true');

  switcher.append(recBtn, leftWing, makeSep('detail-sep-center'), rightWing, usageBtn, slider);
  detailBar.append(switcher);

  // 子面板 1：交易记录表格
  const recordsPanel = node('div', undefined, 'guide-panel guide-panel-records');
  // 子面板 2：用途查询（保持挂载以便单测与快速切换，通过 hidden 控制显隐）
  const usagePanel = node('div', undefined, 'guide-panel guide-panel-usage');
  usagePanel.hidden = true;
  for (const group of platformGuides) {
    usagePanel.append(buildPlatformUsageBlock(group));
  }

  section.append(detailBar, recordsPanel, usagePanel);

  function stopSliderTrack() {
    if (sliderTrackRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(sliderTrackRaf);
      sliderTrackRaf = 0;
    }
  }

  function syncSlider(instant = false) {
    const activeBtn = gState.tab === 'usage' ? usageBtn : recBtn;
    const width = activeBtn.offsetWidth || 0;
    if (!width) return;
    const left = activeBtn.offsetLeft || 0;
    if (instant || reducedMotion()) {
      setStyle(slider, 'transition', 'none');
      setStyle(slider, 'width', `${width}px`);
      setStyle(slider, 'transform', `translate3d(${left}px, 0, 0)`);
      toggleClass(slider, 'is-ready', true);
      void slider.offsetWidth;
      setStyle(slider, 'transition', '');
    } else {
      setStyle(slider, 'width', `${width}px`);
      setStyle(slider, 'transform', `translate3d(${left}px, 0, 0)`);
      toggleClass(slider, 'is-ready', true);
    }
  }

  function trackSliderDuringWing(durationMs = 560) {
    stopSliderTrack();
    if (reducedMotion() || typeof requestAnimationFrame !== 'function') {
      syncSlider(true);
      return;
    }
    const start = performance.now();
    const tick = now => {
      syncSlider(true);
      if (now - start < durationMs) {
        sliderTrackRaf = requestAnimationFrame(tick);
      } else {
        sliderTrackRaf = 0;
        syncSlider(true);
      }
    };
    sliderTrackRaf = requestAnimationFrame(tick);
  }

  function stopAmount() {
    if (amountRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(amountRaf);
      amountRaf = 0;
    }
  }

  function animateAmount(fromCents, toCents, duration = 430) {
    stopAmount();
    if (reducedMotion() || typeof requestAnimationFrame !== 'function' || fromCents === toCents) {
      displayedCents = toCents;
      recAmount.textContent = `¥${money(toCents / 100)}`;
      return;
    }
    const startTime = performance.now();
    const delta = toCents - fromCents;
    displayedCents = fromCents;
    recAmount.textContent = `¥${money(fromCents / 100)}`;
    const tick = now => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = p >= 1 ? toCents : Math.round(fromCents + delta * eased);
      displayedCents = val;
      recAmount.textContent = `¥${money(val / 100)}`;
      if (p < 1) {
        amountRaf = requestAnimationFrame(tick);
      } else {
        amountRaf = 0;
      }
    };
    amountRaf = requestAnimationFrame(tick);
  }

  function syncGuideView(isUserAction = false) {
    const hasMerchant = Boolean(gState.merchant);
    const tabChanged = Boolean(prevTab) && prevTab !== gState.tab;
    const merchantChanged = prevHasMerchant !== hasMerchant;
    const isRecords = gState.tab === 'records';

    if (isUserAction && !enteredView) {
      enteredView = true;
      toggleClass(switcher, 'is-amount-pending', false);
    }

    const filteredRows = hasMerchant
      ? allRows.filter(r => r._platformName === gState.merchant)
      : allRows;
    const sumCents = filteredRows.reduce((sum, r) => sum + centsOf(r), 0);
    targetCents = sumCents;

    recHead.textContent = `交易记录(${filteredRows.length}笔)`;
    recBtn.setAttribute('aria-selected', String(isRecords));
    usageBtn.setAttribute('aria-selected', String(!isRecords));
    toggleClass(recBtn, 'is-active', isRecords);
    toggleClass(usageBtn, 'is-active', !isRecords);

    if (isRecords) {
      if (!enteredView) {
        stopAmount();
        displayedCents = 0;
        recAmount.textContent = '¥0.00';
      } else if (tabChanged) {
        animateAmount(0, sumCents, 440);
      } else if (merchantChanged || (isUserAction && displayedCents !== sumCents)) {
        animateAmount(displayedCents, sumCents, 400);
      } else {
        stopAmount();
        displayedCents = sumCents;
        recAmount.textContent = `¥${money(sumCents / 100)}`;
      }
    } else {
      stopAmount();
    }

    toggleClass(switcher, 'is-filtered', hasMerchant);
    leftWing.setAttribute('aria-hidden', String(!hasMerchant));
    rightWing.setAttribute('aria-hidden', String(!hasMerchant));
    clearBtn.tabIndex = hasMerchant ? 0 : -1;
    backBtn.tabIndex = hasMerchant ? 0 : -1;

    if (merchantChanged) {
      trackSliderDuringWing(560);
    } else if (tabChanged) {
      stopSliderTrack();
      syncSlider(false);
    } else {
      syncSlider(true);
    }

    prevTab = gState.tab;
    prevHasMerchant = hasMerchant;

    recordsPanel.hidden = !isRecords;
    usagePanel.hidden = isRecords;

    if (!filteredRows.length) {
      recordsPanel.replaceChildren(node('p', `暂无属于「${gState.merchant}」的虚拟币充值记录，点击上方「显示全部商户」可查看全部。`, 'empty'));
    } else {
      recordsPanel.replaceChildren(
        tableScroll(
          filteredRows.map(displayRowCells),
          displayColumns,
          '虚拟币充值交易记录',
        ),
      );
    }
  }

  recBtn.addEventListener('click', () => {
    if (gState.tab === 'records') return;
    gState.tab = 'records';
    syncGuideView(true);
  });

  usageBtn.addEventListener('click', () => {
    if (gState.tab === 'usage') return;
    gState.tab = 'usage';
    syncGuideView(true);
  });

  clearBtn.addEventListener('click', () => {
    gState.merchant = '';
    syncGuideView(true);
    bridge.syncMerchantHighlight?.();
  });

  backBtn.addEventListener('click', () => {
    bridge.scrollToCharts?.();
  });

  bridge.getPlatformMerchant = () => gState.merchant;
  bridge.clearPlatformMerchant = () => {
    if (!gState.merchant) return;
    gState.merchant = '';
    syncGuideView(false);
  };
  bridge.selectPlatform = name => {
    const next = gState.merchant === name ? '' : name;
    gState.merchant = next;
    gState.tab = 'records';
    syncGuideView(true);
    if (next && typeof section.scrollIntoView === 'function') {
      section.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  };

  syncGuideView(false);

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (!sliderTrackRaf) syncSlider(true);
    });
    ro.observe(switcher);
  }

  if (!enteredView && typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        enteredView = true;
        toggleClass(switcher, 'is-amount-pending', false);
        syncSlider(true);
        if (gState.tab === 'records') animateAmount(0, targetCents, 440);
        io.disconnect();
        break;
      }
    }, { threshold: 0.08 });
    io.observe(section);
  }

  return section;
}

function unclearSection(rows) {
  if (!rows || !rows.length) return null;
  const section = node('section', undefined, 'res-section');
  section.id = 'wb-unclear';
  section.append(node('h2','用途待确认','reveal-title'));
  const sumCents = rows.reduce((sum, r) => sum + centsOf(r), 0);
  const summary = node('p', undefined, 'unclear-summary');
  summary.append(
    node('span', `${rows.length}笔`, 'unclear-count'),
    node('span', `¥${money(sumCents / 100)}`, 'unclear-amount'),
  );
  section.append(summary);
  section.append(tableScroll(rows.map(displayRowCells), displayColumns, '用途待确认，可横向滚动'));
  return section;
}

export function renderResult(root, result) {
  const bridge = {};
  const guide = guideSection(result, bridge);
  const unclear = unclearSection(result.unclear ?? []);
  const nodes = [...buildChartsAndDetails(result, bridge)];
  if (guide) nodes.push(guide);
  if (unclear) nodes.push(unclear);
  root.replaceChildren(...nodes);
  return { selectLevel: level => bridge.selectLevel?.(level) };
}
