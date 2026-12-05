(() => {
'use strict';

/* ============================ helpers ============================ */
const $ = id => document.getElementById(id);
// storage can be missing or throw (private mode, sandboxed frames)
const store = {
  get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} },
};
// public link of the app (used by the share button)
const SHARE_URL = 'https://zhamulaevraiza-debug.github.io/zikr-33/';
const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, parent) {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(el);
  return el;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeInQuad = t => t * t;
const easeOutBack = t => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const linear = t => t;
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hex(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function mix(a, b, t) { const A = hex(a), B = hex(b); return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`; }

/* run token: every sequence aborts when the app restarts */
let runId = 0;
const ABORT = { abort: true };
function wait(ms) { const id = runId; return new Promise((res, rej) => setTimeout(() => (id === runId ? res() : rej(ABORT)), ms)); }
function guard(p) { return p.catch(e => { if (e !== ABORT) console.error(e); }); }

/* tweens */
let tweens = [];
function tween(obj, key, to, dur, ease = easeInOut) {
  return new Promise(res => {
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].obj === obj && tweens[i].key === key) { tweens[i].res(); tweens.splice(i, 1); }
    if (dur <= 0) { obj[key] = to; res(); return; }
    tweens.push({ obj, key, from: obj[key], to, dur, t0: performance.now(), ease, res });
  });
}
function updateTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    const p = clamp((now - tw.t0) / tw.dur, 0, 1);
    tw.obj[tw.key] = tw.from + (tw.to - tw.from) * tw.ease(p);
    if (p >= 1) { tweens.splice(i, 1); tw.res(); }
  }
}

/* ============================ constants ============================ */
const CX = 190, CY = 486, R = 127;           // ring (bigger, heart never covers beads)
const POS = 34, STEP = 360 / POS;             // 33 beads + imam
const GL_L = 60, GL_T = CY - 140, GL_W = 260, GL_H = 280;   // heart WebGL canvas (stage px)
const HEART_SCALE = .93;
const DY = 40;                                // whole scene (heart, ring, texts, garden) sits 40px lower than designed
const DEMO = /[?&]demo/.test(location.search);
const DEMO_TIMES = [15, 16.25, 17.25, 18.5, 19.5, 20.25, 21, 21.5, 22.25, 22.75, 23.25, 23.75, 24.25, 24.75, 25.25, 25.75, 26.25, 26.75, 27.25, 27.75, 28.25, 28.75, 29.25, 29.75, 30.25, 30.75, 31.25, 31.75, 32.25, 32.75, 33.75, 34.75, 36.0];

/* ---------- language ---------- */
const LANGS = ['ru', 'ce'];
let lang = store.get('istighfar-lang') || 'ru';
if (!LANGS.includes(lang) || !window.I18N[lang]) lang = 'ru';
/* ---------- dhikr (istighfar is built in; others come from dhikr.js) ---------- */
const DHIKR_ORDER = ['istighfar', 'subhanallah', 'alhamdulillah', 'tahlil', 'takbir'];
const dhikrData = k => k === 'istighfar' ? null : ((window.DHIKRS || {})[k] || null);
const dhikrAvailable = k => k === 'istighfar' || !!dhikrData(k);
let dhikr = store.get('istighfar-dhikr') || 'istighfar';
if (!dhikrAvailable(dhikr)) dhikr = 'istighfar';
// UI texts (language) + texts of the chosen dhikr (language, falling back to Russian)
const T = () => {
  const d = dhikrData(dhikr);
  return Object.assign({}, window.I18N.ru, window.I18N[lang] || {}, d ? d.ru : {}, d && d[lang] ? d[lang] : {});
};
const dhikrName = k => {
  const d = dhikrData(k);
  if (!d) return (window.I18N[lang] && window.I18N[lang].menuName) || window.I18N.ru.menuName;
  return (d[lang] && d[lang].menuName) || d.ru.menuName;
};
const dhikrArabic = k => { const d = dhikrData(k); return d ? d.ar.calligraphy : window.ARABIC.calligraphy; };
let AR = window.ARABIC;
function refreshAR() {
  const d = dhikrData(dhikr);
  AR = d ? Object.assign({}, window.ARABIC, { calligraphy: d.ar.calligraphy, hadith: d.ar.hadith, ayahs: d.ar.ayahs }) : window.ARABIC;
}
refreshAR();
const CAPTIONS = () => { const t = T(); return [t.cap1, t.cap2, t.cap3, t.cap4]; };
const capFor = n => n <= 4 ? 0 : n <= 14 ? 1 : n <= 22 ? 2 : n <= 32 ? 3 : -1;
// card height from its content (2 Arabic lines + 4 translation lines = 206)
const cardH = (nAr, nTr, quran, label) => (quran ? 74 : 80) + (quran ? 30 : 29) * nAr + 18 * nTr + (label ? 15 : 0);
const CARDS = () => {
  const t = T(), d = dhikrData(dhikr);
  if (!d) return {
    ayahs: [
      { top: 170, h: cardH(AR.ayah1.length, t.ayah1Tr.length, true, t.tafsirLabel), head: t.ayah1Head, label: t.tafsirLabel, ar: AR.ayah1, tr: t.ayah1Tr, quran: true, rain: true },
      { top: 170, h: cardH(AR.ayah2.length, t.ayah2Tr.length, true, t.tafsirLabel), head: t.ayah2Head, label: t.tafsirLabel, ar: AR.ayah2, tr: t.ayah2Tr, quran: true, river: true },
    ],
    hadith: { top: 176, h: cardH(AR.hadith.length, t.hadithTr.length, false), head: t.hadithHead, ar: AR.hadith, tr: t.hadithTr, warm: true },
  };
  const ay = t.ayahs || [], n = AR.ayahs.length;
  return {
    ayahs: AR.ayahs.map((ar, i) => {
      const tr = (ay[i] && ay[i].tr) || [];
      return { top: 170, h: cardH(ar.length, tr.length, true, t.tafsirLabel), head: (ay[i] && ay[i].head) || '', label: t.tafsirLabel, ar, tr, quran: true, river: i === n - 1 };
    }),
    hadith: { top: 176, h: cardH(AR.hadith.length, (t.hadith && t.hadith.tr || []).length, false), head: t.hadith && t.hadith.head || '', ar: AR.hadith, tr: t.hadith && t.hadith.tr || [], warm: true },
  };
};

/* ---------- animation variants ---------- */
const VARIANTS = {
  gold: {
    key: 'variantGold', swatch: ['#F0C46A', '#9C6C2C'],
    accent: '#D4AF5A', calli: ['#E6C57C', '#C59A4C', '#A57E3C'],
    bead: ['#FFF1C4', '#F0C46A', '#D09A45', '#9C6C2C'], imam: ['#FBE4A6', '#D3A852', '#8E6A2A'], tassel: '#E2C27A',
    halo: ['#F6C460', '#C8862E'], ray: '#FFF6DA', flash: '#FFFDF2', glow: '244,184,82', drop: ['#FFF4D0', '#F0C060'],
    liqMid: ['#EBC46A', '#BF8A30'], liqFinal: ['#F6C460', '#D8871E'], sky: [['#1A2131', '#2A3046'], ['#111622', '#191E2D']],
    firefly: '255,214,120', fx: 'none', dropShape: 'drop',
  },
  light: {
    key: 'variantLight', swatch: ['#FFFFFF', '#8FA9D6'],
    accent: '#C9DBFA', calli: ['#F6F9FF', '#C9D8F0', '#9FB4D6'],
    bead: ['#FFFFFF', '#E6EEFB', '#A9BDE0', '#62789E'], imam: ['#FFFFFF', '#C5D4EE', '#6F84A8'], tassel: '#DCE7FA',
    halo: ['#E4EEFF', '#6E8FCC'], ray: '#F4F8FF', flash: '#F6F9FF', glow: '200,220,255', drop: ['#FFFFFF', '#BFD6FF'],
    liqMid: ['#F3F7FF', '#AFC4E6'], liqFinal: ['#FFFFFF', '#BCD0F2'], sky: [['#16203A', '#22325A'], ['#0F1528', '#18233F']],
    firefly: '215,230,255', fx: 'rings', dropShape: 'star',
  },
  emerald: {
    key: 'variantEmerald', swatch: ['#7EE6B5', '#1F8C5E'],
    accent: '#6ED8A8', calli: ['#A6EDCB', '#55BE90', '#2E8A63'],
    bead: ['#E6FFF2', '#72D9A6', '#2E9E6E', '#175A3F'], imam: ['#D9FBE9', '#53B98A', '#1D6B4A'], tassel: '#9FE6C2',
    halo: ['#5FD3A0', '#1E7A55'], ray: '#E8FFF3', flash: '#F0FFF6', glow: '90,210,155', drop: ['#F0FFF7', '#5FD3A0'],
    liqMid: ['#66D8A5', '#1F8C5E'], liqFinal: ['#86EAB9', '#23966A'], sky: [['#112523', '#1A3836'], ['#0B1716', '#122624']],
    firefly: '150,255,195', fx: 'leaves', dropShape: 'leaf',
  },
  dawn: {
    key: 'variantDawn', swatch: ['#FFC2A0', '#C2566A'],
    accent: '#F4AFA2', calli: ['#FFD8C8', '#F0A090', '#C46E70'],
    bead: ['#FFF2EC', '#F8B6A4', '#DA7C7C', '#8E4552'], imam: ['#FFE6DC', '#E79288', '#8E4552'], tassel: '#F8C6B6',
    halo: ['#FFB892', '#C2566A'], ray: '#FFEDE5', flash: '#FFF5F0', glow: '255,160,140', drop: ['#FFF3EE', '#F59A8C'],
    liqMid: ['#F7B69C', '#D46C6C'], liqFinal: ['#FFC6A4', '#E27E70'], sky: [['#261C30', '#3E2A3E'], ['#160F1D', '#26192A']],
    firefly: '255,200,180', fx: 'petals', dropShape: 'petal',
  },
};
const VARIANT_ORDER = ['gold', 'light', 'emerald', 'dawn'];
let variant = store.get('istighfar-variant') || 'gold';
if (!VARIANTS[variant]) variant = 'gold';
const V = () => VARIANTS[variant];

/* ============================ state ============================ */
function freshState() {
  return {
    phase: 'intro', n: 0, landed: 0,
    rot: 0, rotPrev: 0, rotVel: 0,
    ringScale: 1.2, ringDy: -28, ringAppear: 0, imamAppear: 0, guide: 0, guideOp: 0, pointer: 0, ringVis: 1,
    heartAppear: 0, heartVis: 1, spin: 1, breathe: 0, beat: 0,
    dark: 0, fill: 0, liq: 0, spotsN: 0, rim: 0, glow: 0,
    halo: 0, haloCold: 1, rays: 0, flash: 0,
    garden: 0, gardenColor: 0, rain: 0, river: 0, bgLift: 0,
    cam: 0, finalSpin: false,
    portal: 0, portalOp: 1, starVis: 0, starDraw: 0, starDy: 0, starRot: 0, starGlow: 0,
  };
}
let S = freshState();
let beadG = [], beadPulse = [], leafG = [], flowerG = [];
function resetBeadArrays() {
  beadG = Array(POS).fill(0); beadPulse = Array(POS).fill(0); leafG = Array(POS).fill(0); flowerG = Array(POS).fill(0);
}
resetBeadArrays();
// tweens address arrays through proxy objects
const arr = (a, i) => ({ get v() { return a[i]; }, set v(x) { a[i] = x; } });
const beadProxies = { g: [], p: [], l: [], f: [] };
function buildProxies() {
  for (const k of ['g', 'p', 'l', 'f']) beadProxies[k] = [];
  for (let i = 0; i < POS; i++) {
    beadProxies.g.push(arr(beadG, i)); beadProxies.p.push(arr(beadPulse, i));
    beadProxies.l.push(arr(leafG, i)); beadProxies.f.push(arr(flowerG, i));
  }
}
buildProxies();

/* ============================ layout / scaling ============================ */
const stage = $('stage'), canvas = $('bg'), ctx = canvas.getContext('2d');
let scaleK = 1;
const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
document.body.appendChild(safeProbe);
const APP_VERSION = '5.14-b';
const STANDALONE = /[?&]app\b/.test(location.search) || navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
if (STANDALONE) document.documentElement.classList.add('standalone');
const viewportEl = $('viewport');
let diagText = '';
function layout() {
  // size AND position come from the same, really visible box (iOS 26 Home Screen apps can report
  // innerHeight and the fixed viewport differently), so the scene is never cut off
  const box = viewportEl.getBoundingClientRect();
  const W = box.width || innerWidth, H = box.height || innerHeight;
  const s = Math.min(W / 384, H / 848);
  const ox = (W - 384 * s) / 2, oy = (H - 848 * s) / 2;
  stage.style.transform = `translate(${ox.toFixed(2)}px,${oy.toFixed(2)}px) scale(${s})`;
  // the stage fills the screen; keep buttons and the bottom bar out of the status bar / home indicator
  const cs = getComputedStyle(safeProbe);
  const dbg = /[?&]safe=(\d+),(\d+)/.exec(location.search);       // ?safe=47,34 simulates an iPhone for testing
  let insT = dbg ? +dbg[1] : parseFloat(cs.paddingTop) || 0, insB = dbg ? +dbg[2] : parseFloat(cs.paddingBottom) || 0;
  // Home Screen app (iOS 26): the status bar and the home indicator get blurred / dark edge bands that are
  // taller than the reported insets (and the insets may even be reported as 0) -> keep controls well clear
  let fb = '';
  if (STANDALONE) {
    const long = Math.max(screen.height, screen.width);
    const barT = long >= 852 ? 59 : long >= 812 ? 47 : 20, barB = long >= 812 ? 34 : 0;
    insT = Math.max(insT, barT) + 30; insB = Math.max(insB, barB) + 36; fb = 'E';
  }
  const top = box.top + oy;
  const safeT = Math.max(0, insT - top) / s;
  const safeB = Math.max(0, insB - oy) / s;
  stage.style.setProperty('--safeT', safeT.toFixed(1) + 'px');
  stage.style.setProperty('--safeB', safeB.toFixed(1) + 'px');
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  scaleK = Math.min(s * dpr, 4);
  canvas.width = Math.round(384 * scaleK); canvas.height = Math.round(848 * scaleK);
  diagText = `${Math.round(W)}×${Math.round(H)}@${Math.round(box.top)} · ${innerWidth}×${innerHeight} · scr ${screen.width}×${screen.height} · ins ${Math.round(insT)}/${Math.round(insB)}${fb ? ' ' + fb : ''} · ${STANDALONE ? 'app' : 'web'} · s${s.toFixed(3)} · v${APP_VERSION}`;
  const dg = document.getElementById('diag'); if (dg) dg.textContent = diagText;
}
addEventListener('resize', layout); layout();
if (window.visualViewport) visualViewport.addEventListener('resize', layout);
addEventListener('orientationchange', () => setTimeout(layout, 300));
addEventListener('pageshow', layout);
[250, 1000, 2500].forEach(t => setTimeout(() => { layout(); dispatchEvent(new Event('resize')); }, t));   // iOS reports the final size late

/* ============================ build ring ============================ */
const beadsG = $('beads');
const beadEls = [];
function leafPath() { return 'M0 0 C2.6 -2.6 6.4 -2.8 8.6 -0.6 C6.4 1.6 2.6 1.4 0 0 Z'; }
function buildRing() {
  beadsG.innerHTML = '';
  beadEls.length = 0;
  for (let p = 0; p < POS; p++) {
    const g = svg('g', { transform: `rotate(${p * STEP} ${CX} ${CY})` }, beadsG);
    const inner = svg('g', {}, g);
    const el = { g, inner };
    if (p === 0) {
      el.tassel = svg('g', {}, inner);
      for (let k = -4; k <= 4; k++) {
        const ang = k * 5 * Math.PI / 180, L = 24 - Math.abs(k) * 1.2;
        svg('path', { d: `M${CX} ${CY - R - 11} Q${CX + Math.sin(ang) * L * .4} ${CY - R - 11 - L * .5} ${CX + Math.sin(ang) * L} ${CY - R - 11 - Math.cos(ang) * L}`,
          stroke: V().tassel, 'stroke-opacity': (.75 - Math.abs(k) * .07).toFixed(2), 'stroke-width': '.55', fill: 'none' }, el.tassel);
      }
      el.knot = svg('circle', { cx: CX, cy: CY - R - 10.5, r: 1.9, fill: '#D9B566' }, inner);
      svg('ellipse', { cx: CX, cy: CY - R + 1, rx: 5.6, ry: 10, fill: 'url(#gImam)', filter: 'url(#fGlow)' }, inner);
      svg('ellipse', { cx: CX - 1.6, cy: CY - R - 3, rx: 1.4, ry: 3, fill: '#FFF4D2', opacity: '.55' }, inner);
      svg('circle', { cx: CX, cy: CY - R + 11.5, r: 2, fill: '#B98E40' }, inner);
    } else {
      const by = CY - R;
      el.halo = svg('circle', { cx: CX, cy: by, r: 11.5, fill: 'none', stroke: '#F3D48E', 'stroke-width': '.7', opacity: 0 }, inner);
      el.leaves = svg('g', { opacity: 0 }, inner);
      svg('path', { d: leafPath(), fill: '#3F7F6E', stroke: '#6FB39C', 'stroke-width': '.3', transform: `translate(${CX - 2.5} ${by - 5.5}) rotate(-140)` }, el.leaves);
      svg('path', { d: leafPath(), fill: '#3E6A60', stroke: '#6FB39C', 'stroke-width': '.3', transform: `translate(${CX + 2.5} ${by - 5.5}) rotate(-40)` }, el.leaves);
      if (p % 4 === 2) {
        el.flower = svg('g', { opacity: 0 }, inner);
        const col = (p % 8 === 2) ? '#FFF1D2' : '#E7B9E6';
        svg('circle', { cx: CX, cy: by - 13, r: 6.5, fill: 'url(#gSoftGlow)', opacity: '.55' }, el.flower);
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3;
          svg('ellipse', { cx: CX + Math.cos(a) * 2.3, cy: by - 13 + Math.sin(a) * 2.3, rx: 1.6, ry: 1.1, fill: col, opacity: '.9', transform: `rotate(${k * 60} ${CX + Math.cos(a) * 2.3} ${by - 13 + Math.sin(a) * 2.3})` }, el.flower);
        }
        svg('circle', { cx: CX, cy: by - 13, r: 1, fill: '#F6D27A' }, el.flower);
        svg('path', { d: `M${CX} ${by - 7.5} L${CX} ${by - 10.5}`, stroke: '#6FB39C', 'stroke-width': '.5' }, el.flower);
      }
      el.dark = svg('circle', { cx: CX, cy: by, r: 7.6, fill: 'url(#gBeadDark)', stroke: '#4A4F5A', 'stroke-width': '.6' }, inner);
      el.gold = svg('circle', { cx: CX, cy: by, r: 7.6, fill: 'url(#gBeadGold)', opacity: 0, filter: 'url(#fGlow)' }, inner);
    }
    beadEls.push(el);
  }
}
buildRing();

/* rays */
(function buildRays() {
  const g = $('rays');
  for (let i = 0; i < 30; i++) {
    const w = 2 + (i % 3) * 2.2, L = 260 + (i % 4) * 45;
    svg('path', { d: `M${CX} ${CY} L${CX - w} ${CY - L} L${CX + w} ${CY - L} Z`, fill: 'url(#gRay)', opacity: (i % 2 ? .55 : 1).toFixed(2), transform: `rotate(${i * 12 + (i % 3) * 3} ${CX} ${CY})` }, g);
  }
})();

/* star (hadith scene) */
const starTris = [];
(function buildStar() {
  const g = $('star');
  const r = 98;
  for (let k = 0; k < 6; k++) {
    const pts = [0, 1, 2].map(j => { const a = (k * 20 + j * 120 - 90) * Math.PI / 180; return [192 + Math.cos(a) * r, 390 + Math.sin(a) * r]; });
    const d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)} L${pts[2][0].toFixed(1)} ${pts[2][1].toFixed(1)} Z`;
    const p = svg('path', { d, fill: 'none', stroke: '#C8CCD2', 'stroke-opacity': '.6', 'stroke-width': '.6' }, g);
    const len = r * Math.sqrt(3) * 3;
    p.setAttribute('stroke-dasharray', len.toFixed(1)); p.setAttribute('stroke-dashoffset', len.toFixed(1));
    starTris.push({ p, len });
  }
})();



