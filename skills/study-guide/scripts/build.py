#!/usr/bin/env python3
"""Assemble the study guide + exam practice files from fragments.

usage: python3 build.py <workdir>

<workdir>/meta.json   {"title","subtitle","exam_subtitle","dockey","lang","exam_minutes",
                       "guide_out","exam_out","sources":{"CH1":"file.pdf",...}}
<workdir>/guide/*.html  fragments, concatenated in filename order (chapter-head divs + section.topic)
<workdir>/exam/*.html   fragments for the exam file (cross-chapter quizzes, written questions);
                        placed AFTER the auto-collected "Part A" hard questions unless a fragment
                        file name starts with "00" (then it goes first).
Every <div class="quiz" data-kind="hard"> found in guide/ is copied into the exam file automatically,
grouped by chapter. <img src="img:relative/path.png"> is inlined as base64 from the workdir.
Output paths in meta.json are relative to the material folder (the workdir's parent).
"""
import base64, glob, html, json, mimetypes, os, re, sys

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUIZ_RE = re.compile(r'<div\b(?=[^>]*\bclass="quiz\b)([^>]*)>\s*<script type="application/json">(.*?)</script>\s*</div>', re.S)
SEC_RE = re.compile(r'<section\b(?=[^>]*\bclass="topic\b)([^>]*)>(.*?)</section>', re.S)
CH_RE = re.compile(r'<div\b(?=[^>]*\bclass="chapter-head\b)([^>]*)>(.*?)</div>', re.S)


def esc(s):
    """Escape for HTML once, even if the text is already escaped."""
    return html.escape(html.unescape(s))


def attr(attrs, name):
    m = re.search(r'\b' + name + r'="([^"]*)"', attrs)
    return m.group(1) if m else None


def strip(s):
    s = re.sub(r'<label class="done-toggle".*?</label>', "", s, flags=re.S)
    s = re.sub(r'<span class="src">.*?</span>', "", s, flags=re.S)
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()


def inline_images(text, work):
    def rep(m):
        p = os.path.join(work, m.group(1))
        if not os.path.exists(p):
            print(f"WARNING missing image {p}"); return m.group(0)
        mt = mimetypes.guess_type(p)[0] or "image/png"
        data = open(p, "rb").read()
        if len(data) > 60_000:   # shrink big figures so the HTML stays light on phones
            try:
                import io
                from PIL import Image
                im = Image.open(io.BytesIO(data)).convert("RGB")
                if im.width > 1200:
                    im = im.resize((1200, round(im.height * 1200 / im.width)))
                buf = io.BytesIO(); im.save(buf, "JPEG", quality=80, optimize=True)
                if buf.tell() < len(data):
                    data, mt = buf.getvalue(), "image/jpeg"
            except Exception as e:
                print("note: could not compress", p, e)
        return 'src="data:%s;base64,%s"' % (mt, base64.b64encode(data).decode())
    return re.sub(r'src="img:([^"]+)"', rep, text)


def collect_hard(guide_text):
    """Return [(chapter_title, chapter_short, [(sec_id, sec_title, attrs, json)])] in document order."""
    events = [(m.start(), "ch", m) for m in CH_RE.finditer(guide_text)] + [(m.start(), "sec", m) for m in SEC_RE.finditer(guide_text)]
    events.sort(key=lambda e: e[0])
    out, cur = [], None
    for _, kind, m in events:
        if kind == "ch":
            h1 = re.search(r"<h1[^>]*>(.*?)</h1>", m.group(2), re.S)
            cur = (strip(h1.group(1)) if h1 else "Chapter", attr(m.group(1), "data-nav"), [])
            out.append(cur)
        else:
            if cur is None:
                cur = ("General", None, []); out.append(cur)
            sid = attr(m.group(1), "id") or "sec"
            h2 = re.search(r"<h2[^>]*>(.*?)</h2>", m.group(2), re.S)
            title = attr(m.group(1), "data-nav") or (strip(h2.group(1)) if h2 else sid)
            for q in QUIZ_RE.finditer(m.group(2)):
                if attr(q.group(1), "data-kind") == "hard":
                    cur[2].append((sid, title, q.group(1), q.group(2)))
    return [c for c in out if c[2]]


