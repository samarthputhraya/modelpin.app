// The browser probe (spec T10), adapted from the design research's capture script: headless Chrome
// over the DevTools protocol, no dependencies. Each sample page at 320, 390 and 1440 px: contrast
// (Q5), focus ring (Q6), names and headings (Q7), tap targets (Q8), overflow (Q9), motion (Q10),
// tells (Q12), type inventory (Q13), cookies and storage (Q4). Screenshots go to gates/out/.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const c = {
    win32: ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'],
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
  }[process.platform] || [];
  const f = c.find((p) => fs.existsSync(p));
  if (!f) throw new Error('Chrome not found; set CHROME_PATH');
  return f;
}

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 0; this.pending = new Map(); this.listeners = new Set(); }
  open() {
    return new Promise((res, rej) => {
      this.ws.onopen = res; this.ws.onerror = rej;
      this.ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.id && this.pending.has(m.id)) {
          const { resolve, reject } = this.pending.get(m.id); this.pending.delete(m.id);
          m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
        } else for (const l of this.listeners) l(m);
      };
    });
  }
  send(method, params = {}, sessionId, timeout = 60000) {
    const id = ++this.id; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId;
    this.ws.send(JSON.stringify(msg));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('timeout ' + method)); } }, timeout);
    });
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}

export async function launch(port = 9333) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-probe-'));
  const proc = spawn(chromePath(), [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio', '--lang=en-US',
    '--disable-background-timer-throttling', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    ...(process.env.CI ? ['--no-sandbox'] : []),
  ], { stdio: 'ignore' });
  let ver;
  for (let i = 0; i < 120 && !ver; i++) {
    try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); }
  }
  if (!ver) { proc.kill(); throw new Error('chrome did not start'); }
  const cdp = new CDP(ver.webSocketDebuggerUrl); await cdp.open();
  return { cdp, close: () => { try { cdp.ws.close(); } catch {} proc.kill(); } };
}

export async function newTab(cdp, { width, height, dpr = 1, mobile = false, reducedMotion = false }) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p, t) => cdp.send(m, p, sessionId, t);
  let loaded = false;
  const errors = [];
  const off = cdp.on((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Page.loadEventFired') loaded = true;
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 200) || 'exception');
  });
  for (const d of ['Page.enable', 'Runtime.enable', 'Network.enable']) await send(d);
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (reducedMotion) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const tab = {
    send,
    errors,
    async goto(url) {
      loaded = false;
      await send('Page.navigate', { url });
      const t0 = Date.now(); while (!loaded && Date.now() - t0 < 30000) await sleep(100);
      await sleep(600);
    },
    async evalJs(fn, arg) {
      const expression = `(${fn.toString()})(${JSON.stringify(arg ?? null)})`;
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, 60000);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.slice(0, 300) || 'exception');
      return r.result.value;
    },
    async shot(file, full = false) {
      const opts = { format: 'png' };
      if (full) {
        const m = await send('Page.getLayoutMetrics');
        opts.captureBeyondViewport = true;
        opts.clip = { x: 0, y: 0, width, height: Math.min(Math.ceil(m.cssContentSize.height), 12000), scale: 1 };
      }
      const r = await send('Page.captureScreenshot', opts, 90000);
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    },
    async tab() {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await sleep(200);
    },
    async close() { off(); await cdp.send('Target.closeTarget', { targetId }).catch(() => {}); },
  };
  return tab;
}