/* ============================ text ============================ */
function fitLines(el, maxW = 356) {
  el.style.fontSize = '';
  let w = 0;
  el.querySelectorAll('.line').forEach(l => { w = Math.max(w, l.scrollWidth); });
  if (w > maxW) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * maxW / w).toFixed(2) + 'px';
}
function buildWords(el, lines, lineClass = 'line') {
  el.classList.remove('fadeout');
  el.innerHTML = '';
  const words = [];
  let cmOpen = false, goldOpen = false;                                  // a [tafsir] part may continue on the next line
  for (const line of lines) {
    const ln = document.createElement('span'); ln.className = lineClass;
    if (typeof line === 'object' && line.cls) ln.classList.add(...line.cls.split(' '));
    let text = typeof line === 'object' ? line.t : line;
    if (cmOpen) text = '[⁠' + text;                 // ⁠ = continues: no bracket drawn on this side
    cmOpen = text.lastIndexOf('[') > text.lastIndexOf(']');
    if (cmOpen) text += '⁠]';
    if (goldOpen) text = '{' + text;                   // so may an {accent} part
    goldOpen = text.lastIndexOf('{') > text.lastIndexOf('}');
    if (goldOpen) text += '}';
    const parts = text.split(/(\{[^}]*\}|\[[^\]]*\])/).filter(Boolean);
    let first = true;
    for (const part of parts) {
      const gold = part.startsWith('{'), cm = part.startsWith('[');
      const t = (gold || cm) ? part.slice(1, -1) : part;
      const ws = t.split(/\s+/).filter(Boolean);
      if (!ws.length) { if (!first && t) ln.appendChild(document.createTextNode(' ')); first = false; continue; }   // a lone space between parts
      const lead = /^\s/.test(t), trail = /\s$/.test(t);
      if (lead && !first) ln.appendChild(document.createTextNode(' '));
      ws.forEach((w, i) => {
        if (i > 0) ln.appendChild(document.createTextNode(' '));
        const s = document.createElement('span'); s.className = 'w' + (gold ? ' gold' : '') + (cm ? ' cm' : '');
        const w0 = w.replace(/⁠/g, '');
        s.textContent = cm ? (i === 0 && !w.startsWith('⁠') ? '(' : '') + w0 + (i === ws.length - 1 && !w.endsWith('⁠') ? ')' : '') : w0;
        if (!w0) return;
        ln.appendChild(s); words.push(s);
      });
      if (trail) ln.appendChild(document.createTextNode(' '));
      if (!gold && !trail && parts.length > 1 && ws.length) { /* handled */ }
      first = false;
    }
    // ensure a space between a gold part and the following plain part
    el.appendChild(ln);
  }
  void el.offsetWidth;
  fitLines(el);
  return words;
}
async function typeIn(el, lines, step = 250, placeholder = false) {
  const words = buildWords(el, lines);
  await wait(30);
  for (let i = 0; i < words.length; i++) {
    if (placeholder && words[i + 1]) words[i + 1].classList.add('ph');
    words[i].classList.add('on');
    await wait(step);
  }
}
async function typeInFit(el, lines, step, placeholder, maxW) {
  const words = buildWords(el, lines);
  fitLines(el, maxW);
  await wait(30);
  for (let i = 0; i < words.length; i++) {
    if (cardSkip) { words.forEach(w => { w.classList.remove('ph'); w.classList.add('on'); }); break; }   // tapped: show the rest at once
    if (placeholder && words[i + 1]) words[i + 1].classList.add('ph');
    words[i].classList.add('on');
    await wait(step);
  }
}
async function showWhole(el, lines) {
  const words = buildWords(el, lines);
  await wait(30);
  words.forEach(w => w.classList.add('on'));
}
async function fadeOut(el, ms = 450) {
  if (!el.innerHTML) return;
  el.classList.add('fadeout');
  await wait(ms);
  el.innerHTML = ''; el.classList.remove('fadeout');
}

