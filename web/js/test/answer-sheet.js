/* test/answer-sheet.js — the official answer sheet, marked by clicking its boxes. Test tab;
   loaded by js/test.js. */
(() => {
  "use strict";
  const { element: node } = HSKTest;

  const imageRoot = HSKTest.asset("assets/");

  function button(className, text, label) {
    const item = node("button", className, text);
    item.type = "button";
    if (label) item.setAttribute("aria-label", label);
    return item;
  }

  function position(item, [x, y, width, height]) {
    item.style.left = x * 100 + "%";
    item.style.top = y * 100 + "%";
    item.style.width = width * 100 + "%";
    item.style.height = height * 100 + "%";
  }

  function createFace(card, level, side, label) {
    const face = node("div", "hsk-scan-face");
    face.dataset.level = level;
    face.dataset.side = side;
    const graphic = node("img", "hsk-scan-image");
    graphic.src = imageRoot + card.image;
    graphic.width = card.width;
    graphic.height = card.height;
    graphic.alt = label;
    graphic.draggable = false;
    face.append(graphic);
    return face;
  }

  function digitMark(place, row, digit) {
    const [x, y, width, height] = place.marks[row];
    return [x + Number(digit) * place.pitch, y, width, height];
  }

  function writtenEntry(text, field) {
    const item = node("span", "hsk-scan-entry", text);
    item.dataset.field = field;
    item.dir = "auto";
    item.setAttribute("aria-hidden", "true");
    return item;
  }

  function normalizedOrder(value) {
    return [...new Set(value.normalize("NFKC").toUpperCase().match(/[A-C]/g))].join("");
  }

  function positionForReveal(container, target) {
    const area = container.getBoundingClientRect();
    const item = target.getBoundingClientRect();
    if (item.top < area.top + 8 || item.bottom > area.bottom - 8) {
      container.scrollTop += item.top - area.top - Math.min(32, area.height / 5);
    }
    if (item.left < area.left + 8 || item.right > area.right - 8) {
      container.scrollLeft += item.left - area.left - Math.min(32, area.width / 5);
    }
  }

  // Show the completed details in the boxes and bubbles printed on this sheet.
  function renderDetails(face, head, details, level) {
    const summary = node("dl", "hsk-scan-status");
    const describe = (label, value) => summary.append(node("dt", "", label), node("dd", "", value));
    const show = (item, box) => {
      item.setAttribute("aria-hidden", "true");
      position(item, box);
      face.append(item);
    };
    const marked = (box) => {
      const item = node("span", "hsk-scan-mark hsk-scan-inactive");
      item.dataset.marked = "true";
      show(item, box);
    };
    if (details.name && head.name) {
      show(writtenEntry(details.name, "name"), head.name);
      describe("Name", details.name);
    }
    for (const [field, [, label]] of Object.entries(SHEET_DIGITS)) {
      const place = head[field];
      const value = String(details[field] ?? "");
      if (!place || !value.trim()) continue;
      for (const [row, digit] of Array.from(value).entries()) {
        if (!/^\d$/.test(digit) || !place.write[row]) continue;
        show(writtenEntry(digit, field), place.write[row]);
        marked(digitMark(place, row, digit));
      }
      describe(label, value);
    }
    for (const [field, choice] of Object.entries(SHEET_CHOICES)) {
      const index = Number(details[field]);
      const box = head[field]?.[index];
      if (!box) continue;
      const [, label, options] = choice(level);
      marked(box);
      describe(label, options[index - 1][1]);
    }
    if (summary.childElementCount) face.append(summary);
  }

  // The sheet renders into container; scroller is the pane that scrolls (the pan and zoom viewport).
  // As on paper, its printed question numbers are only print: they lead nowhere in the booklet.
  function renderAnswerSheet(container, {
    scroller = container, tools, cards, level, sections, section, answers = {}, writingParts = {}, details,
    onAnswer,
  }) {
    const questions = sections.flatMap(({ pages }) => pages.flatMap((page) => page.questions));
    const active = new Set(section.pages.flatMap(({ questions }) => questions.map(({ n }) => n)));
    const entries = new Map();
    const toolbar = node("div", "hsk-scan-toolbar");
    const editor = node("div", "hsk-scan-order-editor");
    editor.id = "exam-scan-order-editor";
    editor.hidden = true;
    editor.setAttribute("role", "group");
    const editorLabel = node("span", "hsk-scan-order-label");
    editorLabel.setAttribute("aria-live", "polite");
    const editorChoices = node("div", "hsk-scan-order-actions");
    const editorLetters = Array.from("ABC", (letter) => {
      const choice = button("exam-quiet", letter);
      choice.addEventListener("click", () => setOrder(letter));
      editorChoices.append(choice);
      return choice;
    });
    const clearOrder = button("exam-quiet", "Erase");
    clearOrder.addEventListener("click", () => setOrder(""));
    const done = button("exam-quiet", "Done");
    done.addEventListener("click", () => closeOrder(true));
    editorChoices.append(clearOrder, done);
    editor.append(editorLabel, editorChoices);
    editor.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeOrder(true);
    });

    const sideButtons = cards.length > 1 ? cards.map((_, index) => {
      const title = index === 0 ? "Front" : "Back";
      const item = button("exam-quiet", title, title + " of answer sheet");
      item.addEventListener("click", () => showSide(index));
      toolbar.append(item);
      return item;
    }) : [];
    const hint = node("span", "hsk-scan-status", "Mark a choice to fill it. Select the same choice again to erase it.");
    hint.id = "exam-sheet-marking-hint";
    scroller.setAttribute("aria-describedby", hint.id);
    tools.replaceChildren(toolbar, editor, hint);

    let side = 0;
    let editingOrder;
    const faces = cards.map((card, index) => {
      const side = index === 0 ? "front" : "back";
      const label = "HSK " + level + " answer sheet" + (cards.length > 1 ? ", " + side : "");
      const face = createFace(card, level, side, label);
      face.hidden = index !== 0;
      if (card.head && details) renderDetails(face, card.head, details, level);

      for (const question of questions) {
        const fields = card.fields[question.n];
        if (!fields) continue;
        const number = question.n;
        const enabled = active.has(number);
        const markControls = question.options?.map(({ value, label }) => {
          const mark = enabled
            ? button("hsk-scan-mark", "", "Question " + number + ", " + (label ?? value))
            : node("span", "hsk-scan-mark hsk-scan-inactive");
          position(mark, fields[value]);
          if (enabled) mark.addEventListener("click", () => {
            onAnswer(number, answers[number] === value ? "" : value);
          });
          else mark.setAttribute("aria-hidden", "true");
          face.append(mark);
          return { mark, value };
        });
        let field;
        if (!markControls) {
          const composition = card.composition?.[number];
          if (question.kind === "order") {
            field = enabled ? button("hsk-scan-order") : node("span", "hsk-scan-order hsk-scan-inactive");
            field.append(...Array.from({ length: question.parts.length }, () => node("span")));
            if (enabled) {
              field.setAttribute("aria-controls", editor.id);
              field.setAttribute("aria-expanded", "false");
              field.addEventListener("click", () => openOrder(number, field));
            }
          } else {
            const compact = fields.write[3] < 0.06;
            field = node(compact ? "input" : "textarea", "hsk-scan-writing");
            field.dataset.kind = question.kind;
            if (composition) field.dataset.long = "true";
            const sideName = level === "6" ? index === 0 ? ", front" : ", back" : "";
            field.setAttribute("aria-label", "Written answer for question " + number + sideName);
            field.lang = "zh-Hans";
            field.autocomplete = "off";
            field.spellcheck = false;
            field.maxLength = question.kind === "character" ? 4 : question.kind === "manual" ? 4000 : 250;
            if (composition) {
              field.style.setProperty("--hsk-grid-columns", composition.columns);
              field.style.setProperty("--hsk-grid-rows", composition.rows);
              field.style.setProperty("--hsk-grid-width", fields.write[2] * 100 + "cqw");
              field.style.setProperty("--hsk-grid-height", (fields.write[3] * card.height / card.width * 100) + "cqw");
              if (level === "6" && index === 0) field.maxLength = composition.columns * composition.rows;
            }
            if (enabled) field.addEventListener("input", () => writeAnswer(number, index, field.value));
            else {
              field.readOnly = true;
              field.tabIndex = -1;
              field.setAttribute("aria-hidden", "true");
              field.classList.add("hsk-scan-inactive");
            }
          }
          position(field, fields.write);
          face.append(field);
        }

        const locations = entries.get(number) ?? [];
        locations.push({ index, markControls, field, kind: question.kind });
        entries.set(number, locations);
      }
      return face;
    });
    container.replaceChildren(...faces);

    function showSide(index) {
      if (index !== side) {
        closeOrder();
        side = index;
        faces.forEach((face, faceIndex) => { face.hidden = faceIndex !== index; });
        scroller.scrollTop = 0;
        scroller.scrollLeft = 0;
      }
      sideButtons.forEach((item, faceIndex) => item.setAttribute("aria-pressed", String(faceIndex === index)));
    }

    function closeOrder(returnFocus = false) {
      if (!editingOrder) return;
      const { field } = editingOrder;
      field.setAttribute("aria-expanded", "false");
      editingOrder = undefined;
      editor.hidden = true;
      if (returnFocus) field.focus({ preventScroll: true });
    }

    function openOrder(number, field) {
      if (editingOrder?.field === field) {
        closeOrder(true);
        return;
      }
      closeOrder();
      editingOrder = { number, field };
      editor.hidden = false;
      editor.setAttribute("aria-label", "Order for question " + number);
      field.setAttribute("aria-expanded", "true");
      updateOrderEditor();
      editorLetters[0].focus({ preventScroll: true });
    }

    function updateOrderEditor() {
      if (!editingOrder) return;
      const { number } = editingOrder;
      const value = normalizedOrder(answers[number] ?? "");
      editorLabel.textContent = "Question " + number + " · " + (Array.from(value).join(" → ") || "Select letters in order");
      editorLetters.forEach((item) => item.setAttribute("aria-pressed", String(value.includes(item.textContent))));
      clearOrder.disabled = !value;
    }

    function setOrder(letter) {
      const { number } = editingOrder;
      const value = normalizedOrder(answers[number] ?? "");
      const next = !letter ? "" : value.includes(letter) ? value.replace(letter, "") : value + letter;
      onAnswer(number, next);
    }

    function writingValue(number, locations, index) {
      if (locations.length === 1) return answers[number] ?? "";
      const values = writingParts[number];
      if (Array.isArray(values)) return values[index] ?? "";
      // Drafts created before the sheet had two writing surfaces stored one response.
      const split = locations[0].field.maxLength;
      const chars = Array.from(answers[number] ?? "");
      return (index === 0 ? chars.slice(0, split) : chars.slice(split)).join("");
    }

    function writeAnswer(number, index, value) {
      const locations = entries.get(number);
      if (locations.length === 1) {
        onAnswer(number, value);
        return;
      }
      const parts = locations.map((location, locationIndex) => index === location.index
        ? value : writingValue(number, locations, locationIndex));
      onAnswer(number, parts.filter(Boolean).join("\n"), parts);
    }

    function update(next = {}) {
      ({ answers = answers, writingParts = writingParts } = next);
      for (const [number, locations] of entries) {
        const response = answers[number] ?? "";
        for (const [index, entry] of locations.entries()) {
          const { markControls, field, kind } = entry;
          if (markControls) {
            for (const { mark, value } of markControls) {
              const filled = String(response === value);
              mark.dataset.marked = filled;
              if (mark instanceof HTMLButtonElement) mark.setAttribute("aria-pressed", filled);
            }
          } else if (kind === "order") {
            const order = normalizedOrder(response);
            [...field.children].forEach((slot, letterIndex) => { slot.textContent = order[letterIndex] ?? ""; });
            if (field instanceof HTMLButtonElement) {
              field.setAttribute("aria-label", "Choose order for question " + number + (order ? ", " + Array.from(order).join(" ") : ""));
            }
          } else {
            const value = writingValue(number, locations, index);
            if (field.value !== value) field.value = value;
          }
        }
      }
      updateOrderEditor();
    }

    // Brings a question's row into view: only so answer transfer opens the sheet where listening left it.
    function reveal(number) {
      const locations = entries.get(number);
      const entry = locations?.find(({ index }) => index === side) ?? locations?.[0];
      if (!entry || !scroller.getClientRects().length) return;
      showSide(entry.index);
      const target = entry.markControls?.[0].mark ?? entry.field;
      if (target) positionForReveal(scroller, target);
    }

    const initialSide = entries.get(section.first)?.[0]?.index ?? 0;
    showSide(initialSide);
    update();
    return { update, reveal };
  }

  /* The top of the answer sheet, filled in during the five minutes before the test as in the exam
     room: the candidate's name, then each number a digit to a row — written in the box at the row's
     head or marked among the ten bubbles after it, the one following the other — and the three
     questions answered by a bubble. Set as the printed sheet sets it, in its magenta. */
  const SHEET_DIGITS = {
    roll: ["序号", "Candidate number", 5],
    age: ["年龄", "Age", 2],
    nationality: ["国籍", "Nationality code", 3],
    centre: ["考点", "Test centre", 3],
  };
  // 学习汉语的时间: each level's sheet asks it in spans of its own, [printed, from, to) in months.
  const STUDY_SPANS = {
    1: [["3个月以下", 0, 3], ["3个月—6个月", 3, 6], ["6个月—1年", 6, 12], ["1年—18个月", 12, 18], ["18个月—2年", 18, 24], ["2年以上", 24, Infinity]],
    2: [["6个月以下", 0, 6], ["6个月—1年", 6, 12], ["1年—18个月", 12, 18], ["18个月—2年", 18, 24], ["2年—3年", 24, 36], ["3年以上", 36, Infinity]],
    3: [["1年以下", 0, 12], ["1年—18个月", 12, 18], ["18个月—2年", 18, 24], ["2年—30个月", 24, 30], ["30个月—3年", 30, 36], ["3年以上", 36, Infinity]],
    4: [["1年以下", 0, 12], ["1年—2年", 12, 24], ["2年—3年", 24, 36], ["3年以上", 36, Infinity]],
    5: [["1年以下", 0, 12], ["1年—2年", 12, 24], ["2年—3年", 24, 36], ["3年—4年", 36, 48], ["4年以上", 48, Infinity]],
    6: [["2年以下", 0, 24], ["2年—3年", 24, 36], ["3年—4年", 36, 48], ["4年—5年", 48, 60], ["5年以上", 60, Infinity]],
  };
  const spansOf = (level) => STUDY_SPANS[Number(level)] ?? STUDY_SPANS[3];
  const spanWords = (from, to) => {
    const time = (months) => months % 12 ? months + " months" : months / 12 + (months === 12 ? " year" : " years");
    return !from ? "under " + time(to) : to === Infinity ? "over " + time(from) : time(from) + " to " + time(to);
  };
  // The bubble a time spent learning (in months, as auto-fill keeps it) is marked with on a level's sheet.
  function studyBubble(level, months) {
    const value = Number(months);
    if (months === "" || months == null || !Number.isFinite(value)) return "";
    const index = spansOf(level).findIndex(([, from, to]) => value >= from && value < to);
    return index < 0 ? "" : String(index + 1);
  }
  const SHEET_CHOICES = {
    gender: () => ["性别", "Gender", [["男", "male"], ["女", "female"]]],
    heritage: () => ["你是华裔吗？", "Of Chinese heritage?", [["是", "yes"], ["不是", "no"]]],
    study: (level) => ["学习汉语的时间：", "Time learning Chinese", spansOf(level).map(([words, from, to]) => [words, spanWords(from, to)])],
  };
  let sheetSerial = 0;

  function renderSheetHead(container, { card, level, values = {}, onChange }) {
    const id = "hsk-sheet-" + ++sheetSerial;
    const { head } = card;
    const state = { name: String(values.name ?? "") };
    for (const [field, [, , length]] of Object.entries(SHEET_DIGITS)) {
      const digits = String(values[field] ?? "");
      state[field] = Array.from({ length }, (_, row) => /^\d$/.test(digits[row] ?? "") ? digits[row] : "");
    }
    for (const field of Object.keys(SHEET_CHOICES)) state[field] = String(values[field] ?? "");
    const snapshot = () => {
      const out = { name: state.name.trim() };
      for (const field of Object.keys(SHEET_DIGITS)) out[field] = state[field].map((digit) => digit || " ").join("").trimEnd();
      for (const field of Object.keys(SHEET_CHOICES)) out[field] = state[field];
      return out;
    };
    const changed = () => onChange?.(snapshot());

    const crop = node("div", "hsk-sheet");
    crop.style.aspectRatio = card.width + " / " + head.height;
    const face = createFace(card, level, "front", "HSK " + level + " answer sheet header");
    crop.append(face);

    function group(field, label, role = "group") {
      const box = node("div", "hsk-sheet-box");
      box.dataset.field = field;
      box.setAttribute("role", role);
      box.setAttribute("aria-label", label);
      position(box, head.bounds[field]);
      face.append(box);
      return box;
    }

    // Field groups follow the printed frames. Controls are positioned relative to their group.
    function place(field, item, [x, y, width, height]) {
      const [left, top, boxWidth, boxHeight] = head.bounds[field];
      position(item, [(x - left) / boxWidth, (y - top) / boxHeight, width / boxWidth, height / boxHeight]);
    }

    function entry(box, field, rect, label, value, row) {
      const name = field === "name";
      const input = node("input", "hsk-scan-entry hsk-sheet-input " + (name ? "hsk-sheet-write" : "hsk-sheet-cell"));
      Object.assign(input, { type: "text", value, maxLength: name ? 40 : 2, autocomplete: "off", spellcheck: false, dir: "auto" });
      input.dataset.field = field;
      input.setAttribute("aria-label", label);
      if (!name) {
        input.inputMode = "numeric";
        input.dataset.row = row;
      }
      const ink = writtenEntry(name ? value.trim() : value, field);
      place(field, input, rect);
      place(field, ink, rect);
      box.append(input, ink);
      return { input, ink };
    }

    function bubble(parent, field, rect, value, label, row) {
      const mark = node("label", "hsk-scan-mark");
      const input = node("input", "hsk-sheet-bubble");
      input.type = "radio";
      input.name = id + "-" + field + (row == null ? "" : "-" + row);
      input.value = value;
      input.dataset.field = field;
      input.setAttribute("aria-label", label);
      if (row != null) input.dataset.row = row;
      input.checked = (row == null ? state[field] : state[field][row]) === value;
      place(field, mark, rect);
      mark.append(input);
      parent.append(mark);
      return input;
    }

    const nameBox = group("name", "姓名 (Name)");
    const name = entry(nameBox, "name", head.name, "姓名 (Name)", state.name);
    nameBox.addEventListener("click", () => name.input.focus());
    name.input.addEventListener("input", () => {
      state.name = name.input.value;
      name.ink.textContent = state.name.trim();
      changed();
    });

    const cells = {};
    const choices = {};
    function digitBox(field) {
      const [text, english, length] = SHEET_DIGITS[field];
      const box = group(field, text + " (" + english + ")");
      const positions = head[field];
      cells[field] = positions.write.map((rect, row) => {
        const label = english + ", digit " + (row + 1) + " of " + length;
        const cell = entry(box, field, rect, label, state[field][row], row);
        const marks = node("div");
        marks.setAttribute("role", "radiogroup");
        marks.setAttribute("aria-label", label);
        box.append(marks);
        cell.bubbles = Array.from({ length: 10 }, (_, digit) =>
          bubble(marks, field, digitMark(positions, row, digit), String(digit), String(digit), row));
        return cell;
      });
    }

    function choiceBox(field) {
      const [text, english, options] = SHEET_CHOICES[field](level);
      const box = group(field, text + " (" + english + ")", "radiogroup");
      choices[field] = options.map(([words, meaning], index) => {
        const value = String(index + 1);
        return bubble(box, field, head[field][value], value, words + " (" + meaning + ")");
      });
    }

    const early = Number(level) <= 2;
    digitBox("roll");
    digitBox("age");
    if (early) choiceBox("heritage");
    digitBox("nationality");
    choiceBox("gender");
    digitBox("centre");
    if (!early) choiceBox("heritage");
    choiceBox("study");

    function setDigit(field, row, digit) {
      state[field][row] = digit;
      const { input, ink, bubbles } = cells[field][row];
      if (input.value !== digit) input.value = digit;
      ink.textContent = digit;
      for (const mark of bubbles) mark.checked = mark.value === digit;
    }

    // Writing a digit marks its bubble and advances to the next row.
    face.addEventListener("input", (event) => {
      const cell = event.target.closest(".hsk-sheet-cell");
      if (!cell) return;
      const { field } = cell.dataset;
      const row = Number(cell.dataset.row);
      const digit = cell.value.match(/\d/g)?.pop() ?? "";
      setDigit(field, row, digit);
      changed();
      if (digit) cells[field][row + 1]?.input.focus();
    });
    face.addEventListener("keydown", (event) => {
      if (event.key === " " && event.target.matches(".hsk-sheet-bubble")) {
        event.preventDefault();
        if (!event.repeat) event.target.click();
        return;
      }
      const cell = event.target.closest(".hsk-sheet-cell");
      if (!cell) return;
      const column = cells[cell.dataset.field];
      const row = Number(cell.dataset.row);
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (step) {
        event.preventDefault();
        column[row + step]?.input.focus();
      } else if (event.key === "Backspace" && !cell.value && row > 0) {
        event.preventDefault();
        column[row - 1].input.focus();
        setDigit(cell.dataset.field, row - 1, "");
        changed();
      }
    });
    face.addEventListener("focusin", (event) => {
      if (event.target.matches(".hsk-sheet-cell")) event.target.select();
    });
    // Selecting a marked bubble again erases it.
    face.addEventListener("click", (event) => {
      const input = event.target.closest(".hsk-sheet-bubble");
      if (!input) return;
      const { field, row } = input.dataset;
      if (row != null) {
        setDigit(field, Number(row), state[field][row] === input.value ? "" : input.value);
      } else {
        const value = state[field] === input.value ? "" : input.value;
        state[field] = value;
        for (const mark of choices[field]) mark.checked = mark.value === value;
      }
      changed();
    });

    function fill(field, value) {
      if (!cells[field]) return;
      const digits = String(value ?? "");
      cells[field].forEach((_, row) => setDigit(field, row, /^\d$/.test(digits[row] ?? "") ? digits[row] : ""));
      changed();
    }

    container.replaceChildren(crop);
    return { fill };
  }

  Object.assign(HSKTest, { renderAnswerSheet, renderSheetHead, studyBubble });
})();
