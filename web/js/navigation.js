/* Profile identity in the top navigation, and the profile's own page (You). */
/* Shared statistics used by the reader and profile settings. Values may
   contain trusted, locally generated formatting such as a percent suffix. */
const kpi = (v, k, sub = "") =>
  `<div class="kpi"><span class="v">${typeof v === "number" ? num(v) : v}</span>
   <span class="k">${esc(k)}</span>${sub ? `<span class="sub">${sub}</span>` : ""}</div>`;
const bar = (name, value, frac, colour = "var(--acc)") =>
  `<div class="brow"><span class="bn">${name}</span><span class="bv">${value}</span>
   <span class="btrack"><i class="bfill" style="width:${clamp(frac * 100, 0, 100)}%;--bc:${colour}"></i></span></div>`;
/* A profile nobody has named yet goes by "You" (or "Untitled"): the button
   and the page call it a profile rather than spelling that out, and its
   avatar is a figure rather than a Y. */
const pfUnnamed = name => { const t = String(name || "").trim(); return !t || t === "You" || t === "Untitled"; };
const pfName = me => me && !pfUnnamed(me.name) ? me.name : "Your profile";
const PF_FIGURE = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.4" r="3.9"/><path d="M4.6 20.2c.9-3.9 3.9-6 7.4-6s6.5 2.1 7.4 6"/></svg>`;
const PF_HUE_NAMES = ["Yellow", "Green", "Blue", "Pink", "Orange", "Violet", "Teal", "Red"];
/* The avatar: the name's first letter on the profile's colour. */
function paintFace(el, me){
  if(!el) return;
  el.style.background = me ? me.hue : "";
  el.classList.toggle("hued", !!me);
  el.innerHTML = me && !pfUnnamed(me.name) ? esc(initialOf(me.name)) : PF_FIGURE;
}
async function renderRail(){
  const me = typeof activeProfile === "function" ? activeProfile() : null;
  const name = pfName(me);
  paintFace($("#rc-face"), me);
  $("#rc-name").textContent = name;
  $("#rc-sub").textContent = `HSK ${levelLabel(S.level)} · ${bandName(S.level)}`;
  const who = $("#rc-who");
  who.title = `${name}: your profile, progress and logbook`;
  who.setAttribute("aria-label", `Profile: ${name}`);
}

/* ---------------- the profile page ----------------
   The profile's own page, opened from the profile button: who it is — the
   name, the colour, the exam it is working towards — and one look at how
   far it has come everywhere in the app: the characters and the XP they
   earned, the books, the days it studied, and the mock tests with the
   practice logbook, which used to be a page of the Test tab. The logbook
   and the tests' analytics are the Test tab's own code (js/test/), loaded
   with it the first time the page opens; everything else is read from the
   records the tabs already keep. */

/* The practice logbook's entries, straight from its storage (test/logbook.js
   writes it): read here so the page needs none of the Test tab's code to
   count them. */
function youEntries(){
  try{
    const stored = JSON.parse(localStorage.getItem(HSKTest.key("hsk-logbook.entries.v1")) || "[]");
    return Array.isArray(stored) ? stored.filter(e => e && typeof e === "object") : [];
  }catch(e){ return []; }
}
/* A date as YYYY-MM-DD (a logbook entry's, the exam's) → the local midnight it names. */
function youDay(date){
  const m = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(String(date || ""));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : NaN;
}
const youPct = b => b.chapters ? clamp(Math.round((b.chapter + (b.ratio || 0)) / b.chapters * 100), 0, 100) : 0;
const youMeter = frac => `<span class="you-meter" aria-hidden="true"><i style="width:${(clamp(frac || 0, 0, 1) * 100).toFixed(1)}%"></i></span>`;
const youTile = (v, k, sub, frac) =>
  `<div class="kpi you-kpi"><span class="v">${v}</span><span class="k">${esc(k)}</span>${sub ? `<span class="sub">${sub}</span>` : ""}${frac == null ? "" : youMeter(frac)}</div>`;

