# Page contract for Learning Garden topics

Every page is static HTML with inline SVG and CSS. No build step, no dependencies, no external scripts or inline event handlers (CI refuses them). Prose is Simplified Chinese with English technical terms, and every prose element has a full English twin. The checker `scripts/check-site.mjs` enforces the mechanical parts of this contract; the rest is reviewed.

## Files per topic

| File | Role |
| --- | --- |
| `topics/<id>/index.html` | Overview: lede, reader note, roadmap diagram, lab-setup callout, phase list, related topics. |
| `topics/<id>/lab-setup/index.html` | The lab environment page. The checker treats it as a lesson. |
| `topics/<id>/phase-N-<slug>/index.html` | One lesson per phase, N from 0. |
| `index.html` (hub) | One `section.category[data-category="<category id>"]` per category, holding one `article.topic-card[data-topic-id="<id>"]` per topic, name in an `h3`; the Primary edits this. A planned topic's card (`.topic-card.planned`) has no link and a paired `p.status`. |
| `assets/topics.js` | The topic map: categories (Tech, Life), and for each topic its category, progress key and status. A category never appears in a page address. Set `status: "ready"` when the topic ships. The checker compares this file with the pages and the hub. |

Progress keys: the overview `section.setup[data-setup="<key>"]`, the phase list `li[data-phase="<key>/phase-N"]`, the hub track `data-topic="<key>"` and `circle.plot[data-phase="<key>/phase-N"]`, and each quiz `form.quiz[data-quiz="<key>/phase-N"]` all use the same short key (kernel topic: `kernel`; ROS 2: `ros2`).

## Head and header

Lesson pages and the lab-setup page sit three levels deep (`../../../assets/…`); only the topic overview sits two levels deep (`../../assets/…`). Copy this head exactly, adjusting depth and titles:

```html
<!doctype html>
<html lang="zh-CN" data-lang="zh-CN" translate="no">
<head>
<meta charset="utf-8">
<meta name="google" content="notranslate">
<link rel="icon" href="../../../assets/brand/favicon.svg" type="image/svg+xml">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Phase 1 · Nodes &amp; Topics · ROS 2</title>
<link rel="stylesheet" href="../../../assets/style.css">
<script src="../../../assets/theme.js"></script>
<script src="../../../assets/lang.js"></script>
</head>
<body>
<div class="wrap">
  <header class="top">
    <a class="brand" href="../../../index.html"><span class="mark" aria-hidden="true"><img src="../../../assets/brand/symbol.svg" alt=""></span><span class="wordmark">Learning Garden</span></a>
    <a class="crumb" href="../index.html">ROS 2</a>
    <span class="crumb current" aria-current="page">Phase 1 · Nodes &amp; Topics</span>
    <span class="spacer"></span>
    <button class="lang" type="button" title="Switch to English" aria-label="Switch to English">EN</button>
    <button class="theme" type="button" title="切换明暗" aria-label="切换明暗">◐</button>
  </header>
```

`theme.js` then `lang.js` must be the last two scripts in `<head>`, in that order. Scripts at the end of `<body>`: lessons load `diagram.js`, `quiz.js`, `rail.js` (defer), `code.js` (defer); the overview loads `diagram.js`, `progress.js`, `topics.js`, `related.js`.

## Lesson section order

The five Chinese headings 目标, 核心概念, 动画图解, 资料, 参考书目 must appear literally (the checker looks for them). The standard order, each heading as a paired `<h2 id="x" lang="zh-CN">…</h2><h2 id="x-en" lang="en">…</h2>`:

1. `p.meta` (Phase N / total · duration), `h1` with a `span.en` subtitle pair, `p.lede` pair.
2. 目标 / Goals: `div.goals` with an intro span pair and a `ul` of paired `li`.
3. 前置 / Prerequisites: `ul` of paired `li`.
4. 核心概念 / Core concepts: `h3` pairs numbered `1.` `2.` … ; paragraphs, lists, `div.note` pairs; each concept ends with a 延伸阅读 / Further reading pointer to a chapter of a book in the bibliography. When no book in the bibliography covers a concept, the pointer says so plainly and names the documentation page the concept rests on instead (so far only the cloud safety-and-budget concept of the GPU lab-setup page).
5. 对照表 / Comparison: `div.table-wrap > table.cmp`, header cells with `span` pairs; the two compared sides get coloured `th` classes (see Colours).

