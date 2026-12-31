#!/usr/bin/env node
// Probe how the header docks and undocks (headerDock in assets/diagram.js) in headless Chromium, in real time with
// motion on, at 320, 390 and 1000 px. The page is a small fixture with the real stylesheet and scripts whose English
// title wraps the header. Positions are read on every frame:
//   dock, undock-after-language   nothing below the header moves
//   height-change-docked          a phone's address bar hiding replays and moves nothing
//   language-docked               the text being read stays where it is
//   language-/width-on-the-way-out  no half-way height is stored, and the content is at once where it stays
//   width-change-docked           a window narrowed from 1000 to 700 px keeps the text being read in view
//   rotate-docked (body.hub only) a phone turned round (844 by 390 to 390 by 844) does too, after a language switch
//   drag-narrower (body.hub only) many small width changes in a row do not add up
//   turn-while-scrolling, scroll-after-turn, end-then-turn, top-then-turn, home-key-then-turn,
//   put-back-late, put-back-late-slow (body.hub only; the second with a layout that takes 600 ms, as on a slow phone)
//                                 putting the text back never undoes or stops the reader's own scroll
//   way-in-still-plays            no inline animation or measuring class is left behind
//   hub-*                         on the real home page, at four depths: a window dragged narrower, then wider again after a
//                                 pause, from one column and from two; two columns turned to one and back (1180 by 820 and 820 by 1180);
//                                 and widths that pass without a resize event of their own, where the page is cut shorter;
//                                 a phone turned the moment a scroll ends, the way back to the top right after a
//                                 turn, a line that appears above the text, a very wide window (2560 px) made narrow,
//                                 a zoom key (Ctrl and +) with the new width right after it, and a tablet turned as a scroll ends
//   lesson-*                      on a real lesson, at three depths: a window dragged narrower and wider in small steps from rest,
//                                 and narrower right after a scroll; and nothing moves a page that scrolls on after a turn
// Run it after any change to headerDock or to the header's styles or markup. Needs Node 22 (built-in WebSocket) and
// the browser that scripts/lib/browser.sh finds.
//
// Usage: node scripts/probe-header.mjs
// Prints one line per case and a summary; exit 1 when a case fails or did not run.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), WIDTHS = [320, 390, 1000], CASES = 7 * WIDTHS.length + 10 + 14 + 4;
const work = join(ROOT, '.renders'), page = join(work, 'header-fixture.html');
mkdirSync(work, { recursive: true });
writeFileSync(page, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="../assets/style.css"><script src="../assets/theme.js"></script><script src="../assets/lang.js"></script></head><body><script>if (location.search === '?hub') document.body.className = 'hub'; addEventListener('resize', () => { const f = window.onTurn; window.onTurn = null; if (f) f(); });</script><div class="wrap">
<header class="top"><a class="brand" href="#"><span class="mark" aria-hidden="true"><img src="../assets/brand/symbol.svg" alt=""></span><span class="wordmark">Learning Garden</span></a>
<a class="crumb" href="#">Topic</a><span class="crumb current" lang="zh-CN">Short</span><span class="crumb current" lang="en">A long lesson title that needs a second line on every phone, and on a desktop window too when it goes on and on like this one does, to its end</span>
<span class="spacer"></span><button class="lang" type="button">EN</button><button class="theme" type="button">o</button></header><h1>Fixture</h1><div class="plain">
${Array.from({ length: 80 }, (_, i) => `<p>Paragraph ${i}, the same in both languages. ${'It is long enough to wrap, and to take more lines in a narrow window. '.repeat(5)}</p>`).join('\n')}
</div></div><script src="../assets/diagram.js"></script></body></html>`);

// Runs in the page.
function helpers() {
  const H = document.querySelector('header.top'), end = document.querySelector('.wrap').lastElementChild;
  const text = [...document.querySelectorAll('.wrap p')][30];
  const read = { place: () => end.getBoundingClientRect().top + scrollY, pill: () => H.getBoundingClientRect().top, text: () => text.getBoundingClientRect().top };
  const docked = () => document.body.classList.contains('scrolled');
  let plays = 0, watch = null;
  document.addEventListener('animationstart', e => { if (e.target === H) plays++; });
  window.T = {
    go: y => scrollTo({ top: y, behavior: 'instant' }), docked, lang: l => LG.set(l),
    textAt: () => read.text() + scrollY,
    leaving: () => document.body.classList.contains('leaving'),
    // start() notes read[name] and follows it on every frame until stop() returns the largest distance.
    // With last=true the distance is taken from where it ends up, not from where it began.
    start(name) { plays = 0; const v = [read[name]()], me = watch = { v }; (function f() { if (watch !== me) return; v.push(read[name]()); requestAnimationFrame(f); })(); },
    stop(last) { const v = watch.v; watch = null; const ref = last ? v.at(-1) : v[0]; return { moved: Math.round(Math.max(...v.map(x => Math.abs(x - ref))) * 10) / 10, frames: v.length, plays }; },
    height: () => ({ stored: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rest-h')), real: H.offsetHeight }),
    rest: () => ({ animations: H.getAnimations().length, inline: H.style.animation, measuring: document.body.classList.contains('measuring') }),
  };
}

const browser = execFileSync('sh', ['-c', '. "$1"; lg_browser', 'sh', join(ROOT, 'scripts/lib/browser.sh')], { encoding: 'utf8' }).trim();
const profile = mkdtempSync(join(tmpdir(), 'lg-header-'));
const chrome = spawn(browser, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const ended = new Promise(r => { chrome.once('exit', r); chrome.once('error', r); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;

async function connect() {
  const base = await new Promise((ok, no) => {
    let log = '';
    ended.then(() => no(new Error('the browser did not start or ended early')));
    chrome.stderr.on('data', d => { log += d; const m = /ws:\/\/([^/]+)\//.exec(log); if (m) ok(m[1]); });
    setTimeout(() => no(new Error('the browser did not start')), 20000).unref();
  });
  const target = (await (await fetch(`http://${base}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map();
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no connection to the browser')); });
  let id = 0;
  ws.onmessage = e => { const m = JSON.parse(e.data), w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } };
  return (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
}

