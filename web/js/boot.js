/* boot.js — event wiring and start-up. Loaded last, after every function it
   points at exists. */

/* ---------------- views ---------------- */
/* Set once the opening view is on screen, so the first show() does not scroll. */
let booted = false;
/* "you" is the profile's own page (navigation.js), opened from the profile
   button at the end of the top bar rather than from a tab. */
const VIEWS = ["chars", "read", "test", "settings", "you"];
const RENDER = {
  chars: renderChars,
  read: renderRead,
  test: renderTest,
  settings: renderSettings,
  you: renderYou,
};

function show(view){
  if(!VIEWS.includes(view)) view = "chars";
  /* A mock test in progress is left only by cancelling it, and the test asks
     first (test.js). */
  if(S.view === "test" && view !== "test" && !testLeave(view)) return;
  /* #you is an address only while the page is showing, so a reload after
     leaving it by a tab opens that tab. */
  if(view !== "you" && location.hash === "#you") history.replaceState(history.state, "", location.pathname + location.search);
  // The gloss belongs to the page it was opened from; leaving takes it with you.
  if(view !== "read"){ closeGloss(); if(typeof TURN !== "undefined" && TURN.leaf) dropLeaf(); if(typeof riffleDrop === "function") riffleDrop(); }
  /* The book stays open so that coming back resumes it, but the full-screen
     reading layout must not follow you out of the view — on a phone it hides
     the masthead and the tabs, and leaving it on would stand somebody on the
     home screen with no way to navigate at all. */
  document.body.classList.toggle("reading", view === "read" && !!R.book);
  /* A conversation is kept while you look something up in another tab — its
     card is still there when you come back — but its word card is not. */
  if(view !== "talk" && typeof closeTalkGloss === "function") closeTalkGloss();
  /* The character tree filling the window belongs to its tab. */
  const changed = S.view !== view;
  S.view = view; save();
  /* Full screen and tablet mode go the same way, once the view they test
     for is the new one: asked before, they still saw "read" and stayed on,
     and a tab left from a book (by the number keys, say) had no header. */
  if(typeof applyReadFocus === "function") applyReadFocus();
  document.body.dataset.view = view;
  VIEWS.forEach(v => $(`#v-${v}`).classList.toggle("hidden", v !== view));
  /* A new view arrives rather than appears: a short rise-and-fade, once,
     removed when it lands so nothing is left transformed under it. */
  const sec = $(`#v-${view}`);
  /* A view that failed last time is drawn again from the start: its error
     goes and its own contents come back for the render to fill. */
  if(sec.classList.contains("failed")){
    sec.classList.remove("failed");
    const box = sec.querySelector(":scope > .view-failed");
    if(box) box.remove();
  }
  if(booted && changed) sec.style.opacity = "0";
  $$("#nav button[data-v]").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === view));
  if(view === "you") $("#rc-who").setAttribute("aria-current", "page");
  else $("#rc-who").removeAttribute("aria-current");
  /* On a phone the tabs are one row that scrolls sideways: the one you are
     on is brought to the middle of it. */
  const navRow = $("#nav"), onTab = navRow.querySelector(`button[data-v="${view}"]`);
  if(onTab && navRow.scrollWidth > navRow.clientWidth + 1){
    const x = onTab.getBoundingClientRect().left - navRow.getBoundingClientRect().left + navRow.scrollLeft;
    navRow.scrollTo({left: x - (navRow.clientWidth - onTab.offsetWidth) / 2, behavior: booted && !REDUCED() ? "smooth" : "auto"});
  }
  // Switching views starts you at the top of the new one — but the very first
  // paint should leave the masthead where it is rather than scrolling past it.
  if(booted) window.scrollTo({top: 0});
  const drawn = Promise.resolve(RENDER[view]()).catch(err => viewFailed(view, err));
  if(booted && changed) enterView(sec, drawn);
}

/* A new view arrives rather than appears: a short rise and fade — started
   once the view has drawn itself, so the drawing and the motion never share
   a frame (the rise used to begin on the old contents and be repainted as
   the new ones arrived under it), and run as a compositor animation, with
   no layout forced to restart a CSS one. Never held back for long: a view
   still waiting on its data after a moment rises as it is. Measured lists
   are re-measured once it has landed. */
function enterView(sec, drawn){
  const land = () => { sec.style.opacity = ""; sizeLists(); };
  if(REDUCED()){ drawn.finally(land); land(); return; }
  const frame = () => new Promise(ok => { requestAnimationFrame(() => ok()); setTimeout(ok, 50); });
  Promise.race([drawn, new Promise(ok => setTimeout(ok, 150))]).then(frame).then(() => {
    if(S.view !== sec.id.slice(2)){ sec.style.opacity = ""; return; }
    sec.style.opacity = "";
    const an = sec.animate([{opacity: 0, transform: "translateY(6px)"}, {opacity: 1, transform: "none"}],
      {duration: 220, easing: "cubic-bezier(.2,.8,.2,1)"});
    let done = false;
    const end = () => { if(!done){ done = true; sizeLists(); } };
    an.finished.then(end, end);
    /* a page that is not being drawn runs no animation: the view is shown
       as it is rather than left waiting at the rise's first frame */
    setTimeout(() => { if(an.playState !== "finished") an.cancel(); end(); }, 420);
  });
}

/* A view that cannot render says so in the page, in a box of its own put over
   the view's contents, which are hidden rather than replaced. Written over
   them, it took the view's own elements away, so every later visit failed
   again on those — with an error about an element that was not there instead
   of the one that happened. The next show() takes the box away and draws the
   view afresh, so coming back to the tab, or Try again, is a retry. Nearly
   always the cause is a data file that did not arrive; the raw stack is kept
   behind a disclosure for the case where it is something else. */
