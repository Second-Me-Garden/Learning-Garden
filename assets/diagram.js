/* Learning Garden — shared diagram stepper.
 *
 * A diagram is a `.diagram` element containing one <svg data-diagram> whose
 * animated parts carry `data-step="N"` (an element may list several steps:
 * data-step="1 2"). Captions live in `data-captions` on the <svg> as a JSON
 * array, index = step. Step 0 shows the whole picture; steps 1..N highlight
 * the parts for that step and dim the rest.
 *
 * Controls (play / pause / step / reset) are injected automatically.
 * Keyboard: ← → to step, space to play/pause, when the diagram has focus.
 */
(function () {
  'use strict';

  function setup(frame) {
    const svg = frame.querySelector('svg[data-diagram]');
    if (!svg) return;
    // Phones: the SVG keeps a 720 px minimum inside a horizontal scroller (style.css);
    // each step scrolls its lit parts into view, and the edge classes drive the fades.
    const scroller = document.createElement('div');
    scroller.className = 'diagram-scroll';
    scroller.tabIndex = -1;   // the frame is the keyboard target; an overflowing scroller would otherwise become an unlabelled tab stop
    svg.parentNode.insertBefore(scroller, svg);
    scroller.appendChild(svg);
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function edges() {
      const room = scroller.scrollWidth - scroller.clientWidth;
      scroller.classList.toggle('can-left', room > 2 && scroller.scrollLeft > 2);
      scroller.classList.toggle('can-right', room > 2 && scroller.scrollLeft < room - 2);
    }
    function follow() {
      if (step === 0 || scroller.scrollWidth <= scroller.clientWidth + 2) return;
      const box = scroller.getBoundingClientRect();
      let l = Infinity, r = -Infinity;
      for (const el of parts) {
        if (!el.classList.contains('on')) continue;
        const b = el.getBoundingClientRect();
        if (!b.width && !b.height) continue;
        l = Math.min(l, b.left); r = Math.max(r, b.right);
      }
      if (!isFinite(l)) return;
      const w = scroller.clientWidth, x0 = l - box.left + scroller.scrollLeft, x1 = r - box.left + scroller.scrollLeft;
      const target = (x1 - x0 <= w) ? (x0 + x1) / 2 - w / 2 : x0 - 12;
      scroller.scrollTo({ left: Math.max(0, target), behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    scroller.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    const L = () => (window.LG ? window.LG.lang() : 'zh-CN');
    const T = (k) => (window.LG ? window.LG.t(k) : ({ play: '▶ 播放', pause: '❚❚ 暂停', prev: '← 上一步', next: '下一步 →', reset: '↺ 重置' })[k]);
    let captions = [];
    function loadCaptions() {
      try { captions = JSON.parse((L() === 'en' && svg.dataset.captionsEn) ? svg.dataset.captionsEn : (svg.dataset.captions || '[]')); } catch (_) { captions = []; }
    }
    loadCaptions();
    const parts = Array.from(svg.querySelectorAll('[data-step]'));
    const max = parts.reduce((m, el) => Math.max(m, ...el.dataset.step.split(/\s+/).map(Number)), 0);
    const interval = Number(svg.dataset.interval || 1600);
    let step = 0, timer = null;

    const caption = document.createElement('div');
    caption.className = 'caption';
    const controls = document.createElement('div');
    controls.className = 'controls';
    const mk = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); controls.appendChild(b); return b; };
    const playBtn = mk(T('play'), toggle);
    const prevBtn = mk(T('prev'), () => go(step - 1, true));
    const nextBtn = mk(T('next'), () => go(step + 1, true));
    const resetBtn = mk(T('reset'), () => go(0, true));
    document.addEventListener('lg-lang', () => { loadCaptions(); prevBtn.textContent = T('prev'); nextBtn.textContent = T('next'); resetBtn.textContent = T('reset'); playBtn.textContent = timer ? T('pause') : T('play'); render(); });
    const counter = document.createElement('span');
    counter.className = 'step';
    controls.appendChild(counter);
    frame.appendChild(caption);
    frame.appendChild(controls);
    frame.tabIndex = 0;
    frame.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { go(step + 1, true); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { go(step - 1, true); e.preventDefault(); }
      else if (e.key === ' ') { toggle(); e.preventDefault(); }
    });

    function render() {
      for (const el of parts) {
        const steps = el.dataset.step.split(/\s+/).map(Number);
        el.classList.remove('on', 'off');
        if (step === 0) continue;
        el.classList.add(steps.includes(step) ? 'on' : 'off');
      }
      caption.textContent = captions[step] || (step === 0 ? (captions[0] || '') : '');
      counter.textContent = step + ' / ' + max;
      follow(); edges();
    }
    function go(n, manual) {
      if (manual) pause();
      step = ((n % (max + 1)) + (max + 1)) % (max + 1);
      render();
    }
    function play() {
      if (timer) return;
      playBtn.textContent = T('pause');
      timer = setInterval(() => { if (step >= max) { pause(); return; } go(step + 1, false); }, interval);
      if (step >= max) go(0, false);
    }
    function pause() {
      if (timer) clearInterval(timer);
      timer = null;
      playBtn.textContent = T('play');
    }
    function toggle() { timer ? pause() : play(); }
    render();
  }

  // Header: at rest it scrolls away with the page. Once half of it has scrolled off, it
  // becomes fixed and morphs from where it is into the centred pill; scrolling back past
  // the same line morphs it out again into the bar at that same spot. A few px of
  // hysteresis stops flicker at the line. A spacer keeps the layout height meanwhile.
  function headerDock() {
    const header = document.querySelector('header.top');
    if (!header || document.querySelector('.top-spacer')) return;
    let SHOW = 60, HIDE = 48; const OUT_MS = 400, GAP = 6;
    const spacer = document.createElement('div'); spacer.className = 'top-spacer'; spacer.setAttribute('aria-hidden', 'true');
    header.parentNode.insertBefore(spacer, header);
    let on = false, leaving = null;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The room the header takes in the page: down to what follows it, less that element's own top margin, which
    // stays. (Header height plus margin would count a collapsed margin twice, as on the hub.)
    function follower() {
      let next = header.nextElementSibling;
      while (next && (next.classList.contains('rail') || !next.getClientRects().length)) next = next.nextElementSibling;
      return next;
    }
    function room() {
      const next = follower();
      if (!next) return header.offsetHeight;
      return next.getBoundingClientRect().top - parseFloat(getComputedStyle(next).marginTop) - spacer.getBoundingClientRect().top;
    }
    // Records the resting header. The caller has the header in the page flow; "measuring" ends the size transitions,
    // which would otherwise be read halfway.
    function readRest() {
      const root = document.documentElement.style;
      document.body.classList.add('measuring');
      root.removeProperty('--rest-h');
      const h = header.offsetHeight, top = spacer.getBoundingClientRect().top + window.scrollY;
      root.setProperty('--top-h', room() + 'px');
      root.setProperty('--rest-h', h + 'px');
      SHOW = top + h / 2 + GAP; HIDE = top + h / 2 - GAP;
      document.body.classList.remove('measuring');
    }
    let width = window.innerWidth, known = 0;   // known: where this script last left or noted the scroll position
    // Returns how far the text being read moved with the header's new height. moving: leave that to the caller.
    function measure(moving) {
      width = window.innerWidth;
      // Half-way through the way out the header has no size worth reading, and the page would sit on the old one:
      // end it here, at rest.
      if (leaving) { clearTimeout(leaving); leaving = null; document.body.classList.remove('leaving'); }
      if (!on) { readRest(); return 0; }
      // Docked: put the header back for the reading, then dock it again without playing the way in.
      // The browser gives up its own scroll anchoring over this, so keep what is being read in place by hand.
      const next = follower(), root = document.documentElement, was = next && next.getBoundingClientRect().top, anchor = root.style.overflowAnchor;
      root.style.overflowAnchor = 'none';
      header.style.animation = 'none';
      document.body.classList.remove('scrolled');
      readRest();
      document.body.classList.add('scrolled', 'measuring');
      void header.offsetHeight;
      document.body.classList.remove('measuring');
      const moved = next ? next.getBoundingClientRect().top - was : 0;
      if (!moving && Math.abs(moved) > 0.5 && window.scrollY > 1) { window.scrollBy({ top: moved, behavior: 'instant' }); known = window.scrollY; }
      root.style.overflowAnchor = anchor;
      return moved;
    }
    function update() {
      const y = window.scrollY;
      if (!on && y > SHOW) {
        on = true;
        if (leaving) { clearTimeout(leaving); leaving = null; document.body.classList.remove('leaving'); }
        // morph in from wherever the bar actually is right now
        header.style.setProperty('--top-from', Math.min(header.getBoundingClientRect().top, 12) + 'px');
        // The spacer takes exactly the room the header leaves, so the page does not move
        // and a heading just jumped to stays clear of the pill. Measured now, because the title may have wrapped
        // since the page loaded, and set before the class, so no layout in between shifts the scroll position.
        readRest();
        header.style.animation = '';
        document.body.classList.add('scrolled');
      } else if (on && y < HIDE) {
        on = false;
        // hand the header back to the page flow at once; the out-morph starts from where the
        // pill is (relative to the header's own slot) and rides up with the page
        const dy = header.getBoundingClientRect().top - spacer.getBoundingClientRect().top;
        header.style.setProperty('--dy', dy + 'px');
        header.style.animation = '';
        document.body.classList.remove('scrolled');
        if (!reduce) {
          document.body.classList.add('leaving');
          if (leaving) clearTimeout(leaving);
          leaving = setTimeout(() => { leaving = null; document.body.classList.remove('leaving'); }, OUT_MS);
        }
      }
    }
    function onScroll() { update(); }
    measure();
    // Only the width changes the header; a phone's address bar changes the height all the time.
    window.addEventListener('resize', () => {
      if (window.innerWidth === width) return;
      turned = performance.now();
      const y = window.scrollY, end = document.documentElement.scrollHeight - window.innerHeight;
      // Elsewhere than noted: the reader jumped in this very frame. Not so when a shorter page cut the position off: that
      // leaves it at the end, or near it when the page has grown again since, for a width can pass without an event.
      // (A script's jump to the end of a page that shrinks in this frame looks the same; no page here does that.)
      if (Math.abs(y - known) > 1 && !(y < known && y > end - window.innerHeight / 2)) keep([]);
      if (on && (scrolling() || turn)) { settle(); return; }
      measure();
      if (hub) hold();
    });

    // The width changed just after the reader scrolled or pressed a key. Moving the page now would stop a smooth scroll
    // half-way. So measure, wait, and put the text
    // back only if the page stood still, that is if the scrolling was over. A smooth scroll can start late after a key,
    // and pauses at the turn for some frames (3, measured), which are long on a busy machine: so count frames and time,
    // and allow a key's or the wheel's scroll its full length (230 ms, measured).
    const FRAMES = 6, STILL = 150, SMOOTH = 500;
    // On the hub the browser's own correction is off meanwhile. Other pages depend on it, at every step of a dragged window,
    // so there it stays on: it moves the page in the first frame or two, and that is neither the reader nor a scroll.
    let turn = null, turned = -1000, last = -1000, asked = -1000;   // when the page last scrolled, and when the reader last asked it to
    // Time alone will not do: on a slow phone the new layout alone takes longer. So count the frames drawn since, too.
    let busy = 0;
    function stir() { if (!busy) requestAnimationFrame(tick); busy = FRAMES; }
    function tick() { if (--busy) requestAnimationFrame(tick); }
    function scrolling() { const now = performance.now(); return busy > 0 || now - last < STILL || now - asked < SMOOTH; }
    function settle() {
      const root = document.documentElement, owed = turn && (!hub || Math.abs(window.scrollY - turn.y) <= 1) ? turn.owed : 0;
      if (hub) root.style.overflowAnchor = 'none';
      const mine = turn = { owed: owed + measure(true), y: window.scrollY };
      known = mine.y;   // cut off already, perhaps: its scroll event is still to come
      let from = performance.now(), frames = 0, drawn = 0;
      requestAnimationFrame(function wait() {
        if (turn !== mine) return;
        const now = performance.now();
        // The time at rest counts from there: a scroll may have ended in these two frames.
        if (!hub && ++drawn <= 2 && Math.abs(window.scrollY - mine.y) > 1) { mine.y = window.scrollY; from = now; frames = 0; }
        const still = Math.abs(window.scrollY - mine.y) <= 1;
        if (still && (++frames < FRAMES || now - from < STILL || now - asked < SMOOTH)) { requestAnimationFrame(wait); return; }
        turn = null;
        if (still && on) {
          if (places.length) hold();
          else if (Math.abs(mine.owed) > 0.5 && window.scrollY > 1) { window.scrollBy({ top: mine.owed, behavior: 'instant' }); known = window.scrollY; }
        }
        root.style.overflowAnchor = places.length ? 'none' : '';
      });
    }

    // Hub only: keep the place when the width changes (a phone turned round). Browsers do this themselves, but Chrome
    // gives up as soon as the padding or maximum width around the text changes, as a card's does on a phone, and the
    // cards' heights differ between the two layouts. Other pages leave it to the browser, as they always have.
    // At each scroll, note what is at the reading line and how far down it the line is; put that back afterwards.
    const hub = document.body.classList.contains('hub');
    const LINE = 100, BLOCKS = 'p,li,h1,h2,h3,h4,pre,tr,figcaption,summary,dt,dd,svg';
    let places = [], noting = null;
    // One of the two keeps the place, never both: the browser's correction, which can come before the resize event,
    // would look like the reader scrolling. While nothing is noted it is the browser's turn.
    function keep(list) { places = list; document.documentElement.style.overflowAnchor = list.length ? 'none' : ''; }
    function note() {
      const found = [];
      keep([]);
      known = window.scrollY;
      if (!on) return;   // at the top there is nothing to keep
      const area = header.parentElement.getBoundingClientRect();
      for (let y = LINE; y <= LINE + 200 && found.length < 3; y += 20) {
        // The middle first, then the left column: in two columns the middle is the gap between them.
        const el = [0.5, 0.25].map(x => document.elementFromPoint(area.left + area.width * x, y)).map(hit => hit && hit.closest(BLOCKS)).find(Boolean);
        if (!el || el.closest('header.top, .rail') || found.some(p => p.el === el)) continue;
        const b = el.getBoundingClientRect();
        found.push({ el, y, part: b.height ? (y - b.top) / b.height : 0 });
      }
      keep(found);
    }
    function restore() {
      const p = places.find(p => p.el.getClientRects().length);
      if (!p) return;
      const b = p.el.getBoundingClientRect(), off = b.top + p.part * b.height - p.y;
      if (Math.abs(off) > 1) window.scrollBy({ top: off, behavior: 'instant' });
      known = window.scrollY;
    }
    function hold() {
      if (!on) keep([]);   // back at the top since the last note
      if (!places.length) return;
      restore();
      requestAnimationFrame(() => { if (Math.abs(window.scrollY - known) <= 1) restore(); });   // once more, for text that settled late
    }
    window.addEventListener('scroll', () => {
      if (Math.abs(window.scrollY - known) <= 1 || window.innerWidth !== width) return;   // this script's own, or a new width's
      if (!hub && performance.now() - turned < 100) { known = window.scrollY; return; }   // the browser's correction, see settle
      last = performance.now();
      stir();
      if (hub) { update(); note(); }   // docked or not is settled first
    }, { passive: true });
    // The scroll event comes a frame later. Zooming (Ctrl with + or - or the wheel) changes the width and scrolls nothing.
    const KEYS = [' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'];
    for (const type of ['keydown', 'wheel', 'touchmove']) window.addEventListener(type, e => {
      if (type === 'keydown' ? !KEYS.includes(e.key) : e.ctrlKey) return;
      asked = performance.now();
      stir();
    }, { passive: true });
    // Something above grew or shrank by itself, such as the "continue" line on coming back from a lesson.
    if (hub && window.ResizeObserver) new ResizeObserver(() => {
      if (places.length && window.innerWidth === width && !turn && !scrolling()) restore();
    }).observe(document.body);
    // These can move the text without a scroll: the old place is void at once.
    if (hub) for (const type of ['click', 'lg-lang']) document.addEventListener(type, () => { keep([]); clearTimeout(noting); noting = setTimeout(note, 100); });
    // Docked, two frames later: the browser first settles the scroll position for the other language's text.
    document.addEventListener('lg-lang', () => { if (on) requestAnimationFrame(() => requestAnimationFrame(() => measure())); else measure(); });
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
  }
  function init() { document.querySelectorAll('.diagram').forEach(setup); headerDock(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  // Theme toggle (optional button.theme in the header). Persists per browser.
  const KEY = 'lg-theme';
  // Saved theme is applied before first paint by assets/theme.js (loaded in <head>).
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button.theme');
    if (!b) return;
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch (_) {}
  });
})();
