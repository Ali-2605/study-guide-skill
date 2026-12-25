#!/usr/bin/env python3
"""Validate fragments and report coverage gaps. Run before every build you hand over.

usage: python3 check.py <workdir> [--min-chars 80] [--quiet]

Checks
  * every section.topic has a unique id, an <h2>, a standard quiz AND a hard quiz (unless data-noquiz)
  * every quiz JSON parses; each question has q, options(>=2, unique), answer in range, explain,
    why[] aligned with options (one entry per option); hard questions >= 4 options unless tf
  * answer-position balance (for questions that are not shuffled), outside-material counts
  * written questions have .w-q, .w-answer, .w-rubric with data-marks summing to data-marks
  * COVERAGE: every source page with >= min-chars of text is cited by at least one
    <span class="src">KEY p.N</span> or a quiz "src" field. Uncited pages are listed - each one
    must be either covered or consciously judged empty/irrelevant (title, agenda, "questions?" slides).
Exit code 1 if there are errors (not for coverage gaps or warnings).
"""
import collections, glob, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import QUIZ_RE, SEC_RE, attr  # noqa: E402

SRC_SPAN = re.compile(r'<span class="src">(.*?)</span>', re.S)
CITE = re.compile(r"([A-Za-z][A-Za-z0-9_]*)\s+pp?\.?\s*([0-9][0-9,\s\-–]*)")


def parse_cites(s, out):
    for key, nums in CITE.findall(s):
        for part in re.split(r"[,\s]+", nums.strip()):
            if not part:
                continue
            r = re.split(r"[-–]", part)
            try:
                a = int(r[0]); b = int(r[-1]) if r[-1] else a
            except ValueError:
                continue
            for n in range(a, b + 1):
                out[key].add(n)


TF_ALLOWED = True


def check_quiz(qs, where, errs, warns, stats, kind):
    if not isinstance(qs, list) or not qs:
        errs.append(f"{where}: quiz is empty or not a list"); return
    ntf = sum(1 for q in qs if isinstance(q, dict) and q.get("type") == "tf")
    if not TF_ALLOWED:
        if ntf:
            errs.append(f"{where}: {ntf} True/False question(s) but meta.json says the exam has no True/False - convert them to MCQ")
    elif ntf < 2 and len(qs) >= 5:
        warns.append(f"{where}: only {ntf} True/False question(s); aim for >= 2 per quiz")
    elif ntf * 2 >= len(qs) and len(qs) >= 4:
        warns.append(f"{where}: {ntf} of {len(qs)} questions are True/False; MCQ must be the majority (aim 25-35% T/F)")
    stats["q_tf"] += ntf
    for i, q in enumerate(qs, 1):
        w = f"{where} Q{i}"
        for k in ("q", "options", "answer", "explain"):
            if k not in q or q[k] in ("", None, []):
                errs.append(f"{w}: missing '{k}'")
        opts = q.get("options") or []
        if len(opts) < 2:
            errs.append(f"{w}: needs >= 2 options")
        if len(set(map(str, opts))) != len(opts):
            errs.append(f"{w}: duplicate options")
        a = q.get("answer")
        if not isinstance(a, int) or not (0 <= a < len(opts)):
            errs.append(f"{w}: answer index {a!r} out of range")
        why = q.get("why")
        if not why:
            warns.append(f"{w}: no per-option 'why' (each option should say why it is right/wrong)")
        elif len(why) != len(opts):
            errs.append(f"{w}: 'why' has {len(why)} entries but there are {len(opts)} options")
        if kind == "hard" and q.get("type") != "tf" and len(opts) < 4:
            warns.append(f"{w}: hard question with < 4 options")
        if not q.get("covers"):
            warns.append(f"{w}: no 'covers' (point tested) - needed for the 'review:' hint")
        if re.search(r"\b(option|choice|answer)\s+[A-D]\b", str(q.get("explain", "")) + " " + " ".join(map(str, why or []))):
            warns.append(f"{w}: explanation refers to an option letter, but options are shuffled")
        qt = str(q.get("q", ""))
        if re.search(r"\bslides?'?\b|\blecture\b|the book's (example|table|figure)|\b(see|refer to|in) (table|figure|fig\.) \d", qt, re.I) and "<table" not in qt and "<img" not in qt and "<svg" not in qt:
            warns.append(f"{w}: question refers to the slides/book/a table without showing it - make it self-contained")
        if q.get("origin") not in (None, "book", "new"):
            errs.append(f"{w}: origin must be 'book' or 'new'")
        stats["origin_" + str(q.get("origin"))] += 1
        stats["q_" + kind] += 1
        if q.get("outside"):
            stats["outside_q"] += 1
        if q.get("noshuffle") or q.get("type") == "tf":
            stats["pos"][a] += 1


