#!/usr/bin/env python3
"""Headless-browser smoke test of built study files: JS errors, quiz grading, nav, written self-score,
no horizontal overflow at phone (375px), tablet (768px) and desktop (1440px) widths,
plus light, dark and phone screenshots to LOOK at.

usage: python3 smoke_test.py <outdir> <file.html> [<file.html> ...] [--chrome /path/to/chrome]

Writes test copies + screenshots into <outdir> (use the scratchpad, never the material folder) and
prints one JSON line of results per file. Needs a Chromium/Chrome binary; auto-detects PATH and the
Playwright cache (~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome).
"""
import glob, html, json, os, re, shutil, subprocess, sys

PROBE = r"""<script>
window.__errs=[];window.addEventListener('error',function(e){window.__errs.push(String(e.message))});
setTimeout(function(){
  var r={quizzes:0,graded:0,questions:0,scoreTexts:[],written:0,writtenScored:0,navGroups:0,navItems:0,dataErrors:0};
  function marks(){return Array.prototype.map.call(document.querySelectorAll('#progressTrack .pmark'),function(m){return parseFloat(m.style.left)});}
  var marksBefore=marks();
  r.dataErrors=document.querySelectorAll('.quiz .box.warn').length;
  document.querySelectorAll('.quiz').forEach(function(q){
    r.quizzes++;
    q.querySelectorAll('.q').forEach(function(qq){r.questions++;var i=qq.querySelector('input');if(i)i.click();});
    if(q.classList.contains('graded'))r.graded++;
    var s=q.querySelector('.score'); if(s&&r.scoreTexts.length<3)r.scoreTexts.push(s.textContent.slice(0,60));
  });
  r.track=!!document.querySelector('#progressTrack .progress-fill');
  document.querySelectorAll('.written').forEach(function(w){r.written++;var t=w.querySelector('textarea');
    if(t)t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    var c=w.querySelector('.w-rubric input[data-m]');if(c)c.click();if(/Self-score/.test((w.querySelector('.w-score')||{}).textContent||''))r.writtenScored++;});
  // progress-bar accuracy: markers must not move after quizzes expand, each chapter head must read
  // the previous chapter's marker, and the bottom must read 100%
  r.progress={markers:marks().length,moved:0,headErr:[],bottom:null};
  var mb=marksBefore, ma=marks(); for(var i=0;i<ma.length;i++)if(Math.abs((mb[i]||0)-ma[i])>0.01)r.progress.moved++;
  function pctNow(){window.dispatchEvent(new Event('scroll'));var f=document.querySelector('#progressTrack .progress-fill');return f?parseFloat(f.style.width)||0:0;}
  var heads=document.querySelectorAll('.content .chapter-head'), line=Math.min(window.innerHeight*0.3,260);
  for(var h=1;h<heads.length;h++){var top=heads[h].getBoundingClientRect().top+window.scrollY;
    window.scrollTo({top:Math.max(0,top-line+2),behavior:'instant'});var got=pctNow(),want=ma[h-1];
    if(want!==undefined&&Math.abs(got-want)>1.5)r.progress.headErr.push('head '+h+': bar '+got.toFixed(1)+'% vs marker '+want.toFixed(1)+'%');}
  window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});r.progress.bottom=Math.round(pctNow());
  r.navGroups=document.querySelectorAll('#navTree .nav-group').length;
  r.navItems=document.querySelectorAll('#navTree li').length;
  r.errors=window.__errs;
  r.width=window.innerWidth; r.scrollWidth=document.documentElement.scrollWidth;
  r.overflow=[];
  if(r.scrollWidth>r.width+1){document.querySelectorAll('.content *').forEach(function(e){
    if(e.closest('.table-wrap,pre,.sidebar'))return; var b=e.getBoundingClientRect();
    if(b.right>window.innerWidth+1&&r.overflow.length<8)r.overflow.push(e.tagName.toLowerCase()+(e.className?'.'+String(e.className).split(' ')[0]:'')+' right='+Math.round(b.right));});}
  document.body.setAttribute('data-smoke',JSON.stringify(r));
  window.scrollTo(0,0);
},400);
</script></body>"""

DARK = "<script>document.documentElement.setAttribute('data-theme','dark');</script></head>"