function viewFailed(view, err){
  const host = $(`#v-${view}`);
  if(!host) return;
  console.error(`The ${view} view failed:`, err);
  const missing = /Could not load /.test(String(err && err.message));
  let box = host.querySelector(":scope > .view-failed");
  if(!box){
    box = document.createElement("div");
    box.className = "panel view-failed";
    host.prepend(box);
  }
  host.classList.add("failed");
  box.innerHTML = `
    <h3>${missing ? "Part of the app did not load" : "That view failed to load"}</h3>
    <p class="pmeta">${missing
      ? `A file it needs did not arrive, which is nearly always the connection. Try again, or reload the page.`
      : `Something went wrong rendering this screen.`}</p>
    <div class="vf-acts"><button class="btn sm" data-retry>Try again</button></div>
    <details style="margin-top:9px">
      <summary class="lbl" style="cursor:pointer">Technical detail</summary>
      <p class="qtext" style="white-space:pre-wrap;margin-top:7px">${esc(String(err && err.stack || err))}</p>
    </details>`;
  box.querySelector("[data-retry]").onclick = () => show(view);
}

$("#nav").addEventListener("click", e => {
  const b = e.target.closest("button[data-v]");
  if(!b) return;
  /* The tab you are already on: back to the top of its list, the way a
     second tap on a phone's tab bar does — unless it failed to draw, when
     the tap is a retry. */
  if(b.dataset.v === S.view && !$(`#v-${S.view}`).classList.contains("failed")){
    const list = $(`#v-${S.view} .list-scroll`);
    if(list) list.scrollTo({top: 0, behavior: REDUCED() ? "auto" : "smooth"});
    window.scrollTo({top: 0, behavior: REDUCED() ? "auto" : "smooth"});
    return;
  }
  show(b.dataset.v);
});

/* ---------------- collapsible panels ---------------- */
/* Every panel carrying a data-fold key becomes collapsible. The heading turns
   into a real button — keyboard and screen readers get the same control the
   mouse does — and which panels are closed is remembered. */
function setupFolds(){
  $$(".panel[data-fold]").forEach(panel => {
    const h3 = panel.querySelector(":scope > h3");
    if(!h3 || h3.dataset.wired) return;
    h3.dataset.wired = "1";
    h3.setAttribute("role", "button");
    h3.setAttribute("tabindex", "0");
    h3.insertAdjacentHTML("beforeend", '<i class="pfold" aria-hidden="true"></i>');

    const key = panel.dataset.fold;
    const apply = () => {
      const closed = S.folded.includes(key);
      panel.classList.toggle("folded", closed);
      h3.setAttribute("aria-expanded", String(!closed));
    };
    const toggle = () => {
      S.folded = S.folded.includes(key)
        ? S.folded.filter(k => k !== key)
        : [...S.folded, key];
      save();
      apply();
    };
    h3.addEventListener("click", toggle);
    h3.addEventListener("keydown", e => {
      if(e.key === "Enter" || e.key === " "){ e.preventDefault(); toggle(); }
    });
    apply();
  });
}

/* ---------------- one delegated click handler ---------------- */
/* Rows, chips and cards are all rebuilt on every paint, so nothing is bound
   per element — the page listens once and reads the intent off the target. */
document.addEventListener("click", e => {
  const open = e.target.closest("[data-open]");
  if(open){
    const [kind, ...rest] = open.dataset.open.split(":");
    const ref = rest.join(":");
    safely("open that entry", () =>
      kind === "word" ? openWord(ref) :
      kind === "char" ? openChar(ref) :
      null);
    return;
  }

  const deck = e.target.closest("[data-deck]");
  if(deck){
    const [kind, ref, lv] = deck.dataset.deck.split(":");
    safely("update your deck", async () => {
      const have = await cardsFor(kind, ref);
      if(have.length){
        await removeFromDeck(kind, ref);
        toast("Removed from your deck");
      }else{
        const n = await addToDeck(kind, ref, lv);
        toast(n === 1 ? "Added 1 card" : `Added ${n} cards`);
      }
      closeDetail();
      await Promise.all([renderRail(), treeDeckChanged()]);
    });
    return;
  }

  if(e.target.closest("[data-close]")) closeDetail();

  /* An entry's "Explore in the tree", or a part with no entry of its own:
     the character tree, grown from it. */
  const grow = e.target.closest("[data-grow]");
  if(grow){ treeGrowFrom(grow.dataset.grow); return; }

  const resume = e.target.closest("[data-resume]");
  if(resume){
    show("read");
    safely("open that text", () => openBook(resume.dataset.resume));
    return;
  }
  /* A launcher tile is a section. The nav's own listener only hears the nav. */
  const go = e.target.closest("[data-go]");
  if(go){ show(go.dataset.go); return; }

  /* The dashboard's "move up" is the ladder's own switch, from a sentence. */
  const lvcard = e.target.closest(".lvcard[data-lv], [data-setlv]");
  if(lvcard){
    setLevel(lvcard.dataset.lv || lvcard.dataset.setlv);
    safely("switch level", async () => {
      await renderChars();
      toast(`Working at HSK ${levelLabel(S.level)}`);
    });
  }
});

/* ---------------- word cards, both surfaces ----------------
   The reader's card and the Talk tab's are the same card: anchored to a
   word, and put away by a press anywhere else. Both are driven from here so
   they cannot drift apart. */

/* Set by a press that put a card away, and cleared once its click has run. */
let pressSpent = false;

/* Putting a card away: any press anywhere that is not on a card and not on a
   word. Caught at pointerdown, in the capture phase, on the document — so it
   fires for a dialog's backdrop, for anything a modal has made inert, before
   any of them can swallow it, and for touch and pen the same as for a mouse.
   A press on a word is left to the click that follows it, which decides
   between opening the next word and toggling the same one closed. */
const dismissWordCards = e => {
  if(e.target.closest("#gloss, #tk-gloss") || e.target.closest(".rdw[data-i]")) return;
  let spent = false;
  if(R.sheet){ closeGloss(); spent = true; }
  /* The click from this same press must not then close a dialog too: the
     press meant "put the card away", and it is spent. */
  if(spent) pressSpent = true;
};
document.addEventListener("pointerdown", dismissWordCards, true);
/* And click, for anything that produces a click without a pointer — a screen
   reader's activation, a keyboard-driven press — so no way in is left out. */