### Learning devices inside 核心概念

Three containers, each one `div` with paired children (like `div.goals`; the container itself carries no text and no `lang`), whose label is drawn by CSS and follows the language switch:

- `div.crux` — immediately after the 核心概念 / Core concepts heading pair, before concept 1. Two to four sentences that state the problem this lesson answers as a question a reader could ask before knowing the mechanism (what goes wrong without it, what the mechanism must achieve), and one sentence naming which concept answers it. Modelled on the "crux of the problem" box that opens every OSTEP chapter.
- `div.worked` — inside a concept, after the paragraph that states the mechanism. One example walked through with real numbers or one real call traced end to end (a virtual address through the page-table levels, one message through the executor, one warp through a coalesced load, one token through prefill and decode). Paired `p`, a paired `ol` of steps, and a shared `pre` where code or arithmetic helps. At least one per lesson; the numbers are consistent with the diagram captions. Modelled on CS:APP practice problems and the MIT 6.1810 lectures that trace one system call.
- `div.recap` — after the last concept, before 对照表 / Comparison. A paired `ul` of four to six takeaways, each one sentence that could be recalled a week later, then a paired `p` with `<strong>常见误解</strong>` / `<strong>Common misconceptions</strong>` and a paired `ul` of two or three items written as 误解 → 实际 / myth → fact. Modelled on chapter summaries (OSTEP, PMPP) and the misconception callouts in the Arm Learn-the-architecture guides.

None of these adds an `h2`, so the lesson rail is unchanged. They are prose and are paired like all prose. Their labels are the six fixed strings in `assets/style.css`: 先看问题 / The problem first, 走一遍 / Worked example, 要点回顾 / Key takeaways; the misconceptions line inside the recap is `<strong>常见误解</strong>` / `<strong>Common misconceptions</strong>`. A code figure inside `div.worked` is drawn without its header and line numbers (it is arithmetic or a short trace, not a template to copy), so keep those blocks to a few lines and put real commands in the labs.
### Reading aids (2026-11-21)

Three more containers with the same rule (one `div`, paired children, no `lang` on the container, label drawn by CSS). They exist so that a reader who is new to the field can follow the lesson, and so that the lesson points past its own edge. They add to the text; they do not replace or soften the precise prose beneath them. A lesson has all three or none.

- `div.terms` — after the 前置 / Prerequisites list. A paired intro `p`, then a paired `ul` of the terms the lesson leans on (10 to 16), each `<strong>term</strong>` and one or two plain sentences. Define the word as the lesson uses it; no term in a definition that is not itself everyday language or defined above it.
- `div.plain` — directly under every numbered concept heading, one per concept. A single paired `p`: the idea in everyday words through one analogy (a restaurant opening, a shared desk and a bookmark), mapping each part of the analogy to its real name in brackets, and ending by saying what the precise text below adds. No new terms, no numbers that the concept does not state, and no claim the concept itself does not make.
- `div.wider` — after `div.recap`, before 对照表 / Comparison. A paired intro `p` naming what the lesson limited itself to, then a paired `ul` of four to six neighbouring topics. Each item: a bold name, three or four sentences on what it is and why a working engineer meets it, and a source that is free to read (a pinned source file or documentation file first). Every statement in an item is checked against that source, exactly as the Accuracy section requires; a topic another lesson covers is linked, not retold.

Their labels are six fixed strings in `assets/style.css`: 术语速查 / Terms at a glance, 大白话 / In plain words, 再往外一步 / Going wider. The checker requires one `div.plain` per numbered concept when any is present, and at most one `div.terms` and one `div.wider`.

6. 动画图解 / Animated diagrams: two diagrams, `h3` pairs titled (a) and (b); a third, (c), only when a mechanism central to the lesson's crux is otherwise described in prose alone, and never repeating steps that (a) or (b) already animate — cut the older diagram back instead (2026-11-04); when the repeated part is incidental to the new diagram's mechanism (a roofline inset beside a profiling loop), cut it from the new one and point at the older step by number (2026-11-06).
7. 动手实验 / Hands-on labs: `div.lab` with `h3` pairs Lab A and Lab B, `ol` steps, `pre` blocks, and a closing `div.note` pair naming the deliverables.
8. 自测 / Self-check: the quiz.
9. 资料 / Resources: `ul.res`, each `li` with links and a `span.lvl` pair (level and what it covers).
10. 参考书目 / Bibliography: `ol.books`, paired `li` with `span.lvl` chapter mapping.
11. `nav.pn` with the previous and next lesson links.

