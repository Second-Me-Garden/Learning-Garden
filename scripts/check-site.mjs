#!/usr/bin/env node
// Learning Garden site check: no deps. Fails (exit 1) on any broken local link or asset, a page whose path
// matches no registered page type, any resource loaded from another host, a lesson or practical page that
// breaks its skeleton (diagrams with paired captions, required sections, learning devices), and any page,
// quiz key or setup key from the baseline (docs/authoring/SITE_BASELINE.txt) that has gone missing.
//   node scripts/check-site.mjs                    check the site
//   node scripts/check-site.mjs --write-baseline   rewrite the baseline from the current tree (review the diff)
// The page rules live in checkPage() so scripts/check-site.test.mjs can feed it known-bad pages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

// Nothing may be loaded from another host (PRD-001 AC-10). Reading links (<a href>) are fine; anything the
// browser fetches on its own is not: scripts, stylesheets, fonts, images, media, frames, CSS url() and
// @import, and fetch, import(), XMLHttpRequest, EventSource, WebSocket, Worker or sendBeacon aimed at an
// absolute URL.
const REMOTE = String.raw`(?:https?:)?//`;
const LOADING_TAGS = 'script|link|img|audio|video|source|track|iframe|embed|object|input|image|use';
export function externalLoads(html) {
  const found = [];
  const tag = new RegExp(`<(${LOADING_TAGS})\\b[^>]*?\\s(?:src|href|data|srcset|poster|xlink:href)\\s*=\\s*["']\\s*(${REMOTE}[^"']*)`, 'gi');
  for (const m of html.matchAll(tag)) found.push(`<${m[1].toLowerCase()}> ${m[2]}`);
  for (const m of html.matchAll(new RegExp(`url\\(\\s*["']?(${REMOTE}[^"')]*)`, 'gi'))) found.push(`url(${m[1]})`);
  for (const m of html.matchAll(new RegExp(`@import\\s+(?:url\\()?\\s*["']?(${REMOTE}[^"')\\s;]*)`, 'gi'))) found.push(`@import ${m[1]}`);
  for (const m of html.matchAll(new RegExp(`\\b(fetch|import|new\\s+(?:EventSource|WebSocket|Worker))\\s*\\(\\s*["'\\x60](${REMOTE}[^"'\\x60]*)`, 'g'))) found.push(`${m[1]}(${m[2]})`);
  for (const m of html.matchAll(new RegExp(`\\.open\\s*\\(\\s*["'][A-Za-z]+["']\\s*,\\s*["'\\x60](${REMOTE}[^"'\\x60]*)`, 'g'))) found.push(`XMLHttpRequest.open(${m[1]})`);
  for (const m of html.matchAll(new RegExp(`\\bsendBeacon\\s*\\(\\s*["'\\x60](${REMOTE}[^"'\\x60]*)`, 'g'))) found.push(`sendBeacon(${m[1]})`);
  return found;
}

// The rules for one page. `rel` uses forward slashes; `exists(target)` resolves a local href or src
// against the page and says whether the file is there.
export function checkPage(rel, html, exists) {
  const problems = [];
  const type = pageType(rel);
  if (!type) problems.push(`${rel}: unknown page type (register it in PAGE_TYPES with its own rules)`);
  for (const ext of externalLoads(html)) problems.push(`${rel}: loads from another host: ${ext}`);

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
// lab-setup key (lg-setup:<key>). Additions are fine; a removal or rename fails until the baseline is
// rewritten on purpose with --write-baseline and the diff is reviewed (PRD-001 RQ-03, AC-01).
export function inventory(pagesHtml) {
  const lines = new Set();
  for (const [rel, html] of pagesHtml) {
    lines.add(`page ${rel}`);
    for (const m of html.matchAll(/\bdata-quiz="([^"]+)"/g)) lines.add(`quiz ${m[1]}`);
    for (const m of html.matchAll(/\bdata-setup="([^"]+)"/g)) lines.add(`setup ${m[1]}`);
  }
  return [...lines].sort();
}
export function missingFromBaseline(baselineText, current) {
  const have = new Set(current);
  return baselineText.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#') && !have.has(l));
}

// Shared assets are fetched by every page, so they get the same no-other-host rule.
function assetProblems() {
  const out = [];
  for (const f of fs.readdirSync(path.join(root, 'assets'))) {
    if (!/\.(css|js)$/.test(f)) continue;
    for (const ext of externalLoads(fs.readFileSync(path.join(root, 'assets', f), 'utf8'))) out.push(`assets/${f}: loads from another host: ${ext}`);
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
  const current = inventory(pagesHtml);
  if (process.argv.includes('--write-baseline')) {
    fs.writeFileSync(BASELINE, '# Written by `node scripts/check-site.mjs --write-baseline`. A line that disappears from the site fails the check.\n' + current.join('\n') + '\n');
    console.log(`Wrote ${current.length} lines to ${path.relative(root, BASELINE)}.`);
  } else if (!fs.existsSync(BASELINE)) {
    problems.push(`${path.relative(root, BASELINE)} missing: run with --write-baseline`);
  } else {
    for (const l of missingFromBaseline(fs.readFileSync(BASELINE, 'utf8'), current)) problems.push(`baseline: ${l} no longer exists`);
  }
  console.log(`Checked ${pages.length} pages.`);
  if (problems.length) { for (const p of problems) console.log('  ✗ ' + p); process.exit(1); }
  console.log('OK');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