document.addEventListener("click", dismissWordCards, true);

/* A card is anchored to a word, so a window that changes size moves it with
   the word. */
addEventListener("resize", () => {
  if(R.sheet) placePopover($("#gloss"), R.sheet.wordEl);
});

/* Opening a card without a tap. Two gestures, one timer.
 *
 * Hovering — a mouse, or a pen held above the screen — arms the timer on
 * arrival and the card it opens is a hover card: it goes away when the
 * pointer leaves the word. Holding — a finger, a pen or a mouse button kept
 * down on the word — arms it on the press, and the card it opens stays,
 * because a held press is a deliberate ask and lifting the finger must not
 * take the answer away; a tap elsewhere puts it away. The click that some
 * platforms fire when a long hold ends is swallowed, so the writing card does
 * not open on top of the gloss that was just asked for.
 *
 * Pointer type is read for hover only. Which device pressed does not matter,
 * and treating it as if it did is what left the S Pen, which some shells
 * report as a mouse and some as a pen, with no way to open a card at all. */
let dwellTimer = 0, dwellWord = null, dwellPress = false, swallowClick = false;
const HOVERS = t => t === "mouse" || t === "pen";
function armDwell(word, press){
  clearDwell();
  if(!S.glossDwell || !word) return;
  dwellWord = word; dwellPress = !!press;
  dwellTimer = setTimeout(() => {
    if(dwellWord !== word || !word.isConnected) return;
    const byDwell = !dwellPress;
    if(dwellPress) swallowClick = true;
    const blk = word.closest("#rd-prose .blk[data-b]");
    if(blk) openGloss(+blk.dataset.b, +word.dataset.i, {byDwell});
  }, S.glossDwellMs || 2000);
}
function clearDwell(){ clearTimeout(dwellTimer); dwellTimer = 0; dwellWord = null; dwellPress = false; }
document.addEventListener("pointerover", e => {
  if(!HOVERS(e.pointerType)) return;
  /* With a passage selected, the pointer comes to rest on the last word of
     it; a hover card opening there would land on the passage's own card. */
  if(typeof selectionActive === "function" && selectionActive()) return;
  const w = e.target.closest(".rdw[data-i]");
  if(w && w !== dwellWord) armDwell(w, false);
});
document.addEventListener("pointerout", e => {
  if(!HOVERS(e.pointerType)) return;
  const w = e.target.closest(".rdw[data-i]");
  if(w && w === dwellWord && !dwellPress && !w.contains(e.relatedTarget)) clearDwell();
});
document.addEventListener("pointerdown", e => {
  swallowClick = false;
  const w = e.target.closest(".rdw[data-i]");
  if(w) armDwell(w, true); else clearDwell();
}, true);
["pointerup", "pointercancel"].forEach(t => document.addEventListener(t, clearDwell, true));
document.addEventListener("click", e => {
  if(!swallowClick) return;
  swallowClick = false;
  e.preventDefault(); e.stopPropagation();
}, true);
/* A hover card goes away by itself too: the moment the pointer is off the
   word — and off the card, which sits right under it and may be what the
   pointer is heading for — it is put away, after a beat short enough to feel
   immediate and long enough to cross the gap between the two. Any press on
   the card keeps it: from then on it is a card the reader asked for, and only
   a tap elsewhere puts it away. Hovering pointers only — a finger has no
   hover to lift. */
let leaveTimer = 0;
const dwellSheet = () => (R.sheet && R.sheet.byDwell) ? R.sheet
                       : null;
function inDwellCard(el){
  const sheet = dwellSheet();
  if(!sheet || !el || el.nodeType !== 1) return false;
  const card = $("#gloss");
  return (sheet.wordEl && sheet.wordEl.contains(el)) || card.contains(el);
}
document.addEventListener("pointerout", e => {
  if(!HOVERS(e.pointerType) || !inDwellCard(e.target) || inDwellCard(e.relatedTarget)) return;
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => {
    const sheet = dwellSheet();
    if(!sheet) return;
    closeGloss();
  }, 220);
});
document.addEventListener("pointerover", e => {
  if(HOVERS(e.pointerType) && inDwellCard(e.target)) clearTimeout(leaveTimer);
});
/* A press on the card pins it. A press on the word is left to the click that
   follows, which already knows that a tap on a dwelt word means "keep it". */
document.addEventListener("pointerdown", e => {
  const sheet = dwellSheet();
  if(sheet && e.target.closest("#gloss, #tk-gloss")){ sheet.byDwell = false; clearTimeout(leaveTimer); }
}, true);

/* A finger held on a word is a look-up, not a request for the browser's
   selection menu. Only for words, only while the feature is on. */
document.addEventListener("contextmenu", e => {
  if(S.glossDwell && e.target.closest(".rdw[data-i]")) e.preventDefault();
});

/* A dialog's backdrop is the dialog element itself, so a click that lands on
   it and not on the panel inside means "outside" — close the entry, unless
   this press already spent itself closing a word card. */
$("#detail").addEventListener("click", e => {
  if(e.target !== $("#detail")) return;
  if(pressSpent) return;
  closeDetail();
});
/* Whatever the press was for, it is over once its click has run. Cleared here,
   at the end of the bubble, rather than in the backdrop handler — a press on
   the entry itself never reaches that handler and would leave the flag set,
   which would then swallow the next real backdrop click. */
document.addEventListener("click", () => { pressSpent = false; });

$("#help").addEventListener("click", e => { if(e.target === $("#help")) closeDialog($("#help")); });
/* Escape on any of the three content dialogs runs the same out animation as
   a click would, unless something before it has already spent the key —
   defaultPrevented says so. */
["#detail", "#writing", "#help"].forEach(sel => $(sel).addEventListener("cancel", e => {
  if(e.defaultPrevented) return;
  e.preventDefault();
  closeDialog(e.currentTarget);
}));


