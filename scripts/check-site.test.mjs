// Self-test for scripts/check-site.mjs: every rule must fire on a page built to break it, and stay quiet on
// the real pages it was written for. Run: node --test scripts/check-site.test.mjs  (CI runs it before the site check).
// Good fixtures are real pages from the tree; bad ones are those pages with one thing broken, so a rule that
// stops matching the real markup shows up here too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPage, pageType, externalLoads, inventory, missingFromBaseline } from './check-site.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const all = () => true;
const PHASE = 'topics/ros2/phase-0-foundations/index.html';
const PRACTICAL = fs.readdirSync(path.join(root, 'topics/ros2')).find(d => d.startsWith('practical-'));
const PRACTICAL_REL = `topics/ros2/${PRACTICAL}/index.html`;

const fires = (problems, part) => assert.ok(problems.some(p => p.includes(part)), `expected a problem containing "${part}", got:\n${problems.join('\n')}`);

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

test('loads from another host are refused, reading links are not', () => {
  const bad = [
    ['<script src="https://cdn.example/x.js"></script>', '<script>'],
    ['<link rel="stylesheet" href="//fonts.example/f.css">', '<link>'],
    ['<img src="http://example.com/a.png" alt="">', '<img>'],
    ['<audio src="https://example.com/a.m4a"></audio>', '<audio>'],
    ['<video poster="https://example.com/p.png"></video>', '<video>'],
    ['<source srcset="https://example.com/a.webp">', '<source>'],
    ['<iframe src="https://example.com/"></iframe>', '<iframe>'],
    ['<svg><image href="https://example.com/a.png"/></svg>', '<image>'],
    ['<div style="background:url(https://example.com/a.png)"></div>', 'url('],
    ['<style>@import url("https://example.com/a.css");</style>', '@import'],
    ['<style>@font-face{src:url(\'//example.com/f.woff2\')}</style>', 'url('],
    ['<script>fetch("https://example.com/data.json")</script>', 'fetch('],
    ['<script>import(`https://example.com/m.js`)</script>', 'import('],
    ['<script>x.open("GET", "https://example.com/d")</script>', 'XMLHttpRequest.open'],
    ['<script>new WebSocket("wss://example.com")</script>', null],
  ];
  for (const [html, part] of bad) {
    const found = externalLoads(html);
    if (part === null) continue; // wss: is not http(s); listed to show the boundary of the rule
    assert.ok(found.some(f => f.includes(part)), `${html} -> ${JSON.stringify(found)}`);
  }
  for (const html of [
    '<a href="https://github.com/ros2/rclcpp/tree/jazzy">source</a>',
    '<link rel="icon" href="../../assets/brand/favicon.svg">',
    '<script src="../../assets/rail.js"></script>',
    '<div style="background:url(data:image/png;base64,AAAA)"></div>',
    '<path marker-end="url(#arr)"/>',
    '<script>fetch(crumb.getAttribute("href"))</script>',
  ]) assert.deepEqual(externalLoads(html), [], html);
  fires(checkPage(PHASE, read(PHASE).replace('</head>', '<link rel="stylesheet" href="https://fonts.example/x.css"></head>'), all), 'loads from another host');
});

test('the shared assets load nothing from another host', () => {
  for (const f of fs.readdirSync(path.join(root, 'assets')).filter(f => /\.(css|js)$/.test(f))) {
    assert.deepEqual(externalLoads(read(`assets/${f}`)), [], f);
  }
});

test('local links must resolve', () => {
  fires(checkPage(PHASE, read(PHASE), t => !t.includes('rail.js')), 'missing');
});

test('lesson skeleton rules fire on a broken phase page', () => {
  const html = read(PHASE);
  fires(checkPage(PHASE, html.replace(/参考书目/g, '书目'), all), 'section "参考书目" missing');
  fires(checkPage(PHASE, html.replace(/<script src="[./]*assets\/diagram\.js"><\/script>/, ''), all), 'diagram.js not loaded');
  fires(checkPage(PHASE, html.replace(/data-captions-en='[^']*'/, ''), all), 'without data-captions-en');
  fires(checkPage(PHASE, html.replace('<div class="recap"', '<div class="recap"></div><div class="recap"'), all), 'div.recap');
  fires(checkPage(PHASE, html.replace('</body>', '<p>①</p></body>'), all), 'circled number');
});

test('practical skeleton rules fire on a broken practical page', () => {
  const html = read(PRACTICAL_REL);
  fires(checkPage(PRACTICAL_REL, html.replace(/data-quiz="([a-z0-9-]+)\/practical-(\d+)"/, 'data-quiz="$1/practical-x"'), all), 'quiz key must end');
  fires(checkPage(PRACTICAL_REL, html.replace(/验收标准/g, '标准'), all), 'section "验收标准" missing');
});

test('baseline: keys are inventoried and a removal is caught', () => {
  const inv = inventory([['a.html', '<form class="quiz" data-quiz="ros2/phase-0"></form><section data-setup="ros2"></section>']]);
  assert.deepEqual(inv, ['page a.html', 'quiz ros2/phase-0', 'setup ros2']);
  assert.deepEqual(missingFromBaseline('# comment\npage a.html\nquiz ros2/phase-0\nquiz ros2/phase-1\n', inv), ['quiz ros2/phase-1']);
  assert.deepEqual(missingFromBaseline('page a.html\n', [...inv, 'page b.html']), []);
});
