#!/usr/bin/env node
// Writes every <pre data-file="NAME"> block of a lesson page to OUTDIR/NAME, so a lab workflow
// compiles exactly the code the page shows. Usage: node scripts/extract-lab-code.mjs PAGE OUTDIR [NAME...]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';

const [page, outdir, ...only] = process.argv.slice(2);
if (!page || !outdir) {
  console.error('usage: extract-lab-code.mjs PAGE OUTDIR [NAME...]');
  process.exit(2);
}
const html = readFileSync(page, 'utf8');
const unescape = (s) =>
  s.replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
mkdirSync(outdir, { recursive: true });
const seen = new Set();
for (const m of html.matchAll(/<pre\b[^>]*\bdata-file="([^"]+)"[^>]*>([\s\S]*?)<\/pre>/g)) {
  const name = basename(m[1]);
  if (only.length && !only.includes(name)) continue;
  if (seen.has(name)) { console.error(`duplicate data-file ${name} in ${page}`); process.exit(1); }
  seen.add(name);
  writeFileSync(join(outdir, name), unescape(m[2]).replace(/\n?$/, '\n'));
  console.log(`${page} -> ${join(outdir, name)}`);
}
const missing = only.filter((n) => !seen.has(n));
if (missing.length) { console.error(`not found in ${page}: ${missing.join(', ')}`); process.exit(1); }
