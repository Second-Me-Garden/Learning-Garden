---
PRD ID: PRD-001
Title: Life category and a trilingual Biblical Hebrew course (Genesis and Psalms), with the site overhaul it needs
Project: LEARNING-GARDEN
PRD Class: Full
Version: v1
Status: Accepted
Owner: CEO
Decision Owner: Founder
Created: 2026-12-22
Last updated: 2026-12-22
Accepted by: Founder
Accepted date: 2026-12-22
Founder decision reference: Founder messages 2026-12-16T20:26Z, 2026-12-22T23:28Z, 2026-12-22T23:33Z (project thread "整改 Learning Garden 并加希伯来语课")
Linked tasks: A-002 (proposed)
Supersedes: none
---

# PRD-001: Life category and a trilingual Biblical Hebrew course

Class: **Full**. This adds a new top-level category, a new course type and a new page type, and touches the hub, shared CSS, the language switch and the checker; R-PRD-1 defaults such work to Full. The 2026-10-30 Exempt status in `docs/agent/PROJECT_BRIEF.md` covers the technical topics only.

## Problem and Evidence

- User problem: the Founder wants to learn Hebrew to read the Old Testament, with Chinese and English side by side, including grammar and pronunciation. The site today only holds technical topics and can show only one of two languages at a time.
- Current evidence (read at `main` 5d907ed, 2026-12-16):
  - `assets/topics.js` has `topics` and `relations` only; there is no category.
  - `assets/style.css` hides every `lang="en"` element in Chinese mode and every `lang="zh-CN"` element in English mode, so Chinese and English can never be visible together.
  - There is no right-to-left handling, no Hebrew font, and no audio code. `scripts/check-site.mjs` types pages by path and lets unknown page types through almost unchecked.