const titleEl = $('title'), captionEl = $('caption'), calliBlock = $('calliBlock'), numEl = $('num'), sourceEl = $('source'), cardsEl = $('cards');
const hintEl = $('hint'), finalEl = $('final');

/* serialized caption switching */
let capShown = -1, capBusy = false;
async function syncCaption() {
  if (capBusy) return; capBusy = true;
  try {
    while (S.phase === 'count' || S.phase === 'ready') {
      const want = capFor(S.n);
      if (want === capShown) break;
      if (capShown >= 0) await fadeOut(captionEl, 420);
      capShown = want;
      if (want >= 0) await typeIn(captionEl, CAPTIONS()[want], 190);
    }
  } catch (e) { if (e !== ABORT) console.error(e); }
  finally { capBusy = false; }
  if ((S.phase === 'count' || S.phase === 'ready') && capFor(S.n) !== capShown) syncCaption();
}

/* cards */
// the Quran / hadith cards wait for the reader: a tap while typing shows the whole text, then «Далее» goes on
let cardSkip = false, cardNext = null;
function cardTap() {
  if (cardNext) { const f = cardNext; cardNext = null; f(); return true; }
  if (S.phase === 'finale') { cardSkip = true; return true; }
  return false;
}
function waitNext(c) {
  const id = runId;
  return new Promise((res, rej) => {
    const b = document.createElement('button');
    b.className = 'cnext'; b.type = 'button'; b.textContent = T().next;
    ['pointerdown', 'pointerup'].forEach(ev => b.addEventListener(ev, e => e.stopPropagation()));
    b.addEventListener('click', e => { e.stopPropagation(); cardTap(); });
    c.appendChild(b); void b.offsetWidth; b.classList.add('on');
    const t = setInterval(() => { if (id !== runId) { clearInterval(t); cardNext = null; rej(ABORT); } }, 250);
    cardNext = () => { clearInterval(t); Sound.init(); res(); };
  });
}
function makeCard(def) {
  const c = document.createElement('div');
  c.className = 'card';
  c.style.top = def.top + 'px'; c.style.height = def.h + 'px';
  const W = 298, H = def.h, col = def.warm ? '#9E8A5E' : '#9AA0A8';
  const half = W / 2, len = half + H + half;
  c.innerHTML = `<div class="bgpanel"></div>
    <svg class="frame" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <path d="M${half} 0 L0 0 L0 ${H} L${half} ${H}" fill="none" stroke="${col}" stroke-opacity=".7" stroke-width=".8" stroke-dasharray="${len}" stroke-dashoffset="${len}" style="transition:stroke-dashoffset .7s ease"/>
      <path d="M${half} 0 L${W} 0 L${W} ${H} L${half} ${H}" fill="none" stroke="${col}" stroke-opacity=".7" stroke-width=".8" stroke-dasharray="${len}" stroke-dashoffset="${len}" style="transition:stroke-dashoffset .7s ease"/>
      <g class="nodes" opacity="0" style="transition:opacity .5s .5s" fill="${col}">
        <circle cx="0" cy="0" r="1.4"/><circle cx="${W}" cy="0" r="1.4"/><circle cx="0" cy="${H}" r="1.4"/><circle cx="${W}" cy="${H}" r="1.4"/><circle cx="${half}" cy="0" r="1.6"/>
      </g>
    </svg>
    <div class="head fadein">${def.head}</div>
    <div class="ar fadein${def.quran ? ' quran' : ''}">${def.ar.map(l => `<span class="ln">${l}</span>`).join('')}</div>
    <div class="div fadein"></div>
    ${def.label ? `<div class="tlabel fadein">${def.label}</div>` : ''}
    <div class="tr"></div>
    <svg class="spark" viewBox="-5 -5 10 10"><path d="M0 -5 L1 -1 L5 0 L1 1 L0 5 L-1 1 L-5 0 L-1 -1 Z" fill="${col}"/></svg>`;
  cardsEl.appendChild(c);
  // long Arabic lines: shrink the font so every line fits the card
  const arEl = c.querySelector('.ar');
  let arW = 0;
  arEl.querySelectorAll('.ln').forEach(l => { arW = Math.max(arW, l.scrollWidth); });
  if (arW > 268) arEl.style.fontSize = (parseFloat(getComputedStyle(arEl).fontSize) * 268 / arW).toFixed(2) + 'px';
  return c;
}
async function playCard(def, wordStep, holdMs, extra) {
  cardSkip = false; cardNext = null;
  const c = makeCard(def);
  void c.offsetWidth;
  c.classList.add('show');
  c.querySelectorAll('.frame path').forEach(p => p.style.strokeDashoffset = '0');
  c.querySelector('.nodes').setAttribute('opacity', '1');
  await wait(250);
  c.querySelectorAll('.fadein').forEach(e => e.classList.add('on'));
  if (extra) guard(extra());
  await wait(200);
  const trEl = c.querySelector('.tr');
  const trWords = buildWords(trEl, def.tr); fitLines(trEl, 278);
  const fs = trEl.style.fontSize; trEl.innerHTML = '';
  if (fs) trEl.dataset.fs = fs;
  await typeInFit(trEl, def.tr, wordStep, true, 278);
  cardSkip = false;
  await wait(350);
  await waitNext(c);
  c.style.opacity = '0'; c.style.filter = 'blur(6px)';
  await wait(480);
  c.remove();
}

/* ============================ sound ============================ */
// volumes: 0..2 (100% = 1). master × category. Saved between visits.
const VOL_KEYS = ['master', 'tap', 'beat', 'chime'];
const Sound = {
  ctx: null, out: null, on: store.get('istighfar-sound') !== 'off',
  vol: (() => {
    const v = { master: 1, tap: 1, beat: 1, chime: 1 };
    try { const j = JSON.parse(store.get('istighfar-vol') || '{}'); for (const k of VOL_KEYS) if (typeof j[k] === 'number' && isFinite(j[k])) v[k] = clamp(j[k], 0, 2); } catch (e) {}
    return v;
  })(),
  saveVol() { store.set('istighfar-vol', JSON.stringify(this.vol)); },
  init() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        // master bus with a soft limiter, so 200% never distorts
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .15;
        this.out = this.ctx.createGain();
        this.out.connect(comp).connect(this.ctx.destination);
      } catch (e) { this.ctx = null; this.out = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  // effective gain for a category, 0 when muted
  g(cat) { return this.on && this.ctx ? this.vol.master * this.vol[cat] : 0; },
  tap() {
    const k = this.g('tap'); if (k < .005) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(210, t + .07);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.22 * k, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .11);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + .12);
    const len = Math.floor(c.sampleRate * .03), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 5);
    const s = c.createBufferSource(); s.buffer = b;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.4;
    const g2 = c.createGain(); g2.gain.value = .14 * k;
    s.connect(f).connect(g2).connect(this.out); s.start(t);
  },
  drop() {
    const k = this.g('tap'); if (k < .005) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(700, t + .12);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.05 * k, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .35);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + .4);
  },
  heartbeat(k, bps, late) {
    const m = this.g('beat');
    if (m < .005 || this.ctx.state !== 'running' || k < .05) return;
    const c = this.ctx, t0 = c.currentTime - late;
    const thump = (at, vol, f0) => {
      const t = Math.max(c.currentTime, t0 + at);
      const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
      o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * .62, t + .14);
      lp.type = 'lowpass'; lp.frequency.value = 180;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .2);
      o.connect(lp).connect(g).connect(this.out); o.start(t); o.stop(t + .22);
    };
    const v = (.05 + .23 * k) * m;
    thump(LUB / bps, v, 64);
    thump(DUB / bps, v * .6, 74);
  },
  chime() {
    const k = this.g('chime'); if (k < .005) return;
    const c = this.ctx, t0 = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((fq, i) => {
      const t = t0 + i * .07, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = fq;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.07 * k, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 2.4);
      o.connect(g).connect(this.out); o.start(t); o.stop(t + 2.5);
    });
  },
  // short sample of one category (for the sound panel)
  preview(cat) {
    if (cat === 'tap' || cat === 'master') { this.tap(); setTimeout(() => this.drop(), 260); }
    else if (cat === 'beat') this.heartbeat(1, 1.15, 0);
    else if (cat === 'chime') this.chime();
  },
};
const muteBtn = $('mute');
function paintMute() {
  const off = !Sound.on || Sound.vol.master < .005;
  muteBtn.classList.toggle('off', off);
  $('muteIcon').setAttribute('d', !off ? 'M4 9h4l5-4v14l-5-4H4z M16 9c1.2 1 1.2 5 0 6 M18.5 7c2.5 2.5 2.5 7.5 0 10' : 'M4 9h4l5-4v14l-5-4H4z M16 9l5 6 M21 9l-5 6');
}
muteBtn.addEventListener('pointerdown', e => { e.stopPropagation(); });
muteBtn.addEventListener('click', e => { e.stopPropagation(); Sound.init(); sPanelOpen ? closeSoundPanel() : openSoundPanel(); });
paintMute();

