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
  function renderAnswerSheet(container, {
    scroller = container, tools, cards, level, sections, section, answers = {}, writingParts = {}, flags = [], currentQuestion, onAnswer, onQuestion,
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
    const hint = node("span", "hsk-scan-status", "Mark a choice to fill it. Select the same choice again to erase it. "
      + "Select a question number to see that question in the booklet.");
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
      graphic.alt = "Original HSK " + level + " answer sheet" + (cards.length > 1 ? index === 0 ? ", front" : ", back" : "");
      graphic.draggable = false;
      face.append(graphic);

      for (const question of questions) {
        const fields = card.fields[question.n];
        if (!fields) continue;
        const number = question.n;
        const enabled = active.has(number);
        const anchor = card.numbers[number];
        const numberLink = enabled && anchor ? button("hsk-scan-number") : null;
        if (numberLink) {
          position(numberLink, anchor);
          numberLink.addEventListener("click", () => {
            closeOrder();
            onQuestion(number);
          });
          face.append(numberLink);
        }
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
        locations.push({ index, numberLink, markControls, field, kind: question.kind });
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
      ({ answers = answers, writingParts = writingParts, flags = flags, currentQuestion = currentQuestion } = next);
      const flagged = new Set(flags);
      for (const [number, locations] of entries) {
        const response = answers[number] ?? "";
        for (const [index, entry] of locations.entries()) {
          const { numberLink, markControls, field, kind } = entry;
          if (numberLink) {
            const isFlagged = flagged.has(number);
            numberLink.dataset.flagged = String(isFlagged);
            numberLink.setAttribute("aria-label", "Go to question " + number + (response.trim() ? ", answered" : ", unanswered")
              + (isFlagged ? ", flagged for review" : ""));
            if (number === currentQuestion) numberLink.setAttribute("aria-current", "true");
            else numberLink.removeAttribute("aria-current");
          }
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

    function reveal(number, { focus = false } = {}) {
      const locations = entries.get(number);
      const entry = locations?.find(({ index }) => index === side) ?? locations?.[0];
      if (!entry || !scroller.getClientRects().length) return;
      showSide(entry.index);
      const target = entry.markControls?.[0].mark ?? entry.field ?? entry.numberLink;
      if (focus) target?.focus({ preventScroll: true });
      if (target) positionForReveal(scroller, target);
    }

    const initialSide = entries.get(section.first)?.[0]?.index ?? 0;
    showSide(initialSide);
    update();
    return { update, reveal };
  }

  Object.assign(HSKTest, { renderAnswerSheet });
})();
