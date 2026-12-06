/* test.js — the Test tab: HSK mock tests and a practice logbook, brought over
 * from the HSK Logbook app.
 *
 * Only this file loads with the page. The tab's own code (js/test/*.js) and its
 * stylesheet (test.css) are fetched the first time the tab opens, so Characters
 * and Read carry none of it. The papers, their pictures and the recordings live
 * in data/tests/ (see data/tests/README.md): a paper is a data file loaded
 * through loadData() like the syllabus, so it opens from disk as well as over
 * http; pictures and recordings are plain files.
 *
 * The Android shell does not package data/tests/ — the recordings alone are
 * 1.3 GB — so inside it they come from the published site instead. Script tags,
 * images and <audio> need no CORS for that.
 *
 * Everything the tab's scripts share goes through one namespace, HSKTest: each
 * file reads what it needs from it and publishes what it offers onto it. */
const TEST_SITE = "https://reeyan-afzal-khan.github.io/HANZAI-ORIGINS/";
const TEST_ROOT = window.Capacitor ? TEST_SITE : "./";
/* In the order they depend on each other. */
const TEST_CODE = ["exam-standards", "exam-model", "progress", "exam-booklet", "answer-sheet",
                   "paper-viewer", "logbook", "exam"];

/* The tab's addresses: #test (the papers) and #test/review/<entry>, the address
   the logbook links each finished test's review to. The HSK Logbook's own
   addresses (#mock-tests…) lead to the same places. */
