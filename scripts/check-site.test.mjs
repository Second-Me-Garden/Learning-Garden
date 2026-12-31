// Self-test for scripts/check-site.mjs. Every rule the checker enforces has a row below that breaks a real
// page in one place and expects that rule's message; the real pages themselves must pass clean. A mutation
// that stopped applying would leave the page clean and fail its row, so no row can pass vacuously.
// A new rule gets a new row. Run: node --test scripts/check-site.test.mjs  (CI runs it before the site check).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkPage, pageType, externalLoads, inventory, missingFromBaseline, notInBaseline, progressProblems, readTopicMap, topicMapProblems, hebrewProblems, quotationProblems, BOOKS } from './check-site.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const all = () => true;
const PHASE = 'topics/ros2/phase-0-foundations/index.html';
const PRACTICAL = fs.readdirSync(path.join(root, 'topics/ros2')).find(d => /^practical-1-/.test(d));
const PRACTICAL_REL = `topics/ros2/${PRACTICAL}/index.html`;

const fires = (problems, part, label = '') => assert.ok(problems.some(p => p.includes(part)), `${label}: expected a problem containing "${part}", got:\n${problems.join('\n') || '(none)'}`);
// Replace exactly one thing, and fail the test if the target is not in the page.
const once = (html, from, to) => {
  const hit = typeof from === 'string' ? html.includes(from) : from.test(html);
  assert.ok(hit, `mutation target not found: ${from}`);
  return html.replace(from, to);
};
const dropLang = (html, lang, keep) => { let n = 0; return html.replace(new RegExp(`lang="${lang}"`, 'g'), m => (n++ < keep ? m : 'data-x="y"')); };

test('page types: every registered shape, and nothing else', () => {
  assert.equal(pageType('index.html'), 'hub');
  assert.equal(pageType('topics/ros2/index.html'), 'topic');
  assert.equal(pageType('topics/ros2/lab-setup/index.html'), 'lab-setup');
  assert.equal(pageType('topics/ros2/phase-3-x/index.html'), 'phase');
  assert.equal(pageType('topics/ros2/practical-1-x/index.html'), 'practical');
  for (const rel of ['topics/hebrew/unit-0-alphabet/index.html', 'topics/ros2/notes.html', 'about.html', 'topics/ros2/phase-1-x/extra/index.html']) {
    assert.equal(pageType(rel), null, rel);
  }
  fires(checkPage('topics/ros2/notes.html', '<html></html>', all), 'unknown page type');
});

test('the real pages pass', () => {
  for (const rel of ['index.html', 'topics/ros2/index.html', 'topics/ros2/lab-setup/index.html', PHASE, PRACTICAL_REL]) {
    assert.deepEqual(checkPage(rel, read(rel), all), [], rel);
  }
});

