import { analyzeFile } from './analysis.mjs';
import { markCategory, refundRows, summarize } from './analysis/grouping.mjs';
import { initRulesPanel } from './rules-panel.mjs';
import { slideDoor } from './door-motion.mjs';
import { prepareOverview, prepareHeroLinks } from './intro-motion.mjs';
import { initResultMotion } from './result-motion.mjs';
import { coverage } from './analysis/evidence.mjs';
import { renderResult, evidenceRows, evidenceCsv, evidenceWorkbook } from './results.mjs';

const byId = id => document.getElementById(id);
const viewHome = byId('view-home');
const viewWorkbench = byId('view-workbench');
const input = byId('file-input');
const zone = byId('drop-zone');
const importSquareHit = byId('import-square-hit');
const importCopy = byId('import-copy');
const importTitle = byId('import-title');
const importFormats = byId('import-formats');
const importFilledActions = byId('import-filled-actions');
const importRechoose = byId('import-rechoose');
const importMorphIcon = byId('import-morph-icon');
const importFileIcon = byId('import-file-icon');
const ifiXlsxMark = byId('ifi-xlsx-mark');
const ifiCsvMark = byId('ifi-csv-mark');
const ifiLabel = byId('ifi-label');
const openWorkbenchBtn = byId('open-workbench');
const heroResumeBtn = byId('hero-resume-btn');
const heroResumeSep = byId('hero-resume-sep');
const results = byId('results');
const status = byId('status');
const coverageList = byId('coverage-list');
const jingeCenter = byId('jinge-center');
const jingeSecNav = byId('jinge-sec-nav');
const jingeSecTrack = byId('jinge-sec-track');
const coverageSearchWrap = byId('jinge-cov-search');
const coverageSearch = byId('coverage-search');
const covSearchBtn = byId('cov-search-btn');
const coverageEmpty = byId('coverage-empty');
const wbNav = byId('wb-nav');
const wbHome = byId('wb-home');
const wbEmpty = byId('wb-empty');
const jingeTabInk = byId('jinge-tab-ink');
const wbPanelHome = byId('wb-panel-home');
const wbPanelResults = byId('wb-panel-results');
const wbPanelCoverage = byId('wb-panel-coverage');
const jingeHeadline = byId('jinge-headline');
const jingeSubFilled = byId('jinge-sub-filled');
const jingeSubEmpty = byId('jinge-sub-empty');
const jingeGoUnclear = byId('jinge-go-unclear');
const jingeGoUnclearBase = byId('jinge-go-unclear-base');
const jingeGoUnclearFx = byId('jinge-go-unclear-fx');
const jingeUnclearSep = byId('jinge-unclear-sep');
const jingeGoImport = byId('jinge-go-import');
const jingeGoImportEmpty = byId('jinge-go-import-empty');
const jingeExport = byId('jinge-export');
const jingeExportBtn = byId('jinge-export-btn');
const jingeExportMenu = byId('jinge-export-menu');
const jingeDlExcel = byId('jinge-dl-excel');
const jingeDlCsv = byId('jinge-dl-csv');

const storeKey = 'jigger:last-result';
const metaKey = 'jigger:last-meta';
const desktopHoverQuery = '(hover: hover) and (min-width: 921px)';
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

// 动效统一令牌（与 styles.css 保持一致）
const MOTION = {
  fast: 160,
  mid: 300,
  flip: 640,
  stageIn: 520,
  stageOut: 280,
  viewerTau: 110,
  easeOut: 'cubic-bezier(0.16, 1, 0.3, 1)',
};

const site = typeof document.querySelector === 'function'
  && typeof location !== 'undefined'
  && typeof matchMedia === 'function';

const matches = query => (site ? matchMedia(query).matches : false);
const isReduced = () => matches(reducedMotionQuery);
const isDesktopHover = () => matches(desktopHoverQuery);
const scrollBehavior = () => (isReduced() ? 'auto' : 'smooth');

let latest = 0;
let current = null;
let summary = null;
let resultView = null;
let rules = null;
let tabRevision = 0;
let currentMeta = null;
let activeWbTab = 'home';
let coverageEntries = coverage;
let coverageControllers = [];
let pendingHomeScroll = '';
let homeScrollY = 0;
let showingJinge = null;
let routeId = 0;
let heroLinksIntro = null;
let overviewIntro = null;
let overviewSeen;
let exportMenuOpen = false;
let carryRedBar = false;
let lastKnownScrollY = 0;
let programmaticScroll = false;
let programmaticScrollTimer = 0;
let centerHandoffTimer = 0;
let covSearchCloseTimer = 0;
let covSearchOpenedAt = 0;
let importMorphCtrl = null;
let importCopySwapTimer = 0;
let secNavModules = [];
let secNavIndex = 0;
let secNavPendingDir = 0;
let secNavAnimTimer = 0;
let secNavScrollLockUntil = 0;
let secNavScrollRaf = 0;

/* ==========================================================================
   滑动填充高亮控制器（规则覆盖朱红滑块 & 首页步骤极光流光滑块共用）
   ========================================================================== */
function createStripController(pill) {
  let activeRow = null;
  let visible = false;

  const positionPill = (row, instant) => {
    if (!site || !pill || !row) return;
    const top = row.offsetTop;
    const height = row.offsetHeight;
    if (instant || isReduced()) {
      pill.style.transition = 'none';
      pill.style.transform = `translate3d(0, ${top}px, 0)`;
      pill.style.height = `${height}px`;
      void pill.offsetHeight;
      pill.style.transition = '';
    } else {
      pill.style.transform = `translate3d(0, ${top}px, 0)`;
      pill.style.height = `${height}px`;
    }
  };

  const activate = (row, instant = false) => {
    if (!row) return;
    const wasVisible = visible;
    if (activeRow && activeRow !== row) {
      activeRow.classList?.remove?.('is-active');
      activeRow.setAttribute('aria-pressed', 'false');
    }
    activeRow = row;
    row.classList?.add?.('is-active');
    row.setAttribute('aria-pressed', 'true');
    positionPill(row, instant || !wasVisible);
    visible = true;
    pill?.classList?.add?.('is-visible');
  };

  const clear = () => {
    if (activeRow) {
      activeRow.classList?.remove?.('is-active');
      activeRow.setAttribute('aria-pressed', 'false');
      activeRow = null;
    }
    visible = false;
    pill?.classList?.remove?.('is-visible');
  };

  const sync = () => {
    if (activeRow && visible) positionPill(activeRow, true);
  };

  return { activate, clear, sync, getActive: () => activeRow };
}

/* ==========================================================================
   规则覆盖与结果持久化
   ========================================================================== */
const platformCoverageEntries = [
  { 词: '哔哩哔哩', 品类: '视频应用充值', 类型: '须配对词', 配对: ['B币', '电池', 'B站'], 分组: 'BiliBili' },
  { 词: 'bilibili', 品类: '视频应用充值', 类型: '须配对词', 配对: ['B币', '电池'], 分组: 'BiliBili' },
  { 词: '上海宽娱数码科技有限公司', 品类: '视频应用充值', 类型: '须配对词', 配对: ['宽娱', 'B币', '电池'], 分组: 'BiliBili' },
  { 词: '抖音', 品类: '视频应用充值', 类型: '须配对词', 配对: ['钻石', '抖币'], 分组: '抖音' },
  { 词: '斗鱼直播', 品类: '视频应用充值', 类型: '须配对词', 配对: ['鱼翅'], 分组: '斗鱼' },
];

function renderCoverage(entries, query = '') {
  coverageEntries = entries;
  coverageControllers = [];
  if (!coverageList) return;
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const mergedEntries = [...entries, ...platformCoverageEntries];
  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? mergedEntries.filter(entry =>
        entry.品类.toLowerCase().includes(q)
        || entry.分组.toLowerCase().includes(q)
        || entry.词.toLowerCase().includes(q)
        || entry.类型.toLowerCase().includes(q)
        || (Array.isArray(entry.配对) && entry.配对.some(w => w.toLowerCase().includes(q))))
    : mergedEntries;

  const groups = new Map();
  for (const entry of filtered) {
    if (!groups.has(entry.分组)) groups.set(entry.分组, []);
    groups.get(entry.分组).push(entry);
  }

  const board = element('div', undefined, 'cov-board');
  const pill = element('div', undefined, 'strip-pill cov-pill');
  pill.setAttribute('aria-hidden', 'true');
  board.append(pill);

  const ctrl = createStripController(pill);
  coverageControllers.push(ctrl);

  let seq = 0;
  const rows = [...groups].map(([label, items]) => {
    seq += 1;
    const numText = String(seq).padStart(2, '0');
    const row = element('button', undefined, 'cov-row');
    row.type = 'button';
    row.setAttribute('aria-pressed', 'false');

    const num = element('span', numText, 'strip-num');
    num.setAttribute('aria-hidden', 'true');

    const title = element('span', undefined, 'strip-title');
    const plain = element('span', label, 'strip-plain');
    const italic = element('span', label, 'strip-italic');
    italic.setAttribute('aria-hidden', 'true');
    title.append(plain, italic);

    const tags = element('span', undefined, 'cov-tags');
    tags.append(...items.map(entry => {
      const tag = element('span', undefined, entry.类型 === '须配对词' ? 'cov-tag is-pair' : 'cov-tag');
      tag.append(element('span', entry.词, 'cov-tag-word'));
      if (entry.类型 === '须配对词') {
        tag.append(element('small', '需配对', 'cov-tag-pair'));
      }
      return tag;
    }));

    row.append(num, title, tags);
    board.append(row);

    if (site) {
      row.addEventListener('mouseenter', () => {
        if (isDesktopHover()) ctrl.activate(row);
      });
      row.addEventListener('focus', () => {
        ctrl.activate(row);
      });
      row.addEventListener('click', () => {
        if (isDesktopHover()) return;
        if (ctrl.getActive() === row) {
          ctrl.clear();
        } else {
          ctrl.activate(row);
          requestAnimationFrame(() => ctrl.sync());
        }
      });
    }
    return row;
  });

  if (site) {
    board.addEventListener('mouseleave', () => {
      if (isDesktopHover()) ctrl.clear();
    });
    board.addEventListener('focusout', event => {
      if (!board.contains(event.relatedTarget)) ctrl.clear();
    });
    if (q && rows[0]) {
      requestAnimationFrame(() => ctrl.activate(rows[0], true));
    }
  }

  coverageList.replaceChildren(board);

  if (coverageEmpty) {
    coverageEmpty.hidden = filtered.length > 0;
  }
}

function swapImportCopy(applyFn, animate = false) {
  clearTimeout(importCopySwapTimer);
  if (!animate || !site || !importCopy || isReduced()) {
    importCopy?.classList?.remove?.('is-swapping-out', 'is-swapping-in');
    applyFn();
    return;
  }
  importCopy.classList.remove('is-swapping-in');
  importCopy.classList.add('is-swapping-out');
  importCopySwapTimer = setTimeout(() => {
    applyFn();
    importCopy.classList.remove('is-swapping-out');
    importCopy.classList.add('is-swapping-in');
    void importCopy.offsetWidth;
    requestAnimationFrame(() => {
      importCopy.classList.remove('is-swapping-in');
    });
  }, 210);
}

function syncFileBar(animateCopy = false) {
  const has = Boolean(current);
  zone?.classList?.toggle?.('has-file', has);
  if (!has) {
    swapImportCopy(() => {
      if (importTitle) importTitle.textContent = '拖入个人对账文件，或点击选择';
      if (importFormats) importFormats.hidden = false;
      if (importFilledActions) importFilledActions.hidden = true;
    }, animateCopy);
    if (heroResumeBtn) heroResumeBtn.hidden = true;
    if (heroResumeSep) heroResumeSep.hidden = true;
    importMorphCtrl?.setHasFile(false);
    return;
  }
  const label = currentMeta?.name || `${current.source}对账文件`;
  const ext = String(currentMeta?.ext || 'XLSX').toUpperCase();
  const isCsv = ext === 'CSV';
  swapImportCopy(() => {
    if (importTitle) importTitle.textContent = label;
    if (importFormats) importFormats.hidden = true;
    if (importFilledActions) importFilledActions.hidden = false;
  }, animateCopy);
  if (importFileIcon) importFileIcon.setAttribute('data-ext', isCsv ? 'csv' : 'xlsx');
  if (ifiLabel) ifiLabel.textContent = isCsv ? 'CSV' : (ext === 'XLS' ? 'XLS' : 'XLSX');
  if (heroResumeBtn) {
    heroResumeBtn.hidden = false;
  }
  if (heroResumeSep) {
    heroResumeSep.hidden = false;
  }
  importMorphCtrl?.setHasFile(true);
}

// Accumulate in cents; the analysis total only includes priority rows.
function overviewSummary(result) {
  if (!result) return null;
  let priorityCount = 0, priorityCents = 0, generalCount = 0, generalCents = 0;
  for (const { rows } of result.groups) {
    for (const row of rows) {
      if (row.判断 === '已退款') continue;
      const cents = Math.round(row.金额 * 100);
      if (row.判断 === '高度疑似') {
        priorityCount++;
        priorityCents += cents;
      } else {
        generalCount++;
        generalCents += cents;
      }
    }
  }
  return {
    all: { count: priorityCount + generalCount, amount: (priorityCents + generalCents) / 100 },
    priority: { count: priorityCount, amount: priorityCents / 100 },
    general: { count: generalCount, amount: generalCents / 100 },
  };
}

function updateResult(result) {
  current = result;
  summary = overviewSummary(result);
  rules?.update(summary);
  if (!result) resultView = null;
}

// Refunds still participate in short-interval checks, but not in totals.
function migrateResult(data) {
  const candidates = [...data.groups.flatMap(group => group.rows), ...data.refunds];
  const names = new Set(candidates.map(row => row.品类));
  const marked = [...names].flatMap(name => markCategory(name, candidates));
  const groups = data.groups.map(group => ({ ...group, ...summarize(group.name, marked) }));
  const count = groups.reduce((sum, group) => sum + group.count, 0);
  const cents = groups.reduce((sum, group) => sum + Math.round(group.amount * 100), 0);
  return { ...data, groups, refunds: refundRows(marked), total: { ...data.total, count, amount: cents / 100 } };
}

function cancelImport() {
  finishOverview();
  overviewSeen = undefined;
  updateResult(null);
  currentMeta = null;
  renderedResultRef = null;
  try {
    sessionStorage.removeItem(storeKey);
    sessionStorage.removeItem(metaKey);
  } catch {
    /* ignore */
  }
  results?.replaceChildren?.();
  if (status) {
    status.classList?.remove?.('is-done');
    status.textContent = '';
  }
  resetWbTabMemory();
  if (heroResumeBtn) heroResumeBtn.hidden = true;
  if (heroResumeSep) heroResumeSep.hidden = true;
  zone?.classList?.remove?.('has-file', 'is-import-hover');
  swapImportCopy(() => {
    if (importTitle) importTitle.textContent = '拖入个人对账文件，或点击选择';
    if (importFormats) importFormats.hidden = false;
    if (importFilledActions) importFilledActions.hidden = true;
  }, true);
  importMorphCtrl?.playCancelReset();
}

function saveResult(result, meta) {
  updateResult(result);
  if (meta) currentMeta = meta;
  try {
    sessionStorage.setItem(storeKey, JSON.stringify(result));
    if (currentMeta) sessionStorage.setItem(metaKey, JSON.stringify(currentMeta));
  } catch {
    /* 存储空间不足时只保留在当前内存 */
  }
  syncFileBar();
}

function restoreResult() {
  if (current) return;
  try {
    const raw = sessionStorage.getItem(storeKey);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data?.ok && Array.isArray(data.groups) && Array.isArray(data.refunds) && data.total) {
      updateResult(migrateResult(data));
    }
    const rawMeta = sessionStorage.getItem(metaKey);
    if (rawMeta) currentMeta = JSON.parse(rawMeta);
  } catch {
    updateResult(null);
    currentMeta = null;
  }
  syncFileBar();
}

function setExportMenu(open) {
  exportMenuOpen = Boolean(open);
  if (!jingeExportMenu || !jingeExportBtn) return;
  jingeExportMenu.classList?.toggle?.('is-open', exportMenuOpen);
  jingeExportMenu.setAttribute('aria-hidden', String(!exportMenuOpen));
  jingeExportBtn.setAttribute('aria-expanded', String(exportMenuOpen));
  if (jingeDlExcel) jingeDlExcel.tabIndex = exportMenuOpen ? 0 : -1;
  if (jingeDlCsv) jingeDlCsv.tabIndex = exportMenuOpen ? 0 : -1;
}