function testRouteOf(hash){
  const route = String(hash || "").replace(/^#/, "").replace(/^mock-tests(?=\/|$)/, "test");
  return route === "test" || /^test\/review\/[\w-]{1,140}$/.test(route) ? route : "";
}
/* The logbook is on the You page now (navigation.js); its old addresses —
   #test/logbook, and the HSK Logbook's #logbook and #mock-tests/logbook —
   lead there. */
const logbookHash = hash => /^#?(?:(?:test|mock-tests)\/)?logbook$/.test(String(hash || ""));
let testRoute = testRouteOf(location.hash) || "test";
let testApplied = "";              // the route the exam has been given

const HSKTest = {
  /* The HSK Logbook's storage names belong to the first profile, so a logbook
     kept there carries over (the two sites share an origin); every other profile
     gets its own copy, the way settingsKey() names theirs. */
  key: base => ACTIVE === P_LEGACY ? base : `${base}.${ACTIVE}`,
  asset: path => `${TEST_ROOT}data/tests/${path}`,
  load: name => loadData(`tests/${name}`, `${TEST_ROOT}data/`),
  /* The HSK guide is a local-only file (the repository's sources/tests/, never
     published, which the development server lends the tab as
     data/tests/sources/), so it is linked only when it is there. From disk there
     is nothing to ask, so it is not linked. */
  async hasPdf(url){
    if(!/^https?:/.test(new URL(url, location.href).protocol)) return false;
    try{
      const res = await fetch(url, {method: "HEAD", cache: "no-store"});
      return res.ok && (res.headers.get("content-type") || "").startsWith("application/pdf");
    }catch(e){ return false; }
  },
  element(tag, className, text){
    const node = document.createElement(tag);
    if(className) node.className = className;
    if(text != null) node.textContent = text;
    return node;
  },
  /* The route the exam should show now; it starts on it. */
  route(){ testApplied = testRoute; return testRoute; },
  /* Where the exam sends you once a test is cancelled: a route of this tab, or
     another tab. */
  navigate(to){
    const route = testRouteOf(to);
    if(route) location.hash = "#" + route;
    else show(VIEWS.includes(to) ? to : "chars");
  },
};

/* ---------------- loading the tab ---------------- */
/* One request per file: a file that has run is never run twice, and one that did
   not arrive is asked for again the next time the tab opens. The scripts are
   fetched side by side (preload) and run one after another, in order. */
const testFiles = new Map();
function testFile(url, make){
  let hit = testFiles.get(url);
  if(hit) return hit;
  hit = new Promise((resolve, reject) => {
    const el = make();
    el.onload = resolve;
    el.onerror = () => { el.remove(); testFiles.delete(url); reject(new Error(`Could not load ${url.replace(/^\.\//, "").replace(/\?.*$/, "")} — the connection dropped, or the file is not there.`)); };
    document.head.appendChild(el);
  });
  testFiles.set(url, hit);
  return hit;
}

let testReady = null;
function loadTest(){
  if(testReady) return testReady;
  const v = BUILT ? "?v=" + APP_BUILD : "";
  const scripts = TEST_CODE.map(name => `./js/test/${name}.js${v}`);
  for(const url of scripts){
    if(testFiles.has(url)) continue;
    const hint = document.createElement("link");
    hint.rel = "preload"; hint.as = "script"; hint.href = url;
    document.head.appendChild(hint);
  }
  const sheet = testFile("./test.css" + v, () => {
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = "./test.css" + v;
    return link;
  });
  const code = scripts.reduce((before, url) => before.then(() => testFile(url, () => {
    const el = document.createElement("script");
    el.src = url;
    return el;
  })), Promise.resolve());
  testReady = Promise.all([sheet, code]).then(() => {
    $("#v-test").classList.add("ready");
  }, err => { testReady = null; throw err; });
  return testReady;
}

/* boot.js: drawing the tab. The address shows where in the tab you are; the
   exam is given the route only when it changed while it was away. */
function renderTest(){
  if(location.hash.slice(1) !== testRoute) history.replaceState(history.state, "", "#" + testRoute);
  if(testReady && testApplied && testApplied !== testRoute) testDispatch();
  return loadTest();
}

function testDispatch(){
  testApplied = testRoute;
  window.dispatchEvent(new CustomEvent("hsk:route", {detail: {route: testRoute}}));
}

/* A test in progress is left only by cancelling it: the exam asks (test/exam.js,
   on hsk:leave) and, if the answer is yes, comes back through navigate(). */
function testMayLeave(to){
  return window.dispatchEvent(new CustomEvent("hsk:leave", {cancelable: true, detail: {from: testRoute, to}}));
}

/* What Escape does to a dialog: it is asked first (its cancel event) and closes
   unless it refuses, as Log a session does while it is saving. */
function dismissDialog(dlg){
  if(dlg.dispatchEvent(new Event("cancel", {cancelable: true}))) dlg.close();
}

/* A dialog belongs to the page it was opened over: when back or forward
   changes the page, or the tab is left, it is dismissed rather than left
   standing over the next one. The welcome and lock screens stand over the
   whole app and stay. */
function dismissDialogs(){
  document.querySelectorAll("dialog[open]:not(#welcome):not(#lock)").forEach(dismissDialog);
}

/* boot.js asks before it switches tabs; false keeps you here. Leaving takes the
   tab's address with it, so a reload opens the tab you are on. */
function testLeave(to){
  if(!testMayLeave(to)) return false;
  dismissDialogs();
  if(testRouteOf(location.hash)) history.replaceState(history.state, "", location.pathname + location.search);
  return true;
}

window.addEventListener("hashchange", () => {
  if(logbookHash(location.hash)){
    history.replaceState(history.state, "", "#you");
    if(S.view !== "you") show("you");
    /* A test in progress that was not left keeps its address. */
    if(S.view === "test") history.replaceState(history.state, "", "#" + testRoute);
    return;
  }
  const bare = location.hash.slice(1);
  /* Back to the entry before the tab's first address is back to the papers. */
  const route = testRouteOf(bare) || (S.view === "test" && !bare ? "test" : "");
  if(!route){
    if(VIEWS.includes(bare) && bare !== S.view) show(bare);
    /* Still here (a test in progress was not left): the tab keeps its address. */
    if(S.view === "test") history.replaceState(history.state, "", "#" + testRoute);
    return;
  }
  if(S.view === "test" && route !== testRoute && !testMayLeave(route)){
    history.replaceState(history.state, "", "#" + testRoute);
    return;
  }
  /* This tab's dialogs, or another tab's when back returns here from it. */
  dismissDialogs();
  testRoute = route;
  if(bare !== route) history.replaceState(history.state, "", "#" + route);
  if(S.view !== "test") show("test");
  else if(testReady) testDispatch();
});

/* The Android back button (native.js): a dialog closes, a running test asks to
   be cancelled, a review goes back to the papers — and only then does back
   leave the tab. */
function testBack(){
  const open = document.querySelector("#entry-dialog[open], .exam-dialog[open]");
  if(open){ dismissDialog(open); return true; }
  if(document.body.classList.contains("exam-focus")){
    if(testMayLeave("chars")) show("chars");
    return true;
  }
  if(testRoute !== "test"){ HSKTest.navigate("test"); return true; }
  return false;
}

/* ---------------- settings ---------------- */
/* The exam's own settings record (the HSK Logbook's): the exam keeps it while it
   is open and writes every change; before it has opened, Settings writes here. */
function testSettings(){
  try{
    const stored = JSON.parse(localStorage.getItem(HSKTest.key("hsk-logbook.exam.v1")));
    return stored && typeof stored === "object" ? stored : {};
  }catch(e){ return {}; }
}
function setTestSetting(name, value){
  if(HSKTest.examSetting){ HSKTest.examSetting(name, value); return; }
  const stored = testSettings();
  stored[name] = value;
  try{ localStorage.setItem(HSKTest.key("hsk-logbook.exam.v1"), JSON.stringify(stored)); }catch(e){}
}
/* Print-style pictures: the booklet's pictures in black and white, as printed. */
function paintTestSettings(){
  const stored = testSettings();
  const print = stored.pictures !== "colour";
  document.documentElement.dataset.examPictures = print ? "print" : "colour";
  $("#sw-exam-print").setAttribute("aria-pressed", print);
  $("#sw-exam-wheel").setAttribute("aria-pressed", stored.wheel !== "scroll");
  paintAutofill();
}
$("#sw-exam-print").addEventListener("click", e => {
  const print = e.currentTarget.getAttribute("aria-pressed") !== "true";
  setTestSetting("pictures", print ? "print" : "colour");
  paintTestSettings();
});
$("#sw-exam-wheel").addEventListener("click", e => {
  setTestSetting("wheel", e.currentTarget.getAttribute("aria-pressed") === "true" ? "scroll" : "zoom");
  paintTestSettings();
});

/* ---------------- the answer sheet's details ---------------- */
/* The details at the top of the answer sheet (answer-sheet.js renderSheetHead).
   The numbers are strings a digit to a row, a space where a row is blank; the
   three questions are the number of the bubble marked, "" for none. Auto-fill
   keeps the time spent learning in months instead (one of the spans the
   select offers), since each level's sheet divides it differently. */
const STUDY_MONTHS = ["1.5", "4.5", "9", "15", "21", "27", "33", "42", "54", "72"];
HSKTest.cleanSheet = value => {
  const v = value && typeof value === "object" ? value : {};
  const digits = (x, n) => String(x ?? "").slice(0, n).replace(/[^\d ]/g, " ").trimEnd();
  const pick = (x, n) => /^[1-9]$/.test(String(x ?? "")) && +x <= n ? String(x) : "";
  return {
    name: String(v.name ?? "").trim().slice(0, 40),
    roll: digits(v.roll, 5), age: digits(v.age, 2), nationality: digits(v.nationality, 3), centre: digits(v.centre, 3),
    gender: pick(v.gender, 2), heritage: pick(v.heritage, 2), study: pick(v.study, 6),
    months: STUDY_MONTHS.includes(String(v.months ?? "")) ? String(v.months) : "",
  };
};
/* The candidate number (序号) and test centre (考点) a candidate copies onto
   the sheet from their admission ticket: drawn at random the first time a
   test wants them, and kept, as a candidate keeps theirs. */
HSKTest.ticket = () => {
  const stored = testSettings();
  const draw = n => String(Math.floor(10 ** (n - 1) + Math.random() * 9 * 10 ** (n - 1)));
  const roll = /^\d{5}$/.test(stored.roll || "") ? stored.roll : draw(5);
  const centre = /^\d{3}$/.test(stored.centre || "") ? stored.centre : draw(3);
  if(roll !== stored.roll) setTestSetting("roll", roll);
  if(centre !== stored.centre) setTestSetting("centre", centre);
  return {roll, centre};
};
/* The HSK's nationality codes (data/tests/assets/nationalities.js). The three
   digits under 国籍 are a number the HSK gives each country, not a phone code
   and not one anybody knows by heart, so wherever they are asked for, a list
   of countries fills them in. Loaded the first time a list is wanted. */
let nationalityList = null;
HSKTest.nationalities = () => {
  if(!nationalityList){
    nationalityList = HSKTest.load("assets/nationalities").catch(e => { nationalityList = null; throw e; });
  }
  return nationalityList;
};
/* Read the current code after loading so entries made while waiting are reflected. */
HSKTest.fillNationalities = (select, currentCode) => HSKTest.nationalities().then(rows => {
  if(select.options.length < 2){
    select.append(...rows.map(([value, zh, en]) => new Option(`${en} ${zh} · ${value}`, value)));
  }
  HSKTest.showNationality(select, currentCode());
  return select;
});
HSKTest.showNationality = (select, code) => {
  const digits = String(code ?? "").trim();
  const matches = [...select.options].filter(o => digits && o.value === digits);
  select.options[0].textContent = matches.length > 1 ? `Code ${digits} is shared. Choose your country` : "Choose your country";
  if(matches.length === 1) matches[0].selected = true;
  else if(!matches.includes(select.selectedOptions[0])) select.value = "";
};
/* The name on the sheet: the profile's own, unless auto-fill gives another. */
HSKTest.profileName = () => {
  const name = typeof activeProfile === "function" ? activeProfile()?.name : "";
  return name && name !== "Untitled" ? name : "";
};
/* From the test's Begin dialog to the switch itself. */
HSKTest.openAutofill = () => {
  if(typeof selectSettingsSection === "function") selectSettingsSection("test");
  show("settings");
  requestAnimationFrame(() => $("#sw-exam-autofill")?.focus());
};
function paintAutofill(){
  const stored = testSettings(), on = stored.autofill === true, sheet = HSKTest.cleanSheet(stored.sheet);
  $("#sw-exam-autofill").setAttribute("aria-pressed", on);
  $("#exam-autofill").hidden = !on;
  const own = HSKTest.profileName();
  $("#af-name").placeholder = own ? `${own} (your profile’s name)` : "Your name";
  for(const [id, key] of [["af-name", "name"], ["af-age", "age"], ["af-nationality", "nationality"],
                          ["af-gender", "gender"], ["af-heritage", "heritage"], ["af-study", "months"]]){
    const field = $(`#${id}`);
    if(document.activeElement !== field && field.value !== sheet[key]) field.value = sheet[key].trim();
  }
  /* The list of countries is fetched once Settings is open with auto-fill on,
     not with the page. */
  const pick = $("#af-nationality-pick");
  const nationality = $("#af-nationality");
  if(on && S.view === "settings") HSKTest.fillNationalities(pick, () => nationality.value).catch(() => {});
  else if(pick.options.length > 1) HSKTest.showNationality(pick, nationality.value);
  $("#af-ticket").textContent = /^\d{5}$/.test(stored.roll || "")
    ? `Your candidate number (序号) ${stored.roll} and test centre (考点) ${stored.centre} are filled in too: they were given to you for your first test and stay yours.`
    : "Your candidate number (序号) and test centre (考点) are given to you when you begin your first test, and filled in too.";
}
$("#sw-exam-autofill").addEventListener("click", e => {
  const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
  setTestSetting("autofill", on);
  paintAutofill();
  if(on) $("#af-name").focus();
});
/* Each field as it is typed: digits only in the numbers. A country chosen
   puts its code in the nationality field; a code typed shows its country. */
$("#exam-autofill").addEventListener("input", e => {
  const nationality = $("#af-nationality"), pick = $("#af-nationality-pick");
  if(e.target === pick) nationality.value = pick.value;
  if(e.target.matches("#af-age, #af-nationality")) e.target.value = e.target.value.replace(/\D/g, "");
  if(e.target === nationality || e.target === pick) HSKTest.showNationality(pick, nationality.value);
  const sheet = HSKTest.cleanSheet({
    name: $("#af-name").value, age: $("#af-age").value, nationality: nationality.value,
    gender: $("#af-gender").value, heritage: $("#af-heritage").value, months: $("#af-study").value,
  });
  setTestSetting("sheet", sheet);
});
paintTestSettings();