// ---- in-page measurement (serialised; runs in the page) ----
function measure() {
  const W = innerWidth;
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05; };
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = 'rgba(0,0,0,0)'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
  const lin = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const lum = (v) => 0.2126 * lin(v.r) + 0.7152 * lin(v.g) + 0.0722 * lin(v.b);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const effBg = (el) => { for (let e = el; e; e = e.parentElement) { const v = rgba(getComputedStyle(e).backgroundColor); if (v.a > 0.5) return v; } return rgba(getComputedStyle(document.documentElement).backgroundColor); };
  const all = [...document.body.querySelectorAll('*')];
  const ownText = (el) => clean([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' '));
  const leaves = all.filter((el) => ownText(el).length > 1).filter(vis);
  const sizes = new Set(), fams = new Set(), low = [];
  for (const el of leaves) {
    const cs = getComputedStyle(el); const t = ownText(el);
    sizes.add(cs.fontSize); fams.add(cs.fontFamily.split(',')[0].replace(/["']/g, '').trim());
    const fg = rgba(cs.color);
    if (t.length >= 3 && fg.a > 0.3) {
      const bg = effBg(el); const cr = ratio(fg, bg); const px = parseFloat(cs.fontSize);
      const large = px >= 24 || (px >= 18.66 && +cs.fontWeight >= 700);
      if (cr < (large ? 3 : 4.5)) low.push(`${t.slice(0, 40)} (${cr.toFixed(2)} at ${cs.fontSize})`);
    }
  }
  let gradientText = 0, backdrop = 0, blurBlobs = 0;
  for (const el of all) {
    if (!vis(el)) continue; const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if ((cs.webkitBackgroundClip || cs.backgroundClip) === 'text') gradientText++;
    if (cs.backdropFilter && cs.backdropFilter !== 'none') backdrop++;
    if (cs.filter && cs.filter.includes('blur') && r.width * r.height > 20000) blurBlobs++;
  }
  const focusables = [...document.querySelectorAll('a[href], button, summary, input, select, textarea')].filter(vis);
  const named = (el) => clean(el.textContent) || (el.labels && el.labels.length && clean(el.labels[0].textContent)) || el.getAttribute('aria-label') || el.getAttribute('title') || (el.querySelector('img[alt]:not([alt=""])') && 'img');
  const unnamed = focusables.filter((el) => !named(el)).map((el) => el.outerHTML.slice(0, 80));
  const small = [...document.querySelectorAll('a[href], button, summary')].filter(vis).filter((el) => { const r = el.getBoundingClientRect(); return r.width < 24 && r.height < 24; }).map((el) => clean(el.innerText).slice(0, 30) || el.outerHTML.slice(0, 60));
  const over = all.filter(vis).filter((el) => el.getBoundingClientRect().right > W + 1).slice(0, 5).map((el) => el.tagName.toLowerCase() + '.' + String(el.className).slice(0, 40));
  const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => +h.tagName[1]);
  let skipped = null; heads.reduce((prev, h) => { if (h > prev + 1 && !skipped) skipped = `h${prev} -> h${h}`; return h; }, 1);
  const anims = document.getAnimations ? document.getAnimations().filter((a) => a.playState === 'running') : [];
  let storage = 0; try { storage = localStorage.length + sessionStorage.length; } catch { storage = 0; }
  return {
    lang: document.documentElement.lang, title: document.title, h1: document.querySelectorAll('h1').length, skipped,
    lowContrast: low, sizes: [...sizes], families: [...fams], unnamed, small,
    scrollWidth: document.documentElement.scrollWidth, innerWidth: W, overflowing: over,
    gradientText, backdrop, blurBlobs, runningAnimations: anims.length,
    cookies: document.cookie, storage,
  };
}

function focusRing() {
  const el = document.activeElement; if (!el || el === document.body) return { none: true };
  const st = () => { const cs = getComputedStyle(el); return `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}|${cs.boxShadow}|${cs.backgroundColor}`; };
  const on = st(); const outline = getComputedStyle(el).outlineStyle; el.blur(); const off = st();
  return { tag: el.tagName.toLowerCase(), text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40), ring: on !== off && outline !== 'none' };
}