- Verified facts (2026-12-22):
  - The Hebrew text of the Westminster Leningrad Codex is public domain; the Open Scriptures Hebrew Bible lemma and morphology data are CC BY 4.0 (https://github.com/openscriptures/morphhb).
  - NASB terms (https://www.lockman.org/permission-to-quote-copyright-trademark-information/, read 2026-12-22): quoting is allowed without written permission up to and including 1,000 verses, provided the verses are not a complete book, are not more than 50% of the total text of the work, and no more than 1,000 verses are stored in an electronic retrieval system. A copyright notice is required on the title page, copyright page or the section quoting it, naming only the years of the edition quoted.
  - ESV terms (https://www.crossway.org/permissions/): quoting is allowed without a license up to and including 500 verses, provided the quoted verses are not more than half of any one book, not 25% or more of the total text of the work, and not in a commentary or biblical reference work. A copyright notice is required. The ESV may not be quoted in a publication released under a Creative Commons license. The repository has no license file.
- Assumptions:
  - The original 1919 Chinese Union Version (和合本) text is public domain, and the 1988 新标点和合本 is not; the exact source file is to be verified before the first lesson.
  - A course page with explanations, glosses and grammar is not a "commentary or biblical reference work" in Crossway's sense; this is to be kept true by design (RQ-10).

## Target User

- Primary user: the Founder, a single learner who reads Chinese and English, starting Hebrew from zero.
- Context: personal study on a Mac and an iPhone; the site is public on GitHub Pages; no accounts, no server.

## Goal and Value

- Desired user outcome: read Genesis 1–3, 12, 22 and Psalms 1, 8, 19, 23, 121, 139 in Hebrew with understanding of each word and form, and pronounce them.
- Value: a second kind of learning (Life) next to the technical topics, without breaking any existing lesson, link or saved progress.

## User Scenarios and States

### Primary Scenario

1. On the hub the learner sees Tech and Life sections and a "continue learning" card for the lesson last opened.
2. The learner opens the Hebrew course, sees its units and where they stopped.
3. In a unit, each verse shows the Hebrew with vowel points, a transliteration, a word-by-word gloss, the 和合本 and the ESV; explanations follow the Chinese/English switch.
4. The learner reads the grammar points, does the exercises (choice, typing with an on-screen Hebrew keyboard, ordering, matching) and the self-test; finished items join a review queue.

### Required States

- Happy path: as above, in light and dark, at 1440 px and 390 px.
- Empty state: Life with the course still being built shows the course as "planned"; the continue card is hidden when there is no saved progress.
- Loading state: none beyond the static page; item data is a local script.
- Error/recovery state: if the Hebrew font fails to load, the system Hebrew font is used and vowel points stay visible; corrupt saved progress is ignored, not fatal.
- Permission-denied state: not applicable (no accounts). Storage disabled: pages work, progress is not saved.
- Responsive/accessibility: Hebrew elements carry `lang="he" dir="rtl"`; controls are at least 44 px; reduced motion and high contrast are honoured as today.

## Requirements

| ID | Requirement | Priority | Evidence / Reason |
| --- | --- | --- | --- |
| RQ-01 | Categories are data in `assets/topics.js` (Tech holds the six existing topics, Life holds Hebrew); they never appear in a URL. | Must | Keeps all 74 existing addresses. |
| RQ-02 | The hub groups courses by category, adds a "continue learning" card, and shows compact cards in two columns at wide widths. | Must | Both Designer reviews. |
| RQ-03 | Every existing page address, anchor and saved-progress key (`lg-quiz:*`, `lg-setup:*`, `lg-lang`, `lg-theme`) keeps working. | Must | No progress may be lost. |
| RQ-04 | Hebrew is the language being learned, not a third interface language. Explanations follow the existing Chinese/English switch; study items always show Hebrew, transliteration, gloss, 和合本 and ESV together. | Must | Founder decision 5 (as recommended). |
| RQ-05 | Hebrew appears only in leaf elements with `lang="he" dir="rtl"`; the page itself stays left-to-right; numbers and brackets next to Hebrew are direction-isolated. | Must | CTO probe showed reordering without isolation. |
| RQ-06 | The site ships a self-hosted OFL Hebrew font with full vowel-point support, loaded only for Hebrew characters, with its license file. | Must | Same pattern as Fraunces. |
| RQ-07 | Pronunciation uses the modern Israeli reading; each word has a transliteration and IPA with one stress-marking convention site-wide. The first version has no audio. | Must | Founder decisions 1 and 4. |
| RQ-08 | A new page type `unit` (`topics/hebrew/unit-N-<slug>/`) with its own page contract and checker rules, separate from technical `phase` pages. | Must | Avoids technical-lesson rules. |
| RQ-09 | Exercises beyond single choice: typing (with an on-screen Hebrew keyboard), ordering, matching; completion is stored in the existing `lg-quiz` format. | Must | Hub progress needs no change. |
| RQ-10 | ESV use stays within Crossway's no-license terms: the checker counts ESV verses site-wide and fails above 500, fails if any book exceeds half, and the ESV notice appears on every page quoting it. No Creative Commons license is added to the repository while the ESV is quoted. | Must | crossway.org/permissions, 2026-12-22. |
| RQ-17 | English translations: the ESV is shown up to its limit; passages past the ESV limit use the NASB 1995, chosen for its closeness to the Hebrew, up to Lockman's full no-permission limit of 1,000 NASB verses site-wide (no complete book, at most 50% of the work, notice naming 1995 only). The checker counts NASB verses as it counts ESV verses and fails above 1,000. Genesis (1,533 verses) and Psalms (2,461) cannot be covered whole, so passages are chosen by importance in the syllabus. What follows both budgets is decided by the Founder later. | Must | Founder 2026-12-22T23:55Z and 23:56Z; lockman.org, 2026-12-22. |
| RQ-11 | Chinese Bible text is the 1919 和合本 from a verified public-domain source; the Hebrew is WLC; OSHB data, if used, is credited. Every text block names its source. | Must | License facts above. |
| RQ-12 | Psalms show both the Hebrew and the English/Chinese verse numbers where they differ. | Must | Hebrew counts superscriptions as verse 1. |
| RQ-13 | A review page schedules items for spaced review and can export and import its data. | Should | Saved review data is hard to rebuild. |
| RQ-14 | Lesson pages below 1480 px get an "on this page" section navigation; hub track links reach 44 px on phones; dark-mode secondary text contrast is raised. | Should | Both Designer reviews. |
| RQ-15 | No build step: pages stay hand-written HTML plus data scripts rendered in the browser; the site still opens from a clone. | Must | Founder decision 2; 2026-10-30 decision. |
| RQ-16 | Life uses the existing Garden palette; it is set apart by its section title and its own line-art motif, not a new accent colour. | Must | Founder decision 3. |

## Scope

In scope:

- The hub, data model, language/RTL foundation, font, `unit` page type, exercise types, checker hardening and the review page.
- The Hebrew course: an overview page and units covering the alphabet and vowel points, then Genesis 1–3, 12, 22 and Psalms 1, 8, 19, 23, 121, 139 (about 200–300 verses) as the first release; later units extend to further passages of Genesis and Psalms chosen by importance, within the ESV 500 and NASB 1,000 budgets.
- Each translation's share of the course text stays inside its publisher's limit (ESV under 25%, NASB at most 50% of the work); the course's own explanations and glosses carry most of the text.

## Non-Goals

- Hebrew as an interface language; a right-to-left page layout.
- Modern conversational Hebrew; cantillation marks beyond an optional introduction.
- Audio in the first version; browser speech synthesis.
- A new accent colour for Life; a build step or framework.
- Rewriting the existing technical lessons.
- Any account, server, analytics or external fetch.

## Success Metrics or Signals

| ID | Metric or observable signal | Baseline | Target | Measurement boundary |
| --- | --- | --- | --- | --- |
| SM-01 | Existing pages still pass the checker | `Checked 74 pages. OK` | Same count plus new pages, OK | `node scripts/check-site.mjs` on each PR |
| SM-02 | ESV verses quoted site-wide | 0 | At most 500, warn at 400 | Checker counter |
| SM-03 | Units the Founder finishes with a passed self-test | 0 | All units in scope | `lg-quiz:he/*` in the Founder's browser |

## Acceptance Criteria

| ID | Acceptance criterion | Critical | Verification evidence expected |
| --- | --- | --- | --- |
| AC-01 | All 74 existing addresses and the 67 quiz keys in the baseline list still resolve; saved progress seeded into a page copy still shows on the hub. | yes | Baseline diff empty; render with seeded storage. |
| AC-02 | The hub shows Tech and Life sections in both languages, light and dark, 1440 and 390 px. | yes | Page renders read by a Designer. |
| AC-03 | In a unit, with the switch on either language, each verse shows Hebrew, transliteration, gloss, 和合本 and ESV; explanations show one language only. | yes | Headless probe counting visible parts per verse in both modes. |
| AC-04 | Hebrew is right-aligned and right-to-left only inside Hebrew elements; nothing else flips; numbers and brackets keep their order. | yes | Computed-style probe and renders. |
| AC-05 | Vowel points render without clipping or overlap in the shipped font on Chrome headless, and the Founder confirms on iPhone Safari. | yes | Specimen page renders; Founder check. |
| AC-06 | The checker fails a test page with 501 ESV verses, a test page with 1,001 NASB verses, a page missing the ESV notice, a Hebrew character outside a `lang="he"` element, and an unknown page type. | yes | Checker self-tests. |
| AC-07 | Each exercise type has one passing and one failing case; completion writes `lg-quiz:he/unit-N`. | yes | Probe results. |
| AC-08 | Every Bible text block names its source edition; the 和合本 source is documented as the 1919 text. | yes | Reviewer pass against the sources. |
| AC-09 | Every grammar statement and gloss in a unit is checked against a named source by a Reviewer who did not write the unit. | yes | Reviewer report per unit. |
| AC-10 | No page loads anything from another host. | yes | Extended external-resource check. |

## Constraints and Dependencies

- Product constraints: no build step; no external fetches; `main` is PR-only with the `site integrity` check; each merge publishes; the Founder merges each PR.
- Dependencies: a verified public-domain 1919 和合本 source; a chosen OFL Hebrew font after a specimen read; the ESV text entered by hand from a lawful copy within the limit.
- Required decisions: all five recorded below.

## Risks and Assumptions

| Item | Type | Owner | Resolution / stop condition |
| --- | --- | --- | --- |
| ESV limit reached as the course grows | risk | Main Agent | At 400 ESV verses, warn the Founder; further passages switch to NASB 1995 (RQ-17). |
| NASB budget reached | risk | Founder | At 800 NASB verses, warn the Founder; the next source (more NASB within Lockman's 1,000, a permission request, or ASV 1901) is the Founder's decision. |
| NASB 1995 versus NASB 2020 | assumption | Founder | 1995 recommended as the more literal edition; the Founder may choose 2020, which changes only the notice year and the text source. |
| 和合本 source turns out to be the copyrighted 1988 punctuation | risk | Main Agent | Stop the first lesson until a 1919 source is verified. |
| Vowel points render differently in Safari | risk | Designer | Founder checks the specimen on iPhone before units ship. |
| Course pages counted as a "reference work" by Crossway | assumption | CEO | Keep pages as lessons; no verse-by-verse commentary of whole chapters beyond the quoted passages. |

## Open Questions

| Question | Decision owner | Needed by | Status |
| --- | --- | --- | --- |
| Audio source for a later version (human recording or generated) | Founder | Before the audio PR | Open |
| Which OFL Hebrew font | Designer | PR 4 | Open |

## Release Boundaries

- This PRD defines product requirements only.
- Implementation, production, credentials, Git, promotion, release, and external-service actions require their own task and approval boundaries.
- Rollout: eight PRs in order (checker hardening; data model; hub; language/RTL foundation; unit page type and first unit; audio, deferred; lesson navigation and contrast; review page), then one or two units per PR. No Hebrew content is public before the fifth PR. Each PR gets an independent Reviewer before the Founder merges (R-AP-11).

## Requirement Traceability

| Requirement / acceptance ID | Technical plan | Delivery task | Review / QA evidence |
| --- | --- | --- | --- |
| RQ-01 to RQ-17 / AC-01 to AC-10 | Overhaul plan of 2026-12-16 (four read-only reviews) | A-002 (proposed) | Pending |

## Decision and Acceptance

- CEO decision: class Full; scope as above.
- Founder decision required: yes (product direction and taste).
- Founder decision reference:
  - 2026-12-16: 「添加一个生活类的大类，需要添加一个希伯来语的学习，需要三语学习，中文，英文，希伯来文。需要包括语法，发音。」
  - 2026-12-22: 「可以用旧约的创世纪和诗篇来作为希伯来文的学习。其中可以包括和合本和ESV。」
  - 2026-12-22: 「那么没有ESV 的内容的可以换成 NVSB 吗，需要一份贴近希伯来原文的英文译本」 (read as NASB), then 「那就NASB采用另外500节吧。剩下的再说」, then 「那行，NASB用完上限，如果不能覆盖两本书的话，那最好，如果不能，则挑选重要的来」, giving RQ-17.
  - 2026-12-22: 「那就开始吧」, accepting the recommendations: modern Israeli reading pronunciation; no build step; no Life accent colour; no audio in the first version; explanations keep the Chinese/English switch.
- Accepted version: v1, by the Founder's 「那行」 (2026-12-22T23:57Z) in reply to the request to accept this PRD, with the NASB change folded in.
- Non-blocking residual questions: audio source; font choice.

## Change Log

After acceptance, do not edit the original semantic content or acceptance evidence. Without a new version, add only append-only change-log/addendum/reference-integrity entries or a state transition to `Superseded` / `Archived`.

| Date | Version | Status | Change | Decision owner |
| --- | --- | --- | --- | --- |
| 2026-12-23 | v1 | Accepted | Addendum (no change to v1 requirements): long-term direction from the Founder, 「如果有重要的部分，则用这1500节来。其他的可以用和合本来」; whole-Old-Testament scope is recorded in `docs/authoring/HEBREW_SYLLABUS.md` and needs a v2 draft before work beyond Genesis and Psalms | Founder |
| 2026-12-22 | v1 | Accepted | Addendum (no change to requirements): passage selection principle from the Founder, 「挑选重要的时间线来。主要是学习歌颂赞美主的部分。还有非常重要的部分」; the passage plan lives in `docs/authoring/HEBREW_SYLLABUS.md` | Founder |
| 2026-12-22 | v1 | Accepted | Accepted by the Founder (「那行」, 23:57Z); RQ-17 budget raised to Lockman's 1,000 NASB verses, passages chosen by importance | Founder |
| 2026-12-22 | v1 | Review | RQ-17 budget set to 500 NASB verses; later sources left to the Founder | CEO |
| 2026-12-22 | v1 | Review | Added RQ-17 (NASB 1995 past the ESV limit) before acceptance, on the Founder's request | CEO |
| 2026-12-22 | v1 | Review | Initial draft from the 2026-12-16 overhaul plan and the Founder's decisions | CEO |
