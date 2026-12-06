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

  // The sheet renders into container; scroller is the pane that scrolls (the pan and zoom viewport).
  // As on paper, its printed question numbers are only print: they lead nowhere in the booklet.
  function renderAnswerSheet(container, {
    scroller = container, tools, cards, level, sections, section, answers = {}, writingParts = {}, onAnswer,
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
      const face = node("div", "hsk-scan-face");
      face.dataset.level = level;
      face.dataset.side = index === 0 ? "front" : "back";
      face.hidden = index !== 0;
      const graphic = node("img", "hsk-scan-image");
      graphic.src = imageRoot + card.image;
      graphic.width = card.width;
      graphic.height = card.height;
      graphic.alt = "HSK " + level + " answer sheet" + (cards.length > 1 ? index === 0 ? ", front" : ", back" : "");
      graphic.draggable = false;
      face.append(graphic);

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

  function renderSheetHead(container, { level, values = {}, onChange }) {
    const id = "hsk-sheet-" + ++sheetSerial;
    const state = { name: String(values.name ?? "") };
    for (const [field, [, , length]] of Object.entries(SHEET_DIGITS)) {
      state[field] = Array.from({ length }, (_, row) => /\d/.test(values[field]?.[row] ?? "") ? values[field][row] : "");
    }
    for (const field of Object.keys(SHEET_CHOICES)) state[field] = String(values[field] ?? "");
    const snapshot = () => {
      const out = { name: state.name.trim() };
      for (const field of Object.keys(SHEET_DIGITS)) out[field] = state[field].map((digit) => digit || " ").join("").trimEnd();
      for (const field of Object.keys(SHEET_CHOICES)) out[field] = state[field];
      return out;
    };
    const changed = () => onChange?.(snapshot());

    const label = (text, english, labelId) => {
      const item = node("span", "hsk-sheet-label", text);
      item.id = labelId;
      item.title = english;
      return item;
    };
    // A bubble: the radio button is the control, its printed "[n]" the face it shows; its group names it.
    const bubble = (name, value, spoken, before) => {
      const item = node("label", "hsk-bubble");
      if (before) item.append(node("b", "", before));
      const input = node("input");
      input.type = "radio";
      input.name = name;
      input.value = value;
      input.setAttribute("aria-label", spoken);
      item.append(input, node("span", "", "[" + value + "]"));
      return item;
    };

    const nameBox = node("div", "hsk-sheet-box hsk-sheet-namebox");
    const nameLabel = node("label", "hsk-sheet-label", "姓名");
    nameLabel.htmlFor = id + "-name";
    nameLabel.title = "Name";
    const nameInput = node("input", "hsk-sheet-write");
    Object.assign(nameInput, { id: id + "-name", type: "text", maxLength: 40, autocomplete: "off", spellcheck: false, value: state.name });
    nameInput.lang = "und";
    nameInput.setAttribute("aria-label", "姓名, name");
    nameInput.addEventListener("input", () => {
      state.name = nameInput.value;
      changed();
    });
    nameBox.append(nameLabel, nameInput);

    const cells = {};
    function digitBox(field) {
      const [text, english, length] = SHEET_DIGITS[field];
      const box = node("div", "hsk-sheet-box hsk-sheet-digits");
      box.dataset.field = field;
      box.setAttribute("role", "group");
      box.setAttribute("aria-labelledby", id + "-" + field);
      const rows = node("div", "hsk-sheet-rows");
      cells[field] = Array.from({ length }, (_, row) => {
        const line = node("div", "hsk-sheet-row");
        const place = text + " (" + english + "), digit " + (row + 1) + " of " + length;
        const cell = node("input", "hsk-sheet-cell");
        Object.assign(cell, { type: "text", inputMode: "numeric", maxLength: 2, autocomplete: "off", value: state[field][row] });
        cell.dataset.field = field;
        cell.dataset.row = row;
        cell.setAttribute("aria-label", place + ": write the digit");
        const bubbles = node("span", "hsk-sheet-bubbles");
        bubbles.setAttribute("role", "radiogroup");
        bubbles.setAttribute("aria-label", place);
        bubbles.dataset.value = state[field][row];
        for (let digit = 0; digit <= 9; digit++) {
          const item = bubble(id + "-" + field + "-" + row, String(digit), String(digit));
          item.querySelector("input").checked = state[field][row] === String(digit);
          bubbles.append(item);
        }
        line.append(cell, bubbles);
        rows.append(line);
        return cell;
      });
      box.append(label(text, english, id + "-" + field), rows);
      return box;
    }
    function setDigit(field, row, digit) {
      state[field][row] = digit;
      const cell = cells[field][row];
      if (cell.value !== digit) cell.value = digit;
      const group = cell.nextElementSibling;
      group.dataset.value = digit;
      for (const input of group.querySelectorAll("input")) input.checked = input.value === digit;
      changed();
    }

    function choiceBox(field, asked) {
      const [text, english, options] = SHEET_CHOICES[field](level);
      const box = node("div", "hsk-sheet-box hsk-sheet-choice" + (asked ? " hsk-sheet-ask" : ""));
      box.dataset.field = field;
      const group = node("div", "hsk-sheet-options");
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-labelledby", id + "-" + field);
      group.dataset.value = state[field];
      options.forEach(([words, meaning], index) => {
        const item = bubble(id + "-" + field, String(index + 1), words + " (" + meaning + ")", words);
        item.querySelector("input").checked = state[field] === String(index + 1);
        group.append(item);
      });
      box.append(label(text, english, id + "-" + field), group);
      return box;
    }

    const leaf = node("article", "hsk-sheet-leaf");
    leaf.lang = "zh-Hans";
    leaf.setAttribute("aria-label", "Answer sheet: your details");
    const title = node("header", "hsk-sheet-title");
    title.append(node("p", "hsk-sheet-name", "新汉语水平考试"),
      node("h3", "hsk-sheet-level", "HSK（" + (HSKTest.CHINESE_LEVELS?.[level] ?? level) + "级）答题卡"));
    // HSK 1 and 2 ask the two questions side by side under the numbers; from HSK 3 the time spent
    // learning runs the sheet's width under the rest.
    const early = Number(level) <= 2;
    const study = choiceBox("study", true);
    study.classList.add(early ? "hsk-sheet-study-box" : "hsk-sheet-study");
    const left = node("div", "hsk-sheet-col");
    left.append(nameBox, digitBox("roll"), digitBox("age"), ...(early ? [choiceBox("heritage", true)] : []));
    const right = node("div", "hsk-sheet-col");
    right.append(digitBox("nationality"), choiceBox("gender"), digitBox("centre"), early ? study : choiceBox("heritage", true));
    const grid = node("div", "hsk-sheet-grid");
    grid.append(left, right);
    leaf.append(title, grid, ...(early ? [] : [study]));

    // Writing a digit marks its bubble and moves on down the column; the arrows and Backspace walk it.
    leaf.addEventListener("input", (event) => {
      const cell = event.target.closest(".hsk-sheet-cell");
      if (!cell) return;
      const { field } = cell.dataset;
      const row = Number(cell.dataset.row);
      const digit = cell.value.match(/\d/g)?.pop() ?? "";
      cell.value = digit;
      setDigit(field, row, digit);
      if (digit) cells[field][row + 1]?.focus();
    });
    leaf.addEventListener("keydown", (event) => {
      const cell = event.target.closest(".hsk-sheet-cell");
      if (!cell) return;
      const column = cells[cell.dataset.field];
      const row = Number(cell.dataset.row);
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (step) {
        event.preventDefault();
        column[row + step]?.focus();
      } else if (event.key === "Backspace" && !cell.value && row > 0) {
        event.preventDefault();
        column[row - 1].focus();
        setDigit(cell.dataset.field, row - 1, "");
      }
    });
    leaf.addEventListener("focusin", (event) => {
      if (event.target.matches(".hsk-sheet-cell")) event.target.select();
    });
    // A bubble marked again is erased, as on the answer sheet itself.
    leaf.addEventListener("click", (event) => {
      const input = event.target.closest(".hsk-bubble input");
      if (!input) return;
      const group = input.closest("[role=radiogroup]");
      const value = group.dataset.value === input.value ? "" : input.value;
      const cell = group.previousElementSibling;
      if (cell?.matches(".hsk-sheet-cell")) {
        setDigit(cell.dataset.field, Number(cell.dataset.row), value);
        return;
      }
      const { field } = group.parentElement.dataset;
      state[field] = value;
      group.dataset.value = value;
      if (!value) input.checked = false;
      changed();
    });

    // A number put in from outside the sheet (the nationality code, from a list of countries): each
    // digit written in its row's box and marked among its bubbles, as if entered on the sheet.
    function fill(field, value) {
      if (!cells[field]) return;
      const digits = String(value ?? "");
      cells[field].forEach((_, row) => setDigit(field, row, /\d/.test(digits[row] ?? "") ? digits[row] : ""));
    }

    const wrapper = node("div", "hsk-sheet");
    wrapper.append(leaf);
    container.replaceChildren(wrapper);
    return { values: snapshot, fill };
  }

  Object.assign(HSKTest, { renderAnswerSheet, renderSheetHead, studyBubble });
})();
