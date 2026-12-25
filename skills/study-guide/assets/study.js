/* ===== Study Guide runtime (inlined by build.py). No external dependencies. ===== */
(function () {
  "use strict";
  var DOC = document.body.dataset.doc || "study";
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("sg:" + DOC + ":" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("sg:" + DOC + ":" + k, JSON.stringify(v)); } catch (e) {} }
  };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === "class") e.className = attrs[k]; else e.setAttribute(k, attrs[k]); }
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var LET = "ABCDEFGHIJ";

  /* ---------- theme ---------- */
  function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); var b = $("#themeBtn"); if (b) b.textContent = t === "dark" ? "☀ Light mode" : "☾ Dark mode"; }
  applyTheme(document.documentElement.getAttribute("data-theme") || "light");
  var themeBtn = $("#themeBtn");
  if (themeBtn) themeBtn.addEventListener("click", function () {
    var t = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(t); try { localStorage.setItem("sg:theme", t); } catch (e) {}
  });

  /* ---------- sidebar (holds title, theme, progress; no top navbar) ---------- */
  var mobile = function () { return window.matchMedia("(max-width:900px)").matches; };
  if (store.get("navCollapsed", false) && !mobile()) document.body.classList.add("nav-collapsed");
  function openNav() { if (mobile()) document.body.classList.add("nav-open"); else { document.body.classList.remove("nav-collapsed"); store.set("navCollapsed", false); } }
  function closeNav() { if (mobile()) document.body.classList.remove("nav-open"); else { document.body.classList.add("nav-collapsed"); store.set("navCollapsed", true); } }
  var navBtn = $("#navBtn"), navClose = $("#navClose"), backdrop = $("#navBackdrop");
  if (navBtn) navBtn.addEventListener("click", openNav);
  if (navClose) navClose.addEventListener("click", closeNav);
  if (backdrop) backdrop.addEventListener("click", function () { document.body.classList.remove("nav-open"); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") document.body.classList.remove("nav-open"); });

  /* ---------- build the index from the document ---------- */
  var nav = $("#navTree");
  var groups = [], cur = null, n = 0;
  $$(".content .chapter-head, .content section.topic").forEach(function (node) {
    if (!node.id) node.id = "s-" + (++n);
    if (node.classList.contains("chapter-head")) {
      cur = { head: node, title: node.dataset.nav || ($("h1", node) || node).textContent.trim(), items: [] };
      groups.push(cur);
    } else {
      if (!cur) { cur = { head: null, title: "Overview", items: [] }; groups.push(cur); }
      var h2 = $("h2", node);
      cur.items.push({ sec: node, title: node.dataset.nav || (h2 ? h2.textContent.trim() : node.id) });
    }
  });
  var closedGroups = store.get("closedGroups", {});
  groups.forEach(function (g, gi) {
    var wrap = el("div", { class: "nav-group" + (closedGroups[gi] ? " closed" : "") });
    var btn = el("button", { type: "button" }, '<span class="chev">▼</span><span class="gt">' + g.title + '</span><span class="nav-done"></span>');
    btn.addEventListener("click", function () {
      wrap.classList.toggle("closed"); closedGroups[gi] = wrap.classList.contains("closed"); store.set("closedGroups", closedGroups);
      if (!wrap.classList.contains("closed") && g.head) g.head.scrollIntoView();
    });
    wrap.appendChild(btn);
    var ul = el("ul");
    g.items.forEach(function (it) {
      var a = el("a", { href: "#" + it.sec.id }, '<span class="t">' + it.title + '</span><span class="nav-done"></span><span class="nav-badge" hidden></span>');
      a.addEventListener("click", function () { if (mobile()) document.body.classList.remove("nav-open"); });
      it.link = a;
      var li = el("li"); li.appendChild(a); ul.appendChild(li);
    });
    wrap.appendChild(ul);
    g.wrap = wrap; g.btn = btn;
    if (nav) nav.appendChild(wrap);
  });
  var linkFor = {};
  groups.forEach(function (g) { g.items.forEach(function (it) { linkFor[it.sec.id] = it.link; }); });

  var search = $("#navSearch");
  if (search) search.addEventListener("input", function () {
    var q = search.value.trim().toLowerCase();
    groups.forEach(function (g) {
      var any = false;
      g.items.forEach(function (it) {
        var hit = !q || it.title.toLowerCase().indexOf(q) >= 0 || it.sec.textContent.toLowerCase().indexOf(q) >= 0;
        it.link.parentNode.style.display = hit ? "" : "none"; if (hit) any = true;
      });
      g.wrap.style.display = any || !q ? "" : "none"; if (q && any) g.wrap.classList.remove("closed");
    });
  });

  /* scrollspy */
  if ("IntersectionObserver" in window) {
    var visible = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting ? e.boundingClientRect.top : undefined; });
      var best = null, bestTop = Infinity;
      for (var id in visible) if (visible[id] !== undefined && Math.abs(visible[id]) < bestTop) { bestTop = Math.abs(visible[id]); best = id; }
      if (!best) return;
      $$(".nav-group li a.active").forEach(function (a) { a.classList.remove("active"); });
      var a = linkFor[best];
      if (a) { a.classList.add("active"); var r = a.getBoundingClientRect(), sb = $(".sidebar").getBoundingClientRect(); if (r.top < sb.top || r.bottom > sb.bottom) a.scrollIntoView({ block: "nearest" }); }
    }, { rootMargin: "-40px 0px -55% 0px" });
    $$("section.topic").forEach(function (s) { io.observe(s); });
  }

  /* ---------- automatic "studied": a section is done when every question in it is answered
     (sections without questions: when you scroll to their end); a chapter when all its sections are ---------- */
  var done = store.get("done", {});
  function sectionComplete(sec) {
    var qz = $$(".quiz", sec);
    if (!qz.length) return !!done[sec.id];
    return qz.every(function (b) { return store.get("quiz:" + b.id, null); });
  }
  function refreshDone() {
    var secs = $$("section.topic"), total = 0, finished = 0;
    secs.forEach(function (s) {
      if (s.dataset.nodone !== undefined) return;
      total++;
      var ok = sectionComplete(s); if (ok) finished++;
      s.classList.toggle("is-done", ok);
      var a = linkFor[s.id]; if (a) $(".nav-done", a).textContent = ok ? "✓" : "";
    });
    groups.forEach(function (g) {
      var items = g.items.filter(function (it) { return it.sec.dataset.nodone === undefined; });
      var all = items.length && items.every(function (it) { return it.sec.classList.contains("is-done"); });
      $(".nav-done", g.btn).textContent = all ? "✓" : "";
      g.wrap.classList.toggle("all-done", !!all);
    });
    var p = $("#progressPill"); if (p && total) p.textContent = finished + " / " + total + " sections studied";
  }
  if ("IntersectionObserver" in window) {
    var endIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var s = e.target.parentNode;
        if (!$(".quiz", s) && !done[s.id]) { done[s.id] = true; store.set("done", done); refreshDone(); }
      });
    });
    $$("section.topic").forEach(function (s) { if (s.dataset.nodone === undefined && !$(".quiz", s)) { var m = el("div", { class: "end-sentinel" }); s.appendChild(m); endIO.observe(m); } });
  }

  /* ---------- reading-progress bar with chapter markers ----------
     Measured in CONTENT, not pixels: each section gets a fixed weight (its text length, read once
     at load), so the bar and the chapter markers don't drift when images load, quiz explanations
     open or reviews appear. Position = sections fully above the reading line + the fraction of the
     current section that is above it. */
  var track = $("#progressTrack"), fill = track && $(".progress-fill", track), pct = track && $(".progress-pct", track);
  var pitems = [], ptotal = 0;
  groups.forEach(function (g, gi) {
    if (g.head) pitems.push({ node: g.head, w: 1, g: gi });
    g.items.forEach(function (it) { pitems.push({ node: it.sec, w: Math.max(200, it.sec.textContent.length), g: gi, title: it.title }); });
  });
  pitems.forEach(function (it) { it.start = ptotal; ptotal += it.w; });
  ptotal = Math.max(1, ptotal);
  function docTop(node) { return node.getBoundingClientRect().top + window.scrollY; }
  function readLine() { return window.scrollY + Math.min(window.innerHeight * 0.3, 260); }
  function progressAt() {
    if (!pitems.length) return { f: 0 };
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) return { f: 1, it: pitems[pitems.length - 1] };
    var y = readLine(), cur = null;
    for (var i = 0; i < pitems.length; i++) { if (docTop(pitems[i].node) <= y) cur = i; else break; }
    if (cur === null) return { f: 0, it: pitems[0] };
    var it = pitems[cur], top = docTop(it.node);
    var bottom = cur + 1 < pitems.length ? docTop(pitems[cur + 1].node) : document.documentElement.scrollHeight;
    var inside = Math.min(1, Math.max(0, (y - top) / Math.max(1, bottom - top)));
    return { f: (it.start + inside * it.w) / ptotal, it: it };
  }
  function layoutMarkers() {
    if (!track) return;
    $$(".pmark", track).forEach(function (m) { m.remove(); });
    groups.forEach(function (g, gi) {
      if (!g.head) return;
      var last = null;
      pitems.forEach(function (it) { if (it.g === gi) last = it; });
      if (!last) return;
      var f = (last.start + last.w) / ptotal;
      var short = (g.title.match(/^[^·:—-]+/) || [g.title])[0].trim();
      var m = el("div", { class: "pmark", title: "End of " + g.title, style: "left:" + (f * 100) + "%" }, "<span>" + short + "</span>");
      if (f > 0.97) m.classList.add("last");
      track.appendChild(m);
    });
  }
  var lastF = -1;
  function onScroll() {
    if (!track) return;
    var p = progressAt();
    if (Math.abs(p.f - lastF) < 0.0005) return;
    lastF = p.f;
    fill.style.width = (p.f * 100) + "%";
    if (pct) pct.textContent = Math.round(p.f * 100) + "%";
    if (p.it) track.title = "Reading progress " + Math.round(p.f * 100) + "% · " + (p.it.title || groups[p.it.g].title) + " (click to jump)";
  }
  if (track) {
    track.addEventListener("click", function (e) {
      var r = track.getBoundingClientRect(), want = ((e.clientX - r.left) / r.width) * ptotal;
      var it = pitems[pitems.length - 1];
      for (var i = 0; i < pitems.length; i++) if (want < pitems[i].start + pitems[i].w) { it = pitems[i]; break; }
      var top = docTop(it.node), idx = pitems.indexOf(it);
      var bottom = idx + 1 < pitems.length ? docTop(pitems[idx + 1].node) : document.documentElement.scrollHeight;
      var inside = Math.min(1, Math.max(0, (want - it.start) / it.w));
      window.scrollTo({ top: Math.max(0, top + inside * (bottom - top) - Math.min(window.innerHeight * 0.3, 260)), behavior: "smooth" });
    });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", function () { lastF = -1; onScroll(); });
    window.addEventListener("load", function () { lastF = -1; onScroll(); });
    if (window.ResizeObserver) new ResizeObserver(function () { lastF = -1; onScroll(); }).observe(document.body);
    layoutMarkers(); onScroll();
  }

  /* ---------- automatic study-time tracking (guide only) ----------
     Counts ACTIVE time for the chapter being read: tab visible + input (scroll/click/key/touch)
     within the last IDLE ms. No ticking clock on screen; per-chapter totals in the nav, a total and
     an estimate of the time left (pace = time / material finished) in the sidebar. */
  var stBox = $("#studyTime");
  if (stBox && pitems.length) {
    var IDLE = 4 * 60 * 1000, TICK = 5000;
    var times = store.get("studyTimes", {}), paused = store.get("studyPaused", false);
    var lastAct = Date.now(), lastTick = Date.now();
    ["scroll", "click", "keydown", "touchstart", "pointermove", "input"].forEach(function (ev) {
      window.addEventListener(ev, function () { lastAct = Date.now(); }, { passive: true, capture: true });
    });
    function gkey(gi) { var g = groups[gi]; return g.head ? g.head.id : "overview"; }
    function fmt(ms) {
      var m = Math.round(ms / 60000);
      if (m < 1) return "<1 m";
      return m < 60 ? m + " m" : Math.floor(m / 60) + " h " + (m % 60 ? (m % 60) + " m" : "");
    }
    groups.forEach(function (g) {
      if (!g.btn) return;
      var t = el("span", { class: "nav-time", title: "Active study time in this chapter" });
      g.btn.insertBefore(t, $(".nav-done", g.btn)); g.timeEl = t;
    });
    stBox.hidden = false;
    stBox.innerHTML = '<div class="st-line"><span class="st-total"></span><span class="st-left"></span></div>' +
      '<div class="st-btns"><button class="iconbtn" type="button" data-st="pause"></button>' +
      '<button class="iconbtn" type="button" data-st="reset" title="Set all chapter times back to 0">Reset times</button></div>';
    var stTotal = $(".st-total", stBox), stLeft = $(".st-left", stBox), stPause = $('[data-st="pause"]', stBox);
    function render() {
      var total = 0, doneW = 0, leftW = 0;
      groups.forEach(function (g, gi) {
        var t = times[gkey(gi)] || 0; total += t;
        if (g.timeEl) g.timeEl.textContent = t >= 60000 ? fmt(t) : "";
      });
      pitems.forEach(function (it) {
        if (!it.title) return;
        var nd = it.node.dataset.nodone !== undefined; if (nd) return;
        if (it.node.classList.contains("is-done")) doneW += it.w; else leftW += it.w;
      });
      stTotal.textContent = "Study time: " + (total >= 60000 ? fmt(total) : "0 m");
      if (total >= 5 * 60000 && doneW > 0) {
        stLeft.textContent = leftW ? "≈ " + fmt(total / doneW * leftW) + " left at your pace" : "all sections studied";
        stLeft.title = "Estimate: your time so far ÷ the material you've finished × the material left";
      } else { stLeft.textContent = ""; }
      stPause.textContent = paused ? "Resume tracking" : "Pause tracking";
      stBox.classList.toggle("paused", paused);
    }
    stPause.addEventListener("click", function () { paused = !paused; store.set("studyPaused", paused); lastTick = Date.now(); render(); });
    $('[data-st="reset"]', stBox).addEventListener("click", function () {
      if (!confirm("Reset all chapter study times to 0?")) return;
      times = {}; store.set("studyTimes", times); render();
    });
    function tick() {
      var now = Date.now(), dt = Math.min(now - lastTick, TICK * 3); lastTick = now;
      if (paused || document.visibilityState !== "visible" || now - lastAct > IDLE) return;
      var p = progressAt(); if (!p.it) return;
      var k = gkey(p.it.g); times[k] = (times[k] || 0) + dt; store.set("studyTimes", times);
    }
    setInterval(function () { tick(); render(); }, TICK);
    document.addEventListener("visibilitychange", function () { lastTick = Date.now(); });
    window.__studyTime = { tick: tick, render: render, times: function () { return times; }, set: function (t) { lastTick = t; }, act: function (t) { lastAct = t; } };
    render();
  }

  /* ---------- quiz engine: instant feedback per question, review at the end ---------- */
  var quizzes = [];
  function readQuizData(box) {
    var sc = $('script[type="application/json"]', box);
    if (!sc) return [];
    try { return JSON.parse(sc.textContent); } catch (e) { box.innerHTML = '<div class="box warn"><span class="box-t">Quiz data error</span>' + e.message + "</div>"; return null; }
  }
  function updateNavBadge(sec) {
    if (!sec) return; var a = linkFor[sec.id]; if (!a) return;
    var parts = [], worst = 1;
    $$(".quiz", sec).forEach(function (qz) {
      var r = store.get("quiz:" + qz.id, null);
      if (r) { parts.push(r.s + "/" + r.t); worst = Math.min(worst, r.s / r.t); }
    });
    var b = $(".nav-badge", a);
    if (!parts.length) { b.hidden = true; return; }
    b.hidden = false; b.textContent = parts.join(" · ");
    b.className = "nav-badge " + (worst >= 0.8 ? "good" : worst < 0.6 ? "weak" : "");
  }

  function renderQuiz(box, data) {
    var kind = box.dataset.kind === "hard" ? "hard" : "standard";
    box.classList.add(kind); box.classList.remove("graded");
    var title = box.dataset.title || (kind === "hard" ? "Hard challenge" : "Check your understanding");
    var qs = data.map(function (q, i) {
      var order = q.options.map(function (_, k) { return k; });
      if (q.type !== "tf" && !q.noshuffle && box.dataset.noshuffle === undefined) shuffle(order);
      return { q: q, i: i, order: order, done: false, ok: false };
    });
    box.innerHTML = "";
    var head = el("div", { class: "quiz-head" }, '<span class="tag">' + (kind === "hard" ? "Hard" : "Quiz") + "</span><h3>" + title + '</h3><span class="hint qcount"></span>');
    var body = el("div", { class: "quiz-body" });
    var score = el("div", { class: "score" });
    var foot = el("div", { class: "quiz-foot" });
    var retry = el("button", { class: "btn secondary", type: "button" }, "Retry (reshuffle)");
    var prev = store.get("quiz:" + box.id, null);
    var hint = el("span", { class: "hint" }, prev ? "Last score: " + prev.s + "/" + prev.t + (prev.best !== undefined ? " · best " + prev.best + "/" + prev.t : "") : "Pick an answer — you'll see right away whether it's correct and why.");
    foot.appendChild(retry); foot.appendChild(hint);
    var counter = $(".qcount", head);
    function updateCounter() {
      var a = qs.filter(function (x) { return x.done; }).length, r = qs.filter(function (x) { return x.ok; }).length;
      counter.textContent = a ? a + " / " + qs.length + " answered · " + r + " correct" : qs.length + (qs.length === 1 ? " question" : " questions");
    }

    qs.forEach(function (item, idx) {
      var q = item.q, name = box.id + "-q" + idx;
      var qd = el("div", { class: "q", id: name });
      var meta = (q.origin === "book" ? ' <span class="tag book">Book</span>' : q.origin === "new" ? ' <span class="tag gen">Not from book</span>' : "") + (q.outside ? '<span class="ext"></span>' : "");
      qd.appendChild(el("div", { class: "q-text" }, '<span class="qn">' + (idx + 1) + ".</span>" + q.q + meta));
      item.order.forEach(function (orig, pos) {
        var why = q.why && q.why[orig] ? q.why[orig] : "";
        qd.appendChild(el("label", { class: "opt", "data-orig": orig },
          '<input type="radio" name="' + name + '" value="' + orig + '"><span class="letter">' + LET[pos] + '.</span><span><span class="otext">' + q.options[orig] + '</span><span class="why">' + why + "</span></span>"));
      });
      qd.appendChild(el("div", { class: "verdict" }));
      qd.appendChild(el("div", { class: "explain" }, "<b>Explanation:</b> " + (q.explain || "")));
      body.appendChild(qd);
      item.node = qd;
      qd.addEventListener("change", function (e) {
        if (item.done || !e.target.matches("input")) return;
        answer(item, +e.target.value);
      });
    });
    box.appendChild(head); box.appendChild(body); box.appendChild(score); box.appendChild(foot);
    updateCounter();
    retry.addEventListener("click", function () { renderQuiz(box, data); box.scrollIntoView(); });

    function answer(item, chosen) {
      var ans = item.q.answer;
      item.done = true; item.ok = chosen === ans;
      item.node.classList.add("answered");
      $$("input", item.node).forEach(function (i) { i.disabled = true; });
      $$(".opt", item.node).forEach(function (o) {
        var orig = +o.dataset.orig;
        if (orig === ans) o.classList.add("correct");
        else if (orig === chosen) o.classList.add("chosen-wrong");
      });
      var v = $(".verdict", item.node);
      if (item.ok) { v.className = "verdict ok"; v.textContent = "✔ Correct"; }
      else { v.className = "verdict bad"; v.textContent = "✘ Not quite — the correct answer is " + LET[item.order.indexOf(ans)] + "."; }
      updateCounter();
      if (qs.every(function (x) { return x.done; })) finish();
    }

    function finish() {
      box.classList.add("graded");
      var right = qs.filter(function (x) { return x.ok; }).length, t = qs.length, pct = Math.round(100 * right / t);
      var wrongList = qs.map(function (x, i) { return { n: i + 1, x: x }; }).filter(function (w) { return !w.x.ok; });
      var cls = pct >= 80 ? "good" : pct >= 60 ? "mid" : "low";
      score.className = "score show " + cls;
      var msg = pct >= 80 ? "Strong — you've got this section." : pct >= 60 ? "Decent — review the points below." : "Needs review — re-read this section, then retry.";
      var html = '<b class="big">' + right + " / " + t + "</b> (" + pct + "%) — " + msg;
      if (wrongList.length) html += "<div class=\"review-h\">Review what you missed:</div><ul>" + wrongList.map(function (w) {
        return '<li><a data-go="' + w.x.node.id + '">Question ' + w.n + "</a>" + (w.x.q.covers ? " — <i>" + w.x.q.covers + "</i>" : "") + "</li>";
      }).join("") + "</ul>";
      score.innerHTML = html;
      $$("a[data-go]", score).forEach(function (a) { a.addEventListener("click", function () { document.getElementById(a.dataset.go).scrollIntoView({ block: "center" }); }); });
      var best = Math.max(right, (prev && prev.best) || 0);
      if (box.dataset.mock === undefined) store.set("quiz:" + box.id, { s: right, t: t, best: best });
      hint.textContent = "Last score: " + right + "/" + t + " · best " + best + "/" + t;
      updateNavBadge(box.closest("section.topic"));
      refreshDone();
      document.dispatchEvent(new CustomEvent("sg:graded"));
    }
  }

  var qn = 0;
  $$(".quiz").forEach(function (box) {
    if (!box.id) box.id = "quiz-" + (++qn);
    var data = readQuizData(box);
    if (!data) return;
    box._data = data;
    quizzes.push(box);
    renderQuiz(box, data);
  });
  $$("section.topic").forEach(updateNavBadge);
  refreshDone();

  /* ---------- written questions: Enter (or the button) shows the model answer ---------- */
  var wn = 0;
  $$(".written").forEach(function (w) {
    if (!w.id) w.id = "w-" + (++wn);
    var marks = +(w.dataset.marks || 0);
    var rubric = $(".w-rubric", w), ans = $(".w-answer", w);
    var head = el("div", { class: "w-head" });
    var q = $(".w-q", w); w.insertBefore(head, w.firstChild); head.appendChild(q);
    if (marks) head.appendChild(el("span", { class: "marks" }, "[" + marks + " marks]"));
    var ta = el("textarea", { placeholder: "Write your answer, then press Enter to see the model answer (Shift+Enter = new line)" });
    ta.value = store.get("w:" + w.id, "");
    ta.addEventListener("input", function () { store.set("w:" + w.id, ta.value); });
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); reveal(true); }
    });
    w.insertBefore(ta, ans);
    var foot = el("div", { class: "quiz-foot", style: "background:none;border:0;padding:4px 0" });
    var btn = el("button", { class: "btn", type: "button" }, "Show model answer");
    var sc = el("span", { class: "w-score" });
    foot.appendChild(btn); foot.appendChild(sc);
    w.appendChild(foot);
    var saved = store.get("wr:" + w.id, null);
    if (rubric) {
      $$("li", rubric).forEach(function (li, i) {
        var m = +(li.dataset.marks || 1);
        li.innerHTML = '<label><input type="checkbox" data-m="' + m + '"><span>' + li.innerHTML + '</span><span class="m">+' + m + "</span></label>";
        if (saved && saved.c && saved.c[i]) $("input", li).checked = true;
      });
      rubric.insertBefore(el("li", { class: "hint" }, "Tick every point your answer actually contains:"), rubric.firstChild);
      rubric.addEventListener("change", tally);
    }
    function tally() {
      var got = 0, c = [];
      $$("input[data-m]", w).forEach(function (cb) { c.push(cb.checked); if (cb.checked) got += +cb.dataset.m; });
      var tot = marks || $$("input[data-m]", w).reduce(function (s, cb) { return s + +cb.dataset.m; }, 0);
      got = Math.min(got, tot);
      sc.textContent = "Self-score: " + got + " / " + tot;
      store.set("wr:" + w.id, { s: got, t: tot, c: c });
      document.dispatchEvent(new CustomEvent("sg:graded"));
    }
    function reveal(show) {
      var on = show === true ? true : !w.classList.contains("revealed");
      w.classList.toggle("revealed", on);
      btn.textContent = on ? "Hide model answer" : "Show model answer";
      if (on) { tally(); ans.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    }
    btn.addEventListener("click", reveal);
    if (saved) { w.classList.add("revealed"); btn.textContent = "Hide model answer"; tally(); }
  });

  /* ---------- exam dashboard ---------- */
  var dash = $("#examDash");
  function refreshDash() {
    if (!dash) return;
    var qs = 0, qr = 0, qt = 0, nd = 0, ws = 0, wt = 0, wd = 0, sets = 0;
    quizzes.forEach(function (b) { if (b.dataset.mock !== undefined) return; sets++; qt += b._data.length; var r = store.get("quiz:" + b.id, null); if (r) { nd++; qs += r.s; qr += r.t; } });
    $$(".written").forEach(function (w) { var r = store.get("wr:" + w.id, null); wt += +(w.dataset.marks || 0); if (r) { wd++; ws += r.s; } });
    var pct = qr ? Math.round(100 * qs / qr) : 0;
    dash.innerHTML =
      '<div><div class="n">' + nd + " / " + sets + '</div><div class="l">MCQ sets finished</div></div>' +
      '<div><div class="n">' + (qr ? qs + " / " + qr : "—") + '</div><div class="l">MCQ correct' + (qr ? " (" + pct + "%)" : "") + "</div></div>" +
      '<div><div class="n">' + qt + '</div><div class="l">MCQs in this file</div></div>' +
      '<div><div class="n">' + (wd ? ws + " / " + wt : "—") + '</div><div class="l">Written self-score (' + wd + " answered)</div></div>";
  }
  document.addEventListener("sg:graded", refreshDash);
  refreshDash();
  var reset = $("#resetAll");
  if (reset) reset.addEventListener("click", function () {
    if (!confirm("Clear all saved scores and answers in this file?")) return;
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf("sg:" + DOC + ":") === 0) localStorage.removeItem(k); });
    location.reload();
  });

  /* timer */
  var tBtn = $("#timerBtn"), tOut = $("#timerOut"), tMin = $("#timerMin"), tH = null, tEnd = 0;
  if (tBtn) tBtn.addEventListener("click", function () {
    if (tH) { clearInterval(tH); tH = null; tBtn.textContent = "Start timer"; tOut.textContent = ""; return; }
    tEnd = Date.now() + (+tMin.value || 60) * 60000; tBtn.textContent = "Stop timer";
    tH = setInterval(function () {
      var left = Math.max(0, tEnd - Date.now()), m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
      tOut.textContent = "⏱ " + m + ":" + (s < 10 ? "0" : "") + s; tOut.classList.toggle("low", left < 5 * 60000);
      if (!left) { clearInterval(tH); tH = null; tBtn.textContent = "Start timer"; alert("Time is up!"); }
    }, 500);
  });

  /* random mock exam from every non-mock quiz in the file */
  var mockBtn = $("#mockBtn");
  if (mockBtn) mockBtn.addEventListener("click", function () {
    var pool = [];
    quizzes.forEach(function (b) { if (b.dataset.mock === undefined) b._data.forEach(function (q) { pool.push(q); }); });
    var count = Math.min(+($("#mockN").value) || 20, pool.length);
    var pick = shuffle(pool.slice()).slice(0, count);
    var host = $("#mockHost"); host.innerHTML = "";
    var box = el("div", { class: "quiz", id: "mock", "data-kind": "hard", "data-mock": "", "data-title": "Random mock exam — " + count + " questions" });
    host.appendChild(box); box._data = pick; renderQuiz(box, pick); box.scrollIntoView();
  });
})();
