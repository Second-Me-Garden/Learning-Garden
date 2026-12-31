#!/usr/bin/env node
// Learning Garden site check: no deps. Fails (exit 1) on any broken local link or asset, a page whose path
// matches no registered page type, any resource loaded from another host, a lesson or practical page that
// breaks its skeleton (diagrams with paired captions, required sections, learning devices), and any page,
// quiz key or setup key from the baseline (docs/authoring/SITE_BASELINE.txt) that has gone missing or is not yet
// listed, broken progress wiring (a quiz key on two pages, a data-phase id with no quiz), and a topic map
// (assets/topics.js) that disagrees with the pages or with the hub's category sections and cards.
//   node scripts/check-site.mjs                    check the site
//   node scripts/check-site.mjs --write-baseline   list new pages and keys in the baseline (review the diff)
//     ... --write-baseline --allow-removals        also drop lines whose page or key was removed on purpose
// The page rules live in checkPage() so scripts/check-site.test.mjs can feed it known-bad pages.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = path.join(root, 'docs', 'authoring', 'SITE_BASELINE.txt');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'docs' || e.name === 'tmp') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

// Page types, by path relative to the repo root (forward slashes). A page that matches none fails: a new
// kind of page needs its own entry here and its own rules, never a silent pass (PRD-001 RQ-08).
export const PAGE_TYPES = [
  ['hub', /^index\.html$/],
  ['topic', /^topics\/[a-z0-9-]+\/index\.html$/],
  ['lab-setup', /^topics\/[a-z0-9-]+\/lab-setup\/index\.html$/],
  ['phase', /^topics\/[a-z0-9-]+\/phase-\d+-[a-z0-9-]+\/index\.html$/],
  ['practical', /^topics\/[a-z0-9-]+\/practical-\d+-[a-z0-9-]+\/index\.html$/],
];
export function pageType(rel) {
  for (const [name, re] of PAGE_TYPES) if (re.test(rel)) return name;
  return null;
}

// Nothing may be loaded from another host (PRD-001 AC-10). Reading links (<a href>, and <link rel> values
// that load nothing, such as canonical) are fine; anything the browser fetches on its own is not: scripts,
// stylesheets, fonts, images, media, frames, a <base> that moves every relative URL, CSS url(), image-set()
// and @import, and script calls aimed at an absolute URL (fetch, import, importScripts, XMLHttpRequest,
// EventSource, WebSocket, Worker, Audio, Image, .src =, sendBeacon, serviceWorker.register).
// `kind` is 'html' (tags, inline CSS, <script> bodies; <pre> and <code> samples are skipped), 'css' or 'js'.
const REMOTE = String.raw`(?:(?:https?|wss?):)?//`;
const isRemote = v => new RegExp(`^\\s*${REMOTE}`, 'i').test(v);
const LOADING_TAGS = new Set(['script', 'link', 'img', 'audio', 'video', 'source', 'track', 'iframe', 'embed', 'object', 'input', 'image', 'use', 'base', 'frame']);
const URL_ATTRS = new Set(['src', 'href', 'data', 'poster', 'xlink:href', 'background']);
const NON_LOADING_REL = /^(canonical|alternate|author|license|help|me|bookmark|external|nofollow|noopener|noreferrer|next|prev|search|tag)(\s|$)/i;