/** Spec 7.2 and Q10: the balance defers, answers the keyboard, runs one cycle and stops. */
export async function balanceCheck(urlFor) {
  const { cdp, close } = await launch(9336);
  const errors = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const state = () => ({
    state: document.getElementById('bal')?.dataset.state, cycle: document.getElementById('bal')?.dataset.cycle,
    canvas: !!document.querySelector('#bal canvas'), live: document.querySelector('#bal .read')?.getAttribute('aria-live'),
    pressed: [...document.querySelectorAll('#bal .tabs button')].findIndex((b) => b.getAttribute('aria-pressed') === 'true'),
    sc: document.querySelector('#bal .read .sc')?.textContent,
  });
  try {
    // 1. deferred: nothing 3D before an interaction; keyboard selects a scenario
    const t = await newTab(cdp, { width: 1440, height: 900 });
    await t.goto(urlFor('/?cycle-ms=400'));
    let s = await t.evalJs(state);
    if (s.canvas || s.state !== 'still') errors.push('the 3D scene loaded before any interaction (Q2)');
    if (s.live !== 'polite') errors.push('the readout is not a polite live region');
    await t.evalJs(() => document.querySelectorAll('#bal .tabs button')[2].focus());
    await t.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) });
    await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await sleep(300);
    s = await t.evalJs(state);
    const k2 = await t.evalJs(() => document.querySelectorAll('#bal .tabs button')[2].dataset.k);
    if (s.pressed !== 2 || s.sc !== k2) errors.push(`Enter on a scenario button did not select it (pressed ${s.pressed}, readout ${s.sc})`);
    for (let i = 0; i < 40 && !(await t.evalJs(state)).canvas; i++) await sleep(250);
    s = await t.evalJs(state);
    if (s.state !== 'live') errors.push('the live scene did not mount after an interaction');
    if (t.errors.length) errors.push(`script errors: ${t.errors.join(' ; ')}`);
    await t.close();
    // 2. one cycle, then stop
    const c = await newTab(cdp, { width: 1440, height: 900 });
    await c.goto(urlFor('/?cycle-ms=400'));
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 400, y: 600 });
    for (let i = 0; i < 60 && (await c.evalJs(state)).cycle !== 'done'; i++) await sleep(250);
    s = await c.evalJs(state);
    if (s.cycle !== 'done') errors.push('the balance did not finish its one cycle');
    const before = s.pressed;
    await sleep(1500);
    if ((await c.evalJs(state)).pressed !== before) errors.push('the balance kept cycling after one cycle (Q10)');
    if (c.errors.length) errors.push(`script errors: ${c.errors.join(' ; ')}`);
    await c.close();
    // 3. reduced motion: the still stays
    const r = await newTab(cdp, { width: 1440, height: 900, reducedMotion: true });
    await r.goto(urlFor('/'));
    await r.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 400, y: 600 });
    await sleep(2500);
    s = await r.evalJs(state);
    if (s.canvas || s.state !== 'still') errors.push('the 3D scene loaded under prefers-reduced-motion (Q10)');
    await r.close();
  } finally { close(); }
  return errors;
}

/** Spec 7.3: the registry filter narrows rows and shows the empty state; Q3 its script size. */
export async function filterCheck(urlFor) {
  const { cdp, close } = await launch(9335);
  const errors = [];
  try {
    const tab = await newTab(cdp, { width: 1440, height: 900 });
    await tab.goto(urlFor('/registry/'));
    const r = await tab.evalJs(async () => {
      const f = document.querySelector('form.filter');
      const rows = [...document.querySelectorAll('table.reg tbody tr')];
      const shown = () => rows.filter((x) => !x.hidden);
      const set = async (name, v) => { f.elements[name].value = v; f.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((ok) => setTimeout(ok, 50)); };
      const out = { visibleForm: f.classList.contains('ready') && getComputedStyle(f).visibility === 'visible', total: rows.length };
      await set('q', 'no-such-model-id');
      out.none = shown().length; out.emptyShown = !document.querySelector('.filter-empty').hidden;
      await set('q', 'gpt-4o');
      out.gpt4o = shown().map((x) => x.dataset.text).every((t) => t.includes('gpt-4o')) && shown().length;
      out.emptyAfter = !document.querySelector('.filter-empty').hidden;
      await set('q', ''); await set('vendor', 'anthropic');
      out.anthropicOnly = shown().every((x) => x.dataset.vendor === 'anthropic') && shown().length;
      return out;
    });
    if (!r.visibleForm) errors.push('the filter form stays hidden with JavaScript on');
    if (r.none !== 0 || !r.emptyShown) errors.push(`an unknown id leaves ${r.none} rows and the empty state ${r.emptyShown ? 'shown' : 'hidden'}`);
    if (!r.gpt4o || r.emptyAfter) errors.push('searching gpt-4o does not narrow to matching rows');
    if (!r.anthropicOnly) errors.push('the vendor filter does not narrow to that vendor');
    await tab.close();
  } finally { close(); }
  return errors;
}