The lab-setup page keeps the same skeleton but replaces 前置 with 为什么要隔离 / Why isolate and has one diagram.
A lab-setup page whose labs run on the host rather than in a VM uses 为什么在本机做 / Why on this Mac in place of 为什么要隔离 (Parallel Programming). A lab-setup page whose labs are split across tiers uses 为什么这样分层 / Why these tiers (GPU Programming with CUDA). The closing phase of a topic may add two sections after the bibliography and before `nav.pn`: 作品项目 / Capstone and 接下来 / What comes next (the kernel topic's Phase 8 and ROS 2's Phase 7 do this), so the topic ends on the project and the pointers to related topics.

## Bilingual pairing

- Every prose element is a `lang="zh-CN"` element immediately followed by its `lang="en"` twin with the same tag and classes. Nothing visible is left without a language except code, SVG geometry and the `h1` product name.
- The checker requires at least 20 `lang="en"` attributes per lesson and |en − zh| ≤ max(6, 15 %). Pair everything and the counts match on their own.
- A list item that holds a `<pre>` wraps its two prose halves in `span` pairs before the `<pre>`; the `<pre>` is shared.
- Table cells pair inside the cell with `span` pairs.
- SVG labels: paired `<text lang="zh-CN">` and `<text lang="en">` at the same x and y. Keep labels short and at least 11 units in a 900-unit-wide viewBox. On desktop the 928 px diagram column draws them at about 1:1. The SVG in a 390 px phone is only about 330 px wide, which would shrink 11 units to about 4 px, so below 760 px the stepper keeps the SVG at least 720 px wide in a horizontal scroller (11 units at about 8.8 px, 13 at about 10.4 px) and scrolls the lit step into view. A phone reader sees less than half the diagram at once, so any number the reader needs also goes in that step's caption. The scroller fades 32 px at each edge, so the clear middle is about 266 px, about 330 units of a 900-unit viewBox: keep the lit parts of any one step within about 330 units of width, or the stepper's centring leaves an edge of the step inside the fade (Designer, 2026-11-04).
- Never use circled numbers (the glyphs U+2460 to U+2473) anywhere, including captions. Write `1.` or `Step 1`.
- Never use a single quote or apostrophe inside caption text (captions live in single-quoted attributes). Use `’` only in prose, never in captions.

## Hebrew text (2026-12-31, PRD-001 RQ-04 to RQ-06)

Hebrew is the language being learned, not a third interface language. Explanations stay paired zh-CN / en.

- Every piece of Hebrew is a leaf element with both attributes: `<span lang="he" dir="rtl">…</span>` in a sentence, `<p lang="he" dir="rtl">…</p>` for a verse. Only `span`, `p` and `div` carry them: in a table cell, heading, list item or button, put a `span` inside. Not in SVG yet. The page and every container stay left to right; `dir="rtl"` appears nowhere else.
- The element holds only Hebrew letters, points, spaces and simple punctuation. A verse number, bracket or transliteration goes outside it, in its own element, so it keeps its place.
- No Hebrew in attributes, captions or titles.
- Bible translations are study text (`data-study`, see Bible quotations): the Chinese and the English both stay visible in both language modes. `data-study` is for quoted Bible text only, never for explanations.
- The font is "LG Hebrew" in `assets/style.css` (`assets/fonts/hebrew/README.md`). It is a candidate, not a decision, and AC-05 is not met: the README lists every overlap found, and none is fixed. Hebrew is never bold or italic, because the candidate has one weight.
- After a change to the font or these rules, read `docs/authoring/specimens/hebrew.html` in a browser, light and dark, 1440 and 390 px. It is not published.

The checker enforces the first three and the `data-study` attribute's language, on page HTML including inline scripts and styles. It does not read `assets/*.js`: a Hebrew data script needs its own rule when the first one is added. Whether `data-study` marks Bible text or an explanation is for the reviewer.

## Bible quotations (2026-12-31, PRD-001 RQ-10, RQ-11, RQ-17)

One element per verse, never a range: `<p lang="en" data-study data-edition="ESV" data-ref="Ps 23:1">…</p>`.

