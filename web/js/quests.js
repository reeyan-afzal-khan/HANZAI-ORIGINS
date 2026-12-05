/* Small, profile-local learning quests. Results travel with existing backups.
   XP records practice milestones, not mastery or a spaced-repetition grade. */
let questRun = null;
let questSaving = false;

/* ---------------- XP and levels ----------------
   One rule, said the same way everywhere it shows (the level box on the
   Characters tab, the quest, the map's panel, the You page, and the "How XP
   works" sheet the level box opens):

   - XP comes from a character's quest, the first time each step is done:
     recognising it (picking its meaning) is 10 XP, writing it (every stroke
     in order) is 20 — a character learned is worth 30. Practice after that
     is always open and earns nothing more, so XP counts characters learned
     and cannot be farmed.
   - Level 2 takes 100 XP, and each level after takes 50 XP more than the one
     before (100, 150, 200 …): the first levels come within a few characters,
     later ones mark real ground — level 10 is about 90 characters, level 20
     about 350, level 40 about 1,400 of the syllabus's 3,000.
   - The title changes every few levels (CT_RANKS, tree.js).

   The flat 150 XP a level it replaces made the ninth and last title,
   Grandmaster, a matter of 40 characters. */
const XP_RECOGNISE = 10, XP_WRITE = 20, XP_CHAR = XP_RECOGNISE + XP_WRITE;
const XP_FIRST = 100, XP_MORE = 50;
/* Where a total of XP stands: the level, the XP into it, and the XP the
   whole level takes. */
function xpLevel(xp){
  let level = 1, floor = 0, need = XP_FIRST;
  while(xp >= floor + need){ floor += need; level++; need += XP_MORE; }
  return {level, into: xp - floor, need, toNext: floor + need - xp};
}
/* The XP total a level starts at. */
const xpFloor = level => { let floor = 0; for(let l = 1, need = XP_FIRST; l < level; l++, need += XP_MORE) floor += need; return floor; };

/* What the quests have earned, for the skill tree (tree.js): the XP, the
   scholar level, and which characters have been recognised and written. */
let questInfo = {xp: 0, rank: 1, recognised: new Set(), written: new Set()};
async function questRecords(){
  return (await dbAll("results")).filter(r => r.kind === "character-quest");
}
function questStats(records){
  const unique = new Map(records.map(r => [`${r.char}:${r.skill}`, r]));
  const xp = [...unique.values()].reduce((n,r) => n + (r.skill === "write" ? XP_WRITE : XP_RECOGNISE), 0);
  return {xp, rank: xpLevel(xp).level, unique};
}
/* @param paint  draw the tree again with what has changed (the tree asks
   first and draws once itself) */