/* ---------------- browsers ---------------- */
$("#cmore").onclick = () => { C.limit += 300; paintChars(); };
/* The room Radicals and Grid / Tree take, kept free at the start of both
   strips they sit over — measured, so it is right in any font and language. */
function fitCharControls(){
  const w = Math.ceil($("#character-controls").getBoundingClientRect().width);
  if(w) $("#v-chars").style.setProperty("--ctl-w", `${w}px`);
}
if(window.ResizeObserver) new ResizeObserver(fitCharControls).observe($("#character-controls"));
/* the scholar's box, tapped: how XP and levels work, and the next quest */
$("#sk-me").addEventListener("click", e => {
  if(e.target.closest(".sk-me-b")) xpExplain();
});
$("#cview").onclick = e => {
  const b = e.target.closest("button[data-cv]");
  if(b && b.dataset.cv !== S.charView) setCharView(b.dataset.cv);
};
$("#grid-level").onchange = () => {
  C.limit = 300;
  paintChars();
};
$("#csort").onclick = e => {
  const b = e.target.closest("button[data-s]");
  if(!b) return;
  C.sort = b.dataset.s; C.limit = 300;
  $$("#csort button").forEach(x => x.setAttribute("aria-pressed", x === b));
  paintChars();
};
/* A cell of the grid, and the stroke button of the panel beside it. */
$("#v-chars").addEventListener("click", e => {
  const cell = e.target.closest("[data-csel]");
  if(cell){ cPick(cell.dataset.csel); return; }
  if(e.target.closest('[data-cp="strokes"]')){
    if(!C.writer) C.writer=mountWriter("cp-host",C.sel,{mode:"demo",size:104,autoplay:false});
    if(C.writer) C.writer.animate();
  }
});

/* Across the width where the point opens beside the list, the list and the
   panel are laid out again. */
if(window.matchMedia){
  const mq = matchMedia("(min-width:1100px)");
  if(mq.addEventListener) mq.addEventListener("change", () => {
    if(S.view === "chars" && S.charView !== "tree" && C.all) paintChars();
  });
}

/* ---------------- reading ---------------- */
$("#bookfile").onchange = e => {
  const f = e.target.files[0];
  e.target.value = "";
  if(!f) return;
  /* Parsing is where a malformed book shows up, and the message it throws is
     written for a reader rather than for a console — so it is shown as is. */
  Promise.resolve()
    .then(() => importBook(f))
    .catch(err => { console.error(err); toast(String(err.message || "That file could not be read")); });
};
$("#b-paste-cancel").onclick = () => $("#paste-panel").classList.add("hidden");
$("#b-paste-go").onclick = () => {
  const text = $("#paste-text").value;
  if(!text.trim()){ toast("Nothing to add"); return; }
  Promise.resolve()
    .then(() => importPasted(text, $("#paste-title").value.trim()))
    .then(() => { $("#paste-text").value = ""; $("#paste-title").value = ""; $("#paste-panel").classList.add("hidden"); })
    .catch(err => toast(String(err.message || "That could not be added")));
};

$("#read-library").addEventListener("click", e => {
  const open = e.target.closest("[data-book]");
  if(open){
    /* the cover to lift: the book's own on the shelf, the large one for "Now reading" */
    const cover = (open.closest(".bk") || open.closest("#read-now")) ?.querySelector(".bk-cover");
    safely("open that text", () => openBookFrom(open.dataset.book, cover));
    return;
  }
  const drop = e.target.closest("[data-unshelf]");
  if(drop) safely("remove that text", () => unshelve(drop.dataset.unshelf));
});

$("#rd-back").onclick = () => safely("close the book", closeBookGently);
$("#rd-prev").onclick = () => safely("turn back", () => turnPage(-1));
$("#rd-next").onclick = () => safely("turn the page", () => turnPage(1));
bindPageSwipe();
bindSelection();
bindScrub();
$("#rd-turn").onclick = e => {
  const b = e.target.closest("button[data-turn]");
  if(!b) return;
  S.readTurnStyle = b.dataset.turn;
  if(S.readTurn !== "none") S.readTurn = b.dataset.turn;
  save(); paintReaderControls();
};
$("#sw-turn").onclick = () => {
  S.readTurn = S.readTurn === "none" ? (S.readTurnStyle || "curl") : "none";
  if(S.readTurn !== "none") S.readTurnStyle = S.readTurn;
  save(); paintReaderControls();
};
/* The reading settings: a menu dropped from its button over the page. It
   closes from the button again, from Escape, or from a press anywhere outside
   it, so a reader who has set the type can go straight back to the page
   without first finding the button that opened it. It sits over the page
   rather than above it, so opening it does not re-cut the pages. */
function setReaderPanel(shown){
  const panel = $("#rd-panel");
  if(shown === undefined) shown = panel.classList.contains("hidden");
  if(shown === !panel.classList.contains("hidden")) return;
  if(shown) fitReaderPanel();
  panel.classList.toggle("hidden", !shown);
  $("#rd-tools").setAttribute("aria-expanded", String(shown));
  $("#rd-tools").classList.toggle("on", shown);
}
/* as tall as the window leaves below the bar, then it scrolls */
function fitReaderPanel(){
  const bar = $("#read-book .rdbar");
  if(bar) $("#rd-panel").style.setProperty("--rd-panel-max",
    `${Math.max(200, Math.floor(window.innerHeight - bar.getBoundingClientRect().bottom - 14))}px`);
}
$("#rd-tools").onclick = () => setReaderPanel();
/* Recut the page once its selected face has actually loaded. */
if(document.fonts && document.fonts.addEventListener)
  document.fonts.addEventListener("loadingdone", e => {
    if(!R.book) return;
    fitReadBar();
    const families = fontById("zh", S.fontZh).stack.split(",");
    if(e.fontfaces.some(face => families.includes(`"${face.family.replace(/^"|"$/g, "")}"`))){
      dropWarm();
      paginate();
    }
  });