function cssLoads(text, found) {
  for (const m of text.matchAll(new RegExp(`url\\(\\s*["']?(${REMOTE}[^"')\\s]*)`, 'gi'))) found.push(`url(${m[1]})`);
  for (const m of text.matchAll(new RegExp(`@import\\s+(?:url\\()?\\s*["']?(${REMOTE}[^"')\\s;]*)`, 'gi'))) found.push(`@import ${m[1]}`);
  for (const m of text.matchAll(new RegExp(`image-set\\(([^)]*)\\)`, 'gi'))) {
    for (const u of m[1].matchAll(new RegExp(`["'](${REMOTE}[^"']*)`, 'gi'))) found.push(`image-set(${u[1]})`);
  }
}
function jsLoads(text, found) {
  const Q = `["'\\x60]`, U = `(${REMOTE}[^"'\\x60]*)`;
  const pats = [
    [`\\b(fetch|import|importScripts|register|sendBeacon|new\\s+(?:EventSource|WebSocket|Worker|SharedWorker|Audio|Image))\\s*\\(\\s*${Q}${U}`, m => `${m[1].replace(/\s+/g, ' ')}(${m[2]})`],
    [`\\.open\\s*\\(\\s*["'][A-Za-z]+["']\\s*,\\s*${Q}${U}`, m => `XMLHttpRequest.open(${m[1]})`],
    [`\\bimport\\s+(?:[\\w*{}\\s,$]+\\s+from\\s+)?${Q}${U}`, m => `import ${m[1]}`],
    [`\\.src\\s*=\\s*${Q}${U}`, m => `.src = ${m[1]}`],
  ];
  for (const [re, label] of pats) for (const m of text.matchAll(new RegExp(re, 'g'))) found.push(label(m));
}
export function externalLoads(text, kind = 'html') {
  const found = [];
  if (kind === 'css') { cssLoads(text, found); return found; }
  if (kind === 'js') { jsLoads(text, found); return found; }
  const html = text.replace(/<(pre|code)\b[\s\S]*?<\/\1>/gi, '');
  for (const t of html.matchAll(/<([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const name = t[1].toLowerCase();
    const attrs = {};
    for (const a of t[2].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4];
    if (attrs.style) cssLoads(attrs.style, found);
    if (!LOADING_TAGS.has(name)) continue;
    if (name === 'link' && attrs.rel && NON_LOADING_REL.test(attrs.rel.trim())) continue;
    for (const [k, v] of Object.entries(attrs)) {
      if (URL_ATTRS.has(k) && isRemote(v)) found.push(`<${name}> ${v.trim()}`);
      if (k === 'srcset' || k === 'imagesrcset') for (const c of v.split(',')) if (isRemote(c)) found.push(`<${name}> ${c.trim().split(/\s+/)[0]}`);
    }
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) cssLoads(m[1], found);
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) jsLoads(m[1], found);
  return found;
}

// Hebrew text (contract: Hebrew text; PRD-001 RQ-05, AC-06). Hebrew sits only in a leaf <span>, <p> or <div>
// carrying lang="he" and dir="rtl", and that element holds nothing but Hebrew: digits, Latin and brackets inside
// it would be reordered. Anywhere else, attributes, scripts and styles included, a Hebrew character is a mistake.
const HEBREW = /[\u0590-\u05FF\uFB1D-\uFB4F]/;
const NAMED = { nbsp: '\u00A0', ensp: ' ', emsp: ' ', thinsp: ' ', hairsp: ' ', zwnj: '\u200C', zwj: '\u200D', lrm: '\u200E', rlm: '\u200F', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026' };
const codePoint = (m, n) => n <= 0x10FFFF ? String.fromCodePoint(n) : m;
const decodeRefs = s => s
  .replace(/&#(?:x([0-9a-f]+)|(\d+));?/gi, (m, h, d) => codePoint(m, h ? parseInt(h, 16) : Number(d)))
  .replace(/&([a-z]+);/g, (m, n) => NAMED[n] ?? m);
const decodeEscapes = s => s
  .replace(/\\u(?:\{([0-9a-f]+)\}|([0-9a-f]{4}))/gi, (m, a, b) => codePoint(m, parseInt(a || b, 16)))        // JavaScript
  .replace(/\\0{0,2}(0?5[9a-f][0-9a-f]|fb[1-4][0-9a-f])(?![0-9a-f])/gi, (m, h) => codePoint(m, parseInt(h, 16)));    // CSS
// Splits a page into its markup (comments dropped, script and style elements emptied) and their contents, in one
// pass from the left as a browser reads it: "<!--" or an apostrophe inside a script must not hide what follows.
export function splitPage(html) {
  const code = [];
  const markup = html.replace(/<!--(?:-?>|[\s\S]*?--!?>)|<(?:title\b[^>]*>[\s\S]*?<\/title|textarea\b[^>]*>[\s\S]*?<\/textarea)\s*>|(<(script|style)\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/\2\s*>)|<[a-z](?:[^>"']|"[^"]*"|'[^']*')*>/gi, (m, open, tag, body, close) => {
    if (!open) return m.startsWith('<!--') ? '' : m;   // a title or an ordinary tag stays: "<!--" in it is text
    code.push([tag.toLowerCase(), body]);
    return open + close;
  });
  return { markup, code };
}
function attributes(src) {
  const out = {};
  for (const m of src.matchAll(/([^\s=>"'\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const k = m[1].toLowerCase();
    if (!(k in out)) out[k] = m[2] ?? m[3] ?? m[4] ?? '';   // the first of two equal attributes wins, as in a browser
  }
  return out;
}
export function hebrewProblems(rel, html) {
  const out = [];
  const { markup, code } = splitPage(html), text = decodeRefs(markup);
  for (const [tag, body] of code) {
    if (HEBREW.test(decodeEscapes(body))) out.push(`${rel}: Hebrew outside a lang="he" element: in a <${tag}>`);
    if (tag === 'style' && /(^|[^\w-])(direction|unicode-bidi)\s*:/i.test(body.replace(/\/\*[\s\S]*?\*\//g, ''))) out.push(`${rel}: text direction set in a <style>`);
  }
  let rest = '', at = 0;
  for (const m of text.matchAll(/<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    if (m.index < at) continue;   // inside a Hebrew element already read
    const a = attributes(m[2]), tag = m[1].toLowerCase(), he = (a.lang || '').toLowerCase() === 'he', dir = (a.dir || '').toLowerCase();
    if (he && dir !== 'rtl') out.push(`${rel}: lang="he" without dir="rtl": ${m[0]}`);
    if (!he && 'dir' in a && dir !== 'ltr') out.push(`${rel}: dir="${dir}" outside a lang="he" element: ${m[0]}`);
    if (/(^|[;\s])(direction|unicode-bidi)\s*:/i.test((a.style || '').replace(/\/\*[\s\S]*?\*\//g, ''))) out.push(`${rel}: text direction set in a style attribute: ${m[0]}`);
    if ('data-study' in a && !/^(zh-CN|en)$/.test(a.lang || '')) out.push(`${rel}: data-study needs lang="zh-CN" or lang="en": ${m[0]}`);
    if (!he) continue;
    if (!/^(span|p|div)$/.test(tag)) out.push(`${rel}: lang="he" belongs on a span, p or div, not <${tag}>`);
    if (HEBREW.test(m[2])) out.push(`${rel}: Hebrew inside an attribute: ${m[0]}`);
    const from = m.index + m[0].length, body = text.slice(from, text.indexOf('<', from) < 0 ? text.length : text.indexOf('<', from));
    const end = from + body.length;
    if (!new RegExp(`^</${tag}\\s*>`, 'i').test(text.slice(end))) out.push(`${rel}: lang="he" element must be a leaf: ${text.slice(m.index, m.index + 80)}`);
    const bad = body.replace(/[\u0590-\u05FF\uFB1D-\uFB4F\u034F\u200C-\u200F\u25CC\u2013\u2014\u2026\s.,:;?!]/g, '');
    if (bad) out.push(`${rel}: lang="he" element holds "${bad.slice(0, 20)}" (only Hebrew belongs there)`);
    rest += text.slice(at, m.index); at = end;
  }
  rest += text.slice(at);
  const stray = HEBREW.exec(rest);
  if (stray) out.push(`${rel}: Hebrew outside a lang="he" element: "${rest.slice(Math.max(0, stray.index - 20), stray.index + 20).replace(/\s+/g, ' ')}"`);
  return out;
}

// Quoted Bible translations (PRD-001 RQ-10, RQ-11, RQ-17; contract: Bible quotations). One element per verse, naming
// its edition and verse, so the site-wide limits can be counted. Every showing counts, repeats included: stricter
// than the licences need, never looser.
export const EDITIONS = {
  ESV: { lang: 'en', limit: 500, warn: 400, bookShare: 0.5, notice: /Crossway/ },
  NASB1995: { lang: 'en', limit: 1000, warn: 900, bookShare: 1, notice: /Lockman/ },
  CUV1919: { lang: 'zh-CN' },   // public domain: no limit, no notice
};
// Verses and chapters per book, English numbering. A quotation from a book that is not here fails until it is added.
export const BOOKS = { Gen: { verses: 1533, chapters: 50 }, Ps: { verses: 2461, chapters: 150 } };
const LONGEST_CHAPTER = 176;   // Psalm 119
const TAGS = /<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
// Where the element whose opening tag starts at `at` ends (nested elements of the same name included).
function elementEnd(html, at, tag) {
  let depth = 0;
  for (const m of html.slice(at).matchAll(TAGS)) {
    if (m[2].toLowerCase() !== tag.toLowerCase()) continue;
    depth += m[1] ? -1 : 1;
    if (!depth) return at + m.index + m[0].length;
  }
  return html.length;
}
// The markup without what a reader of one language never sees: the other language, templates and the like, and
// elements hidden by attribute or inline style.
function visibleMarkup(html, otherLang) {
  let out = '', at = 0;
  for (const m of html.matchAll(TAGS)) {
    if (m.index < at || m[1]) continue;
    const a = attributes(m[3]);
    const other = (a.lang || '').toLowerCase() === otherLang.toLowerCase() && !('data-study' in a) && m[2].toLowerCase() !== 'html';
    if (!other && !/^(template|title|textarea|noscript|iframe)$/i.test(m[2]) && !(/^dialog$/i.test(m[2]) && !('open' in a)) && !('hidden' in a) && !/display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style || '')) continue;
    out += html.slice(at, m.index);
    // A closing slash ends SVG elements only; HTML ignores it.
    at = /^(input|img|br|hr|link|meta|wbr)$/i.test(m[2]) || (m[3].endsWith('/') && /^(path|circle|ellipse|rect|line|polyline|polygon|use|image|stop|g)$/i.test(m[2])) ? m.index + m[0].length : elementEnd(html, m.index, m[2]);
  }
  return out + html.slice(at);
}
export function quotationProblems(pagesHtml) {
  const problems = [], warnings = [], total = {}, books = {};
  for (const [rel, raw] of pagesHtml) {
    const html = splitPage(raw).markup, used = new Set(), notices = { 'zh-CN': {}, en: {} };
    for (const [mode, other] of [['zh-CN', 'en'], ['en', 'zh-CN']]) {
      const seen = visibleMarkup(html, other);
      for (const m of seen.matchAll(TAGS)) {
        const name = m[1] ? undefined : attributes(m[3])['data-notice'];
        if (name !== undefined) notices[mode][name] = (notices[mode][name] || '') + seen.slice(m.index, elementEnd(seen, m.index, m[2])).replace(TAGS, ' ');
      }
    }
    for (const m of html.matchAll(/<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
      const a = attributes(m[2]);
      if (!('data-study' in a) && !('data-edition' in a) && !('data-ref' in a)) continue;
      const name = a['data-edition'], ed = Object.hasOwn(EDITIONS, name ?? '') ? EDITIONS[name] : null, ref = /^([1-3]?[A-Z][a-z]+) (\d+):(\d+)$/.exec(a['data-ref'] || '');
      if (!('data-study' in a)) problems.push(`${rel}: a quoted verse needs data-study: ${m[0]}`);
      if (!ed) { problems.push(`${rel}: a quoted verse needs data-edition (${Object.keys(EDITIONS).join(', ')}): ${m[0]}`); continue; }
      if (a.lang !== ed.lang) problems.push(`${rel}: ${name} text needs lang="${ed.lang}": ${m[0]}`);
      if (!ref) { problems.push(`${rel}: a quoted verse needs data-ref naming one verse, like "Gen 1:1": ${m[0]}`); continue; }
      const book = Object.hasOwn(BOOKS, ref[1]) ? BOOKS[ref[1]] : null;
      if (!book) { problems.push(`${rel}: ${ref[1]} is not in BOOKS yet`); continue; }
      if (+ref[2] < 1 || +ref[2] > book.chapters || +ref[3] < 1 || +ref[3] > LONGEST_CHAPTER) problems.push(`${rel}: no such verse: ${ref[0]}`);
      if (!ed.limit) continue;
      used.add(name);
      total[name] = (total[name] || 0) + 1;
      ((books[name] ??= {})[ref[1]] ??= new Set()).add(`${ref[2]}:${ref[3]}`);
    }
    for (const name of used) for (const mode of ['zh-CN', 'en']) if (!EDITIONS[name].notice.test(notices[mode][name] || '')) problems.push(`${rel}: quotes the ${name} without its notice in ${mode} (data-notice="${name}")`);
  }
  for (const [name, n] of Object.entries(total)) {
    const ed = EDITIONS[name];
    if (n > ed.limit) problems.push(`${name}: ${n} verses quoted, the limit is ${ed.limit}`);
    else if (n >= ed.warn) warnings.push(`${name}: ${n} of ${ed.limit} verses used; tell the Founder`);
    for (const [book, set] of Object.entries(books[name] || {})) {
      const max = BOOKS[book].verses * ed.bookShare;
      if (ed.bookShare < 1 ? set.size > max : set.size >= max) problems.push(`${name}: ${set.size} verses of ${book}, more than its terms allow`);
    }
  }
  return { problems, warnings, total };
}

// The rules for one page. `rel` uses forward slashes; `exists(target)` resolves a local href or src
// against the page and says whether the file is there.
export function checkPage(rel, html, exists) {
  const problems = [];
  const type = pageType(rel);
  if (!type) problems.push(`${rel}: unknown page type (register it in PAGE_TYPES with its own rules)`);
  for (const ext of externalLoads(html)) problems.push(`${rel}: loads from another host: ${ext}`);
  problems.push(...hebrewProblems(rel, html));

  // local links and assets
  for (const m of html.matchAll(/\b(?:href|src)="([^"#?]+)[^"]*"/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|data:|javascript:|\/\/)/.test(target)) continue;
    if (!exists(target)) problems.push(`${rel}: missing ${target}`);
  }

  if (!/<script src="[./]*assets\/theme\.js"><\/script>\s*(<script src="[./]*assets\/lang\.js"><\/script>\s*)?<\/head>/.test(html)) problems.push(`${rel}: assets/theme.js not loaded in <head>`);
  if (!/<script src="[./]*assets\/lang\.js"><\/script>/.test(html)) problems.push(`${rel}: assets/lang.js not loaded`);
  if (!/<button class="lang"/.test(html)) problems.push(`${rel}: language button missing`);
  if (!/<meta name="google" content="notranslate">/.test(html)) problems.push(`${rel}: notranslate meta missing`);
  if (!/<link rel="icon" href="[./]*assets\/brand\/favicon\.svg"/.test(html)) problems.push(`${rel}: favicon link missing`);

  // phase pages
  if (type === 'phase' || type === 'lab-setup') {
    const diagrams = html.match(/<svg[^>]*\bdata-diagram\b/g) || [];
    if (diagrams.length < 1) problems.push(`${rel}: no svg[data-diagram]`);
    for (const d of html.matchAll(/<svg[^>]*\bdata-diagram\b[^>]*>/g)) {
      if (!/data-captions=/.test(d[0])) problems.push(`${rel}: diagram without data-captions`);
    }
    if (!/assets\/diagram\.js/.test(html)) problems.push(`${rel}: diagram.js not loaded`);
    if (!/assets\/rail\.js/.test(html)) problems.push(`${rel}: rail.js not loaded`);
    if (!/assets\/code\.js/.test(html)) problems.push(`${rel}: code.js not loaded`);
    if (/<form class="quiz"/.test(html) && !/assets\/quiz\.js/.test(html)) problems.push(`${rel}: quiz present but quiz.js not loaded`);
    // bilingual: a page that no longer carries the untranslated notice must be fully paired
    if (!/class="note untranslated"/.test(html)) {
      const en = (html.match(/lang="en"/g) || []).length, zh = (html.match(/lang="zh-CN"/g) || []).length;
      if (en < 20) problems.push(`${rel}: translated page has only ${en} lang="en" blocks`);
      if (Math.abs(en - zh) > Math.max(6, zh * 0.15)) problems.push(`${rel}: lang="en" (${en}) and lang="zh-CN" (${zh}) counts differ`);
      for (const d of html.matchAll(/<svg[^>]*\bdata-diagram\b[^>]*>/g)) {
        if (!/data-captions-en=/.test(d[0])) problems.push(`${rel}: diagram without data-captions-en`);
      }
    }
    for (const h of ['目标', '核心概念', '动画图解', '资料', '参考书目']) {
      if (!html.includes(h)) problems.push(`${rel}: section "${h}" missing`);
    }
    // Learning devices (contract: "Learning devices inside 核心概念"): a lesson that carries any of them
    // carries the full set — one crux before concept 1, at least one worked example, one recap before the
    // comparison table — and the containers carry no lang (their children are paired).
    const crux = (html.match(/<div class="crux"/g) || []).length;
    const worked = (html.match(/<div class="worked"/g) || []).length;
    const recap = (html.match(/<div class="recap"/g) || []).length;
    if (crux + worked + recap) {
      if (crux !== 1) problems.push(`${rel}: ${crux} div.crux (expected 1)`);
      if (worked < 1) problems.push(`${rel}: no div.worked`);
      if (recap !== 1) problems.push(`${rel}: ${recap} div.recap (expected 1)`);
      const iCrux = html.indexOf('<div class="crux"'), iC1 = html.search(/<h3 lang="zh-CN">1\./);
      if (crux === 1 && iC1 > 0 && iCrux > iC1) problems.push(`${rel}: div.crux must come before concept 1`);
      const iRecap = html.indexOf('<div class="recap"'), iCmp = html.indexOf('id="compare"');
      if (recap === 1 && iCmp > 0 && iRecap > iCmp) problems.push(`${rel}: div.recap must come before the comparison table`);
      for (const m of html.matchAll(/<div class="(crux|worked|recap)"[^>]*>/g)) {
        if (/\blang=/.test(m[0])) problems.push(`${rel}: div.${m[1]} must not carry lang (its children are paired)`);
      }
    }
    // Reading aids (contract: Reading aids). Optional per lesson; when present they follow the same container rule.
    for (const m of html.matchAll(/<div class="(plain|terms|wider)"[^>]*>/g)) {
      if (/\blang=/.test(m[0])) problems.push(`${rel}: div.${m[1]} must not carry lang (its children are paired)`);
    }
    const nPlain = (html.match(/<div class="plain"/g) || []).length;
    const nConcepts = (html.match(/<h3 lang="zh-CN">\d+\./g) || []).length;
    if (nPlain && nPlain !== nConcepts) problems.push(`${rel}: ${nPlain} div.plain for ${nConcepts} numbered concepts (one each, or none)`);
    for (const k of ['terms', 'wider']) {
      const n = (html.match(new RegExp(`<div class="${k}"`, 'g')) || []).length;
      if (n > 1) problems.push(`${rel}: ${n} div.${k} (at most 1)`);
    }
  }
  // Practical stages (contract: "Practical stage pages"): a second track of project pages. They are not
  // lessons, so the lesson rules above do not apply; these are the mechanical parts of their own skeleton.
  const practical = type === 'practical' && /\/practical-(\d+)-[^/]+\/index\.html$/.exec(rel);
  if (practical) {
    const n = practical[1];
    const diagrams = [...html.matchAll(/<svg[^>]*\bdata-diagram\b[^>]*>/g)];
    if (diagrams.length < 1) problems.push(`${rel}: no svg[data-diagram]`);
    for (const d of diagrams) {
      if (!/data-captions=/.test(d[0])) problems.push(`${rel}: diagram without data-captions`);
      if (!/data-captions-en=/.test(d[0])) problems.push(`${rel}: diagram without data-captions-en`);
    }
    for (const js of ['diagram', 'quiz', 'rail', 'code']) {
      if (!new RegExp(`assets/${js}\\.js`).test(html)) problems.push(`${rel}: ${js}.js not loaded`);
    }
    if (!new RegExp(`<form class="quiz" data-quiz="[a-z0-9-]+/practical-${n}"`).test(html)) problems.push(`${rel}: quiz key must end in /practical-${n}`);
    if (!html.includes(`实战 ${n} / `) || !html.includes(`Practical ${n} / `)) problems.push(`${rel}: p.meta must read "实战 ${n} / T" and "Practical ${n} / T"`);
    const en = (html.match(/lang="en"/g) || []).length, zh = (html.match(/lang="zh-CN"/g) || []).length;
    if (en < 20) problems.push(`${rel}: only ${en} lang="en" blocks`);
    if (Math.abs(en - zh) > Math.max(6, zh * 0.15)) problems.push(`${rel}: lang="en" (${en}) and lang="zh-CN" (${zh}) counts differ`);
    for (const h of ['任务', '交付物', '验收标准', '热身', '资料']) {
      if (!html.includes(h)) problems.push(`${rel}: section "${h}" missing`);
    }
    // A hint is one <details class="hint"> whose summary holds the paired label; the container carries no lang.
    for (const m of html.matchAll(/<details class="hint"[^>]*>\s*(<summary>[\s\S]*?<\/summary>)?/g)) {
      if (/\blang=/.test(m[0].split('>')[0])) problems.push(`${rel}: details.hint must not carry lang (its children are paired)`);
      if (!m[1] || !/lang="zh-CN"/.test(m[1]) || !/lang="en"/.test(m[1])) problems.push(`${rel}: details.hint needs a summary with a zh-CN and an en span`);
    }
  }
  // Circled numbers are banned everywhere (contract: Bilingual pairing).
  if (/[①-⑳]/.test(html)) problems.push(`${rel}: circled number glyph (U+2460–U+2473)`);
  // Source links are pinned to a tag or commit, never a moving branch (contract: Resources).
  // The one exception is this repository itself: a page and the lab files it links are published together.
  for (const m of html.matchAll(/href="(https:\/\/github\.com\/[^"]+?\/(?:blob|tree)\/(?:main|master)\/[^"]*)"/g)) {
    if (m[1].toLowerCase().startsWith('https://github.com/second-me-garden/learning-garden/')) continue;
    problems.push(`${rel}: GitHub source link on a moving branch, pin it to a tag or commit: ${m[1]}`);
  }

  // data-step values must be within captions length
  for (const d of html.matchAll(/<svg[^>]*data-captions='([^']*)'[\s\S]*?<\/svg>/g)) {
    let captions;
    try { captions = JSON.parse(d[1]); } catch { problems.push(`${rel}: data-captions is not valid JSON`); continue; }
    // Contract (Diagrams): no quote or apostrophe inside caption text, curly ones included.
    if (/[’‘]/.test(d[1]) || /data-captions-en='[^']*[’‘]/.test(d[0])) problems.push(`${rel}: apostrophe inside a captions attribute`);
    const steps = [...d[0].matchAll(/data-step="([^"]+)"/g)].flatMap(s => s[1].split(/\s+/).map(Number));
    const max = Math.max(0, ...steps);
    if (captions.length !== max + 1) problems.push(`${rel}: captions ${captions.length} != steps+1 (${max + 1})`);
    const en = /data-captions-en='([^']*)'/.exec(d[0]);
    if (en) {
      try { const ce = JSON.parse(en[1]); if (ce.length !== captions.length) problems.push(`${rel}: captions-en ${ce.length} != captions ${captions.length}`); }
      catch { problems.push(`${rel}: data-captions-en is not valid JSON`); }
    }
  }
  return problems;
}

// What must never silently disappear: every page address, every quiz key (lg-quiz:<key> progress) and every
// lab-setup key (lg-setup:<key>). The baseline lists them all. A line that disappears fails; so does a new
// page or key that is not yet listed, so every page is protected from the PR that adds it. Run
// --write-baseline to list additions; it refuses to drop lines unless --allow-removals is also given, so a
// rename cannot quietly erase other losses in the same PR (PRD-001 RQ-03, AC-01).
export function inventory(pagesHtml) {
  const lines = new Set();
  for (const [rel, html] of pagesHtml) {
    lines.add(`page ${rel}`);
    for (const m of html.matchAll(/\bdata-quiz="([^"]+)"/g)) lines.add(`quiz ${m[1]}`);
    for (const m of html.matchAll(/\bdata-setup="([^"]+)"/g)) lines.add(`setup ${m[1]}`);
  }
  return [...lines].sort();
}
const baselineLines = text => text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
export function missingFromBaseline(baselineText, current) {
  const have = new Set(current);
  return baselineLines(baselineText).filter(l => !have.has(l));
}
export function notInBaseline(baselineText, current) {
  const listed = new Set(baselineLines(baselineText));
  return current.filter(l => !listed.has(l));
}

// Progress wiring: a quiz key used on two pages would share one lg-quiz record, and a data-phase id (the
// topic maps and the hub track read lg-quiz:<id> through it) that matches no quiz key never turns green.
export function progressProblems(pagesHtml) {
  const out = [];
  const quizPages = new Map();
  for (const [rel, html] of pagesHtml) {
    for (const m of html.matchAll(/\bdata-quiz="([^"]+)"/g)) {
      if (quizPages.has(m[1]) && quizPages.get(m[1]) !== rel) out.push(`${rel}: quiz key ${m[1]} is also used on ${quizPages.get(m[1])}`);
      else quizPages.set(m[1], rel);
    }
  }
  for (const [rel, html] of pagesHtml) {
    for (const m of new Set([...html.matchAll(/\bdata-phase="([^"]+)"/g)].map(x => x[1]))) {
      if (!quizPages.has(m)) out.push(`${rel}: data-phase="${m}" matches no quiz key`);
    }
  }
  return out;
}

// The topic map (assets/topics.js) against the pages and the hub (PRD-001 RQ-01, RQ-02). A category groups
// topics on the hub and never appears in an address; every topic has one hub card, inside its category's
// section; a ready topic is linked, a planned one is not and has no page yet.
export function readTopicMap(text) {
  const box = { window: {} };
  vm.runInNewContext(text, box);
  return box.window.LG_TOPICS;
}
export function topicMapProblems(map, hub, pages) {
  const out = [], bad = m => out.push(`assets/topics.js: ${m}`);
  const both = o => !!(o && o['zh-CN'] && o.en);
  const have = new Set(pages);
  hub = hub.replace(/<!--[\s\S]*?-->/g, '');
  const cats = map.categories || [], topics = map.topics || [];
  const dup = xs => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))];
  if (!cats.length) bad('no categories');
  for (const c of cats) if (!both(c.title)) bad(`category ${c.id} needs a zh-CN and an en title`);
  for (const d of dup(cats.map(c => c.id))) bad(`category id ${d} is used twice`);
  for (const d of dup(topics.map(t => t.id))) bad(`topic id ${d} is used twice`);
  for (const d of dup(topics.map(t => t.key))) bad(`progress key ${d} is used twice`);
  // Hub sections: category id -> its cards (topic id -> card html).
  const sections = [...hub.matchAll(/<section class="category" data-category="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)]
    .map(m => ({ id: m[1], head: (/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(m[2]) || [])[1] || '', cards: [...m[2].matchAll(/<article class="topic-card[^"]*"[^>]*data-topic-id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map(c => ({ id: c[1], html: c[2] })) }));
  if (sections.map(s => s.id).join() !== cats.map(c => c.id).join()) out.push(`index.html: category sections (${sections.map(s => s.id).join(', ')}) do not match assets/topics.js (${cats.map(c => c.id).join(', ')})`);
  for (const s of sections) {
    const c = cats.find(x => x.id === s.id);
    if (c && both(c.title) && ['zh-CN', 'en'].some(l => !s.head.includes(`<span lang="${l}">${c.title[l]}</span>`))) out.push(`index.html: heading of section ${s.id} differs from its title in assets/topics.js`);
  }
  const inSections = sections.reduce((n, s) => n + s.cards.length, 0);
  const allCards = (hub.match(/<article class="topic-card/g) || []).length;
  if (inSections !== allCards) out.push(`index.html: ${allCards - inSections} topic card(s) outside a category section or without data-topic-id`);
  for (const s of sections) for (const c of s.cards) if (!topics.some(t => t.id === c.id)) out.push(`index.html: card ${c.id} is not in assets/topics.js`);
  for (const t of topics) {
    if (!cats.some(c => c.id === t.category)) bad(`topic ${t.id} has unknown category "${t.category}"`);
    if (!/^[a-z0-9]+$/.test(t.key || '')) bad(`topic ${t.id} needs a progress key`);
    if (t.path !== `topics/${t.id}/index.html`) bad(`topic ${t.id} has path ${t.path}, expected topics/${t.id}/index.html`);
    if (!both(t.title) || !both(t.line)) bad(`topic ${t.id} needs a zh-CN and an en title and line`);
    if (t.status !== 'ready' && t.status !== 'planned') bad(`topic ${t.id} has unknown status "${t.status}"`);
    if (t.status === 'ready' && !have.has(t.path)) bad(`topic ${t.id} is ready but ${t.path} does not exist`);
    if (t.status === 'planned' && have.has(t.path)) bad(`topic ${t.id} is planned but ${t.path} exists`);
    const cards = sections.flatMap(s => s.cards.filter(c => c.id === t.id).map(c => ({ ...c, cat: s.id })));
    if (cards.length !== 1) { out.push(`index.html: ${cards.length} cards for topic ${t.id} (expected 1)`); continue; }
    const card = cards[0];
    if (card.cat !== t.category) out.push(`index.html: card ${t.id} is under ${card.cat}, expected ${t.category}`);
    if (t.status === 'ready') {
      const h3 = (/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(card.html) || [])[1] || '';
      if (!h3.includes(`<a href="${t.path}">`)) out.push(`index.html: the h3 of card ${t.id} does not link ${t.path}`);
      if (!/\bdata-topic="/.test(card.html)) out.push(`index.html: card ${t.id} has no progress track`);
    } else {
      if (/<a\b/.test(card.html)) out.push(`index.html: card ${t.id} is planned and must not link anywhere`);
      if (!['zh-CN', 'en'].every(l => card.html.includes(`<p class="status" lang="${l}">`))) out.push(`index.html: card ${t.id} is planned and needs a paired p.status`);
    }
    const keys = new Set([...card.html.matchAll(/\bdata-topic="([^"]+)"/g)].map(m => m[1]).concat([...card.html.matchAll(/\bdata-phase="([^"/]+)\//g)].map(m => m[1])));
    for (const k of keys) if (k !== t.key) out.push(`index.html: card ${t.id} uses progress key ${k}, expected ${t.key}`);
  }
  for (const p of pages) {
    const m = /^topics\/([a-z0-9-]+)\/index\.html$/.exec(p);
    if (m && !topics.some(t => t.id === m[1])) bad(`${p} is not in the topic map`);
  }
  for (const r of map.relations || []) for (const id of [r.a, r.b]) if (!topics.some(t => t.id === id)) bad(`relation names unknown topic ${id}`);
  return out;
}

// Shared assets are fetched by every page, so they get the same no-other-host rule.
function assetProblems() {
  const out = [];
  for (const f of fs.readdirSync(path.join(root, 'assets'))) {
    if (!/\.(css|js)$/.test(f)) continue;
    const kind = f.endsWith('.css') ? 'css' : 'js';
    for (const ext of externalLoads(fs.readFileSync(path.join(root, 'assets', f), 'utf8'), kind)) out.push(`assets/${f}: loads from another host: ${ext}`);
  }
  return out;
}

function main() {
  const pages = walk(root);
  const problems = [];
  const pagesHtml = [];
  for (const page of pages) {
    const html = fs.readFileSync(page, 'utf8');
    const rel = path.relative(root, page).split(path.sep).join('/');
    const dir = path.dirname(page);
    pagesHtml.push([rel, html]);
    problems.push(...checkPage(rel, html, target => fs.existsSync(path.resolve(dir, target))));
  }
  problems.push(...assetProblems());
  problems.push(...progressProblems(pagesHtml));
  const quotes = quotationProblems(pagesHtml);
  problems.push(...quotes.problems);
  problems.push(...topicMapProblems(readTopicMap(fs.readFileSync(path.join(root, 'assets', 'topics.js'), 'utf8')), fs.readFileSync(path.join(root, 'index.html'), 'utf8'), pagesHtml.map(([r]) => r)));
  const current = inventory(pagesHtml);
  const rel = path.relative(root, BASELINE);
  const text = fs.existsSync(BASELINE) ? fs.readFileSync(BASELINE, 'utf8') : '';
  const gone = missingFromBaseline(text, current), added = notInBaseline(text, current);
  if (process.argv.includes('--write-baseline')) {
    if (gone.length && !process.argv.includes('--allow-removals')) {
      for (const l of gone) problems.push(`baseline: ${l} no longer exists (add --allow-removals to drop it on purpose)`);
    } else {
      fs.writeFileSync(BASELINE, '# Written by `node scripts/check-site.mjs --write-baseline`. A line that disappears from the site fails the check.\n' + current.join('\n') + '\n');
      console.log(`Wrote ${current.length} lines to ${rel} (+${added.length} -${gone.length}).`);
    }
  } else if (!text) {
    problems.push(`${rel} missing: run with --write-baseline`);
  } else {
    for (const l of gone) problems.push(`baseline: ${l} no longer exists`);
    for (const l of added) problems.push(`baseline: ${l} is not listed yet (run --write-baseline and commit the file)`);
  }
  console.log(`Checked ${pages.length} pages.`);
  for (const w of quotes.warnings) console.log('  ! ' + w);
  if (problems.length) { for (const p of problems) console.log('  ✗ ' + p); process.exit(1); }
  console.log('OK');
}

// Run main() only when this file is the entry point. Compare real paths: Node resolves symlinks for
// import.meta.url but not for argv[1], so a path through a symlinked folder would otherwise skip the check
// and exit 0 in silence.
if (process.argv[1] && fs.realpathSync(fileURLToPath(import.meta.url)) === fs.realpathSync(process.argv[1])) main();
