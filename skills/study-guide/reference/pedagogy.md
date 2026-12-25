# How to write the guide so it actually teaches

The user's priorities: **miss nothing, explain every point, highlight what matters, mark anything not in
the material, prefer tables/lists/diagrams over walls of text.** These evidence-based learning
principles shape every section.

## 1. Completeness first
- Work from `outline.md`: every source page maps to a section **before** writing. Every bullet on a
  slide becomes a point in the guide. Small lists ("three types of…", "five steps…") are classic exam
  questions, so give each item its own explanation, never just the list.
- Every definition, list, comparison, formula, algorithm/step sequence, example, figure and
  advantage/disadvantage pair in the material must appear.
- Supplementary files (summaries, notes, book questions) are material too. If they add a point the
  slides lack, include it and cite them. If they contradict the slides, add a `box conflict` that
  states which version the exam is likely to want (book/model answers usually win for wording).
- After writing a chapter, run `check.py` and resolve **every** uncited substantive page.

## 1b. Concise above all
The user wants it **short and concise**, but still complete. Every point must be there; how many
words each point gets is what shrinks:
- 1–2 sentences of prose per point, maximum. Then a table, list or diagram.
- Show each slide example once, compactly. Example: the correct serial run as a one-line chain
  (`35 → +100 → 135 → −30 → 105 ✔`) and only the faulty schedule as a full table.
- Use at most 2–3 callout boxes per section. Pick the ones that matter (definition, trap, exam tip).
- No filler ("In this section we will…", "It is important to note that…").

## 2. Explain each point in layers (the "point template")
For each point, use as many of these as it needs:
1. **What**: a one-line definition in the material's own wording (exam answers reuse this wording).
   Put it in a `box def` or `<mark>`.
2. **Why / how**: what problem it solves and how it works, in plain language.
3. **Example**: from the material if there is one. Otherwise invent a small one and mark it `.ext`.
4. **Contrast**: how it differs from the thing it's usually confused with (a table if 3+ attributes).
5. **Exam angle**: how it's asked, and the trap (`box exam` / `box warn`).

Keep paragraphs to 2–4 sentences. If a paragraph lists 3+ parallel things, turn it into a list. If it
compares 2+ things on 2+ attributes, turn it into a table.

## 3. Pick the right visual for each kind of content
| Content type | Use |
|---|---|
| Comparison of concepts (A vs B vs C) | table: rows = concepts, columns = attributes, plus a "confused with / key difference" column |
| Process / algorithm / lifecycle | `.flow` steps, or a numbered list with a worked trace |
| Time-ordered interleaving (schedules, protocols) | `table.schedule` with time down the side and one column per actor |
| Hierarchy / architecture | inline SVG boxes-and-arrows, or nested lists |
| Classification ("types of X") | `.cards` grid, one card per type: definition, example, when used |
| Pros / cons | two-column table |
| Formula / rule | `box def`, then a worked numeric example |
| Code / SQL | `<pre><code>` with comments explaining each clause, then show the expected result |
| Important slide figure | redraw it (SVG/table/flow). Embed the original only if the user asked, or if redrawing would lose information |

## 4. Highlighting discipline
- `<mark>` is for the **phrase an examiner would look for**, not whole sentences. Aim for about 1–3 per point. If everything is highlighted, nothing is.
- `.term` marks a term the first time it's introduced.
- `.ext` / `box ext-box` marks **every** sentence that is not supported by the files, even if
  it's correct. The user must always be able to tell "this is in my material" from "Claude added this".
- `box exam`: a likely exam question or wording. `box warn`: a common mistake or trap. `box mnemonic`: a memory aid
  (acronyms, stories, chunking). Mnemonics you invent are fine without `.ext`, because they're study aids, not facts.

## 5. Retrieval practice is built in
- `.recall` flashcards (3–8 per section): quick "can you state it" prompts in the order of the material.
- Standard quiz: **one question per point at minimum**, so the quiz covers every point.
- Hard quiz: application, scenario, comparison and multi-step questions that touch every point again
  in a harder form (see `questions.md`).
- Each chapter ends with a **cheat sheet** (see section 7).

## 6. Structure and pacing
- Start the chapter with the big picture: what problem it solves and how the sections connect (a small
  flow or map of the sections helps).
- **No objectives box** ("After this section you can…"): the user rejected it as noise. Sections start
  straight with the content and may end with a short `box summary` (3–5 bullets) when the section is long.
- Order follows the material, so the user can study with the slides open. Cross-links ("see
  <a href="#ch1-locks">1.7</a>") connect related ideas across sections.
- Use the subject's language for content. If the user studies in English but thinks in another
  language, one-word glosses in parentheses for hard terms help, but only if the profile asks for them.

## 7. The chapter cheat sheet (required for every chapter)
Goal: **the whole chapter, complete, in the fastest possible reading** — for the night before the
exam. It must be useful on its own: a student who reads only the cheat sheet must still know every
point. The user rejected a too-short cheat sheet as "useless": **completeness beats shortness.**
- Markup: `<section class="topic cheat" id="chX-cheat" data-noquiz data-nav="⚡ Ch X cheat sheet">`
  with an `<h2>` (no ⚡ in it: the CSS adds one), then the parts below. Cards go in `<div class="cheat-grid">` (`<div><h4>Topic</h4>…</div>`,
  `class="wide"` for a full-width card; tables and code always go in wide cards).
- **Go section by section, in order.** For each section of the chapter, one block headed with the
  section name (linked: `<a href="#ch1-locks">1.7 Locks</a>`), containing:
  1. **Every table that appeared in that section, reproduced in full, one right after another**
     (same rows, same columns, same wording — not shrunk, not merged, not summarised). Tables are the
     fastest thing to revise, so they are copied, never dropped. The same goes for code examples and
     their outputs/traces (programming subjects): show the full snippet and its result.
  2. Every definition as "**term** — meaning" in the material's own words.
  3. Every list ("3 types of…") with every item and a short explanation of each, plus a memory aid where one helps.
  4. Every process/algorithm as a step chain (`.flow`) or a small diagram (inline SVG ≤ 220px tall,
     `currentColor`/CSS vars so it works in dark mode).
  5. Every number, formula, rule and keyword.
- **No made-up abbreviations.** Write terms in full. Use an abbreviation only if the material itself
  uses it (e.g. ACID, 2PL, DDBMS), and never invent short forms (like "txn", "w/", "def", "fn") just
  to make it smaller. Short bullet fragments are fine; cryptic shorthand is not.
- No long paragraphs: tables, bullets, chains, small pictures. But each bullet must be a complete,
  understandable statement, not a bare keyword.
- End the cheat sheet with:
  - an **"If the exam asks… → answer with…"** table mapping the question-bank stems to their key points,
  - a **traps** card (`<span class="trap">`) listing the common confusions.
- No new facts: the cheat sheet only condenses what the sections taught. Cite pages sparingly (`.src`).
- No size cap: it is as long as the chapter needs. Before writing it, go through `outline.md` and the
  section fragments: every point and **every table** of the chapter must appear in it. `check.py`
  errors if a chapter's cheat sheet has fewer tables than that chapter's sections.
