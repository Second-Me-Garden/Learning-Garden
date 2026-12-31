# Hebrew font

`Cardo-Regular.ttf`, SIL Open Font License 1.1 (`OFL.txt`), byte-identical to
https://github.com/google/fonts/blob/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/cardo/Cardo-Regular.ttf
(sha256 `bcb81f376f1c3892c7026dabf2beafbd1a7ee8ae95d132ee7d4ff7d7c3988261`, copied 2026-12-31).

**A candidate, not a decision.** PRD-001 lists the font as an open question, and AC-05 (no clipping or overlap in
Chrome, then the Founder's check on iPhone Safari) is **not met**: the overlaps below are not fixed, and the iPhone
check has not been made. To change the font, replace this folder and the one `@font-face` named "LG Hebrew" in
`assets/style.css`, then read `docs/authoring/specimens/hebrew.html`.

Overlaps in Cardo, found on 2026-12-31 by rendering the Westminster Leningrad Codex text of Genesis and Psalms
without cantillation in headless Chromium, by the author and by an independent reviewer. "Planned" lists the places in
the chapters of `docs/authoring/HEBREW_SYLLABUS.md` (Hebrew verse numbers).

| Letters | Count | Planned | What is seen |
| --- | --- | --- | --- |
| Sin with holam (שֹׂ) | 31 | Gen 50:20, Ps 19:14, 29:9, 34:22 | the two dots merge into one, so the holam cannot be seen |
| Final kaf, dagesh, qamats (ךָּ) | 25 | Gen 12:1, Ps 22:23, 63:2, 139:8, 139:15, 145:2 | the dagesh touches the qamats; readable |
| Jerusalem with two vowels under the lamed (יְרוּשָׁלִַם) | 17 | Ps 51:20, 147:2, 147:12 | hiriq on patah (6 times) looks like a qamats, another vowel; hiriq on qamats (11 times) disappears into it |
| Final nun, qamats (ןָ) | 12 | Gen 37:7 | the vowel crosses the stem |
| Final kaf, dagesh, shva (ךְּ) | 11 | Gen 37:35, 45:14, 45:15, 50:1, 50:17 | the dots touch |
| Lamed, dagesh, holam (לֹּ) | 6 | none | the holam runs into the letter |
| Points of neighbouring letters (לִזְקֻנָֽיו, וּקְנַֽז, וּמְיֻדָּֽעִי) | about 4 | not checked | they touch |
| Lamed, rafe, hiriq, meteg (Ps 119:99) | 1 | none | hiriq and meteg join |

U+034F or U+200C between the two vowels of Jerusalem changes nothing in Chromium.

The other candidates:

| Font | Result |
| --- | --- |
| Noto Serif Hebrew | every character present; keeps the dots of שֹׂ apart; draws the meteg on top of the vowel (הָאָֽרֶץ), thousands of times; stacks the vowels of Jerusalem |
| Frank Ruhl Libre | keeps the dots of שֹׂ apart; meteg close to or touching some vowels (hundreds of times or more, depending on the measure); stacks the vowels of Jerusalem; no U+05C4 and U+05C5 (the rare dots over and under letters) |
| David Libre | no meteg (U+05BD) |

No candidate is free of overlaps.