export async function probe(urlFor, pages, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const { cdp, close } = await launch();
  const errors = [];
  const results = [];
  const views = [
    { name: '1440', width: 1440, height: 900 },
    { name: '390', width: 390, height: 844, dpr: 2, mobile: true },
    { name: '320', width: 320, height: 640, dpr: 2, mobile: true },
  ];
  try {
    for (const p of pages) {
      for (const v of views) {
        const tab = await newTab(cdp, v);
        try {
          await tab.goto(urlFor(p));
          const m = await tab.evalJs(measure);
          const slug = p.replace(/[^a-z0-9.-]+/gi, '_').replace(/^_|_$/g, '') || 'home';
          await tab.shot(path.join(outDir, `${slug}-${v.name}.png`), true);
          const at = `${p} @${v.name}`;
          if (m.lang !== 'en') errors.push(`${at}: lang is "${m.lang}" (Q7)`);
          if (!m.title) errors.push(`${at}: no title (Q7)`);
          if (m.h1 !== 1) errors.push(`${at}: ${m.h1} h1 (Q7)`);
          if (m.skipped) errors.push(`${at}: heading level skipped ${m.skipped} (Q7)`);
          if (m.unnamed.length) errors.push(`${at}: unnamed controls ${m.unnamed.join(' ; ')} (Q7)`);
          if (m.lowContrast.length) errors.push(`${at}: low contrast ${m.lowContrast.join(' ; ')} (Q5)`);
          if (m.sizes.length > 7) errors.push(`${at}: ${m.sizes.length} font sizes ${m.sizes.join(' ')} (Q13)`);
          if (m.families.length > 2) errors.push(`${at}: families ${m.families.join(', ')} (Q13)`);
          if (m.gradientText || m.blurBlobs || m.backdrop > 1) errors.push(`${at}: tells gradientText=${m.gradientText} blurBlobs=${m.blurBlobs} backdrop=${m.backdrop} (Q12)`);
          if (m.runningAnimations) {
            // Q10 is about motion that keeps going. A hover or fade transition caught mid-flight
            // ends within its 300-600 ms; sample again after 1.5 s and report what still runs.
            await new Promise((r) => setTimeout(r, 1500));
            const still = await tab.evalJs(() => document.getAnimations().filter((a) => a.playState === 'running')
              .map((a) => `${a.effect?.target?.tagName?.toLowerCase() || '?'}.${String(a.effect?.target?.className || '').slice(0, 30)} ${a.transitionProperty || a.animationName || ''}`));
            if (still.length) errors.push(`${at}: ${still.length} animations still running after 1.5 s: ${still.join(' ; ')} (Q10)`);
          }
          if (m.cookies || m.storage) errors.push(`${at}: cookies or storage in use (Q4)`);
          if (v.mobile) {
            if (m.scrollWidth > m.innerWidth) errors.push(`${at}: overflow ${m.scrollWidth} > ${m.innerWidth}: ${m.overflowing.join(' ')} (Q9)`);
            if (m.small.length) errors.push(`${at}: tap targets under 24 px: ${m.small.join(' ; ')} (Q8)`);
          } else {
            const rings = [];
            for (let i = 0; i < 4; i++) { await tab.tab(); rings.push(await tab.evalJs(focusRing)); }
            const bad = rings.filter((r) => !r.none && !r.ring);
            if (bad.length) errors.push(`${at}: no visible focus ring on ${bad.map((r) => r.tag + ' ' + r.text).join(' ; ')} (Q6)`);
          }
          results.push({ page: p, view: v.name, ...m });
        } finally { await tab.close(); }
      }
    }
  } finally { close(); }
  return { errors, results };
}