- `data-edition` is `ESV`, `NASB1995` (both `lang="en"`) or `CUV1919` (`lang="zh-CN"`). `data-ref` uses the verse numbers of that edition, not the Hebrew ones.
- Every page quoting the ESV or the NASB carries that edition's notice in an element with `data-notice="ESV"` or `data-notice="NASB1995"`, visible in both languages (no `lang`, or a zh-CN and an en one). Copy the wording from the publisher's permissions page when the first unit is written; the checker only looks for the publisher's name.
- The checker counts every showing across the site, repeats included: ESV at most 500 (it warns from 400) and at most half of a book, NASB at most 1,000 and never a whole book. A new book needs an entry in `BOOKS`. The publishers' limits on the share of the whole work are not counted; the reviewer checks them, and also looks for what the checker cannot see: a quotation without these attributes, several verses in one element, a verse number past the end of its chapter, or a notice hidden by the stylesheet.
- It reads page HTML only. If verses are ever drawn from a data script, they must be counted there first.

## Below the rail's width (2026-12-31, PRD-001 RQ-14)

Under 1480 px, `rail.js` puts the rail's section list in a fold (`details.page-toc`) above the first `h2`, so a lesson's first `h2` stays a direct child of `.wrap`. On phones the hub's track becomes numbered 44 px buttons (`progress.js`, `.track-links`); write only the drawing, the buttons are made from it.

## Diagrams

```html
<div class="diagram">
  <svg data-diagram viewBox="0 0 900 420" data-interval="2200"
       data-captions='["Step 0 text: the whole picture", "Step 1 …", "Step 2 …"]'
       data-captions-en='["Step 0 …", "Step 1 …", "Step 2 …"]'>
    <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" style="fill: var(--ink-3)"/></marker></defs>
    <g data-step="1"><rect class="box ros" x="30" y="35" width="405" height="52"/><text x="42" y="56" class="mono">…</text></g>
    <path data-step="2" class="arrow" d="M…"/>
  </svg>
</div>
```

- Parts carry `data-step="N"` (several steps: `data-step="1 3"`). Captions length must equal max step + 1; the checker fails otherwise, and `data-captions-en` must have the same length.
- Available classes: `.box`, `.box.<colour>`, `.arrow`, `.arrow.flow` (animated dash), `.lane` (dashed divider), `text.mono`, `text.small`, `.pulse`, and `.hl` (a highlight rect drawn over a static cell inside a `data-step` group, for the one entry of a grid that a step picks; the cell itself stays plain at every other step), and `.bar` (a quantity bar — bytes, time — that lights with its step like a box; never put an `.hl` over a bar or over a box that is already lit). Coloured labels use `style="fill: var(--ros)"`.
- One `marker id="arr"` per SVG is fine; ids do not collide across SVGs because the stepper scopes by element.
- Step 0 describes the whole picture; each step caption explains one highlighted part in one to three sentences.

## Code blocks

`<pre data-lang="sh" data-file="run-sim.sh">…</pre>`. `data-lang` in sh, py, cpp, c, yaml, xml, cmake, swift, metal (the code header shows the value as written); `data-file` optional. HTML-escape `<`, `>` and `&`. Comments inside code may be Chinese. For `sh` blocks the copy button strips leading `$ ` prompts, so a prompt is allowed but not required.

## Quiz

```html
<form class="quiz" data-quiz="ros2/phase-1">
  <div class="q" data-answer="b">
    <p lang="zh-CN">1. 问题</p><p lang="en">1. Question</p>
    <label><input type="radio" name="q1" value="a"> <span lang="zh-CN">…</span><span lang="en">…</span></label>
    <label><input type="radio" name="q1" value="b"> <span lang="zh-CN">…</span><span lang="en">…</span></label>
    <label><input type="radio" name="q1" value="c"> <span lang="zh-CN">…</span><span lang="en">…</span></label>
    <div class="why" hidden><span lang="zh-CN">解释</span><span lang="en">Explanation</span></div>
  </div>
  … four questions …
  <button type="submit"><span lang="zh-CN">检查答案</span><span lang="en">Check answers</span></button>
  <div class="result"></div>
</form>
```

Four questions, three options each, every wrong option plausible, the explanation naming why the others are wrong.

## Colours

