/* test/logbook.js — the practice logbook: finished mock tests are logged by themselves, other
   practice by hand, and every entry can carry notes. Test tab; loaded by js/test.js. */
(() => {
  "use strict";
  const { element } = HSKTest;

  // The HSK Logbook's own storage name, so its history carries over; profiles after the first get their own.
  const storageKey = HSKTest.key("hsk-logbook.entries.v1");
  const mockArea = "mock-tests";
  const paperCode = /^H([1-6])\d{4}[A-Z]?$/;
  const sectionNames = { listening: "Listening", reading: "Reading", writing: "Writing" };
  const dateFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const percentageFormat = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
  const maxQuestion = 101;
  const maxResponse = 5000;
  const reviewRoute = "#test/review/";
  const dialog = document.querySelector("#entry-dialog");
  const form = document.querySelector("#entry-form");
  const heading = document.querySelector("#entry-heading");
  const list = document.querySelector("#entries-list");
  const empty = document.querySelector("#entries-empty");
  const count = document.querySelector("#sessions-count");
  const formStatus = document.querySelector("#entry-status");
  const cancel = document.querySelector("#entry-cancel");
  const fields = form.elements;
  const areas = new Map(Array.from(fields.area.options, (option) => [option.value, option.textContent]));
  let entries = [];
  let activeEntry = null;
  let opener = null;
  let saving = false;

  // Confirmations and errors appear in the app's toast (core.js); an error stays up longer.
  function showStatus(message, duration = 8000) {
    if (message) toast(message, duration);
  }

  function parseDate(value) {
    if (typeof value !== "string" || !/^\d{4,}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    return year > 0 && date.getUTCFullYear() === year
      && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  }

  function isValidEntry(entry) {
    return entry && typeof entry.id === "string" && entry.id
      && parseDate(entry.date) && areas.has(entry.area)
      && typeof entry.level === "string" && entry.level.length <= fields.level.maxLength
      && typeof entry.score === "string" && entry.score.length <= fields.score.maxLength
      && typeof entry.reflection === "string" && typeof entry.nextStep === "string";
  }

  function localDate(timestamp) {
    const date = new Date(timestamp);
    return new Date(timestamp - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  }

  function levelNumber(value) {
    return /^(?:(?:hsk|level)\s*)?([1-6])$/i.exec(String(value).normalize("NFKC").trim())?.[1] ?? "";
  }

  function isCount(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function validCounts({ correct, total }) {
    return isCount(correct) && isCount(total) && correct <= total;
  }

  function validSection(section) {
    return section && Object.hasOwn(sectionNames, section.id) && validCounts(section)
      && isCount(section.answered) && isCount(section.manual);
  }

  function validPart(part) {
    return part && Object.hasOwn(sectionNames, part.section) && Number.isInteger(part.part) && part.part > 0
      && typeof part.task === "string" && validCounts(part) && isCount(part.answered) && isCount(part.manual);
  }

  function isQuestion(value) {
    return Number.isInteger(value) && value >= 1 && value <= maxQuestion;
  }

  function isRecord(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  // Answers as marked on the sheet, by question number.
  function validResponses(value) {
    return isRecord(value) && Object.entries(value).every(([number, text]) => /^[1-9]\d{0,2}$/.test(number)
      && isQuestion(Number(number)) && typeof text === "string" && text.length > 0 && text.length <= maxResponse);
  }

  function validNumbers(value) {
    return Array.isArray(value) && value.length <= maxQuestion && value.every(isQuestion);
  }

  // Wrong or blank questions by section, so the logbook can say where marks were lost.
  function validMissed(value) {
    return isRecord(value) && Object.entries(value).every(([section, numbers]) => Object.hasOwn(sectionNames, section) && validNumbers(numbers));
  }

  function mockResult(entry) {
    const result = entry.mockResult;
    return entry.area === mockArea && result && paperCode.exec(result.paperId)?.[1] === String(result.level)
      && isCount(result.completedAt) && Number.isFinite(new Date(result.completedAt).getTime())
      && validCounts(result) && Array.isArray(result.sections) && result.sections.every(validSection)
      && (result.parts === undefined || (Array.isArray(result.parts) && result.parts.every(validPart)))
      && (result.duration === undefined || isCount(result.duration))
      && (result.responses === undefined || validResponses(result.responses))
      && (result.flags === undefined || validNumbers(result.flags))
      && (result.missed === undefined || validMissed(result.missed)) ? result : null;
  }

  // Section scores out of 100 and the total, as on the HSK score report (test/exam-model.js).
  function scaledScore(result) {
    return HSKTest.scaledScore(result.level, result.sections);
  }

  function percentageText(value) {
    return percentageFormat.format(value / 100);
  }

  function readEntries() {
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return [];
    const stored = JSON.parse(raw);
    if (!Array.isArray(stored) || !stored.every(isValidEntry)
      || new Set(stored.map((entry) => entry.id)).size !== stored.length) {
      throw new Error("Invalid logbook data");
    }
    return stored;
  }

  function createEntryRow(entry) {
    const result = mockResult(entry);
    const row = document.createElement("li");
    const top = document.createElement("div");
    const header = document.createElement("div");
    const title = document.createElement("h3");
    const meta = document.createElement("div");
    const date = document.createElement("time");
    const actions = document.createElement("div");
    const edit = document.createElement("button");
    const remove = document.createElement("button");

    row.className = "entry";
    top.className = "entry-top";
    title.className = "entry-title";
    title.textContent = result ? "Mock test " + result.paperId : areas.get(entry.area);
    meta.className = "entry-meta";
    date.dateTime = entry.date;
    date.textContent = dateFormat.format(parseDate(entry.date));
    meta.append(date);
    const scaled = result && scaledScore(result);
    const details = scaled ? [
      ["Level", entry.level],
      ["Score", scaled.total + "/" + scaled.maximum + (scaled.estimated ? " (writing estimated)" : "")],
      ["", scaled.passed ? "✓ Pass" : "✕ Below pass mark (" + scaled.pass + ")"],
      ["Correct", result.correct + "/" + result.total + (result.total ? " (" + percentageText(result.correct / result.total * 100) + ")" : "")],
      ["Time", result.duration ? HSKTest.formatDuration(result.duration) : ""],
    ] : [["Level", entry.level], ["Score", entry.score]];
    for (const [label, value] of details) {
      if (!value) continue;
      const detail = document.createElement("span");
      detail.textContent = label ? `${label} ${value}` : value;
      if (scaled && !label) detail.dataset.status = scaled.passed ? "pass" : "below";
      meta.append(detail);
    }
    header.append(title, meta);

    actions.className = "entry-actions";
    if (result) {
      const review = element("a", "btn-secondary entry-review", "Review answers");
      review.href = reviewRoute + encodeURIComponent(entry.id);
      review.setAttribute("aria-label", "Review answers for " + title.textContent + ", " + date.textContent);
      actions.append(review);
    }
    edit.type = "button";
    edit.className = "btn-secondary";
    edit.dataset.editEntry = entry.id;
    edit.textContent = "Edit";
    edit.setAttribute("aria-label", `Edit ${title.textContent} entry for ${date.textContent}`);
    remove.type = "button";
    remove.className = "btn-quiet";
    remove.dataset.deleteEntry = entry.id;
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", `Delete ${title.textContent} entry for ${date.textContent}`);
    actions.append(edit, remove);
    top.append(header, actions);
    row.append(top);

    if (result?.sections.length) {
      const breakdown = element("div", "entry-meta entry-section-scores");
      breakdown.setAttribute("role", "group");
      breakdown.setAttribute("aria-label", "Scores by section");
      for (const section of result.sections) {
        const values = [];
        if (section.total) values.push(Math.round(section.correct / section.total * 100) + "/100 (" + section.correct + "/" + section.total + ")");
        if (section.manual) values.push(section.manual + " for self-review");
        if (values.length) breakdown.append(element("span", "", sectionNames[section.id] + " " + values.join(", ")));
      }
      if (breakdown.childElementCount) row.append(breakdown);
    }

    if (result?.missed) {
      const missed = element("p", "entry-missed");
      const groups = Object.keys(sectionNames).filter((section) => result.missed[section]?.length);
      if (groups.length) {
        missed.append(element("strong", "", "Missed"), " " + groups.map((section) => {
          const numbers = result.missed[section];
          const shown = numbers.slice(0, 14).join(", ") + (numbers.length > 14 ? " +" + (numbers.length - 14) + " more" : "");
          return sectionNames[section] + " " + shown;
        }).join(" · "));
      } else {
        missed.textContent = "No wrong or blank answers.";
      }
      row.append(missed);
    }

    if (entry.reflection || entry.nextStep) {
      const notes = document.createElement("div");
      notes.className = "entry-notes";
      for (const [label, text] of [["Reflection", entry.reflection], ["Next step", entry.nextStep]]) {
        if (!text) continue;
        const paragraph = document.createElement("p");
        const name = document.createElement("strong");
        name.textContent = label;
        paragraph.append(name, " ", text);
        notes.append(paragraph);
      }
      row.append(notes);
    }
    return row;
  }

  function renderEntries() {
    const order = (entry) => mockResult(entry)?.completedAt ?? parseDate(entry.date).getTime();
    const sorted = [...entries].sort((first, second) => order(second) - order(first));
    list.replaceChildren(...sorted.map(createEntryRow));
    empty.hidden = entries.length > 0;
    count.textContent = String(entries.length);
    window.dispatchEvent(new CustomEvent("hsk-logbook:change"));
  }

  function refreshEntries() {
    try {
      entries = readEntries();
      renderEntries();
    } catch {
      showStatus("This browser couldn’t load your saved logbook entries.");
    }
  }

  async function commitEntries(update) {
    const write = () => {
      const latest = readEntries();
      const updated = update(latest);
      if (updated !== latest) localStorage.setItem(storageKey, JSON.stringify(updated));
      return updated;
    };
    // Coordinate writes between tabs where Web Locks is available.
    entries = navigator.locks ? await navigator.locks.request(storageKey, write) : write();
    renderEntries();
  }

  // Tests no longer have flags; ones saved with them still read (see mockResult above).
  async function recordMockResult({ id, paperId, level, correct, total, sections, parts, duration, completedAt, responses, missed }) {
    const entryId = typeof id === "string" && /^[\w-]{1,128}$/.test(id) ? "mock-" + id : "";
    const result = { paperId, level: levelNumber(level), completedAt, correct, total, sections, parts, duration, responses, missed };
    for (const key of ["responses", "missed"]) if (result[key] === undefined) delete result[key];
    if (!entryId || !mockResult({ area: mockArea, mockResult: result })) throw new Error("Invalid mock test result");
    result.sections = sections.map(({ id: section, correct, total, answered, manual }) => ({
      id: section, correct, total, answered, manual,
    }));
    if (parts) {
      result.parts = parts.map(({ section, part, task, correct, total, answered, manual }) => ({
        section, part, task, correct, total, answered, manual,
      }));
    } else {
      delete result.parts;
    }
    if (duration === undefined) delete result.duration;
    const scaled = scaledScore(result);
    const entry = {
      id: entryId,
      date: localDate(completedAt),
      area: mockArea,
      level: "HSK " + result.level,
      score: scaled.total + "/" + scaled.maximum,
      reflection: "",
      nextStep: "",
      mockResult: result,
    };
    if (!isValidEntry(entry)) throw new Error("Invalid mock test logbook entry");
    await commitEntries((latest) => latest.some((saved) => saved.id === entryId) ? latest : [entry, ...latest]);
    return entryId;
  }

  function openEntry(button, entry) {
    if (dialog.open || saving) return;
    opener = button;
    activeEntry = entry;
    const automatic = Boolean(entry && mockResult(entry));

    form.reset();
    formStatus.textContent = "";
    showStatus("");
    heading.textContent = automatic ? "Edit mock test notes" : entry ? "Edit session" : "Log a session";
    fields.date.readOnly = automatic;
    fields.area.disabled = automatic;
    fields.level.readOnly = automatic;
    fields.score.readOnly = automatic;
    fields.date.value = entry?.date ?? localDate(Date.now());
    const area = entry?.area ?? button.dataset.area;
    if (areas.has(area)) fields.area.value = area;
    fields.level.value = entry?.level ?? button.dataset.level ?? "";
    fields.score.value = entry?.score ?? button.dataset.score ?? "";
    fields.reflection.value = entry?.reflection ?? "";
    fields.nextStep.value = entry?.nextStep ?? "";
    dialog.showModal();
    fields.date.focus();
  }

  function focusLogButton() {
    const buttons = document.querySelectorAll("[data-log-entry]");
    const button = Array.from(buttons).find((item) => item.getClientRects().length > 0);
    button?.focus();
  }

  function findUnchangedEntry(latest, previous) {
    const index = latest.findIndex((entry) => entry.id === previous.id);
    return index >= 0 && JSON.stringify(latest[index]) === JSON.stringify(previous) ? index : -1;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving || !form.reportValidity()) return;
    const details = activeEntry && mockResult(activeEntry) ? activeEntry : {
      ...activeEntry,
      id: activeEntry?.id ?? crypto.getRandomValues(new Uint32Array(4)).join("-"),
      date: fields.date.value,
      area: fields.area.value,
      level: fields.level.value.trim(),
      score: fields.score.value.trim(),
    };
    const draft = { ...details, reflection: fields.reflection.value.trim(), nextStep: fields.nextStep.value.trim() };
    if (!isValidEntry(draft)) {
      formStatus.textContent = "Check the date, practice area, level, and score.";
      return;
    }

    saving = true;
    formStatus.textContent = "";
    let changedElsewhere = false;
    try {
      await commitEntries((latest) => {
        if (!activeEntry) return [draft, ...latest];
        const index = findUnchangedEntry(latest, activeEntry);
        if (index < 0) {
          changedElsewhere = true;
          throw new Error("Entry changed");
        }
        return latest.map((entry, position) => position === index ? draft : entry);
      });
      showStatus(activeEntry ? "Session updated." : "Session logged.", 4500);
      dialog.close();
    } catch {
      formStatus.textContent = changedElsewhere
        ? "This entry changed in another tab. Reopen it to see the latest version."
        : "This browser couldn’t save the entry. Your changes are still in the form.";
    } finally {
      saving = false;
    }
  });

  cancel.addEventListener("click", () => {
    if (!saving) dialog.close();
  });
  dialog.addEventListener("cancel", (event) => {
    if (saving) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    const editButton = activeEntry && Array.from(list.querySelectorAll("[data-edit-entry]"))
      .find((button) => button.dataset.editEntry === activeEntry.id);
    const target = opener?.isConnected ? opener : editButton;
    if (target) target.focus();
    else focusLogButton();
    activeEntry = null;
    opener = null;
  });

  document.addEventListener("click", async (event) => {
    const button = event.target instanceof Element
      ? event.target.closest("[data-log-entry], [data-edit-entry], [data-delete-entry]") : null;
    if (!button || saving) return;
    if (button.hasAttribute("data-log-entry")) {
      openEntry(button, null);
      return;
    }

    const id = button.dataset.editEntry ?? button.dataset.deleteEntry;
    const entry = entries.find((item) => item.id === id);
    if (!entry) return;
    if (button.hasAttribute("data-edit-entry")) {
      openEntry(button, entry);
      return;
    }

    if (!window.confirm("Delete this practice entry?")) return;
    saving = true;
    let changedElsewhere = false;
    try {
      await commitEntries((latest) => {
        if (findUnchangedEntry(latest, entry) < 0) {
          changedElsewhere = true;
          throw new Error("Entry changed");
        }
        return latest.filter((item) => item.id !== id);
      });
      showStatus("Session deleted.", 4500);
      focusLogButton();
    } catch {
      showStatus(changedElsewhere
        ? "This entry changed in another tab. Review the latest entries and try again."
        : "This browser couldn’t delete the entry.");
    } finally {
      saving = false;
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === storageKey || event.key === null) refreshEntries();
  });
  function openNotes(entryId, button) {
    const entry = entries.find((item) => item.id === entryId);
    if (entry) openEntry(button ?? null, entry);
  }

  HSKTest.logbook = {
    recordMockResult,
    openNotes,
    entries: () => entries.map((entry) => ({ ...entry, mockResult: mockResult(entry) ?? undefined })),
  };
  refreshEntries();
})();
