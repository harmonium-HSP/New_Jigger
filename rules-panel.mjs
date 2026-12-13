import {installRulesResistance} from './rules-resistance.mjs';
import {nightHours, standardTiers} from './analysis/grouping.mjs';

const groups = ['all', 'priority', 'general'];
const motion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function formatHour(hour) {
  return `${String(hour).padStart(2, '0')}:00`;
}

function createRules() {
  const stage = document.createElement('div');
  stage.className = 'rules-stage';
  stage.innerHTML = `
    <article id="judgment-rules" aria-labelledby="rules-title">
      <svg width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter id="rules-ink" color-interpolation-filters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".48" numOctaves="2" seed="23" result="grain"/>
            <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.65" xChannelSelector="R" yChannelSelector="G" result="edge"/>
            <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .26 0 0 0 .84"/>
            <feComposite in="edge" operator="in"/>
          </filter>
        </defs>
      </svg>
      <section>
        <h2 id="rules-title">通过消费用途判定核对等级</h2>
        <p>核对范围包括四类消费：游戏充值、卡牌盲盒、视频应用充值和二手交易</p>
        <div class="rules-grid">
          <div class="rule-card">
            <span>属于上述四类消费之一，且符合短时连扣、深夜支出或标准档位中的任一项</span>
            <strong>重点核对</strong>
          </div>
          <div class="rule-card">
            <span>属于上述四类消费之一，但不符合短时连扣、深夜支出或标准档位中的任何一项</span>
            <strong>一般核对</strong>
          </div>
          <div class="rule-card">
            <span>账单信息不足，无法确定消费用途</span>
            <strong>用途待确认</strong>
          </div>
        </div>
      </section>
      <section>
        <div class="rules-conditions">
          <h2 tabindex="0" aria-describedby="rules-condition-hint">判定为重点核对的条件</h2>
          <span class="rules-hint" id="rules-condition-hint">满足其一即可</span>
        </div>
        <div class="rules-grid">
          <div class="rule-card">
            <span>同品类相邻两笔支出间隔不超过</span>
            <b class="rules-value">10 分钟</b>
            <strong>短时连扣</strong>
          </div>
          <div class="rule-card">
            <span>付款时间在以下时段内（不含结束时间）</span>
            <b class="rules-value"><span>${formatHour(nightHours.start)}</span><wbr><span>至次日${formatHour(nightHours.end)}</span></b>
            <strong>深夜支出</strong>
          </div>
          <div class="rule-card">
            <span>单笔金额为以下任一档位（元）</span>
            <b class="rules-value rules-tiers"><span>${standardTiers.join('、</span><span>')}</span></b>
            <strong>标准档位</strong>
          </div>
        </div>
      </section>
      <section>
        <h2 class="rules-statistics">统计口径：<span>相关支出 = 重点核对 + 一般核对</span></h2>
        <div class="rules-totals" hidden></div>
        <p>图表统计相关支出和平台虚拟币充值，剔除已退款的交易<br>同一笔交易即使出现在多个来源或符合多个条件，也只计一次</p>
        <p>已退款和用途待确认的交易不计入相关支出<br>平台虚拟币的实际用途，请到平台核实</p>
      </section>
      <footer>
        <p>仅凭账单无法判断实际付款人，也无法保证识别所有相关消费，请结合订单和平台记录逐笔核实</p>
      </footer>
    </article>`;
  // Resolve the fragment against this document, not the external stylesheet.
  for (const title of stage.querySelectorAll('h2, strong, .rules-value')) title.style.filter = 'url("#rules-ink")';
  return stage;
}

function equation(summary, key, unit) {
  const line = document.createElement('p');
  const decimals = key === 'amount' ? 2 : 0;
  if (key === 'count') line.append('在本次导入的账单中：', document.createElement('br'));
  groups.forEach((group, index) => {
    const term = document.createElement('span');
    const number = document.createElement('b');
    const value = summary[group][key].toFixed(decimals);
    number.dataset.target = value;
    number.textContent = value;
    term.append(['', ' = ', ' + '][index], number, unit);
    line.append(term);
  });
  return line;
}

function countUp(line, delay) {
  const numbers = [...line.querySelectorAll('b[data-target]')];
  if (numbers.length !== 3) return;
  // Round each component in whole transactions or cents before adding it.
  const decimals = numbers[0].dataset.target.includes('.') ? 2 : 0;
  const scale = 10 ** decimals;
  const targets = numbers.slice(1).map(number => Math.round(Number(number.dataset.target) * scale));
  const start = performance.now() + delay;
  function frame(time) {
    if (!line.isConnected) return;
    const progress = motion() ? Math.min(1, Math.max(0, (time - start) / 760)) : 1;
    const fraction = 1 - (1 - progress) ** 3;
    const [priority, general] = targets.map(target => Math.round(target * fraction));
    const values = [priority + general, priority, general];
    numbers.forEach((number, index) => {
      number.textContent = (values[index] / scale).toFixed(decimals);
    });
    if (progress < 1) requestAnimationFrame(frame);
  }
  frame(start);
}