Global tokens in `assets/style.css`: `--accent` (sage green), `--linux` (ochre) and `--xnu` (indigo) for the kernel topic, `--ros` (blue) and `--gz` (orange) for ROS 2 and simulation, `--par` (purple, #6b3fa0 / #b48cf0) for Parallel Programming's user space (your threads and the runtimes under them; ochre stays the kernel beneath, and a hot function or a chosen row is marked by a highlight, never by purple), `--cuda` (plum, #8a3b78 light / #e0a0d2 dark) and `--metal` (slate blue, #4b5f8a / #a3b4d6) for GPU Programming with CUDA. Use them as `th.ros`, `.box.ros`, `style="fill: var(--ros)"`. New topics add their own pair next to these, light and dark values both.

A topic colour carries one fixed meaning, the same on every page of the topic (Designer review, 2026-10-31): in the kernel topic ochre is always Linux and indigo always XNU; in ROS 2 blue is always the ROS 2 graph side (nodes, rcl, rmw, DDS), orange always the Gazebo or hardware side, and ochre the kernel beneath; in GPU Programming with CUDA plum is always the NVIDIA/CUDA side, slate blue always the Apple/Metal side, and ochre the kernel beneath. A comparison table gets coloured `th` cells only when its two sides are those two meanings (URDF ↔ SDF, ROS node ↔ Gazebo plugin); a table of executor kinds, QoS profiles or tools uses plain `th`. A roadmap colours one lane or one destination, not every box. Failures, mismatches and errors are marked by a glyph and `--ink-2` text, never by a hue. The hub card illustration uses the brand green only. If a colour would carry no meaning, leave it out.

A wrong quiz answer is marked ✗ in --ink-2; --warn equals the kernel ochre and is not used.

A lit diagram step is a tint, a heavier stroke and a glow; a box with a topic colour keeps that colour when lit (`.box.linux` stays ochre, `.box.cuda` stays plum), so the step never repaints a side in the accent green (2026-11-05). Diagram box borders use `--box-line` (3:1 or better against the diagram frame in both themes); `--line` stays for tables, rules and dashed lanes.

## Accuracy

- No invented APIs, commands, package names, file paths or numbers. If a path is only approximately known, write 大致路径 / approximate path next to it.
- Version facts are pinned to the distribution named in the topic syllabus and dated; anything that may change is marked as checked on a date.
- Bibliography entries are real books with author, title, edition, publisher and year, and the `span.lvl` names the chapters that match the page's concepts. Free online books get their URL.
- Resources are primary sources first: official docs, source files, design articles; then one or two secondary ones with a level label.
- A GitHub source link (`/blob/` or `/tree/`) names a tag or a commit, never `main` or `master`: a branch moves and the file or the line the lesson describes moves with it. Prefer the release tag the topic's syllabus pins; a repo without tags is linked at the commit that was read. The checker rejects a link on `main` or `master` (2026-11-11). The one exception is this repository itself: a practical page links its own `lab/` folder on `main`, because the page and the lab are published together (2026-11-21).

## Practical stage pages (2026-11-21)

A practical stage is a second kind of page. It gives a task and acceptance criteria where a lesson gives an explanation. Every topic has a practical track (Founder, 2026-12-07); the site-wide plan is `docs/authoring/PRACTICAL_TRACKS.md`, and each track has its own syllabus (`KERNEL_PRACTICAL_SYLLABUS.md`, `PARALLEL_PRACTICAL_SYLLABUS.md`, …).

- **Folder and keys**: `topics/<topic>/practical-N-<slug>/index.html`, quiz key `<topic>/practical-N`, and a `p.meta` that reads `实战 N / M · 约 X 周` and `Practical N / M · about X weeks`. The rail, the progress marks and the checker all key on these.
- **Section order**: 任务 / The brief (`div.goals`), 交付物与验收标准 / Deliverables and acceptance, 前置 / Prerequisites, 背景知识 / Background (numbered `h3`, each concept only as far as the task needs), 动画图解 (one diagram), 热身 / Warm-up (`div.lab`, with real output), 正式任务 / The assignment (per task: what it is, the command that reproduces or starts it, what “done” looks like, folded hints, then a folded step-by-step walkthrough), 怎么写 / Writing it up (a template), optionally 参考解法 / Reference solutions, 自测 (four questions), 资料, then `nav.pn`.
- **Acceptance criteria** are numbered, and each one can be checked by someone else from what the learner hands in.
- **Hints and solutions are folded**: `<details class="hint">` with no `lang` on the container, and a `<summary>` that holds a `zh-CN` span and an `en` span. Hints go from where to look to which way to fix; a reader who opens none still has everything the task needs.
- **Every task has a step-by-step walkthrough** (Founder, 2026-12-07: 「需要保证学生能有很详细的过程解释」). It is a `<details class="hint" data-walk>` whose summary reads 「……的分步详解」 / “Step-by-step walkthrough for …”, placed after the hints, so a learner can try first. It writes out the whole process an engineer goes through, as `h4` steps 「第 N 步 · …」 / “Step N · …”. Each step says why it is done (**为什么 / Why**), gives the exact command, shows the real output, says how to confirm the step went right (**怎么确认 / How you know**), and names the usual mistake where there is one (**常见错误 / Common mistake**). The walkthrough goes all the way to the verified fix and the commit; it replaces a separate 参考解法 section, and the reference patches stay in `lab/solutions/`. This relaxes the kernel track's earlier rule of goals without steps.
- **Output** from tools goes in `<pre data-lang="text">`. It is pasted from a real run and the page says once, next to the first block, which run: date, versions, machine. Cut lines are shown as `...`. A result that was not obtained is marked 未运行 / not run and is never written from memory.
- **Steps that act in public** in the learner's name (sending mail to a list, replying to review) are marked 由学习者完成 / done by the learner. Nothing is sent on a learner's behalf.
- **Posting in public is optional.** A stage that touches a public list or service has two finishing routes, and both count as done: a local route that stops before the sending, and a public route that really posts. No acceptance criterion may require the public route. Before the page offers it, the page says what becomes public for good (real name, e-mail address, the mail itself).
- **Lab code** lives in `lab/` next to the page and is checked by a script under `scripts/` that CI can run: the planted problem is reported and the reference fix is clean. Kernel code in a lab passes `scripts/checkpatch.pl --strict`. A track whose labs need hardware that neither the author nor CI has (an NVIDIA GPU for the GPU and LLM-inference tracks) verifies on CPU what can be verified there (compilation, a CPU interpreter, a reference implementation) and marks the rest 未运行 / not run (Founder, 2026-12-07).
- **Hub and overview**: a topic's overview lists the track under `h2#practical` 「实战路线」 / “Practical track”, built stages linked and the rest marked 筹备中 / Planned (or 暂缓 / On hold); the hub card carries one `p.practical-link` pair, “Practical track: M stages, K open”, linking that heading; the last lesson's forward link points at Practical 1.

## Before returning a page

1. `node scripts/check-site.mjs` from the repo root must print `OK`.
2. Render what you changed and read the PNGs: every new or changed diagram with `sh scripts/render-diagram.sh <page> <0|1|2> all` (step 0 at 1440 px light and dark, each lit step at 390 px), and after a stylesheet or header change one page per topic with `sh scripts/render-page.sh <page>`. The scripts find Chrome on macOS or a `chromium` on Linux (`LG_BROWSER` overrides) and write under `.renders/`.
3. `sh scripts/leak-scan.sh --against main <changed pages>`: no page may show more Chinese in English mode than `main`.
4. Report: files written, the checker output, which pages were rendered, and every claim you were not sure of. The full list, with what to look for in a render, is `docs/authoring/VERIFICATION.md`.

## Quantum topic additions (2026-12-07)

- Colour: `--qu` (teal, #0e7490 light / #5ccbe0 dark) always means what quantum theory predicts or what was measured to agree with it; a classical prediction is drawn dashed in `--ink-3` (`.box.classical`, `th.classical`). Wavelength colours in spectra (a red Hα line) are physical colours, not topic colours.
- Interactive simulations: a lesson may add an `h2` 交互模拟 / Interactive simulations after 动画图解, with `div.qsim[data-sim="<name>"]` boxes drawn by `assets/qsim.js` (canvas, no dependencies). Each box holds a paired `noscript` line and is followed by a paired `ul.qsim-try` of things to try. Every formula and constant in `qsim.js` is the one the lesson and its lab code use; control labels are paired spans; canvas text follows the `lg-lang` event and the theme. They do not replace the two stepper diagrams.
- Maths folds: `details.math` inside a concept, a paired `summary` (span pair) and paired step paragraphs, for derivations the main text only states. Optional; the main text must stand without them.
- Unpublished lessons: the overview lists them as `li.soon` without a link or `data-phase`, and the hub track draws `circle.soon` (never `.plot`), so progress counts only published lessons and no link points at a missing page.
- Labs: Python with numpy pinned (see the lab-setup page); outputs on the pages are real runs, with Python and numpy versions and the date stated.
