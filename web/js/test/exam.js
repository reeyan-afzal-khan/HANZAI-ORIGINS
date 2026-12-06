/* test/exam.js — the mock tests: the paper library, the sitting (booklet, answer sheet, clock and
   recording), the score report and the review of a finished test. Test tab; loaded by js/test.js,
   which owns the tab's address and its settings. */
(() => {
  "use strict";
  const {
    buildExam, clampZoom, coverNotes, createPaperViewer, element, EXAM_FORMAT, formatDuration,
    mockAttempts, paperInfo, partResults, renderAnalytics, renderAnswerSheet, renderBookletPage,
    renderCoverPage, renderProgress, scaledScore, scoreExam
  } = HSKTest;

  const root = document.querySelector("#mock-tests");
  const find = (id) => document.getElementById(id);
  // The tab's own scroll box carries the focus mode and the screen name (#main did, in the HSK Logbook).
  const main = document.getElementById("v-test");
  const audio = find("exam-audio");
  const dialog = find("exam-confirm");
  const startDialog = find("exam-start-dialog");
  const papersRoute = "test";
  const reviewPrefix = "test/review/";
  // The HSK Logbook's own storage names, so its history carries over; profiles after the first get their own.
  const activeKey = HSKTest.key("hsk-logbook.active-test.v1");
  const legacyDraftKey = HSKTest.key("hsk-logbook.mock-attempt.v1");
  const settingsKey = HSKTest.key("hsk-logbook.exam.v1");
  const prepareSeconds = 5 * 60;
  // The booklet's share of the width before the papers are measured (autoSplit works out the rest).
  const defaultSplit = 0.56;
  // The booklet is laid out at 780 pixels wide, or narrower, reflowing; it grows to no more than 1.3 times that.
  const bookletWidth = 780;
  const bookletMaxFit = 1.3;
  const paperCode = /^H[1-6]\d{4}[A-Z]?$/;
  const phaseNames = {
    prepare: "Details",
    listening: "Listening",
    transfer: "Answer transfer",
    reading: "Reading",
    "summary-read": "Read the source",
    writing: "Writing",
  };
  const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
  const screens = Array.from(root.querySelectorAll("[data-exam-screen]"));
  const mobileExam = matchMedia("(max-width: 850px)");
  const papers = new Map();
  const settings = readSettings();
  let catalog;
  let catalogRequest;
  let pronunciation;
  let pronunciationRequest;
  let cardsRequest;
  let selectedLevel = settings.level || logbookAttempts().at(-1)?.level || 1;
  let pendingRecord;
  let startPaper;
  // The test in progress lives in memory only: a test is finished or cancelled as a whole.
  let attempt = null;
  let activePaper;
  let result;
  let screen = "library";
  // Marked on the tab from the start, not only once a screen changes: the papers page's layout keys on it (test.css).
  main.dataset.examScreen = screen;
  let deadlineTimer;
  let loadedAudio = "";
  let audioMessage = "";
  // Bringing the recording back after something outside the test stopped it (playListening).
  let resumeTimer;
  let resumeFailures = 0;
  let playingSince = 0;
  let awaitingTap = false;
  let confirmation;
  let lastAudioUpdate = 0;
  let sectionQuestions = [];
  let warningShown;
  let displayedPage;
  let answerSheet;
  // The top of the sheet, while the details are filled in (answer-sheet.js renderSheetHead).
  let sheetHead;
  let pendingSheetQuestion;
  let guideChecked = false;
  let reviewRequest = 0;

  function chinese(tag, className, text) {
    const value = element(tag, className);
    value.lang = "zh-Hans";
    const notes = ["1", "2"].includes(activePaper?.exam.level) && pronunciation?.[text];
    if (notes) {
      value.setAttribute("aria-label", text);
      value.append(...Array.from(text, (character, index) => {
        if (!notes[index]) return character;
        const ruby = element("ruby");
        const label = element("rt", "", notes[index]);
        label.setAttribute("aria-hidden", "true");
        ruby.append(character, label);
        return ruby;
      }));
    } else if (text != null) {
      value.textContent = text;
    }
    return value;
  }

  function folderFor(id) {
    return "hsk" + id[1];
  }

  function paperPath(id) {
    return "papers/" + folderFor(id) + "/" + id;
  }

  function pictureUrl(name) {
    return HSKTest.asset("papers/" + folderFor(name) + "/pictures/" + encodeURIComponent(name));
  }

  function picture(name, description) {
    const value = element("img");
    value.src = pictureUrl(name);
    value.alt = description;
    value.loading = "lazy";
    value.decoding = "async";
    return value;
  }

  /* The pictures for one drawing of a booklet page. A picture fetched ahead (below) goes onto the page
     itself, already decoded, so it shows at once with nothing asked of the network, nor of the
     service worker, which a tablet left idle a while must first wake: asking again for the same file
     could take either. It is moved from the page this one replaces, which goes in the same moment
     (exam-booklet.js), and used once a drawing: a picture printed twice on one page gets a second
     copy. Any other is asked for as the page is drawn, not lazily: the whole page is in view. */
  function bookletPictures() {
    const placed = new Set();
    function ready(url, description) {
      const image = warmed.get(url);
      if (!image?.complete || !image.naturalWidth || placed.has(image)) return null;
      placed.add(image);
      image.alt = description;
      return image;
    }
    return {
      picture(name, description) {
        const value = ready(pictureUrl(name), description);
        if (value) return value;
        const fresh = picture(name, description);
        fresh.loading = "eager";
        return fresh;
      },
      examplePicture(name) {
        const value = ready(exampleUrl(name), "Example picture");
        if (!value) return HSKTest.exampleImage(name);
        value.className = "hsk-pic";
        return value;
      },
    };
  }

  // A worked example's picture, shared by every paper of a level (exam-booklet.js draws them).
  function exampleUrl(name) {
    return HSKTest.asset("assets/examples/" + name);
  }

  /* Pictures fetched before their page is turned to. Each page used to ask for its pictures only as it
     opened, so every turn waited on the network for them; on a tablet, long enough to watch them
     arrive. Now a paper's pictures are fetched while the test is under way: the listening's in the
     five minutes before it starts, along with the answer sheet; then, from whichever page is open,
     the pages after it, nearest first, the pages before it, and the next section's. A few at a time
     and at low priority, so what is on screen gets the connection first. Each is held for the
     sitting and is itself what its page shows (bookletPictures), so a page turned to shows its
     pictures at once. */
  const warmed = new Map();
  let warmQueue = [];
  let warming = 0;
  const warmAtOnce = 4;

  function pumpWarm() {
    while (warming < warmAtOnce && warmQueue.length) {
      const url = warmQueue.shift();
      if (warmed.has(url)) continue;
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = "low";
      image.onload = image.onerror = () => {
        warming--;
        pumpWarm();
      };
      warming++;
      image.src = url;
      warmed.set(url, image);
    }
  }

  // Ahead of whatever is queued already, or after it.
  function warm(urls, { first = false } = {}) {
    const wanted = urls.filter((url) => !warmed.has(url));
    warmQueue = [...new Set(first ? [...wanted, ...warmQueue] : [...warmQueue, ...wanted])];
    pumpWarm();
  }

  function forgetWarm() {
    warmQueue = [];
    warmed.clear();
  }

  // Every picture a page of the booklet prints, as the booklet asks for it (exam-booklet.js).
  function pagePictureUrls(page) {
    const urls = [];
    const add = (name) => {
      if (name) urls.push(pictureUrl(name));
    };
    for (const block of page.blocks ?? []) {
      add(block.figure);
      block.sharedOptions?.forEach((option) => add(option.image));
    }
    for (const question of page.questions) {
      add(question.picture);
      question.options?.forEach((option) => add(option.image));
    }
    page.example?.rows?.forEach((row) => row.image && urls.push(exampleUrl(row.image)));
    page.example?.images?.forEach((image) => urls.push(exampleUrl(image)));
    return urls;
  }

  // From the page at index (-1: before the first), the rest of its section, then the next section.
  function warmFrom(section, index) {
    if (!section || !activePaper) return;
    const pages = section.pages;
    const order = [...pages.slice(index + 1), ...(index > 0 ? pages.slice(0, index).reverse() : [])];
    warm(order.flatMap(pagePictureUrls), { first: true });
    const sections = activePaper.exam.sections;
    const next = sections[sections.indexOf(section) + 1];
    if (next) warm(next.pages.flatMap(pagePictureUrls));
  }

  function audioPath(record) {
    return HSKTest.asset("listening/" + (record.file.includes("/") ? record.file : folderFor(record.id) + "/" + record.file));
  }

  function readSettings() {
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(settingsKey));
    } catch {
      // Defaults below.
    }
    const share = Number(stored?.split);
    // The answer sheet's details for auto-fill; a name typed before there was a sheet carries over.
    const sheet = HSKTest.cleanSheet(stored?.sheet);
    if (!sheet.name && typeof stored?.candidate === "string") sheet.name = stored.candidate.trim().slice(0, 40);
    return {
      pictures: stored?.pictures === "colour" ? "colour" : "print",
      autofill: stored?.autofill === true,
      sheet,
      roll: /^\d{5}$/.test(stored?.roll ?? "") ? stored.roll : "",
      centre: /^\d{3}$/.test(stored?.centre ?? "") ? stored.centre : "",
      level: Number.isInteger(stored?.level) && stored.level >= 1 && stored.level <= 6 ? stored.level : 0,
      // Booklet share of the width, how the mouse wheel acts on the papers, and each paper's zoom.
      // The split is null until the splitter is moved: the papers' shapes set it (autoSplit). The
      // old fixed default, 0.56, was saved with every other setting, so it reads as null too.
      split: Number.isFinite(share) && share >= 0.2 && share <= 0.85 && Math.abs(share - defaultSplit) > 0.001 ? share : null,
      wheel: stored?.wheel === "scroll" ? "scroll" : "zoom",
      zoom: {
        booklet: clampZoom(stored?.zoom?.booklet ?? 1),
        sheet: clampZoom(stored?.zoom?.sheet ?? 1),
        prepare: clampZoom(stored?.zoom?.prepare ?? 1),
      },
    };
  }

  function saveSettings() {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(settings));
    } catch {
      // The choice still applies until the page closes.
    }
  }

  // Print-style pictures and the mouse wheel are chosen in Settings (js/test.js), through this one copy.
  HSKTest.examSetting = (name, value) => {
    settings[name] = value;
    saveSettings();
  };

  function logbookAttempts() {
    try {
      return mockAttempts(HSKTest.logbook?.entries() ?? []);
    } catch {
      return [];
    }
  }

  // A marker in session storage tells a reloaded tab that its test was cut short.
  function markActive() {
    try {
      sessionStorage.setItem(activeKey, attempt.id);
    } catch {
      // Without session storage a reload simply returns to the paper list.
    }
  }

  function clearActive() {
    try {
      sessionStorage.removeItem(activeKey);
    } catch {
      // Nothing to clear.
    }
  }

  function readInterrupted() {
    try {
      let id = sessionStorage.getItem(activeKey);
      const legacy = sessionStorage.getItem(legacyDraftKey);
      if (!id && legacy) id = JSON.parse(legacy)?.id;
      sessionStorage.removeItem(activeKey);
      sessionStorage.removeItem(legacyDraftKey);
      return paperCode.test(id) ? id : "";
    } catch {
      return "";
    }
  }

  function showNotice(message) {
    const notice = find("exam-notice");
    notice.hidden = !message;
    requestAnimationFrame(() => { find("exam-notice-text").textContent = message; });
  }

  function setScreen(name, focus = true) {
    screen = name;
    const sitting = name === "sitting" || name === "prepare";
    main.classList.toggle("exam-focus", sitting);
    // The papers take the whole window: the app's header and its shortcuts step aside.
    document.body.classList.toggle("exam-focus", sitting);
    main.dataset.examScreen = name;
    for (const view of screens) view.hidden = view.dataset.examScreen !== name;
    if (!focus) return;
    main.scrollTop = 0;
    screens.find((view) => view.dataset.examScreen === name).querySelector("h1").focus({ preventScroll: true });
  }

  function confirmAction(title, message, action, dismiss = "Cancel") {
    if (dialog.open) return Promise.resolve(false);
    find("exam-confirm-title").textContent = title;
    find("exam-confirm-text").textContent = message;
    find("exam-confirm-action").textContent = action;
    find("exam-confirm-dismiss").textContent = dismiss;
    dialog.returnValue = "";
    dialog.showModal();
    return new Promise((resolve) => { confirmation = resolve; });
  }

  dialog.addEventListener("close", () => {
    confirmation?.(dialog.returnValue === "confirm");
    confirmation = undefined;
  });

  function loadPaper(record) {
    if (!papers.has(record.id)) {
      if (Number(record.level) <= 2 && !pronunciationRequest) {
        pronunciationRequest = HSKTest.load("assets/pinyin").then((data) => {
          pronunciation = data;
        }).catch(() => {});
      }
      cardsRequest ??= HSKTest.load("assets/sheets").catch((error) => {
        cardsRequest = undefined;
        throw error;
      });
      const request = Promise.all([
        HSKTest.load(paperPath(record.id)),
        cardsRequest,
        Number(record.level) <= 2 && pronunciationRequest,
      ]).then(([paper, cardsByLevel]) => {
        if (paper.id !== record.id || String(paper.level) !== String(record.level)) throw new Error("Paper ID mismatch");
        const cards = cardsByLevel[record.level];
        if (!cards?.length) throw new Error("Original answer sheet is missing");
        return { record, exam: buildExam(paper), key: paper.answers, cards };
      }).catch((error) => {
        papers.delete(record.id);
        throw error;
      });
      papers.set(record.id, request);
    }
    return papers.get(record.id);
  }

  // The preparation sheet uses native touch scrolling so the Start button stays reachable below it.
  const wheelZooms = () => settings.wheel === "zoom";
  const headViewport = find("exam-sheet-head");
  const headViewer = createPaperViewer(headViewport, {
    designWidth: 1114,
    label: "Answer sheet details",
    zoom: settings.zoom.prepare,
    nativeTouch: true,
    wheelZooms,
    onZoom: (value) => {
      settings.zoom.prepare = value;
      saveSettings();
    },
  });
  find("exam-head-title").closest(".exam-pane-heading").append(headViewer.toolbar);

  // The booklet and answer sheet pan and zoom like a PDF viewer, side by side with a splitter.
  const bookletViewer = createPaperViewer(find("exam-page-body"), {
    designWidth: bookletWidth,
    maxFit: bookletMaxFit,
    label: "Question booklet",
    zoom: settings.zoom.booklet,
    wheelZooms,
    onZoom: (value) => {
      settings.zoom.booklet = value;
      saveSettings();
    },
  });
  // The answer sheet covers its pane at 100%: a scan of fixed shape, it is only legible with size.
  const sheetViewer = createPaperViewer(find("exam-answer-sheet"), {
    designWidth: 1114,
    cover: true,
    label: "Answer sheet",
    zoom: settings.zoom.sheet,
    wheelZooms,
    onZoom: (value) => {
      settings.zoom.sheet = value;
      saveSettings();
    },
  });
  const stage = find("exam-stage");
  const splitter = find("exam-splitter");
  // null: worked out from the papers (autoSplit); a number: where the splitter was left.
  let splitShare = settings.split;
  let shownShare = defaultSplit;

  function splitRange() {
    const width = stage.getBoundingClientRect().width;
    if (!width) return { min: 0.25, max: 0.8 };
    return { min: Math.max(0.25, 340 / width), max: Math.min(0.8, 1 - 320 / width) };
  }

  // The answer sheet is a scan of fixed shape, an A4 page, and is only legible with width; the
  // booklet reflows to any width. So the sheet gets the width that fits its page to the pane from
  // top to bottom at 100%, and the booklet takes the rest, keeping at least about a third — and,
  // on a wide screen, no more than it can use: past its largest size its page would only gain
  // margins, so the sheet has that too.
  function autoSplit() {
    const width = stage.getBoundingClientRect().width - 14;
    const viewport = find("exam-answer-sheet");
    const height = viewport.clientHeight;
    if (width <= 0 || !height) return defaultSplit;
    const style = getComputedStyle(viewport);
    const card = activePaper?.cards?.[0];
    const aspect = card?.width ? card.height / card.width : 1534 / 1114;
    const page = (height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 1) / aspect;
    // The viewport's padding and scrollbar gutter, and the pane's borders, come on top of the page.
    const chrome = viewport.offsetWidth - viewport.clientWidth + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 2;
    const booklet = Math.min(1 - (page + chrome) / width, (bookletWidth * bookletMaxFit + chrome) / width);
    return Math.min(0.62, Math.max(0.36, booklet));
  }

  function applySplit(share, save = false) {
    const { min, max } = splitRange();
    const wanted = share == null ? autoSplit() : share;
    shownShare = Math.min(Math.max(wanted, min), Math.max(min, max));
    splitShare = share == null ? null : shownShare;
    stage.style.setProperty("--booklet-fr", (shownShare * 100).toFixed(2) + "fr");
    stage.style.setProperty("--sheet-fr", ((1 - shownShare) * 100).toFixed(2) + "fr");
    const percent = Math.round(shownShare * 100);
    splitter.setAttribute("aria-valuenow", String(percent));
    splitter.setAttribute("aria-valuetext", "Booklet " + percent + "%, answer sheet " + (100 - percent) + "%"
      + (splitShare == null ? ", fitted to the papers" : ""));
    if (save) {
      settings.split = splitShare;
      saveSettings();
    }
  }

  // Library: progress for the chosen level, then its papers grouped by year.

  function levelPapers(level = selectedLevel) {
    return (catalog ?? []).filter((record) => Number(record.level) === level);
  }

  function renderLevels() {
    for (const button of find("exam-levels").children) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.level) === selectedLevel));
    }
  }

  function bestAttempt(attempts) {
    return attempts.reduce((top, attempt) => !top || attempt.scaled.total > top.scaled.total ? attempt : top, null);
  }

  function statusIcon(passed) {
    const icon = element("span", "exam-status-icon", passed ? "✓" : "✕");
    icon.setAttribute("aria-hidden", "true");
    return icon;
  }

  function paperTile(record, attempts) {
    const taken = attempts.filter((attempt) => attempt.paperId === record.id);
    const best = bestAttempt(taken);
    const item = element("li");
    const button = element("button", "exam-paper-tile");
    button.type = "button";
    button.dataset.paper = record.id;
    const status = element("span", "exam-paper-status");
    if (best) {
      status.dataset.status = best.scaled.passed ? "pass" : "below";
      status.append(statusIcon(best.scaled.passed), "Best " + best.scaled.total,
        element("span", "exam-sr-only", " of " + best.scaled.maximum + (best.scaled.passed ? ", passed" : ", below the pass mark")));
      if (taken.length > 1) status.append(element("span", "exam-paper-count", " · " + taken.length + "×"));
    } else {
      status.textContent = "Not taken";
    }
    button.append(element("strong", "exam-paper-code", record.id), status);
    item.append(button);
    return item;
  }

  function renderCatalog() {
    const matches = levelPapers();
    const attempts = logbookAttempts();
    const covered = new Set(attempts.filter((attempt) => attempt.level === selectedLevel).map((attempt) => attempt.paperId));
    find("exam-catalog-title").textContent = "HSK " + selectedLevel + " papers";
    find("exam-catalog-count").textContent = matches.length + (matches.length === 1 ? " paper" : " papers")
      + (covered.size ? " · " + covered.size + " taken" : "");
    find("exam-catalog-status").textContent = matches.length ? "" : "No papers are available for this level.";
    const groups = new Map();
    for (const record of matches) {
      const info = paperInfo(record.id);
      const key = info.sample ? "sample" : String(info.year ?? "Other");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(record);
    }
    const order = [...groups.keys()].sort((a, b) => a === "sample" ? -1 : b === "sample" ? 1 : a.localeCompare(b));
    find("exam-paper-list").replaceChildren(...order.map((key) => {
      const group = element("section", "exam-paper-group");
      const heading = element("h3", "exam-paper-year");
      if (key === "sample") {
        heading.append("Official sample ");
        heading.append(chinese("span", "exam-paper-year-zh", "样卷"));
      } else {
        heading.textContent = key;
      }
      const grid = element("ul", "exam-paper-grid");
      grid.append(...groups.get(key).map((record) => paperTile(record, attempts)));
      group.append(heading, grid);
      return group;
    }));
    renderProgress(find("exam-progress"), { level: selectedLevel, attempts, papers: matches, onPick: openStartDialog });
  }

  // The logbook's analytics live on the You page (navigation.js), which asks for them through
  // HSKTest.showLogbook. The level shown in depth is the one picked in its table, else the
  // level of the latest test, else the level the papers are showing.
  let logbookLevel = 0;
  const youShowing = () => !document.getElementById("v-you")?.classList.contains("hidden");
  function renderLogbookView() {
    const attempts = logbookAttempts();
    const level = logbookLevel || attempts.at(-1)?.level || selectedLevel;
    renderAnalytics(find("exam-analytics"), { level, attempts, catalog: catalog ?? [] });
  }
  HSKTest.showLogbook = async () => {
    if (!catalog) await loadCatalog();
    renderLogbookView();
  };

  function refreshHome() {
    renderLevels();
    if (!catalog) return;
    if (youShowing()) renderLogbookView();
    if (screen === "library") renderCatalog();
  }

  function showHome() {
    refreshHome();
  }

  async function loadCatalog() {
    if (catalogRequest) return catalogRequest;
    find("exam-reload").hidden = true;
    find("exam-catalog-status").textContent = "Loading papers…";
    catalogRequest = (async () => {
      try {
        const { recordings } = await HSKTest.load("listening/manifest");
        catalog = recordings.filter((record) => paperCode.test(record.id)
          && Number(record.level) === Number(record.id[1])
          && [record.id + ".webm", folderFor(record.id) + "/" + record.id + ".webm"].includes(record.file)
          && Number.isFinite(record.duration) && record.duration > 0)
          .sort((a, b) => a.id.localeCompare(b.id));
        if (!catalog.length) throw new Error("No papers found");
        refreshHome();
      } catch {
        catalog = undefined;
        find("exam-catalog-status").textContent = "The paper library could not be loaded.";
        find("exam-reload").hidden = false;
      } finally {
        catalogRequest = undefined;
      }
    })();
    return catalogRequest;
  }

  function checkGuide() {
    if (guideChecked) return;
    guideChecked = true;
    // The guide is a local-only source (sources/tests/, never published): linked only where it is there.
    const guide = find("exam-guide");
    const url = HSKTest.asset("sources/HSK.pdf");
    HSKTest.hasPdf(url).then((available) => {
      guide.href = url + "#page=5";
      guide.hidden = !available;
    });
  }

  // Start dialog: what the paper holds and how the sitting runs.

  function fact(label, value) {
    const row = element("div");
    row.append(element("dt", "", label), element("dd", "", value));
    return row;
  }

  function renderStartFacts(record, exam) {
    const format = EXAM_FORMAT[record.level];
    const counts = Object.fromEntries((exam?.sections ?? []).map((section) => [section.id, section.questionCount]));
    const questions = (id) => counts[id] ? " · " + counts[id] + " questions" : "";
    // The official timings, as printed on the cover; the listening clock follows the recording itself.
    const total = 5 + format.listening + format.transfer + format.reading + format.writing;
    const rows = [
      fact("Total time", "About " + total + " min"),
      fact("Candidate details", "5 min"),
      fact("Listening", "About " + format.listening + " min" + questions("listening")),
      fact("Answer transfer", format.transfer + " min"),
      fact("Reading", format.reading + " min" + questions("reading")),
    ];
    if (format.writing) rows.push(fact("Writing", format.writing + " min" + questions("writing")));
    find("exam-start-facts").replaceChildren(...rows);
  }

  function openStartDialog(record) {
    if (!record || startDialog.open || dialog.open || attempt) return;
    pendingRecord = record;
    startPaper = undefined;
    const info = paperInfo(record.id);
    find("exam-start-level").textContent = "HSK " + record.level + " · "
      + (info.sample ? "Official sample paper" : "Past paper from " + info.year);
    find("exam-start-title").textContent = record.id;
    renderStartFacts(record);
    const taken = logbookAttempts().filter((entry) => entry.paperId === record.id);
    const history = find("exam-start-history");
    if (taken.length) {
      const best = bestAttempt(taken);
      history.replaceChildren(statusIcon(best.scaled.passed),
        "Best " + best.scaled.total + " / " + best.scaled.maximum + (best.scaled.passed ? " (pass)" : " (below the pass mark)")
        + " · taken " + taken.length + (taken.length === 1 ? " time" : " times") + ", last on " + dateFormat.format(taken.at(-1).completedAt));
      history.dataset.status = best.scaled.passed ? "pass" : "below";
    } else {
      history.textContent = "You haven’t taken this paper yet.";
      delete history.dataset.status;
    }
    paintAutofillNote(find("exam-start-autofill"));
    find("exam-start").disabled = true;
    find("exam-start-status").textContent = "Loading the paper…";
    startDialog.returnValue = "";
    startDialog.showModal();
    loadPaper(record).then((paper) => {
      if (pendingRecord !== record) return;
      startPaper = paper;
      renderStartFacts(record, paper.exam);
      find("exam-start-status").textContent = "";
      find("exam-start").disabled = false;
    }).catch(() => {
      if (pendingRecord !== record) return;
      find("exam-start-status").textContent = "This paper could not be loaded. Close this and choose it again to retry.";
    });
  }

  startDialog.addEventListener("close", () => {
    const paper = startPaper;
    pendingRecord = undefined;
    startPaper = undefined;
    if (startDialog.returnValue === "start" && paper && !attempt) beginPrepare(paper);
    else if (startDialog.returnValue === "settings") HSKTest.openAutofill();
  });

  // Sitting the test: five minutes for candidate details, then the timed sections.

  function activeSection() {
    const id = attempt.phase === "transfer" ? "listening"
      : attempt.phase === "summary-read" ? "writing" : attempt.phase;
    return activePaper.exam.sections.find((section) => section.id === id);
  }

  function canAnswer() {
    return attempt.phase !== "summary-read";
  }

  function readingWindow() {
    return EXAM_FORMAT[activePaper.exam.level].summaryRead ?? 0;
  }

  function hasResponse(value) {
    return typeof value === "string" && value.trim() !== "";
  }

  function phasePlan() {
    const plan = ["listening", "transfer", "reading"];
    if (readingWindow()) plan.push("summary-read");
    if (activePaper.exam.sections.some((section) => section.id === "writing")) plan.push("writing");
    return plan;
  }

  function setClock(target, seconds) {
    const value = Math.max(0, Math.ceil(seconds));
    const time = [Math.floor(value / 60), value % 60].map((part) => String(part).padStart(2, "0")).join(":");
    if (target.value !== time) target.value = time;
    target.dataset.urgent = String(value <= 60);
    return value;
  }

  function displayClock(seconds) {
    const value = setClock(find("exam-clock"), seconds);
    const proctored = attempt.phase === "reading" || attempt.phase === "writing";
    const warning = value > 0 && value <= 60 ? 60 : proctored && value > 60 && value <= 300 ? 300 : undefined;
    if (warning && warning !== warningShown) {
      warningShown = warning;
      const remaining = warning === 300 ? "Five minutes or less remain" : value + " seconds remain";
      find("exam-time-status").textContent = remaining + " in " + phaseNames[attempt.phase].toLowerCase() + ".";
    }
  }

  // The recording's state sits in the header, beside its volume: said aloud always, shown only when
  // there is something to know (loading, buffering, interrupted, waiting for a tap), not while it
  // simply plays.
  const playingMessage = "Listening audio is playing.";
  function refreshAudioBanner() {
    if (screen !== "sitting" || attempt?.phase !== "listening") return;
    const line = find("exam-phase-instruction");
    line.textContent = audioMessage || "The listening recording plays once.";
    line.dataset.quiet = String(!audioMessage || audioMessage === playingMessage);
  }

  function rememberAudioPosition() {
    if (attempt?.phase !== "listening" || loadedAudio !== attempt.id) return;
    if (audio.currentTime > 0) attempt.audioTime = audio.currentTime;
  }

  function loadListening() {
    const id = activePaper.record.id;
    if (loadedAudio === id && !audio.error) return false;
    loadedAudio = id;
    audio.preload = "auto";
    audio.src = audioPath(activePaper.record);
    audio.load();
    return true;
  }

  function resetAudio() {
    clearTimeout(resumeTimer);
    resumeFailures = 0;
    awaitingTap = false;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    loadedAudio = "";
    audioMessage = "";
  }

  // The recording plays once, straight through, as in the exam room: nothing on the screen pauses or
  // resumes it. When something outside the test stops it (the browser, the device, a call, a lost
  // connection, the app sent to the background), it carries on from where it stopped by itself:
  // at once, when the page is back in view, or, while it keeps failing, after a wait that grows. A
  // browser that will only play after a tap gets the next tap (or key) anywhere on the test.
  function playListening() {
    clearTimeout(resumeTimer);
    if (screen !== "sitting" || attempt?.phase !== "listening") return;
    awaitingTap = false;
    const id = attempt.id;
    const offset = attempt.audioTime;
    // After a playback error the recording reloads and continues where it stopped.
    if (loadListening() && offset > 0) {
      audio.addEventListener("loadedmetadata", () => {
        if (loadedAudio === id && attempt?.id === id && attempt.phase === "listening") {
          audio.currentTime = Math.min(offset, Math.max(0, audio.duration - 0.05));
        }
      }, { once: true });
    }
    audioMessage = "Loading listening audio…";
    refreshAudioBanner();
    audio.play().catch((error) => {
      // An AbortError is a play cut short by a reload or a pause, which says what happens next itself.
      if (error?.name !== "NotAllowedError" || screen !== "sitting" || attempt?.id !== id
        || attempt.phase !== "listening" || !audio.paused) return;
      awaitingTap = true;
      audioMessage = attempt.audioTime > 0 ? "The recording stopped. Tap anywhere on the test to carry on."
        : "Tap anywhere on the test to start the recording.";
      refreshAudioBanner();
    });
  }

  function resumeListening() {
    clearTimeout(resumeTimer);
    if (screen !== "sitting" || attempt?.phase !== "listening" || awaitingTap || document.hidden
      || !audio.paused && !audio.error) return;
    const wait = resumeFailures ? Math.min(30_000, 1000 * 2 ** (resumeFailures - 1)) : 0;
    resumeTimer = setTimeout(playListening, wait);
  }

  function phaseInstruction() {
    if (attempt.phase === "transfer") return "Finish marking your listening answers on the answer sheet before reading begins.";
    if (attempt.phase === "summary-read") return "Read the article. It is collected when you start writing or time runs out, and the answer sheet opens then.";
    if (attempt.phase === "writing" && readingWindow()) return "Write your summary from memory.";
    return "";
  }

  // The sheet shows what is marked on it and nothing more: as on paper, no count of the marks made,
  // no flags and no way from a question to its answer — the candidate keeps track themself.
  function refreshPaperState() {
    answerSheet?.update({ answers: attempt.answers, writingParts: attempt.writingParts });
  }

  function setPaperView(view) {
    find("exam-stage").dataset.view = view;
    find("exam-show-booklet").setAttribute("aria-pressed", String(view === "booklet"));
    find("exam-show-sheet").setAttribute("aria-pressed", String(view === "sheet"));
  }

  // A phone shows the sheet behind its tab: a row asked for while the booklet is showing waits for it.
  function revealAnswer(number) {
    if (mobileExam.matches && find("exam-stage").dataset.view !== "sheet") {
      pendingSheetQuestion = number;
      return;
    }
    pendingSheetQuestion = undefined;
    answerSheet?.reveal(number);
  }

  // Opens the booklet at the page a question is on. The question is kept only to know that page again:
  // answer transfer reopens the listening section where it was left. Nothing on the page is marked as current.
  function showQuestion(number, { reveal = false } = {}) {
    const entry = sectionQuestions.find(({ question }) => question.n === number);
    if (!entry) return;
    const { page, pageIndex } = entry;
    attempt.question = number;
    if (page !== displayedPage) {
      const section = activeSection();
      const summaryRead = attempt.phase === "summary-read";
      const fromMemory = attempt.phase === "writing" && Boolean(readingWindow());
      displayedPage = page;
      renderBookletPage(bookletViewer.surface, {
        paper: activePaper.exam,
        section,
        page,
        summaryRead,
        fromMemory,
        chinese,
        ...bookletPictures(),
      });
      bookletViewer.top();
      warmFrom(section, pageIndex);
      find("exam-paper-range").textContent = summaryRead ? "Source article"
        : (page.first === page.last ? "Question " + page.first : "Questions " + page.first + "–" + page.last);
      find("exam-page-count").value = "Page " + page.printed + " of " + activePaper.exam.pageCount;
      find("exam-prev").disabled = pageIndex === 0;
      find("exam-next").disabled = pageIndex === section.pages.length - 1;
    }
    if (reveal) revealAnswer(number);
  }

  // Turning the booklet's page leaves the answer sheet where it lies, as turning a printed booklet
  // does: it used to scroll the sheet to the new page's first question each time.
  function turnPage(direction) {
    const section = activeSection();
    const index = section.pages.indexOf(displayedPage);
    const page = section.pages[index + direction];
    if (page) showQuestion(page.first);
  }

  function renderSitting(focus = true) {
    const section = activeSection();
    sectionQuestions = section.pages.flatMap((page, pageIndex) => page.questions.map((question) => ({ page, pageIndex, question })));
    displayedPage = undefined;
    pendingSheetQuestion = undefined;
    find("exam-sitting-title").textContent = phaseNames[attempt.phase];
    // A two-word name ("Answer transfer") takes two lines in a phone's header, in place of the paper's code.
    find("exam-sitting-title").parentElement.dataset.long = String(phaseNames[attempt.phase].length > 10);
    find("exam-sitting-id").textContent = "HSK " + activePaper.exam.level + " · " + attempt.id;
    warningShown = undefined;
    find("exam-time-status").textContent = "";
    const listening = attempt.phase === "listening";
    find("exam-timer-label").textContent = listening ? "Audio remaining" : "Time left";
    find("exam-volume").hidden = !listening;
    // An <svg> has no hidden property: the attribute is set itself.
    find("exam-audio-icon").toggleAttribute("hidden", !listening);
    const instruction = listening ? audioMessage || "The listening recording plays once." : phaseInstruction();
    const line = find("exam-phase-instruction");
    line.textContent = instruction;
    line.dataset.quiet = String(listening);
    find("exam-header-status").hidden = !listening && !instruction;
    const editable = canAnswer();
    find("exam-paper-tabs").hidden = !editable;
    find("exam-sheet-panel").hidden = !editable;
    find("exam-pagination").hidden = !editable;
    stage.dataset.summary = String(!editable);
    splitter.hidden = !editable;
    setPaperView("booklet");
    find("exam-finish").textContent = listening ? "End listening"
      : attempt.phase === "transfer" ? "Start reading"
      : attempt.phase === "summary-read" ? "Start writing"
      : section.id === activePaper.exam.sections.at(-1).id ? "Hand in test" : "Finish section";
    const sheet = find("exam-answer-sheet");
    const tools = find("exam-sheet-tools");
    // Which of the sheet's rows this section uses, as the invigilator would say: fixed, not a tally.
    find("exam-sheet-range").textContent = section.first === section.last ? "Question " + section.first
      : "Questions " + section.first + "–" + section.last;
    if (editable) {
      answerSheet = renderAnswerSheet(sheetViewer.surface, {
        scroller: sheet,
        tools,
        cards: activePaper.cards,
        level: activePaper.exam.level,
        sections: activePaper.exam.sections,
        section,
        answers: attempt.answers,
        writingParts: attempt.writingParts,
        details: attempt.sheet,
        onAnswer: recordResponse,
      });
    } else {
      sheetViewer.surface.replaceChildren();
      tools.replaceChildren();
      answerSheet = undefined;
    }
    sheetViewer.top();

    // Answer transfer keeps the place in the listening section; other sections open at their start.
    const saved = sectionQuestions.find(({ question }) => question.n === attempt.question);
    setScreen("sitting", focus);
    applySplit(splitShare);
    showQuestion((saved ?? sectionQuestions[0]).question.n, { reveal: Boolean(saved) });
    refreshAudioBanner();
  }

  // The details on the answer sheet belong to this test; the name goes on the booklet's cover too.
  function updateSheet(values) {
    if (!attempt) return;
    attempt.sheet = values;
    const line = find("exam-cover-page").querySelector(".hsk-cover-candidate dd");
    if (line) line.textContent = values.name || "　";
    // A code written on the sheet shows its country in the list beside it.
    HSKTest.showNationality(find("exam-nation-pick"), values.nationality);
    paintDetails();
  }

  // The top of the answer sheet is filled in before the recording starts, as the invigilator sees to in
  // the exam room: every detail, and the admission ticket's two numbers copied as they are printed. The
  // test waits for it, past the five minutes if it must. Each detail: its field, its name, when it's in.
  const SHEET_DETAILS = [
    ["name", "your name", (value) => value !== ""],
    ["roll", "candidate number", (value) => /^\d{5}$/.test(value)],
    ["age", "age", (value) => /^\d{2}$/.test(value)],
    ["nationality", "nationality code", (value) => /^\d{3}$/.test(value)],
    ["gender", "gender", (value) => value !== ""],
    ["centre", "test centre", (value) => /^\d{3}$/.test(value)],
    ["heritage", "Chinese heritage", (value) => value !== ""],
    ["study", "time learning Chinese", (value) => value !== ""],
  ];
  function sheetGaps() {
    const sheet = attempt?.sheet ?? {};
    const ticket = attempt?.ticket;
    const missing = [];
    const wrong = [];
    for (const [field, , filled] of SHEET_DETAILS) {
      const value = String(sheet[field] ?? "").trim();
      if (!filled(value)) missing.push(field);
      else if (ticket && field in ticket && value !== ticket[field]) wrong.push(field);
    }
    return { missing, wrong, done: !missing.length && !wrong.length };
  }

  const listOf = (words) => words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words.at(-1);

  // Says what the sheet still wants, under the start, as it is filled in; and once the start has been
  // asked for too soon, or the time is up, rings each detail still wanted on the sheet itself.
  function paintDetails() {
    if (attempt?.phase !== "prepare") return;
    const { missing, wrong, done } = sheetGaps();
    const timeUp = attempt.deadline <= Date.now();
    const ring = attempt.checked || timeUp;
    const named = (fields) => listOf(fields.map((field) => SHEET_DETAILS.find(([name]) => name === field)[1]));
    let text;
    if (done) {
      text = timeUp ? "Time is up. Start listening." : "Ready. Start now or wait for the timer.";
    } else if (!ring) {
      text = "Complete your details to start.";
    } else {
      const parts = [];
      if (missing.length) parts.push("Still to fill in: " + named(missing) + ".");
      if (wrong.length) parts.push("Your " + named(wrong) + (wrong.length > 1 ? " don’t" : " doesn’t") + " match your admission ticket.");
      text = (timeUp ? "Time is up. " : "") + parts.join(" ");
    }
    const status = find("exam-prepare-status");
    if (status.textContent !== text) status.textContent = text;
    status.toggleAttribute("data-wanted", ring && !done);
    find("exam-begin").setAttribute("aria-disabled", String(!done));
    const head = find("exam-sheet-head");
    for (const [field] of SHEET_DETAILS) {
      const box = head.querySelector(`.hsk-sheet-box[data-field="${field}"]`);
      box?.toggleAttribute("data-missing", ring && (missing.includes(field) || wrong.includes(field)));
    }
    head.querySelector(".hsk-sheet-write")?.setAttribute("aria-invalid", String(ring && missing.includes("name")));
  }

  // Start listening now: at once if the details are in; if not, the sheet shows what is still wanted and
  // the first of it, in the sheet's own order, is taken up.
  function requestStart() {
    if (attempt?.phase !== "prepare") return;
    if (sheetGaps().done) {
      startListening();
      return;
    }
    attempt.checked = true;
    paintDetails();
    const box = find("exam-sheet-head").querySelector("[data-missing]");
    if (!box) return;
    const control = [...box.querySelectorAll(".hsk-sheet-write, .hsk-sheet-cell")].find((input) => !input.value)
      ?? box.querySelector("input");
    control?.focus({ preventScroll: true });
    (control ?? box).scrollIntoView({
      block: "nearest", inline: "nearest",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  // What the sheet starts with: the profile's name, and with auto-fill on everything else entered once in
  // Settings, the ticket's numbers included. Off, the rest is left for you to fill in, as in the exam room.
  function startingSheet(ticket, level) {
    const own = HSKTest.profileName();
    if (!settings.autofill) return { ...HSKTest.cleanSheet({}), name: own };
    const saved = HSKTest.cleanSheet(settings.sheet);
    const pad = (value, length) => /^\d+$/.test(value) ? value.padStart(length, "0") : value;
    return {
      ...saved,
      name: saved.name || own,
      age: pad(saved.age, 2),
      nationality: pad(saved.nationality, 3),
      roll: ticket.roll,
      centre: ticket.centre,
      // Auto-fill keeps the time in months; each level's sheet has its own spans for it.
      study: HSKTest.studyBubble(level, saved.months),
    };
  }

  function paintAutofillNote(target, { prepare = false } = {}) {
    if (settings.autofill) {
      target.textContent = prepare
        ? "Auto-fill is on. Edits apply only to this test."
        : "Your details go on the answer sheet for you: auto-fill is on in Settings › Mock tests.";
      return;
    }
    target.replaceChildren(prepare
      ? "Set up auto-fill in Settings › Mock tests."
      : "You’ll fill in your details at the top of the answer sheet, as in the exam room; the test starts once they’re all in. To skip that, ");
    if (!prepare) {
      const link = element("button", "exam-link", "turn on auto-fill");
      link.value = "settings";
      target.append(link, " in Settings › Mock tests and enter them once.");
    }
  }

  function beginPrepare(paper) {
    activePaper = paper;
    result = null;
    const id = paper.record.id;
    const format = EXAM_FORMAT[paper.exam.level];
    attempt = {
      key: id + "-" + Date.now().toString(36),
      id,
      phase: "prepare",
      deadline: Date.now() + prepareSeconds * 1000,
      startedAt: null,
      audioTime: 0,
      answers: {},
    };
    markActive();
    showNotice("");
    resetAudio();
    loadListening();
    // The listening's pictures and the answer sheet, fetched in the five minutes before they're wanted.
    forgetWarm();
    warm(paper.cards.map((card) => HSKTest.asset("assets/") + card.image));
    warmFrom(paper.exam.sections[0], -1);
    const ticket = HSKTest.ticket();
    attempt.ticket = ticket;
    attempt.sheet = startingSheet(ticket, paper.exam.level);
    renderCoverPage(find("exam-cover-page"), { paper: paper.exam, notes: coverNotes(paper.exam, format), candidate: attempt.sheet.name });
    sheetHead = HSKTest.renderSheetHead(headViewer.surface, {
      card: paper.cards[0], level: paper.exam.level, values: attempt.sheet, onChange: updateSheet,
    });
    const countryPick = find("exam-nation-pick");
    countryPick.value = "";
    HSKTest.fillNationalities(countryPick, () => attempt?.phase === "prepare" ? attempt.sheet.nationality : "").catch(() => {});
    find("exam-ticket-roll").textContent = ticket.roll;
    find("exam-ticket-centre").textContent = ticket.centre;
    paintAutofillNote(find("exam-autofill-note"), { prepare: true });
    find("exam-prepare-id").textContent = "HSK " + paper.exam.level + " · " + id;
    find("exam-rule-transfer").textContent = "Finish marking within " + format.transfer + " minutes after listening.";
    find("exam-prepare-status").textContent = "";
    find("exam-prepare-label").textContent = "Listening in";
    paintDetails();
    setScreen("prepare");
    headViewer.layout();
    headViewer.top();
    headViewport.scrollLeft = 0;
    find("exam-cover-page").scrollTop = 0;
    startClock();
  }

  function startListening() {
    if (attempt?.phase !== "prepare") return;
    attempt.phase = "listening";
    attempt.deadline = null;
    attempt.startedAt = Date.now();
    audioMessage = "";
    resumeFailures = 0;
    renderSitting();
    startClock();
    playListening();
  }

  function cancelTest() {
    if (!attempt) return;
    const id = attempt.id;
    clearInterval(deadlineTimer);
    attempt = null;
    forgetWarm();
    resetAudio();
    clearActive();
    if (dialog.open) dialog.close();
    setScreen("library");
    showHome();
    showNotice("The " + id + " test was cancelled. Nothing was saved.");
  }

  async function requestCancel() {
    const phase = attempt?.phase;
    if (!phase) return;
    if (await confirmAction("Cancel this test?", "Your answers will be discarded and nothing is saved to your logbook. You can start the paper again at any time.",
      "Cancel test", "Keep going") && attempt?.phase === phase) cancelTest();
  }

  function nextPhase(timestamp = Date.now()) {
    if (dialog.open) dialog.close();
    const plan = phasePlan();
    const previous = attempt.phase;
    const next = plan[plan.indexOf(previous) + 1];
    if (!next) {
      submitAttempt();
      return;
    }
    if (previous === "listening") {
      rememberAudioPosition();
      clearTimeout(resumeTimer);
      awaitingTap = false;
      audio.pause();
    }
    const format = EXAM_FORMAT[activePaper.exam.level];
    const minutes = next === "summary-read" ? readingWindow()
      : next === "writing" ? format.writing - readingWindow() : format[next];
    attempt.phase = next;
    attempt.deadline = timestamp + minutes * 60_000;
    if (next !== "transfer") delete attempt.question;
    renderSitting();
  }

  function tick() {
    if (!attempt) return;
    let now = Date.now();
    if (attempt.phase === "prepare") {
      if (attempt.deadline > now) setClock(find("exam-prepare-clock"), (attempt.deadline - now) / 1000);
      else if (attempt.timeUp) return;
      else if (sheetGaps().done) startListening();
      else {
        // The time is up with the details not yet in. The recording waits for them, and then for the
        // start to be pressed: starting by itself the moment the last one went in would start it on the
        // first letter of a name.
        attempt.timeUp = true;
        setClock(find("exam-prepare-clock"), 0);
        find("exam-prepare-label").textContent = "Time is up";
        paintDetails();
      }
      return;
    }
    if (screen !== "sitting") return;
    while (screen === "sitting" && attempt?.deadline && attempt.deadline <= now) {
      nextPhase(attempt.deadline);
      now = Date.now();
    }
    if (screen !== "sitting" || !attempt) return;
    if (attempt.phase === "listening") {
      const duration = Number.isFinite(audio.duration) && loadedAudio === attempt.id
        ? audio.duration : activePaper.record.duration;
      const position = loadedAudio === attempt.id && audio.currentTime > 0 ? audio.currentTime : attempt.audioTime;
      displayClock(duration - position);
    } else {
      displayClock((attempt.deadline - now) / 1000);
    }
  }

  function startClock() {
    clearInterval(deadlineTimer);
    tick();
    if (screen === "sitting" || screen === "prepare") deadlineTimer = setInterval(tick, 250);
  }

  function recordResponse(number, value, writingParts) {
    if (screen !== "sitting" || !attempt || !canAnswer()
      || !sectionQuestions.some(({ question }) => question.n === number)) return;
    if (attempt.deadline && attempt.deadline <= Date.now()) {
      tick();
      return;
    }
    if (value) attempt.answers[number] = value;
    else delete attempt.answers[number];
    if (writingParts) {
      attempt.writingParts ??= {};
      attempt.writingParts[number] = writingParts;
    }
    refreshPaperState();
  }

  // Results: scored like the official score report and saved to the logbook straight away.

  async function submitAttempt() {
    clearInterval(deadlineTimer);
    const finished = attempt;
    const paper = activePaper;
    attempt = null;
    resetAudio();
    clearActive();
    const completedAt = Date.now();
    const responses = Object.fromEntries(Object.entries(finished.answers)
      .filter(([, value]) => hasResponse(value)).map(([number, value]) => [number, value.slice(0, 5000)]));
    const score = scoreExam(paper.exam, responses, paper.key);
    const level = Number(paper.exam.level);
    const duration = finished.startedAt ? Math.round((completedAt - finished.startedAt) / 1000) : undefined;
    const current = {
      paper, responses, score, duration, completedAt,
      sections: score.sections,
      parts: score.parts,
      correct: score.correct,
      total: score.total,
      scaled: scaledScore(level, score.sections),
      saved: "saving",
      entryId: "",
    };
    result = current;
    showResults();
    try {
      if (!HSKTest.logbook) throw new Error("Logbook unavailable");
      current.entryId = await HSKTest.logbook.recordMockResult({
        id: finished.key,
        paperId: paper.exam.id,
        level,
        correct: score.correct,
        total: score.total,
        sections: score.sections,
        parts: score.parts,
        duration,
        completedAt,
        responses,
        missed: missedQuestions(paper.exam, score),
      });
      current.saved = "saved";
    } catch {
      current.saved = "failed";
    }
    if (result !== current) return;
    renderSaveState();
    // The report gets its own address, the one the logbook links to.
    if (current.saved === "saved" && screen === "results") location.hash = "#" + reviewPrefix + current.entryId;
  }

  // Wrong and blank questions by section, for the logbook's summary of where marks were lost.
  function missedQuestions(exam, score) {
    const missed = {};
    for (const section of exam.sections) {
      missed[section.id] = [];
      for (let number = section.first; number <= section.last; number++) {
        const status = score.items[number]?.status;
        if (status === "incorrect" || status === "unanswered") missed[section.id].push(number);
      }
    }
    return missed;
  }

  function renderSaveState() {
    const state = find("exam-save-state");
    state.dataset.state = result.saved;
    state.textContent = result.saved === "saved" ? "Saved to your logbook."
      : result.saved === "saving" ? "Saving to your logbook…"
      : result.saved === "stored" ? ""
      : "This result couldn’t be saved to your logbook. Your score is shown below.";
    find("exam-notes").disabled = !result.entryId;
  }

  function sectionBar(fraction) {
    const bar = element("span", "progress-bar");
    const fill = element("span", "progress-bar-fill");
    fill.style.width = Math.max(0, Math.min(1, fraction ?? 0)) * 100 + "%";
    bar.append(fill);
    bar.setAttribute("aria-hidden", "true");
    return bar;
  }

  function renderReport() {
    const { scaled, duration, paper } = result;
    const total = element("article", "exam-report-total");
    const value = element("p", "exam-report-value");
    value.append(element("strong", "", String(scaled.total)), element("span", "", "/ " + scaled.maximum));
    const status = element("p", "progress-status");
    status.dataset.status = scaled.passed ? "pass" : "below";
    status.append(statusIcon(scaled.passed), scaled.passed ? "Pass" : "Below the pass mark");
    const details = ["Pass mark " + scaled.pass, result.correct + " of " + result.total + " marked questions correct"];
    if (duration) details.push(formatDuration(duration));
    const heading = element("h2", "", "Total score ");
    heading.append(chinese("span", "exam-report-zh", "总分"));
    total.append(heading, value, status, element("p", "exam-report-detail", details.join(" · ")));
    if (scaled.estimated) total.append(element("p", "exam-report-detail", "Includes an estimated writing score."));

    const list = element("ul", "exam-report-sections");
    list.setAttribute("aria-label", "Section scores out of 100");
    for (const section of result.sections) {
      const meta = paper.exam.sections.find((item) => item.id === section.id);
      const sectionScore = scaled.sections[section.id];
      const item = element("li");
      const name = element("span", "exam-report-name", (meta?.title ?? section.id) + " ");
      name.append(chinese("span", "exam-report-zh", meta?.titleZh ?? ""));
      const figure = element("span", "exam-report-score");
      figure.append(element("strong", "", sectionScore === null ? "—" : String(sectionScore)), element("span", "", "/ 100"));
      const count = section.total
        ? section.correct + " of " + section.total + " correct" + (section.manual ? " · " + section.manual + " for self-review" : "")
        : section.manual + (section.manual === 1 ? " open task" : " open tasks") + " for self-review";
      item.append(name, figure, sectionBar(sectionScore === null ? 0 : sectionScore / 100), element("span", "exam-report-count", count));
      list.append(item);
    }
    find("exam-report").replaceChildren(total, list);
  }

  function scoreNote() {
    const writing = result.sections.find((section) => section.id === "writing");
    if (writing?.manual && !writing.total) {
      return "The writing task has no answer key, so the total estimates writing from your listening and reading average. "
        + "Compare your writing with the source in the review below.";
    }
    if (writing?.manual) {
      return "Writing is scored on the " + writing.total + " questions with an answer key. The " + writing.manual
        + (writing.manual === 1 ? " open task is" : " open tasks are") + " for self-review below.";
    }
    return "Each section is scored out of 100, as on the official score report.";
  }

  function showResults() {
    const { paper, completedAt } = result;
    const info = paperInfo(paper.exam.id);
    find("exam-result-paper").textContent = "HSK " + paper.exam.level + " · " + paper.exam.id
      + (info.sample ? " · official sample" : "") + " · " + dateFormat.format(completedAt);
    renderReport();
    find("exam-score-note").textContent = scoreNote();
    find("exam-part-table").replaceChildren(partResults(result.parts, result.score ? partQuestions : null));
    find("exam-part-hint").hidden = !result.score;
    renderSaveState();
    find("exam-review-filter").value = "attention";
    find("exam-review-filter").disabled = !result.score;
    renderReview();
    setScreen("results");
  }

  // Review: where each mark was lost and why, question by question.

  const reviewStatus = {
    correct: { icon: "✓", label: "Correct" },
    incorrect: { icon: "✕", label: "Wrong answer" },
    unanswered: { icon: "–", label: "Left blank" },
    manual: { icon: "✎", label: "Self-review" },
    unkeyed: { icon: "?", label: "No answer key" },
  };
  const reviewFilters = {
    attention: (status) => status !== "correct",
    all: () => true,
    correct: (status) => status === "correct",
  };
  const truthValues = {
    "√": "√", "✓": "√", "✔": "√", T: "√", TRUE: "√", "对": "√",
    "×": "×", "✗": "×", "✘": "×", X: "×", F: "×", FALSE: "×", "错": "×",
  };
  const gapPattern = /（[\s　]*）|\([\s　]*\)/u;

  function choiceValue(question, value) {
    const text = String(value ?? "").normalize("NFKC").trim().toUpperCase();
    if (question.kind === "tf") return truthValues[text] ?? "";
    return text.replace(/[^A-F]/g, "");
  }

  function keyValues(expected) {
    return String(expected ?? "").split(/[/／]/).map((value) => value.trim()).filter(Boolean);
  }

  function optionWords(option) {
    if (!option || option.image) return "";
    return option.label ?? (option.text && option.text !== option.value ? option.text : "");
  }

  function quote(text) {
    return chinese("span", "review-quote", "「" + text + "」");
  }

  // "C 「睡觉」", "picture C" or "✓ true", as nodes for a sentence.
  function choiceName(question, value) {
    if (question.kind === "tf") return [value === "√" ? "✓ (true)" : "✕ (false)"];
    const words = optionWords(question.options?.find((option) => option.value === value));
    return words ? [value + " ", quote(words)] : [value];
  }

  function fillGap(text, word) {
    return gapPattern.test(text) ? text.replace(gapPattern, "（" + word + "）") : text;
  }

  function questionPlaces(exam) {
    const places = new Map();
    for (const section of exam.sections) {
      for (const page of section.pages) {
        for (const question of page.questions) {
          const part = exam.parts.find((item) => question.n >= item.first && question.n <= item.last);
          places.set(question.n, { section, page, part, question });
        }
      }
    }
    return places;
  }

  function renderPassage(block, numbers) {
    if (!block?.passage && !block?.figure) return null;
    const passage = element("section", "exam-passage review-passage");
    const label = block.from === block.to ? "Text for question " + block.from : "Text for questions " + block.from + "–" + block.to;
    passage.setAttribute("aria-label", label);
    passage.append(element("h5", "", label));
    if (block.figure) passage.append(picture(block.figure, "Illustration for the text"));
    if (block.passage) {
      const text = chinese("p", "exam-passage-text");
      if (block.passageParts) {
        for (const part of block.passageParts) {
          if (typeof part === "string") text.append(part);
          else text.append(element(numbers.has(part.question) ? "mark" : "span", "exam-passage-gap", "（" + part.question + "）"));
        }
      } else {
        text.textContent = block.passage;
      }
      passage.append(text);
    }
    return passage;
  }

  // Each option, with "Your answer" and "Answer key" written on it, not shown by colour alone.
  function choiceList(question, chosen, accepted, onlyMarked) {
    const list = element("ul", "review-options");
    if (question.options.some((option) => option.image)) list.classList.add("review-options-pictures");
    for (const option of question.options) {
      const isChosen = chosen === option.value;
      const isKey = accepted.has(option.value);
      if (onlyMarked && !isChosen && !isKey) continue;
      const item = element("li", "review-option");
      if (isKey) item.dataset.key = "true";
      if (isChosen) item.dataset.chosen = isKey ? "right" : "wrong";
      const mark = option.value === "√" ? "✓" : option.value === "×" ? "✕" : option.value;
      item.append(element("span", "exam-choice-letter", mark));
      if (option.image) item.append(picture(option.image, "Picture " + option.value));
      const words = optionWords(option);
      if (words) item.append(question.kind === "tf" ? element("span", "review-option-text", words) : chinese("span", "review-option-text", words));
      const tags = element("span", "review-tags");
      if (isChosen) tags.append(element("span", "review-tag", isKey ? "✓ Your answer" : "✕ Your answer"));
      if (isKey && !isChosen) tags.append(element("span", "review-tag", "Answer key"));
      if (tags.childElementCount) item.append(tags);
      list.append(item);
    }
    return list;
  }

  function compareList(rows) {
    const list = element("dl", "review-compare");
    for (const [label, text, kind] of rows) {
      const value = chinese("dd", "", text);
      if (kind) value.dataset.kind = kind;
      list.append(element("dt", "", label), value);
    }
    return list;
  }

  function choiceReason(task, question, accepted) {
    const values = [...accepted];
    const key = values.flatMap((value, index) => index ? [" or ", ...choiceName(question, value)] : choiceName(question, value));
    const truth = values[0] === "√";
    switch (task) {
      case "listenPictureJudge":
        return [truth ? "The recording describes this picture, so the answer is ✓." : "The recording doesn’t describe this picture, so the answer is ✕."];
      case "readPicture":
        return [truth ? "The word matches the picture, so the answer is ✓." : "The word doesn’t match the picture, so the answer is ✕."];
      case "listenJudge":
        return ["In the recording, the ★ statement is " + (truth ? "true, so the answer is ✓." : "false, so the answer is ✕.")];
      case "judge":
        return ["In the text, the ★ statement is " + (truth ? "true, so the answer is ✓." : "false, so the answer is ✕.")];
      case "listenPictures":
      case "listenMatch":
        return ["The recording goes with picture ", ...key, "."];
      case "readMatch":
        return question.options?.some((option) => option.image) ? ["The sentence goes with picture ", ...key, "."] : ["The matching sentence is ", ...key, "."];
      case "replies":
        return ["The reply that fits is ", ...key, "."];
      case "bank":
        return ["The word that fits the gap is ", ...key, "."];
      case "errors":
        return ["The sentence with the mistake is ", ...key, "."];
      case "blanks":
        return ["Gap (" + question.n + ") takes sentence ", ...key, "."];
      default:
        return ["The answer is ", ...key, "."];
    }
  }

  // Where a written sentence first leaves the answer key, ignoring spaces and punctuation.
  function sentenceReason(keys, response) {
    const plain = (text) => Array.from(text.normalize("NFKC").replace(/[\s\p{P}]+/gu, ""));
    const mine = plain(response);
    let best = { shared: -1 };
    for (const key of keys) {
      const target = plain(key);
      let shared = 0;
      while (shared < target.length && target[shared] === mine[shared]) shared++;
      if (shared > best.shared) best = { shared, target };
    }
    const { shared, target } = best;
    if (shared >= target.length) return ["Your sentence has extra characters after ", quote(target.join("")), "."];
    const missing = target.filter((character) => !mine.includes(character));
    const reason = shared ? ["Your sentence matches up to ", quote(target.slice(0, shared).join("")), ", then the key continues with ", quote(target[shared]), "."]
      : ["Your sentence should start with ", quote(target[0]), "."];
    if (missing.length) reason.push(" It leaves out ", quote([...new Set(missing)].join("")), ".");
    return reason;
  }

  function reviewCard({ section, page, part, question }, item, response = "") {
    const status = reviewStatus[item.status] ?? reviewStatus.unkeyed;
    const task = part?.task;
    const card = element("article", "review-card");
    card.id = "review-q" + question.n;
    card.tabIndex = -1;
    card.dataset.result = item.status;
    const head = element("header", "review-card-head");
    const badge = element("span", "review-badge");
    badge.dataset.result = item.status;
    const icon = element("span", "review-icon", status.icon);
    icon.setAttribute("aria-hidden", "true");
    badge.append(icon, status.label);
    head.append(element("h5", "", "Question " + question.n), badge);
    head.append(element("p", "review-where", section.title + " · Part " + (part?.part ?? "") + " · Booklet page " + page.printed));
    card.append(head);

    const body = element("div", "review-body");
    const why = element("p", "review-why");
    const keys = keyValues(item.expected);
    if (question.context) body.append(chinese("p", "review-context", question.context));
    if (question.picture && task !== "pictures") body.append(picture(question.picture, "Picture for question " + question.n));

    if (question.kind === "choice" || question.kind === "tf") {
      const chosen = choiceValue(question, response);
      const accepted = new Set(keys.map((value) => choiceValue(question, value)).filter(Boolean));
      const star = task === "listenJudge" || task === "judge" ? "★ " : "";
      if (task === "bank" && question.prompt) {
        const word = (value) => optionWords(question.options?.find((option) => option.value === value)) || value;
        const rows = [["Answer key", fillGap(question.prompt, [...accepted].map(word).join(" / ")), "key"]];
        if (chosen && item.status !== "correct") rows.push(["Your answer", fillGap(question.prompt, word(chosen)), "wrong"]);
        body.append(compareList(rows));
      } else {
        if (question.prompt) body.append(chinese("p", "review-prompt", star + question.prompt));
        body.append(choiceList(question, chosen, accepted, Boolean(question.block?.sharedOptions)));
      }
      if (!accepted.size) why.append("This question has no answer key.");
      else {
        why.append(...choiceReason(task, question, accepted));
        if (!chosen) why.append(" You left it blank.");
        else if (item.status !== "correct") why.append(" You " + (question.kind === "tf" ? "marked " : "chose "), ...choiceName(question, chosen), ".");
      }
    } else if (question.kind === "order") {
      const parts = element("ul", "review-options");
      question.parts.forEach((text, index) => {
        const row = element("li", "review-option");
        row.append(element("span", "exam-choice-letter", String.fromCharCode(65 + index)), chinese("span", "review-option-text", text));
        parts.append(row);
      });
      // The clauses read as one paragraph, joined the way the printed answer reads.
      const assemble = (order) => Array.from(order).map((letter) => question.parts[letter.charCodeAt(0) - 65] ?? "")
        .map((text, index, all) => index < all.length - 1 && !/[，。！？；：、]$/u.test(text) ? text + "，" : text).join("");
      const key = choiceValue(question, keys[0]);
      const mine = choiceValue(question, response);
      const rows = [["Answer key " + Array.from(key).join(" → "), assemble(key), "key"]];
      if (mine && item.status !== "correct") rows.push(["Your order " + Array.from(mine).join(" → "), assemble(mine), "wrong"]);
      body.append(parts, compareList(rows));
      why.append(key ? "The sentences connect in the order " + Array.from(key).join(" → ") + "." : "This question has no answer key.");
      if (!mine) why.append(" You left it blank.");
      else if (item.status !== "correct") {
        const first = Array.from(key).findIndex((letter, index) => mine[index] !== letter);
        why.append(first <= 0 ? " The paragraph opens with " + key[0] + ", not " + mine[0] + "." : " After " + key.slice(0, first).split("").join(" → ") + " comes " + key[first] + ".");
      }
    } else if (question.kind === "sentence") {
      if (question.words?.length) body.append(chinese("p", "review-words", question.words.join("　")));
      const rows = [["Answer key", keys.join(" / "), "key"]];
      if (response && item.status !== "correct") rows.push(["Your answer", response, "wrong"]);
      body.append(compareList(rows));
      if (!keys.length) why.append("This question has no answer key.");
      else if (!response) why.append("Put the words in order to make one sentence. You left it blank.");
      else if (item.status === "correct") why.append("Your sentence matches the answer key.");
      else why.append(...sentenceReason(keys, response));
    } else if (question.kind === "character") {
      const rows = [["Answer key", fillGap(question.prompt ?? "", keys.join(" / ")), "key"]];
      if (response && item.status !== "correct") rows.push(["Your answer", fillGap(question.prompt ?? "", response), "wrong"]);
      body.append(compareList(rows));
      if (!keys.length) why.append("This question has no answer key.");
      else {
        why.append("The blank reads " + (question.pinyin || "as shown") + ", written ", quote(keys.join(" / ")), ".");
        if (!response) why.append(" You left it blank.");
        else if (item.status !== "correct") why.append(" You wrote ", quote(response), ".");
      }
    } else {
      if (question.prompt) body.append(chinese("p", "review-prompt", question.prompt));
      if (question.words?.length) body.append(chinese("p", "review-words", question.words.join("、")));
      if (question.picture && task === "pictures") body.append(picture(question.picture, "Picture for question " + question.n));
      const text = String(response).trim();
      if (text) body.append(compareList([["Your writing", text, "mine"]]));
      const count = Array.from(text.replace(/\s/g, "")).length;
      why.append(!text ? "You left it blank."
        : "Writing has no answer key, so check it yourself against the task: " + count + (count === 1 ? " character" : " characters")
          + (question.targetLength ? " written, about " + question.targetLength + " asked for." : " written."));
    }
    card.append(body);
    if (why.childNodes.length) {
      why.prepend(element("strong", "", "Why "));
      card.append(why);
    }
    return card;
  }

  // The questions of one part, coloured and marked by result; each opens its review card.
  function partQuestions(part) {
    const range = result?.paper.exam.parts.find((item) => item.section === part.section && item.part === part.part);
    if (!range || !result.score) return null;
    const chips = element("div", "review-chips");
    for (let number = range.first; number <= range.last; number++) {
      const item = result.score.items[number];
      if (!item) continue;
      const status = reviewStatus[item.status] ?? reviewStatus.unkeyed;
      const chip = element("button", "review-chip");
      chip.type = "button";
      chip.dataset.question = String(number);
      chip.dataset.result = item.status;
      chip.title = "Question " + number + ": " + status.label;
      chip.setAttribute("aria-label", "Question " + number + ", " + status.label.toLowerCase());
      const icon = element("span", "review-icon", status.icon);
      icon.setAttribute("aria-hidden", "true");
      chip.append(icon, String(number));
      chips.append(chip);
    }
    return chips;
  }

  function revealReviewQuestion(number) {
    let card = find("review-q" + number);
    if (!card) {
      find("exam-review-filter").value = "all";
      renderReview();
      card = find("review-q" + number);
    }
    if (!card) return;
    card.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    card.focus({ preventScroll: true });
  }

  function renderReview() {
    const list = find("exam-review-list");
    const { paper, responses, score } = result;
    if (!score) {
      list.replaceChildren(element("p", "exam-status",
        "This test was saved before answers were kept, so only the part scores are available. Tests you take from now on keep every answer for review."));
      return;
    }
    const filterName = find("exam-review-filter").value;
    const filter = reviewFilters[filterName] ?? reviewFilters.attention;
    const places = questionPlaces(paper.exam);
    const sections = [];
    for (const section of paper.exam.sections) {
      const block = element("section", "review-section");
      const heading = element("h3", "", section.title + " ");
      heading.append(chinese("span", "exam-report-zh", section.titleZh ?? ""));
      block.append(heading);
      if (section.id === "listening" && paper.record?.file) {
        const replay = element("div", "review-audio");
        replay.append(element("p", "", "There’s no transcript for this recording. Play it again to hear the questions you missed."));
        const player = element("audio");
        player.controls = true;
        player.preload = "none";
        player.src = audioPath(paper.record);
        player.setAttribute("aria-label", "Listening recording for " + paper.exam.id);
        replay.append(player);
        block.append(replay);
      }
      let shown = 0;
      for (const part of paper.exam.parts.filter((item) => item.section === section.id)) {
        const entries = [];
        for (let number = part.first; number <= part.last; number++) {
          const item = score.items[number];
          const place = places.get(number);
          if (item && place && filter(item.status)) entries.push({ number, item, place });
        }
        if (!entries.length) continue;
        const group = element("section", "review-part");
        group.append(element("h4", "", "Part " + part.part + " · " + part.title));
        let passage;
        for (const { number, item, place } of entries) {
          const shared = place.question.block;
          if (shared !== passage && shared?.kind === "passage" && (shared.passage || shared.figure)) {
            passage = shared;
            const numbers = new Set(entries.filter((entry) => entry.place.question.block === shared).map((entry) => entry.number));
            group.append(renderPassage(shared, numbers));
          }
          group.append(reviewCard(place, item, responses[number]));
        }
        block.append(group);
        shown++;
      }
      if (shown) sections.push(block);
    }
    const empty = filterName === "attention" ? "Nothing to review: every question with an answer key is correct."
      : "No questions in this view.";
    list.replaceChildren(...(sections.length ? sections : [element("p", "exam-status", empty)]));
  }

  // Routing. js/test.js owns the hash; a test in progress may only be left by cancelling it.

  function applyRoute(route) {
    const review = route.startsWith(reviewPrefix) ? route.slice(reviewPrefix.length) : "";
    if (route !== papersRoute && !review) return;
    if (!catalog) loadCatalog();
    checkGuide();
    if (attempt) return;
    if (review) {
      openReview(decodeURIComponent(review));
      return;
    }
    reviewRequest++;
    if (screen !== "library") setScreen("library", false);
    showHome();
  }

  // Buttons that lead to a route also work when the address already shows it.
  function goTo(route) {
    if (location.hash !== "#" + route) {
      location.hash = "#" + route;
      return;
    }
    applyRoute(route);
    screens.find((view) => !view.hidden)?.querySelector("h1")?.focus({ preventScroll: true });
  }

  // A test from the logbook: its score report and every answer, scored again against the key.
  async function openReview(entryId) {
    if (result?.entryId === entryId) {
      if (screen !== "results") setScreen("results");
      return;
    }
    const request = ++reviewRequest;
    const stored = HSKTest.logbook?.entries().find((entry) => entry.id === entryId)?.mockResult;
    if (!stored) {
      if (screen !== "library") setScreen("library", false);
      showHome();
      history.replaceState(history.state, "", "#" + papersRoute);
      showNotice("That test is no longer in your logbook.");
      return;
    }
    try {
      if (!catalog) await loadCatalog();
      const record = catalog?.find((item) => item.id === stored.paperId) ?? { id: stored.paperId, level: String(stored.level) };
      const paper = await loadPaper(record);
      if (request !== reviewRequest || attempt) return;
      activePaper = paper;
      const responses = stored.responses ?? null;
      const score = responses ? scoreExam(paper.exam, responses, paper.key) : null;
      result = {
        paper,
        entryId,
        completedAt: stored.completedAt,
        duration: stored.duration,
        sections: stored.sections,
        parts: stored.parts ?? score?.parts ?? [],
        correct: stored.correct,
        total: stored.total,
        score,
        responses: responses ?? {},
        scaled: scaledScore(Number(stored.level), stored.sections),
        saved: "stored",
      };
      showResults();
    } catch {
      if (request !== reviewRequest) return;
      if (screen !== "library") setScreen("library", false);
      showHome();
      history.replaceState(history.state, "", "#" + papersRoute);
      showNotice("The " + stored.paperId + " paper couldn’t be loaded for review. Select Review answers to try again.");
    }
  }

  window.addEventListener("hsk:route", (event) => applyRoute(event.detail.route));
  window.addEventListener("hsk:leave", (event) => {
    if (!attempt) return;
    event.preventDefault();
    const target = event.detail.to;
    const phase = attempt.phase;
    confirmAction("Leave and cancel this test?", "Leaving the test cancels it: your answers are discarded and nothing is saved to your logbook.",
      "Cancel test", "Keep going").then((confirmed) => {
      if (!confirmed || attempt?.phase !== phase) return;
      cancelTest();
      HSKTest.navigate(target);
    });
  });
  window.addEventListener("beforeunload", (event) => {
    if (!attempt) return;
    event.preventDefault();
    event.returnValue = "";
  });
  window.addEventListener("hsk-logbook:change", refreshHome);

  find("exam-levels").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-level]");
    if (!button || selectedLevel === Number(button.dataset.level)) return;
    selectedLevel = Number(button.dataset.level);
    settings.level = selectedLevel;
    saveSettings();
    refreshHome();
    // On a desktop the level's progress and papers scroll under a picker that stays put (test.css):
    // another level starts from its top, not wherever the last one was left.
    find("exam-papers-view").scrollTop = 0;
  });
  find("exam-paper-list").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-paper]");
    if (button) openStartDialog(catalog?.find((record) => record.id === button.dataset.paper));
  });
  // A level's row in the logbook's All levels table shows that level in depth.
  const pickLogbookLevel = (event) => {
    const row = event.target.closest("tr[data-level]");
    if (!row || (event.type === "keydown" && event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    logbookLevel = Number(row.dataset.level);
    renderLogbookView();
    find("exam-analytics").querySelector(`tr[data-level="${logbookLevel}"]`)?.focus({ preventScroll: true });
  };
  find("exam-analytics").addEventListener("click", pickLogbookLevel);
  find("exam-analytics").addEventListener("keydown", pickLogbookLevel);
  find("exam-reload").addEventListener("click", loadCatalog);
  find("exam-notice-close").addEventListener("click", () => showNotice(""));
  find("exam-begin").addEventListener("click", requestStart);
  // A country chosen puts its code on the sheet, written and marked.
  find("exam-nation-pick").addEventListener("change", (event) => {
    if (attempt?.phase === "prepare") sheetHead?.fill("nationality", event.target.value);
  });
  find("exam-prepare-cancel").addEventListener("click", requestCancel);
  find("exam-cancel").addEventListener("click", requestCancel);
  find("exam-back").addEventListener("click", () => goTo(papersRoute));
  find("exam-view-logbook").addEventListener("click", (event) => {
    event.preventDefault();
    HSKTest.navigate("you");
  });
  find("exam-part-table").addEventListener("click", (event) => {
    const chip = event.target.closest(".review-chip");
    if (chip) revealReviewQuestion(Number(chip.dataset.question));
  });

  splitter.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    splitter.setPointerCapture(event.pointerId);
    splitter.dataset.dragging = "true";
  });
  splitter.addEventListener("pointermove", (event) => {
    if (splitter.dataset.dragging !== "true") return;
    const box = stage.getBoundingClientRect();
    applySplit((event.clientX - box.left - 7) / Math.max(1, box.width - 14));
  });
  for (const type of ["pointerup", "pointercancel"]) {
    splitter.addEventListener(type, () => {
      if (splitter.dataset.dragging !== "true") return;
      delete splitter.dataset.dragging;
      applySplit(shownShare, true);
    });
  }
  // A double click or Enter gives the split back to the papers.
  splitter.addEventListener("dblclick", () => applySplit(null, true));
  splitter.addEventListener("keydown", (event) => {
    const { min, max } = splitRange();
    const next = { ArrowLeft: shownShare - 0.02, ArrowRight: shownShare + 0.02, Home: min, End: max, Enter: null }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    applySplit(next, true);
  });
  // The stage changes size with the window and as the header's status line comes and goes; the
  // split follows. Its own changes move the panes inside it, not the stage, so this cannot loop.
  let stageSize = "";
  new ResizeObserver(() => {
    const box = stage.getBoundingClientRect();
    const size = Math.round(box.width) + "x" + Math.round(box.height);
    if (!box.width || size === stageSize) return;
    stageSize = size;
    applySplit(splitShare);
  }).observe(stage);

  // While a test is running the paper can't be copied, selected, dragged out or translated: as in the
  // exam room, only your own answers go on the sheet.
  const guardStatus = find("exam-guard");
  let guardTimer;
  function guardTest(event) {
    if (!attempt) return;
    event.preventDefault();
    if (event.type === "dragstart" || event.type === "selectstart") return;
    guardStatus.textContent = event.type === "contextmenu" ? "Right-click is turned off during the test."
      : event.type === "paste" || event.type === "drop" ? "Pasting is turned off during the test."
      : "Copying is turned off during the test.";
    clearTimeout(guardTimer);
    guardTimer = setTimeout(() => { guardStatus.textContent = ""; }, 2800);
  }
  for (const type of ["contextmenu", "copy", "cut", "paste", "dragstart", "drop"]) document.addEventListener(type, guardTest);
  document.addEventListener("selectstart", (event) => {
    const target = event.target.nodeType === Node.ELEMENT_NODE ? event.target : event.target.parentElement;
    if (!target?.closest("input, textarea")) guardTest(event);
  });
  find("exam-notes").addEventListener("click", (event) => {
    if (result?.entryId) HSKTest.logbook?.openNotes(result.entryId, event.currentTarget);
  });
  find("exam-prev").addEventListener("click", () => turnPage(-1));
  find("exam-next").addEventListener("click", () => turnPage(1));
  find("exam-show-booklet").addEventListener("click", () => setPaperView("booklet"));
  find("exam-show-sheet").addEventListener("click", () => {
    setPaperView("sheet");
    if (pendingSheetQuestion !== undefined) revealAnswer(pendingSheetQuestion);
  });
  find("exam-finish").addEventListener("click", async () => {
    const stage = attempt?.phase;
    if (!stage) return;
    const last = phasePlan().at(-1) === stage;
    const label = find("exam-finish").textContent;
    // No count of the blanks left: as in the exam room, nobody checks the sheet for you.
    const message = last ? "The test ends and your score report opens. It is saved to your logbook."
      : stage === "summary-read" ? "The source article will be collected."
      : stage === "listening" ? "The recording will stop. You can still mark listening answers during answer transfer."
      : "This section will close. You can’t return to it.";
    if (await confirmAction(label + "?", message, label, "Keep working") && attempt?.phase === stage && screen === "sitting") {
      nextPhase();
      tick();
    }
  });
  find("exam-review-filter").addEventListener("change", renderReview);
  find("exam-volume").querySelector("input").addEventListener("input", (event) => {
    audio.volume = Number(event.target.value);
  });

  audio.addEventListener("playing", () => {
    playingSince = Date.now();
    awaitingTap = false;
    audioMessage = playingMessage;
    refreshAudioBanner();
  });
  audio.addEventListener("waiting", () => {
    audioMessage = "Buffering listening audio…";
    refreshAudioBanner();
  });
  audio.addEventListener("error", () => {
    if (screen !== "sitting" || attempt?.phase !== "listening") return;
    resumeFailures++;
    audioMessage = "The recording stopped loading. Trying again…";
    refreshAudioBanner();
    resumeListening();
  });
  // Only something outside the test pauses the recording (the test's own stops come as the section
  // ends, by when it is no longer listening): it carries on (playListening).
  audio.addEventListener("pause", () => {
    if (screen !== "sitting" || attempt?.phase !== "listening" || audio.ended) return;
    rememberAudioPosition();
    // Stopped again moments after it started: the next try waits a little longer.
    resumeFailures = Date.now() - playingSince < 3000 ? resumeFailures + 1 : 0;
    audioMessage = "The recording was interrupted. It carries on from where it stopped.";
    refreshAudioBanner();
    resumeListening();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) resumeListening();
  });
  window.addEventListener("online", () => {
    resumeFailures = 0;
    resumeListening();
  });
  // A browser that plays sound only after a tap: the next tap or key anywhere on the test.
  for (const type of ["pointerup", "keydown"]) {
    document.addEventListener(type, () => {
      if (awaitingTap) playListening();
    }, true);
  }
  audio.addEventListener("timeupdate", () => {
    if (Date.now() - lastAudioUpdate < 1000) return;
    lastAudioUpdate = Date.now();
    rememberAudioPosition();
  });
  audio.addEventListener("ended", () => {
    if (attempt?.phase === "listening" && screen === "sitting") {
      nextPhase();
      tick();
    }
  });

  applySplit(splitShare);
  const interrupted = readInterrupted();
  if (interrupted) showNotice("Your " + interrupted + " test was interrupted when the page closed, so it was cancelled. Nothing was saved.");
  renderLevels();
  applyRoute(HSKTest.route());
})();