/* sound panel (opened by the speaker button) */
let sPanelOpen = false;
const sPanel = $('sPanel');
function paintSoundPanel() {
  const t = T();
  $('sTitle').textContent = t.soundTitle;
  $('sClose').textContent = t.close;
  $('sMute').textContent = Sound.on ? t.soundOff : t.soundOn;
  sPanel.querySelectorAll('.vrow').forEach(row => {
    const k = row.dataset.k;
    row.querySelector('.vl').textContent = t['vol_' + k];
    const inp = row.querySelector('input');
    inp.value = Math.round(Sound.vol[k] * 100);
    inp.disabled = !Sound.on;
    row.querySelector('b').textContent = Math.round(Sound.vol[k] * 100) + '%';
    inp.style.setProperty('--p', (Sound.vol[k] * 50).toFixed(1) + '%');
  });
}
function openSoundPanel() { setBrand(false); if (panelOpen) closePanel(); sPanelOpen = true; paintSoundPanel(); sPanel.classList.remove('hidden'); }
function closeSoundPanel() { sPanelOpen = false; sPanel.classList.add('hidden'); }
['pointerdown', 'click'].forEach(ev => sPanel.addEventListener(ev, e => e.stopPropagation()));
sPanel.addEventListener('click', e => { if (e.target === sPanel) closeSoundPanel(); });
$('sClose').addEventListener('click', e => { e.stopPropagation(); closeSoundPanel(); });
$('sMute').addEventListener('click', e => {
  e.stopPropagation(); Sound.on = !Sound.on; store.set('istighfar-sound', Sound.on ? 'on' : 'off');
  Sound.init(); paintMute(); paintSoundPanel(); if (Sound.on) Sound.preview('tap');
});
sPanel.querySelectorAll('.vrow').forEach(row => {
  const k = row.dataset.k, inp = row.querySelector('input');
  inp.addEventListener('input', () => {
    Sound.vol[k] = clamp(+inp.value / 100, 0, 2);
    row.querySelector('b').textContent = inp.value + '%';
    inp.style.setProperty('--p', (Sound.vol[k] * 50).toFixed(1) + '%');
    paintMute();
  });
  inp.addEventListener('change', () => { Sound.saveVol(); Sound.init(); Sound.preview(k); });
  row.querySelector('.vplay').addEventListener('click', e => { e.stopPropagation(); Sound.init(); Sound.preview(k); });
});

/* ============================ drops / ripples ============================ */
const dropsG = $('drops'), ripplesG = $('ripples');
let drops = [];
const levelObj = f => f <= 0 ? -0.6 : -0.5 + f * 1.02;           // model space (model height = 1)
function stageYForLevel(f) {
  const y = heart3d && heart3d.ready ? heart3d.screenY(Math.max(-0.44, Math.min(.48, f <= 0 ? -0.44 : levelObj(f)))) : .8;
  return GL_T + y * GL_H;
}
const DROP_SHAPES = {
  drop: 'M0 -7 C3.4 -2 4.4 1 4.4 2.6 C4.4 5.2 2.4 6.8 0 6.8 C-2.4 6.8 -4.4 5.2 -4.4 2.6 C-4.4 1 -3.4 -2 0 -7 Z',
  star: 'M0 -8 L1.7 -1.7 L8 0 L1.7 1.7 L0 8 L-1.7 1.7 L-8 0 L-1.7 -1.7 Z',
  leaf: 'M0 -7.5 C4.6 -3.4 4.6 3.4 0 7.5 C-4.6 3.4 -4.6 -3.4 0 -7.5 Z M0 -6 L0 6',
  petal: 'M0 -6.5 C4.4 -6 5.2 2.4 0 7 C-5.2 2.4 -4.4 -6 0 -6.5 Z',
};
function spawnDrop(n) {
  const g = svg('g', {}, dropsG);
  svg('circle', { cx: 0, cy: 0, r: 9, fill: 'url(#gSoftGlow)', opacity: '.8' }, g);
  svg('path', { d: DROP_SHAPES[V().dropShape] || DROP_SHAPES.drop, fill: 'url(#gDrop)' }, g);
  const targetY = stageYForLevel(fillFor(n)) - 2;
  drops.push({ g, n, y: CY - R + 9, x: CX, t: 0, hold: .14, y0: CY - R + 9, y1: targetY, dur: .55 + (targetY - (CY - R)) / 900 });
}
function updateDrops(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.t += dt;
    let y, sc = 1, op = 1;
    if (d.t < d.hold) { y = d.y0; sc = .4 + .6 * (d.t / d.hold); }
    else {
      const p = clamp((d.t - d.hold) / d.dur, 0, 1);
      y = lerp(d.y0, d.y1, easeInQuad(p));
      sc = 1 - .15 * p;
      if (p >= 1) { d.g.remove(); drops.splice(i, 1); land(d); continue; }
    }
    d.g.setAttribute('transform', `translate(${d.x} ${y.toFixed(1)}) scale(${sc.toFixed(2)})`);
    d.g.setAttribute('opacity', op);
  }
}
function ripple(y) {
  const e = svg('ellipse', { cx: CX, cy: y, rx: 3, ry: 1, fill: 'none', stroke: '#FFFFFF', 'stroke-width': '.8', 'stroke-dasharray': '1.6 1.6', opacity: '.95' }, ripplesG);
  const o = { t: 0 };
  const t0 = performance.now();
  (function step(now) {
    const p = clamp((now - t0) / 480, 0, 1);
    e.setAttribute('rx', (3 + 19 * easeOutCubic(p)).toFixed(1));
    e.setAttribute('ry', (1 + 4.5 * easeOutCubic(p)).toFixed(1));
    e.setAttribute('opacity', (0.95 * (1 - p)).toFixed(2));
    if (p < 1) requestAnimationFrame(step); else e.remove();
  })(t0);
}

/* targets per count */
// fill fraction of the whole heart height, matched to the video (n -> fill)
const FILL_PTS = [[0, 0], [1, 0], [5, .04], [8, .13], [19, .54], [32, 1], [33, 1]];
function fillFor(n) {
  for (let i = 1; i < FILL_PTS.length; i++) {
    const [n1, f1] = FILL_PTS[i], [n0, f0] = FILL_PTS[i - 1];
    if (n <= n1) return f0 + (f1 - f0) * (n - n0) / (n1 - n0);
  }
  return 1;
}
function land(d) {
  S.landed = Math.max(S.landed, d.n);
  const n = S.landed;
  ripple(stageYForLevel(fillFor(n)) - 1);
  Sound.drop();
  tween(S, 'fill', fillFor(n), 520, easeOutCubic);
  if (n >= 2) tween(S, 'dark', 1, 900);
  tween(S, 'rim', n >= 2 ? 1 : 0, 600);
  tween(S, 'spotsN', n, 700, easeOutCubic);
  tween(S, 'liq', clamp((n - 5) / 4, 0, 1), 600);
  tween(S, 'halo', fillFor(n) * .55, 700);
  tween(S, 'garden', clamp((n - 6) / 26, 0, 1), 900);
  tween(S, 'beat', beatFor(n), 1200);
  tween(S, 'glow', fillFor(n) * .35, 700);
}

/* ============================ background canvas ============================ */
const rnd = mulberry32(2024);
const stars = Array.from({ length: 95 }, () => ({ x: rnd() * 384, y: rnd() * 640, r: .3 + rnd() * .9, ph: rnd() * 6.28, sp: .5 + rnd() * 1.5, a: .15 + rnd() * .45 }));
const dust = Array.from({ length: 34 }, () => ({ x: rnd() * 384, y: rnd() * 848, r: .4 + rnd() * 1.2, vx: (rnd() - .5) * 3, vy: -1 - rnd() * 3, a: .05 + rnd() * .15 }));
const rain = Array.from({ length: 150 }, () => ({ x: rnd() * 400 - 8, y: rnd() * 848, v: 520 + rnd() * 380, l: 14 + rnd() * 22, a: .2 + rnd() * .5 }));
const horizonY = x => 690 - 5 * (1 - Math.pow((x - 192) / 200, 2));

const FLOWER_COLS = [['#FFFFFF', '#F6D27A'], ['#C9B6E0', '#E9D7FF'], ['#FFFFFF', '#E6C35A'], ['#B9A3D6', '#D78FB0'], ['#FFFFFF', '#9AA0E0']];
const stems = [], meadow = [];
(function genGarden() {
  const r = mulberry32(77);
  const add = (x, h0, h, g0, g1, bend, flower, leaves) => {
    const lv = [];
    for (let i = 0; i < leaves; i++) lv.push({ t: .18 + (i / Math.max(1, leaves)) * .7 + r() * .05, side: i % 2 ? 1 : -1, s: 3 + r() * 3.5 });
    stems.push({ x, by: horizonY(x), h0, h, g0, g1, bend, flower, leaves: lv, ph: r() * 6.28, col: FLOWER_COLS[Math.floor(r() * FLOWER_COLS.length)], fr: 2.4 + r() * 2.2 });
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = side < 0 ? 6 + i * 10 + r() * 5 : 378 - i * 10 - r() * 5;
      const h = 540 - i * 85 + r() * 50;
      add(x, 12 + r() * 26, Math.max(80, h), .05 + i * .06 + r() * .05, .55 + i * .05 + r() * .1, (r() - .5) * 40 - side * 10, r() < .9, 3 + Math.floor(h / 70));
    }
  }
  stems.forEach(s => { s.side = true; s.dist = Math.abs(s.x - CX); });
  for (let i = 0; i < 24; i++) {
    const x = 50 + i * 12 + r() * 8;
    const center = 1 - Math.abs(x - 192) / 170;
    add(x, 3 + r() * 14, 22 + r() * 70 + (1 - center) * 50, .25 + r() * .35, .7 + r() * .3, (r() - .5) * 14, r() < .7, 1 + Math.floor(r() * 3));
  }
  // meadow: rows of grass and small flowers below the horizon, down to the bottom edge
  // (kept apart from `stems` and drawn in batches: one stroke per row, so it stays cheap on phones)
  const ROWS = [18, 38, 60, 84, 110, 138];
  ROWS.forEach((off, ri) => {
    const n = 20 + ri * 2, near = ri / (ROWS.length - 1);
    const row = { near, w: 1 + near * .5, a: .5 + near * .5, blades: [] };
    for (let i = 0; i < n; i++) {
      const x = (i + r() * .9) * (392 / n) - 4, by = horizonY(x) + off;
      const h = 10 + r() * 26 + near * 26, h0 = 3 + r() * 6 + near * 5;
      const g0 = .08 + r() * .5, g1 = Math.min(1, g0 + .3 + r() * .3), lean = (r() - .5) * 12, ph = r() * 6.28;
      // a tuft: one main blade (maybe with a flower) and 1-2 shorter blades fanning out
      const blades = 2 + (r() < .5 ? 1 : 0);
      for (let b = 0; b < blades; b++) {
        const main = b === 0, fan = main ? 0 : (b === 1 ? -1 : 1) * (7 + r() * 8);
        row.blades.push({ x: x + fan * .2, by, h0: h0 * (main ? 1 : .7), h: h * (main ? 1 : .45 + r() * .3), g0, g1, bend: lean + fan, ph: ph + b,
          flower: main && r() < .35, col: FLOWER_COLS[Math.floor(r() * FLOWER_COLS.length)], fr: (2.4 + r() * 2.2) * (.55 + near * .35) });
      }
    }
    meadow.push(row);
  });
})();
const fireflies = Array.from({ length: 30 }, () => ({ s: Math.floor(rnd() * stems.length), dx: (rnd() - .5) * 26, dy: -rnd() * 30, ph: rnd() * 6.28, sp: 1 + rnd() * 2 }));

function qpt(x0, y0, cx, cy, x1, y1, t) {
  const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
  return [a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1];
}