/* The exam the profile is working towards, counted down in days. */
function youGoal(me){
  const el = $("#you-goal"), day = me ? youDay(me.examDate) : NaN;
  el.hidden = !Number.isFinite(day);
  if(el.hidden) return;
  const left = Math.round((day - startOfDay(Date.now())) / 864e5);
  const when = new Intl.DateTimeFormat(undefined, {day: "numeric", month: "short", year: "numeric"}).format(new Date(day));
  el.innerHTML = left > 1 ? `HSK exam <b>${esc(when)}</b> · <b>${num(left)}</b> days to go`
    : left === 1 ? `HSK exam <b>tomorrow</b>, ${esc(when)}`
    : left === 0 ? `HSK exam <b>today</b>. Good luck`
    : `HSK exam was ${esc(when)}. Set the next one in Edit profile`;
}

async function renderYou(){
  const me = typeof activeProfile === "function" ? activeProfile() : null;
  paintFace($("#you-face"), me);
  $("#you-name").textContent = pfName(me);
  const since = me && me.created ? new Intl.DateTimeFormat(undefined, {month: "short", year: "numeric"}).format(new Date(me.created)) : "";
  $("#you-sub").textContent = `HSK ${levelLabel(S.level)} · ${bandName(S.level)}${since ? ` · on this device since ${since}` : ""}`;
  $("#you-edit").textContent = me && !pfUnnamed(me.name) ? "Edit profile" : "Add your name";
  youGoal(me);
  youTests();
  const [chars, records, books, cards] = await Promise.all([getChars(), questRecords(), dbAll("books"), dbAll("cards")]);
  if(S.view !== "you") return;
  const entries = youEntries();

  /* the characters: XP, stars, and how much of each level is learned */
  const stats = questStats(records), lv = xpLevel(stats.xp), title = ctTitle(lv.level);
  const recognised = new Set(), written = new Map();
  for(const r of stats.unique.values()){
    if(r.skill === "write") written.set(r.char, r.at || 0);
    else recognised.add(r.char);
  }
  const mastered = new Set(cards.filter(c => c.kind === "char" && c.mode === "recognize" && isMastered(c)).map(c => c.ref));
  const deckWords = new Set(cards.filter(c => c.kind === "word").map(c => c.ref));
  const deckChars = new Set(cards.filter(c => c.kind === "char").map(c => c.ref));
  const byLevel = new Map(LEVELS.map(l => [l, {total: 0, learned: 0}]));
  for(const c of chars){
    const b = byLevel.get(String(c.lv));
    if(!b) continue;
    b.total++;
    if(written.has(c.h)) b.learned++;
  }
  const recent = [...written].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([h]) => h);

  /* the books */
  const shelf = books.slice().sort((a, b) => (b.opened || 0) - (a.opened || 0));
  const finished = shelf.filter(b => youPct(b) >= 99).length;
  const reading = shelf.filter(b => youPct(b) > 0 && youPct(b) < 99).length;
  const hanziAll = shelf.reduce((n, b) => n + (b.hanzi || 0), 0);
  const hanziRead = Math.round(shelf.reduce((n, b) => n + (b.hanzi || 0) * youPct(b) / 100, 0));

  /* the days studied: every dated thing the tabs keep */
  const mocks = entries.filter(e => e.area === "mock-tests" && e.mockResult);
  const times = [
    ...records.map(r => r.at),
    ...books.flatMap(b => [b.added, b.opened]),
    ...cards.flatMap(c => [c.created, c.last]),
    ...entries.map(e => e.mockResult?.completedAt ?? youDay(e.date)),
  ].filter(t => Number.isFinite(t) && t > 0);
  const streak = computeStreak(times);

  $("#you-kpis").innerHTML = [
    youTile(`Lv ${lv.level}`, "Level", `${esc(title)} · ${num(lv.into)} / ${num(lv.need)} XP`, lv.into / lv.need),
    youTile(num(written.size), "Characters learned", `of ${num(chars.length)} · ${num(recognised.size)} recognised`, chars.length ? written.size / chars.length : 0),
    youTile(num(streak), "Day streak", streak ? "Keep it going today" : "Study today to start one"),
    youTile(num(deckWords.size), "Words in your deck", `${num(deckChars.size)} character${deckChars.size === 1 ? "" : "s"} too`),
    youTile(num(shelf.length), shelf.length === 1 ? "Book on the shelf" : "Books on the shelf", `${num(finished)} finished · ${num(reading)} in progress`),
    youTile(num(mocks.length), mocks.length === 1 ? "Mock test" : "Mock tests", `${num(entries.length)} logbook entr${entries.length === 1 ? "y" : "ies"}`),
  ].join("");

  /* The characters in three parts: the level and its XP on one line; what
     is recognised, learned and mastered, side by side; and each HSK level
     learned, a row apiece. */
  const pct = clamp(lv.into / lv.need * 100, 0, 100).toFixed(1);
  $("#you-chars").innerHTML = `
    <div class="you-xp">
      <span class="sk-ring" style="--p:${pct}" aria-hidden="true"><span class="sk-rank">${lv.level}</span></span>
      <div class="you-xp-t">
        <div class="you-xp-row"><b>Level ${lv.level} · ${esc(title)}</b><span>${num(lv.into)} / ${num(lv.need)} XP</span></div>
        <span class="sk-bar"><i style="width:${pct}%"></i></span>
        <small>${num(lv.toNext)} XP to level ${lv.level + 1} · ${num(stats.xp)} XP earned in all</small>
      </div>
    </div>
    <div class="you-trio">${[
      [recognised.size, "Recognised", "★", "seen and named"],
      [written.size, "Learned", "★★", "written from memory"],
      [mastered.size, "Mastered", "★★★", "kept in review"],
    ].map(([n, k, st, sub]) => `<div><span class="you-trio-k"><i class="you-st" aria-hidden="true">${st}</i>${k}</span><b>${num(n)}</b><small>${sub}</small></div>`).join("")}</div>
    <div class="you-lvs" role="list" aria-label="Characters learned, by HSK level">${LEVELS.map(l => {
      const b = byLevel.get(l), f = b.total ? b.learned / b.total : 0;
      return `<div class="you-lv" role="listitem"><span class="you-lv-n">HSK ${levelLabel(l)}</span>
        <span class="you-lv-bar" aria-hidden="true"><i style="width:${(f * 100).toFixed(1)}%;background:var(--hsk-${l})"></i></span>
        <span class="you-lv-v"><b>${num(b.learned)}</b> / ${num(b.total)}</span></div>`;
    }).join("")}</div>
    <div class="you-recent-h"><h3 class="you-h3">Recently learned</h3></div>
    ${recent.length ? `<div class="you-recent">${recent.map(h => `<button class="hz" type="button" lang="zh-Hans" data-you-char="${esc(h)}" title="Show ${esc(h)} on the character map">${esc(h)}</button>`).join("")}</div>`
      : `<p class="you-note">None yet. Recognise a character on the map, then write it, to learn it (+${XP_CHAR} XP).</p>`}`;

  $("#you-read").innerHTML = shelf.length ? `
    <div class="you-books">${shelf.slice(0, 5).map(b => {
      const p = youPct(b);
      return `<button class="you-book" type="button" data-you-book="${esc(b.id)}" title="Open ${esc(b.title)}">
        <span class="you-bk-t hz">${esc(b.title)}</span><span class="you-bk-p">${p ? `${p}%` : "Not started"}</span>${youMeter(p / 100)}</button>`;
    }).join("")}</div>
    ${shelf.length > 5 ? `<p class="you-note">and ${num(shelf.length - 5)} more on the shelf</p>` : ""}
    <div class="you-trio you-trio-sm">
      <div><span class="you-trio-k">Finished</span><b>${num(finished)}</b></div>
      <div><span class="you-trio-k">In progress</span><b>${num(reading)}</b></div>
      <div><span class="you-trio-k">Characters read</span><b>${num(hanziRead)}</b><small>of ${num(hanziAll)}</small></div>
    </div>`
    : `<p class="you-note">Nothing on the shelf yet. Add an EPUB or a text file, or paste something, in Read.</p>`;

  youActivity(times, streak);
}

