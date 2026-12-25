# Authoring format (fragments → build.py → two HTML files)

All content is written as HTML fragments in `<material>/_study_build/`. Never hand-write the CSS/JS
or the page shell — `build.py` inlines `assets/study.css` + `assets/study.js` into the templates.

```
_study_build/
  profile.md            interview answers for this subject (reuse on later runs)
  meta.json             title, outputs, source keys
  outline.md            coverage map: every source page → section id
  extracted/            output of extract_material.py (text/, pages/, images/, inventory.json)
  guide/NN-slug.html    one file per chapter (or per section for big chapters), filename order = page order
  exam/00-intro.html    optional, placed BEFORE the auto-collected hard questions
  exam/50-mixed.html    cross-chapter hard MCQs (Part B)
  exam/60-written.html  written questions (Part C)
```

## meta.json
```json
{
  "title": "DB2",
  "subtitle": "Chapters 1–5 · Prof. X · built from lecture slides + book questions",
  "exam_subtitle": "All hard MCQs + cross-chapter challenges + written questions in exam style",
  "dockey": "db2",
  "lang": "en",
  "exam_minutes": 120,
  "mock_size": 30,
  "guide_out": "DB2 - Study Guide.html",
  "exam_out": "DB2 - Exam Practice.html",
  "written_chapters": ["CH2","CH3","CH4"],   // optional: professor says written part only from these
  "question_bank": false,                    // optional: no question bank → no Book/Not-from-book labels; omit "origin"
  "true_false": false,                       // optional: the exam has NO True/False → none allowed (check.py errors)
  "sources": { "CH1": "Chapter 1 Transaction Management.pdf", "BOOK": "Interactive Book MCQs and Model Answers.pdf" }
}
```
`sources` keys must equal the keys used in citations (`CH1 p.12`). File paths are relative to the
material folder, exactly as in `extracted/inventory.json`. `dockey` namespaces saved scores — never
change it after the user starts using the file.

## Chapter header (no nested `<div>` inside it)
```html
<div class="chapter-head" id="ch1" data-nav="Ch 1 · Transactions">
  <h1>Chapter 1 — Transaction Management &amp; Concurrency Control</h1>
  <p>Big picture in 1–2 sentences: what problem this chapter solves and how the sections connect.</p>
</div>
```
`data-nav` = short label shown in the sidebar group.

## Section (one per teachable topic, ≈ 1–6 source pages)
```html
<section class="topic" id="ch1-acid" data-nav="1.2 ACID properties">
  <h2>1.2 Transaction Properties — ACID</h2>
  <p>A <span class="term">transaction</span> must satisfy four properties <span class="src">CH1 p.8–9</span> …</p>

  <div class="box def"><span class="box-t">Definition</span>
    <p><b>Atomicity</b> — <mark>all operations of the transaction complete, or none do</mark>. <span class="src">CH1 p.8</span></p>
  </div>

  <div class="table-wrap"><table>
    <thead><tr><th>Property</th><th>Guarantees</th><th>Violated when…</th><th>Enforced by</th></tr></thead>
    <tbody><tr><td>Atomicity</td><td>all-or-nothing</td><td>crash midway leaves half an update</td><td>transaction log / rollback</td></tr></tbody>
  </table></div>

  <div class="box example"><span class="box-t">Worked example</span> … step by step … </div>
  <div class="box exam"><span class="box-t">Exam tip</span> The book asks this as … </div>
  <div class="box warn"><span class="box-t">Common mistake</span> Durability ≠ Consistency because … </div>
  <div class="box mnemonic"><span class="box-t">Memory aid</span> … </div>
  <div class="box conflict"><span class="box-t">Material conflict</span> Slides (CH2 p.4) say X, book answer key says Y. For the exam, write … </div>
  <div class="box ext-box"><span class="box-t">Beyond the material</span> Extra intuition that is NOT in the files. </div>
  <p>Inline outside-material phrase: <span class="ext" title="Not in the material">real systems such as PostgreSQL use WAL</span>.</p>

  <div class="recall">
    <details><summary>What does the I in ACID stand for?</summary>Isolation — concurrent transactions don't see each other's intermediate data.</details>
  </div>

  <div class="box summary"><span class="box-t">Section summary</span><ul><li>…</li></ul></div>

  <div class="quiz" id="q-ch1-acid" data-kind="standard" data-title="Check yourself — ACID"><script type="application/json">
  [
    {"q":"Which property guarantees that committed changes survive a crash?",
     "options":["Durability","Consistency","Isolation","Atomicity"],
     "answer":0,
     "why":["Correct: durability = committed effects are permanent.","Consistency is about integrity constraints holding before and after.","Isolation is about concurrent transactions not interfering.","Atomicity is all-or-nothing execution, not survival after commit."],
     "explain":"Durability is the 'D': once COMMIT succeeds, the changes are permanent even after a failure (they are in the log).",
     "covers":"ACID — durability","src":"CH1 p.9"}
  ]
  </script></div>

  <div class="quiz" id="qh-ch1-acid" data-kind="hard" data-title="Hard challenge — ACID"><script type="application/json">
  [ … same schema, harder … ]
  </script></div>
</section>
```