function overviewNumber(value) {
  const number = document.createElement('span');
  number.className = 'jh-number';
  number.textContent = String(value);
  return number;
}

function renderOverviewLine(container, { count, amount }, prefix, label) {
  const first = document.createElement('span');
  const second = document.createElement('span');
  first.className = second.className = 'jh-clause';
  first.append(prefix, overviewNumber(count), ' 笔' + label + '，');
  second.append('共 ', overviewNumber(amount.toFixed(2)), ' 元');
  container.replaceChildren(first, second);
}

function syncJingeHero() {
  if (!jingeHeadline) return;
  const breakdown = byId('jh-breakdown');
  breakdown.hidden = !summary?.all.count;
  if (!summary) {
    jingeHeadline.textContent = '还没有分析结果';
    if (jingeSubFilled) jingeSubFilled.hidden = true;
    if (jingeSubEmpty) jingeSubEmpty.hidden = false;
    if (jingeExport) jingeExport.hidden = true;
    setExportMenu(false);
    return;
  }
  const { all, priority } = summary;
  const unclearCount = current.unclear?.length ?? 0;
  if (all.count) {
    renderOverviewLine(jingeHeadline, all, '', '相关支出');
    renderOverviewLine(breakdown, priority, '其中 ', '重点核对');
  } else {
    jingeHeadline.textContent = '未筛出相关支出';
  }

  if (jingeGoUnclear) {
    jingeGoUnclear.hidden = unclearCount === 0;
    if (unclearCount > 0) {
      const label = `${unclearCount} 笔用途待确认`;
      if (jingeGoUnclearBase && jingeGoUnclearFx) {
        jingeGoUnclearBase.textContent = label;
        jingeGoUnclearFx.textContent = label;
      } else {
        jingeGoUnclear.textContent = label;
      }
    }
  }
  if (jingeUnclearSep) {
    jingeUnclearSep.hidden = unclearCount === 0;
  }
  if (jingeSubFilled) jingeSubFilled.hidden = false;
  if (jingeSubEmpty) jingeSubEmpty.hidden = true;
  if (jingeExport) jingeExport.hidden = false;
}

const wbTabMemory = {
  home: { scrollY: 0 },
  results: { scrollY: 0, merchantScrollTop: 0, trendScrollLeft: 0 },
  coverage: { scrollY: 0 },
};
let renderedResultRef = null;
let resultsTitleObserver = null;
const titleRevealStates = new Map();

function resetWbTabMemory() {
  wbTabMemory.home.scrollY = 0;
  wbTabMemory.results.scrollY = 0;
  wbTabMemory.results.merchantScrollTop = 0;
  wbTabMemory.results.trendScrollLeft = 0;
  wbTabMemory.coverage.scrollY = 0;
}

function saveWbTabState() {
  if (!site || !viewWorkbench || viewWorkbench.hidden) return;
  const mem = wbTabMemory[activeWbTab];
  if (!mem) return;
  mem.scrollY = window.scrollY;
  if (activeWbTab === 'results' && wbPanelResults && !wbPanelResults.hidden) {
    const mList = wbPanelResults.querySelector('.merchant-list');
    const tScroll = wbPanelResults.querySelector('.trend-scroll');
    if (mList) mem.merchantScrollTop = mList.scrollTop;
    if (tScroll) mem.trendScrollLeft = tScroll.scrollLeft;
  }
}

function restoreWbTabState(tab) {
  if (!site) return;
  const mem = wbTabMemory[tab];
  if (!mem) return;
  if (tab === 'results' && wbPanelResults) {
    const mList = wbPanelResults.querySelector('.merchant-list');
    const tScroll = wbPanelResults.querySelector('.trend-scroll');
    if (mList) mList.scrollTop = mem.merchantScrollTop || 0;
    if (tScroll) tScroll.scrollLeft = mem.trendScrollLeft || 0;
  }
  window.scrollTo({ top: mem.scrollY || 0, behavior: 'auto' });
  syncJingeBarScroll();
}

function setupResultsTitleReveal() {
  if (!site || !wbPanelResults) return;
  if (resultsTitleObserver) {
    resultsTitleObserver.disconnect();
    resultsTitleObserver = null;
  }
  wbPanelResults.classList.add('has-title-reveal');
  const modules = [...wbPanelResults.querySelectorAll('.chart-frame-merchant, .chart-frame-time, #wb-evidence, #wb-guide, #wb-unclear')];
  if (!modules.length) return;

  const states = titleRevealStates;
  states.clear();
  const updateTitle = mod => {
    const st = states.get(mod);
    if (!st || !st.title) return;
    st.title.classList.toggle('is-shown', st.inView || st.interacting);
  };

  for (const mod of modules) {
    const title = mod.querySelector('.reveal-title');
    if (!title) continue;
    states.set(mod, { title, inView: false, interacting: false });
    if (!mod.dataset.revealBound) {
      mod.dataset.revealBound = '1';
      mod.addEventListener('mouseenter', () => {
        const st = states.get(mod);
        if (!st) return;
        st.interacting = true;
        updateTitle(mod);
      });
      mod.addEventListener('mouseleave', () => {
        const st = states.get(mod);
        if (!st) return;
        st.interacting = false;
        updateTitle(mod);
      });
      mod.addEventListener('focusin', () => {
        const st = states.get(mod);
        if (!st) return;
        st.interacting = true;
        updateTitle(mod);
      });
      mod.addEventListener('focusout', event => {
        if (mod.contains(event.relatedTarget)) return;
        const st = states.get(mod);
        if (!st) return;
        st.interacting = false;
        updateTitle(mod);
      });
    }
  }

  const syncViewportVisibility = () => {
    const vh = window.innerHeight || 900;
    for (const [mod, st] of states) {
      if (mod.hidden) {
        st.inView = false;
      } else {
        const r = mod.getBoundingClientRect();
        st.inView = r.height > 0 && r.bottom > vh * 0.08 && r.top < vh * 0.92;
      }
      updateTitle(mod);
    }
  };

  if (typeof IntersectionObserver === 'function') {
    resultsTitleObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const st = states.get(entry.target);
        if (!st) continue;
        st.inView = entry.isIntersecting;
        updateTitle(entry.target);
      }
    }, { threshold: [0, 0.06, 0.16], rootMargin: '-6% 0px -8% 0px' });
    for (const mod of states.keys()) {
      resultsTitleObserver.observe(mod);
    }
  }

  syncViewportVisibility();
  requestAnimationFrame(syncViewportVisibility);
}

function markProgrammaticScroll() {
  programmaticScroll = true;
  clearTimeout(programmaticScrollTimer);
  programmaticScrollTimer = setTimeout(() => {
    programmaticScroll = false;
  }, 150);
}

function syncJingeTabInk(instant = false) {
  if (!site || !jingeTabInk) return;
  const activeBtn = document.querySelector(`.jinge-nav-link[data-wb-tab="${activeWbTab}"]`);
  if (!activeBtn) return;
  const width = activeBtn.offsetWidth || 0;
  if (!width) return;
  const left = activeBtn.offsetLeft || 0;
  if (instant || isReduced()) {
    jingeTabInk.style.transition = 'none';
    jingeTabInk.style.width = `${width}px`;
    jingeTabInk.style.transform = `translate3d(${left}px, 0, 0)`;
    jingeTabInk.classList.add('is-ready');
    void jingeTabInk.offsetWidth;
    jingeTabInk.style.transition = '';
  } else {
    jingeTabInk.style.width = `${width}px`;
    jingeTabInk.style.transform = `translate3d(${left}px, 0, 0)`;
    jingeTabInk.classList.add('is-ready');
  }
}

function syncCovSearchValueState() {
  if (!coverageSearchWrap || !coverageSearch) return;
  const hasVal = coverageSearch.value.trim().length > 0;
  coverageSearchWrap.classList?.toggle?.('has-value', hasVal);
  if (covSearchBtn) {
    covSearchBtn.setAttribute('aria-label', hasVal ? '清空搜索关键词' : '聚焦搜索框');
  }
}

function openCovSearch() {
  if (!site || !coverageSearchWrap) return;
  clearTimeout(covSearchCloseTimer);
  coverageSearchWrap.classList.remove('is-leaving', 'was-paper', 'was-red', 'has-lens');
  coverageSearchWrap.classList.remove('is-open');
  void coverageSearchWrap.offsetWidth;
  coverageSearchWrap.classList.add('is-open');
  coverageSearchWrap.setAttribute('aria-hidden', 'false');
  covSearchOpenedAt = performance.now();
  if (coverageSearch) coverageSearch.tabIndex = 0;
  if (covSearchBtn) covSearchBtn.tabIndex = 0;
  syncCovSearchValueState();
}

function closeCovSearch(immediate = false, wasRed = false) {
  if (!site || !coverageSearchWrap) return;
  clearTimeout(covSearchCloseTimer);
  if (coverageSearch) {
    coverageSearch.tabIndex = -1;
    coverageSearch.blur?.();
  }
  if (covSearchBtn) covSearchBtn.tabIndex = -1;
  const wasOpen = coverageSearchWrap.classList.contains('is-open');
  const hadLens = wasOpen && (performance.now() - covSearchOpenedAt >= 360);
  coverageSearchWrap.classList.remove('is-open', 'was-paper', 'was-red', 'has-lens');
  coverageSearchWrap.setAttribute('aria-hidden', 'true');
  if (immediate || isReduced() || !wasOpen) {
    coverageSearchWrap.classList.remove('is-leaving');
    return;
  }
  coverageSearchWrap.classList.add('is-leaving', wasRed ? 'was-red' : 'was-paper');
  if (hadLens) coverageSearchWrap.classList.add('has-lens');
  covSearchCloseTimer = setTimeout(() => {
    coverageSearchWrap.classList.remove('is-leaving', 'was-paper', 'was-red', 'has-lens');
  }, 430);
}

function secNavMod(i, len = secNavModules.length) {
  return ((i % len) + len) % len;
}

function secNavTargetX(slotIdx) {
  const viewport = jingeSecTrack?.parentElement;
  const item = jingeSecTrack?.children?.[slotIdx];
  if (!viewport || !item) return 0;
  const vpW = viewport.clientWidth || 0;
  if (!vpW) return 0;
  const itemCenter = (item.offsetLeft || 0) + (item.offsetWidth || 0) / 2;
  return vpW / 2 - itemCenter;
}

function renderSecNavTrack(offsetPx = 0, animate = false) {
  if (!site || !jingeSecTrack || !secNavModules.length) return;
  const n = secNavModules.length;
  const offsets = [-2, -1, 0, 1, 2];
  if (jingeSecTrack.children.length !== 5) {
    jingeSecTrack.replaceChildren(
      ...offsets.map(() => {
        const span = document.createElement('span');
        span.className = 'sec-nav-item';
        return span;
      }),
    );
  }
  offsets.forEach((rel, slotIdx) => {
    const el = jingeSecTrack.children[slotIdx];
    const mod = secNavModules[secNavMod(secNavIndex + rel, n)];
    el.textContent = mod.label;
    el.classList.toggle('is-current', rel === 0);
  });
  const baseX = secNavTargetX(2);
  jingeSecTrack.style.transition = animate && !isReduced()
    ? 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)'
    : 'none';
  jingeSecTrack.style.transform = `translate3d(${(baseX + offsetPx).toFixed(1)}px, -50%, 0)`;
  if (!animate) void jingeSecTrack.offsetWidth;
}

function commitSecNavSlide() {
  clearTimeout(secNavAnimTimer);
  if (secNavPendingDir !== 0 && secNavModules.length) {
    secNavIndex = secNavMod(secNavIndex + secNavPendingDir);
    secNavPendingDir = 0;
  }
  renderSecNavTrack(0, false);
}

function slideSecNavBy(dir, shouldScroll = true, fromDragOffset = null) {
  if (!secNavModules.length || (dir !== 1 && dir !== -1)) return;
  if (secNavPendingDir !== 0) {
    commitSecNavSlide();
  }
  const targetIdx = secNavMod(secNavIndex + dir);

  if (shouldScroll) {
    const mod = secNavModules[targetIdx];
    const targetTop = targetIdx === 0
      ? 0
      : Math.max(0, window.scrollY + (mod?.el?.getBoundingClientRect?.().top ?? 0) - 96);
    const dist = Math.abs(targetTop - window.scrollY);
    secNavScrollLockUntil = performance.now() + Math.min(1800, Math.max(820, dist * 0.28 + 480));
    if (targetIdx === 0) {
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
    } else if (mod?.el) {
      mod.el.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    }
  }

  if (isReduced()) {
    secNavIndex = targetIdx;
    renderSecNavTrack(0, false);
    return;
  }

  if (fromDragOffset === null) {
    renderSecNavTrack(0, false);
  }
  secNavPendingDir = dir;
  const endX = secNavTargetX(dir > 0 ? 3 : 1);
  jingeSecTrack.style.transition = 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)';
  jingeSecTrack.style.transform = `translate3d(${endX.toFixed(1)}px, -50%, 0)`;
  clearTimeout(secNavAnimTimer);
  secNavAnimTimer = setTimeout(() => {
    commitSecNavSlide();
  }, 330);
}

function detectCurrentSecNavIndex() {
  if (!secNavModules.length) return 0;
  const docH = document.documentElement.scrollHeight || 0;
  const vh = window.innerHeight || 900;
  if (window.scrollY <= 24) return 0;
  if (docH > vh + 40 && window.scrollY + vh >= docH - 28) {
    return secNavModules.length - 1;
  }
  const probeY = Math.min(260, vh * 0.30);
  let active = 0;
  for (let i = 0; i < secNavModules.length; i++) {
    const rect = secNavModules[i].el.getBoundingClientRect();
    if (rect.top <= probeY) active = i;
  }
  return active;
}

function syncSecNavFromScroll() {
  if (!site || activeWbTab !== 'results' || !secNavModules.length) return;
  if (performance.now() < secNavScrollLockUntil) return;
  const detected = detectCurrentSecNavIndex();
  const logicalCurrent = secNavPendingDir !== 0 ? secNavMod(secNavIndex + secNavPendingDir) : secNavIndex;
  if (detected === logicalCurrent) return;
  const n = secNavModules.length;
  const fwd = (detected - logicalCurrent + n) % n;
  const bwd = (logicalCurrent - detected + n) % n;
  if (fwd === 1) {
    slideSecNavBy(1, false);
  } else if (bwd === 1) {
    slideSecNavBy(-1, false);
  } else {
    commitSecNavSlide();
    secNavIndex = detected;
    renderSecNavTrack(0, false);
  }
}

function refreshSecNavModules() {
  if (!site || !wbPanelResults) return;
  const selectors = [
    '.chart-frame-merchant',
    '.chart-frame-time',
    '#wb-evidence',
    '#wb-guide',
    '#wb-unclear',
  ];
  const found = [];
  for (const sel of selectors) {
    const el = wbPanelResults.querySelector(sel);
    if (!el || el.hidden) continue;
    const h2 = el.querySelector('h2');
    const label = h2?.querySelector('[data-open-rules]')
      ? Array.from(h2.childNodes)
          .filter(node => node.nodeType === Node.TEXT_NODE)
          .map(node => node.textContent)
          .join('').trim()
      : h2?.textContent?.trim();
    if (label) found.push({ el, label });
  }
  secNavModules = found;
  secNavPendingDir = 0;
  clearTimeout(secNavAnimTimer);
  secNavIndex = found.length ? Math.min(detectCurrentSecNavIndex(), found.length - 1) : 0;
  if (found.length >= 2) {
    renderSecNavTrack(0, false);
  } else if (jingeSecTrack) {
    jingeSecTrack.replaceChildren();
  }
}

function showSecNav() {
  if (!site || !jingeSecNav) return;
  refreshSecNavModules();
  const canShow = activeWbTab === 'results' && Boolean(current) && secNavModules.length >= 2;
  jingeSecNav.classList.toggle('is-shown', canShow);
  jingeSecNav.setAttribute('aria-hidden', String(!canShow));
  if (jingeCenter) jingeCenter.classList.toggle('has-active', canShow || Boolean(coverageSearchWrap?.classList.contains('is-open')));
  if (canShow) {
    requestAnimationFrame(() => renderSecNavTrack(0, false));
  }
}

function hideSecNav() {
  if (!site || !jingeSecNav) return;
  jingeSecNav.classList.remove('is-shown');
  jingeSecNav.setAttribute('aria-hidden', 'true');
  if (jingeCenter) jingeCenter.classList.toggle('has-active', Boolean(coverageSearchWrap?.classList.contains('is-open')));
}