async function questRefresh(paint = true){
  const {xp,rank,unique} = questStats(await questRecords());
  const done = [...unique.values()];
  questInfo = {xp, rank,
    recognised: new Set(done.filter(r => r.skill === "recognize").map(r => r.char)),
    written: new Set(done.filter(r => r.skill === "write").map(r => r.char))};
  if(paint && CT.tree) ctRefresh();
}
async function questStart(target){
  const all = await getChars(), stats = questStats(await questRecords());
  const parts=new Set([...(CT.makes || new Map()).values()].flat());
  const family = all.filter(c => c.h === CT.root || CT.tree?.parent.has(c.h) || parts.has(c.h));
  const pool = family.length ? family : all.filter(c => c.lv <= Number(C.level));
  pool.sort((a,b) => Number(stats.unique.has(`${a.h}:write`)) - Number(stats.unique.has(`${b.h}:write`)) || a.lv - b.lv);
  const selected = pool.find(c => c.h === CT.sel && !stats.unique.has(`${c.h}:write`));
  /* asked for by name; or else the tree's next quest, then the skill picked */
  const next = CT.tree && typeof ctNextQuest === "function" ? ctNextQuest() : "";
  const c = (typeof target === "string" && all.find(c=>c.h===target)) || (next && all.find(c => c.h === next))
    || selected || pool.find(c => !stats.unique.has(`${c.h}:write`)) || pool[0];
  if(!c) return;
  /* the tree as it stood, so what the quest opens is shown opening once it closes */
  questRun = {c, all, pool, stats, initialRank:stats.rank, stage:"study", token:{}, seen: CT.seen};
  questRender();
  if(!$("#quest").open) $("#quest").showModal();
}
function questMeaning(c){ return (c.en || []).slice(0,2).join("; ") || c.h; }
function questShuffle(list){
  for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
  return list;
}
function questRender(){
  const q = questRun, c = q.c, {xp,rank} = q.stats, lv = xpLevel(xp);
  $("#quest-title").textContent = q.stage === "done" ? "Quest complete" : `A new skill: ${c.h}`;
  /* each step with what it is worth for this character: its XP while still
     to be earned, "earned" once it has been */
  const got = skill => q.stats.unique.has(`${c.h}:${skill}`);
  const steps = [["Study", ""], ["Recognise", got("recognize") ? "earned" : `+${XP_RECOGNISE} XP`], ["Write", got("write") ? "earned" : `+${XP_WRITE} XP`]];
  const step = ["study","recall","write","done"].indexOf(q.stage);
  $("#quest-body").innerHTML = `<div class="quest-progress"><b>Level ${lv.level} · ${esc(ctTitle(lv.level))}</b><span>${num(lv.into)} / ${num(lv.need)} XP · ${num(lv.toNext)} to level ${lv.level + 1}</span><progress max="${lv.need}" value="${lv.into}" aria-label="XP towards level ${lv.level + 1}"></progress></div>
    <ol class="quest-steps">${steps.map(([s, x],i)=>`<li class="${i < step ? "done" : i === step ? "current" : ""}">${i < step ? "✓" : i+1} ${s}${x ? ` <small>${x}</small>` : ""}</li>`).join("")}</ol><div id="quest-task"></div><p class="quest-note">Each step earns its XP once: ${XP_RECOGNISE} for recognising a character, ${XP_WRITE} for writing it, ${XP_CHAR} for a character learned. Practising again is always open.</p>`;
  const task = $("#quest-task");
  if(q.stage === "study"){
    const parts=(c.comp || []).filter(p=>p.c!==c.h);
    const completed=q.pool.filter(x=>q.stats.unique.has(`${x.h}:write`)).length;
    task.innerHTML = `<div class="quest-glyph hz" lang="zh-Hans">${esc(c.h)}</div><p class="quest-pinyin">${pinyinHTML(c.p)}</p><h3>${esc(questMeaning(c))}</h3>${parts.length ? `<p class="quest-parts">Built from ${parts.map(p=>`<span><b class="hz">${esc(p.c)}</b> ${esc(p.g || "")}</span>`).join(" + ")}</p>` : ""}<p>Say the reading aloud and connect the shape to its meaning. Then try without the hint.</p><button class="btn" id="quest-next">Ready to recognise</button>`;
    task.insertAdjacentHTML('beforeend',`${characterGuideHTML(c,true)}<div class="quest-route"><b>Your path through this family &amp; its parts</b><p>${completed} of ${q.pool.length} writing quests complete · HSK ${esc(levelLabel(c.lv))}${+c.lv>+S.level ? " · exploring ahead" : ""}</p><div>${[c,...q.pool.filter(x=>x.h!==c.h)].slice(0,6).map(x=>`<button class="ghost hz ${x.h===c.h ? "current" : ""}" data-quest-char="${esc(x.h)}" title="${esc(x.p)} · ${esc(questMeaning(x))}">${esc(x.h)}${q.stats.unique.has(`${x.h}:write`) ? '<small>✦</small>' : ''}</button>`).join('')}</div></div>`);
    for(const b of task.querySelectorAll('[data-quest-char]')) b.onclick=()=>questStart(b.dataset.questChar);
    $("#quest-next").onclick = () => { q.stage="recall"; questRender(); };
  } else if(q.stage === "recall"){
    const meaning = questMeaning(c);
    const distractors = [...new Set(q.all.filter(x=>x.h!==c.h && x.lv<=Math.max(1,c.lv)).map(questMeaning))].filter(m=>m!==meaning);
    const choices = questShuffle([meaning, ...questShuffle(distractors).slice(0,3)]);
    task.innerHTML = `<div class="quest-glyph hz" lang="zh-Hans">${esc(c.h)}</div><h3>Which meaning belongs to this character?</h3><div class="quest-choices">${choices.map(m=>`<button class="ghost">${esc(m)}</button>`).join("")}</div><p id="quest-feedback" role="status"></p><button class="btn" id="quest-next" hidden>Continue to writing</button>`;
    for(const b of task.querySelectorAll(".quest-choices button")) b.onclick = async () => {
      if(b.textContent !== meaning){ b.disabled=true; $("#quest-feedback").textContent="Not quite. Look again and try another meaning. No points lost."; return; }
      for(const other of task.querySelectorAll(".quest-choices button")) other.disabled=true;
      const gained = await questAward("recognize", q);
      if(questRun !== q || !$("#quest").open) return;
      $("#quest-feedback").textContent=`Correct — ${c.p}. ${gained ? `+${XP_RECOGNISE} XP` : "Good recall!"}`;
      $("#quest-next").hidden=false;
    };
    $("#quest-next").onclick=async()=>{
      $("#quest-next").disabled=true;
      const data=await loadStrokeData(c.h);
      if(questRun !== q || !$("#quest").open) return;
      if(!data){ $("#quest-feedback").textContent="Writing data is unavailable right now. Your recognition progress is saved. Try this quest again later."; return; }
      q.stage="write"; questRender();
    };
  } else if(q.stage === "write"){
    task.innerHTML=`<h3>Write ${esc(c.h)} · ${esc(c.p)}</h3><p>Trace each stroke in order. Hints are welcome — every attempt helps.</p><div id="quest-writer"></div><button class="ghost" id="quest-watch">Watch stroke order</button><button class="btn" id="quest-practise">Practise</button><p id="quest-feedback" role="status">Draw in the square to begin.</p>`;
    const writer=mountWriter("quest-writer",c.h,{mode:"quiz",size:240,onComplete:async mistakes=>{
      if(questRun!==q || !$("#quest").open || q.stage!=="write") return;
      q.stage="saving";
      q.gained=await questAward("write",q); q.mistakes=mistakes;
      if(questRun!==q || !$("#quest").open) return;
      q.stage="done"; questRender();
    }});
    $("#quest-watch").onclick=()=>{writer.writer.cancelQuiz();writer.animate();$("#quest-feedback").textContent="Watch carefully, then choose Practise to try it yourself.";};
    $("#quest-practise").onclick=()=>writer.quiz();
  } else if(q.stage === "done"){
    const remaining=q.pool.filter(x=>!q.stats.unique.has(`${x.h}:write`)).length;
    const opened = q.gained && CT.tree && CT.tree.branches.get(c.h) ? CT.tree.branches.get(c.h).filter(h => ctState(h) === "ready") : [];
    task.innerHTML=`<div class="quest-glyph hz">${esc(c.h)}</div><h3>${q.gained ? `+${XP_WRITE} XP · Character learned` : "Practice complete"}</h3>${rank>q.initialRank ? `<p class="quest-levelup">Level up! You are now a level ${rank} ${esc(ctTitle(rank).toLowerCase())}.</p>` : ""}${opened.length ? `<p class="quest-unlocked">Unlocked ${opened.length} new character${opened.length === 1 ? "" : "s"}: <span class="hz">${esc(opened.slice(0, 10).join(" "))}</span>${opened.length > 10 ? " …" : ""}</p>` : ""}<p>You recognised ${esc(c.h)} and completed its strokes.</p><p>${q.mistakes ? `${q.mistakes} stroke corrections — keep practising to build fluency.` : "No stroke corrections this time. Nicely done."}</p><p>${remaining ? `${remaining} writing quests left in this family and its parts.` : "Family complete! Revisit these characters to keep them fresh, or explore another tree."}</p><button class="btn" id="quest-next">${remaining ? "Next character quest" : "Choose a radical"}</button><button class="ghost" id="quest-return">Back to tree</button>`;
    $("#quest-next").onclick=remaining ? questStart : ()=>{$("#quest").close();if(S.charIdxCollapsed) $("#radical-picker").click();};
    $("#quest-return").onclick=()=>$("#quest").close();
  }
}
async function questAward(skill,q){
  if(questSaving) return false;
  questSaving=true;
  try{
    const records=await questRecords();
    const existing=records.some(r=>r.char===q.c.h && r.skill===skill);
    if(!existing){
      const record={kind:"character-quest",char:q.c.h,skill,at:Date.now()};
      await dbAdd("results",record); records.push(record);
    }
    q.stats=questStats(records); await questRefresh(); return !existing;
  } finally {questSaving=false;}
}
$("#quest-open").onclick=()=>questStart($("#quest-open").dataset.arg || undefined);
$("#quest-close").onclick=()=>$("#quest").close();
/* Back on the tree, what the quest opened opens in front of the reader. */
$("#quest").addEventListener("close",()=>{
  const q = questRun;
  questRun=null;
  if(q && q.seen && CT.tree && CT.seen !== q.seen){ CT.seen = q.seen; ctRefresh(); }
});
$("#quest").addEventListener("keydown",e=>e.stopPropagation());