def main():
    a = sys.argv[1:]
    if not a:
        print(__doc__); sys.exit(1)
    work = os.path.abspath(a[0])
    min_chars = int(a[a.index("--min-chars") + 1]) if "--min-chars" in a else 80
    quiet = "--quiet" in a
    errs, warns = [], []
    stats = collections.Counter(); stats["pos"] = collections.Counter()
    cites = collections.defaultdict(set)
    ids = collections.Counter()
    meta = json.load(open(os.path.join(work, "meta.json"), encoding="utf8"))
    global TF_ALLOWED
    TF_ALLOWED = meta.get("true_false", True)

    # cheat sheet completeness: per chapter, the cheat sheet must hold every table of the sections
    chap_tables = collections.Counter(); cheat_tables = collections.Counter(); has_cheat = set()
    for f in sorted(glob.glob(os.path.join(work, "guide", "*.html"))):
        m = re.match(r"(\d+?)(\d\d)-", os.path.basename(f))
        if not m:
            continue
        ch, n = m.group(1), m.group(2)
        body = QUIZ_RE.sub("", open(f, encoding="utf8").read())
        k = len(re.findall(r"<table\b", body))
        if n == "99" or 'class="topic cheat' in body:
            cheat_tables[ch] += k; has_cheat.add(ch)
        elif n != "00":
            chap_tables[ch] += k
    for ch in sorted(chap_tables, key=int):
        if ch not in has_cheat:
            errs.append(f"chapter {ch}: no cheat sheet fragment ({ch}99-...-cheat.html)")
        elif cheat_tables[ch] < chap_tables[ch]:
            errs.append(f"chapter {ch}: cheat sheet has {cheat_tables[ch]} tables but its sections have "
                        f"{chap_tables[ch]} - copy every section table into the cheat sheet")

    for f in sorted(glob.glob(os.path.join(work, "guide", "*.html"))) + sorted(glob.glob(os.path.join(work, "exam", "*.html"))):
        name = os.path.relpath(f, work)
        t = open(f, encoding="utf8").read()
        for tag in ("section", "div", "table", "ul", "ol", "details"):
            o = len(re.findall(r"<%s[\s>]" % tag, t)); c = len(re.findall(r"</%s>" % tag, t))
            if o != c:
                errs.append(f"{name}: <{tag}> opened {o}x but closed {c}x")
        for m in re.finditer(r'\bid="([^"]+)"', t):
            ids[m.group(1)] += 1
        for s in SRC_SPAN.findall(t):
            parse_cites(s, cites)
        stats["ext_spans"] += len(re.findall(r'class="ext\b', t)) + len(re.findall(r'class="box ext-box', t))
        stats["tables"] += len(re.findall(r"<table\b", t))
        stats["figures"] += len(re.findall(r"<(?:svg|figure)\b", t))
        for q in QUIZ_RE.finditer(t):
            kind = "hard" if attr(q.group(1), "data-kind") == "hard" else "standard"
            raw = q.group(2)
            if re.search(r"</script", raw, re.I):
                errs.append(f"{name}: quiz JSON contains '</script' - escape it as '<\\/script'")
            try:
                data = json.loads(raw)
            except json.JSONDecodeError as e:
                errs.append(f"{name}: quiz JSON error: {e}"); continue
            for qq in data:
                if qq.get("src"):
                    parse_cites(qq["src"], cites)
            check_quiz(data, f"{name} [{attr(q.group(1), 'id') or kind}]", errs, warns, stats, kind)
        if name.startswith("guide"):
            for s in SEC_RE.finditer(t):
                sa, body = s.group(1), s.group(2)
                sid = attr(sa, "id")
                if not sid:
                    errs.append(f"{name}: a section.topic has no id (ids keep saved scores stable)"); continue
                stats["sections"] += 1
                if "<h2" not in body:
                    errs.append(f"{name}#{sid}: no <h2>")
                if 'data-noquiz' in sa:
                    continue
                kinds = [("hard" if attr(q.group(1), "data-kind") == "hard" else "standard") for q in QUIZ_RE.finditer(body)]
                if "standard" not in kinds:
                    errs.append(f"{name}#{sid}: no standard quiz")
                if "hard" not in kinds:
                    errs.append(f"{name}#{sid}: no hard quiz")
                if not SRC_SPAN.search(body):
                    warns.append(f"{name}#{sid}: no source citations")
        for w in re.finditer(r'<div class="written"([^>]*)>(.*?)<ul class="w-rubric"[^>]*>(.*?)</ul>', t, re.S):
            stats["written"] += 1
            wa, wb, rub = w.groups()
            if 'class="w-q"' not in wb or 'class="w-answer"' not in wb:
                errs.append(f"{name}: written question missing .w-q or .w-answer")
            marks = attr(wa, "data-marks")
            pts = [int(x) for x in re.findall(r'<li data-marks="(\d+)"', rub)]
            if not pts:
                errs.append(f"{name}: written question rubric has no <li data-marks>")
            elif marks and sum(pts) != int(marks):
                warns.append(f"{name}: written rubric sums to {sum(pts)} but data-marks={marks}")
            wch = meta.get("written_chapters")
            if wch:
                keys = set(re.findall(r'<span class="src">([A-Z]+\d*)\b', wb))
                chap_keys = {k for k in keys if k in meta.get("sources", {}) and re.match(r"(CH|L)\d", k)}
                bad = chap_keys - set(wch)
                wid = attr(wa, "id") or "?"
                if bad:
                    errs.append(f"{name}#{wid}: written question cites {sorted(bad)}, outside written_chapters {wch}")
                elif not chap_keys:
                    warns.append(f"{name}#{wid}: written question cites no chapter source (can't check written_chapters)")
        n_written_open = len(re.findall(r'<div class="written"', t))
        if n_written_open > len(re.findall(r'<ul class="w-rubric"', t)):
            errs.append(f"{name}: a written question has no <ul class=\"w-rubric\">")

    for i, c in ids.items():
        if c > 1:
            errs.append(f"duplicate id '{i}' ({c}x)")

    # coverage
    gaps = {}
    inv_p = os.path.join(work, "extracted", "inventory.json")
    sources = meta.get("sources", {})
    if os.path.exists(inv_p):
        inv = json.load(open(inv_p, encoding="utf8"))
        byfile = {f["file"]: f for f in inv["files"]}
        for key, fn in sources.items():
            f = byfile.get(fn) or next((x for x in inv["files"] if x["key"] == key), None)
            if not f:
                warns.append(f"meta.sources {key} -> '{fn}' not found in inventory"); continue
            miss = [p for p in f["pages"] if (p["chars"] >= min_chars or p.get("scanned")) and p["n"] not in cites.get(key, set())]
            if miss:
                gaps[key] = miss
        unknown = set(cites) - set(sources)
        if unknown:
            warns.append(f"citations use keys not in meta.sources: {sorted(unknown)}")
    else:
        warns.append("no extracted/inventory.json - coverage not checked")

    print("== STATS ==")
    print(f"sections {stats['sections']} | standard MCQs {stats['q_standard']} | hard MCQs {stats['q_hard']} | written {stats['written']} | T/F {stats['q_tf']} | "
          f"book/new/unlabelled MCQs {stats['origin_book']}/{stats['origin_new']}/{stats['origin_None']} | tables {stats['tables']} | figures/svg {stats['figures']} | outside-material marks {stats['ext_spans']} (+{stats['outside_q']} questions)")
    if stats["pos"]:
        print("answer positions of unshuffled questions:", dict(stats["pos"]))
    for key, fn in sources.items():
        cited = len(cites.get(key, set()))
        print(f"coverage {key}: {cited} pages cited" + (f", {len(gaps[key])} substantive pages UNCITED" if key in gaps else ", all substantive pages cited"))
    if gaps and not quiet:
        print("\n== UNCITED PAGES (cover them, or confirm they hold nothing examinable) ==")
        for key, miss in gaps.items():
            for p in miss:
                print(f"  {key} p.{p['n']:<4} {p['chars']:>5} chars  {p.get('head', '')[:80]}")
    if warns:
        print(f"\n== WARNINGS ({len(warns)}) ==")
        for w in warns[: (400 if not quiet else 30)]:
            print("  " + w)
    if errs:
        print(f"\n== ERRORS ({len(errs)}) ==")
        for e in errs:
            print("  " + e)
        sys.exit(1)
    print("\nOK - no errors.")


if __name__ == "__main__":
    main()
