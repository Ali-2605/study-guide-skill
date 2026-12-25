#!/usr/bin/env python3
"""Extract study material into page-tagged text + an inventory for coverage checking.

usage: python3 extract_material.py <material_folder> <workdir> [--exclude NAME ...] [--render] [--images] [--dpi 70]

Writes into <workdir>/extracted/:
  text/<key>.txt      every page as "===== [KEY p.N] =====" followed by its text
  pages/<key>/pN.png  (--render) rendered pages that contain figures or almost no text, to LOOK at
  images/<key>/pN-i.png (--images) embedded figures, for optional embedding in the guide
  inventory.json      files, keys, page counts, chars & images per page, flags
Prints a summary table. Keys are suggestions; meta.json "sources" maps key -> file.
"""
import json, os, re, sys, zipfile, html

SKIP_EXT = {".xlsx", ".xls", ".csv", ".zip", ".rar", ".exe", ".mp4", ".mp3"}
TEXT_EXT = {".txt", ".md"}
IMG_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp"}


def key_for(name, used):
    base = os.path.splitext(os.path.basename(name))[0]
    m = re.search(r"(?:ch(?:apter)?|lec(?:ture)?|week|unit|sec(?:tion)?)\s*[_\-.]?\s*(\d+)", base, re.I)
    if m:
        word = re.match(r"[a-z]+", m.group(0), re.I).group(0).lower()
        pre = {"ch": "CH", "chapter": "CH", "lec": "L", "lecture": "L", "week": "W", "unit": "U", "sec": "S", "section": "S"}.get(word, "F")
        k = f"{pre}{int(m.group(1))}"
    else:
        words = [w for w in re.split(r"[^A-Za-z0-9]+", base) if w]
        k = "".join(words).upper() if len("".join(words)) <= 8 else "".join(w[0] for w in words).upper()[:8]
        if not k or not k[0].isalpha():
            k = "F" + k
    k0, i = k, 2
    while k in used:
        k = f"{k0}_{i}"; i += 1
    used.add(k)
    return k


def pdf_pages(path, key, out, render, images, dpi):
    import pymupdf
    doc = pymupdf.open(path)
    pages = []
    for p in doc:
        n = p.number + 1
        t = p.get_text("text").strip()
        imgs = p.get_images(full=True)
        draws = len(p.get_drawings()) if render else 0
        info = {"n": n, "chars": len(t), "images": len(imgs), "text": t}
        if render and (imgs or draws > 25 or len(t) < 60):
            d = os.path.join(out, "pages", key); os.makedirs(d, exist_ok=True)
            fn = os.path.join(d, f"p{n}.png")
            p.get_pixmap(dpi=dpi).save(fn)
            info["render"] = os.path.relpath(fn, os.path.dirname(out))
        big = [im for im in imgs if im[2] * im[3] >= 600 * 600]
        if len(t) < 40 and big:
            # scanned page (photo/CamScanner): no text layer. Save the full-resolution scan cut into
            # readable strips (tall phone screenshots are unreadable as one rendered page).
            info["scanned"] = True
            from PIL import Image
            import io
            d = os.path.join(out, "pages", key); os.makedirs(d, exist_ok=True)
            best = max(big, key=lambda im: im[2] * im[3])
            im = Image.open(io.BytesIO(doc.extract_image(best[0])["image"])).convert("RGB")
            w, h = im.size
            step = max(1300, int(w * 1.25))
            strips, y = [], 0
            while True:
                fn = os.path.join(d, f"p{n}-s{len(strips) + 1}.png")
                im.crop((0, y, w, min(h, y + step))).save(fn)
                strips.append(os.path.relpath(fn, os.path.dirname(out)))
                if y + step >= h:
                    break
                y += step - 60
            info["strips"] = strips
        if images and imgs and not info.get("scanned"):
            d = os.path.join(out, "images", key); os.makedirs(d, exist_ok=True)
            for i, im in enumerate(imgs):
                try:
                    pix = pymupdf.Pixmap(doc, im[0])
                    if pix.width < 120 or pix.height < 80:
                        continue
                    if pix.n - pix.alpha >= 4:
                        pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
                    pix.save(os.path.join(d, f"p{n}-{i}.png"))
                except Exception:
                    pass
        pages.append(info)
    return pages


def pptx_pages(path):
    from pptx import Presentation
    pages = []
    for i, s in enumerate(Presentation(path).slides, 1):
        parts, imgs = [], 0
        for sh in s.shapes:
            if sh.has_text_frame:
                parts.append(sh.text_frame.text)
            if getattr(sh, "has_table", False) and sh.has_table:
                for r in sh.table.rows:
                    parts.append(" | ".join(c.text for c in r.cells))
            if sh.shape_type == 13:
                imgs += 1
        if s.has_notes_slide and s.notes_slide.notes_text_frame.text.strip():
            parts.append("[notes] " + s.notes_slide.notes_text_frame.text)
        t = "\n".join(x for x in parts if x.strip())
        pages.append({"n": i, "chars": len(t), "images": imgs, "text": t})
    return pages


def docx_pages(path):
    with zipfile.ZipFile(path) as z:
        xml = z.read("word/document.xml").decode("utf8", "ignore")
    paras = [re.sub(r"<[^>]+>", "", p) for p in re.findall(r"<w:p[ >].*?</w:p>", xml, re.S)]
    text = "\n".join(html.unescape(p) for p in paras if p.strip())
    # fake "pages" of ~3000 chars so coverage still works
    chunks = [text[i:i + 3000] for i in range(0, len(text), 3000)] or [""]
    return [{"n": i + 1, "chars": len(c), "images": 0, "text": c} for i, c in enumerate(chunks)]