async function probe(cdp, W) {
  const js = async expression => { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const size = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const until = async (want, what) => { for (let i = 0; i < 300; i++) { if (await js(want)) return; await sleep(10); } throw new Error(`${W} px: ${what} never happened`); };
  const scroll = async (y, docked) => { await js(`T.go(${y})`); await until(`T.docked() === ${docked}`, docked ? 'docking' : 'undocking'); };
  const result = (ok, name, info) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${W} ${name}  ${JSON.stringify(info)}`); };
  const fresh = async (query = '') => { await size(W, 800); await js('localStorage.setItem("lg-lang", "zh-CN")').catch(() => {}); await cdp('Page.navigate', { url: pathToFileURL(page).href + query }); await until('document.readyState === "complete" && !!document.querySelector("header.top")', 'loading'); await js('document.fonts.ready.then(() => 1)'); await js(`(${helpers})()`); await js('T.lang("zh-CN")'); await sleep(100); };

  await fresh();
  await js('T.start("place")'); await scroll(900, true); await sleep(700);
  let r = await js('T.stop()'); result(r.moved <= 1, 'dock', r);

  await js('T.start("pill")');
  for (const h of [744, 800, 744]) { await size(W, h); await sleep(250); }
  r = await js('T.stop()'); result(r.moved <= 0.5 && r.plays === 0, 'height-change-docked', r);

  await js('T.start("text"), T.lang("en")'); await sleep(500);
  r = await js('T.stop(true)');
  result(r.moved <= 1, 'language-docked', r);

  await js('T.start("place")'); await scroll(0, false); await sleep(700);
  r = await js('T.stop()'); result(r.moved <= 1, 'undock-after-language', r);

  for (const name of ['language', 'width']) {
    await fresh();
    if (name === 'width') await js('T.lang("en")');
    await scroll(900, true); await sleep(700); await scroll(0, false); await sleep(60);
    const leaving = await js('T.leaving()');
    if (name === 'language') await js('T.lang("en")'); else await size(W + 90, 800);
    await js('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))');
    await js('T.start("place")'); await sleep(800);
    r = { leaving, ...await js('T.stop(true)'), ...await js('T.height()') };
    result(leaving && r.moved <= 1 && Math.abs(r.stored - r.real) <= 0.5, `${name}-on-the-way-out`, r);
  }
  const turn = { 1000: ['width-change-docked', [1000, 800], [700, 800]], 390: ['rotate-docked', [844, 390], [390, 844]] }[W];
  if (turn) {
    const [name, from, to] = turn;
    await fresh(W === 390 ? '?hub' : ''); await size(...from); await scroll(900, true); await js('T.lang("en")'); await js('T.go(T.textAt() - 90)'); await sleep(700);
    const before = await js('T.textAt() - scrollY'); await size(...to); await sleep(600);
    r = { moved: Math.round(Math.abs(await js('T.textAt() - scrollY') - before)) }; result(r.moved <= (W === 390 ? 20 : 120), name, r);
    if (W === 390) {
      await size(1000, 700); await sleep(400); await js('T.go(T.textAt() - 90)'); await sleep(500);
      const start = await js('T.textAt() - scrollY');
      for (let w = 980; w >= 400; w -= 20) { await size(w, 700); await js('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))'); }
      await sleep(500);
      r = { moved: Math.round(Math.abs(await js('T.textAt() - scrollY') - start)) }; result(r.moved <= 20, 'drag-narrower', r);
      // Scroll on from a place that was noted, one step a frame, and turn the phone without a pause.
      const steps = n => js(`(async () => { for (let i = 0; i < ${n}; i++) { scrollBy({ top: 100, behavior: 'instant' }); await new Promise(requestAnimationFrame); } return scrollY; })()`);
      await size(...from); await sleep(400); await js('T.go(900)'); await sleep(500);
      let at = await steps(20); await size(...to); await sleep(500);
      r = { scrolledTo: at, after: await js('scrollY') }; result(r.after >= at - 20, 'turn-while-scrolling', r);
      await size(...from); await sleep(400); await js('T.go(1500)'); await sleep(500); await size(...to);
      at = await steps(5); await sleep(500);
      r = { scrolledTo: at, after: await js('scrollY') }; result(Math.abs(r.after - at) <= 20, 'scroll-after-turn', r);
      // A jump in the very frame of the turn, before the page could note the new place (onTurn runs before the page's own listener).
      for (const [name, y] of [['end-then-turn', 1e6], ['top-then-turn', 0]]) {
        await size(...from); await sleep(400); await js('T.go(1500)'); await sleep(500);
        await js(`window.onTurn = () => { T.go(${y}); T.asked = scrollY; }, 0`); await size(...to); await sleep(500);
        r = await js('({ asked: T.asked, y: scrollY })'); result(Math.abs(r.y - r.asked) <= (y ? 300 : 1), name, r);
      }
      // Chrome may stop its own smooth scroll when the window turns, so look at what the page's script does.
      await size(...from); await sleep(400); await js('T.go(1500)'); await sleep(500);
      await js('window.pushes = 0, window.realScrollBy = window.realScrollBy || window.scrollBy, window.scrollBy = function () { pushes++; return realScrollBy.apply(window, arguments); }, 0');
      for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 });
      await size(...to); await sleep(100);
      r = { pushes: await js('pushes'), y: await js('scrollY') }; await sleep(600); result(r.pushes === 0, 'home-key-then-turn', r);
      // A smooth scroll pauses for some frames at the turn: only a longer rest means that it is over.
      for (const [name, slow] of [['put-back-late', 0], ['put-back-late-slow', 600]]) {
        await size(...from); await sleep(400); await js('T.go(1500)'); await sleep(500);
        await js(`window.pushedAt = 0, window.scrollBy = function () { pushedAt = pushedAt || performance.now(); return realScrollBy.apply(window, arguments); }, window.onTurn = () => { const t = performance.now(); while (performance.now() - t < ${slow}); window.turnedAt = performance.now(); pushedAt = 0; }, 0`);
        await steps(3); await size(...to); await sleep(600 + slow);
        r = { after: Math.round(await js('pushedAt && pushedAt - turnedAt')) }; result(r.after >= 120, name, r);
      }
    }
    await js('T.go(0)'); await sleep(700);
  }
  await scroll(900, true); await sleep(60);
  r = await js('T.rest()'); result(r.animations > 0 && !r.inline && !r.measuring, 'way-in-still-plays', r);
}

// The fixture has one column and no cards, so what breaks at the real page's breakpoints shows only there.
async function probeHub(cdp) {
  const js = async expression => { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const size = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const worst = { 'hub-drag-narrower': [], 'hub-drag-wider': [], 'hub-drag-out-of-two-columns': [], 'hub-drag-into-two-columns': [], 'hub-widths-without-event': [], 'hub-two-columns-to-one': [], 'hub-one-column-to-two': [], 'hub-turn-at-scroll-end': [], 'hub-top-after-turn': [], 'hub-line-appears': [], 'hub-very-wide': [], 'hub-zoom-key-narrower': [], 'hub-zoom-key-wider': [], 'hub-two-columns-at-scroll-end': [] };
  const read = async (part, x) => {   // go there and take hold of the text at the reading line
    await js(`scrollTo({ top: ${part} * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' })`); await sleep(500); await hold(part, x);
  };
  const hold = async (part, x) => {
    if (!await js(`(() => { window.held = null; for (let y = 100; y <= 300 && !held; y += 20) for (const x of ${JSON.stringify(x)}) { const hit = document.elementFromPoint(innerWidth * x, y); held = held || hit && hit.closest('p, li, h2, h3'); } window.heldAt = held && held.getBoundingClientRect().top; return !!held; })()`)) throw new Error(`hub: no text at ${part}`);
  };
  const moved = async name => { await sleep(500); worst[name].push(Math.round(await js('held.getBoundingClientRect().top - heldAt'))); };
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: "for (const type of ['resize', 'scroll']) addEventListener(type, e => { if (window.mute) e.stopImmediatePropagation(); }, true);" });   // before the page's own listeners
  await size(1000, 700); await cdp('Page.navigate', { url: pathToFileURL(join(ROOT, 'index.html')).href });
  for (let i = 0; !await js('document.readyState === "complete" && !!document.querySelector("body.hub header.top")'); i++) { if (i > 300) throw new Error('hub: loading never happened'); await sleep(10); }
  await js('document.fonts.ready.then(() => 1)');
  for (const part of [0.3, 0.5, 0.6, 0.75]) {
    for (const [from, to, height, x, narrower, wider] of [[1000, 400, 700, [0.5], 'hub-drag-narrower', 'hub-drag-wider'], [1200, 700, 800, [0.5, 0.28], 'hub-drag-out-of-two-columns', 'hub-drag-into-two-columns']]) {
      await size(from, height); await sleep(200); await read(part, x);
      for (let w = from - 40; w > to; w -= 40) { await size(w, height); await sleep(30); }
      await size(to, height); await moved(narrower);
      // Reading a position here lays the page out before its resize event, as a real window may: the browser's own
      // correction then comes first and must not pass for the reader scrolling.
      for (let w = to + 40; w < from; w += 40) { size(w, height); await js('held.getBoundingClientRect().top + scrollY'); await sleep(30); }
      await size(from, height); await moved(wider);
    }
    // A fast drag: the page is laid out at two widths and only the second gets its event, so hold back the first one's.
    await size(1200, 800); await sleep(200); await read(part, [0.5, 0.28]); await size(1000, 800); await sleep(300);
    await js('window.mute = true'); await size(1100, 800); await sleep(100); await js('window.mute = false'); await size(1125, 800);
    await sleep(300); await size(1200, 800); await moved('hub-widths-without-event');
    await size(1180, 820); await sleep(200); await read(part, [0.5, 0.28]); await size(820, 1180); await moved('hub-two-columns-to-one');
    await size(820, 1180); await sleep(200); await read(part, [0.5]); await size(1180, 820); await moved('hub-one-column-to-two');
    await size(2560, 1300); await sleep(200); await read(part, [0.5, 0.4]); await size(1000, 800); await moved('hub-very-wide');
    await size(390, 844); await sleep(200); await read(part, [0.5]);
    await js('(() => { const line = document.getElementById("continue"); line.textContent = "A first lesson to go on with"; line.hidden = false; })()');
    await moved('hub-line-appears'); await js('document.getElementById("continue").hidden = true');
    const zoom = async () => { for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: '=', code: 'Equal', modifiers: 2, windowsVirtualKeyCode: 187 }); };
    await size(1200, 800); await sleep(200); await read(part, [0.5, 0.28]); await zoom(); await size(960, 800); await moved('hub-zoom-key-narrower');
    await size(960, 800); await sleep(200); await read(part, [0.5]); await zoom(); await size(1200, 800); await moved('hub-zoom-key-wider');
    await size(820, 1180); await sleep(200); await read(part, [0.5]);
    await js(`(async () => { for (let i = 0; i < 3; i++) { scrollBy({ top: 40, behavior: 'instant' }); await new Promise(requestAnimationFrame); } })()`); await hold(part, [0.5]);
    await size(1180, 820); await moved('hub-two-columns-at-scroll-end');
    await size(844, 390); await sleep(200); await read(part, [0.5]);
    await js(`(async () => { for (let i = 0; i < 3; i++) { scrollBy({ top: 40, behavior: 'instant' }); await new Promise(requestAnimationFrame); } })()`); await hold(part, [0.5]);
    await size(390, 844); await moved('hub-turn-at-scroll-end');
    // The header's new height is stored at once, so undocking moves nothing below it.
    const foot = 'document.querySelector("footer, .wrap > :last-child").getBoundingClientRect().top + scrollY';
    await size(390, 844); await sleep(200); await js(`scrollTo({ top: ${400 + 800 * part}, behavior: 'instant' })`); await sleep(60); await size(800, 844); await sleep(60);
    const before = await js(foot); await js(`scrollTo({ top: 0, behavior: 'instant' })`); await sleep(60);
    if (await js('document.body.classList.contains("scrolled")')) throw new Error('hub: undocking never happened');
    worst['hub-top-after-turn'].push(Math.round(await js(foot) - before)); await sleep(400);
  }
  for (const [name, all] of Object.entries(worst)) { const ok = all.length === 4 && all.every(d => Math.abs(d) <= (name === 'hub-top-after-turn' ? 1 : 60)); ok ? passed++ : failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  ${JSON.stringify({ moved: all })}`); }
}

// A lesson is long: were the browser's own correction off during a drag, the text would be thousands of pixels away.
async function probeLesson(cdp) {
  const js = async expression => { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const size = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await size(1200, 800); await cdp('Page.navigate', { url: pathToFileURL(join(ROOT, 'topics/quantum/phase-4-atoms-spin/index.html')).href });
  for (let i = 0; !await js('document.readyState === "complete" && !!document.querySelector("header.top .lang") && !document.body.classList.contains("hub")'); i++) { if (i > 300) throw new Error('lesson: loading never happened'); await sleep(10); }
  await js('document.fonts.ready.then(() => 1)');
  // Without this script the text moves too, by up to 79 px, as the title in the header wraps.
  const all = { 'lesson-drag-narrower': [], 'lesson-drag-wider': [], 'lesson-drag-after-scroll': [], 'lesson-scrolls-on': [] };
  const hold = async part => { await js(`(() => { const p = [...document.querySelectorAll('.wrap p')].filter(e => e.getClientRects().length && !e.closest('details, header, .rail, .page-toc')); window.held = p[Math.floor(${part} * p.length)]; scrollTo({ top: held.getBoundingClientRect().top + scrollY - 110, behavior: 'instant' }); })()`); await sleep(700); await js('window.heldAt = held.getBoundingClientRect().top, 0'); };
  const drag = async (from, to, name) => { const s = Math.sign(to - from) * 25; for (let w = from + s; w !== to + s; w += s) { await size(w, 800); await sleep(30); } await sleep(700); all[name].push(Math.round(await js('held.getBoundingClientRect().top - heldAt'))); };
  for (const part of [0.3, 0.5, 0.7]) {
    await size(1200, 800); await sleep(200); await hold(part); await drag(1200, 700, 'lesson-drag-narrower');
    await hold(part); await drag(700, 1200, 'lesson-drag-wider');
    await hold(part); await js(`(async () => { for (let i = 0; i < 3; i++) { scrollBy({ top: 5, behavior: 'instant' }); await new Promise(requestAnimationFrame); } heldAt = held.getBoundingClientRect().top; })()`); await drag(1200, 700, 'lesson-drag-after-scroll');
    // The header gets taller here, so there is something to put back; not while the page moves on by itself.
    await size(844, 390); await sleep(300); await hold(part);
    await js(`window.pushed = 0, window.realBy = window.realBy || window.scrollBy, window.scrollBy = function () { pushed++; return realBy.apply(window, arguments); }, scrollTo({ top: scrollY + 5, behavior: 'instant' }), new Promise(requestAnimationFrame).then(() => 0)`);
    await js(`window.turnedOnce = new Promise(done => addEventListener('resize', () => { let i = 0; pushed = 0; (function f() { scrollTo({ top: scrollY + 6, behavior: 'instant' }); if (++i < 45) requestAnimationFrame(f); else { window.scrollBy = realBy; done(pushed); } })(); }, { once: true })), 0`);
    await size(390, 844); all['lesson-scrolls-on'].push(await js('turnedOnce')); await sleep(300);
  }
  for (const [name, v] of Object.entries(all)) { const ok = v.length === 3 && v.every(d => Math.abs(d) <= (name === 'lesson-scrolls-on' ? 0 : 100)); ok ? passed++ : failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  ${JSON.stringify({ moved: v })}`); }
}

let close = () => chrome.kill();
try {
  const cdp = await connect();
  close = () => cdp('Browser.close');   // a clean end also ends its helper processes
  await cdp('Page.enable');
  for (const W of WIDTHS) await probe(cdp, W);
  await probeHub(cdp);
  await probeLesson(cdp);
} catch (e) { failed++; console.log(`FAIL ${e.message}`); }
close(); setTimeout(() => chrome.kill('SIGKILL'), 5000).unref(); await ended;
// The browser's helper processes may still be writing for a moment; a leftover temporary folder is no test failure.
try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.error(`left behind: ${profile}`); }
console.log(`header probe: ${passed} of ${CASES} passed, ${failed} failed`);
process.exit(failed || passed !== CASES ? 1 : 0);
