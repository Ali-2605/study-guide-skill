---
name: study-guide
description: Build complete, interactive HTML study material for a university subject from a folder of course files (slides, PDFs, notes, book questions). Produces (1) a study guide with a collapsible left index, dark/light mode, every point explained with tables/diagrams/highlights, outside-material content flagged, and a standard + a very hard MCQ quiz after every section with scoring and per-answer explanations, and (2) an exam-practice file with all hard questions, new cross-chapter questions and exam-style written questions with model answers and self-marking. Use whenever the user asks for an HTML/study file/study guide/revision page/exam practice "for this subject/folder/material", or says "make me an html that gives me everything I need to study this".
---

# Study Guide Builder

Outputs (in the material folder, by default):
- **`<Subject> - Study Guide.html`**: the full explained material, a quiz and a hard quiz after every section.
- **`<Subject> - Exam Practice.html`**: every hard question (auto-collected), new cross-chapter
  hard questions, written questions emulating the real exam, a timer, a random mock exam and a score dashboard.

Both are single self-contained offline files (no CDN). Scores, "studied" ticks and written answers
persist in the browser's localStorage.

Skill files (read them when you reach the step that needs them):
- `reference/authoring.md`: **exact fragment format**: sections, boxes, quiz JSON, written questions, meta.json
- `reference/pedagogy.md`: how to explain, which visual to use for what, highlighting discipline
- `reference/questions.md`: standard vs hard MCQ techniques, explanations, exam-file and written-question rules
- `.pptx` slides: the extractor reads their text, but they can't be rendered without LibreOffice;
  code is split one token per line (rejoin it), and pictures are in `ppt/media` (unzip to look).
- `scripts/extract_material.py`, `scripts/check.py`, `scripts/build.py`, `scripts/smoke_test.py`, `scripts/walkthrough.mjs`
- `assets/` + `templates/`: CSS/JS/page shell. Don't edit them per subject.

`SK=<this skill's folder, the one holding this SKILL.md: usually ~/.claude/skills/study-guide, or the plugin's skills/study-guide>`, `M=<material folder>`, `W=$M/_study_build`. Run scripts with plain `python3` (they live in the skill folder; `-I` would hide the user-installed PyMuPDF), from a working directory outside the material folder, passing the material path as an argument.

---

## Workflow

### Step 1: Inventory the material
```bash
python3 $SK/scripts/extract_material.py "$M" "$W" --render [--exclude Sections other_dir]
```
- Review the table it prints. Files that are clearly **not course material** must be excluded, and you
  must say so: grade sheets or other students' data, the user's own submitted assignments. Keep
  personal data out of everything you write.
- HTML files are extracted too. Ones marked `FLAG ... PREVIOUS STUDY-GUIDE OUTPUT` are probably old
  outputs, but **ask** (Step 2, item 2) rather than assume. An HTML with very little text may be rendered
  by JavaScript, so open it and look before deciding.
- Skim every supporting file (question banks, solutions, notes, sheets) **before** the interview, so the
  questions are about what those files actually contain. The user may add files during the session, so
  re-run the extractor if the folder changed.
- Note which files are primary (slides/book chapters) and which are supporting (summaries, notes, question
  banks, past papers, lab sheets).
- If `$W/profile.md` already exists, this is a re-run: read it and go to Step 2b.

### Step 1b: Figures referenced by questions (mandatory)
Question banks are often copied as plain text, so "use Figure P10.3", "the table shown below" and
"the following ERD" lose their figure. **Never write a question that only mentions a figure the
student cannot see.**
1. Grep every question source for figure/table/diagram references (`Figure`, `Fig.`, `Table`,
   `shown`, `below`, `following`, `diagram`, `ERD`, `schedule`, `output`, `P\d+\.\d+`).
2. For each one, look for the figure in the material (rendered slide pages, other PDFs).
   - Found: use it. Redraw it as an HTML table/SVG when it's data (tables, schedules, schemas), or
     embed the cropped original (`<figure class="orig"><img src="img:...">`) when it's a picture.
   - **Not found: ask the user for it.** List each missing figure with the question number, its
     caption and the question text, and ask them to drop screenshots into `$W/figures/` named
     after the question (e.g. `ch3-q12.png`). Don't drop or rewrite those questions while waiting.
     Build the rest, then add the figures once they arrive.
3. If the user says the figure **doesn't exist** (no image anywhere), draw it yourself as an inline SVG
   built strictly from the material's text (and the question's wording), add a small caption
   "Diagram drawn from the slide text", and mark anything you added beyond the material with `.ext`.
4. A question whose figure never arrives gets a visible `box warn` "Figure missing: ask for it"
   placeholder, and it's listed in the final report. It's never silently dropped or answered blind.