def html_pages(path):
    raw = open(path, encoding="utf8", errors="ignore").read()
    looks_output = bool(re.search(r'class="quiz\b|sg:theme|data-doc="|Study Guide</title>|Exam Practice</title>', raw))
    body = re.sub(r"(?is)<(script|style|head)\b.*?</\1>", " ", raw)
    body = re.sub(r"(?i)<br\s*/?>|</(p|div|li|tr|h[1-6]|section)>", "\n", body)
    text = html.unescape(re.sub(r"<[^>]+>", " ", body))
    text = "\n".join(re.sub(r"[ \t]+", " ", l).strip() for l in text.splitlines() if l.strip())
    chunks = [text[i:i + 3000] for i in range(0, len(text), 3000)] or [""]
    return [{"n": i + 1, "chars": len(c), "images": 0, "text": c} for i, c in enumerate(chunks)], looks_output


def main():
    a = sys.argv[1:]
    if len(a) < 2:
        print(__doc__); sys.exit(1)
    folder, work = os.path.abspath(a[0]), os.path.abspath(a[1])
    excl, render, images, dpi = [], "--render" in a, "--images" in a, 70
    for i, x in enumerate(a):
        if x == "--exclude":
            j = i + 1
            while j < len(a) and not a[j].startswith("--"):
                excl.append(a[j].lower()); j += 1
        if x == "--dpi":
            dpi = int(a[i + 1])
    out = os.path.join(work, "extracted")
    os.makedirs(os.path.join(out, "text"), exist_ok=True)
    used, inv, skipped, flags = set(), [], [], []
    allf = []
    for root, dirs, files in os.walk(folder):
        dirs[:] = sorted(d for d in dirs if not d.startswith((".", "_study_build")) and d.lower() not in excl)
        allf += [os.path.join(root, f) for f in files]
    # primary documents claim the short keys (CH1...) before html/notes
    allf.sort(key=lambda p: (os.path.splitext(p)[1].lower() in (".html", ".htm", ".md", ".txt"), os.path.relpath(p, folder).lower()))
    if True:
        for p in allf:
            f = os.path.basename(p); rel = os.path.relpath(p, folder); ext = os.path.splitext(f)[1].lower()
            if any(e in rel.lower() for e in excl) or rel.startswith("_study_build"):
                skipped.append((rel, "excluded")); continue
            if ext in SKIP_EXT:
                skipped.append((rel, "not study text (spreadsheet/archive/media)")); continue
            key = key_for(f, used)
            try:
                if ext == ".pdf":
                    pages = pdf_pages(p, key, out, render, images, dpi)
                elif ext == ".pptx":
                    pages = pptx_pages(p)
                elif ext == ".docx":
                    pages = docx_pages(p)
                elif ext in (".html", ".htm"):
                    pages, looks_output = html_pages(p)
                    if looks_output:
                        flags.append((rel, "looks like a PREVIOUS STUDY-GUIDE OUTPUT (has quizzes) - ask the user before treating it as material"))
                elif ext in TEXT_EXT:
                    t = open(p, encoding="utf8", errors="ignore").read()
                    pages = [{"n": 1, "chars": len(t), "images": 0, "text": t}]
                elif ext in IMG_EXT:
                    inv.append({"key": key, "file": rel, "kind": "image", "pages": [], "note": "view directly with Read"}); continue
                else:
                    used.discard(key); skipped.append((rel, "unknown type")); continue
            except Exception as e:
                used.discard(key); skipped.append((rel, f"error: {e}")); continue
            with open(os.path.join(out, "text", key + ".txt"), "w", encoding="utf8") as fh:
                fh.write(f"# {rel}\n")
                for pg in pages:
                    fh.write(f"\n===== [{key} p.{pg['n']}] ({pg['chars']} chars, {pg['images']} img) =====\n{pg['text']}\n")
            scanned = [pg["n"] for pg in pages if pg.get("scanned")]
            if scanned:
                flags.append((rel, f"SCANNED, no text layer on {len(scanned)} page(s): READ the strips in pages/{key}/pN-sK.png (they count for coverage)"))
            low = [pg["n"] for pg in pages if pg["chars"] < 40 and pg["images"] and not pg.get("scanned")]
            inv.append({"key": key, "file": rel, "kind": ext[1:], "pages": [{k: v for k, v in pg.items() if k != "text"} | {"head": pg["text"][:90].replace("\n", " ")} for pg in pages],
                        "total_chars": sum(pg["chars"] for pg in pages),
                        "image_only_pages": low})
    json.dump({"folder": folder, "files": inv, "skipped": skipped, "flags": flags}, open(os.path.join(out, "inventory.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(f"{'KEY':<10}{'PAGES':>6}{'CHARS':>9}{'IMGS':>6}  FILE")
    for f in inv:
        print(f"{f['key']:<10}{len(f['pages']):>6}{f.get('total_chars', 0):>9}{sum(p['images'] for p in f['pages']):>6}  {f['file']}"
              + (f"   [image-only pages: {f['image_only_pages'][:12]}]" if f.get("image_only_pages") else ""))
    for s in skipped:
        print(f"SKIPPED  {s[0]}  ({s[1]})")
    for s in flags:
        print(f"FLAG     {s[0]}  ({s[1]})")
    print(f"\nText: {out}/text/   Inventory: {out}/inventory.json" + (f"   Rendered pages: {out}/pages/" if render else ""))


if __name__ == "__main__":
    main()