function drawBg(time, dt) {
  const c = ctx;
  c.setTransform(scaleK, 0, 0, scaleK, 0, 0);
  // sky
  const lift = S.bgLift;
  const g = c.createRadialGradient(192, 300, 20, 192, 380, 560);
  const sky = V().sky;
  g.addColorStop(0, mix(sky[0][0], sky[0][1], lift));
  g.addColorStop(.55, mix(sky[1][0], sky[1][1], lift));
  g.addColorStop(1, '#090B12');
  c.fillStyle = g; c.fillRect(0, 0, 384, 848);
  // keep the sky glowing all the way down (the garden goes to the bottom edge)
  const bl = c.createLinearGradient(0, 640, 0, 848);
  bl.addColorStop(0, 'rgba(0,0,0,0)');
  bl.addColorStop(1, mix(sky[1][0], sky[1][1], lift));
  c.globalAlpha = .55; c.fillStyle = bl; c.fillRect(0, 640, 384, 208); c.globalAlpha = 1;

  // stars
  for (const s of stars) {
    const a = s.a * (.55 + .45 * Math.sin(time * s.sp + s.ph));
    c.fillStyle = `rgba(220,226,240,${a.toFixed(3)})`;
    c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.283); c.fill();
  }
  // dust
  for (const d of dust) {
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (d.y < -5) { d.y = 853; d.x = Math.random() * 384; }
    if (d.x < -5) d.x = 389; if (d.x > 389) d.x = -5;
    c.fillStyle = `rgba(230,225,210,${d.a})`;
    c.beginPath(); c.arc(d.x, d.y, d.r, 0, 6.283); c.fill();
  }

  c.save(); c.translate(0, DY);
  // no dark ground: only a soft mist where the meadow starts
  const mg = c.createLinearGradient(0, 676, 0, 716);
  mg.addColorStop(0, 'rgba(190,198,215,0)'); mg.addColorStop(.5, 'rgba(190,198,215,.05)'); mg.addColorStop(1, 'rgba(190,198,215,0)');
  c.fillStyle = mg; c.fillRect(0, 676, 384, 40);

  // river
  if (S.river > 0) {
    const maxX = S.river * 400;
    c.lineWidth = .7;
    for (let k = 0; k < 6; k++) {
      const y0 = 702 + k * 8;
      c.strokeStyle = `rgba(170,182,205,${(.28 - k * .03).toFixed(3)})`;
      c.beginPath();
      for (let x = 0; x <= maxX; x += 4) {
        const y = y0 + Math.sin(x * .05 + time * 1.4 + k) * 1.4;
        x ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.stroke();
    }
  }

  // garden
  const G = S.garden, CC = S.gardenColor;
  const flowerPts = [];
  for (const s of stems) {
    const grow = clamp((G - s.g0) / (s.g1 - s.g0), 0, 1);
    const L = s.h0 + (s.h - s.h0) * easeInOut(grow);
    // the heartbeat reaches the plant a moment later (farther = later)
    const delay = (s.dist || Math.abs(s.x - CX)) / 520;
    const pl = beatEvents.length ? pulseAt(time - delay) : 0;
    const kick = pl * (s.side ? 2.6 : 1.1) * (s.x < CX ? -1 : 1);
    const sway = Math.sin(time * .8 + s.ph) * (1.5 + L * .01) + kick * (L / 120);
    const x0 = s.x, y0 = s.by, x1 = s.x + s.bend * (L / s.h) + sway, y1 = s.by - L, cx = s.x + s.bend * .3 * (L / s.h), cy = s.by - L * .55;
    s.pl = pl;
    c.strokeStyle = mix('#8F96A6', '#7FA49A', grow * .7);
    c.globalAlpha = Math.min(1, .38 + .22 * grow + (s.side ? .35 : .15) * pl);
    c.lineWidth = .7 + (s.side ? .5 : .2) * pl;
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke();
    // leaves
    for (const lf of s.leaves) {
      const la = clamp((grow - lf.t) * 6, 0, 1);
      if (la <= 0) continue;
      const [lx, ly] = qpt(x0, y0, cx, cy, x1, y1, lf.t);
      const lw = s.side ? stemWave(s, time, delay, lf.t) : 0;
      const ls = la * (1 + .18 * pl + .5 * lw);
      c.save(); c.translate(lx, ly); c.rotate(lf.side * .75 - (lf.side < 0 ? Math.PI : 0)); c.scale(ls, ls);
      c.beginPath(); c.ellipse(lf.s * .6 * (lf.side < 0 ? 1 : 1), 0, lf.s * .6, lf.s * .22, 0, 0, 6.283);
      c.strokeStyle = mix('#9AA0A8', '#6FB39C', grow); c.lineWidth = .55; c.stroke();
      if (lw > .02) { c.fillStyle = `rgba(${V().glow},${(.45 * lw).toFixed(3)})`; c.fill(); }
      c.restore();
    }
    // light pulse running up the stem
    if (s.side && beatEvents.length && L > 20) drawStemPulse(c, s, time, delay, x0, y0, cx, cy, x1, y1, L);
    c.globalAlpha = 1;
    if (s.flower && grow > .92) flowerPts.push({ s, x: x1, y: y1, a: clamp((grow - .92) / .08, 0, 1) });
  }
  // flowers
  for (const f of flowerPts) {
    const tw = .65 + .35 * Math.sin(time * 1.7 + f.s.ph) + .8 * (f.s.side ? stemWave(f.s, time, f.s.dist / 520, 1) : f.s.pl || 0);
    const r = f.s.fr * f.a * (1 + .22 * (f.s.pl || 0));
    const glow = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 3.2);
    const gc = CC > 0 ? f.s.col[1] : '#FFFFFF';
    glow.addColorStop(0, hexA(gc, .55 * tw * f.a)); glow.addColorStop(1, hexA(gc, 0));
    c.fillStyle = glow; c.beginPath(); c.arc(f.x, f.y, r * 3.2, 0, 6.283); c.fill();
    c.strokeStyle = CC > 0 ? mixA('#FFFFFF', f.s.col[0], CC, .85) : `rgba(235,238,245,.8)`;
    c.lineWidth = .5;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + f.s.ph;
      c.beginPath(); c.ellipse(f.x + Math.cos(a) * r * .55, f.y + Math.sin(a) * r * .55, r * .45, r * .25, a, 0, 6.283); c.stroke();
    }
    c.fillStyle = CC > 0 ? mixA('#FFFFFF', f.s.col[1], CC, .95) : 'rgba(255,250,235,.9)';
    c.beginPath(); c.arc(f.x, f.y, Math.max(.6, r * .22), 0, 6.283); c.fill();
  }
  // meadow below the horizon: redrawn into its own layer every 3rd frame (it moves slowly), pasted every frame
  if (mK !== scaleK) { mCan.width = Math.round(384 * scaleK); mCan.height = Math.round(M_H * scaleK); mCtx = mCan.getContext('2d'); mK = scaleK; mFrame = 0; }
  if (mFrame++ % 3 === 0) {
    mCtx.setTransform(1, 0, 0, 1, 0, 0); mCtx.clearRect(0, 0, mCan.width, mCan.height);
    mCtx.setTransform(scaleK, 0, 0, scaleK, 0, -M_TOP * scaleK);
    drawMeadow(mCtx, time, G, CC);
  }
  c.drawImage(mCan, 0, M_TOP, 384, M_H);
  // fireflies
  if (G > .5) {
    const fa = clamp((G - .5) * 3, 0, 1);
    for (const ff of fireflies) {
      const s = stems[ff.s];
      const a = fa * Math.max(0, Math.sin(time * ff.sp + ff.ph));
      if (a < .05) continue;
      const x = s.x + ff.dx + Math.sin(time * .7 + ff.ph) * 4, y = s.by - s.h * .5 + ff.dy + Math.cos(time * .6 + ff.ph) * 5;
      c.fillStyle = `rgba(${V().firefly},${(a * .8).toFixed(3)})`;
      c.beginPath(); c.arc(x, y, .9, 0, 6.283); c.fill();
    }
  }
  c.restore();
  // rain
  if (S.rain > .01) {
    c.lineWidth = .6;
    for (const d of rain) {
      d.y += d.v * dt; if (d.y > 860) { d.y = -30; d.x = Math.random() * 400 - 8; }
      c.strokeStyle = `rgba(154,164,176,${(d.a * .55 * S.rain).toFixed(3)})`;
      c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x - 1.5, d.y + d.l); c.stroke();
    }
  }
  drawFx(c, time, dt);
  // vignette
  const v = c.createRadialGradient(192, 430 + DY, 180, 192, 430 + DY, 560);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
  c.fillStyle = v; c.fillRect(0, 0, 384, 848);
}
const mCan = document.createElement('canvas'), M_TOP = 630, M_H = 848 - DY - 630;
let mCtx = null, mK = 0, mFrame = 0;
function drawMeadow(c, time, G, CC) {
  const mFlowers = [];
  for (const row of meadow) {
    const pl = beatEvents.length ? pulseAt(time - .25 - row.near * .15) * .6 : 0;
    let gSum = 0;
    c.beginPath();
    for (const b of row.blades) {
      const grow = clamp((G - b.g0) / (b.g1 - b.g0), 0, 1);
      gSum += grow;
      const L = b.h0 + (b.h - b.h0) * easeInOut(grow);
      const sway = Math.sin(time * .8 + b.ph) * (1 + L * .01) + pl * (b.x < CX ? -1 : 1) * (L / 40);
      const x1 = b.x + b.bend * (L / b.h) + sway, y1 = b.by - L;
      c.moveTo(b.x, b.by); c.quadraticCurveTo(b.x + b.bend * .3 * (L / b.h), b.by - L * .55, x1, y1);
      if (b.flower && grow > .92) mFlowers.push({ b, x: x1, y: y1, a: clamp((grow - .92) / .08, 0, 1), pl });
    }
    const gm = gSum / row.blades.length;
    c.strokeStyle = mix('#8F96A6', '#7FA49A', gm * .7);
    c.globalAlpha = Math.min(1, (.38 + .22 * gm + .15 * pl) * row.a);
    c.lineWidth = (.7 + .2 * pl) * row.w;
    c.stroke();
  }
  c.globalAlpha = 1;
  for (const f of mFlowers) {
    const tw = .65 + .35 * Math.sin(time * 1.7 + f.b.ph) + .8 * f.pl;
    const r = f.b.fr * f.a * (1 + .22 * f.pl);
    c.fillStyle = hexA(CC > 0 ? f.b.col[1] : '#FFFFFF', .16 * tw * f.a);
    c.beginPath(); c.arc(f.x, f.y, r * 2.2, 0, 6.283); c.fill();
    c.strokeStyle = CC > 0 ? mixA('#FFFFFF', f.b.col[0], CC, .85) : 'rgba(235,238,245,.8)';
    c.lineWidth = .5;
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + f.b.ph, ex = f.x + Math.cos(a) * r * .55, ey = f.y + Math.sin(a) * r * .55;
      c.moveTo(ex + Math.cos(a) * r * .45, ey + Math.sin(a) * r * .45);
      c.ellipse(ex, ey, r * .45, r * .25, a, 0, 6.283);
    }
    c.stroke();
    c.fillStyle = CC > 0 ? mixA('#FFFFFF', f.b.col[1], CC, .95) : 'rgba(255,250,235,.9)';
    c.beginPath(); c.arc(f.x, f.y, Math.max(.6, r * .22), 0, 6.283); c.fill();
  }
}
const STEM_TRAVEL = 1.0;                       // seconds for a pulse to climb a stem
// strength (0..1) of the travelling pulse at position u (0 = root, 1 = top) of a stem
function stemWave(s, time, delay, u) {
  let v = 0;
  for (const e of beatEvents) {
    const p = (time - e.t - delay - LUB / e.bps) / STEM_TRAVEL;
    if (p < -.1 || p > 1.3) continue;
    const d = (p - u) / .09;
    v = Math.max(v, e.k * Math.exp(-d * d) * (1 - .45 * u));
  }
  return v;
}
function drawStemPulse(c, s, time, delay, x0, y0, cx, cy, x1, y1, L) {
  const fade = clamp((L - 20) / 60, 0, 1);
  for (const e of beatEvents) {
    const p = (time - e.t - delay - LUB / e.bps) / STEM_TRAVEL;
    if (p < 0 || p > 1) continue;
    const a = e.k * fade * (1 - .45 * p);
    // bright segment of the stem
    c.strokeStyle = `rgba(${V().glow},${Math.min(1, .95 * a).toFixed(3)})`; c.lineWidth = 1.8;
    c.beginPath();
    for (let j = 0; j <= 6; j++) {
      const u = clamp(p - .1 + j * .033, 0, 1);
      const [px, py] = qpt(x0, y0, cx, cy, x1, y1, u);
      j ? c.lineTo(px, py) : c.moveTo(px, py);
    }
    c.stroke();
    // glow bead at the head of the pulse
    const [hx, hy] = qpt(x0, y0, cx, cy, x1, y1, p);
    const rr = 7 + 5 * e.k;
    const gl = c.createRadialGradient(hx, hy, 0, hx, hy, rr);
    gl.addColorStop(0, `rgba(255,255,255,${(.7 * a).toFixed(3)})`); gl.addColorStop(.25, `rgba(${V().glow},${(.6 * a).toFixed(3)})`); gl.addColorStop(1, `rgba(${V().glow},0)`);
    c.fillStyle = gl; c.beginPath(); c.arc(hx, hy, rr, 0, 6.283); c.fill();
  }
}
function hexA(h, a) { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a.toFixed(3)})`; }
function mixA(a, b, t, al) { const A = hex(a), B = hex(b); return `rgba(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))},${al})`; }

/* ============================ render svg ============================ */
const el = {
  cam: $('cam'), ring: $('ring'), thread: $('thread'), ringWrap: $('ringWrap'), guide: $('guide'), pointer: $('pointer'), badge: $('badge'),
  cam2: $('cam2'), heartGL: $('heartGL'),
  halo: $('halo'), haloCold: $('haloCold'), rays: $('rays'), flash: $('flash'),
  portal: $('portalC'), starWrap: $('starWrap'), star: $('star'), starCircle: $('starCircle'), starGlow: $('starGlow'),
};
const guideLen = 2 * Math.PI * R;
el.guide.setAttribute('stroke-dasharray', guideLen.toFixed(1));
el.guide.setAttribute('transform', `rotate(-90 ${CX} ${CY})`);
let badgeT = 0;
let lastGlow = -1;
const rgb01 = h => hex(h).map(v => v / 255);
const mix01 = (a, b, t) => { const A = rgb01(a), B = rgb01(b); return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]; };
let heart3d = null;
(function initHeart() {
  try {
    heart3d = new window.Heart3D(el.heartGL);
    heart3d.load(window.HEART_GLB_B64).catch(e => console.error('heart load', e));
  } catch (e) { console.error('WebGL heart unavailable', e); heart3d = null; }
})();
function sizeHeart() { if (heart3d) heart3d.resize(GL_W, GL_H, Math.min(3, Math.max(1, scaleK))); }
addEventListener('resize', sizeHeart); sizeHeart();

function render(time, dt) {
  // camera zoom-out after 33
  const cs = 1 - .11 * S.cam, cdy = 22 * S.cam;
  const camT = `translate(0 ${cdy.toFixed(2)}) translate(190 480) scale(${cs.toFixed(4)}) translate(-190 -480)`;
  el.cam.setAttribute('transform', camT); el.cam2.setAttribute('transform', camT);
  el.heartGL.style.transform = `translate(0px, ${cdy.toFixed(2)}px) scale(${cs.toFixed(4)})`;

  // ring
  if (S.finalSpin) S.rot -= 9 * dt;
  S.rotVel = S.rotVel * .85 + ((S.rot - S.rotPrev) / Math.max(dt, .001)) * .15; S.rotPrev = S.rot;
  const wrapT = `translate(0 ${S.ringDy.toFixed(2)}) translate(${CX} ${CY}) scale(${S.ringScale.toFixed(4)}) translate(${-CX} ${-CY})`;
  el.ringWrap.setAttribute('transform', wrapT);
  el.ringWrap.setAttribute('opacity', S.ringVis.toFixed(3));
  el.pointer.setAttribute('transform', wrapT);
  el.pointer.setAttribute('opacity', (S.pointer * S.ringVis).toFixed(3));
  el.ring.setAttribute('transform', `rotate(${S.rot.toFixed(3)} ${CX} ${CY})`);
  el.thread.setAttribute('opacity', clamp(S.ringAppear / 33, 0, 1).toFixed(3));
  el.guide.setAttribute('stroke-dashoffset', (guideLen * (1 - S.guide)).toFixed(1));
  el.guide.setAttribute('opacity', S.guideOp.toFixed(3));
  badgeT = Math.max(0, badgeT - dt * 2.5);
  el.badge.setAttribute('opacity', badgeT.toFixed(3));
  el.badge.setAttribute('r', (8 + 3 * (1 - badgeT)).toFixed(2));

  for (let p = 0; p < POS; p++) {
    const b = beadEls[p];
    if (p === 0) {
      const a = S.imamAppear;
      b.inner.setAttribute('opacity', a.toFixed(3));
      b.inner.setAttribute('transform', `translate(${CX} ${CY - R}) scale(${(.3 + .7 * easeOutBack(clamp(a, 0, 1))).toFixed(3)}) translate(${-CX} ${-(CY - R)})`);
      const sw = clamp(S.rotVel * .9, -28, 28) + Math.sin(time * 1.3) * 3;
      b.tassel.setAttribute('transform', `rotate(${sw.toFixed(2)} ${CX} ${CY - R - 11})`);
      continue;
    }
    const a = clamp(S.ringAppear - (p - 1), 0, 1);
    const sc = (a <= 0 ? 0 : easeOutBack(a)) * (1 + beadPulse[p] * .32);
    b.inner.setAttribute('transform', `translate(${CX} ${CY - R}) scale(${sc.toFixed(3)}) translate(${-CX} ${-(CY - R)})`);
    b.inner.setAttribute('opacity', Math.min(1, a * 1.5).toFixed(3));
    b.gold.setAttribute('opacity', beadG[p].toFixed(3));
    b.dark.setAttribute('opacity', (.85 * (1 - beadG[p] * .9)).toFixed(3));
    b.halo.setAttribute('opacity', (beadPulse[p] * .9).toFixed(3));
    const lg = leafG[p];
    b.leaves.setAttribute('opacity', Math.min(1, lg * 1.5).toFixed(3));
    b.leaves.setAttribute('transform', `translate(${CX} ${CY - R}) scale(${lg.toFixed(3)}) translate(${-CX} ${-(CY - R)})`);
    if (b.flower) {
      const fg = flowerG[p];
      b.flower.setAttribute('opacity', fg.toFixed(3));
      b.flower.setAttribute('transform', `translate(${CX} ${CY - R - 8}) scale(${fg.toFixed(3)}) translate(${-CX} ${-(CY - R - 8)})`);
    }
  }

  // heart (WebGL)
  if (heart3d) {
    const br = (1 + S.breathe * .012 * Math.sin(time * 2.2) * (1 - S.beat)) * (1 + .075 * beatVal);
    let liqTop, liqBot;
    const vv = V();
    if (S.liq <= 1) { liqTop = mix01('#F4EED8', vv.liqMid[0], S.liq); liqBot = mix01('#E6DCBC', vv.liqMid[1], S.liq); }
    else { const t = clamp(S.liq - 1, 0, 1); liqTop = mix01(vv.liqMid[0], vv.liqFinal[0], t); liqBot = mix01(vv.liqMid[1], vv.liqFinal[1], t); }
    heart3d.render({
      dark: S.dark, level: levelObj(S.fill), spots: clamp((S.spotsN - 3) / 14, 0, 1), rim: S.rim,
      glow: Math.min(1.4, S.glow + .45 * beatVal), full: S.fill >= .999 ? 1 : 0, alpha: S.heartAppear * S.heartVis, warm: S.gardenColor,
      rotY: S.spin * (Math.sin(time * .55) * .32) - .08, rotX: .04 - .025 * beatVal, scale: HEART_SCALE * br,
      liqTop, liqBot, time,
    });
    const gl = Math.round(S.glow * 100) / 100;
    if (gl !== lastGlow) {
      lastGlow = gl;
      el.heartGL.style.filter = gl > .01 ? `drop-shadow(0 0 ${(4 + 12 * gl).toFixed(1)}px rgba(${V().glow},${(.5 * gl).toFixed(2)}))` : 'none';
    }
  }
  const hb = 1 - .25 * S.beat + .45 * beatVal;
  el.halo.setAttribute('opacity', clamp(S.halo * hb, 0, 1).toFixed(3));
  el.haloCold.setAttribute('opacity', clamp(S.haloCold * (1 - S.halo) * hb, 0, 1).toFixed(3));
  el.rays.setAttribute('opacity', S.rays.toFixed(3));
  el.rays.setAttribute('transform', `rotate(${(time * 2).toFixed(2)} ${CX} ${CY})`);
  el.flash.style.opacity = S.flash.toFixed(3);

  // portal + star
  el.portal.setAttribute('r', S.portal.toFixed(1));
  el.portal.setAttribute('opacity', S.portalOp.toFixed(3));
  el.starWrap.setAttribute('opacity', S.starVis.toFixed(3));
  el.star.setAttribute('transform', `translate(0 ${S.starDy.toFixed(1)}) rotate(${S.starRot.toFixed(2)} 192 390)`);
  el.starCircle.setAttribute('transform', `translate(0 ${S.starDy.toFixed(1)})`);
  el.starGlow.setAttribute('opacity', S.starGlow.toFixed(3));
  starTris.forEach((t, i) => {
    const k = clamp(S.starDraw * 6 - i, 0, 1);
    t.p.setAttribute('stroke-dashoffset', (t.len * (1 - k)).toFixed(1));
  });
}

/* ============================ heartbeat ============================ */
// S.beat (0..1) = how alive the heart is: 0 = still, 1 = full strong beat. It grows with the count.
const beatFor = n => n <= 1 ? 0 : Math.pow(clamp((n - 1) / 30, 0, 1), .8);
const LUB = .05, DUB = .30;                 // positions of the two heart sounds inside one cycle (0..1)
function beatWave(ph) {                     // "lub-dub" shape, 0..1
  if (ph < 0 || ph > 1) return 0;
  const a = (ph - LUB) / .05, b = (ph - DUB) / .06;
  return Math.min(1, Math.exp(-a * a) + .55 * Math.exp(-b * b));
}
let beatPh = 0, beatVal = 0, beatEvents = [];
function bpmNow() { return lerp(46, 76, S.beat); }
function heartShown() { return S.heartAppear > .5 && S.heartVis > .5; }
function updateBeat(time, dt) {
  const bps = bpmNow() / 60;
  beatPh += dt * bps;
  if (beatPh >= 1) {
    beatPh -= Math.floor(beatPh);
    if (S.beat > .02 && heartShown()) {
      beatEvents.push({ t: time - beatPh / bps, bps, k: S.beat });
      Sound.heartbeat(S.beat, bps, beatPh / bps);
    }
  }
  while (beatEvents.length && time - beatEvents[0].t > 3.5) beatEvents.shift();
  beatVal = pulseAt(time);
}
// pulse value (0..1, already scaled by strength) as it was at moment t
function pulseAt(t) {
  let v = 0;
  for (const e of beatEvents) { const a = t - e.t; if (a >= 0 && a * e.bps <= 1) v = Math.max(v, e.k * beatWave(a * e.bps)); }
  return v;
}

/* ============================ main loop ============================ */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  updateTweens(now);
  updateDrops(dt);
  if (S.starVis > 0) S.starRot += dt * 2.2;
  const time = now / 1000;
  updateBeat(time, dt);
  render(time, dt);
  drawBg(time, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ============================ sequences ============================ */
async function intro() {
  S.phase = 'intro';
  tween(S, 'heartAppear', 1, 900);
  await showWhole(titleEl, T().intro1);
  await wait(1950);
  await fadeOut(titleEl, 380);
  await wait(200);
  // ring assembly
  tween(S, 'guideOp', 1, 300);
  tween(S, 'guide', 1, 2000, linear);
  tween(S, 'ringAppear', 33, 2000, linear);
  tween(S, 'pointer', 1, 600);
  guard(typeIn(titleEl, T().intro2, 250));
  await wait(2000);
  tween(S, 'imamAppear', 1, 300, easeOutCubic);
  tween(S, 'ringScale', 1, 750, easeInOut);
  tween(S, 'ringDy', 0, 750, easeInOut);
  tween(S, 'guideOp', 0, 700);
  await wait(500);
  await fadeOut(titleEl, 400);
  tween(S, 'spin', 0, 1200);
  numEl.textContent = '0'; numEl.classList.add('zero');
  calliBlock.classList.remove('hidden');
  await wait(750);
  S.phase = 'ready';
  syncCaption();
  setTimeout(() => { if (S.phase === 'ready' && S.n === 0) hintEl.classList.add('on'); }, 1800);
  if (DEMO) demoRun();
}

async function demoRun() {
  const base = 13.75 + .75;
  try {
    for (let i = 0; i < DEMO_TIMES.length; i++) {
      const prev = i ? DEMO_TIMES[i - 1] : base;
      await wait((DEMO_TIMES[i] - prev) * 1000);
      count();
    }
  } catch (e) { if (e !== ABORT) console.error(e); }
}

function count() {
  if (panelOpen || sPanelOpen) return;
  if (S.phase !== 'ready' && S.phase !== 'count') return;
  if (S.n >= 33) return;
  Sound.init();
  S.n++; S.phase = 'count';
  const n = S.n;
  hintEl.classList.remove('on');
  Sound.tap();
  if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(12); } catch (e) {} }
  numEl.textContent = String(n); numEl.classList.remove('zero');
  tween(S, 'rot', -n * STEP, 430, easeOutCubic);
  tween(beadProxies.g[n], 'v', 1, 260, easeOutCubic);
  beadPulse[n] = 1; tween(beadProxies.p[n], 'v', 0, 420, easeOutCubic);
  badgeT = 1;
  setTimeout(() => tween(beadProxies.l[n], 'v', 1, 300, easeOutBack), 120);
  if (beadEls[n].flower) setTimeout(() => tween(beadProxies.f[n], 'v', 1, 420, easeOutBack), 260);
  setTimeout(() => spawnDrop(n), 90);
  if (n >= 5 && n <= 32) sourceEl.classList.remove('hidden'); else sourceEl.classList.add('hidden');
  if (n === 33) { S.phase = 'finale'; guard(finale()); return; }
  syncCaption();
}

async function finale() {
  sourceEl.classList.add('hidden');
  guard(fadeOut(captionEl, 400));
  capShown = -1;
  await wait(1050);                                  // last drop lands
  // flash + rays
  Sound.chime();
  tween(S, 'flash', .92, 110, easeOutCubic).then(() => tween(S, 'flash', 0, 650, easeInOut));
  S.fill = 1; S.dark = 1; S.spotsN = 33; S.rim = 0;
  tween(S, 'liq', 2, 900);
  tween(S, 'glow', 1, 600);
  tween(S, 'halo', 1, 500);
  tween(S, 'garden', 1, 1800);
  tween(S, 'gardenColor', 1, 1500);
  tween(S, 'bgLift', 1, 2500);
  S.rays = 1; tween(S, 'rays', .22, 2600, easeOutCubic);
  fxBurst();
  S.breathe = 1; tween(S, 'beat', 1, 600);
  await wait(350);
  guard(typeIn(captionEl, T().final33, 180));
  await wait(700);
  tween(S, 'cam', 1, 5000, easeInOut);
  await wait(2700);
  calliBlock.classList.add('hidden');
  await fadeOut(captionEl, 450);
  tween(S, 'rays', 0, 1500);
  await wait(250);

  // Quran
  await typeIn(titleEl, T().quranSaid, 250);
  await wait(700);
  await fadeOut(titleEl, 420);
  const cards = CARDS();
  for (let i = 0; i < cards.ayahs.length; i++) {
    const c = cards.ayahs[i];
    if (c.rain) tween(S, 'rain', 1, 900);
    await playCard(c, i ? 250 : 230, 2500, c.river ? async () => { await wait(1700); tween(S, 'river', 1, 1300, linear); } : undefined);
    if (c.rain) tween(S, 'rain', 0, 1600);
  }

  // portal -> hadith
  S.portalOp = 1;
  await tween(S, 'portal', 620, 520, easeInQuad);
  S.heartVis = 0; S.ringVis = 0;
  S.starDraw = 0; S.starDy = 0; S.starRot = 0; S.starVis = 1;
  guard(typeIn(titleEl, T().prophetSaid, 250));
  const prophet = document.createElement('div');
  prophet.style.cssText = 'position:absolute;left:0;width:384px;top:362px;text-align:center;font-family:"Amiri Quran",Amiri,serif;font-size:32px;line-height:64px;color:var(--accent);text-shadow:0 0 14px var(--accentGlow);opacity:0;filter:blur(8px);transition:opacity .7s,filter .7s;direction:rtl';
  prophet.textContent = AR.prophetSaid;
  cardsEl.appendChild(prophet);
  void prophet.offsetWidth;
  prophet.style.opacity = '1'; prophet.style.filter = 'none';
  tween(S, 'starDraw', 1, 800, linear);
  await wait(1250);
  prophet.style.opacity = '0'; prophet.style.filter = 'blur(8px)';
  guard(fadeOut(titleEl, 400));
  tween(S, 'starDy', 45, 700, easeInOut);
  tween(S, 'starGlow', .55, 1200);
  setTimeout(() => prophet.remove(), 800);
  await playCard(cards.hadith, 185, 2250);

  // final
  S.heartVis = 1; S.ringVis = 1; S.finalSpin = true;
  tween(S, 'portalOp', 0, 700);
  tween(S, 'starVis', 0, 600);
  tween(S, 'starGlow', 0, 600);
  await wait(400);
  S.portal = 0;
  await typeIn(titleEl, T().cta.map(l => /^\{.*\}$/.test(l) ? l : { t: l, cls: 'wht' }), 250);
  const sub = document.createElement('span');
  sub.className = 'line';
  sub.style.cssText = 'font-size:5.8px;letter-spacing:.34em;font-weight:600;color:#7E838E;margin-top:7px;opacity:0;transition:opacity .6s';
  sub.textContent = T().ctaSub;
  titleEl.appendChild(sub); void sub.offsetWidth; sub.style.opacity = '1';
  await wait(1400);
  S.phase = 'done';
  finalEl.classList.remove('hidden');
}


/* ============================ variant FX (canvas) ============================ */
const fx = [];
let fxEmit = 0;
function fxBurst() {
  const k = V().fx;
  if (k === 'rings') for (let i = 0; i < 4; i++) fx.push({ k: 'ring', t: -i * .35, life: 2.4, r0: 30 });
  if (k === 'leaves') for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, sp = 60 + Math.random() * 140; fx.push({ k: 'leaf', x: CX, y: CY + DY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, r: 3 + Math.random() * 3, a: a, va: (Math.random() - .5) * 4, life: 3.5, drag: 1 }); }
  if (k === 'petals') for (let i = 0; i < 60; i++) { const a = Math.random() * 6.283, sp = 50 + Math.random() * 150; fx.push({ k: 'petal', x: CX, y: CY + DY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, r: 2.5 + Math.random() * 2.8, a: a, va: (Math.random() - .5) * 3, life: 6, drag: 1 }); }
}
function drawFx(c, time, dt) {
  const k = V().fx;
  const active = S.n > 0 || S.phase === 'finale' || S.phase === 'done';
  if (active && S.heartVis > .5) {
    if (k === 'petals') fxEmit += dt * (.5 + S.n * .06);
    else if (k === 'rings') fxEmit += dt * (.4 + S.fill * 3);
    else if (k === 'leaves') fxEmit += dt * (.3 + S.n * .035);
    while (fxEmit > 1) {
      fxEmit -= 1;
      if (k === 'petals') fx.push({ k: 'petal', x: Math.random() * 384, y: -10, vx: 6 + Math.random() * 14, vy: 20 + Math.random() * 24, r: 2.4 + Math.random() * 2.4, a: Math.random() * 6.28, va: (Math.random() - .5) * 2, life: 40 });
      if (k === 'rings') fx.push({ k: 'mote', x: CX + (Math.random() - .5) * 100, y: CY + DY + 70 - Math.random() * 110, vx: 0, vy: -(10 + Math.random() * 20), r: .7 + Math.random() * 1.3, life: 2.5 + Math.random() * 2 });
      if (k === 'leaves') fx.push({ k: 'leaf', x: Math.random() * 384, y: 700 + DY + Math.random() * 30, vx: (Math.random() - .5) * 10, vy: -(14 + Math.random() * 18), r: 3 + Math.random() * 2.5, a: Math.random() * 6.28, va: (Math.random() - .5) * 1.5, life: 16 });
    }
  }
  const v = V();
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i];
    p.t = (p.t || 0) + dt;
    if (p.t > p.life || p.y > 870 || p.y < -40) { fx.splice(i, 1); continue; }
    if (p.t < 0) continue;
    const fade = Math.min(1, p.t * 2) * Math.min(1, (p.life - p.t) * 1.2);
    if (p.drag) { p.vx *= (1 - dt * 1.1); p.vy = p.vy * (1 - dt * 1.1) + 22 * dt; }
    if (p.k === 'ring') {
      const q = p.t / p.life, r = p.r0 + 260 * easeOutCubic(q);
      c.strokeStyle = `rgba(${v.glow},${(.5 * (1 - q)).toFixed(3)})`; c.lineWidth = 1.4 * (1 - q) + .3;
      c.beginPath(); c.arc(CX, CY + DY, r, 0, 6.283); c.stroke();
      continue;
    }
    p.x += (p.vx || 0) * dt + (p.k !== 'mote' ? Math.sin(p.t * 1.6 + p.a) * 10 * dt : 0);
    p.y += p.vy * dt;
    if (p.k === 'mote') {
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
      g.addColorStop(0, `rgba(235,243,255,${(.85 * fade).toFixed(3)})`); g.addColorStop(1, 'rgba(235,243,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.r * 4, 0, 6.283); c.fill();
      continue;
    }
    p.a += p.va * dt;
    c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.globalAlpha = .75 * fade;
    if (p.k === 'petal') {
      c.fillStyle = 'rgba(248,176,160,.85)';
      c.beginPath(); c.ellipse(0, 0, p.r, p.r * .55, 0, 0, 6.283); c.fill();
      c.fillStyle = 'rgba(255,230,220,.6)'; c.beginPath(); c.ellipse(-p.r * .25, -p.r * .12, p.r * .4, p.r * .18, 0, 0, 6.283); c.fill();
    } else {
      c.fillStyle = 'rgba(90,200,150,.55)'; c.strokeStyle = 'rgba(170,250,210,.8)'; c.lineWidth = .5;
      c.beginPath(); c.ellipse(0, 0, p.r, p.r * .42, 0, 0, 6.283); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-p.r, 0); c.lineTo(p.r, 0); c.stroke();
    }
    c.restore();
  }
}

/* ============================ variants / texts / settings ============================ */
function setStops(id, cols) { const st = document.querySelectorAll('#' + id + ' stop'); cols.forEach((c, i) => { if (st[i]) st[i].setAttribute('stop-color', c); }); }
function applyVariant() {
  const v = V(), st = stage.style;
  st.setProperty('--accent', v.accent);
  st.setProperty('--accentGlow', hexA(v.accent, .4));
  st.setProperty('--calli1', v.calli[0]); st.setProperty('--calli2', v.calli[1]); st.setProperty('--calli3', v.calli[2]);
  setStops('gBeadGold', v.bead); setStops('gImam', v.imam);
  setStops('gHalo', [v.halo[0], v.halo[1], v.halo[1]]);
  setStops('gRay', [v.ray, v.ray, v.ray]);
  setStops('gDrop', ['#FFFFFF', v.drop[0], v.drop[1]]);
  setStops('gSoftGlow', [v.drop[0], v.drop[0]]);
  $('flash').style.background = v.flash;
  if (beadEls[0] && beadEls[0].tassel) beadEls[0].tassel.querySelectorAll('path').forEach(p => p.setAttribute('stroke', v.tassel));
  lastGlow = -1;
  paintPanel();
}
function applyTexts() {
  refreshAR();
  const t = T();
  $('translit').textContent = t.translit;
  $('calli').textContent = AR.calligraphy;
  sourceEl.querySelector('span').textContent = t.source;
  hintEl.textContent = t.hint;
  $('again').textContent = t.again;
  $('share').textContent = t.share;
  $('credit').textContent = t.credit;
  $('gear').setAttribute('aria-label', t.settings);
  document.documentElement.lang = lang;
  document.title = dhikrName(dhikr) + ' ×33';
  paintBar();
  paintPanel();
}
let panelOpen = false;
const panel = $('panel');
function paintPanel() {
  if (!panel) return;
  const t = T();
  $('pTitle').textContent = t.settings; $('pLang').textContent = t.language; $('pDhikr').textContent = t.dhikrLabel; $('pAnim').textContent = t.animation; $('pClose').textContent = t.close;
  const dl = $('dhikrList'); dl.innerHTML = '';
  for (const k of DHIKR_ORDER) {
    if (!dhikrAvailable(k)) continue;
    const b = document.createElement('button');
    b.className = 'dh' + (k === dhikr ? ' on' : '');
    const nm = document.createElement('span'); nm.textContent = dhikrName(k);
    const ar = document.createElement('i'); ar.textContent = dhikrArabic(k); ar.lang = 'ar'; ar.dir = 'rtl';
    b.append(nm, ar);
    b.onclick = e => { e.stopPropagation(); if (k === dhikr) { closePanel(); return; } dhikr = k; store.set('istighfar-dhikr', k); closePanel(); restart(); };
    dl.appendChild(b);
  }
  const ls = $('langSeg'); ls.innerHTML = '';
  for (const l of LANGS) {
    if (!window.I18N[l]) continue;
    const b = document.createElement('button');
    b.textContent = window.I18N[l].langName || l; b.className = l === lang ? 'on' : '';
    b.onclick = e => { e.stopPropagation(); if (l === lang) return; lang = l; store.set('istighfar-lang', l); closePanel(); restart(); };
    ls.appendChild(b);
  }
  const vl = $('varList'); vl.innerHTML = '';
  for (const k of VARIANT_ORDER) {
    const v = VARIANTS[k];
    const b = document.createElement('button');
    b.className = 'var' + (k === variant ? ' on' : '');
    b.innerHTML = `<i style="background:radial-gradient(circle at 35% 30%, ${v.swatch[0]}, ${v.swatch[1]})"></i><span></span>`;
    b.querySelector('span').textContent = t[v.key];
    b.onclick = e => { e.stopPropagation(); variant = k; store.set('istighfar-variant', k); closePanel(); restart(); };
    vl.appendChild(b);
  }
}
const dbar = $('dbar');
function paintBar() {
  dbar.innerHTML = '';
  for (const k of DHIKR_ORDER) {
    if (!dhikrAvailable(k)) continue;
    const b = document.createElement('button');
    b.className = 'db' + (k === dhikr ? ' on' : '');
    const ar = document.createElement('i'); ar.textContent = dhikrArabic(k); ar.lang = 'ar'; ar.dir = 'rtl';
    const nm = document.createElement('span'); nm.textContent = dhikrName(k);
    b.append(ar, nm);
    b.addEventListener('click', e => {
      e.stopPropagation();
      if (k === dhikr) return;
      dhikr = k; store.set('istighfar-dhikr', k);
      if (panelOpen) closePanel();
      if (sPanelOpen) closeSoundPanel();
      restart();
    });
    dbar.appendChild(b);
  }
  // shrink labels that do not fit their cell
  dbar.querySelectorAll('.db').forEach(b => {
    const w = b.clientWidth - 6;
    for (const el of b.children) { el.style.fontSize = ''; if (el.scrollWidth > w) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * w / el.scrollWidth).toFixed(2) + 'px'; }
  });
}
['pointerdown', 'click'].forEach(ev => dbar.addEventListener(ev, e => e.stopPropagation()));
// Duba Clean: the logo opens a WhatsApp chat with a ready greeting; tapping it must not count a dhikr
const BRAND_WA = 'https://wa.me/79679481000?text=' + encodeURIComponent('Здравствуйте! Хочу заказать чистку ковров.');
// the top pill: a tap only opens it (shows «Чистка ковров» + «Перейти»), the «Перейти» button opens WhatsApp
function setBrand(open) {
  const b = document.getElementById('brand'); if (!b) return;
  b.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open));
}
function brandIsOpen() { const b = document.getElementById('brand'); return !!b && b.classList.contains('open'); }
{
  const b = $('brand');
  ['pointerdown', 'pointerup'].forEach(ev => b.addEventListener(ev, e => e.stopPropagation()));
  b.addEventListener('click', e => { e.stopPropagation(); if (!e.target.closest('#brandGo')) setBrand(!brandIsOpen()); });
  b.addEventListener('keydown', e => { if (e.target === b && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); setBrand(!brandIsOpen()); } });
  $('brandGo').addEventListener('click', () => setTimeout(() => setBrand(false), 600));
}
for (const id of ['brandGo', 'brandCard']) {
  const a = $(id); if (!a) continue;
  a.href = BRAND_WA;
  ['pointerdown', 'pointerup', 'click'].forEach(ev => a.addEventListener(ev, e => e.stopPropagation()));
  a.addEventListener('click', () => setTimeout(() => a.blur(), 0));
}
function openPanel() { setBrand(false); if (sPanelOpen) closeSoundPanel(); panelOpen = true; paintPanel(); panel.classList.remove('hidden'); }
function closePanel() { panelOpen = false; panel.classList.add('hidden'); }
['pointerdown', 'click'].forEach(ev => panel.addEventListener(ev, e => e.stopPropagation()));
$('pClose').addEventListener('click', e => { e.stopPropagation(); closePanel(); });
panel.addEventListener('click', e => { if (e.target === panel) closePanel(); });
$('gear').addEventListener('pointerdown', e => e.stopPropagation());
$('gear').addEventListener('click', e => { e.stopPropagation(); panelOpen ? closePanel() : openPanel(); });

/* ============================ restart / share ============================ */
function restart() {
  runId++;
  tweens.forEach(t => t.res()); tweens = [];
  drops.forEach(d => d.g.remove()); drops = [];
  ripplesG.innerHTML = '';
  cardsEl.innerHTML = '';
  titleEl.innerHTML = ''; captionEl.innerHTML = '';
  calliBlock.classList.add('hidden'); sourceEl.classList.add('hidden'); finalEl.classList.add('hidden'); hintEl.classList.remove('on');
  capShown = -1; capBusy = false;
  S = freshState(); resetBeadArrays(); buildProxies();
  lastGlow = -1; fx.length = 0; beatEvents = []; beatVal = 0; beatPh = 0;
  applyTexts(); applyVariant();
  guard(intro());
}
$('again').addEventListener('click', e => { e.stopPropagation(); restart(); });
$('share').addEventListener('click', async e => {
  e.stopPropagation();
  const own = window.top === window && location.href.startsWith('http') ? location.href.split(/[?#]/)[0] : '';
  const url = own || SHARE_URL || undefined;
  const data = { title: dhikrName(dhikr) + ' ×33', text: T().shareText, url };
  if (navigator.share) {
    try { await navigator.share(data); return; }
    catch (err) { if (err && err.name === 'AbortError') return; /* not allowed here: copy instead */ }
  }
  try {
    await navigator.clipboard.writeText(data.text + (url ? '\n' + url : ''));
    const b = $('share'); const t = b.textContent; b.textContent = T().copied; setTimeout(() => b.textContent = t, 1600);
  } catch (err) { /* clipboard refused */ }
});

stage.addEventListener('pointerdown', e => {
  if (e.button && e.button !== 0) return;
  if (brandIsOpen()) { setBrand(false); return; }   // a tap beside the open company card just closes it
  if (cardTap()) return;
  Sound.init();
  count();
});
addEventListener('keydown', e => { if (e.target.closest && e.target.closest('#brand, #brandCard')) return; if (e.code === 'Escape' && brandIsOpen()) { setBrand(false); return; } if ((e.code === 'Space' || e.code === 'Enter') && S.phase === 'finale') { e.preventDefault(); cardTap(); return; } if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); Sound.init(); count(); } });

/* start once fonts are ready (or after a short timeout) */
let started = false;
function start() { if (started) return; started = true; applyTexts(); applyVariant(); guard(intro()); }
if (document.fonts && document.fonts.ready) { document.fonts.ready.then(start); setTimeout(start, 1500); } else start();

window.__istighfar = { get S() { return S; }, get beat() { return { val: beatVal, events: beatEvents.length, bpm: bpmNow() }; }, count, restart, CARDS, makeCard, buildWords, fitLines };
})();