test('loads from another host are refused', () => {
  const bad = [
    ['<script src="https://cdn.example/x.js"></script>', '<script>'],
    ['<SCRIPT SRC="https://cdn.example/x.js"></SCRIPT>', '<script>'],
    ['<link rel="stylesheet" href="//fonts.example/f.css">', '<link>'],
    ['<link rel="preload" as="font" href="https://fonts.example/f.woff2">', '<link>'],
    ['<img src=https://example.com/a.png alt="">', '<img>'],
    ['<img alt="a > b" src="https://example.com/a.png">', '<img>'],
    ['<img srcset="a.webp 1x, https://example.com/b.webp 2x">', 'b.webp'],
    ['<base href="https://example.com/">', '<base>'],
    ['<audio src="https://example.com/a.m4a"></audio>', '<audio>'],
    ['<video poster="https://example.com/p.png"></video>', '<video>'],
    ['<iframe src="https://example.com/"></iframe>', '<iframe>'],
    ['<svg><image href="https://example.com/a.png"/></svg>', '<image>'],
    ['<div style="background:url(https://example.com/a.png)"></div>', 'url('],
    ['<style>@import url("https://example.com/a.css");</style>', '@import'],
    ['<style>@font-face{src:url(\'//example.com/f.woff2\')}</style>', 'url('],
    ['<style>a{background:image-set("https://example.com/a.png" 1x)}</style>', 'image-set('],
    ['<script>fetch("https://example.com/data.json")</script>', 'fetch('],
    ['<script>import(`https://example.com/m.js`)</script>', 'import('],
    ['<script type="module">import x from "https://example.com/m.js";</script>', 'import https://'],
    ['<script>x.open("GET", "https://example.com/d")</script>', 'XMLHttpRequest.open'],
    ['<script>new WebSocket("wss://example.com/s")</script>', 'WebSocket'],
    ['<script>new Audio("https://example.com/a.m4a").play()</script>', 'Audio'],
    ['<script>el.src = "https://example.com/a.m4a"</script>', '.src ='],
    ['<script>navigator.serviceWorker.register("https://example.com/sw.js")</script>', 'register('],
    ['<script>navigator.sendBeacon("https://example.com/b")</script>', 'sendBeacon('],
  ];
  for (const [html, part] of bad) {
    const found = externalLoads(html);
    assert.ok(found.some(f => f.includes(part)), `${html} -> ${JSON.stringify(found)}`);
  }
  assert.ok(externalLoads('a{background:url(https://x.example/a.png)}', 'css').length === 1);
  assert.ok(externalLoads('fetch("https://x.example/d")', 'js').length === 1);
  fires(checkPage(PHASE, once(read(PHASE), '</head>', '<link rel="stylesheet" href="https://fonts.example/x.css"></head>'), all), 'loads from another host');
});

test('reading links and local loads are not refused', () => {
  for (const html of [
    '<a href="https://github.com/ros2/rclcpp/tree/jazzy">source</a>',
    '<link rel="canonical" href="https://second-me-garden.github.io/Learning-Garden/">',
    '<link rel="icon" href="../../assets/brand/favicon.svg">',
    '<script src="../../assets/rail.js"></script>',
    '<div style="background:url(data:image/png;base64,AAAA)"></div>',
    '<path marker-end="url(#arr)"/>',
    '<script>fetch(crumb.getAttribute("href"))</script>',
    '<pre><code>fetch("https://example.com/api")</code></pre>',
    '<code>url(https://example.com/a.png)</code>',
  ]) assert.deepEqual(externalLoads(html), [], html);
});

test('the shared assets load nothing from another host', () => {
  for (const f of fs.readdirSync(path.join(root, 'assets')).filter(f => /\.(css|js)$/.test(f))) {
    assert.deepEqual(externalLoads(read(`assets/${f}`), f.endsWith('.css') ? 'css' : 'js'), [], f);
  }
});

test('every page: head and chrome rules', () => {
  const html = read(PHASE);
  const rows = [
    ['theme.js', h => once(h, /<script src="[./]*assets\/theme\.js"><\/script>/, ''), 'theme.js not loaded in <head>'],
    ['lang.js', h => once(h, /<script src="[./]*assets\/lang\.js"><\/script>/, ''), 'lang.js not loaded'],
    ['language button', h => once(h, '<button class="lang"', '<button class="x"'), 'language button missing'],
    ['notranslate', h => once(h, '<meta name="google" content="notranslate">', ''), 'notranslate meta missing'],
    ['favicon', h => once(h, /<link rel="icon" href="[./]*assets\/brand\/favicon\.svg"[^>]*>/, ''), 'favicon link missing'],
    ['local link', h => h, 'missing'],
    ['circled number', h => once(h, '</body>', '<p>①</p></body>'), 'circled number'],
    ['moving branch', h => once(h, '</body>', '<a href="https://github.com/ros2/rclcpp/blob/main/README.md">x</a></body>'), 'moving branch'],
  ];
  for (const [label, mutate, part] of rows) {
    const exists = label === 'local link' ? t => !t.includes('rail.js') : all;
    fires(checkPage(PHASE, mutate(html), exists), part, label);
  }
});

