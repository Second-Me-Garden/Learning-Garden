#!/usr/bin/env node
// Learning Garden site check: no deps. Fails (exit 1) on any broken local
// link/asset, any phase page without exactly one svg[data-diagram] with
// data-captions, or a phase page that does not load the stepper.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'docs' || e.name === 'tmp') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const pages = walk(root);
for (const page of pages) {
  const html = fs.readFileSync(page, 'utf8');
  const rel = path.relative(root, page);
  const dir = path.dirname(page);

  // local links and assets
  for (const m of html.matchAll(/\b(?:href|src)="([^"#?]+)[^"]*"/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|data:|javascript:)/.test(target)) continue;
    if (!fs.existsSync(path.resolve(dir, target))) problems.push(`${rel}: missing ${target}`);
  }

  if (!/<script src="[./]*assets\/theme\.js"><\/script>\s*(<script src="[./]*assets\/lang\.js"><\/script>\s*)?<\/head>/.test(html)) problems.push(`${rel}: assets/theme.js not loaded in <head>`);
  if (!/<script src="[./]*assets\/lang\.js"><\/script>/.test(html)) problems.push(`${rel}: assets/lang.js not loaded`);
  if (!/<button class="lang"/.test(html)) problems.push(`${rel}: language button missing`);
  if (!/<meta name="google" content="notranslate">/.test(html)) problems.push(`${rel}: notranslate meta missing`);
  if (!/<link rel="icon" href="[./]*assets\/brand\/favicon\.svg"/.test(html)) problems.push(`${rel}: favicon link missing`);

  // phase pages
  if (/\/(phase-\d+-[^/]+|lab-setup)\/index\.html$/.test(page)) {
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
  const practical = /\/practical-(\d+)-[^/]+\/index\.html$/.exec(page.split(path.sep).join('/'));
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
  // Practical stages (contract: "Practical stage pages"): a second track of project pages. They are not
  // lessons, so the lesson rules above do not apply; these are the mechanical parts of their own skeleton.
  const practical = /\/practical-(\d+)-[^/]+\/index\.html$/.exec(page.split(path.sep).join('/'));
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
}

console.log(`Checked ${pages.length} pages.`);
if (problems.length) { for (const p of problems) console.log('  ✗ ' + p); process.exit(1); }
console.log('OK');
