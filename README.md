# Study Guide Skill

An agent skill that turns a folder of course material (lecture slides, book chapters, scanned PDFs, question banks) into two interactive study files:

1. **Study Guide**: the whole course explained point by point, with a quiz and a hard quiz after every section.
2. **Exam Practice**: every hard question in one place, cross-chapter questions, written questions in your exam's style with model answers, a mock exam and a timer.

Both are single, self-contained HTML files. They work offline, on a phone or a laptop, with no server and no internet.

The skill follows the open [Agent Skills](https://agentskills.io) format (`SKILL.md` + scripts), so it works in Claude Code and in other agents that load skills.

## What you get

**Study Guide**
- A collapsible index on the left, light and dark mode, and a layout that fits phones, tablets and desktops.
- Every point from the material explained, with tables, diagrams, step-by-step traces and highlighted key ideas instead of walls of text.
- Anything that is *not* in your material is clearly labelled, so you know what the course actually says.
- Figures from the slides are shown, never just mentioned.
- After every section, a standard quiz and a very hard quiz. Each answer is checked the moment you pick it, with an explanation of why it is right or wrong. A review at the end shows what you missed and which points it covers.
- A full cheat sheet after every chapter, with every table and list from it.
- A reading-progress bar marking where each chapter starts and ends, and "studied" ticks that fill in by themselves.
- Automatic study-time tracking per chapter (it only counts while you are active) and an estimate of the time left.

**Exam Practice**
- All the hard questions from the guide, grouped by chapter, plus new questions that mix several chapters.
- Written questions modelled on your real exam. Press Enter to see the model answer and a mark-point checklist.
- A random mock exam sized like the real one, and a countdown timer.
- Questions taken from your book or question bank are labelled as such.

Scores, progress and study time are saved in the browser.

## How it works

The agent does not just summarise. It follows a fixed workflow:

1. **Inventory**: extracts text, images and page renders from every PDF and PPTX, and detects scanned pages.
2. **Interview**: asks you about the exam: its length, how many marks are MCQ, True/False or written, what the written questions look like, which files count as material, and what the professor stressed.
3. **Coverage map**: every page of the material is mapped to a section, and nothing may be left out.
4. **Pilot**: builds one section for your approval before building the rest (skipped once you have approved the format).
5. **Build**: writes the chapters, in parallel with sub-agents when available.
6. **Verify**:
   - a checker validates every quiz and checks that every page is cited;
   - a headless browser test answers every quiz, opens every written answer, checks the progress bar, and checks the layout at 375, 768 and 1440 px.

## Install

### Claude Code, as a plugin

```
/plugin marketplace add Ali-2605/study-guide-skill
/plugin install study-guide@study-guide-skill
```

### Claude Code, as a personal skill

```bash
git clone https://github.com/Ali-2605/study-guide-skill.git
cp -r study-guide-skill/skills/study-guide ~/.claude/skills/
```

### Other agents

Copy `skills/study-guide/` into the folder where your agent loads skills, or point the agent at `skills/study-guide/SKILL.md`.

## Requirements

| Tool | Used for |
|---|---|
| Python 3.9+ with [PyMuPDF](https://pymupdf.readthedocs.io) (`pip install pymupdf`) and Pillow (`pip install pillow`) | reading PDFs, rendering pages, compressing images |
| Node.js 18+ | the full browser walkthrough test |
| Chrome or Chromium (system install, or `npx playwright install chromium`) | the browser tests |
| LibreOffice (optional) | rendering `.pptx` slides as images (their text is read without it) |

## Usage

Put all of a course's files in one folder, open your agent in or near it, and ask for something like:

> Make me an HTML file that gives me everything I need to study this. The material is in `./Databases`. The exam is 2 hours: 30 marks MCQ and True/False, and 20 marks of written questions like the ones in `Book Questions.pdf`.

The agent will interview you, show you a pilot section, then build everything. The finished files go in `Study HTML/` inside your material folder. Working files go in `_study_build/`, so a later rebuild is quick.

Tips:
- Tell it what the professor said about the exam. Those notes shape the questions.
- If the book questions mention figures that are not in your slides, the agent will ask you for them. Send screenshots.
- Say whether the exam has True/False at all. If it doesn't, the files will contain none.

## Repository layout

```
skills/study-guide/
├── SKILL.md              # the workflow the agent follows
├── reference/            # fragment format, teaching rules, question-writing rules
├── templates/            # page shells for the two HTML files
├── assets/               # the CSS and JS inlined into every output
└── scripts/
    ├── extract_material.py   # text, images and page renders from PDFs/PPTX
    ├── check.py              # validates fragments, quizzes and coverage
    ├── build.py              # assembles the self-contained HTML files
    ├── smoke_test.py         # quick headless test at three screen sizes
    └── walkthrough.mjs       # full browser walkthrough with screenshots
```

## License

MIT