### Rules
- Every `section.topic` needs a **stable unique id**, an `<h2>`, one `data-kind="standard"` quiz and one
  `data-kind="hard"` quiz (use `data-noquiz` only for a pure overview/cheat-sheet section).
- Quiz ids must be unique and stable (`q-<section>`, `qh-<section>`) — saved scores are keyed by them.
- **Cite every point** with `<span class="src">KEY p.N</span>`. These are **hidden on the page** (the user doesn't want page refs shown) but the coverage check needs them, so always write them. The `src` field in quiz JSON is hidden too.
- Citation format: ranges `p.3–5`, lists `p.3, 7`. The
  coverage check depends on it.
- Use `.ext` / `.box.ext-box` for **anything not stated in the material** (extra intuition, real-world
  examples you invented, analogies, facts from general knowledge). If unsure whether it's in the files, grep the extracted text.
- Wrap tables in `<div class="table-wrap">`. Transaction/time-line style tables: `<table class="schedule">`. Mark the step where it goes wrong with `<tr class="bad">`, a correct final row with `<tr class="good">`, and key values with `<td class="hl">` (wrong) / `<td class="ok">` (right).
- Diagram helpers: `.flow` (steps with `<div class="step"><b>Title</b>text</div><div class="arrow">→</div>`),
  `.cards` (grid of mini-cards), inline `<svg>` inside `<figure>` (use `currentColor` and
  `var(--accent)` etc. in `stroke`/`fill` so it works in dark mode), `<details class="more">` for optional depth.
- Original figure from the slides: `<figure class="orig"><img src="img:extracted/images/CH1/p12-0.png" alt="…"><figcaption>Slide figure, CH1 p.12</figcaption></figure>` — build inlines it.

## Quiz JSON schema (per question)
| field | required | meaning |
|---|---|---|
| `q` | yes | question HTML (may contain `<code>`, a small `<table>`) |
| `options` | yes | array of option HTML strings |
| `answer` | yes | **0-based index into `options`** (original order; display order is shuffled) |
| `why` | yes | array aligned with `options`: why each option is right / wrong |
| `explain` | yes | the full explanation of the right answer (teach the point, not just restate it) |
| `covers` | yes | the point tested — shown as "review: …" when answered wrong |
| `src` | yes* | citation, e.g. `"CH1 p.12"`; omit only for outside-material questions |
| `origin` | yes if the subject has a question bank | `"book"` = taken from the book/question bank (verbatim or near-verbatim), `"new"` = written by Claude. Shown as a green **Book** / amber **Not from book** badge |
| `outside` | no | `true` if the question needs knowledge outside the material (gets the badge) |
| `type` | no | `"tf"` for True/False (options `["True","False"]`, never shuffled) |
| `noshuffle` | no | keep order (needed for "All of the above"/"Both A and B" options) |

Never write "option B" / "A)" in `why`/`explain` — options are shuffled. Refer to the option by content.
JSON must not contain the literal `</script` — write `<\/script`.
Use `&lt;` for a literal `<` inside HTML strings (e.g. `price &lt; 100`).

## Exam fragments: start each with its own chapter-head
Each exam fragment begins with a header so it gets its own group in the index:
`<div class="chapter-head" id="part-b" data-nav="Part B · Cross-chapter"><h1>Part B — Cross-chapter challenge</h1><p>…</p></div>`
(Part A, the auto-collected hard questions, gets its headers from build.py.)

## Written questions (exam file)
```html
<section class="topic" id="written-ch1" data-nodone data-nav="Written · Ch 1">
  <h2>Written questions — Chapter 1</h2>
  <div class="written" id="w-ch1-1" data-marks="4">
    <div class="w-q">Define a transaction and explain the four ACID properties. <span class="tag book">Book</span> <span class="src">CH1 p.8</span></div>
    <!-- questions Claude wrote use <span class="tag gen">Not from book</span> -->
    <div class="w-answer"><p>Model answer written exactly the way the exam expects…</p></div>
    <ul class="w-rubric">
      <li data-marks="1">Defines transaction as a logical unit of work, completed or aborted entirely</li>
      <li data-marks="1">Atomicity + Consistency correctly explained</li>
      <li data-marks="1">Isolation correctly explained</li>
      <li data-marks="1">Durability correctly explained</li>
    </ul>
  </div>
</section>
```
Rubric `data-marks` must sum to the question's `data-marks`. The page gives a textarea, a reveal
button, tick-boxes for the rubric and a running self-score.

## Cross-chapter MCQs (exam/50-mixed.html)
A normal `section.topic` (add `data-nodone`) with one `data-kind="hard"` quiz whose questions each
combine ≥ 2 chapters/sections; `src` lists all of them (`"CH1 p.20, CH3 p.14"`).

## Responsive rules (phones → ultra-wide)
- Every `<table>` goes inside `<div class="table-wrap">` (it scrolls sideways on phones, not the page).
- Inline SVG: `<svg viewBox="0 0 W H" role="img">` with no `width`/`height` attributes; it scales.
- Don't put inline `style="width:…px"` or fixed widths on content. Use the provided grids (`.cards`,
  `.cheat-grid`, `.flow`), which collapse to one column on phones.
- Long SQL/code goes in `<pre><code>`, which scrolls inside its box.
- Embedded images use `<figure class="orig">`, which is already max-width 100%.