/* ---------------- "How XP works" ----------------
   The sheet the level box opens (boot.js): where the reader stands, the rule
   in three steps, the levels and their titles, and — on the map — how much
   of it is learned and the next quest with its Begin button, which used to
   stand over the map all the time. */
function xpExplainHTML(){
  const {xp} = questInfo, lv = xpLevel(xp), title = ctTitle(lv.level);
  const pct = (lv.into / lv.need * 100).toFixed(1);
  const titles = CT_RANKS.map(([at, name]) =>
    `<li class="${lv.level >= at ? "got" : ""}${name === title ? " here" : ""}"><b>${esc(name)}</b><small>level ${at} · ${num(xpFloor(at))} XP</small></li>`).join("");
  let map = "";
  if(S.view === "chars" && S.charView === "tree" && CT.tree){
    const p = ctProgress(), h = CT.quest, c = h ? CT.g.by.get(h) : null;
    map = `<section class="xp-sec"><h3>On this map</h3><p>${esc(ctLearnedLine(p))}.</p>${c ? `<div class="xp-next">
        <span class="hz" lang="zh-Hans">${esc(h)}</span>
        <span><b>Next quest: ${esc(ctShort(c.en[0]))}</b><small><span class="py">${esc(c.p)}</span> · +${ctReward(h)} XP</small></span>
        <button class="btn sm" type="button" data-xp-quest="${esc(h)}">${questInfo.recognised.has(h) ? "Continue" : "Begin"}</button></div>` : ""}</section>`;
  }
  return `<div class="xp-sheet">
    <h2>Level ${lv.level} · ${esc(title)}</h2>
    <p class="xp-now">${num(lv.into)} / ${num(lv.need)} XP · ${num(lv.toNext)} to level ${lv.level + 1} · ${num(xp)} XP in all</p>
    <span class="xp-bar" role="progressbar" aria-label="XP towards level ${lv.level + 1}" aria-valuemin="0" aria-valuemax="${lv.need}" aria-valuenow="${lv.into}"><i style="width:${pct}%"></i></span>
    <section class="xp-sec"><h3>How you earn XP</h3>
      <ol class="xp-steps">
        <li><span class="xp-pts">+${XP_RECOGNISE}</span><span><b>Recognise</b> a character: pick its meaning in its quest. <em>★ one star</em></span></li>
        <li><span class="xp-pts">+${XP_WRITE}</span><span><b>Write</b> it, every stroke in order. It is now learned, and the characters built on it open on the map. <em>★★ two stars</em></span></li>
        <li><span class="xp-pts">★★★</span><span><b>Master</b> it: its card in your deck is remembered three weeks out. No XP; the third star shows it.</span></li>
      </ol>
      <p>Each step earns its XP once, so ${XP_CHAR} XP is one character learned. Practising again is always open.</p>
      <p>A number on the map such as <span class="xp-knob">${CT_FORK}12</span> counts the characters built on that one, which learning it opens. It is not XP.</p>
    </section>
    <section class="xp-sec"><h3>Levels</h3>
      <p>Level 2 takes ${XP_FIRST} XP, and each level after takes ${XP_MORE} XP more than the one before. Your title changes as you go:</p>
      <ol class="xp-titles">${titles}</ol>
    </section>
    ${map}
    <div class="acts"><button class="ghost" type="button" data-xp-close>Close</button></div>
  </div>`;
}
function xpExplain(){
  const dlg = openDetail(xpExplainHTML());
  const body = $("#detail-body");
  body.querySelector("[data-xp-close]").onclick = closeDetail;
  const go = body.querySelector("[data-xp-quest]");
  if(go) go.onclick = () => { closeDetail(); questStart(go.dataset.xpQuest); };
  return dlg;
}