test('lesson rules fire on a broken phase page', () => {
  const html = read(PHASE);
  const firstSvg = /<svg[^>]*\bdata-diagram\b[^>]*>/;
  const rows = [
    ['no diagram', h => h.replace(/\bdata-diagram\b/g, 'data-x'), 'no svg[data-diagram]'],
    ['captions', h => once(h, /(<svg[^>]*\bdata-diagram\b[^>]*?)\sdata-captions='[^']*'/, '$1'), 'diagram without data-captions'],
    ['captions-en', h => once(h, /data-captions-en='[^']*'/, ''), 'without data-captions-en'],
    ['captions JSON', h => once(h, /data-captions='\[/, "data-captions='[,"), 'data-captions is not valid JSON'],
    ['captions length', h => once(h, /data-captions='\[/, `data-captions='["extra",`), 'captions'],
    ['captions-en length', h => once(h, /data-captions-en='\[/, `data-captions-en='["extra",`), 'captions-en'],
    ['apostrophe', h => once(h, /data-captions='\["/, `data-captions='["it’s `), 'apostrophe'],
    ['diagram.js', h => once(h, /<script src="[./]*assets\/diagram\.js"[^>]*><\/script>/g, ''), 'diagram.js not loaded'],
    ['rail.js', h => once(h, /<script src="[./]*assets\/rail\.js"[^>]*><\/script>/g, ''), 'rail.js not loaded'],
    ['code.js', h => once(h, /<script src="[./]*assets\/code\.js"[^>]*><\/script>/g, ''), 'code.js not loaded'],
    ['quiz.js', h => once(h, /<script src="[./]*assets\/quiz\.js"[^>]*><\/script>/g, ''), 'quiz present but quiz.js not loaded'],
    ['few en blocks', h => dropLang(h, 'en', 10), 'lang="en" blocks'],
    ['en/zh counts', h => dropLang(h, 'en', Math.floor((h.match(/lang="en"/g) || []).length * 0.6)), 'counts differ'],
    ['section', h => h.replace(/参考书目/g, '书目'), 'section "参考书目" missing'],
    ['crux count', h => once(h, '<div class="crux"', '<div class="crux"></div><div class="crux"'), 'div.crux'],
    ['crux order', h => once(once(h, '<div class="crux"', '<div class="cx"'), /(<h3 lang="zh-CN">1\.[^\n]*)/, '$1<div class="crux"></div>'), 'before concept 1'],
    ['worked', h => h.replace(/<div class="worked"/g, '<div class="wx"'), 'no div.worked'],
    ['recap count', h => once(h, '<div class="recap"', '<div class="recap"></div><div class="recap"'), 'div.recap'],
    ['recap order', h => once(h, '<div class="recap"', '<div class="rx"').replace('</body>', '<div class="recap"></div></body>'), 'before the comparison table'],
    ['container lang', h => once(h, '<div class="crux"', '<div class="crux" lang="zh-CN"'), 'must not carry lang'],
    ['plain count', h => once(h, '</body>', '<div class="plain"></div></body>'), 'div.plain'],
    ['terms count', h => once(h, '</body>', '<div class="terms"></div><div class="terms"></div></body>'), 'div.terms'],
  ];
  assert.ok(firstSvg.test(html));
  for (const [label, mutate, part] of rows) fires(checkPage(PHASE, mutate(html), all), part, label);
});

test('practical rules fire on a broken practical page', () => {
  const html = read(PRACTICAL_REL);
  const rows = [
    ['quiz key', h => once(h, /data-quiz="([a-z0-9-]+)\/practical-(\d+)"/, 'data-quiz="$1/practical-x"'), 'quiz key must end'],
    ['meta', h => h.replace(/实战 1 \//g, '实战 one /'), 'p.meta must read'],
    ['section', h => h.replace(/验收标准/g, '标准'), 'section "验收标准" missing'],
    ['diagram', h => h.replace(/\bdata-diagram\b/g, 'data-x'), 'no svg[data-diagram]'],
    ['captions-en', h => once(h, /data-captions-en='[^']*'/, ''), 'without data-captions-en'],
    ['quiz.js', h => once(h, /<script src="[./]*assets\/quiz\.js"[^>]*><\/script>/g, ''), 'quiz.js not loaded'],
    ['few en blocks', h => dropLang(h, 'en', 10), 'lang="en" blocks'],
    ['hint lang', h => once(h, '<details class="hint"', '<details class="hint" lang="en"'), 'details.hint must not carry lang'],
    ['hint summary', h => once(h, /<details class="hint">\s*<summary>[\s\S]*?<\/summary>/, '<details class="hint"><summary>x</summary>'), 'details.hint needs a summary'],
  ];
  for (const [label, mutate, part] of rows) fires(checkPage(PRACTICAL_REL, mutate(html), all), part, label);
});

test('baseline: inventory, removals and unlisted additions', () => {
  const inv = inventory([['a.html', '<form class="quiz" data-quiz="ros2/phase-0"></form><section data-setup="ros2"></section>']]);
  assert.deepEqual(inv, ['page a.html', 'quiz ros2/phase-0', 'setup ros2']);
  assert.deepEqual(missingFromBaseline('# comment\npage a.html\nquiz ros2/phase-0\nquiz ros2/phase-1\n', inv), ['quiz ros2/phase-1']);
  assert.deepEqual(notInBaseline('page a.html\nquiz ros2/phase-0\n', inv), ['setup ros2']);
  assert.deepEqual(notInBaseline(read('docs/authoring/SITE_BASELINE.txt'), ['page index.html']), []);
});

test('progress wiring: shared quiz keys and orphan data-phase ids', () => {
  const ok = [['t/index.html', '<a data-phase="t/phase-0"></a>'], ['t/p0.html', '<form data-quiz="t/phase-0"></form>']];
  assert.deepEqual(progressProblems(ok), []);
  fires(progressProblems([...ok, ['t/p1.html', '<form data-quiz="t/phase-0"></form>']]), 'also used on');
  fires(progressProblems([...ok, ['t/index2.html', '<a data-phase="t/phase-9"></a>']]), 'matches no quiz key');
});

test('topic map: categories, cards, status and addresses', () => {
  const src = read('assets/topics.js'), hub = read('index.html');
  const pages = fs.readdirSync(path.join(root, 'topics')).map(d => `topics/${d}/index.html`);
  const run = (mutMap = s => s, mutHub = h => h, p = pages) => topicMapProblems(readTopicMap(mutMap(src)), mutHub(hub), p);
  assert.deepEqual(run(), []);
  const map = [
    ['no categories', s => once(s, 'categories: [', 'categoriesX: ['), 'no categories'],
    ['category title', s => once(s, 'en: "Life"', 'en: ""'), 'category life needs'],
    ['category twice', s => once(s, 'id: "life"', 'id: "tech"'), 'category id tech is used twice'],
    ['unknown category', s => once(s, 'category: "life"', 'category: "lief"'), 'unknown category'],
    ['topic twice', s => once(s, 'id: "ros2"', 'id: "quantum"'), 'topic id quantum is used twice'],
    ['key twice', s => once(s, 'key: "ros2"', 'key: "qu"'), 'progress key qu is used twice'],
    ['key missing', s => once(s, 'key: "he"', 'key: ""'), 'needs a progress key'],
    ['category in address', s => once(s, 'path: "topics/hebrew/', 'path: "topics/life/hebrew/'), 'expected topics/hebrew/index.html'],
    ['one language', s => once(s, 'en: "Biblical Hebrew"', 'en: ""'), 'title and line'],
    ['status', s => once(s, 'status: "planned"', 'status: "soon"'), 'unknown status'],
    ['ready without a page', s => once(s, 'status: "planned"', 'status: "ready"'), 'is ready but'],
    ['relation', s => once(s, 'a: "quantum"', 'a: "quantun"'), 'relation names unknown topic'],
  ];
  for (const [label, mutate, part] of map) fires(run(mutate), part, label);
  const page = [
    ['section order', h => once(h, 'data-category="life"', 'data-category="other"'), 'do not match assets/topics.js'],
    ['card outside', h => once(h, '</body>', '<article class="topic-card" data-topic-id="ros2"></article></body>'), 'outside a category section'],
    ['unknown card', h => once(h, 'data-topic-id="hebrew"', 'data-topic-id="greek"'), 'card greek is not in'],
    ['card in a comment', h => once(h, /<article class="topic-card planned"[\s\S]*?<\/article>/, '<!-- $& -->'.replace('$&', '<article class="topic-card" data-topic-id="hebrew"></article>')), '0 cards for topic hebrew'],
    ['card twice', h => once(h, 'data-topic-id="hebrew"', 'data-topic-id="ros2"'), '2 cards for topic ros2'],
    ['section heading', h => once(h, '<span lang="en">Life</span>', '<span lang="en">Living</span>'), 'heading of section life'],
    ['ready card without a link', h => once(h, '<a href="topics/ros2/index.html">ROS 2</a>', 'ROS 2'), 'the h3 of card ros2'],
    ['ready card with the wrong link', h => once(h, '<a href="topics/ros2/index.html">ROS 2</a>', '<a href="topics/quantum/index.html">ROS 2</a>'), 'the h3 of card ros2'],
    ['ready card without a track', h => once(h, 'data-topic="ros2"', 'data-x="ros2"'), 'card ros2 has no progress track'],
    ['planned card without a status', h => once(h, '<p class="status" lang="en">', '<p lang="en">'), 'paired p.status'],
    ['planned card with a link', h => once(h, '<h3 id="t-he">', '<h3 id="t-he"><a href="./topics/hebrew/index.html">x</a>'), 'must not link anywhere'],
    ['progress key', h => once(h, 'data-topic="ros2"', 'data-topic="ros"'), 'uses progress key ros,'],
  ];
  for (const [label, mutate, part] of page) fires(run(undefined, mutate), part, label);
  fires(run(s => once(s, 'category: "life"', 'category: "tech"')), 'under life, expected tech', 'wrong section');
  fires(run(undefined, undefined, [...pages, 'topics/hebrew/index.html']), 'is planned but', 'planned with a page');
  fires(run(undefined, undefined, [...pages, 'topics/greek/index.html']), 'not in the topic map', 'page off the map');
});

test('Hebrew: only in leaf lang="he" dir="rtl" elements that hold nothing else', () => {
  const good = [
    '<p>1. <span lang="he" dir="rtl">שָׁלוֹם</span> (peace)</p>',
    '<p dir="rtl" lang="he" class="v">בָּרָא אֱלֹהִים׃</p>',
    "<P LANG='he' DIR='rtl'>שלום&thinsp;&rlm;׀ תורה — …</P >",
    '<p lang="he" dir="rtl">ל\u05B7\u034F\u05B4ם ש\u200Cל\u200Dם</p>',
    "<script>if (a<b) {} // don't</script><p lang=\"he\" dir=\"rtl\">שלום</p><p>it's</p>",
    '<p>\\u05D0 is written in text</p><script>const s = "<!--";</script>',
    '<style>.a{flex-direction:row}</style>',
    '<p lang = "he" dir = "rtl">צ׳ רש״י עַל־פְּנֵי</p><p dir="ltr">x</p>',
    '<!-- שלום --><p lang="zh-CN">x</p><p lang="en" data-study>x</p><p lang="zh-CN" data-study>x</p>',
  ];
  for (const h of good) assert.deepEqual(hebrewProblems('x', h), [], h);
  const bad = [
    ['<p>שלום</p>', 'outside a lang="he"'],
    ['<p lang="en">&#x5E9;&#1500;</p>', 'outside a lang="he"'],
    ['<p title="שלום">x</p>', 'outside a lang="he"'],
    ['<p lang="he" dir="rtl" title="שלום">שלום</p>', 'inside an attribute'],
    ['<p lang="he">שלום</p>', 'without dir="rtl"'],
    ['<html dir="rtl"><p>x</p></html>', 'dir="rtl" outside'],
    ['<p dir = "rtl">x</p>', 'dir="rtl" outside'],
    ['<p dir="auto">x</p>', 'dir="auto" outside'],
    ['<p style="color:red;direction:rtl">x</p>', 'style attribute'],
    ['<p>&#1513 x</p>', 'outside a lang="he"'],
    ['<script>const w = "\\u05E9";</script>', 'outside a lang="he"'],
    ['<style>p::before{content:"\\5E9"}</style>', 'outside a lang="he"'],
    ['<style>p::before{content:"\\0005E9"}</style>', 'in a <style>'],
    ['<style>p{direction:rtl}</style>', 'direction set in a <style>'],
    ['<p style="/**/direction:rtl">x</p>', 'style attribute'],
    ['<p style="unicode-bidi:plaintext">x</p>', 'style attribute'],
    ['<script>a = "<!--"</script><p>שלום</p><script>b = "-->"</script>', 'outside a lang="he"'],
    ['<!-- a --!><p>שלום</p>', 'outside a lang="he"'],
    ['<p lang="en" lang="he" dir="rtl">שלום</p>', 'outside a lang="he"'],
    ['<table><td lang="he" dir="rtl">שלום</td></table>', 'span, p or div'],
    ['<p lang="he" dir="rtl">שלום', 'must be a leaf'],
    ['<p lang="he" dir="rtl"><b>שלום</b></p>', 'must be a leaf'],
    ['<p lang="he" dir="rtl">1 שלום</p>', 'only Hebrew'],
    ['<p lang="he" dir="rtl">(שלום)</p>', 'only Hebrew'],
    ['<p data-study>x</p>', 'data-study needs'],
  ];
  for (const [h, part] of bad) fires(hebrewProblems('x', h), part, h);
  fires(checkPage(PHASE, once(read(PHASE), '</body>', '<p>שלום</p></body>'), all), 'outside a lang="he"');
  assert.deepEqual(hebrewProblems('specimen', read('docs/authoring/specimens/hebrew.html')), []);
});

test('Bible quotations: counted per edition, each with a verse and its notice', () => {
  const ESV = '<p data-notice="ESV">ESV, Crossway</p>', NASB = '<p data-notice="NASB1995">NASB, The Lockman Foundation</p>';
  const v = (n, edition, book = 'Ps', lang = 'en') => Array.from({ length: n }, (_, i) => `<p lang="${lang}" data-study data-edition="${edition}" data-ref="${book} ${1 + Math.floor(i / 50)}:${1 + i % 50}">x</p>`).join('');
  const run = (...pages) => quotationProblems(pages.map((h, i) => [`p${i}`, h]));
  const good = run(v(399, 'ESV') + ESV, v(899, 'NASB1995') + NASB, v(2000, 'CUV1919', 'Ps', 'zh-CN'));
  assert.deepEqual([good.problems, good.warnings, good.total], [[], [], { ESV: 399, NASB1995: 899 }]);
  assert.deepEqual(run(v(500, 'ESV') + ESV).problems, []);
  assert.equal(run(v(400, 'ESV') + ESV).warnings.length, 1);
  assert.deepEqual(run(v(1000, 'NASB1995') + NASB).problems, []);
  fires(run(v(501, 'ESV') + ESV).problems, 'ESV: 501 verses');
  fires(run(v(300, 'ESV') + ESV, v(201, 'ESV') + ESV).problems, 'ESV: 501 verses', 'across pages');
  fires(run(v(1001, 'NASB1995') + NASB).problems, 'NASB1995: 1001 verses');
  fires(run(v(1, 'ESV')).problems, 'without its notice');
  fires(run("<script>if(a<b){} // don't</script>" + v(501, 'ESV') + ESV + "<p>it's</p>").problems, 'ESV: 501 verses', 'after a script');
  fires(run('<script>a = "<!--"</script>' + v(501, 'ESV') + ESV + '<script>b = "-->"</script>').problems, 'ESV: 501 verses', 'comment marks in scripts');
  assert.deepEqual(run(v(1, 'ESV') + '<div data-notice="ESV"><div>ESV</div>Crossway</div>').problems, []);
  fires(run(v(1, 'ESV') + '<p data-notice="ESV" hidden>Crossway</p>').problems, 'without its notice', 'hidden notice');
  fires(run(v(1, 'ESV') + '<div hidden><p>' + ESV + '</p></div>').problems, 'without its notice', 'hidden parent');
  fires(run(v(1, 'ESV') + '<div data-notice="ESV">x<span style="display:none">Crossway</span></div>').problems, 'without its notice', 'hidden child');
  fires(run(v(1, 'ESV') + '<template>' + ESV + '</template>').problems, 'without its notice', 'template');
  fires(run(v(1, 'ESV') + '<p lang="zh-CN" data-notice="ESV">Crossway</p>').problems, 'without its notice in en', 'one language only');
  assert.deepEqual(run(v(1, 'ESV') + '<p lang="zh-CN" data-notice="ESV">Crossway</p><p lang="en" data-notice="ESV">Crossway</p><wbr hidden>').problems, []);
  fires(run(v(1, 'ESV') + '<p lang="en" data-notice="ESV">Crossway</p>').problems, 'without its notice in zh-CN', 'English only');
  fires(run(v(1, 'ESV') + '<p lang="EN" data-notice="ESV">Crossway</p>').problems, 'without its notice in zh-CN', 'upper-case language');
  for (const t of ['title', 'textarea', 'iframe', 'dialog']) fires(run(v(1, 'ESV') + `<${t}>${ESV}</${t}>`).problems, 'without its notice', t);
  fires(run(v(1, 'ESV') + '<div hidden/>' + ESV + '</div>').problems, 'without its notice', 'a slash does not close a div');
  for (const h of ['<wbr hidden>', '<svg><path hidden /></svg>', '<html lang="zh-CN">', '<p lang="zh-CN">x</p>']) assert.deepEqual(run(h + v(1, 'ESV') + ESV).problems, [], h);
  assert.deepEqual(run(v(1, 'ESV') + '<p lang="en" data-study data-edition="ESV" data-ref="Ps 1:1" data-notice="ESV">Crossway</p>').problems, []);
  fires(run(v(1, 'ESV') + '<noscript>' + ESV + '</noscript>').problems, 'without its notice', 'noscript');
  fires(run('<textarea><!--</textarea>' + v(501, 'ESV') + ESV + '<textarea>--></textarea>').problems, 'ESV: 501 verses', 'comment marks in a textarea');
  fires(run('<!-->' + v(501, 'ESV') + ESV + '<!-- x -->').problems, 'ESV: 501 verses', 'after an empty comment');
  fires(run('<title>a <!-- b</title><p title="<!--">x</p>' + v(501, 'ESV') + ESV + '<p title="-->">x</p>').problems, 'ESV: 501 verses', 'comment marks in attributes');
  fires(run(v(1, 'ESV') + '<p data-notice="ESV"><a title="Crossway">x</a></p>').problems, 'without its notice', 'title only');
  fires(run('<p lang="en" data-study data-edition="ESV" data-ref="Gen 999:1">x</p>' + ESV).problems, 'no such verse');
  fires(run(v(1, 'constructor')).problems, 'needs data-edition');
  fires(run(v(1, 'ESV') + '<p data-notice="ESV"></p>').problems, 'without its notice', 'empty notice');
  fires(run(v(1, 'ESV') + '<!--' + ESV + '-->').problems, 'without its notice', 'notice in a comment');
  fires(run(v(1, 'ESV') + ESV, v(1, 'ESV')).problems, 'p1: quotes the ESV', 'notice on another page');
  fires(run(v(1, 'ESV', 'Ruth') + ESV).problems, 'not in BOOKS');
  fires(run(v(1, 'KJV')).problems, 'needs data-edition');
  fires(run('<p lang="en" data-study>x</p>').problems, 'needs data-edition');
  fires(run(v(1, 'ESV').replace(' data-study', '') + ESV).problems, 'needs data-study');
  fires(run(v(1, 'ESV', 'Ps', 'zh-CN') + ESV).problems, 'needs lang="en"');
  fires(run('<p lang="en" data-study data-edition="ESV" data-ref="Gen 1:1-3">x</p>' + ESV).problems, 'one verse');
  BOOKS.Tst = { verses: 4, chapters: 1 };
  try {
    assert.deepEqual(run(v(2, 'ESV', 'Tst') + ESV).problems, []);
    fires(run(v(3, 'ESV', 'Tst') + ESV).problems, '3 verses of Tst');
    fires(run(v(4, 'NASB1995', 'Tst') + NASB).problems, '4 verses of Tst');
  } finally { delete BOOKS.Tst; }
});

test('the command runs and checks when reached through a symlinked folder', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-link-'));
  const link = path.join(dir, 'site');
  fs.symlinkSync(root, link, 'dir');
  try {
    const out = execFileSync(process.execPath, [path.join(link, 'scripts', 'check-site.mjs')], { encoding: 'utf8' });
    assert.match(out, /Checked \d+ pages\./);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the baseline command: removals are refused unless allowed, additions must be listed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-base-'));
  try {
    for (const d of ['index.html', 'assets', 'topics', 'scripts', 'docs']) fs.cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
    const run = (...args) => {
      try { return { code: 0, out: execFileSync(process.execPath, [path.join(dir, 'scripts', 'check-site.mjs'), ...args], { encoding: 'utf8' }) }; }
      catch (e) { return { code: e.status, out: String(e.stdout) }; }
    };
    const base = path.join(dir, 'docs', 'authoring', 'SITE_BASELINE.txt');
    assert.equal(run().code, 0);
    // The Bible quotation check is wired into the command: a missing notice fails it, a nearly spent budget warns.
    const page = path.join(dir, PHASE), clean = fs.readFileSync(page, 'utf8');
    const verses = n => '<p lang="en" data-study data-edition="ESV" data-ref="Ps 23:1">x</p>'.repeat(n);
    fs.writeFileSync(page, once(clean, '</body>', verses(1) + '</body>'));
    const bare = run(); assert.equal(bare.code, 1); assert.match(bare.out, /without its notice/);
    fs.writeFileSync(page, once(clean, '</body>', verses(400) + '<p lang="zh-CN" data-study data-edition="CUV1919" data-ref="Ps 23:1">x</p>'.repeat(400) + '<p data-notice="ESV">Crossway</p></body>'));
    const near = run(); assert.equal(near.code, 0, near.out); assert.match(near.out, /400 of 500/);
    fs.writeFileSync(page, clean);
    // An unlisted addition fails until the baseline is rewritten.
    fs.writeFileSync(base, fs.readFileSync(base, 'utf8').replace(/^setup .*\n/m, ''));
    const added = run();
    assert.equal(added.code, 1); assert.match(added.out, /is not listed yet/);
    assert.equal(run('--write-baseline').code, 0);
    assert.equal(run().code, 0);
    // A line whose key left the site fails, --write-baseline refuses to drop it, --allow-removals drops it.
    fs.appendFileSync(base, 'quiz ros2/phase-99\n');
    assert.equal(run().code, 1);
    const refused = run('--write-baseline');
    assert.equal(refused.code, 1); assert.match(refused.out, /add --allow-removals/);
    assert.equal(run('--write-baseline', '--allow-removals').code, 0);
    assert.doesNotMatch(fs.readFileSync(base, 'utf8'), /phase-99/);
    assert.equal(run().code, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