/* ---------------- activity ----------------
   A square a day, darker the more was done that day — quests, books opened,
   words added to the deck, tests and logged practice — as many weeks back
   as the panel has room for, so the squares fill its width at any size. */
let YOU_ACT = null;
function youActivity(times, streak){
  const counts = new Map();
  for(const t of times){ const d = startOfDay(t); counts.set(d, (counts.get(d) || 0) + 1); }
  /* the longest run of days in a row, counted a calendar day at a time so a
     change of the clocks does not break it */
  let best = 0, run = 0, prev = NaN;
  for(const d of [...counts.keys()].sort((a, b) => a - b)){
    const p = new Date(prev);
    run = Number.isFinite(prev) && d === new Date(p.getFullYear(), p.getMonth(), p.getDate() + 1).getTime() ? run + 1 : 1;
    best = Math.max(best, run); prev = d;
  }
  YOU_ACT = {counts, streak, best, weeks: 0};
  youHeat();
}
function youHeat(){
  const box = $("#you-activity");
  if(!box || !YOU_ACT || S.view !== "you" || !box.clientWidth) return;
  const phone = innerWidth < 600, cell = phone ? 13 : 16, gap = phone ? 3 : 4, label = 30;
  /* A wide panel puts the totals in a column at the right (300px with its
     rule, 32px off the squares; styles.css #you-activity.wide), and the
     squares have the rest — never more than a year of them at 20px, so
     on a big screen they do not swell to fill the width. */
  const wide = !phone && box.clientWidth >= 1100;
  const room = wide ? Math.min(label + 53 * (20 + gap), box.clientWidth - 332) : box.clientWidth;
  box.classList.toggle("wide", wide);
  box.style.setProperty("--heat-w", `${room}px`);
  const weeks = clamp(Math.floor((room - label + gap) / (cell + gap)), 10, 53);
  if(weeks === YOU_ACT.weeks) return;
  YOU_ACT.weeks = weeks;
  const {counts, streak, best} = YOU_ACT;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7;                    // Monday first
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow - (weeks - 1) * 7);
  const say = new Intl.DateTimeFormat(undefined, {weekday: "short", day: "numeric", month: "short"});
  const month = new Intl.DateTimeFormat(undefined, {month: "short"});
  const weekday = new Intl.DateTimeFormat(undefined, {weekday: "short"});
  const parts = [];
  /* the weekdays down the side: Monday, Wednesday, Friday */
  for(const r of [0, 2, 4]) parts.push(`<span class="you-heat-d" style="grid-row:${r + 2}">${esc(weekday.format(new Date(2024, 0, 1 + r)))}</span>`);
  let active = 0, total = 0, shownMonth = -1;
  for(let w = 0; w < weeks; w++){
    /* a month's name over the first week that starts in it, if there is room
       for it before the next */
    const monday = new Date(first.getFullYear(), first.getMonth(), first.getDate() + w * 7);
    if(monday.getMonth() !== shownMonth && (w > 0 || monday.getDate() <= 22) && w <= weeks - 3){
      shownMonth = monday.getMonth();
      parts.push(`<span class="you-heat-m" style="grid-column:${w + 2} / span 3">${esc(month.format(monday))}</span>`);
    }else if(w === 0) shownMonth = monday.getMonth();
    for(let r = 0; r < 7; r++){
      const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + w * 7 + r), t = d.getTime();
      const at = `grid-column:${w + 2};grid-row:${r + 2}`;
      if(t > today.getTime()){ parts.push(`<i class="f" style="${at}"></i>`); continue; }
      const n = counts.get(t) || 0;
      if(n){ active++; total += n; }
      const a = n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4;
      parts.push(`<i class="a${a}${t === today.getTime() ? " today" : ""}" style="${at}" title="${esc(say.format(d))}: ${n ? `${num(n)} thing${n === 1 ? "" : "s"} done` : "nothing logged"}"></i>`);
    }
  }
  const days = n => `${num(n)} day${n === 1 ? "" : "s"}`;
  $("#you-act-sub").textContent = `The last ${weeks} weeks`;
  box.innerHTML = `<div class="you-heat" style="--weeks:${weeks}" role="img" aria-label="${esc(`${days(active)} active in the last ${weeks} weeks`)}">${parts.join("")}</div>
    <div class="you-heat-foot">
      <dl class="you-heat-stats">
        <div><dt>Active days</dt><dd>${num(active)}</dd></div>
        <div><dt>Things done</dt><dd>${num(total)}</dd></div>
        <div><dt>Current streak</dt><dd>${days(streak)}</dd></div>
        <div><dt>Longest streak</dt><dd>${days(best)}</dd></div>
      </dl>
      <p class="you-legend" aria-hidden="true"><span>Less</span><i class="a0"></i><i class="a1"></i><i class="a2"></i><i class="a3"></i><i class="a4"></i><span>More</span></p>
    </div>`;
}
if(window.ResizeObserver) new ResizeObserver(() => youHeat()).observe($("#you-activity"));