function reveal(stage, edge) {
  const pending = [...stage.querySelectorAll('h2:not(.shown), p:not(.shown), .rule-card:not(.shown)')];
  const visible = pending.filter(line => {
    const rect = line.getBoundingClientRect();
    return rect.height && rect.top < innerHeight && rect.bottom > Math.max(0, edge);
  });
  visible.forEach((line, index) => {
    line.classList.add('shown');
    if (!motion()) return;
    const delay = index * 80;
    line.animate([{transform: 'translateY(.85em)', clipPath: 'inset(0 0 100% 0)'},
      {transform: 'none', clipPath: 'inset(0)'}],
    {duration: 540, delay, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards'});
    countUp(line, delay);
  });
}

function installRoller(tab) {
  const roller = document.createElement('span');
  roller.className = 'rules-roller';
  roller.setAttribute('aria-hidden', 'true');
  roller.innerHTML = '<span>规则覆盖</span><span>判定规则</span>';
  tab.replaceChildren(roller);
  tab.setAttribute('aria-label', '规则覆盖');
}

export function initRulesPanel() {
  const panel = document.querySelector('#wb-panel-coverage');
  const paper = panel.querySelector('.wb-paper-shell');
  const nav = document.querySelector('#wb-nav');
  const tab = document.querySelector('#wb-tab-coverage');
  const stage = createRules();
  const totals = stage.querySelector('.rules-totals');
  paper.after(stage);
  installRoller(tab);
  let previous = null;
  let pinnedBoundary = null;
  const active = () => panel.getClientRects().length > 0;
  const edge = () => paper.getBoundingClientRect().bottom;
  const boundary = () => scrollY + edge();
  const tail = () => Math.max(0, boundary() - innerHeight);
  const isOpen = () => active() && edge() <= innerHeight / 2;
  const go = (top, smooth = true) => window.scrollTo({top, behavior: smooth && motion() ? 'smooth' : 'instant'});

  function unpin() {
    pinnedBoundary = null;
  }

  function sync() {
    const shown = active();
    if (!shown) {
      resetResistance();
      unpin();
    }
    // Keep direct entry aligned through late font, table and mobile layout changes.
    if (pinnedBoundary !== null) {
      const target = boundary();
      if (Math.abs(target - pinnedBoundary) > .01) {
        pinnedBoundary = target;
        go(Math.ceil(target), false);
      } else if (Math.abs(edge()) > 1) unpin();
    }
    const bottom = shown ? edge() : Infinity;
    const arrived = bottom <= 0;
    const lifting = !arrived && bottom < innerHeight;
    if (lifting) nav.style.setProperty('--rules-lift', `${bottom - innerHeight}px`);
    else nav.style.removeProperty('--rules-lift');
    nav.classList.toggle('rules-lifting', lifting);
    nav.classList.toggle('rules-red', arrived);
    if (tab.classList.contains('rules-half') !== arrived) {
      tab.classList.toggle('rules-half', arrived);
      tab.setAttribute('aria-label', arrived ? '判定规则' : '规则覆盖');
    }
    if (bottom > innerHeight + 1) previous = null;
    if (bottom < innerHeight) reveal(stage, bottom);
  }

  function update(summary) {
    const valid = groups.every(key => Number.isSafeInteger(summary?.[key]?.count) &&
      Number.isFinite(summary[key].amount));
    totals.hidden = !valid;
    if (valid) totals.replaceChildren(equation(summary, 'count', '笔'), equation(summary, 'amount', '元'));
    else totals.replaceChildren();
    sync();
  }

  function open() {
    resetResistance();
    if (!active()) return;
    if (edge() >= innerHeight - 1) previous = scrollY;
    pinnedBoundary = boundary();
    go(Math.ceil(pinnedBoundary), false);
    sync();
  }

  function back() {
    resetResistance();
    return returnToPaper();
  }

  function returnToPaper() {
    if (!isOpen()) return false;
    unpin();
    go(Math.min(previous ?? tail(), tail()));
    return true;
  }

  function top() {
    resetResistance();
    previous = null;
    unpin();
    if (active()) go(0);
  }

  const visibility = new MutationObserver(sync);
  for (const element of [panel, panel.closest('.workbench')]) {
    visibility.observe(element, {attributes: true, attributeFilter: ['hidden']});
  }
  const layout = new ResizeObserver(sync);
  for (const element of [paper, nav, panel]) layout.observe(element);
  window.addEventListener('scroll', sync, {passive: true});
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(type, unpin, {passive: true});
  }
  window.addEventListener('resize', sync);
  // Resistance has already reset on leave; preserve its return momentum guard.
  const resetResistance = installRulesResistance({panel, edge, back: returnToPaper});
  sync();
  return {update, open, back, sync, top, isOpen};
}