function syncCenterStage(prevTab, nextTab, wasRed = false) {
  if (!site) return;
  clearTimeout(centerHandoffTimer);
  if (nextTab === 'coverage') {
    const comingFromResults = prevTab === 'results' && Boolean(jingeSecNav?.classList.contains('is-shown'));
    hideSecNav();
    if (jingeCenter) jingeCenter.classList.add('has-active');
    if (comingFromResults && !isReduced()) {
      centerHandoffTimer = setTimeout(() => {
        if (activeWbTab === 'coverage') openCovSearch();
      }, 175);
    } else {
      openCovSearch();
    }
  } else if (nextTab === 'results') {
    const comingFromCov = prevTab === 'coverage' && Boolean(coverageSearchWrap?.classList.contains('is-open'));
    closeCovSearch(!comingFromCov, wasRed);
    if (comingFromCov && !isReduced()) {
      centerHandoffTimer = setTimeout(() => {
        if (activeWbTab === 'results') showSecNav();
      }, 420);
    } else {
      showSecNav();
    }
  } else {
    hideSecNav();
    closeCovSearch(false, wasRed);
    if (jingeCenter) jingeCenter.classList.remove('has-active');
  }
}

function initSecNavInteraction() {
  if (!site || !jingeSecNav || !jingeSecTrack) return;
  let pointerId = null;
  let startX = 0;
  let lastDx = 0;
  let dragged = false;

  const endPointer = event => {
    if (pointerId === null || (event && event.pointerId !== pointerId)) return;
    const pid = pointerId;
    pointerId = null;
    jingeSecNav.classList.remove('is-dragging');
    try { jingeSecNav.releasePointerCapture?.(pid); } catch { /* ignore */ }

    if (!secNavModules.length) return;
    if (Math.abs(lastDx) < 8) {
      const rect = jingeSecNav.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const clientX = event ? event.clientX : startX;
      slideSecNavBy(clientX < centerX ? -1 : 1, true);
    } else if (lastDx <= -28) {
      slideSecNavBy(1, true, lastDx);
    } else if (lastDx >= 28) {
      slideSecNavBy(-1, true, lastDx);
    } else {
      renderSecNavTrack(0, true);
    }
    dragged = false;
    lastDx = 0;
  };

  jingeSecNav.addEventListener('pointerdown', event => {
    if (!jingeSecNav.classList.contains('is-shown') || secNavModules.length < 2) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (secNavPendingDir !== 0) commitSecNavSlide();
    pointerId = event.pointerId;
    startX = event.clientX;
    lastDx = 0;
    dragged = false;
    jingeSecNav.classList.add('is-dragging');
    try { jingeSecNav.setPointerCapture?.(pointerId); } catch { /* ignore */ }
    jingeSecTrack.style.transition = 'none';
  });

  jingeSecNav.addEventListener('pointermove', event => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    const baseX = secNavTargetX(2);
    const maxStep = Math.max(96, Math.abs(secNavTargetX(3) - baseX), Math.abs(secNavTargetX(1) - baseX));
    const dx = event.clientX - startX;
    if (Math.abs(dx) >= 4) dragged = true;
    lastDx = Math.max(-maxStep * 1.08, Math.min(maxStep * 1.08, dx));
    if (dragged) {
      jingeSecTrack.style.transform = `translate3d(${(baseX + lastDx).toFixed(1)}px, -50%, 0)`;
    }
  });

  jingeSecNav.addEventListener('pointerup', endPointer);
  jingeSecNav.addEventListener('pointercancel', () => {
    if (pointerId === null) return;
    pointerId = null;
    dragged = false;
    lastDx = 0;
    jingeSecNav.classList.remove('is-dragging');
    renderSecNavTrack(0, true);
  });
}

function syncJingeBarScroll(fromUserScroll = false) {
  if (!wbNav || !site) return;
  const onPaper = Boolean(viewWorkbench && !viewWorkbench.hidden && (activeWbTab === 'results' || activeWbTab === 'coverage'));
  const y = window.scrollY;
  const scrollingUp = y < lastKnownScrollY;
  lastKnownScrollY = y;
  if (!onPaper) {
    carryRedBar = false;
    wbNav.classList.remove('is-scrolled');
    return;
  }
  if (y > 12) {
    carryRedBar = false;
    wbNav.classList.add('is-scrolled');
  } else if (fromUserScroll && !programmaticScroll) {
    // 携带红底刚进入页顶（y=0）并开始往下翻时，前 12px 保持红底不闪白；只有翻回顶部才恢复暖纸
    if (carryRedBar && !scrollingUp) {
      wbNav.classList.add('is-scrolled');
    } else {
      carryRedBar = false;
      wbNav.classList.remove('is-scrolled');
    }
  } else {
    wbNav.classList.toggle('is-scrolled', carryRedBar);
  }
}

function finishOverview() {
  overviewIntro?.finish();
  overviewIntro = null;
}

function setWbTab(tab, preserveState = true, targetId = '', entering = false) {
  const revision = ++tabRevision;
  const prevTab = activeWbTab;
  const nextTab = tab === 'results' || tab === 'coverage' ? tab : 'home';
  if (nextTab !== 'home') finishOverview();
  const wasRed = Boolean(wbNav?.classList?.contains?.('is-scrolled'));
  if (site && preserveState && !entering) {
    saveWbTabState();
  }
  if (nextTab === 'home') {
    carryRedBar = false;
  } else if ((prevTab === 'results' || prevTab === 'coverage') && nextTab !== prevTab) {
    carryRedBar = wasRed;
  }
  activeWbTab = nextTab;
  setExportMenu(false);
  if (viewWorkbench && site) {
    viewWorkbench.dataset.page = activeWbTab;
  }
  if (wbPanelHome) wbPanelHome.hidden = activeWbTab !== 'home';
  if (wbPanelResults) wbPanelResults.hidden = activeWbTab !== 'results';
  if (wbPanelCoverage) wbPanelCoverage.hidden = activeWbTab !== 'coverage';
  if (site) {
    const tabs = document.querySelectorAll('.jinge-nav-link[data-wb-tab]');
    tabs.forEach(btn => {
      btn.setAttribute('aria-selected', String(btn.dataset.wbTab === activeWbTab));
    });
    const animateInk = nextTab !== prevTab && Boolean(jingeTabInk?.classList?.contains?.('is-ready'));
    syncJingeTabInk(!animateInk);
    markProgrammaticScroll();
    const jumpTarget = targetId ? byId(targetId) : null;
    if (jumpTarget) {
      jumpTarget.tabIndex = -1;
      jumpTarget.focus({ preventScroll: true });
      jumpTarget.scrollIntoView({ behavior: 'auto', block: 'start' });
      lastKnownScrollY = window.scrollY;
      syncJingeBarScroll(false);
      requestAnimationFrame(() => {
        if (!showingJinge || revision !== tabRevision || activeWbTab !== nextTab) return;
        markProgrammaticScroll();
        jumpTarget.scrollIntoView({ behavior: 'auto', block: 'start' });
        lastKnownScrollY = window.scrollY;
        syncJingeBarScroll(false);
        refreshSecNavModules();
      });
    } else if (preserveState) {
      restoreWbTabState(activeWbTab);
      lastKnownScrollY = window.scrollY;
      requestAnimationFrame(() => {
        if (!showingJinge || revision !== tabRevision || activeWbTab !== nextTab) return;
        markProgrammaticScroll();
        restoreWbTabState(activeWbTab);
        lastKnownScrollY = window.scrollY;
        if (!animateInk) syncJingeTabInk(true);
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
      lastKnownScrollY = 0;
      syncJingeBarScroll(false);
    }
    syncCenterStage(prevTab, activeWbTab, wasRed);
    rules?.sync();
    if (activeWbTab === 'results') {
      requestAnimationFrame(() => setupResultsTitleReveal());
    }
  }
  if (showingJinge && nextTab === 'home' && overviewSeen !== current) {
    overviewSeen = current;
    overviewIntro = prepareOverview(current);
    if (!entering) overviewIntro.play();
  }
}

function showWorkbench() {
  if (!current) restoreResult();
  const has = Boolean(current);
  setExportMenu(false);
  if (wbNav) wbNav.hidden = false;
  if (wbEmpty) wbEmpty.hidden = has;
  if (has) {
    if (renderedResultRef !== current) {
      resultView = renderResult(results, current);
      renderedResultRef = current;
    }
    results.tabIndex = -1;
  } else {
    renderedResultRef = null;
    results.replaceChildren();
  }
  finishOverview();
  syncJingeHero();
  setWbTab(activeWbTab, true, '', true);
  requestAnimationFrame(() => syncJingeTabInk(true));
  if (activeWbTab === 'home') {
    jingeHeadline?.focus?.({ preventScroll: true });
  } else if (activeWbTab === 'results') {
    (has ? results : wbEmpty)?.focus({ preventScroll: true });
  } else {
    wbPanelCoverage?.focus?.({ preventScroll: true });
  }
}

function route(initial) {
  const hash = location.hash;
  if (hash === '#/workbench' || hash.startsWith('#/workbench/')) {
    location.replace('#/Jinge');
    return;
  }
  const jinge = /^#\/Jinge(?:$|[/?#])/i.test(hash);
  const crossing = !initial && showingJinge !== null && showingJinge !== jinge;
  const id = ++routeId;
  if (jinge) {
    if (crossing) homeScrollY = window.scrollY || 0;
    heroLinksIntro?.finish();
    heroLinksIntro = null;
  } else if (crossing) {
    saveWbTabState();
    finishOverview();
  }
  const targetId = pendingHomeScroll;
  pendingHomeScroll = '';
  const commit = () => {
    if (id !== routeId) return;
    showingJinge = jinge;
    if (viewHome) viewHome.hidden = jinge;
    if (viewWorkbench) viewWorkbench.hidden = !jinge;
    if (jinge) {
      showWorkbench();
      return;
    }
    syncJingeBarScroll();
    restoreResult();
    if (initial) {
      heroLinksIntro = prepareHeroLinks();
      return;
    }
    const el = targetId && byId(targetId);
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ behavior: 'auto', block: 'start' });
    } else if (crossing) {
      window.scrollTo({ top: homeScrollY, behavior: 'instant' });
      byId('hero-title')?.focus({ preventScroll: true });
    }
  };
  const impact = () => {
    if (id === routeId && jinge) overviewIntro?.play();
  };
  if (crossing) {
    slideDoor(jinge, commit, impact);
  } else {
    commit();
    impact();
  }
}

function enterWorkbench(tab = null) {
  if (tab === 'home' || tab === 'results' || tab === 'coverage') {
    activeWbTab = tab;
  }
  if (!site) return;
  if (location.hash === '#/Jinge') route(false);
  else location.hash = '#/Jinge';
}

function goHomeTo(sectionId = '', openPicker = false) {
  pendingHomeScroll = sectionId;
  if (!site) return;
  if (location.hash === '#/' || location.hash === '') route(false);
  else location.hash = '#/';
  if (openPicker) input?.click?.();
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function selectFiles(files) {
  if (!files.length) return;
  const request = ++latest;
  if (files.length !== 1) {
    status?.classList?.remove?.('is-done');
    status.textContent = '一次只能分析一份对账文件，请重新选择。';
    return;
  }
  const file = files[0];
  status?.classList?.remove?.('is-done');
  status.textContent = '正在本机读取对账文件…';
  try {
    const result = await analyzeFile(file);
    if (request !== latest) return;
    if (!result.ok) {
      status?.classList?.remove?.('is-done');
      status.textContent = result.message;
      return;
    }
    const extMatch = /\.([a-z0-9]+)$/i.exec(file.name || '');
    const meta = {
      name: file.name || `${result.source}对账文件`,
      ext: (extMatch ? extMatch[1] : 'FILE').toUpperCase(),
      size: formatSize(file.size),
    };
    renderCoverage(result.coverage, coverageSearch?.value || '');
    resetWbTabMemory();
    saveResult(result, meta);
    resultView = renderResult(results, current);
    renderedResultRef = result;
    status?.classList?.add?.('is-done');
    status.textContent = !summary.all.count
      ? '分析完成，没有筛出相关支出。'
      : '分析完成，已生成本次证据清单。';
    enterWorkbench('home');
  } catch {
    if (request === latest) {
      status?.classList?.remove?.('is-done');
      status.textContent = '未能完成分析，请重新选择对账文件。';
    }
  }
}

if (input) {
  input.addEventListener('change', () => {
    const files = Array.from(input.files || []);
    input.value = '';
    void selectFiles(files);
  });
}

if (zone) {
  for (const event of ['dragover', 'drop']) {
    window.addEventListener(event, e => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    });
  }
  zone.addEventListener('dragover', e => {
    e.preventDefault();
    zone.classList.add('dragging');
    importMorphCtrl?.setDragging(true);
  });
  zone.addEventListener('dragleave', e => {
    if (!zone.contains(e.relatedTarget)) {
      zone.classList.remove('dragging');
      importMorphCtrl?.setDragging(false);
    }
  });
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('dragging');
    importMorphCtrl?.setDragging(false);
    void selectFiles(Array.from(e.dataTransfer?.files || []));
  });
}

/* ==========================================================================
   首页动效与交互（首屏打字、卡片翻转、支付条、步骤与全屏查看器）
   ========================================================================== */
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const TYPING_TINTS = ['#8CE0C8', '#C5D3E2', '#A78BFA'];