### Step 2: Interview the user (mandatory, never skip)
The user wants to be asked before anything is built. Use `AskUserQuestion` (max 4 questions per
call, 2–3 calls). Base every question on what you found ("I see `X.pdf` has only MCQ/TF, no essay
questions…"), put the recommended option first, and keep questions the user already answered in this
conversation out of the list. Cover:

**Scope**
1. What to include and exclude: folders/files (e.g. lab sections), chapters, and whether supporting files
   (summaries/notes) count as material.
2. Each ambiguous file, by name: material or not? This covers flagged HTML/old outputs, summaries
   written by others, lab sheets, and the user's own answer files. For old study guides: replace them,
   keep them as a style baseline, or ignore them. Never overwrite a user file without this answer.

**Exam format** (this drives the questions)
3. Which file(s) the exam questions come from or are modelled on (book question bank, past papers, sheet).
4. What the **written part** looks like: question types (define / list / explain / compare / trace /
   SQL / problem), typical length and marks, how model answers should be phrased. Ask the user to
   describe it in their own words or paste an example. This is per-subject and essential.
5. MCQ format: 4 vs 5 options, does the exam have True/False AT ALL (if not: no T/F anywhere, meta `"true_false": false`; if yes: T/F stays a minority, MCQ majority), "all of the above" used, negative marking.
6. Exam length (minutes), total marks, and chapter weighting if known. Topics the professor stresses.
6b. **The professor's own notes about the exam** (always ask: "Did the professor say what to study or
   what comes in which part?"). Typical content, which **overrides every other assumption**:
   - **Which chapters each part comes from** (e.g. "written only from Ch2–4, MCQ from all").
     Save it as `"written_chapters"` (source keys) in meta.json; check.py then errors on any written
     question citing another chapter. Chapters outside it get MCQ/TF only, and no Part C section.
   - **"Figures and examples can come"** for some chapters: then every figure, table and worked example
     in those chapters must get its own written question (the book's if one exists, else a "Not from
     book" Draw / Explain / Trace / Compute one whose model answer shows the figure). List the mapping
     figure → question id in outline.md; it is part of the coverage check.
   - **"Study from the book"** (textbook = primary source): if the textbook chapters aren't in the
     folder, ask for them. Until they arrive, topics that only the book covers are still examinable:
     teach them, flagged as `.ext` with the wording "From the textbook, not in your files".
   Paste the notes verbatim (original language) plus a translation into profile.md, at the top.

**Presentation**
7. Slide figures: redraw as HTML/SVG/tables (recommended), embed originals, or both.
8. One file for the whole subject (default) or one per chapter. Language, including whether hard terms
   should get glosses in the user's first language.
9. Anything else they want: depth vs brevity, extra worked examples, topics the professor stresses.
   (The per-chapter cheat sheet is always built; don't ask about it.)

Save the answers to `$W/profile.md` (a short bullet list, with the user's own words for the written-question style)
and create `$W/meta.json` (see `reference/authoring.md`).

**Step 2b (re-run)**: summarise `profile.md` in 3–5 lines and ask "still correct / what changed?"
before reusing it.

### Step 3: Read everything and map coverage
- Read **every page** of the extracted text (`$W/extracted/text/*.txt`). Don't skim or sample. For
  pages with figures or almost no text, **look at** the rendered PNG in `$W/extracted/pages/` with the
  Read tool. Diagrams often hold examinable content (protocol timelines, architectures, tables).
- Write `$W/outline.md`: chapters → sections (id, title, source pages), and under each section the list
  of **points** it must teach. Every substantive page must map to a section. Note material
  conflicts and the question-bank items that belong to each section.

### Step 4: Showcase and get approval (mandatory)
Before writing the whole thing, show the user what they will get:
1. The outline: chapters → sections, one line each, plus the counts you plan (sections, approximate MCQs).
2. **Build a pilot**: write ONE representative section completely (explanations, table/diagram,
   highlights, standard quiz, hard quiz) plus 2–3 written questions in the exam style from the profile.
   Run check + build and give the user the paths to both HTML files.
3. In chat, show one standard MCQ, one hard MCQ and one written question with its model answer and rubric.
4. Ask with `AskUserQuestion`: depth OK? question difficulty OK? written style matches the real exam?
   anything to change in the layout? Apply the feedback, record it in `profile.md`, and only then continue.

### Step 5: Write the guide, chapter by chapter
**Speed (user feedback: one chapter alone took an hour):** after the pilot is approved, build the first
chapter yourself if the user wants to start studying it, then build the other chapters **in parallel**
with fresh `general-purpose` agents (not forks: forks carry the whole long conversation and stall).
1. Write `$W/BRIEF.md`: paths, sources per chapter, the user's rules from profile.md, the exam facts,
   two finished fragments to copy as style examples, file numbering, the check command, and "only touch your
   own files; never run build.py".
2. Number fragments per chapter so they never collide: `N00-chN-00-head.html`, `N01-…`, `N99-chN-99-cheat.html`
   (chapter 1 = 100–199, chapter 2 = 200–299, …). Written questions get one file per chapter
   (`6N-written-chN.html`) under a shared `60-written.html` Part C header.
3. One agent per chapter guide, and one per chapter's written questions; each reads BRIEF.md first.
4. When all have reported, run check.py, fix the leftovers, write the cross-chapter `50-mixed.html` yourself,
   then build + smoke test once.
   Tell every worker to keep its helper scripts in its OWN scratch subfolder (e.g. `<scratch>/<subject>-chN/`):
   parallel workers using generic names like `conv1.py` overwrite each other.
For each chapter:
1. Re-read that chapter's source text and its outline points right before writing.
2. Write the fragments to `$W/guide/NN-chX-*.html` following `reference/authoring.md` and
   `reference/pedagogy.md`: a chapter header, then the sections, then the **chapter cheat sheet**
   (pedagogy.md §7: the whole chapter at a glance, tables and small diagrams, no paragraphs). Split a big
   chapter across several fragment files (keep each file under about 40 KB) so no single write is huge.
3. Every section gets a standard quiz (≥ 1 question per point) and a hard quiz (every point again, harder),
   per `reference/questions.md`.
4. Run `python3 $SK/scripts/check.py "$W"` and fix all errors. Then go through the
   **uncited pages** list. Each page is either covered (add the content and cite it) or genuinely empty
   (title/agenda/"thank you" slides). Rerun until only empty pages remain.
5. `python3 $SK/scripts/build.py "$W"`. Build after every chapter, so a usable file exists at all times.
6. Tick the finished sections in `outline.md` (`[x]`).

**Resuming** (after context compaction or in a new session): read `profile.md` and `outline.md`, list
`$W/guide/`, and continue from the first unticked section. Re-read that chapter's source text first.
Never rewrite finished fragments from memory.

### Step 6: Exam practice file
- Part A (all hard MCQs) is collected automatically by `build.py`.
- Write `$W/exam/50-mixed.html` (new cross-chapter hard MCQs) and `$W/exam/60-written.html` (written
  questions emulating the real exam per `profile.md`; include the bank/past-paper questions verbatim
  where they exist, then new ones in the same pattern). Rules are in `reference/questions.md`.
- check + build.

### Step 7: Verify before handing over
1. `check.py`: zero errors. Remaining uncited pages are only pages with nothing examinable.
2. **Answer-key audit**: re-read every quiz in each fragment against the source text and confirm that the
   `answer` index is the right option, that the explanation matches the material, and that nothing is ambiguous. Fix any wrong key. This is the
   most damaging kind of mistake, because the user will learn the wrong thing.
3. Grep your fragments for claims that aren't in the material and aren't marked `.ext`. Mark them.
4. Smoke test in a real browser (it skips with a message if no Chromium is installed):
   `python3 $SK/scripts/smoke_test.py <scratchpad>/smoke "$M/<guide>.html" "$M/<exam>.html"`.
   It must PASS (no JS errors, every quiz grades, written self-scoring works, nothing overflows
   sideways at phone/tablet/desktop widths). Then **look at** the light, dark and phone screenshots it
   prints, to check layout, contrast, readability on a small screen, and that tables and diagrams render.
5. **Full browser walkthrough (the user requires it before every hand-over)**, beyond the smoke test.
   Run `node $SK/scripts/walkthrough.mjs <scratchpad>/wt "$M/<guide>.html" "$M/<exam>.html"`: it drives
   headless Chromium over the DevTools protocol (clicks nav links, answers quizzes, checks ticks, the
   progress bar, sidebar, theme, phone drawer, Enter-reveal, mock exam, timer) and must PASS. Add
   `--shot "<css selector>"` (repeatable) to screenshot specific diagrams/tables at desktop and phone width. Then
   actually look at its screenshots of: the top of each chapter, one section per chapter with its quiz
   answered (right and wrong), each cheat sheet, the exam file's Part A/B/C, a written answer revealed
   with Enter, the mock exam, the timer, dark mode and the phone layout. Check that:
   - the **progress bar** is accurate: at each chapter head the % matches the previous chapter's
     marker, it reaches 100% at the bottom, markers don't move after answering quizzes, clicking a
     marker position lands at that chapter's end (`smoke_test.py` measures this);
   - nav links jump to the right section, collapsing works, ticks appear when a section is done;
   - code blocks, trace tables and SVGs render readably and don't overflow;
   - questions make sense on their own and their explanations match the answer key.
   Fix whatever is wrong and re-test. Only then report.
6. Report to the user: both file paths, stats (sections, MCQs, hard MCQs, written questions, tables,
   figures), the number of outside-material marks, any **material conflicts** found, any excluded files and
   why, and any pages you judged non-examinable.

---

## Non-negotiables (the user's explicit requirements)
- **No top navbar.** Everything (title, theme toggle, studied-progress, timer) lives in the collapsible
  left sidebar, and a ☰ button reopens it. A thin **reading-progress bar** across the top marks where
  each chapter ends (click it to jump). It is measured in content (each section's text weight), not
  pixels, so it stays accurate while images load and quiz explanations open (user: the pixel version
  was "very inaccurate"). All of this comes from the template; don't remove it.
- **Automatic study-time tracking** (guide): active time per chapter (tab visible + input in the last
  4 minutes; idle time and other tabs don't count), shown next to each chapter in the nav, plus a
  sidebar total, an estimate of the time left at the user's pace, and Pause / Reset buttons. No
  ticking clock on screen. Comes from the template; `walkthrough.mjs` tests it.
- Dark **and** light mode.
- **Concise**: complete coverage in as few words as possible (pedagogy.md §1b). No "After this section
  you can…" objectives box.
- **Page references are never shown** (`.src` is hidden by CSS) but must still be written, for the coverage check.
- **Quizzes give instant feedback**: picking an option immediately shows right or wrong, why each option is
  right or wrong, and the explanation. When every question is answered, a score and a "review what you
  missed" list (with the point each missed question covers) appears.
- **"Studied" is automatic**: a section is ticked when all its questions are answered (or, for sections
  without questions, when you scroll to their end). A chapter is ticked when all its sections are. No manual checkbox.
- Written questions: pressing **Enter** in the answer box shows the model answer immediately.
- **Fully responsive**: the files must work well on phones (≈360–430px), tablets and large/ultra-wide
  screens. The template CSS handles layout, so content must cooperate: wrap every table in
  `.table-wrap`, keep SVGs as `viewBox` without a fixed width, don't use fixed pixel widths or
  inline `width:` on content, keep long code in `<pre>`, and keep tap targets large. `smoke_test.py` fails on any
  horizontal overflow at 375/768/1440px. Look at the phone screenshot too.
- **No point from the material is left out**, and every point is explained, not just listed.
- Important parts highlighted (`<mark>`, boxes). **Anything not in the material is flagged** (`.ext`).
- Tables / lists / diagrams instead of walls of text, wherever the content has structure.
- **Figures are shown, never just mentioned.** Any question or explanation that refers to a figure
  displays it (redrawn or embedded). If you don't have it, ask the user for it (Step 1b).
- After **every** section: a standard MCQ quiz covering all its points, then a very hard MCQ quiz
  covering all its points. On submit: score X/Y, which ones were wrong, and an explanation of every
  question and every option.
- A second file with all hard questions, new cross-section hard questions, and written questions that
  emulate the real exam as described by the user for that subject.
- Ask the clarifying questions (Step 2) and show the pilot (Step 4) before the full build.
- **Self-contained:** never make the student open the slides/book to understand a question or an
  example; show the data (see reference/questions.md). True/False only if the exam has it, and then always a minority (MCQ majority), with some hard ones.
- **Outputs go in their own folder:** `<material>/Study HTML/` (the default in build.py). At the
  end, offer to tidy the material folder (e.g. `Book/`, `Slides/`, `Book Questions/`, `Other/`,
  `Study HTML/`); move files only after the user agrees, then update meta.json `sources` and the
  `file` paths in extracted/inventory.json so coverage keeps working.
- **Scanned PDFs** (CamScanner/photos, no text layer) are flagged by extract_material.py; read the
  strips it saves in `extracted/pages/KEY/pN-sK.png`, every one, and cite them like other pages.
- The professor's notes about the exam (Step 2, item 6b) win over everything: written questions only
  from the chapters they name; every figure/example of those chapters gets a written question.
- Notes the user adds later (new figures, the professor's notes, new files) are applied at once:
  update profile.md, outline.md and meta.json, fix any already-built pilot/fragments that now
  contradict them, and tell the user what changed.
- A **cheat sheet after every chapter** that is complete on its own: section by section, every
  table of the section reproduced in full one after another, every definition/list/process/rule,
  no invented abbreviations. Completeness beats shortness. See pedagogy.md §7.
- Every question is labelled **Book** or **Not from book** whenever the subject has a question bank.
