# Writing the questions

## Standard MCQ (after each section): coverage
- At least **one question per point** in the section. Usually 6–15 per section. Order them to follow the section.
- Test understanding, not just recall: about 60% "what is / which is", 40% "which example shows / what happens if".
- Match the exam's surface format from the profile (MCQ only, or MCQ + True/False, 4 or 5 options).
  If the subject has a book/model question bank, mirror its wording style.

## Hard MCQ (after each section): the same points, harder
Every point in the section appears again here in a harder form. Usually 6–12 per section. Techniques:
- **Scenario / application**: describe a concrete situation and ask which concept, property, step or result applies.
- **Trace / compute**: give a schedule, query, table, numbers or code and ask for the outcome.
- **Near-miss distractors**: every wrong option is a real misconception, a correct statement about a
  *different* concept, or the right idea with one detail wrong. No joke options.
- **NOT / EXCEPT / "which is FALSE"**: bold the negation (`<b>NOT</b>`).
- **Multiple-statement**: "Consider statements I, II, III. Which are correct?" (set `noshuffle` when the
  options are combinations).
- **Cause → effect two steps away**: "If X is removed, which problem can now occur?"
- **Compare boundaries**: "Which is true of A but NOT of B?"
- **Ordering**: "Which sequence correctly orders the steps?"
- Exactly one option must be defensibly correct, with no "it depends" ambiguity. Re-read each one as an examiner would.

## Every question's explanation
- `explain`: teach the point in 2–4 sentences, as if the student just got it wrong. Name the concept,
  the rule, and why the situation triggers it.
- `why[i]`: for the correct option, why it's right. For each distractor, the specific reason it's wrong
  ("that describes isolation, not durability", "true for 2PL, but this is timestamping").
- `covers`: short label of the point ("2PL: growing vs shrinking phase").
- `src`: page(s). Questions that need outside knowledge get `"outside": true` and no `src`.

## Answer balance and quality checks
- Options are shuffled on screen, so no manual balancing is needed, except for `tf`/`noshuffle` questions.
  `check.py` prints their distribution.
- Avoid "All of the above" unless the course's own questions use it. If used, set `noshuffle`.
- Keep options about the same length and grammar. The correct answer must not be the longest one by habit.
- No two questions in the same quiz give away each other's answers.

## Exam practice file
- **Part A**: built automatically from every section's hard quiz. Don't duplicate them by hand.
- **Part B, cross-chapter challenge** (`exam/50-mixed.html`): 10–25 new hard MCQs, each combining
  ≥ 2 sections or chapters (e.g. "a distributed transaction using 2PC also needs which concurrency
  protocol to guarantee serializability?"). They may be grouped by theme.
- **Part C, written questions** (`exam/60-written.html`): emulate the real exam as described in
  `profile.md`:
  - If a question bank / past paper exists, **include its questions (tag `<span class="tag book">Book</span>`)**,
    then add new ones in the *same wording pattern, length and mark scheme*.
  - **Label every question's origin** (MCQ and written): `<span class="tag book">Book</span>` / `"origin":"book"`
    for questions taken from the book or question bank, `<span class="tag gen">Not from book</span>` / `"origin":"new"`
    for questions Claude wrote. The user always wants to know which is which.
  - Cover every chapter roughly in proportion to its weight in the material.
  - Model answer = what earns full marks: the material's wording for definitions, then the expected
    structure (list → explain each item → example). No padding.
  - Rubric = the marking points an examiner would look for, with marks summing to the question total.
  - Typical verbs to emulate: define, list, explain, compare/differentiate, illustrate with an example,
    trace/draw, discuss advantages & disadvantages, write the SQL.
- Mark anything the model answer adds beyond the material with `.ext`.

## True/False format (when the exam uses it)
`{"type":"tf","q":"…","options":["True","False"],"answer":1,"why":["…","…"],"explain":"…"}`.
For a false statement, the explanation must give the corrected statement.
**Quota (user feedback):** ALWAYS ask in the interview whether the exam has True/False at all.
- Exam has **no** True/False (e.g. Ethics: "there is no true false questions") → **no T/F anywhere**; set
  `"true_false": false` in meta.json and check.py errors on any `"type":"tf"`.
- Exam **has** T/F → T/F is the **minority**: MCQ must outnumber T/F in every quiz (aim ≈ 25–35% T/F,
  at least 2 per quiz, including hard ones in hard quizzes; user: "make more mcq questions than
  true/false"). Hard T/F = a scenario with numbers, a statement that is almost right (one word
  changed), or a combined claim. Mix True and False answers. check.py warns when T/F ≥ half a quiz.

## Self-contained questions and examples (user feedback)
The student must never need to open the slides or the book to understand a question or example.
- Never write "in the slides' example", "the book's table", "as shown in the lecture", "Table 10.10"
  as the thing the question is about. Put the data in the question itself (numbers, a small
  `table.schedule`, the SQL). This matters most for "Not from book" questions.
- Same in the guide: no "Slide example" column or "see example on slide 12". Show the example
  with its real values ("QOH 35, +100, −30 → stores 5, should be 105").
- `why`/`explain` justify with the content, not with "the slide says". Saying a book question is
  a book question is fine (that's the Book label).
check.py warns on questions mentioning slides/lecture/"the book's"/"Table N.N" without showing a table.

## Figures in questions
If a question depends on a figure, table, schedule or diagram, the figure **must appear inside the
question** (`q` may contain a `<table>`, an inline `<svg>`, or `<img src="img:figures/ch3-q12.png">`,
which build.py inlines). Never write "refer to Figure 10.3". If the figure isn't available, follow
SKILL.md Step 1b and ask the user for it.