/* ---------------- editing the profile ---------------- */
function editProfile(){
  const me = activeProfile();
  if(!me){ showWelcome(); return; }
  let hue = me.hue;
  openDetail(`<h2>Edit profile</h2>
    <p class="pmeta">Kept on this device only.</p>
    <label class="pf-field"><span class="lbl">Name</span>
      <input class="search" id="pe-name" maxlength="40" autocomplete="off" value="${esc(pfUnnamed(me.name) ? "" : me.name)}" placeholder="A name or a nickname"></label>
    <div class="pf-field"><span class="lbl">Colour</span>
      <div class="pf-hues" id="pe-hues" role="group" aria-label="Colour">${P_HUES.map((h, i) =>
        `<button type="button" class="pf-hue" style="background:${esc(h)}" data-hue="${esc(h)}" aria-pressed="${h === me.hue}" aria-label="${PF_HUE_NAMES[i] || h}" title="${PF_HUE_NAMES[i] || h}"></button>`).join("")}</div></div>
    <label class="pf-field"><span class="lbl">HSK exam date <i>(optional)</i></span>
      <input class="search" id="pe-exam" type="date" value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(me.examDate || "") ? me.examDate : "")}"></label>
    <p class="pmeta pe-note">Your profile counts down the days to it.</p>
    <div class="acts">
      <button class="go" id="pe-save">Save</button>
      <button class="no" data-close>Cancel</button>
    </div>`);
  $("#pe-hues").onclick = e => {
    const b = e.target.closest("[data-hue]");
    if(!b) return;
    hue = b.dataset.hue;
    $$("#pe-hues [data-hue]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  };
  const saveIt = () => {
    me.name = $("#pe-name").value.trim().slice(0, 40) || "You";
    me.hue = hue;
    const d = $("#pe-exam").value;
    me.examDate = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : "";
    saveProfiles();
    closeDetail();
    safely("show your profile", async () => { await renderRail(); if(S.view === "you") await renderYou(); });
    toast("Profile saved");
  };
  $("#pe-save").onclick = saveIt;
  $("#pe-name").addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); saveIt(); } });
  $("#pe-name").focus();
}

/* The mock tests and the logbook: the Test tab's code draws them into this
   page (test/exam.js, HSKTest.showLogbook; test/logbook.js). */
function youTests(){
  const box = $("#you-tests"), status = $("#you-tests-status");
  if(!box.classList.contains("ready")) status.textContent = "Loading your logbook…";
  loadTest().then(() => {
    box.classList.add("ready");
    return HSKTest.showLogbook && HSKTest.showLogbook();
  }).catch(err => {
    box.classList.remove("ready");
    status.textContent = String(err && err.message || "The logbook could not be loaded.");
  });
}

$("#v-you").addEventListener("click", e => {
  if(e.target.closest("[data-you-xp]")){ xpExplain(); return; }
  const ch = e.target.closest("[data-you-char]");
  if(ch){ treeGrowFrom(ch.dataset.youChar); return; }
  const book = e.target.closest("[data-you-book]");
  if(book){ show("read"); safely("open that text", () => openBook(book.dataset.youBook)); }
});