document.addEventListener("pointerdown", e => {
  if($("#rd-panel").classList.contains("hidden")) return;
  if(e.target.closest("#rd-panel, #rd-tools")) return;
  setReaderPanel(false);
  /* A press on the page only puts the menu away: it does not also start a
     turn, hold a word, or (as the click that follows) open a word's card. */
  if(e.target.closest("#rd-prose")){
    e.stopPropagation();
    const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };
    document.addEventListener("click", eat, {capture: true, once: true});
    setTimeout(() => document.removeEventListener("click", eat, true), 700);
  }
}, true);
$("#rd-tint-btn").onclick = () => {
  S.readTint = S.readTint === "off" ? "level" : "off"; save();
  paintReaderControls();
  repaintAnnotations();
};
$("#sw-ruby").onclick = () => toggleRuby(!S.readRuby);
$("#rd-ruby-btn").onclick = () => toggleRuby(!S.readRuby);
$("#sw-dim").onclick = () => {
  S.readDim = !S.readDim; save();
  paintReaderControls(); repaintAnnotations();
};
let readerLayoutTimer = 0;
function repaginateReaderSoon(){
  clearTimeout(readerLayoutTimer);
  readerLayoutTimer = setTimeout(() => {
    if(!R.book) return;
    riffleDrop();
    if(TURN.leaf) dropLeaf();
    paginate();
  }, 120);
}
$("#r-rdsize").addEventListener("input", e => {
  S.readSize = +e.target.value; save();
  $("#lbl-rdsize").textContent = `${S.readSize}px`;
  $("#rd-prose").style.setProperty("--rd-size", `${S.readSize}px`);
  repaginateReaderSoon();
});
$("#r-rdspacing").addEventListener("input", e => {
  S.readLineSpacing = +e.target.value; save();
  paintReaderSpacing();
  repaginateReaderSoon();
});
$("#rd-contents").onclick = () => showContents();
$("#rd-analyse").onclick = () => safely("read through the text", openAnalysis);
$("#rd-mark").onclick = e => {
  const b = e.target.closest("button[data-mark]");
  if(!b) return;
  S.readMark = b.dataset.mark; save();
  paintReaderControls();
  repaintAnnotations();
};

/* A tap anywhere in the prose is a tap on a word — the buttons are inside the
   paragraph, so this is one listener for a chapter rather than thousands. A
   tap opens the writing card; the gloss is what resting on the word gives. */
/* The word's strokes are asked for the moment a finger or button goes down,
   so they load while the tap is still being made. */
$("#rd-prose").addEventListener("pointerdown", e => {
  const tk = e.isPrimary && e.target.closest(".rdw[data-i]");
  const blk = tk && tk.closest(".blk[data-b]");
  const tok = blk && R.tokens[+blk.dataset.b] && R.tokens[+blk.dataset.b][+tk.dataset.i];
  if(tok && tok.t !== "x") warmStrokes(tok.w);
}, {passive: true});
$("#rd-prose").addEventListener("click", e => {
  const tk = e.target.closest(".rdw[data-i]");
  if(!tk) return;
  const blk = tk.closest(".blk[data-b]");
  const tokens = blk && R.tokens[+blk.dataset.b];
  const tok = tokens && tokens[+tk.dataset.i];
  closeGloss();
  if(tok && tok.t !== "x") safely("open that word", () => openWriting(tok.w, {nav: true, tok}));
});

/* The writing card's own ways out: its Close button, its backdrop, and any
   link that leaves it for a full entry — which opens in the detail sheet
   beneath, so this one steps aside first. */
$("#writing").addEventListener("click", e => {
  if(e.target === $("#writing") || e.target.closest("[data-wrclose]") || e.target.closest("[data-open]"))
    closeWriting();
});
$("#rd-spread-btn").onclick = () => toggleSpread();
$("#rd-tablet").onclick = () => setReadTablet(!S.readTablet);
/* Tablet mode's handle (reader.js tabletPeek): a pointer resting on it brings
   the bar down; a tap or a click brings it down to stay, or puts it away. */
$("#rd-peek").addEventListener("pointerenter", e => { if(e.pointerType === "mouse") tabletPeek(true); });
$("#rd-peek").addEventListener("pointerleave", e => { if(e.pointerType === "mouse") tabletPeekLater(); });
$("#rd-peek").onclick = e => {
  if(tabletPeeking() && PEEK.held) tabletPeek(false);
  else tabletPeek(true, {hold: true, focus: e.detail === 0});
};
$("#rd-bar").addEventListener("pointerenter", () => clearTimeout(PEEK.timer));
$("#rd-bar").addEventListener("pointerleave", e => { if(e.pointerType === "mouse" && tabletPeeking()) tabletPeekLater(); });
$("#rd-bar").addEventListener("focusout", e => {
  if(!tabletPeeking() || $("#rd-bar").contains(e.relatedTarget) || e.relatedTarget === $("#rd-peek")) return;
  /* the focus went somewhere else on the page, not to nothing (a click on the page is handled below) */
  if(e.relatedTarget) tabletPeek(false);
});
/* a press anywhere off the bar puts it away; one on the page does only that */
document.addEventListener("pointerdown", e => {
  if(!tabletPeeking() || e.target.closest("#rd-bar, #rd-peek, #rd-panel")) return;
  tabletPeek(false);
  if(e.target.closest("#rd-prose")){
    e.stopPropagation();
    const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };
    document.addEventListener("click", eat, {capture: true, once: true});
    setTimeout(() => document.removeEventListener("click", eat, true), 700);
  }
}, true);
$("#rd-focus").onclick = () => setReadFocus(!S.readFocus);
/* A rotated phone, a resized window, or a panel opening above the prose all
   change what is left for it. */
