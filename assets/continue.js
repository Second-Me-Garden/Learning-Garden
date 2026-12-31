/* Learning Garden — the hub's "continue learning" line.
 *
 * Markup: <p class="continue" id="continue" hidden></p>  (hidden until there is something to continue)
 *
 * The lesson is the one last opened in this browser (lg-last, written by rail.js). A browser with quiz
 * scores from before lg-last existed falls back to the lesson whose quiz was answered last. A saved value
 * that is broken, or that does not name a published topic's page, is ignored.
 */
(function () {
  'use strict';
  const T = { 'zh-CN': '继续学习', en: 'Continue learning' };
  const PAGE = /^topics\/([a-z0-9-]+)\/[a-z0-9-]+\/index\.html$/;
  function lang() { return (window.LG && window.LG.lang()) || 'zh-CN'; }
  function pick(o) { return (o && (o[lang()] || o['zh-CN'])) || ''; }
  function read(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { return null; } }
  function topicOf(href) {
    const m = typeof href === 'string' && PAGE.exec(href);
    const map = window.LG_TOPICS;
    return (m && map && map.topics.find(t => t.id === m[1] && t.status === 'ready')) || null;
  }
  function text(v) { return typeof v === 'string' ? v : ''; }
  function last() {
    const v = read('lg-last');
    if (v && topicOf(v.href)) {
      const title = v.title && typeof v.title === 'object' ? text(pick(v.title)) : '';
      if (title) return { href: v.href, title: title };
    }
    let best = null;
    document.querySelectorAll('circle.plot[data-phase][data-href]').forEach(p => {
      const q = read('lg-quiz:' + p.dataset.phase);
      const at = q && Number(q.at);
      if (at > 0 && (!best || at > best.at) && topicOf(p.dataset.href)) best = { at: at, href: p.dataset.href, title: p.dataset.title };
    });
    return best;
  }
  function render() {
    const el = document.getElementById('continue'); if (!el) return;
    const v = last();
    el.textContent = ''; el.hidden = !v;
    if (!v) return;
    const label = document.createElement('span'); label.className = 'label'; label.textContent = T[lang()];
    const a = document.createElement('a'); a.href = v.href; a.textContent = pick(topicOf(v.href).title) + ' · ' + v.title;
    el.append(label, a);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
  document.addEventListener('lg-lang', render);
  // Coming back with the browser's Back button restores the old page: read the saved lesson again.
  window.addEventListener('pageshow', e => { if (e.persisted) render(); });
})();