def main():
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(1)
    work = os.path.abspath(sys.argv[1]); base = os.path.dirname(work)
    meta = json.load(open(os.path.join(work, "meta.json"), encoding="utf8"))
    css = open(os.path.join(SKILL, "assets", "study.css"), encoding="utf8").read()
    js = open(os.path.join(SKILL, "assets", "study.js"), encoding="utf8").read()
    dockey = meta.get("dockey") or re.sub(r"\W+", "-", meta["title"]).lower()

    def fill(tpl, content, subtitle):
        t = open(os.path.join(SKILL, "templates", tpl), encoding="utf8").read()
        for k, v in {"{{CSS}}": css, "{{JS}}": js, "{{TITLE}}": html.escape(meta["title"]), "{{SUBTITLE}}": subtitle,
                     "{{DOCKEY}}": dockey, "{{LANG}}": meta.get("lang", "en"), "{{EXAM_MINUTES}}": str(meta.get("exam_minutes", 120)), "{{MOCK_N}}": str(meta.get("mock_size", 25)),
                     "{{ORIGIN_LEGEND}}": ('<span><span class="tag book">Book</span> question taken from the book</span><span><span class="tag gen">Not from book</span> new question in the book\'s style</span>' if meta.get("question_bank", True) else "")}.items():
            t = t.replace(k, v)
        return t.replace("{{CONTENT}}", inline_images(content, work))

    gfiles = sorted(glob.glob(os.path.join(work, "guide", "*.html")))
    if not gfiles:
        print("no guide fragments in", os.path.join(work, "guide")); sys.exit(1)
    guide = "\n".join(open(f, encoding="utf8").read() for f in gfiles)
    gout = os.path.join(base, meta.get("guide_out", "Study HTML/" + meta["title"] + " - Study Guide.html"))
    os.makedirs(os.path.dirname(gout), exist_ok=True)
    open(gout, "w", encoding="utf8").write(fill("guide.html", guide, meta.get("subtitle", "")))
    print("wrote", gout, f"({os.path.getsize(gout)//1024} KB)")

    efiles = sorted(glob.glob(os.path.join(work, "exam", "*.html")))
    first = [f for f in efiles if os.path.basename(f).startswith("00")]
    rest = [f for f in efiles if f not in first]
    parts = [open(f, encoding="utf8").read() for f in first]
    hard = collect_hard(guide)
    nq = 0
    for ch_title, ch_short, secs in hard:
        parts.append(f'<div class="chapter-head" data-nav="{esc(ch_short or ch_title)} — hard"><h1>Hard questions · {esc(ch_title)}</h1>'
                     f'<p>Every hard question from the study guide for this chapter.</p></div>')
        for sid, title, attrs, data in secs:
            nq += len(json.loads(data))
            parts.append(f'<section class="topic" id="exam-{sid}" data-nodone data-nav="{esc(title)}"><h2>{esc(title)}</h2>'
                         f'<div class="quiz" data-kind="hard" id="examq-{sid}" data-title="{esc(title)} — hard questions"><script type="application/json">{data}</script></div></section>')
    parts += [open(f, encoding="utf8").read() for f in rest]
    eout = os.path.join(base, meta.get("exam_out", "Study HTML/" + meta["title"] + " - Exam Practice.html"))
    os.makedirs(os.path.dirname(eout), exist_ok=True)
    open(eout, "w", encoding="utf8").write(fill("exam.html", "\n".join(parts), meta.get("exam_subtitle", meta.get("subtitle", ""))))
    print("wrote", eout, f"({os.path.getsize(eout)//1024} KB, {nq} hard MCQs collected from the guide + {len(efiles)} exam fragment(s))")


if __name__ == "__main__":
    main()