let resizeTimer = 0, resizeW = window.innerWidth;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    /* sizeReader cuts the pages again itself when the page's height has
       changed (a keyboard opening, a rotation); only a new width needs them
       cut here as well. Cutting them regardless laid the whole section out
       twice for every keyboard that opened. */
    const w = window.innerWidth, wider = w !== resizeW;
    resizeW = w;
    /* a riffle's flat book is the page's old size */
    if(wider && typeof riffleDrop === "function") riffleDrop();
    if(R.book){ sizeReader(); if(wider) paginate(); }
    if(!$("#rd-panel").classList.contains("hidden")) fitReaderPanel();
    sizeLists();
    if(typeof placeTalkStudy === "function") placeTalkStudy();
    /* The fold control's words depend on which layout is showing. */
  }, 140);
});

$("#gloss").addEventListener("click", e => {
  if(e.target.closest("[data-interlinear]")){
    const host = $("#gloss .gl-interlinear");
    if(!host || !R.sheet) return;
    if(!host.dataset.done){
      const tokens = R.tokens[R.sheet.blockIndex];
      host.innerHTML = interlinearHTML(sentenceAround(tokens, R.sheet.tokenIndex).slice);
      host.dataset.done = "1";
    }
    host.classList.toggle("hidden");
    return;
  }
  // A tap on a character opens the shared detail dialog, which the delegated
  // [data-open] handler above already knows how to do.
});

/* The contents list reuses the detail dialog: it is a glance-and-dismiss list,
   which is exactly what that dialog is for. */
function showContents(){
  openDetail(`<h2>Contents</h2>
    <p class="pmeta">${esc(R.meta.title)}${R.meta.author ? " · " + esc(R.meta.author) : ""}</p>
    <div class="rows toc">${R.book.chapters.map((ch, i) => `
      <button class="erow wide ${i === R.chapter ? "on" : ""}" data-goch="${i}">
        <span class="ep">${esc(ch.title)}</span>
        <span class="ee">${num(ch.blocks.length)} paragraph${ch.blocks.length === 1 ? "" : "s"}</span>
        <span class="ex">${i === R.chapter ? `<span class="lv b2">here</span>` : ""}</span>
      </button>`).join("")}</div>`);
  $("#detail-body").addEventListener("click", e => {
    const b = e.target.closest("[data-goch]");
    if(!b) return;
    closeDetail();
    safely("open that section", () => moveChapter(+b.dataset.goch - R.chapter));
  }, {once: true});
}

/* ---------------- settings ---------------- */
const bindRange = (sel, key, label, fmt = v => v) => {
  $(sel).addEventListener("input", e => {
    S[key] = +e.target.value;
    $(label).textContent = fmt(S[key]);
    save();
  });
};
bindRange("#r-dwell", "glossDwellMs", "#lbl-dwell", v => `${(v / 1000).toFixed(1)} s`);

const bindToggle = (sel, key, after) => {
  $(sel).onclick = () => {
    S[key] = !S[key];
    $(sel).setAttribute("aria-pressed", S[key]);
    save();
    if(after) after();
  };
};
bindToggle("#sw-tones", "tones", () => show(S.view));
bindToggle("#sw-scrub", "readScrub", () => { paintReaderControls(); toast(S.readScrub ? "Page slider shown" : "Page slider hidden"); });
bindToggle("#sw-dwell", "glossDwell", () =>
  $("#dwell-row").classList.toggle("dim", !S.glossDwell));

$("#sw-auto").onclick = () => {
  S.autoTheme = !S.autoTheme;
  $("#sw-auto").setAttribute("aria-pressed", S.autoTheme);
  if(S.autoTheme){
    const sk = skinOf(S.skin);
    if(sk.dark) S.skinDark = sk.id; else S.skinLight = sk.id;
    syncSystemSkin();
    toast(`Following the system · ${skinOf(S.skinDark).nm} / ${skinOf(S.skinLight).nm}`);
  }else{
    paintSkin(S.skin);
  }
  save();
};
$("#texes").onclick = e => {
  const b = e.target.closest(".tex[data-k]");
  if(!b) return;
  S.bgTex = b.dataset.k; save(); applyTexture();
};
$("#r-tex").oninput = e => { S.bgTexOp = +e.target.value; save(); applyTexture(); };

$("#skins").addEventListener("click", e => {
  const b = e.target.closest(".skin");
  if(b) applySkin(b.dataset.k);
});
$("#script").onclick = e => {
  const b = e.target.closest("button[data-s]");
  if(!b) return;
  S.script = b.dataset.s; save();
  $$("#script button").forEach(x => x.setAttribute("aria-pressed", x === b));
  toast(`Showing ${S.script}`);
};
$("#motion").onclick = e => {
  const b = e.target.closest("button[data-m]");
  if(!b) return;
  S.motion = b.dataset.m; save(); applyMotion();
  $$("#motion button").forEach(x => x.setAttribute("aria-pressed", x === b));
  toast(S.motion === "on" ? "Animations on" : S.motion === "off" ? "Animations off"
    : REDUCED() ? "Following the device — it asks for no animations" : "Following the device");
};
$("#r-text").addEventListener("input", e => applyTextScale(+e.target.value));
function setChineseFont(id){
  S.fontZh = id;
  applyFonts();
  save();
  if(R.book) paginate();
  toast(`Chinese in ${fontById("zh", S.fontZh).name}`);
}
$("#font-zh").onclick = e => {
  const b = e.target.closest(".fontcard[data-font]");
  if(b) setChineseFont(b.dataset.font);
};
const readerFont = $("#rd-font");
readerFont.replaceChildren(...FONTS.zh.map(f => new Option(f.name, f.id)));
readerFont.onchange = () => setChineseFont(readerFont.value);
for(const picker of $$("#rd-script, #type-script")) picker.onchange = () => setReadScript(picker.value);
/* ---------------- who is using this ---------------- */

/* The first run, and adding a profile later, are the same two questions asked
   in the same box — a name to be called by and a level to start from. Both are
   skippable: somebody who wants to start reviewing in four seconds should not
   have to fill in a form to do it, and everything here can be changed in
   Settings afterwards. */