function typeLineInto(el, text, speed) {
  return new Promise(resolve => {
    let i = 0;
    let next = performance.now() + speed;
    const step = now => {
      if (now >= next) {
        const char = text[i];
        if (char === '\n' || char === '\u000c') {
          const br = document.createElement('br');
          br.className = char === '\n' ? 'desk-break' : 'mobile-break';
          el.appendChild(br);
        } else {
          const span = document.createElement('span');
          span.className = 'ch';
          span.textContent = char;
          span.style.setProperty('--tint', i % 9 === 5 ? '#E47CF5' : TYPING_TINTS[i % TYPING_TINTS.length]);
          el.appendChild(span);
          setTimeout(() => span.classList.add('done'), 24);
        }
        i += 1;
        if (i >= text.length) return resolve();
        next = now + speed + (char === '，' || char === '。' || char === '？' ? 88 : 0);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

async function extinguishCursor(cursor, caretStart) {
  if (!cursor) return;
  const CYCLE = 1020;
  const HALF = CYCLE / 2;
  const isLit = Number(getComputedStyle(cursor).opacity) > 0.5;
  cursor.style.animation = 'none';
  if (!isLit) {
    // 打完字时原本已灭：不再重新亮起，直接锁定消失
    cursor.classList.add('gone');
    return;
  }
  // 打完字时正亮：完成当前最后一次闪烁即灭，不再复亮
  const phase = (performance.now() - caretStart) % CYCLE;
  const remaining = Math.min(300, Math.max(80, HALF - phase));
  await sleep(remaining);
  cursor.classList.add('gone');
}

async function initHeroTyping() {
  const tw1 = byId('tw-1');
  const tw2 = byId('tw-2');
  const cursor = byId('cursor');
  if (!tw1 || !tw2 || !cursor) return;
  if (isReduced()) {
    cursor.hidden = true;
    return;
  }

  tw1.textContent = '';
  tw2.textContent = '';
  cursor.hidden = false;
  cursor.style.animation = '';
  cursor.classList.remove('gone');
  tw1.after(cursor);
  const caretStart = performance.now();

  await sleep(220);
  await typeLineInto(tw1, '极易隔，\u000c把要核对的账单\n筛出来', 64);
  tw2.after(cursor);
  await sleep(150);
  await typeLineInto(tw2, '老实对账单，很枯燥吧', 74);
  await extinguishCursor(cursor, caretStart);
}

function initSectionTyping() {
  const headings = [...document.querySelectorAll('[data-type-title]')];
  if (!headings.length) return;
  if (isReduced() || typeof IntersectionObserver !== 'function') {
    for (const h of headings) {
      const c = h.querySelector('.cursor');
      if (c) c.hidden = true;
    }
    return;
  }

  const runHeading = async h => {
    const text = h.dataset.typeTitle || '';
    const tw = h.querySelector('.tw');
    const cursor = h.querySelector('.cursor');
    if (!tw || !cursor || !text) return;
    tw.textContent = '';
    cursor.hidden = false;
    cursor.style.animation = '';
    cursor.classList.remove('gone');
    const caretStart = performance.now();
    await sleep(90);
    await typeLineInto(tw, text, 68);
    await extinguishCursor(cursor, caretStart);
  };

  for (const h of headings) {
    const tw = h.querySelector('.tw');
    const cursor = h.querySelector('.cursor');
    if (tw) tw.textContent = '';
    if (cursor) cursor.classList.add('gone');
  }

  const io = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const h = entry.target;
      io.unobserve(h);
      void runHeading(h);
    }
  }, { threshold: 0.18 });

  for (const h of headings) io.observe(h);
}

function initCards() {
  const stage = byId('card-deck-stage');
  const deck = byId('card-deck');
  const handBtn = byId('deck-hand-card');
  if (!stage || !deck || !handBtn) return;

  const slots = [...deck.querySelectorAll('.card-slot')];
  if (slots.length !== 5) return;

  // 5 张线索卡环状顺序：
  // order[0], order[1] 藏在最左可视位（Slot 0）正后方；order[1] 处于“待现身”位，翻页时原地显露！
  // order[2] = Slot 0（最左）, order[3] = Slot 1（中间）, order[4] = Slot 2（最前主卡，初始为 Ⅰ）
  const initialOrder = [4, 3, 2, 1, 0];
  let order = initialOrder;
  let phase = 'pre';
  let tracks = [];
  let slides = [];
  let wiggleTimer = 0;

  function getLayout() {
    const w = stage.clientWidth || 1140;
    const isNarrow = w < 680;
    if (isNarrow) {
      const cardW = Math.min(204, Math.max(176, w * 0.56));
      const handW = Math.min(82, Math.max(70, w * 0.22));
      return {
        isNarrow: true,
        cardW,
        handW,
        // 仅展示 3 张内容卡（左 → 中 → 前主卡），手卡左下角轻贴主卡右下留白
        fan: [
          { x: -64, y: 18, rot: -9, sc: 0.92, z: 20 },
          { x: -40, y: 7, rot: -4, sc: 0.96, z: 30 },
          { x: -16, y: 0, rot: 1.2, sc: 1.0, z: 40 },
        ],
        hand: { x: Math.round(cardW * 0.5 + handW * 0.5 - 24), y: 20, rot: 6.5, sc: 1.0 },
        preX: [-168, -108, 0, 108, 168],
      };
    }

    const cardW = Math.min(266, Math.max(204, w * 0.236));
    const handW = cardW;
    return {
      isNarrow: false,
      cardW,
      handW,
      // 3 卡扇形：左卡(-25.5%)、中卡(-12.5%)、前主卡(+1.8%)，手卡(+24.6%)左下角贴住前主卡右下留白
      fan: [
        { x: -0.255 * w, y: 24, rot: -9.5, sc: 0.95, z: 20 },
        { x: -0.125 * w, y: 7, rot: -4.2, sc: 0.98, z: 30 },
        { x: 0.018 * w, y: 0, rot: 1.2, sc: 1.0, z: 40 },
      ],
      hand: { x: 0.246 * w, y: 14, rot: 6.5, sc: 0.98 },
      preX: [-0.40 * w, -0.25 * w, 0, 0.25 * w, 0.40 * w],
    };
  }

  function applyCardPose(slotEl, pose, opacity = 1, instant = false) {
    slotEl.classList.toggle('is-instant', instant);
    slotEl.style.setProperty('--cx', `${pose.x.toFixed(1)}px`);
    slotEl.style.setProperty('--cy', `${pose.y.toFixed(1)}px`);
    slotEl.style.setProperty('--rot', `${pose.rot.toFixed(1)}deg`);
    slotEl.style.setProperty('--sc', String(pose.sc));
    slotEl.style.zIndex = String(pose.z);
    slotEl.style.opacity = String(opacity);
    if (instant) void slotEl.offsetWidth;
  }

  function syncSizes(layout) {
    stage.style.setProperty('--deck-card-w', `${layout.cardW.toFixed(1)}px`);
    stage.style.setProperty('--hand-card-w', `${layout.handW.toFixed(1)}px`);
    handBtn.style.setProperty('--hx', `${layout.hand.x.toFixed(1)}px`);
    handBtn.style.setProperty('--hy', `${layout.hand.y.toFixed(1)}px`);
    handBtn.style.setProperty('--hrot', `${layout.hand.rot.toFixed(1)}deg`);
    handBtn.style.setProperty('--hsc', String(layout.hand.sc));
  }

  const prePose = (layout, pos) => ({
    x: layout.preX[pos], y: Math.abs(pos - 2) * 14,
    rot: [-16, -9, 0, 9, 16][pos], sc: 0.94, z: 10 + pos * 10,
  });

  function applyPreState() {
    const layout = getLayout();
    syncSizes(layout);
    order.forEach((idx, pos) => {
      slots[idx].classList.remove('is-front', 'is-peeking', 'is-reserve');
      applyCardPose(slots[idx], prePose(layout, pos), 0, true);
    });
  }

  function applyFanLayout(instant = false) {
    const layout = getLayout();
    syncSizes(layout);
    const slot0 = layout.fan[0];

    // order[0]: 深层待命卡（在 Slot 0 正后方完全透明隐藏）
    const deepEl = slots[order[0]];
    deepEl.classList.remove('is-front', 'is-peeking', 'is-hiding-behind-hand');
    deepEl.classList.add('is-reserve');
    applyCardPose(deepEl, { ...slot0, sc: slot0.sc * 0.992, z: 5 }, 0, instant);

    // order[1]: 下一张即将现身卡（紧贴 Slot 0 正后方，不透明但被 order[2] 严实遮住；一翻页即原地露出）
    const nextRevealEl = slots[order[1]];
    nextRevealEl.classList.remove('is-front', 'is-peeking', 'is-hiding-behind-hand');
    nextRevealEl.classList.add('is-reserve');
    applyCardPose(nextRevealEl, { ...slot0, sc: slot0.sc * 0.992, z: 12 }, 1, instant);

    // order[2..4]: 当前可见的 3 张扇形内容卡（左 → 中 → 前主卡）
    for (let v = 0; v < 3; v++) {
      const slotEl = slots[order[v + 2]];
      slotEl.classList.remove('is-reserve', 'is-hiding-behind-hand');
      slotEl.classList.toggle('is-front', v === 2);
      slotEl.classList.toggle('is-peeking', v < 2);
      applyCardPose(slotEl, layout.fan[v], 1, instant);
    }
  }

  const message = byId('deck-message');
  const status = message?.querySelector('.sr-only');
  let flips = 0;
  let remaining = 3000;
  let started = 0;
  let timer = 0;

  async function replayText(root) {
    const text = root?.querySelector('.sizer')?.textContent.trim();
    const old = root?.querySelector('.typed');
    if (!old || !text) return;
    // A previous typeLineInto may still be appending characters to the detached node.
    const copy = old.cloneNode(true);
    const tw = copy.querySelector('.tw');
    const cursor = copy.querySelector('.cursor');
    tw.textContent = isReduced() ? text : '';
    cursor.hidden = isReduced();
    cursor.style.animation = '';
    cursor.classList.remove('gone');
    old.replaceWith(copy);
    if (cursor.hidden) return;
    const start = performance.now();
    await typeLineInto(tw, text, 68);
    if (copy.isConnected) await extinguishCursor(cursor, start);
  }

  function pauseMessage() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    remaining = Math.max(0, remaining - (performance.now() - started));
  }

  function checkMessage() {
    pauseMessage();
    if (!message || document.hidden || phase !== 'ready' || message.classList.contains('is-visible')) return;
    if (flips >= 3 || remaining <= 0) {
      message.classList.add('is-visible');
      if (status) status.textContent = message.querySelector('.sizer').textContent.trim();
      void replayText(message);
      return;
    }
    started = performance.now();
    timer = setTimeout(checkMessage, remaining);
  }

  function resetMessage() {
    pauseMessage();
    remaining = 3000;
    flips = 0;
    message?.classList.remove('is-visible');
    if (status) status.textContent = '';
  }

  const duration = 600 + 660 + 560;
  const gather = 600 / duration;
  const spread = (600 + 660) / duration;
  const ease = 'cubic-bezier(.22,1,.36,1)';
  const transform = ({ x, y, rot, sc }) =>
    `translate3d(calc(-50% + ${x}px), calc(-50% + ${y}px), 0) rotate(${rot}deg) scale(${sc})`;
  const stack = transform({ x: 0, y: 0, rot: 0, sc: 1 });
  const lifted = transform({ x: 0, y: -14, rot: 0, sc: 1.03 });
  const instant = () => isReduced() || typeof stage.animate !== 'function';

  function buildTracks() {
    const layout = getLayout();
    stage.classList.add('is-flipped', 'is-hand-shown');
    applyFanLayout(true);
    const options = { duration, fill: 'both' };
    const cards = order.flatMap((idx, pos) => {
      const slot = slots[idx];
      const fan = layout.fan[Math.max(0, pos - 2)];
      const end = pos < 2 ? { ...fan, sc: fan.sc * 0.992 } : fan;
      return [
        slot.animate([
          { transform: transform(prePose(layout, pos)), opacity: 0, easing: ease },
          { offset: gather, transform: stack, opacity: 1, easing: ease },
          { offset: spread, transform: lifted, opacity: 1, easing: ease },
          { transform: transform(end), opacity: pos === 0 ? 0 : 1 },
        ], options),
        slot.querySelector('.card-inner').animate([
          { offset: 0, transform: 'rotateY(0deg)' },
          { offset: gather, transform: 'rotateY(0deg)', easing: 'ease-in-out' },
          { offset: spread, transform: 'rotateY(180deg)' },
          { transform: 'rotateY(180deg)' },
        ], options),
      ];
    });
    const hand = handBtn.animate([
      { transform: lifted, opacity: 0 },
      { offset: spread, transform: lifted, opacity: 0, easing: ease },
      { transform: transform(layout.hand), opacity: 1 },
    ], options);
    return [...cards, hand];
  }

  function cancelAnimations(list) {
    for (const animation of list) {
      animation.onfinish = null;
      animation.cancel();
    }
    return [];
  }

  function settle(open) {
    tracks = cancelAnimations(tracks);
    phase = open ? 'ready' : 'pre';
    stage.classList.toggle('is-ready', open);
    if (open) {
      stage.classList.add('is-flipped', 'is-hand-shown');
      applyFanLayout(true);
      checkMessage();
    } else {
      stage.classList.remove('is-flipped', 'is-hand-shown');
      order = initialOrder;
      applyPreState();
    }
  }

  function playTo(open, time) {
    if (instant() || (open ? time >= duration : time <= 0)) {
      settle(open);
      return;
    }
    if (!tracks.length) tracks = buildTracks();
    for (const animation of tracks) {
      animation.currentTime = time;
      animation.playbackRate = open ? 1 : -1.8;
      animation.play();
    }
    tracks[0].onfinish = () => {
      if (phase === (open ? 'opening' : 'closing')) settle(open);
    };
  }

  function updateVisibility() {
    const { top, bottom, height } = stage.getBoundingClientRect();
    const viewport = window.innerHeight;
    const visible = Math.max(0, Math.min(bottom, viewport) - Math.max(top, 0));
    const ratio = visible / (Math.min(height, viewport) || 1);
    if (ratio >= 0.71 && (phase === 'pre' || phase === 'closing')) {
      phase = 'opening';
      const tw = message?.querySelector('.tw');
      tw?.replaceWith(tw.cloneNode(false));
      playTo(true, tracks[0]?.currentTime ?? 0);
    } else if (ratio < 2 / 3 && (phase === 'ready' || phase === 'opening')) {
      phase = 'closing';
      stage.classList.remove('is-ready');
      slides = cancelAnimations(slides);
      clearExits();
      resetMessage();
      swipeStart = null;
      playTo(false, visible ? tracks[0]?.currentTime ?? duration : 0);
    } else if (!visible && phase === 'closing') {
      settle(false);
    }
  }

  function triggerHandWiggle(kind) {
    if (isReduced() || phase !== 'ready') return;
    clearTimeout(wiggleTimer);
    handBtn.classList.remove('is-wiggle-in', 'is-wiggle-out');
    void handBtn.offsetWidth;
    const cls = kind === 'in' ? 'is-wiggle-in' : 'is-wiggle-out';
    handBtn.classList.add(cls);
    wiggleTimer = setTimeout(() => {
      handBtn.classList.remove(cls);
    }, kind === 'in' ? 660 : 540);
  }

  const exits = new Map();

  function samplePose(el) {
    const { transform, opacity } = getComputedStyle(el);
    return { transform, opacity };
  }

  function removeExit(idx) {
    const animation = exits.get(idx);
    if (!animation) return;
    exits.delete(idx);
    animation.onfinish = null;
    animation.cancel();
    animation.effect.target.remove();
  }

  function clearExits() {
    for (const idx of exits.keys()) removeExit(idx);
  }

  // Keep the departing image independent of the five reusable list slots.
  function startExit(idx, from, hand, options) {
    removeExit(idx);
    const copy = slots[idx].cloneNode(true);
    copy.removeAttribute('role');
    copy.removeAttribute('class');
    copy.inert = true;
    copy.setAttribute('aria-hidden', 'true');
    copy.style.cssText = `position:absolute;left:50%;top:50%;pointer-events:none;
      width:${slots[idx].offsetWidth}px;height:${slots[idx].offsetHeight}px;z-index:50`;
    deck.append(copy);
    const animation = copy.animate([from, hand], { ...options, fill: 'both' });
    exits.set(idx, animation);
    animation.onfinish = () => removeExit(idx);
  }

  function cycleNext(step = 1) {
    if (phase !== 'ready') return;
    const previous = order;
    const layout = getLayout();
    // Sample interrupted slides before restoring their underlying fan positions.
    const from = slots.map(samplePose);
    slides = cancelAnimations(slides);
    order = [...previous.slice(-step), ...previous.slice(0, -step)];
    applyFanLayout(true);
    flips += 1;
    if (flips === 3) checkMessage();
    if (instant()) return clearExits();

    const target = { ...layout.hand, sc: layout.hand.sc * layout.handW / layout.cardW * 0.96 };
    const hand = { transform: transform(target), opacity: layout.isNarrow ? 0 : 1 };
    const options = { duration: 460, easing: ease };
    if (step === 2) startExit(previous[3], from[previous[3]], hand, options);
    if (step > 0) startExit(previous[4], from[previous[4]], hand, options);
    slides = order.flatMap((idx, pos) => {
      const slot = slots[idx];
      if (pos < 2 || (pos === 2 && step > 0)) return [];
      let start = from[idx];
      if (step < 0 && pos === 4) {
        const exit = exits.get(idx);
        start = exit ? samplePose(exit.effect.target) : hand;
        removeExit(idx);
      }
      return [slot.animate([
        start,
        { transform: transform(layout.fan[pos - 2]), opacity: 1 },
      ], options)];
    });
  }

  function focusCard(cardIdx) {
    const pos = order.indexOf(cardIdx);
    if (pos === 2 || pos === 3) cycleNext(4 - pos);
  }

  handBtn.addEventListener('mouseenter', () => {
    if (isDesktopHover()) triggerHandWiggle('in');
  });
  handBtn.addEventListener('mouseleave', () => {
    if (isDesktopHover()) triggerHandWiggle('out');
  });
  handBtn.addEventListener('focus', () => triggerHandWiggle('in'));
  handBtn.addEventListener('blur', () => triggerHandWiggle('out'));

  handBtn.addEventListener('click', () => {
    void cycleNext();
  });

  slots.forEach((slotEl, cardIdx) => {
    const btn = slotEl.querySelector('.card');
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (phase !== 'ready') return;
      if (order[4] === cardIdx) return;
      focusCard(cardIdx);
    });
  });

  // 触屏左右滑切牌支持
  let swipeStart = null;
  document.addEventListener('touchstart', event => {
    if (event.touches.length > 1) swipeStart = null;
  }, { passive: true, capture: true });
  deck.addEventListener('touchstart', event => {
    swipeStart = phase === 'ready' && event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  deck.addEventListener('touchend', event => {
    const start = swipeStart;
    swipeStart = null;
    if (!start || event.touches.length || event.changedTouches.length !== 1) return;
    const end = event.changedTouches[0];
    if (end.identifier !== start.identifier) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      cycleNext(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
  deck.addEventListener('touchcancel', () => { swipeStart = null; });

  function relayout() {
    slides = cancelAnimations(slides);
    clearExits();
    if (phase === 'ready') applyFanLayout(true);
    else if (phase === 'pre') applyPreState();
    else {
      const time = tracks[0].currentTime;
      tracks = cancelAnimations(tracks);
      playTo(phase === 'opening', time);
    }
    updateVisibility();
  }

  applyPreState();
  window.addEventListener('resize', relayout);
  window.addEventListener('scroll', updateVisibility, { passive: true });
  matchMedia(reducedMotionQuery).addEventListener?.('change', relayout);
  document.addEventListener('visibilitychange', () => {
    updateVisibility();
    checkMessage();
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(relayout).observe(stage);
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(updateVisibility, { threshold: [0, 2 / 3, 0.71] }).observe(stage);
  }
  updateVisibility();
}

const guideData = {
  wechat: [
    { title: '点右下角「我」', img: './assets/guide/wechat/01.webp' },
    { title: '点「服务」', img: './assets/guide/wechat/02.webp' },
    { title: '点「钱包」', img: './assets/guide/wechat/03.webp' },
    { title: '点右上角「账单」', img: './assets/guide/wechat/04.webp' },
    { title: '点右上角「…」', img: './assets/guide/wechat/05.webp' },
    { title: '选「下载账单」', img: './assets/guide/wechat/06.webp' },
    { title: '选「用于个人对账」（Excel）', img: './assets/guide/wechat/07.webp' },
    { title: '到「服务通知」取文件', img: './assets/guide/wechat/08.webp' },
  ],
  alipay: [
    { title: '点右下角「我的」', img: './assets/guide/alipay/01.webp' },
    { title: '点「账单」', img: './assets/guide/alipay/02.webp' },
    { title: '点右上角「…」', img: './assets/guide/alipay/03.webp' },
    { title: '点「开具交易流水证明」', img: './assets/guide/alipay/04.webp' },
    { title: '选「用于个人对账」（Excel）', img: './assets/guide/alipay/05.webp' },
    { title: '选时间范围和接收方式', img: './assets/guide/alipay/06.webp' },
    { title: '到「消息盒子」取文件', img: './assets/guide/alipay/07.webp' },
  ],
};

function initExportAndViewer() {
  const pay = byId('pay');
  const guide = byId('guide');
  const guideList = byId('guide-list');
  const guideFrames = byId('guide-frames');
  const lightbox = byId('lightbox');
  const lightboxStage = byId('lightbox-stage');
  const lightboxTitle = byId('lightbox-title');
  if (!pay || !guide || !guideList || !guideFrames || !lightbox || !lightboxStage || !lightboxTitle) return;

  let currentGuide = 'wechat';
  let frames = [];
  let viewerIndex = -1;
  let viewerPos = 0;
  let viewerRaf = 0;
  let viewerTime = 0;
  let lineTimer = 0;
  let metaTimer = 0;
  let veilRaf = 0;
  let lineRaf = 0;
  let cancelFlight = null;
  let previousOverflow = '';
  let closing = false;
  let lastTrigger = null;
  let openedByKeyboard = false;
  const stageImgs = new Map();

  function measure(el) {
    if (el.offsetWidth) return { w: el.offsetWidth, h: el.offsetHeight };
    el.style.visibility = 'hidden';
    el.style.display = 'block';
    const size = { w: el.offsetWidth, h: el.offsetHeight };
    el.style.display = '';
    el.style.visibility = '';
    return size;
  }

  let guideCtrl = null;

  function layoutFrames() {
    const steps = guideList.querySelectorAll('.guide-step');
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const step = steps[i];
      if (!f || !step) continue;
      const { w, h } = measure(f.el);
      const center = step.offsetTop + step.offsetHeight / 2;
      const rightEdge = Math.min(guide.clientWidth - w - 24, guide.clientWidth - 150 - w / 2);
      f.el.style.top = `${center - h / 2}px`;
      f.el.style.left = `${Math.max(24, rightEdge)}px`;
    }
    guideCtrl?.sync();
  }

  // 右上象限：从上尖到右尖。另三象限镜像，反向时连同控制点一起倒序。
  const starSide = [[0,-52], [0.5,-36], [1.5,-24], [3,-16],
    [4.5,-8], [7,-5], [15,-3], [19,-2], [25,-1], [32,0]];
  const halfH = 466.67 / 2;
  const tangent = 30 * 0.55228475;
  const rectSide = [[0,-halfH], [25,-halfH], [50,-halfH], [75,-halfH],
    [75+tangent,-halfH], [105,30-halfH-tangent], [105,30-halfH],
    [105,(30-halfH)*2/3], [105,(30-halfH)/3], [105,0]];
  const mix = (a, b, t) => a + (b - a) * t;
  const ramp = t => Math.min(1, Math.max(0, t));
  const smooth = t => t * t * (3 - 2 * t);

  function shutterPath(open, width = 210, height = halfH * 2, scale = 1) {
    const px = x => (width / 2 + x * width / 210 * scale).toFixed(2);
    const py = y => (height / 2 + y * height / (2 * halfH) * scale).toFixed(2);
    const side = starSide.map(([x, y], i) => [mix(x, rectSide[i][0], open), mix(y, rectSide[i][1], open)]);
    let d = `M${px(0)} ${py(side[0][1])}`;
    for (const [sx, sy] of [[1,1], [1,-1], [-1,-1], [-1,1]]) {
      for (let i = 1; i <= 9; i++) {
        const [x, y] = side[sx === sy ? i : 9 - i];
        d += `${i % 3 === 1 ? 'C' : ' '}${px(sx*x)} ${py(sy*y)}`;
      }
    }
    return `path('${d}Z')`;
  }

  const dark = { open: 0, star: 0, reveal: 0 };
  const full = { open: 1, star: 0, reveal: 1 };

  function paintFrame(f, state) {
    const { open, star, reveal } = state;
    f.state = state;
    f.el.style.setProperty('--star', String(star));
    f.el.style.setProperty('--reveal', `${mix(-12, 112, reveal)}%`);
    const scale = state.scale ?? (open ? 1 : star);
    f.shot.style.visibility = open > 0 || star > 0 ? '' : 'hidden';
    f.shot.style.transformOrigin = 'center';
    f.shot.style.transform = scale === 1 ? '' : `scale(${scale})`;
    f.img.style.opacity = open < 0.08 && star > 0 ? String(smooth(open / 0.08)) : '';
    f.shot.style.clipPath = open === 1 ? '' : shutterPath(open);
  }

  function animateFrame(f, duration, sample) {
    cancelAnimationFrame(f.raf);
    const start = performance.now();
    function tick(now) {
      const ms = Math.max(0, now - start);
      if (ms >= duration || isReduced()) {
        f.raf = 0;
        paintFrame(f, f.shown ? full : dark);
        if (!f.shown) f.el.style.display = 'none';
        return;
      }
      paintFrame(f, sample(ms));
      f.raf = requestAnimationFrame(tick);
    }
    tick(start);
  }

  function showFrame(i) {
    const f = frames[i];
    if (!f || f.shown) return;
    frames.forEach(other => {
      if (other !== f && (other.shown || other.raf) && !other.fast) closeFrame(other, true);
    });
    f.shown = true;
    f.fast = false;
    f.el.classList.add('shown');
    f.el.style.display = 'block';
    f.img.loading = 'eager';
    const from = f.state;
    const scale = from.scale ?? (from.open ? 1 : from.star);
    const ignite = from.open ? 0 : 100 * Math.max(1 - from.star, Math.abs(1 - scale));
    const expand = 250 * (1 - from.open);
    const sweep = Math.max(0, ignite + expand - 50);
    const peak = from.open ? from.star : 1;
    animateFrame(f, Math.max(ignite + expand, sweep + 350 * (1 - from.reveal)), ms => ({
      open: mix(from.open, 1, smooth(ramp((ms - ignite) / (expand || 1)))),
      scale: mix(scale, 1, ramp(ms / (ignite || expand || 1))),
      star: ms < ignite ? mix(from.star, peak, ms / ignite) : peak * (1 - ramp((ms - ignite) / (expand || 1))),
      reveal: ramp(from.reveal + Math.max(0, ms - sweep) / 350),
    }));
  }

  function closeFrame(f, fast) {
    f.shown = false;
    f.fast = fast;
    f.el.classList.remove('shown');
    const from = f.state;
    // 切到其他步骤时仅收拢残影，不再触发第二颗亮星。
    const scale = from.scale ?? (from.open ? 1 : from.star);
    if (fast || !from.open) {
      animateFrame(f, 80, ms => {
        const remaining = 1 - ms / 80;
        return { ...from, open: from.open * remaining, star: from.star * remaining,
          scale: scale * remaining };
      });
      return;
    }
    const shrink = 180;
    const base = 0.6;
    animateFrame(f, shrink + 100, ms => {
      const t = smooth(ramp(ms / (shrink || 1)));
      const flash = (ms - shrink) / 50;
      const star = flash < 0 ? mix(from.star, base, t) : flash < 1 ? mix(base, 1, flash) : 2 - flash;
      const size = flash < 0 ? mix(scale, 1, t) : flash < 1 ? mix(1, 1.15, flash) : 1.15 * (2 - flash);
      return { open: from.open * (1 - t), star, scale: size, reveal: from.reveal };
    });
  }

  function hideFrame(i) {
    if (frames[i]?.shown) closeFrame(frames[i], false);
  }

  function frameRect(i) {
    const f = frames[i];
    if (!f) return null;
    if (f.el.style.display !== 'none' && f.el.offsetWidth) return f.el.getBoundingClientRect();
    const g = guide.getBoundingClientRect();
    const w = 210;
    return {
      left: g.left + (parseFloat(f.el.style.left) || 0),
      top: g.top + (parseFloat(f.el.style.top) || 0),
      width: w,
      height: (w * 20) / 9,
    };
  }

  function buildFrames(items) {
    frames.forEach(f => cancelAnimationFrame(f.raf));
    guideFrames.replaceChildren();
    frames = items.map((item, index) => {
      const el = document.createElement('div');
      el.className = 'step-frame';
      const shot = document.createElement('div');
      shot.className = 'step-shot';
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.src = item.img;
      shot.appendChild(img);
      el.appendChild(shot);
      guideFrames.appendChild(el);
      const frame = { el, shot, img, state: dark, raf: 0, shown: false, fast: false };
      el.addEventListener('mouseleave', event => {
        const back = event.relatedTarget?.closest?.('.guide-step');
        if (back && back.dataset.index === String(index)) return;
        hideFrame(index);
        if (!back) guideCtrl?.clear();
      });
      el.addEventListener('click', () => openViewer(index, el.getBoundingClientRect()));
      return frame;
    });
    layoutFrames();
  }

  function renderGuide(platform) {
    currentGuide = platform;
    guide.dataset.platform = platform;
    const items = guideData[platform];
    const pill = document.createElement('div');
    pill.className = 'strip-pill guide-pill';
    pill.setAttribute('aria-hidden', 'true');
    guideCtrl = createStripController(pill);

    guideList.replaceChildren(pill, ...items.map((item, i) => {
      const btn = document.createElement('button');
      btn.className = 'guide-step';
      btn.type = 'button';
      btn.dataset.index = String(i);
      btn.setAttribute('aria-pressed', 'false');

      const num = document.createElement('span');
      num.className = 'strip-num';
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(i + 1).padStart(2, '0');

      const title = document.createElement('span');
      title.className = 'strip-title';
      const plain = document.createElement('strong');
      plain.className = 'strip-plain';
      plain.textContent = item.title;
      const italic = document.createElement('strong');
      italic.className = 'strip-italic';
      italic.setAttribute('aria-hidden', 'true');
      italic.textContent = item.title;
      title.append(plain, italic);

      const spacer = document.createElement('span');
      spacer.className = 'strip-spacer';
      spacer.setAttribute('aria-hidden', 'true');

      btn.append(num, title, spacer);
      return btn;
    }));
    buildFrames(items);

    guideList.querySelectorAll('.guide-step').forEach(step => {
      const index = Number(step.dataset.index);
      step.addEventListener('mouseenter', () => {
        if (isDesktopHover()) {
          guideCtrl.activate(step);
          showFrame(index);
        }
      });
      step.addEventListener('mouseleave', event => {
        if (!isDesktopHover()) return;
        const f = frames[index];
        if (f && event.relatedTarget && f.el.contains(event.relatedTarget)) return;
        hideFrame(index);
      });
      step.addEventListener('focus', () => {
        guideCtrl.activate(step);
        if (matches('(min-width: 921px)')) showFrame(index);
      });
      step.addEventListener('blur', event => {
        hideFrame(index);
        if (!guideList.contains(event.relatedTarget)) guideCtrl.clear();
      });
      step.addEventListener('click', event => {
        if (!lightbox.hidden) return;
        lastTrigger = step;
        openedByKeyboard = event.detail === 0;
        if (!openedByKeyboard) step.blur();
        guideCtrl.activate(step);
        if (isDesktopHover()) openViewer(index, frameRect(index));
        else openViewer(index, null);
      });
    });
  }

  guideList.addEventListener('mouseleave', event => {
    if (!isDesktopHover()) return;
    if (event.relatedTarget?.closest?.('.step-frame')) return;
    guideCtrl?.clear();
  });

  // 全屏查看器逻辑
  function clearStage() {
    stageImgs.forEach(slot => slot.el.remove());
    stageImgs.clear();
  }

  function stageImg(i) {
    if (stageImgs.has(i)) return stageImgs.get(i);
    const el = document.createElement('div');
    el.className = 'shot';
    const img = document.createElement('img');
    img.src = guideData[currentGuide][i].img;
    img.alt = guideData[currentGuide][i].title;
    el.appendChild(img);
    el.style.clipPath = 'inset(0 100% 0 0)';
    lightboxStage.appendChild(el);
    const slot = { el, img };
    stageImgs.set(i, slot);
    return slot;
  }

  function renderViewer(value) {
    const items = guideData[currentGuide];
    const last = items.length - 1;
    let base = Math.floor(value);
    let frac = value - base;
    if (base < 0) { base = 0; frac = 0; }
    if (base > last) { base = last; frac = 0; }
    const nextIndex = frac > 0.0005 && base < last ? base + 1 : -1;

    const baseSlot = stageImg(base);
    baseSlot.el.style.clipPath = nextIndex >= 0 ? `inset(0 ${frac * 100}% 0 0)` : 'none';
    baseSlot.img.style.transform = nextIndex >= 0 ? `translateX(${-frac * 5}%)` : 'none';

    if (nextIndex >= 0) {
      const nextSlot = stageImg(nextIndex);
      nextSlot.el.style.clipPath = `inset(0 0 0 ${(1 - frac) * 100}%)`;
      nextSlot.img.style.transform = `translateX(${(1 - frac) * 5}%)`;
    }

    stageImgs.forEach((slot, i) => {
      if (i !== base && i !== nextIndex) {
        slot.el.remove();
        stageImgs.delete(i);
      }
    });
  }

  function buildMetaLine(index) {
    const items = guideData[currentGuide];
    const item = items[index];
    if (!item) return null;
    const pad = n => String(n).padStart(2, '0');
    const line = document.createElement('span');
    line.className = 'line';
    const title = document.createElement('span');
    title.className = 't';
    title.textContent = item.title;
    const num = document.createElement('span');
    num.className = 'n';
    num.textContent = `${pad(index + 1)}/${pad(items.length)}`;
    line.append(title, num);
    return line;
  }

  function setLineInstant(index) {
    clearTimeout(lineTimer);
    const line = buildMetaLine(index);
    if (line) lightboxTitle.replaceChildren(line);
  }

  function setViewerMetaInitial(index) {
    if (isReduced()) { setLineInstant(index); return; }
    clearTimeout(lineTimer);
    const line = buildMetaLine(index);
    if (!line) return;
    lightboxTitle.replaceChildren(line);
    line.style.transform = 'translateY(110%)';
    lineRaf = requestAnimationFrame(() => {
      line.classList.add('anim');
      line.style.transform = 'translateY(0)';
    });
  }

  function setViewerMeta(index, direction) {
    if (isReduced() || direction === 0) { setLineInstant(index); return; }
    const incoming = lightboxTitle.querySelector('.line.incoming');
    const nextLine = buildMetaLine(index);
    if (!nextLine) return;
    if (incoming) {
      incoming.replaceChildren(...nextLine.childNodes);
      return;
    }
    const oldLine = lightboxTitle.querySelector('.line');
    if (!oldLine) { setLineInstant(index); return; }
    nextLine.classList.add('incoming');
    nextLine.style.transform = `translateY(${direction > 0 ? 100 : -100}%)`;
    lightboxTitle.appendChild(nextLine);
    cancelAnimationFrame(lineRaf);
    lineRaf = requestAnimationFrame(() => {
      oldLine.classList.add('anim');
      nextLine.classList.add('anim');
      oldLine.style.transform = `translateY(${direction > 0 ? -100 : 100}%)`;
      nextLine.style.transform = 'translateY(0)';
    });
    clearTimeout(lineTimer);
    lineTimer = setTimeout(() => {
      oldLine.remove();
      nextLine.classList.remove('anim', 'incoming');
    }, MOTION.mid + 20);
  }

  function flyCard(from, src) {
    const stage = lightboxStage.getBoundingClientRect();
    if (!stage.width || typeof document.body.animate !== 'function') {
      lightbox.classList.remove('morphing');
      return;
    }
    const ghost = document.createElement('div');
    ghost.className = 'frame-ghost';
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    ghost.appendChild(img);
    Object.assign(ghost.style, {
      left: `${from.left}px`,
      top: `${from.top}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
    });
    document.body.appendChild(ghost);
    const over = 1.012;
    const overLeft = stage.left + stage.width / 2 - (stage.width * over) / 2;
    const overTop = stage.top + stage.height / 2 - (stage.height * over) / 2;
    const anim = ghost.animate([
      { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, offset: 0 },
      { left: `${overLeft}px`, top: `${overTop}px`, width: `${stage.width * over}px`, height: `${stage.height * over}px`, offset: 0.78 },
      { left: `${stage.left}px`, top: `${stage.top}px`, width: `${stage.width}px`, height: `${stage.height}px`, offset: 1 },
    ], { duration: MOTION.stageIn, easing: MOTION.easeOut, fill: 'forwards' });
    cancelFlight = anim.onfinish = () => {
      anim.onfinish = null;
      anim.cancel();
      cancelFlight = null;
      ghost.remove();
      lightbox.classList.remove('morphing');
    };
  }

  function openViewer(index, fromRect) {
    const items = guideData[currentGuide];
    if (!items[index] || !lightbox.hidden || closing) return;
    previousOverflow = document.body.style.overflow;
    swiped = false;
    viewerIndex = index;
    viewerPos = index;
    cancelAnimationFrame(viewerRaf);
    viewerRaf = 0;
    lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
    clearStage();
    renderViewer(viewerPos);
    if (fromRect) {
      lightboxTitle.replaceChildren();
      veilRaf = requestAnimationFrame(() => lightbox.classList.add('veil'));
      if (isReduced()) { setLineInstant(index); return; }
      lightbox.classList.add('morphing');
      flyCard(fromRect, items[index].img);
      clearTimeout(metaTimer);
      metaTimer = setTimeout(() => setViewerMetaInitial(index), Math.round(MOTION.stageIn * 0.68));
    } else {
      setLineInstant(index);
    }
  }

  function stepViewer(now) {
    const dt = Math.min(64, now - viewerTime);
    viewerTime = now;
    const k = isReduced() ? 1 : 1 - Math.exp(-dt / MOTION.viewerTau);
    viewerPos += (viewerIndex - viewerPos) * k;
    if (Math.abs(viewerIndex - viewerPos) < 0.002) viewerPos = viewerIndex;
    renderViewer(viewerPos);
    if (viewerPos === viewerIndex) { viewerRaf = 0; return; }
    viewerRaf = requestAnimationFrame(stepViewer);
  }

  function moveViewer(direction) {
    const items = guideData[currentGuide];
    if (closing || lightbox.hidden || viewerIndex < 0) return;
    const next = viewerIndex + direction;
    if (next === items.length) return closeLightbox();
    if (next < 0 || next >= items.length) return;
    cancelFlight?.();
    clearTimeout(metaTimer);
    viewerIndex = next;
    setViewerMeta(next, direction);
    if (!viewerRaf) {
      viewerTime = performance.now();
      viewerRaf = requestAnimationFrame(stepViewer);
    }
  }

  function finishClose() {
    lightbox.hidden = true;
    lightbox.classList.remove('veil', 'morphing', 'closing');
    lightboxStage.style.clipPath = '';
    lightboxStage.style.removeProperty('--flash');
    lightboxTitle.replaceChildren();
    document.body.style.overflow = previousOverflow;
    clearStage();
    viewerIndex = -1;
    closing = false;
    const trigger = openedByKeyboard ? lastTrigger : null;
    openedByKeyboard = false;
    lastTrigger = null;
    trigger?.focus?.({ preventScroll: true });
  }

  function closeLightbox() {
    if (lightbox.hidden || closing) return;
    closing = true;
    cancelAnimationFrame(viewerRaf);
    cancelAnimationFrame(veilRaf);
    cancelAnimationFrame(lineRaf);
    viewerRaf = 0;
    clearTimeout(metaTimer);
    clearTimeout(lineTimer);
    cancelFlight?.();
    if (isReduced()) return finishClose();

    const { width, height } = lightboxStage.getBoundingClientRect();
    if (!width || !height) return finishClose();
    lightbox.classList.add('closing');
    lightbox.classList.remove('veil');
    for (const line of lightboxTitle.querySelectorAll('.line')) {
      line.classList.add('anim');
      line.style.transform = 'translateY(-115%)';
    }

    const start = performance.now();
    const tick = now => {
      const t = ramp((now - start) / MOTION.stageOut);
      if (t >= 1 || isReduced()) return finishClose();
      const open = 1 - smooth(ramp(t / 0.65));
      const scale = 1 - smooth(ramp((t - 0.8) / 0.2));
      const flash = smooth(ramp((t - 0.48) / 0.17)) * scale;
      lightboxStage.style.clipPath = shutterPath(open, width, height, scale);
      lightboxStage.style.setProperty('--flash', String(flash));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  let touchStartX = 0;
  let touchStartY = 0;
  let swiped = false;

  lightbox.addEventListener('click', event => {
    if (closing) return;
    if (event.target.closest('.lightbox-close')) { closeLightbox(); return; }
    if (swiped) { swiped = false; return; }
    const x = event.clientX ?? window.innerWidth / 2;
    moveViewer(x < window.innerWidth / 2 ? -1 : 1);
  });

  lightbox.addEventListener('touchstart', event => {
    const touch = event.changedTouches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    swiped = false;
  }, { passive: true });

  lightbox.addEventListener('touchend', event => {
    if (event.target.closest('.lightbox-close')) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    if (Math.abs(dx) < 54 || Math.abs(dx) < Math.abs(dy)) return;
    swiped = true;
    moveViewer(dx < 0 ? 1 : -1);
  }, { passive: true });

  window.addEventListener('keydown', event => {
    if (lightbox.hidden || event.isComposing || event.repeat || event.keyCode === 229) return;
    if (event.key === 'ArrowLeft') moveViewer(-1);
    if (event.key === 'ArrowRight') moveViewer(1);
  });

  // 支付手风琴交互
  const sideBtns = [...pay.querySelectorAll('.pay-side-btn')];
  const selectPay = name => {
    if (pay.dataset.active === name && guideList.children.length) return;
    pay.dataset.active = name;
    sideBtns.forEach(btn => btn.setAttribute('aria-expanded', String(btn.dataset.pay === name)));
    renderGuide(name);
  };

  for (const btn of sideBtns) {
    btn.addEventListener('mouseenter', () => {
      if (isDesktopHover() && pay.dataset.active !== btn.dataset.pay) {
        selectPay(btn.dataset.pay);
      }
    });
    btn.addEventListener('click', () => {
      if (pay.dataset.active !== btn.dataset.pay) {
        selectPay(btn.dataset.pay);
      }
    });
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      layoutFrames();
      coverageControllers.forEach(c => c.sync());
      syncJingeTabInk(true);
      renderSecNavTrack(0, false);
    }, 160);
  });

  renderGuide(pay.dataset.active || 'wechat');
  return () => {
    if (lightbox.hidden) return false;
    closeLightbox();
    return true;
  };
}

/* ==========================================================================
   「静阁」左上角矢量变形图标（四角内凹九宫格 45° → 回正九宫格 → 十字 → 左箭头）
   ========================================================================== */
function initJingeIcon() {
  const icon = byId('jinge-icon');
  if (!icon || !wbHome) return;

  const tl = byId('ji-tl');
  const tr = byId('ji-tr');
  const br = byId('ji-br');
  const bl = byId('ji-bl');
  const et = byId('ji-et');
  const er = byId('ji-er');
  const eb = byId('ji-eb');
  const el = byId('ji-el');
  const shaft = byId('ji-shaft');
  const grid = byId('ji-grid');
  const gh1 = byId('ji-gh1');
  const gh2 = byId('ji-gh2');
  const gv1 = byId('ji-gv1');
  const gv2 = byId('ji-gv2');
  if (!tl || !tr || !br || !bl || !et || !er || !eb || !el || !shaft || !grid) return;

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = v => (v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2);
  const lerp = (a, b, k) => a + (b - a) * k;
  const f = n => n.toFixed(2);
  const setLine = (node, x1, y1, x2, y2, opacity = 1) => {
    node.setAttribute('x1', f(x1));
    node.setAttribute('y1', f(y1));
    node.setAttribute('x2', f(x2));
    node.setAttribute('y2', f(y2));
    node.setAttribute('opacity', f(opacity));
  };

  // 将凹槽圆弧平滑插值为直角 L，并在 Phase 3 掰直成左箭头斜翼
  const makeCornerPath = (p0, c1, c2, m, c3, c4, p1) =>
    `M${f(p0[0])} ${f(p0[1])} C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(m[0])} ${f(m[1])} C${f(c3[0])} ${f(c3[1])} ${f(c4[0])} ${f(c4[1])} ${f(p1[0])} ${f(p1[1])}`;

  const lerpPt = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  const thirdPt = (a, b, frac) => [lerp(a[0], b[0], frac), lerp(a[1], b[1], frac)];

  // State 0 四个内凹圆弧（半径 9，圆心在四角 (8,8)/(40,8)/(40,40)/(8,40)）
  const baseTL = { p0: [8, 17], c1: [10.39, 17], c2: [12.67, 16.05], m: [14.36, 14.36], c3: [16.05, 12.67], c4: [17, 10.39], p1: [17, 8] };
  const baseTR = { p0: [31, 8], c1: [31, 10.39], c2: [31.95, 12.67], m: [33.64, 14.36], c3: [35.33, 16.05], c4: [37.61, 17], p1: [40, 17] };
  const baseBR = { p0: [40, 31], c1: [37.61, 31], c2: [35.33, 31.95], m: [33.64, 33.64], c3: [31.95, 35.33], c4: [31, 37.61], p1: [31, 40] };
  const baseBL = { p0: [17, 40], c1: [17, 37.61], c2: [16.05, 35.33], m: [14.36, 33.64], c3: [12.67, 31.95], c4: [10.39, 31], p1: [8, 31] };

  // State 2 十字/加号状态：四段凹弧汇合到中心 (24,24) 形成四个干净 90° 直角
  const crossCorner = (start, end) => ({
    p0: start,
    c1: thirdPt(start, [24, 24], 1 / 3),
    c2: thirdPt(start, [24, 24], 2 / 3),
    m: [24, 24],
    c3: thirdPt([24, 24], end, 1 / 3),
    c4: thirdPt([24, 24], end, 2 / 3),
    p1: end,
  });
  const plusTL = crossCorner([8, 24], [24, 8]);
  const plusTR = crossCorner([24, 8], [40, 24]);
  const plusBR = crossCorner([40, 24], [24, 40]);
  const plusBL = crossCorner([24, 40], [8, 24]);

  const interpCurve = (a, b, k) => makeCornerPath(
    lerpPt(a.p0, b.p0, k),
    lerpPt(a.c1, b.c1, k),
    lerpPt(a.c2, b.c2, k),
    lerpPt(a.m, b.m, k),
    lerpPt(a.c3, b.c3, k),
    lerpPt(a.c4, b.c4, k),
    lerpPt(a.p1, b.p1, k),
  );

  // State 3 左箭头两翼（左上、左下倒角往左掰直，指向 (8, 24)）
  const straightWing = (start, end) => {
    const mid = thirdPt(start, end, 0.5);
    return {
      p0: start,
      c1: thirdPt(start, mid, 1 / 3),
      c2: thirdPt(start, mid, 2 / 3),
      m: mid,
      c3: thirdPt(mid, end, 1 / 3),
      c4: thirdPt(mid, end, 2 / 3),
      p1: end,
    };
  };
  const arrowTL = straightWing([8, 24], [21, 11]);
  const arrowBL = straightWing([21, 37], [8, 24]);

  let progress = 0;
  let target = 0;
  let rafId = 0;
  let lastTime = 0;

  function render(t) {
    const u1 = ease(clamp01(t / 0.30));
    const u2 = ease(clamp01((t - 0.30) / 0.38));
    const u3 = ease(clamp01((t - 0.68) / 0.32));

    // Phase 1：内部九宫格四条线逆时针转 45° 回正
    const angle = 45 * (1 - u1);
    grid.setAttribute('transform', `rotate(${f(angle)} 24 24)`);

    // Phase 2：九宫格四条线随四角向中心合拢而越来越短，最终融进十字中心
    const gOff = lerp(5.2, 0, u2);
    const gHalf = lerp(11.5, 0, u2);
    const gOpacity = u2 < 0.85 ? 1 : 1 - (u2 - 0.85) / 0.15;
    setLine(gh1, 24 - gHalf, 24 - gOff, 24 + gHalf, 24 - gOff, gOpacity);
    setLine(gh2, 24 - gHalf, 24 + gOff, 24 + gHalf, 24 + gOff, gOpacity);
    setLine(gv1, 24 - gOff, 24 - gHalf, 24 - gOff, 24 + gHalf, gOpacity);
    setLine(gv2, 24 + gOff, 24 - gHalf, 24 + gOff, 24 + gHalf, gOpacity);

    // 外框四段平边随 u2 缩短至 0（四角合拢成十字四端）
    const edgeHalf = lerp(7, 0, u2);
    const edgeOp = u2 < 0.96 ? 1 : (1 - u2) / 0.04;
    setLine(et, 24 - edgeHalf, 8, 24 + edgeHalf, 8, edgeOp);
    setLine(er, 40, 24 - edgeHalf, 40, 24 + edgeHalf, edgeOp);
    setLine(eb, 24 + edgeHalf, 40, 24 - edgeHalf, 40, edgeOp);
    setLine(el, 8, 24 + edgeHalf, 8, 24 - edgeHalf, edgeOp);

    if (u3 <= 0.001) {
      tl.setAttribute('d', interpCurve(baseTL, plusTL, u2));
      tr.setAttribute('d', interpCurve(baseTR, plusTR, u2));
      br.setAttribute('d', interpCurve(baseBR, plusBR, u2));
      bl.setAttribute('d', interpCurve(baseBL, plusBL, u2));
      tr.setAttribute('opacity', '1');
      br.setAttribute('opacity', '1');
      shaft.setAttribute('opacity', '0');
    } else {
      // Phase 3：左上与左下倒角向左掰直形成箭头两翼，横轴稳稳贯通 (8,24)→(40,24)
      tl.setAttribute('d', interpCurve(plusTL, arrowTL, u3));
      bl.setAttribute('d', interpCurve(plusBL, arrowBL, u3));
      tr.setAttribute('opacity', '0');
      br.setAttribute('opacity', '0');
      setLine(shaft, lerp(24, 8, u3), 24, 40, 24, 1);
    }
    icon.dataset.progress = f(t);
  }

  function tick(now) {
    const dt = Math.min(48, now - lastTime);
    lastTime = now;
    const dur = target > progress ? 540 : 420;
    const step = dt / dur;
    if (progress < target) progress = Math.min(target, progress + step);
    else if (progress > target) progress = Math.max(target, progress - step);
    render(progress);
    if (Math.abs(progress - target) > 0.001) {
      rafId = requestAnimationFrame(tick);
    } else {
      progress = target;
      render(progress);
      rafId = 0;
    }
  }

  function setTarget(next) {
    target = next ? 1 : 0;
    wbHome.classList.toggle('is-armed', Boolean(next));
    if (isReduced()) {
      cancelAnimationFrame(rafId);
      rafId = 0;
      progress = target;
      render(progress);
      return;
    }
    if (!rafId && Math.abs(progress - target) > 0.001) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  render(0);

  // 桌面端悬停与键盘聚焦
  wbHome.addEventListener('mouseenter', () => {
    if (isDesktopHover()) setTarget(1);
  });
  wbHome.addEventListener('mouseleave', () => {
    if (isDesktopHover()) setTarget(0);
  });
  wbHome.addEventListener('focus', () => setTarget(1));
  wbHome.addEventListener('blur', () => setTarget(0));

  // 移动端全屏触屏滑入检测：手指按住从任意位置滑进「静阁」区域即刻变形，区域内松手返回首页
  let touchArmed = false;
  let suppressClickUntil = 0;

  const isInHomeHit = (clientX, clientY) => {
    if (!viewWorkbench || viewWorkbench.hidden) return false;
    const rect = wbHome.getBoundingClientRect();
    const pad = 10;
    return clientX >= rect.left - pad
      && clientX <= rect.right + pad
      && clientY >= rect.top - pad
      && clientY <= rect.bottom + pad;
  };

  const updateTouchHit = touches => {
    if (!viewWorkbench || viewWorkbench.hidden) return false;
    let inside = false;
    for (const touch of touches) {
      if (isInHomeHit(touch.clientX, touch.clientY)) {
        inside = true;
        break;
      }
    }
    if (inside !== touchArmed) {
      touchArmed = inside;
      setTarget(inside ? 1 : 0);
    }
    return inside;
  };

  window.addEventListener('touchstart', event => {
    updateTouchHit(event.touches);
  }, { passive: true });

  window.addEventListener('touchmove', event => {
    updateTouchHit(event.touches);
  }, { passive: true });

  window.addEventListener('touchend', event => {
    if (!touchArmed) return;
    const changed = event.changedTouches[0];
    const releaseInside = changed ? isInHomeHit(changed.clientX, changed.clientY) : true;
    touchArmed = false;
    setTarget(0);
    if (releaseInside && viewWorkbench && !viewWorkbench.hidden) {
      suppressClickUntil = Date.now() + 450;
      goHomeTo('');
    }
  }, { passive: true });

  window.addEventListener('touchcancel', () => {
    if (!touchArmed) return;
    touchArmed = false;
    setTarget(0);
  }, { passive: true });

  wbHome.addEventListener('click', () => {
    if (Date.now() < suppressClickUntil) return;
    setTarget(0);
    goHomeTo('');
  });

  // 供调试/测试在需要时观察中间帧
  icon._renderProgress = t => {
    cancelAnimationFrame(rafId);
    rafId = 0;
    progress = clamp01(t);
    target = progress;
    render(progress);
  };
}

/* ==========================================================================
   导入入口矢量变形（虚线聚集至四圆角并向外扩张成四色实线 + 中央加号顺时针旋转化为静阁符号）
   ========================================================================== */
function initImportMorph() {
  const ring = byId('import-ring');
  const irTL = byId('ir-tl');
  const irTR = byId('ir-tr');
  const irBR = byId('ir-br');
  const irBL = byId('ir-bl');
  const rotG = byId('im-rot');
  const imTL = byId('im-tl');
  const imTR = byId('im-tr');
  const imBR = byId('im-br');
  const imBL = byId('im-bl');
  const imET = byId('im-et');
  const imER = byId('im-er');
  const imEB = byId('im-eb');
  const imEL = byId('im-el');
  const imGrid = byId('im-grid');
  const imGH1 = byId('im-gh1');
  const imGH2 = byId('im-gh2');
  const imGV1 = byId('im-gv1');
  const imGV2 = byId('im-gv2');
  if (!ring || !irTL || !irTR || !irBR || !irBL || !rotG || !imTL || !imGrid) return null;

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const easeInOut = v => (v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2);
  const easeOut = v => 1 - Math.pow(1 - v, 3);
  const lerp = (a, b, k) => a + (b - a) * k;
  const f = n => n.toFixed(2);
  const setLine = (node, x1, y1, x2, y2, opacity = 1) => {
    node.setAttribute('x1', f(x1));
    node.setAttribute('y1', f(y1));
    node.setAttribute('x2', f(x2));
    node.setAttribute('y2', f(y2));
    node.setAttribute('opacity', f(opacity));
  };

  // 打字特效四种极光色：薄荷青、冰川蓝灰、极光紫、霓虹品红
  const baseRGBA = [214, 226, 244, 0.62];
  const cornerTargets = [
    [irTL, [140, 224, 200, 0.98]],
    [irTR, [197, 211, 226, 0.98]],
    [irBR, [167, 139, 250, 0.98]],
    [irBL, [228, 124, 245, 0.98]],
  ];
  const lerpRgba = (a, b, k) =>
    `rgba(${Math.round(lerp(a[0], b[0], k))}, ${Math.round(lerp(a[1], b[1], k))}, ${Math.round(lerp(a[2], b[2], k))}, ${lerp(a[3], b[3], k).toFixed(3)})`;

  // 静阁符号四角与加号态几何（与 initJingeIcon 同源）
  const makeCornerPath = (p0, c1, c2, m, c3, c4, p1) =>
    `M${f(p0[0])} ${f(p0[1])} C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(m[0])} ${f(m[1])} C${f(c3[0])} ${f(c3[1])} ${f(c4[0])} ${f(c4[1])} ${f(p1[0])} ${f(p1[1])}`;
  const lerpPt = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  const thirdPt = (a, b, frac) => [lerp(a[0], b[0], frac), lerp(a[1], b[1], frac)];

  const baseTL = { p0: [8, 17], c1: [10.39, 17], c2: [12.67, 16.05], m: [14.36, 14.36], c3: [16.05, 12.67], c4: [17, 10.39], p1: [17, 8] };
  const baseTR = { p0: [31, 8], c1: [31, 10.39], c2: [31.95, 12.67], m: [33.64, 14.36], c3: [35.33, 16.05], c4: [37.61, 17], p1: [40, 17] };
  const baseBR = { p0: [40, 31], c1: [37.61, 31], c2: [35.33, 31.95], m: [33.64, 33.64], c3: [31.95, 35.33], c4: [31, 37.61], p1: [31, 40] };
  const baseBL = { p0: [17, 40], c1: [17, 37.61], c2: [16.05, 35.33], m: [14.36, 33.64], c3: [12.67, 31.95], c4: [10.39, 31], p1: [8, 31] };

  const crossCorner = (start, end) => ({
    p0: start,
    c1: thirdPt(start, [24, 24], 1 / 3),
    c2: thirdPt(start, [24, 24], 2 / 3),
    m: [24, 24],
    c3: thirdPt([24, 24], end, 1 / 3),
    c4: thirdPt([24, 24], end, 2 / 3),
    p1: end,
  });
  const plusTL = crossCorner([8, 24], [24, 8]);
  const plusTR = crossCorner([24, 8], [40, 24]);
  const plusBR = crossCorner([40, 24], [24, 40]);
  const plusBL = crossCorner([24, 40], [8, 24]);

  const interpCurve = (a, b, k) => makeCornerPath(
    lerpPt(a.p0, b.p0, k),
    lerpPt(a.c1, b.c1, k),
    lerpPt(a.c2, b.c2, k),
    lerpPt(a.m, b.m, k),
    lerpPt(a.c3, b.c3, k),
    lerpPt(a.c4, b.c4, k),
    lerpPt(a.p1, b.p1, k),
  );

  let progress = 0;
  let target = 0;
  let rafId = 0;
  let cancelRafId = 0;
  let lastTime = 0;
  let hovered = false;
  let focused = false;
  let dragging = false;
  let hasFile = false;

  function applyBorderGeometry(exp, arm, dashValue, offsetValue, colBlend) {
    const r = 22;
    const x0 = 6 - exp;
    const y0 = 6 - exp;
    const x1 = 154 + exp;
    const y1 = 154 + exp;

    irTL.setAttribute('d', `M ${f(x0 + r + arm)} ${f(y0)} H ${f(x0 + r)} A ${r} ${r} 0 0 0 ${f(x0)} ${f(y0 + r)} V ${f(y0 + r + arm)}`);
    irTR.setAttribute('d', `M ${f(x1)} ${f(y0 + r + arm)} V ${f(y0 + r)} A ${r} ${r} 0 0 0 ${f(x1 - r)} ${f(y0)} H ${f(x1 - r - arm)}`);
    irBR.setAttribute('d', `M ${f(x1 - r - arm)} ${f(y1)} H ${f(x1 - r)} A ${r} ${r} 0 0 0 ${f(x1)} ${f(y1 - r)} V ${f(y1 - r - arm)}`);
    irBL.setAttribute('d', `M ${f(x0)} ${f(y1 - r - arm)} V ${f(y1 - r)} A ${r} ${r} 0 0 0 ${f(x0 + r)} ${f(y1)} H ${f(x0 + r + arm)}`);

    for (const [pathEl, rgb] of cornerTargets) {
      if (dashValue === 'none') {
        pathEl.removeAttribute('stroke-dasharray');
        pathEl.removeAttribute('stroke-dashoffset');
      } else {
        pathEl.setAttribute('stroke-dasharray', dashValue);
        pathEl.setAttribute('stroke-dashoffset', offsetValue);
      }
      const strokeColor = lerpRgba(baseRGBA, rgb, colBlend);
      pathEl.setAttribute('stroke', strokeColor);
      pathEl.style.stroke = strokeColor;
    }
  }

  function render(t) {
    const uExp = easeOut(t);
    const uArm = easeInOut(t);
    const uDash = easeInOut(clamp01(t / 0.72));
    const uCol = easeOut(t);

    // 1. 外框：虚线向四角聚集融合为实线、两臂缩短并向四周展开
    const gap = lerp(12.09, 0, uDash);
    const dash = lerp(11, 34, uDash);
    const dashValue = gap <= 0.2 ? 'none' : `${f(dash)} ${f(gap)}`;
    const offsetValue = gap <= 0.2 ? '0' : f(lerp(-5.5, 0, uDash));
    applyBorderGeometry(lerp(0, 10, uExp), lerp(52, 16, uArm), dashValue, offsetValue, uCol);
    ring.dataset.progress = f(t);

    // 2. 中央符号：加号顺时针缓入缓出旋转 360° 的同时展开为静阁符号（四角内凹 + 45° 九宫格）
    const rotDeg = t < 1 ? Math.min(359.99, 360 * easeInOut(t)) : 360;
    rotG.setAttribute('transform', `rotate(${f(rotDeg)} 24 24)`);
    rotG.setAttribute('opacity', '1');

    const uA = easeInOut(clamp01(t / 0.66));
    const uB = easeInOut(clamp01((t - 0.48) / 0.52));

    imTL.setAttribute('d', interpCurve(plusTL, baseTL, uA));
    imTR.setAttribute('d', interpCurve(plusTR, baseTR, uA));
    imBR.setAttribute('d', interpCurve(plusBR, baseBR, uA));
    imBL.setAttribute('d', interpCurve(plusBL, baseBL, uA));

    const edgeHalf = lerp(0, 7, uA);
    const edgeOp = uA <= 0.04 ? 0 : clamp01((uA - 0.04) / 0.16);
    setLine(imET, 24 - edgeHalf, 8, 24 + edgeHalf, 8, edgeOp);
    setLine(imER, 40, 24 - edgeHalf, 40, 24 + edgeHalf, edgeOp);
    setLine(imEB, 24 + edgeHalf, 40, 24 - edgeHalf, 40, edgeOp);
    setLine(imEL, 8, 24 + edgeHalf, 8, 24 - edgeHalf, edgeOp);

    const gOff = lerp(0, 5.2, uA);
    const gHalf = lerp(0, 11.5, uA);
    const gOp = uA <= 0.14 ? 0 : clamp01((uA - 0.14) / 0.36);
    setLine(imGH1, 24 - gHalf, 24 - gOff, 24 + gHalf, 24 - gOff, gOp);
    setLine(imGH2, 24 - gHalf, 24 + gOff, 24 + gHalf, 24 + gOff, gOp);
    setLine(imGV1, 24 - gOff, 24 - gHalf, 24 - gOff, 24 + gHalf, gOp);
    setLine(imGV2, 24 + gOff, 24 - gHalf, 24 + gOff, 24 + gHalf, gOp);
    const gridDeg = t < 1 ? Math.min(44.99, 45 * uB) : 45;
    imGrid.setAttribute('transform', `rotate(${f(gridDeg)} 24 24)`);
  }

  // 取消导入专属还原动画：1) 四边收回并慢慢变成虚线 → 2) 褪色为白色 → 3) 中央由一点向四周伸出加号
  function renderCancelReset(p) {
    const uClose = easeInOut(clamp01(p / 0.48));
    const uDash = easeInOut(clamp01((p - 0.08) / 0.44));
    const uFade = easeOut(clamp01((p - 0.44) / 0.44));

    const exp = lerp(10, 0, uClose);
    const arm = lerp(16, 52, uClose);
    const gap = lerp(0, 12.09, uDash);
    const dash = lerp(34, 11, uDash);
    const dashValue = gap <= 0.2 ? 'none' : `${f(dash)} ${f(gap)}`;
    const offsetValue = gap <= 0.2 ? '0' : f(lerp(0, -5.5, uDash));
    applyBorderGeometry(exp, arm, dashValue, offsetValue, 1 - uFade);
    ring.dataset.progress = f(1 - uClose);
    ring.dataset.cancelProgress = f(p);

    // 中央由一点（24, 24）向四周伸出加号
    rotG.setAttribute('transform', 'rotate(0 24 24)');
    const dotOp = clamp01((p - 0.32) / 0.12);
    const uPlus = easeOut(clamp01((p - 0.42) / 0.50));
    const len = lerp(0.05, 16, uPlus);
    rotG.setAttribute('opacity', f(dotOp));

    const growTL = crossCorner([24 - len, 24], [24, 24 - len]);
    const growTR = crossCorner([24, 24 - len], [24 + len, 24]);
    const growBR = crossCorner([24 + len, 24], [24, 24 + len]);
    const growBL = crossCorner([24, 24 + len], [24 - len, 24]);
    imTL.setAttribute('d', makeCornerPath(growTL.p0, growTL.c1, growTL.c2, growTL.m, growTL.c3, growTL.c4, growTL.p1));
    imTR.setAttribute('d', makeCornerPath(growTR.p0, growTR.c1, growTR.c2, growTR.m, growTR.c3, growTR.c4, growTR.p1));
    imBR.setAttribute('d', makeCornerPath(growBR.p0, growBR.c1, growBR.c2, growBR.m, growBR.c3, growBR.c4, growBR.p1));
    imBL.setAttribute('d', makeCornerPath(growBL.p0, growBL.c1, growBL.c2, growBL.m, growBL.c3, growBL.c4, growBL.p1));

    setLine(imET, 24, 8, 24, 8, 0);
    setLine(imER, 40, 24, 40, 24, 0);
    setLine(imEB, 24, 40, 24, 40, 0);
    setLine(imEL, 8, 24, 8, 24, 0);
    setLine(imGH1, 24, 24, 24, 24, 0);
    setLine(imGH2, 24, 24, 24, 24, 0);
    setLine(imGV1, 24, 24, 24, 24, 0);
    setLine(imGV2, 24, 24, 24, 24, 0);
    imGrid.setAttribute('transform', 'rotate(0 24 24)');
  }

  function playCancelReset() {
    cancelAnimationFrame(rafId);
    rafId = 0;
    cancelAnimationFrame(cancelRafId);
    cancelRafId = 0;
    hasFile = false;
    hovered = false;
    progress = 0;
    target = 0;
    zone?.classList?.remove?.('is-import-hover');

    if (isReduced()) {
      render(0);
      delete ring.dataset.cancelProgress;
      return;
    }

    const dur = 820;
    const t0 = performance.now();
    renderCancelReset(0);
    const step = now => {
      const p = clamp01((now - t0) / dur);
      renderCancelReset(p);
      if (p < 1) {
        cancelRafId = requestAnimationFrame(step);
      } else {
        cancelRafId = 0;
        delete ring.dataset.cancelProgress;
        progress = 0;
        target = 0;
        render(0);
        if (hovered || focused || dragging) syncTarget(false);
      }
    };
    cancelRafId = requestAnimationFrame(step);
  }

  function tick(now) {
    const dt = Math.min(48, now - lastTime);
    lastTime = now;
    const dur = target > progress ? 520 : 400;
    const step = dt / dur;
    if (progress < target) progress = Math.min(target, progress + step);
    else if (progress > target) progress = Math.max(target, progress - step);
    render(progress);
    if (Math.abs(progress - target) > 0.001) {
      rafId = requestAnimationFrame(tick);
    } else {
      progress = target;
      render(progress);
      rafId = 0;
    }
  }

  function syncTarget(instant = false) {
    if (cancelRafId && !hasFile) return;
    if (cancelRafId && hasFile) {
      cancelAnimationFrame(cancelRafId);
      cancelRafId = 0;
      delete ring.dataset.cancelProgress;
    }
    const active = hasFile || hovered || focused || dragging;
    target = active ? 1 : 0;
    zone?.classList?.toggle?.('is-import-hover', !hasFile && (hovered || focused));
    if (instant || isReduced()) {
      cancelAnimationFrame(rafId);
      rafId = 0;
      progress = target;
      render(progress);
      return;
    }
    if (!rafId && Math.abs(progress - target) > 0.001) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  // 有文件时：桌面端直接拖拽文件图标、移动端长按 320ms 后拖出四边框外松手取消本次导入
  if (importSquareHit && importFileIcon) {
    const LONG_PRESS_MS = 320;
    const MOVE_START_PX = 6;
    const TOUCH_SLOP_PX = 10;
    let dragPointerId = null;
    let dragPointerType = '';
    let startX = 0;
    let startY = 0;
    let lastDx = 0;
    let lastDy = 0;
    let dragActive = false;
    let dragOut = false;
    let longPressTimer = 0;
    let snapTimer = 0;
    let dismissTimer = 0;
    let suppressClickUntil = 0;

    const clearLongPress = () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = 0;
      }
    };

    const beginDragVisual = () => {
      dragActive = true;
      dragOut = false;
      clearTimeout(snapTimer);
      clearTimeout(dismissTimer);
      zone?.classList?.remove?.('is-file-snapping', 'is-file-dismissing', 'is-file-drag-out');
      zone?.classList?.add?.('is-file-dragging');
      importFileIcon.style.transform = `translate3d(${lastDx.toFixed(1)}px, ${lastDy.toFixed(1)}px, 0) scale(1.08)`;
      importFileIcon.style.opacity = '1';
      try { importSquareHit.setPointerCapture?.(dragPointerId); } catch { /* ignore */ }
    };

    const updateDragVisual = (dx, dy) => {
      lastDx = dx;
      lastDy = dy;
      const isOut = Math.abs(dx) > 94 || Math.abs(dy) > 94 || Math.hypot(dx, dy) > 106;
      dragOut = isOut;
      zone?.classList?.toggle?.('is-file-drag-out', isOut);
      importFileIcon.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${isOut ? 0.84 : 1.08})`;
      importFileIcon.style.opacity = isOut ? '0.42' : '1';
    };

    const finishFileDrag = cancelled => {
      clearLongPress();
      const pid = dragPointerId;
      const wasActive = dragActive;
      const wasOut = dragOut && !cancelled;
      const dx = lastDx;
      const dy = lastDy;
      dragPointerId = null;
      dragPointerType = '';
      dragActive = false;
      dragOut = false;
      lastDx = 0;
      lastDy = 0;
      if (pid !== null) {
        try { importSquareHit.releasePointerCapture?.(pid); } catch { /* ignore */ }
      }
      if (!wasActive) return;
      suppressClickUntil = performance.now() + 360;
      zone?.classList?.remove?.('is-file-dragging', 'is-file-drag-out');

      if (wasOut && current) {
        if (isReduced()) {
          importFileIcon.style.transform = '';
          importFileIcon.style.opacity = '';
          cancelImport();
          return;
        }
        zone?.classList?.add?.('is-file-dismissing');
        importFileIcon.style.transform = `translate3d(${(dx * 1.12).toFixed(1)}px, ${(dy * 1.12).toFixed(1)}px, 0) scale(0.5)`;
        importFileIcon.style.opacity = '0';
        dismissTimer = setTimeout(() => {
          zone?.classList?.remove?.('is-file-dismissing');
          importFileIcon.style.transform = '';
          importFileIcon.style.opacity = '';
          cancelImport();
        }, 175);
      } else {
        zone?.classList?.add?.('is-file-snapping');
        importFileIcon.style.transform = '';
        importFileIcon.style.opacity = '';
        snapTimer = setTimeout(() => {
          zone?.classList?.remove?.('is-file-snapping');
        }, 340);
      }
    };

    importSquareHit.addEventListener('pointerdown', event => {
      if (!current || !zone?.classList?.contains?.('has-file')) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (dragPointerId !== null) return;
      clearLongPress();
      dragPointerId = event.pointerId;
      dragPointerType = event.pointerType;
      startX = event.clientX;
      startY = event.clientY;
      lastDx = 0;
      lastDy = 0;
      dragActive = false;
      dragOut = false;

      if (event.pointerType === 'touch') {
        longPressTimer = setTimeout(() => {
          longPressTimer = 0;
          if (dragPointerId !== event.pointerId || !current) return;
          beginDragVisual();
        }, LONG_PRESS_MS);
      }
    });

    window.addEventListener('pointermove', event => {
      if (dragPointerId === null || event.pointerId !== dragPointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      const dist = Math.hypot(dx, dy);

      if (!dragActive) {
        if (dragPointerType === 'touch') {
          if (dist > TOUCH_SLOP_PX) {
            clearLongPress();
            dragPointerId = null;
            dragPointerType = '';
          }
          return;
        }
        if (dist < MOVE_START_PX) return;
        beginDragVisual();
      }
      updateDragVisual(dx, dy);
    });

    window.addEventListener('touchmove', event => {
      if (dragActive && dragPointerType === 'touch') {
        event.preventDefault();
      }
    }, { passive: false });

    window.addEventListener('pointerup', event => {
      if (dragPointerId === null || event.pointerId !== dragPointerId) return;
      finishFileDrag(false);
    });

    window.addEventListener('pointercancel', event => {
      if (dragPointerId === null || event.pointerId !== dragPointerId) return;
      finishFileDrag(true);
    });

    importSquareHit.addEventListener('contextmenu', event => {
      if (current && (dragActive || longPressTimer)) event.preventDefault();
    });

    importSquareHit.addEventListener('click', event => {
      if (performance.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
  }

  render(0);

  if (importSquareHit) {
    importSquareHit.addEventListener('mouseenter', () => {
      if (!isDesktopHover()) return;
      hovered = true;
      syncTarget(false);
    });
    importSquareHit.addEventListener('mouseleave', () => {
      if (!isDesktopHover()) return;
      hovered = false;
      syncTarget(false);
    });
  }
  if (input) {
    input.addEventListener('focus', () => {
      focused = true;
      syncTarget(false);
    });
    input.addEventListener('blur', () => {
      focused = false;
      syncTarget(false);
    });
  }
  for (const textEl of [importTitle, importFormats].filter(Boolean)) {
    textEl.addEventListener('click', () => {
      if (!current) input?.click?.();
    });
    textEl.addEventListener('mouseenter', () => {
      if (!isDesktopHover() || current) return;
      hovered = true;
      syncTarget(false);
    });
    textEl.addEventListener('mouseleave', () => {
      if (!isDesktopHover()) return;
      hovered = false;
      syncTarget(false);
    });
  }
  if (importRechoose) {
    importRechoose.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        input?.click?.();
      }
    });
  }

  ring._renderProgress = t => {
    cancelAnimationFrame(rafId);
    rafId = 0;
    cancelAnimationFrame(cancelRafId);
    cancelRafId = 0;
    progress = clamp01(t);
    target = progress;
    render(progress);
  };

  ring._renderCancelReset = p => {
    cancelAnimationFrame(rafId);
    rafId = 0;
    cancelAnimationFrame(cancelRafId);
    cancelRafId = 0;
    renderCancelReset(clamp01(p));
  };

  return {
    setHasFile(next) {
      hasFile = Boolean(next);
      syncTarget(hasFile);
    },
    setDragging(next) {
      dragging = Boolean(next);
      syncTarget(false);
    },
    playCancelReset,
  };
}

/* ==========================================================================
   电脑端页面鼠标拖动上下滚动（含 6px 点击防误触与柔和惯性）
   ========================================================================== */
function initPageDragScroll() {
  const DRAG_THRESHOLD = 6;
  let armed = false;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startScrollY = 0;
  let lastY = 0;
  let lastTime = 0;
  let velocity = 0;
  let momentumRaf = 0;
  let suppressClickUntil = 0;

  const stopMomentum = () => {
    if (momentumRaf) {
      cancelAnimationFrame(momentumRaf);
      momentumRaf = 0;
    }
  };

  const finishDrag = () => {
    if (!armed && !dragging) return;
    const wasDragging = dragging;
    armed = false;
    dragging = false;
    document.documentElement.classList.remove('is-page-dragging');
    if (!wasDragging) return;
    suppressClickUntil = Date.now() + 200;

    if (performance.now() - lastTime > 90) velocity = 0;
    if (isReduced() || Math.abs(velocity) < 0.08) return;
    let v = Math.max(-2.4, Math.min(2.4, velocity));
    let prev = performance.now();
    const step = now => {
      const dt = Math.min(32, now - prev);
      prev = now;
      window.scrollBy(0, -v * dt);
      v *= Math.pow(0.92, dt / 16);
      if (Math.abs(v) > 0.04) {
        momentumRaf = requestAnimationFrame(step);
      } else {
        momentumRaf = 0;
      }
    };
    momentumRaf = requestAnimationFrame(step);
  };

  window.addEventListener('mousedown', event => {
    if (!isDesktopHover() || event.button !== 0) return;
    if (event.target?.closest?.('input, textarea, select, option, [contenteditable="true"], .jinge-sec-nav, .jinge-cov-search, .drop-zone.has-file .import-square-hit')) return;
    const lightbox = byId('lightbox');
    if (lightbox && !lightbox.hidden) return;
    stopMomentum();
    armed = true;
    dragging = false;
    startX = event.clientX;
    startY = event.clientY;
    startScrollY = window.scrollY;
    lastY = event.clientY;
    lastTime = performance.now();
    velocity = 0;
  });

  window.addEventListener('mousemove', event => {
    if (!armed) return;
    if ((event.buttons & 1) === 0) {
      finishDrag();
      return;
    }
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!dragging) {
      if (Math.abs(dx) >= DRAG_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
        armed = false;
        return;
      }
      if (Math.abs(dy) < DRAG_THRESHOLD) return;
      dragging = true;
      document.documentElement.classList.add('is-page-dragging');
    }
    event.preventDefault();
    const now = performance.now();
    const dt = Math.max(1, now - lastTime);
    velocity = velocity * 0.45 + ((event.clientY - lastY) / dt) * 0.55;
    lastY = event.clientY;
    lastTime = now;
    window.scrollTo({ top: startScrollY - dy, behavior: 'auto' });
  }, { passive: false });

  window.addEventListener('mouseup', finishDrag);
  window.addEventListener('blur', finishDrag);
  window.addEventListener('wheel', stopMomentum, { passive: true });
  window.addEventListener('keydown', stopMomentum);

  window.addEventListener('dragstart', event => {
    if (armed || dragging) event.preventDefault();
  });

  window.addEventListener('click', event => {
    if (Date.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
}

function initSite() {
  initPageDragScroll();
  let pendingScrollPickerTimer = 0;
  let pendingScrollPickerCleanup = null;

  for (const button of document.querySelectorAll('[data-scroll-to]')) {
    button.addEventListener('click', () => {
      const target = byId(button.dataset.scrollTo);
      if (!target) return;
      target.focus({ preventScroll: true });
      const openAfter = button.dataset.openPicker === 'true';
      if (!openAfter) {
        target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
        return;
      }
      if (pendingScrollPickerCleanup) pendingScrollPickerCleanup();
      const triggerPicker = () => {
        if (pendingScrollPickerCleanup) pendingScrollPickerCleanup();
        input?.click?.();
      };
      if (isReduced()) {
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
        requestAnimationFrame(() => requestAnimationFrame(triggerPicker));
        return;
      }
      const dist = Math.abs(target.getBoundingClientRect().top);
      if (dist < 16) {
        triggerPicker();
        return;
      }
      let settled = false;
      const onScrollEnd = () => {
        if (settled) return;
        settled = true;
        triggerPicker();
      };
      const cleanup = () => {
        clearTimeout(pendingScrollPickerTimer);
        pendingScrollPickerTimer = 0;
        window.removeEventListener('scrollend', onScrollEnd);
        pendingScrollPickerCleanup = null;
      };
      pendingScrollPickerCleanup = cleanup;
      window.addEventListener('scrollend', onScrollEnd, { once: true });
      pendingScrollPickerTimer = setTimeout(onScrollEnd, 850);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  if (openWorkbenchBtn) {
    openWorkbenchBtn.addEventListener('click', () => enterWorkbench(null));
  }
  if (heroResumeBtn) {
    heroResumeBtn.addEventListener('click', () => enterWorkbench(null));
  }

  const wbTabs = [...document.querySelectorAll('.jinge-nav-link[data-wb-tab]')];
  wbTabs.forEach((tabBtn, idx) => {
    tabBtn.addEventListener('click', () => {
      if (tabBtn.dataset.wbTab === 'coverage' && activeWbTab === 'coverage' &&
          rules.isOpen()) {
        ++tabRevision;
        rules.top();
        return;
      }
      setWbTab(tabBtn.dataset.wbTab, true);
    });
    tabBtn.addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const dir = (event.key === 'ArrowDown' || event.key === 'ArrowRight') ? 1 : -1;
      const next = wbTabs[(idx + dir + wbTabs.length) % wbTabs.length];
      if (!next) return;
      next.focus();
      setWbTab(next.dataset.wbTab, true);
    });
  });

  viewWorkbench.addEventListener('click', event => {
    if (!event.target.closest('[data-open-rules]')) return;
    event.preventDefault();
    if (activeWbTab !== 'coverage') {
      saveWbTabState();
      setWbTab('coverage', false);
    }
    ++tabRevision;
    rules.open();
    const title = byId('rules-title');
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  });

  // 第 1 页副标题链接：直接定位到第 2 页用途待确认 / 重新导入对账文件（跳首页 #sec-import）
  if (jingeGoUnclear) {
    jingeGoUnclear.addEventListener('click', () => {
      setWbTab('results', false, 'wb-unclear');
    });
  }

  for (const btn of [jingeGoImport, jingeGoImportEmpty, ...document.querySelectorAll('[data-go-import]')].filter(Boolean)) {
    btn.addEventListener('click', () => goHomeTo('sec-import', true));
  }

  // 顶部「导出完整证据清单」小字下拉菜单（无卡片两阶段线条展开/收起）
  if (jingeExportBtn && jingeExportMenu) {
    jingeExportBtn.addEventListener('click', event => {
      event.stopPropagation();
      setExportMenu(!exportMenuOpen);
    });
    document.addEventListener('click', event => {
      if (exportMenuOpen && !jingeExport?.contains(event.target)) {
        setExportMenu(false);
      }
    });
  }

  if (jingeDlExcel) {
    jingeDlExcel.addEventListener('click', () => {
      if (!current) return;
      const rows = evidenceRows(current);
      const url = URL.createObjectURL(new Blob([evidenceWorkbook(rows)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = '证据清单.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportMenu(false);
    });
  }

  if (jingeDlCsv) {
    jingeDlCsv.addEventListener('click', () => {
      if (!current) return;
      const rows = evidenceRows(current);
      const url = URL.createObjectURL(new Blob(['\uFEFF', evidenceCsv(rows)], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = '证据清单.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportMenu(false);
    });
  }

  if (coverageSearch) {
    coverageSearch.addEventListener('input', () => {
      syncCovSearchValueState();
      renderCoverage(coverageEntries, coverageSearch.value);
    });
  }

  if (covSearchBtn && coverageSearch) {
    covSearchBtn.addEventListener('click', () => {
      if (coverageSearch.value.trim().length > 0) {
        coverageSearch.value = '';
        syncCovSearchValueState();
        renderCoverage(coverageEntries, '');
      }
      coverageSearch.focus();
    });
  }

  initSecNavInteraction();

  for (const button of document.querySelectorAll('[data-go-home]')) {
    button.addEventListener('click', () => goHomeTo(''));
  }

  importMorphCtrl = initImportMorph();
  initJingeIcon();
  initCards();
  const dismissViewer = initExportAndViewer();
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229) return;
    if (exportMenuOpen) {
      setExportMenu(false);
      jingeExportBtn.focus({ preventScroll: true });
    } else if (!dismissViewer?.()) {
      if (!showingJinge) return;
      if (activeWbTab === 'coverage' && rules.back()) {
        byId('wb-tab-coverage')?.focus({ preventScroll: true });
        ++tabRevision;
      } else if (activeWbTab === 'home') {
        goHomeTo('');
      } else {
        setWbTab('home');
        jingeHeadline?.focus?.({ preventScroll: true });
      }
    }
    event.preventDefault();
  });
  initSectionTyping();

  window.addEventListener('scroll', () => {
    syncJingeBarScroll(true);
    if (!secNavScrollRaf) {
      secNavScrollRaf = requestAnimationFrame(() => {
        secNavScrollRaf = 0;
        syncSecNavFromScroll();
      });
    }
  }, { passive: true });
  window.addEventListener('scrollend', () => {
    secNavScrollLockUntil = 0;
  }, { passive: true });
  window.addEventListener('wheel', event => {
    if (carryRedBar && window.scrollY <= 0 && event.deltaY < 0 && !programmaticScroll) {
      carryRedBar = false;
      wbNav?.classList.remove('is-scrolled');
    }
  }, { passive: true });
  if (window.history && 'scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
  }
  window.addEventListener('hashchange', () => route(false));
  initResultMotion(results);
  route(true);
  void initHeroTyping().then(() => heroLinksIntro?.play());
  syncJingeBarScroll(false);
}

renderCoverage(coverage);
if (site) {
  rules = initRulesPanel();
  rules.update(null);
  initSite();
}