def find_chrome(arg):
    if arg:
        return arg
    for n in ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome"):
        p = shutil.which(n)
        if p:
            return p
    c = sorted(glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome")))
    return c[-1] if c else None


def run(chrome, args):
    base = [chrome, "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--virtual-time-budget=4000"]
    return subprocess.run(base + args, capture_output=True, text=True, timeout=120).stdout


def main():
    a = sys.argv[1:]
    chrome = None
    if "--chrome" in a:
        i = a.index("--chrome"); chrome = a[i + 1]; del a[i:i + 2]
    if len(a) < 2:
        print(__doc__); sys.exit(1)
    out, files = os.path.abspath(a[0]), a[1:]
    chrome = find_chrome(chrome)
    if not chrome:
        print("No Chromium found - skip the smoke test and say so in the report."); sys.exit(2)
    os.makedirs(out, exist_ok=True)
    bad = False
    for f in files:
        name = re.sub(r"\W+", "_", os.path.splitext(os.path.basename(f))[0])
        src = open(f, encoding="utf8").read()
        probe = os.path.join(out, name + ".probe.html")
        open(probe, "w", encoding="utf8").write(src.replace("</body>", PROBE, 1))
        res, ok = None, True
        widths = {}
        for wpx in (375, 768, 1440):   # phone, tablet, desktop
            # headless Chrome's window can't go below ~500px, so load the page in an iframe of exact width
            harness = os.path.join(out, name + ".w%d.html" % wpx)
            open(harness, "w", encoding="utf8").write(
                '<!DOCTYPE html><html><body style="margin:0"><iframe id="f" src="%s" style="border:0;width:%dpx;height:900px"></iframe>'
                '<script>setTimeout(function(){try{var d=document.getElementById("f").contentDocument;'
                'document.body.setAttribute("data-smoke",d.body.getAttribute("data-smoke")||"")}catch(e){document.body.setAttribute("data-smoke",JSON.stringify({errors:["iframe: "+e]}))}},2500)</script>'
                '</body></html>' % (os.path.basename(probe), wpx))
            dom = run(chrome, ["--window-size=1500,1000", "--allow-file-access-from-files", "--dump-dom", "file://" + harness])
            m = re.search(r'data-smoke="([^"]+)"', dom)
            r = json.loads(html.unescape(m.group(1))) if m else {"errors": ["probe did not run - page script crashed or timed out"]}
            if res is None:
                res = r
                ok = bool(m) and not r.get("errors") and not r.get("dataErrors") and r["graded"] == r["quizzes"] and r["writtenScored"] == r["written"] and r.get("track", False) and not r.get("progress", {}).get("moved") and not r.get("progress", {}).get("headErr") and r.get("progress", {}).get("bottom") == 100
            over = r.get("scrollWidth", 0) > r.get("width", 0) + 1
            widths[wpx] = ("OVERFLOW " + "; ".join(r.get("overflow", []))) if over else "fits"
            ok = ok and not over
        res["responsive"] = widths
        bad |= not ok
        light = os.path.join(out, name + ".light.png"); dark = os.path.join(out, name + ".dark.png")
        run(chrome, ["--window-size=1400,1800", "--screenshot=" + light, "file://" + os.path.abspath(f)])
        dpath = os.path.join(out, name + ".dark.html")
        open(dpath, "w", encoding="utf8").write(src.replace("</head>", DARK, 1))
        run(chrome, ["--window-size=1400,1800", "--screenshot=" + dark, "file://" + dpath])
        phone = os.path.join(out, name + ".phone.png")
        ph = os.path.join(out, name + ".phone.html")
        open(ph, "w", encoding="utf8").write('<!DOCTYPE html><html><body style="margin:0;background:#888">'
            '<iframe src="%s" style="border:0;width:390px;height:1600px;background:#fff"></iframe></body></html>' % os.path.basename(dpath))
        run(chrome, ["--window-size=390,1600", "--allow-file-access-from-files", "--screenshot=" + phone, "file://" + ph])
        print(("PASS " if ok else "FAIL ") + os.path.basename(f) + " " + json.dumps(res, ensure_ascii=False))
        print("     screenshots:", light, dark, phone)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