function showWelcome(opts){
  const adding = !!(opts && opts.adding);
  $("#welcome-body").innerHTML = `
    <h2>${adding ? "Add a profile" : "Welcome to HANZAI-ORIGINS"}</h2>
    <p class="pmeta">${adding
      ? `A profile is a separate record on this device — its own deck, shelf, settings
         and theme. Nothing is shared with the others.`
      : `The whole HSK 3.0 standard, on this device. There is no account and nothing is
         uploaded; a profile is just how this copy of the app knows whose deck it is
         holding. You can skip this and set it later.`}</p>

    <label class="pf-field"><span class="lbl">What should it call you?</span>
      <input class="search" id="wl-name" maxlength="40" autocomplete="off"
        placeholder="A name, a nickname, anything"></label>

    <span class="lbl" style="display:block;margin:13px 0 6px">Starting level</span>
    <div class="filters" id="wl-levels">${LEVELS.map(lv =>
      `<button class="fchip" data-lv="${lv}" aria-pressed="${lv === "1"}">HSK ${levelLabel(lv)}</button>`).join("")}</div>
    <p class="pmeta" style="margin-top:9px">New cards are drawn from here. Everything you
      start stays in review whatever you pick, and you can move it whenever you like.</p>

    <div class="acts">
      <button class="go" id="wl-go">${adding ? "Create it" : "Start"}</button>
      ${adding ? `<button class="no" data-close-welcome>Cancel</button>`
               : `<button class="no" data-close-welcome>Skip</button>`}
    </div>`;

  let level = "1";
  $("#wl-levels").onclick = e => {
    const b = e.target.closest("button[data-lv]");
    if(!b) return;
    level = b.dataset.lv;
    $$("#wl-levels button").forEach(x => x.setAttribute("aria-pressed", x === b));
  };
  $("#wl-go").onclick = () => {
    const name = $("#wl-name").value.trim() || "You";
    if(adding){
      const p = newProfile(name);
      saveProfiles();
      /* The new profile's level is written into its own settings blob, which
         belongs to a database this page has not opened — so it is stored under
         that profile's key directly and picked up when the reload lands. */
      try{ localStorage.setItem(p.id === "1" ? "hskker.v1" : `hskker.v1.${p.id}`,
             JSON.stringify({level})); }catch(e){}
      switchProfile(p.id);
      return;
    }
    newProfile(name);
    ACTIVE = PROFILES[0].id;
    saveProfiles();
    S.level = level;
    save();
    $("#welcome").close();
    safely("set up your profile", async () => { await renderRail(); show("chars"); });
  };
  $("#welcome-body").addEventListener("click", e => {
    if(!e.target.closest("[data-close-welcome]")) return;
    if(!adding && !PROFILES.length){ newProfile("You"); ACTIVE = PROFILES[0].id; saveProfiles(); }
    $("#welcome").close();
    safely("open your profile", renderRail);
  });
  $("#welcome").showModal();
  $("#wl-name").focus();
}

/* The lock screen. Modal and undismissable while it is up — there is no
   "cancel" that could reveal the profile behind it. */
function showLock(){
  const me = activeProfile();
  $("#lock-body").innerHTML = `
    <div class="pf-head">
      <span class="pf-face" style="background:${esc(me.hue)}">${esc(initialOf(me.name))}</span>
      <div class="pf-id"><b>${esc(me.name)}</b><small>This profile is locked</small></div>
    </div>
    <label class="pf-field" style="margin-top:13px"><span class="lbl">Passcode</span>
      <input class="search" id="lk-pass" type="password" autocomplete="current-password"></label>
    <p class="pmeta" id="lk-msg" style="margin-top:9px"></p>
    <div class="acts">
      <button class="go" id="lk-go">Unlock</button>
      ${PROFILES.length > 1 ? `<button class="no" id="lk-other">Use another profile</button>` : ""}
    </div>`;
  document.body.classList.add("locked");
  $("#lock").showModal();
  $("#lk-pass").focus();

  const attempt = async () => {
    const ok = await checkPasscode(me.id, $("#lk-pass").value);
    if(!ok){
      $("#lk-msg").textContent = "That is not the passcode.";
      $("#lk-pass").value = "";
      $("#lk-pass").focus();
      return;
    }
    $("#lock").close();
    document.body.classList.remove("locked");
    unlocked = true;
    touchProfile();
    safely("open your profile", renderRail);
  };
  $("#lk-go").onclick = attempt;
  $("#lk-pass").addEventListener("keydown", e => { if(e.key === "Enter") attempt(); });
  const other = $("#lk-other");
  if(other) other.onclick = () => {
    const next = PROFILES.find(p => p.id !== me.id && !p.lock) || PROFILES.find(p => p.id !== me.id);
    if(next) switchProfile(next.id);
  };
  /* Esc closes a <dialog> by default, which would hand over the app. */
  $("#lock").addEventListener("cancel", e => e.preventDefault());
}

/* The profile button opens the profile page, where the profile can be edited and switched. */
$("#rc-who").onclick = () => show("you");
$("#you-switch").onclick = showProfiles;
$("#you-edit").onclick = () => editProfile();
$("#v-you").addEventListener("click", e => {
  const go = e.target.closest("button[data-go]");
  if(go) show(go.dataset.go);
});

/* ---------------- keyboard ---------------- */
const HELP = [
  ["Anywhere", [["1 – 5", "Jump to a section (5 is You)"], ["?", "This list"], ["Esc", "Close a dialog"]]],
  ["The character grid", [["← → ↑ ↓", "Move across the grid, beside the character open"], ["Enter", "Open its full entry"]]],
  ["The character map", [["← → ↑ ↓", "Move between characters and words"], ["Space", "Open or fold the character picked on the map"], ["Q", "Begin the quest of the character picked, or the next quest"], ["Enter", "Open the entry of what is picked"], ["G", "Make the character picked the core"], ["+ −", "Zoom in and out"], ["0", "Fit the whole map"], ["Backspace", "Back to the core before"], ["Esc", "Put it down"]]],
  ["Reading",   [["← →", "Previous and next page"], ["T", "Tablet mode: the bars hidden, the window kept"], ["F", "Full screen, and back"], ["Esc", "Close the gloss, clear a selected passage, or leave full screen or tablet mode"]]],
];

