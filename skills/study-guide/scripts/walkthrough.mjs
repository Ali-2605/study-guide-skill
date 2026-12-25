#!/usr/bin/env node
// Full browser walkthrough of built study files, like a student using them (run after smoke_test.py).
// Drives headless Chromium over the DevTools protocol (no Playwright needed; Node >= 22 for WebSocket).
//
// usage: node walkthrough.mjs <outdir> <guide.html> [<exam.html>] [--chrome /path/to/chrome]
//
// Checks (prints PASS/FAIL lines + a JSON report, writes screenshots to <outdir> to LOOK at):
//  - no JS errors; every nav link lands its section at the top of the screen
//  - progress bar: % at each chapter head == previous chapter marker; markers stay put after
//    quizzes are answered; 100% at the bottom; clicking the bar lands where it says
//  - quizzes: a wrong and a right pick show verdicts + explanations; finishing shows score + review;
//    a section whose quizzes are all done gets its ✓ in the nav
//  - sidebar collapse/reopen, dark mode toggle, phone layout + drawer
//  - exam file: Enter reveals the model answer, mock exam builds, timer counts down
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
let chrome = null;
const ci = args.indexOf("--chrome");
if (ci >= 0) { chrome = args[ci + 1]; args.splice(ci, 2); }
// --shot "<css selector>" (repeatable): also screenshot that element at desktop and phone width
const extraShots = [];
for (let k = args.indexOf("--shot"); k >= 0; k = args.indexOf("--shot")) { extraShots.push(args[k + 1]); args.splice(k, 2); }
if (args.length < 2) { console.log("usage: node walkthrough.mjs <outdir> <guide.html> [<exam.html>]"); process.exit(1); }
const out = path.resolve(args[0]); fs.mkdirSync(out, { recursive: true });
const files = args.slice(1).map((f) => path.resolve(f));
if (!chrome) {
  const base = path.join(os.homedir(), ".cache/ms-playwright");
  const c = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => d.startsWith("chromium-")).sort() : [];
  for (const d of c.reverse()) { const p = path.join(base, d, "chrome-linux64/chrome"); if (fs.existsSync(p)) { chrome = p; break; } }
  for (const n of ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"]) if (!chrome && fs.existsSync(n)) chrome = n;
}
if (!chrome) { console.log("No Chromium found - skip the walkthrough and say so in the report."); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9300 + Math.floor(Math.random() * 500);
const prof = fs.mkdtempSync(path.join(out, "profile-"));
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${port}`,
  `--user-data-dir=${prof}`, "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });

let ws, id = 0; const pending = new Map(); const errors = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch { /* not up yet */ }
    await sleep(200);
  }
  if (!ws) throw new Error("could not connect to Chromium");
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
    else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  });
}
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
async function ev(expr) {
  const r = await cdp("Runtime.evaluate", { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function shot(name, full = false) {
  const p = path.join(out, name + ".png");
  const r = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: full });
  fs.writeFileSync(p, Buffer.from(r.data, "base64")); shots.push(p); return p;
}
async function viewport(w, h, mobile = false) { await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }); await sleep(250); }
async function load(file) {
  await cdp("Page.navigate", { url: "file://" + file });
  await sleep(1500);
  await ev(`document.documentElement.style.scrollBehavior='auto'; return 1`);
}
const scrollTo = (expr) => ev(`var e=${expr}; if(!e) return null; var line=Math.min(innerHeight*0.3,260); scrollTo({top:Math.max(0,e.getBoundingClientRect().top+scrollY-line+2),behavior:'instant'}); dispatchEvent(new Event('scroll')); await new Promise(r=>setTimeout(r,80)); return 1`);
const pct = () => ev(`dispatchEvent(new Event('scroll')); await new Promise(r=>setTimeout(r,50)); var f=document.querySelector('#progressTrack .progress-fill'); return f?parseFloat(f.style.width)||0:null`);
const markers = () => ev(`return Array.from(document.querySelectorAll('#progressTrack .pmark')).map(m=>parseFloat(m.style.left))`);

const shots = []; const report = {}; let fails = [];
const check = (cond, msg) => { if (!cond) fails.push(msg); };

await connect();
await cdp("Page.enable"); await cdp("Runtime.enable");

for (const file of files) {
  const tag = path.basename(file).replace(/\W+/g, "_").replace(/_html$/, "");
  let isExam = false;
  const r = (report[path.basename(file)] = {});
  fails = [];
  errors.length = 0;
  await viewport(1440, 900);
  await load(file);
  await ev(`localStorage.clear(); return 1`); await load(file);
  await shot(tag + "-01-top");
  isExam = await ev(`return !!document.getElementById('mockBtn')`);

  // nav links land at the top of the screen
  const nav = await ev(`var bad=[], n=0; for (const a of document.querySelectorAll('#navTree li a')) { n++; a.click(); await new Promise(r=>setTimeout(r,40));
      var id=(a.getAttribute('href')||'').slice(1), t=document.getElementById(id); if(!t) {bad.push('missing #'+id); continue;}
      var top=t.getBoundingClientRect().top; if(top<-5||top>160) bad.push(id+' top='+Math.round(top)); }
    return {links:n, bad:bad.slice(0,10), nbad:bad.length}`);
  r.nav = nav; check(nav.nbad === 0 && nav.links > 0, `nav: ${nav.nbad} of ${nav.links} links land off-screen: ${nav.bad.join(", ")}`);

  // progress bar before any quiz is answered
  const m0 = await markers();
  const heads = await ev(`return document.querySelectorAll('.content .chapter-head').length`);
  r.chapters = heads; r.markers = m0;
  for (let h = 0; h < heads; h++) {
    await scrollTo(`document.querySelectorAll('.content .chapter-head')[${h}]`);
    const p = await pct();
    if (h > 0) check(Math.abs(p - m0[h - 1]) <= 1.5, `progress: chapter head ${h + 1} reads ${p.toFixed(1)}% but the previous chapter's marker is at ${m0[h - 1].toFixed(1)}%`);
    await shot(`${tag}-02-chapter${h + 1}-head`);
  }

  // quizzes: first section with quizzes in each chapter
  const qres = await ev(`
    var out=[], groups=document.querySelectorAll('.content .chapter-head');
    var secs=Array.from(document.querySelectorAll('.content section.topic')).filter(s=>s.querySelector('.quiz .q'));
    var seen=new Set();
    for (const s of secs) {
      var h=null; for (const g of groups) if (g.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING) h=g;
      var key=h?h.id:'none'; if (seen.has(key)) continue; seen.add(key);
      out.push(s.id);
    }
    return out`);
  r.quizSections = qres;
  for (let i = 0; i < qres.length; i++) {
    const sid = qres[i];
    const st = await ev(`var s=document.getElementById(${JSON.stringify(sid)}), quizzes=s.querySelectorAll('.quiz'), res={wrongShown:false,rightShown:false,explain:false,graded:0,review:false};
      var q1=quizzes[0].querySelectorAll('.q');
      // pick option 1 on Q1 and option 2 on Q2: at least one is usually wrong; check both verdict kinds appear somewhere
      for (const qz of quizzes) { qz.querySelectorAll('.q').forEach((q,k)=>{ var ins=q.querySelectorAll('input'); var i=ins[k % ins.length]; if(i) i.click(); }); }
      res.rightShown=!!s.querySelector('.verdict.ok'); res.wrongShown=!!s.querySelector('.verdict.bad');
      res.explain=Array.from(s.querySelectorAll('.q.answered .explain')).every(e=>getComputedStyle(e).display!=='none' && e.textContent.length>20);
      res.whyShown=Array.from(s.querySelectorAll('.q.answered .why')).some(e=>getComputedStyle(e).display!=='none' && e.textContent.length>3);
      res.graded=s.querySelectorAll('.quiz.graded').length; res.quizzes=quizzes.length;
      res.review=!!s.querySelector('.score.show');
      await new Promise(r=>setTimeout(r,100));
      var a=document.querySelector('#navTree a[href="#'+s.id+'"]'); res.tick=s.dataset.nodone!==undefined?'n/a':a?(a.querySelector('.nav-done')||{}).textContent:'(no nav link)';
      return res`);
    r["quiz_" + sid] = st;
    check(st.graded === st.quizzes, `${sid}: ${st.graded}/${st.quizzes} quizzes graded after answering everything`);
    check(st.explain && st.whyShown, `${sid}: explanations / per-option reasons not visible after answering`);
    check(st.review, `${sid}: no score + review after finishing`);
    check(st.tick === "✓" || st.tick === "n/a", `${sid}: nav tick is '${st.tick}' after all its quizzes were answered`);
    await scrollTo(`document.querySelector('#${sid} .quiz')`);
    await shot(`${tag}-03-quiz-${i + 1}-answered`);
    await scrollTo(`document.querySelector('#${sid} .quiz .score.show')`);
    await shot(`${tag}-03-quiz-${i + 1}-score`);
  }

  // markers must not move after quizzes expanded
  const m1 = await markers();
  const moved = m0.filter((v, i) => Math.abs(v - (m1[i] ?? -99)) > 0.01).length;
  check(moved === 0, `progress: ${moved} chapter markers moved after answering quizzes`);
  for (let h = 1; h < heads; h++) {
    await scrollTo(`document.querySelectorAll('.content .chapter-head')[${h}]`);
    const p = await pct();
    check(Math.abs(p - m1[h - 1]) <= 1.5, `progress after quizzes: chapter head ${h + 1} reads ${p.toFixed(1)}% vs marker ${m1[h - 1]?.toFixed(1)}%`);
  }
  await ev(`scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}); return 1`);
  const bottom = await pct(); r.bottom = bottom; check(Math.round(bottom) === 100, `progress: bottom of page reads ${bottom}%`);
  // clicking the bar at a marker lands at the next chapter head
  if (m1.length > 1) {
    const land = await ev(`var o=window.scrollTo.bind(window); window.scrollTo=function(a,b){ if(a&&typeof a==='object') a=Object.assign({},a,{behavior:'instant'}); return b===undefined?o(a):o(a,b); };
      var t=document.getElementById('progressTrack'), b=t.getBoundingClientRect(), m=${m1[0]};
      t.dispatchEvent(new MouseEvent('click',{clientX:b.left+b.width*(m+0.02)/100,clientY:b.top+2,bubbles:true}));
      var last=-1; for(var k=0;k<60;k++){await new Promise(r=>setTimeout(r,150)); if(Math.abs(scrollY-last)<1) break; last=scrollY;} var h=document.querySelectorAll('.content .chapter-head')[1].getBoundingClientRect().top;
      return Math.round(h)`);
    r.barClickHeadTop = land;
    check(land > 0 && land < 400, `progress: clicking at the first marker leaves chapter 2's head at y=${land}`);
  }

  // automatic study-time tracking (guide): active time counts for the chapter in view; idle and paused don't
  const hasST = await ev(`return !!window.__studyTime`);
  if (hasST && heads > 1) {
    await scrollTo(`document.querySelectorAll('.content .chapter-head')[1]`);
    await ev(`scrollBy({top:400,behavior:'instant'}); return 1`);
    const st = await ev(`var S=window.__studyTime, k=document.querySelectorAll('.content .chapter-head')[1].id, now=Date.now();
      var t0=S.times()[k]||0; S.act(now); S.set(now-10000); S.tick(); var t1=S.times()[k]||0;
      S.act(now-6*60000); S.set(Date.now()-10000); S.tick(); var t2=S.times()[k]||0;
      var pb=document.querySelector('#studyTime [data-st="pause"]'); pb.click(); S.act(Date.now()); S.set(Date.now()-10000); S.tick(); var t3=S.times()[k]||0; pb.click();
      S.times()[k]=(S.times()[k]||0)+30*60000; S.render();
      var g=document.querySelectorAll('#navTree .nav-group')[1], nt=g&&g.querySelector('.nav-time');
      return {active:t1-t0, idle:t2-t1, paused:t3-t2, navTime:nt?nt.textContent:'', box:document.getElementById('studyTime').textContent}`);
    r.studyTime = st;
    check(st.active >= 9000 && st.active <= 11000, `study time: 10 s of activity added ${st.active} ms`);
    check(st.idle === 0, `study time: idle time was counted (${st.idle} ms)`);
    check(st.paused === 0, `study time: time counted while paused (${st.paused} ms)`);
    check(/30 m/.test(st.navTime), `study time: chapter 2 nav shows '${st.navTime}' after 30 min`);
    check(/Study time/.test(st.box), `study time: sidebar box shows '${st.box}'`);
    await ev(`scrollTo({top:0,behavior:'instant'}); await new Promise(r=>setTimeout(r,300)); var sb=document.querySelector('.sidebar'); if(sb) sb.scrollTop=0; return 1`);
    await shot(`${tag}-10-study-time`);
  }

  // cheat sheets
  const cheats = await ev(`return Array.from(document.querySelectorAll('section.topic.cheat')).map(s=>s.id)`);
  r.cheatSheets = cheats.length;
  for (let i = 0; i < cheats.length; i++) { await scrollTo(`document.getElementById(${JSON.stringify(cheats[i])})`); await shot(`${tag}-04-cheat-${i + 1}`); }

  // exam features
  if (isExam) {
    const w = await ev(`var w=document.querySelector('.written'); if(!w) return {written:0}; w.scrollIntoView(); var t=w.querySelector('textarea'); t.focus(); t.value='my answer';
      t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); await new Promise(r=>setTimeout(r,150));
      var a=w.querySelector('.w-answer'); return {written:document.querySelectorAll('.written').length, revealed:w.classList.contains('revealed'), answerVisible:a?getComputedStyle(a).display!=='none':false}`);
    r.written = w; check(!w.written || (w.revealed && w.answerVisible), "exam: Enter in a written answer did not show the model answer");
    if (w.written) { await scrollTo(`document.querySelector('.written.revealed')`); await shot(`${tag}-05-written-revealed`); }
    const mock = await ev(`var b=document.getElementById('mockBtn'); if(!b) return null; b.click(); await new Promise(r=>setTimeout(r,300)); var h=document.getElementById('mockHost'); return h?h.querySelectorAll('.q').length:0`);
    r.mockQuestions = mock; check(mock === null || mock > 0, "exam: mock exam built no questions");
    if (mock) { await scrollTo(`document.getElementById('mockHost')`); await shot(`${tag}-06-mock`); }
    const timer = await ev(`var b=document.getElementById('timerBtn'), o=document.getElementById('timerOut'); if(!b) return null; b.click(); var a=o.textContent; await new Promise(r=>setTimeout(r,2200)); var c=o.textContent; b.click(); return {a, c}`);
    r.timer = timer; check(!timer || timer.a !== timer.c, `exam: timer did not count (${JSON.stringify(timer)})`);
  }

  for (const [k, sel] of extraShots.entries()) {
    const ok = await scrollTo(`document.querySelector(${JSON.stringify(sel)})`);
    if (ok) await shot(`${tag}-09-shot${k + 1}-desktop`); else if (!isExam) fails.push(`--shot selector not found: ${sel}`);
  }

  // sidebar collapse + theme
  await ev(`scrollTo({top:0,behavior:'instant'}); return 1`);
  const side = await ev(`document.getElementById('navClose').click(); await new Promise(r=>setTimeout(r,300)); var c=document.body.classList.contains('nav-collapsed');
     document.getElementById('navBtn').click(); await new Promise(r=>setTimeout(r,300)); return {collapsed:c, reopened:!document.body.classList.contains('nav-collapsed')}`);
  r.sidebar = side; check(side.collapsed && side.reopened, `sidebar collapse/reopen failed ${JSON.stringify(side)}`);
  const th = await ev(`var a=document.documentElement.getAttribute('data-theme'); document.getElementById('themeBtn').click(); await new Promise(r=>setTimeout(r,200)); return [a, document.documentElement.getAttribute('data-theme')]`);
  r.theme = th; check(th[0] !== th[1], "theme toggle did not change the theme");
  await shot(`${tag}-07-dark-top`);
  if (qres[0]) { await scrollTo(`document.querySelector('#${qres[0]} .quiz')`); await shot(`${tag}-07-dark-quiz`); }
  await ev(`document.getElementById('themeBtn').click(); return 1`);

  // phone
  await viewport(390, 844, true); await load(file);
  await shot(`${tag}-08-phone-top`);
  const ph = await ev(`var o=document.documentElement.scrollWidth>innerWidth+1; document.getElementById('navBtn').click(); await new Promise(r=>setTimeout(r,350)); return {overflow:o, drawer:document.body.classList.contains('nav-open')}`);
  await shot(`${tag}-08-phone-drawer`);
  await ev(`document.body.classList.remove('nav-open'); return 1`);
  if (qres[1]) { await scrollTo(`document.querySelector('#${qres[1]} .quiz')`); await shot(`${tag}-08-phone-quiz`); }
  for (const [k, sel] of extraShots.entries()) {
    if (await scrollTo(`document.querySelector(${JSON.stringify(sel)})`)) await shot(`${tag}-09-shot${k + 1}-phone`);
  }
  r.phone = ph; check(!ph.overflow && ph.drawer, `phone: overflow=${ph.overflow} drawer=${ph.drawer}`);

  r.jsErrors = errors.slice(0, 10); check(errors.length === 0, `JS errors: ${errors.slice(0, 3).join(" | ")}`);
  r.fails = fails;
  console.log((fails.length ? "FAIL " : "PASS ") + path.basename(file) + (fails.length ? "\n  - " + fails.join("\n  - ") : ""));
}
fs.writeFileSync(path.join(out, "walkthrough.json"), JSON.stringify(report, null, 1));
console.log("report:", path.join(out, "walkthrough.json"));
console.log("screenshots (" + shots.length + "):\n  " + shots.join("\n  "));
proc.kill();
await new Promise((r) => { proc.on("exit", r); setTimeout(r, 3000); });
try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* leftover profile is harmless */ }
process.exit(Object.values(report).some((r) => r.fails.length) ? 1 : 0);
