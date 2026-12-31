/* Learning Garden — sticky left rail on lesson pages (≥1440px; see style.css).
 *
 * Built from the page's own markup, nothing invented:
 *   form.quiz[data-quiz="<topic>/phase-<n>"]   required; gives topic + phase number
 *     (or "<topic>/practical-<n>" on a practical stage: a second track, numbered from 1)
 *   .meta  "Phase N / T · …"                    total phase count, shown verbatim
 *     (a practical stage writes "实战 N / T" and "Practical N / T")
 *   header.top a.crumb[href]                    topic link + name
 *   h1                                          this page's title (first text node)
 *   h2[id]                                      section list (ids assigned if missing)
 *   nav.pn a                                    prev/next phase links (file:// fallback)
 * Below 1480 px the rail is hidden and its section list is a fold (details.page-toc) above the first h2.
 * Phase titles come from the topic page (../index.html) when served over http(s);
 * under file:// fetch is blocked, so plots show number + state only.
 * States use the same localStorage rule as progress.js (lg-quiz:<id> full marks = done).
 */
(function () {
  'use strict';
  const T = (k) => (window.LG ? window.LG.t(k) : k);
  function build() {
  const quiz = document.querySelector('form.quiz[data-quiz]');
  if (!quiz) return;
  const m = /^(.+)\/(phase|practical)-(\d+)$/.exec(quiz.dataset.quiz || '');
  if (!m) return;
  const topic = m[1], kind = m[2], here = Number(m[3]);
  const cur0 = window.LG ? window.LG.lang() : 'zh-CN';
  // Lessons are "Phase 0 … T-1"; practical stages are a second track, "实战 1 … T" / "Practical 1 … T".
  const first = kind === 'phase' ? 0 : 1;
  const word = kind === 'phase' ? 'Phase' : (cur0 === 'en' ? 'Practical' : '实战');
  const meta = document.querySelector('.meta[lang="' + cur0 + '"]') || document.querySelector('.meta:not([lang])') || document.querySelector('.meta');
  const mt = meta && /(?:Phase|Practical|实战)\s+\d+\s*\/\s*(\d+)/.exec(meta.textContent);
  const total = mt ? Number(mt[1]) : 9;
  const last = first + total - 1;
  const crumb = document.querySelector('header.top a.crumb[href]');
  const h1 = document.querySelector('h1');
  const title = h1 ? (h1.childNodes[0] && h1.childNodes[0].textContent || h1.textContent).trim() : '';

  function done(id) {
    try {
      const v = JSON.parse(localStorage.getItem('lg-quiz:' + id) || 'null');
      return !!(v && v.total > 0 && v.ok === v.total);
    } catch (_) { return false; }
  }
  const states = [];   // indexed by phase or stage number
  let now = null;
  for (let i = first; i <= last; i++) {
    const d = done(topic + '/' + kind + '-' + i);
    states[i] = d ? 'done' : 'open';
    if (!d && now === null) now = i;
  }
  const doneCount = states.filter(s => s === 'done').length;

  // prev/next links from the page's own nav, usable under file://
  const links = {};
  document.querySelectorAll('nav.pn a[href]').forEach(a => {
    const pm = new RegExp('(?:^|/)' + kind + '-(\\d+)-').exec(a.getAttribute('href'));
    if (pm) links[Number(pm[1])] = a.getAttribute('href');
  });

  const aside = document.createElement('aside');
  aside.className = 'rail';
  aside.setAttribute('aria-label', T('nav'));
  const panel = document.createElement('div');
  panel.className = 'rail-panel';
  aside.appendChild(panel);

  // Breadcrumb that the page header merges into once it scrolls away.
  const headerEl = document.querySelector('header.top');
  const brand = headerEl && headerEl.querySelector('.brand[href]');
  const themeBtn = headerEl && headerEl.querySelector('button.theme');
  const rc = document.createElement('div'); rc.className = 'rail-crumb';
  if (brand) { const b = document.createElement('a'); b.className = 'rail-brand'; b.href = brand.getAttribute('href'); b.textContent = brand.textContent.trim(); rc.appendChild(b); }
  if (crumb) { const t = document.createElement('a'); t.className = 'rail-topic'; t.href = crumb.getAttribute('href'); t.textContent = crumb.textContent.trim(); rc.appendChild(t); }
  panel.appendChild(rc);
  // Language and theme controls live at the foot of the rail (shown while the header is docked).
  const tools = document.createElement('div'); tools.className = 'rail-tools';
  const langBtn = headerEl && headerEl.querySelector('button.lang');
  if (langBtn) { const b = langBtn.cloneNode(true); b.classList.add('rail-lang'); tools.appendChild(b); }
  if (themeBtn) { const b = themeBtn.cloneNode(true); b.classList.add('rail-theme'); tools.appendChild(b); }
  if (meta) {
    const p = document.createElement('p'); p.className = 'rail-meta'; p.textContent = meta.textContent.trim();
    panel.appendChild(p);
  }
  const ol = document.createElement('ol');
  ol.className = 'rail-plots';
  const items = [];
  for (let i = first; i <= last; i++) {
    const li = document.createElement('li');
    if (states[i] === 'done') li.classList.add('done');
    if (i === now) li.classList.add('now');
    const a = document.createElement(links[i] || i === here ? 'a' : 'span');
    if (i === here) { a.setAttribute('aria-current', 'page'); if (a.tagName === 'A') a.href = '#'; }
    else if (links[i]) a.href = links[i];
    const dot = document.createElement('span'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true');
    a.appendChild(dot);
    const label = document.createElement('span');
    label.textContent = word + ' ' + i + (i === here && title ? ' · ' + title : '');
    a.appendChild(label);
    const st = states[i] === 'done' ? T('done') : i === now ? T('now') : T('ahead');
    a.setAttribute('aria-label', word + ' ' + i + (cur0 === 'en' ? ', ' : '，') + st);
    li.appendChild(a); ol.appendChild(li); items[i] = { li, label, i };
  }
  panel.appendChild(ol);
  const count = document.createElement('p'); count.className = 'rail-count';
  count.textContent = T('done') + ' ' + doneCount + ' / ' + total;
  panel.appendChild(count);

  // sections
  const cur = window.LG ? window.LG.lang() : 'zh-CN';
  const h2s = Array.from(document.querySelectorAll('h2')).filter(h => { const l = h.closest('[lang]'); return !l || l === document.documentElement || l.getAttribute('lang') === cur; });
  if (h2s.length) {
    const nav = document.createElement('nav'); nav.setAttribute('aria-label', T('sections'));
    const toc = document.createElement('ol'); toc.className = 'rail-toc';
    const used = new Set();
    h2s.forEach((h, idx) => {
      if (!h.id) { let id = 's' + (idx + 1); while (used.has(id) || document.getElementById(id)) id += 'x'; h.id = id; }
      used.add(h.id);
      const li = document.createElement('li'); const a = document.createElement('a');
      a.href = '#' + h.id; a.textContent = h.textContent.split(/：|: /)[0].trim();
      if (/^(自测|Quiz|Self-check)/.test(a.textContent) && states[here] === 'done') a.textContent += ' · ' + T('done');
      li.appendChild(a); toc.appendChild(li);
    });
    nav.appendChild(toc); panel.appendChild(nav);
    // The same list as a fold above the first section, for widths without the rail.
    const fold = document.createElement('details'); fold.className = 'page-toc';
    const sum = document.createElement('summary'); sum.textContent = T('sections'); fold.appendChild(sum);
    const foldNav = nav.cloneNode(true); foldNav.firstChild.className = ''; fold.appendChild(foldNav);
    // Close before the browser jumps, or the closing fold would move the target.
    foldNav.addEventListener('click', e => { if (e.target.closest('a')) fold.open = false; });
    const h0 = document.querySelector('h2'); h0.parentNode.insertBefore(fold, h0);
  }
  if (tools.childNodes.length) panel.appendChild(tools);
  // Current section: the last heading that has risen into the reading band, the top quarter of the window
  // (Founder 2026-11-04: a heading a quarter of the way down the page is the section being read, so the rail
  // switches to it then, not only when it reaches the top edge). Position based, so a page that loads or
  // scrolls into the middle of a section still marks it; an intersection observer only saw headings while
  // they crossed the viewport. Rebuilt with the rail on a language switch.
  if (h2s.length) {
    const links = Array.from(panel.querySelectorAll('.rail-toc a'));
    let ticking = false, last = -2;
    const markCurrent = () => {
      ticking = false;
      const vh = document.documentElement.clientHeight;
      const band = vh * 0.25;
      let idx = -1;
      for (let i = 0; i < h2s.length; i++) {
        const r = h2s[i].getBoundingClientRect();
        if (!r.height) continue;   // a hidden heading reports top 0 and would count as in the band
        if (r.top <= band) idx = i; else break;
      }
      // A rail click (or a hash on load) lands the heading at the top edge; while that heading is still in the
      // band it is the section being read, even when a short section lets the next heading into the band too.
      const t = location.hash ? h2s.findIndex(h => '#' + h.id === location.hash) : -1;
      const tt = t >= 0 ? h2s[t].getBoundingClientRect().top : NaN;
      if (tt >= -4 && tt <= band) idx = t;
      const atBottom = window.scrollY > 0 && vh + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (atBottom) {   // at the bottom a short last section is being read although its heading sits below the band; a rail click on a heading still on screen wins, a hash whose heading has left the window above does not
        idx = (tt >= -4 && tt < vh) ? t : h2s.length - 1;
      }
      if (idx === last) return;
      last = idx;
      links.forEach((a, i) => { if (i === idx) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    };
    const onScroll = () => { if (!ticking) { ticking = true; setTimeout(markCurrent, 16); } };   // a timer, not rAF: same cadence for readers, and it runs in headless checks
    if (window.__lgRailSpy) { window.removeEventListener('scroll', window.__lgRailSpy); window.removeEventListener('resize', window.__lgRailSpy); }
    window.__lgRailSpy = onScroll;
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    markCurrent();
  }

  const header = headerEl;
  (header ? header.parentNode : document.body).insertBefore(aside, header ? header.nextSibling : document.body.firstChild);
  document.body.classList.add('lesson');

  // body.scrolled (header docked) is set by the shared sentinel in diagram.js.

  // phase titles from the topic page, only when served over http(s)
  if (/^https?:$/.test(location.protocol) && crumb) {
    fetch(crumb.getAttribute('href')).then(r => r.ok ? r.text() : '').then(html => {
      if (!html) return;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('.phases li[data-phase]').forEach(li => {
        const pm = new RegExp('/' + kind + '-(\\d+)$').exec(li.dataset.phase || '');
        const a = li.querySelector('.t a[href]');
        if (!pm || !a) return;
        const i = Number(pm[1]); const it = items[i]; if (!it) return;
        it.label.textContent = word + ' ' + i + ' · ' + a.textContent.trim();
        const el = it.li.firstChild;
        if (i !== here && el.tagName !== 'A') {
          const link = document.createElement('a'); link.href = new URL(a.getAttribute('href'), new URL(crumb.getAttribute('href'), location.href)).href;
          while (el.firstChild) link.appendChild(el.firstChild);
          for (const at of el.attributes) link.setAttribute(at.name, at.value);
          it.li.replaceChild(link, el);
        }
      });
    }).catch(() => {});
  }
  }
  build();
  document.addEventListener('lg-lang', () => {
    document.querySelectorAll('aside.rail, details.page-toc').forEach(el => el.remove());
    document.body.classList.remove('lesson');
    build();
  });
})();

/* Remember the lesson last opened (lg-last), for the hub's "continue learning" line (assets/continue.js).
 * Only this browser knows; nothing is sent anywhere. */
(function () {
  'use strict';
  const m = /\/(topics\/[a-z0-9-]+\/[a-z0-9-]+)\/(?:index\.html)?$/.exec(location.pathname);
  if (!m) return;
  function title(l) {
    const el = document.querySelector('header.top .crumb.current[lang="' + l + '"]') || document.querySelector('header.top .crumb.current');
    return el ? el.textContent.trim() : '';
  }
  function save() {
    try {
      localStorage.setItem('lg-last', JSON.stringify({ href: m[1] + '/index.html', title: { 'zh-CN': title('zh-CN'), en: title('en') }, at: Date.now() }));
    } catch (_) {}
  }
  save();
  // The Back button can restore this page without running the script again.
  window.addEventListener('pageshow', e => { if (e.persisted) save(); });
})();
