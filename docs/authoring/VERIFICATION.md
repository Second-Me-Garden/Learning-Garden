# Verification

How a change to this site is checked before it is merged. `node scripts/check-site.mjs` is the structural
check that CI runs; the rest reads the rendered pages, which CI does not do. All of it runs on any machine
with Node 18 or later (22 for `probe-header.mjs`) and a headless Chromium: on macOS Google Chrome is found on its own; on Linux install
`chromium` (Debian/Ubuntu: `apt-get install chromium`, or `npx playwright install chromium`) and, when it is
not on the PATH, point `LG_BROWSER` at the binary. The scripts write only under `.renders/` (gitignored) and
never inside `topics/` or `assets/`.

## Before any pull request

1. `node scripts/check-site.mjs` prints `OK`: links resolve, every page matches a registered page type,
   nothing is loaded from another host (pages and `assets/`), every diagram has paired captions whose length
   matches its steps, every lesson has the three learning devices, zh-CN and en block counts agree, no
   circled-digit glyph anywhere, no quiz key is shared by two pages, every `data-phase` id on a topic page
   matches a quiz key, Hebrew and quoted Bible verses follow the contract (verse limits and notices included),
   `assets/topics.js` agrees with the pages and with the hub's category sections and
   cards, and `docs/authoring/SITE_BASELINE.txt` lists exactly the pages, quiz keys and setup
   keys on the site: a line that disappears fails, and so does a new page or key that is not listed yet.
   A new page or key is listed with `node scripts/check-site.mjs --write-baseline`; that command refuses to
   drop a line, so a deliberate removal or rename also needs `--allow-removals`. The baseline diff is shown
   in the PR.
   After changing the checker, `node --test scripts/check-site.test.mjs` must pass; a new rule gets a test
   that breaks a real page to make it fire.
2. `sh scripts/leak-scan.sh --against main <every changed lesson page>`: the visible Han count in English
   mode must not rise on any page (delta 0). Some Chinese is legitimate in English mode, so the comparison is
   against `main`, not against zero; the zh-CN control column must be large.
3. For every new or changed diagram: `sh scripts/render-diagram.sh <page> <0|1|2> all` and read every PNG
   (step 0 at 1440 px light and dark, each lit step at 390 px). Repeat with `zh-CN` when Chinese labels
   changed. What to look for:
   - at 390 px nothing lit sits inside the 32 px fade bands at the two edges (a lit step fits 330 viewBox
     units, see the contract's width budget);
   - no label overlaps a box or another label, no text runs past its box;
   - a lit box keeps its topic stroke (ochre, indigo, blue, orange, purple, plum, slate) and a quantity bar
     lights with its step (`.bar`); `.hl` only on picked grid cells;
   - the caption names exactly the parts that are lit, numbers in the caption match the drawing, and the
     English caption says what the Chinese one says.
4. After a stylesheet, header or hub change: `sh scripts/render-page.sh <page>` on one lesson per topic and
   the hub, light and dark and the 390 px phone layout, and read them. No script here covers these, so check them
   in a phone-sized window, in both languages: no page is wider than the screen; a link in the section list lands
   its heading below the docked header; and the header's buttons stay on screen.
5. After a change to `assets/rail.js`, `style.css` or the lesson header: `sh scripts/probe-rail.sh` must end
   with exit code 0, `mismatch=0` and `missing=0`. All pages take a few minutes; to split them, pass page paths
   and give each part its own copy of the repository, and keep each part's exit code (a pipe hides it).
   After a change to the header or its docking in `assets/diagram.js`: `node scripts/probe-header.mjs` (about two
   minutes) must exit 0. It uses a fixture page, the home page and one lesson, so it does not replace looking at the other pages.
6. Facts: every number on a page is traceable to the page's own lab output or a named primary source at the
   pinned version in the topic's syllabus; a version pin is fetched live (release page, tag list, registry)
   before it is written down; a claim that could not be checked is marked for the reviewer, never smoothed
   over.

## Where the pieces run

| Check | Script | Needs |
| --- | --- | --- |
| Structure, captions, devices, glyphs | `scripts/check-site.mjs` | Node (CI runs it) |
| Ledger consistency (docs/agent) | `scripts/check-task-status-reconciliation.mjs` | Node |
| English-mode leak scan, with baseline | `scripts/leak-scan.sh` | Node, Chromium, git |
| One diagram, one step or the review set | `scripts/render-diagram.sh` | Chromium |
| Whole page, light / dark / phone | `scripts/render-page.sh` | Chromium |
| Header docking | `scripts/probe-header.mjs` | Node 22, Chromium |
| Rail reading-band behaviour | `scripts/probe-rail.sh` + `scripts/lib/probe-rail.js` | Chromium |

Measured lab numbers are a different matter: the Metal twins, the `sample` profiles and the NEON and OpenMP
timings on the pages were measured on the Founder's Apple Silicon Mac and can only be re-measured there; the
CUDA and SGLang cloud labs need a GPU account and stay marked 未运行 / not run until one exists. A Linux
sandbox verifies pages; it does not produce lab numbers.

Exception, from 2026-12-07: the `parallel labs` workflow (`.github/workflows/parallel-labs.yml`) extracts
the code of the Parallel Programming lab setup, Phase 5 and Phase 7 pages with `scripts/extract-lab-code.mjs`
and runs it on GitHub runners: `macos-26` and `macos-15` (virtual M1, 3 cores) for the OpenMP commands as the
pages write them, `ubuntu-24.04-arm` (Neoverse-N2, PMU exposed) for the GCC, libomp and perf runs, and
`ubuntu-24.04` for x86. It runs on a push to a branch that touches those pages, or by hand. Its numbers go on
the pages labelled as runner output with the date and machine, never as lab-Mac numbers; the macOS runner
timings are too noisy to quote and only prove that the commands, thread counts and checksums are right.

## Output names

`.renders/diagrams/<topic>-<page>-d<diagram>-<lang>-<theme>-s<step>-<width>.png`,
`.renders/pages/<topic>-<page>-<lang>-<theme>-1440.png` and `-phone390.png`, `.renders/rail-probe.txt`.
Delete `.renders/` whenever you like; everything in it is regenerated.

Practical stages (from 2026-12-07) are run by the author, not on the lab Mac: the kernel track in the Linux
sandbox (cross-built arm64, QEMU) and on GitHub (`kernel-labs.yml`), the parallel track in the Linux sandbox
and on GitHub (`parallel-practical.yml`, which runs `scripts/parallel-labs/bug-range.sh` on x86 and arm64
Linux and on macos-15 and macos-26). A practical page says next to its first output block which machine
produced it; quoted macOS runner timings are limited to showing direction, as above.