function showHelp(){
  $("#help-body").innerHTML = `<h2>Shortcuts</h2><div class="keys">` +
    HELP.map(([sec, rows]) => `<div class="keysec">${esc(sec)}</div>` +
      rows.map(([k, d]) => `<div class="keyrow"><kbd>${esc(k)}</kbd><span>${esc(d)}</span></div>`).join("")
    ).join("") +
    `</div><div class="acts"><button class="go" onclick="closeDialog(document.getElementById('help'))">Close</button></div>`;
  $("#help").showModal();
}

document.body.classList.remove("railmin");

document.addEventListener("keydown", e => {
  /* A card that is a div with role=button — the word of the day — answers
     Enter and space the way a button would. */
  if((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches('[role="button"][data-open]')){
    e.preventDefault(); e.target.click(); return;
  }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  /* Escape with the reading settings open puts them away, even from the
     text-size slider, which is an input and would otherwise keep the key. */
  if(e.key === "Escape" && !$("#rd-panel").classList.contains("hidden") && !$("#detail").open){
    setReaderPanel(false); return;
  }
  if(typing || e.metaKey || e.ctrlKey || e.altKey) return;
  /* During a mock test the keys are the test's: no help, no jumping tabs. */
  if(document.body.classList.contains("exam-focus")) return;

  if(e.key === "?"){ e.preventDefault(); showHelp(); return; }
  /* Escape with a word sheet up puts the sheet away and nothing else. Caught
     here, at keydown, as well as on the dialog's cancel event: cancel is at
     the browser's discretion — it can skip it when it judges there was no
     recent activation — and this is not. Prevented so the dialog does not
     also act on the same key. */
  if(e.key === "Escape" && R.sheet){
    e.preventDefault(); closeGloss(); return;
  }
  /* And a selected passage the same way: the marks and the card go, nothing else. */
  if(e.key === "Escape" && selectionActive()){ e.preventDefault(); clearSelection(); return; }
  /* An open dialog keeps the keys: nothing behind it moves, the tabs included. */
  if(document.querySelector("dialog[open]")) return;

  if(S.view === "read" && R.book){
    if(e.key === "f" || e.key === "F"){ e.preventDefault(); setReadFocus(!S.readFocus); return; }
    if(e.key === "Escape" && document.body.classList.contains("immersive")){ e.preventDefault(); setReadFocus(false); return; }
    if(e.key === "t" || e.key === "T"){ e.preventDefault(); setReadTablet(!S.readTablet); return; }
    /* in tablet mode Esc puts the bar away first, then leaves the mode */
    if(e.key === "Escape" && tabletPeeking()){ e.preventDefault(); tabletPeek(false, {focus: $("#rd-bar").contains(document.activeElement)}); return; }
    if(e.key === "Escape" && document.body.classList.contains("rd-tablet")){ e.preventDefault(); setReadTablet(false); return; }
    if(e.key === "ArrowLeft" || e.key === "PageUp"){ e.preventDefault(); safely("turn back", () => turnPage(-1)); return; }
    if(e.key === "ArrowRight" || e.key === "PageDown" || e.key === " "){ e.preventDefault(); safely("turn the page", () => turnPage(1)); return; }
  }

  /* The grid beside its open character: the arrows move across it, Enter
     opens the entry. */
  if(S.view === "chars" && S.charView !== "tree" && cWide() && C.sel && !$("#detail").open){
    if(/^Arrow(Up|Down|Left|Right)$/.test(e.key)){ e.preventDefault(); cMove(e.key); return; }
    if(e.key === "Enter" && !e.target.closest("button, a")){ e.preventDefault(); safely("open that entry", () => openChar(C.sel)); return; }
  }
  /* The character map: the arrows walk it, + − and 0 zoom (tree.js). */
  if(treeKey(e)) return;
  const n = +e.key;
  if(n >= 1 && n <= VIEWS.length){ e.preventDefault(); show(VIEWS[n - 1]); }
});

/* ---------------- start ---------------- */
if(window.matchMedia){
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncSystemSkin);
}
/* Set once the profile is open, so nothing paints somebody's deck behind a
   lock screen. */
let unlocked = false;

paintSkin(S.autoTheme ? (prefersDark() ? S.skinDark : S.skinLight) : S.skin);
applyTexture();
applyTextScale();
applyFonts();
paintReadScript();
$("#r-rdsize").value = S.readSize;
paintReaderSpacing();
setupFolds();

/* An install from before profiles gets a record for the deck it already has;
   a genuinely new one is asked who it belongs to. */
ensureProfile();
if(!PROFILES.length){
  showWelcome({});
}else if(isLocked()){
  showLock();
}else{
  unlocked = true;
  touchProfile();
}
safely("load your record", renderRail);
/* index.html#read — a launcher shortcut from the manifest — opens that tab.
   Read once and never written: the app pushes no history, so the Android
   back button keeps meaning "leave" rather than "undo a tab". The Test tab is
   the exception: its addresses (#test, a review) are its own and test.js
   keeps them. The logbook's old addresses (#test/logbook, #logbook) open You,
   where the logbook is now. */
const hashView = (location.hash || "").slice(1);
if(logbookHash(location.hash)) history.replaceState(history.state, "", "#you");
show(VIEWS.includes(hashView) ? hashView : logbookHash(location.hash) ? "you" : testRouteOf(location.hash) ? "test" : S.view);
booted = true;
/* which characters have stroke data, fetched once nothing else is loading */
warmStrokeIndex();

/* The service worker is for the web build. Inside the Android shell every
   file is already on the device, so a worker there only copies 40 MB of
   assets into cache storage a second time and re-fetches the code on every
   launch for nothing; and an install that once had one is cleaned up. */
if("serviceWorker" in navigator && location.protocol.startsWith("http")){
  if(window.Capacitor){
    navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
  }
}
