# Hebrew font

`Cardo-Regular.ttf`, SIL Open Font License 1.1 (`OFL.txt`), byte-identical to
https://github.com/google/fonts/blob/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/cardo/Cardo-Regular.ttf
(sha256 `bcb81f376f1c3892c7026dabf2beafbd1a7ee8ae95d132ee7d4ff7d7c3988261`, copied 2026-12-31).

Provisional (PRD-001 lists the font as open): it becomes final once the specimen
(`docs/authoring/specimens/hebrew.html`) is confirmed on iPhone Safari (AC-05). To change it, replace this
folder and the one `@font-face` named "LG Hebrew" in `assets/style.css`.

Compared on 2026-12-31 against the Westminster Leningrad Codex text of Genesis and Psalms without cantillation
(740 distinct letter-and-point groups), rendered in headless Chromium:

| Font | Result |
| --- | --- |
| Cardo | every character present; meteg sits beside the vowel; two faults, below; one weight, 400 KB |
| Noto Serif Hebrew | every character present; meteg is drawn on top of the vowel (הָאָֽרֶץ), in thousands of places |
| Frank Ruhl Libre | no U+05C4 and U+05C5 (the rare dots over and under letters) |
| David Libre | no meteg (U+05BD) |

Known faults of Cardo, counted over both books:

- Jerusalem written with two vowels under the lamed (יְרוּשָׁלִַם), 17 times, all in Psalms (among the planned ones, 51 and
  147): the hiriq is drawn on the patah and the pair looks like a qamats, which is a different vowel. Noto Serif Hebrew
  and Frank Ruhl Libre also stack the two. U+034F or U+200C between the vowels does not help. Settle this before a
  unit prints that word.
- Final kaf with dagesh and qamats (ךָּ), 25 times: the dagesh touches the qamats; still readable.
