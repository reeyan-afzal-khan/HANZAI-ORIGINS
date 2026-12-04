/* test/exam-booklet.js — draws the question booklet's pages and cover as the printed paper lays
   them out. Test tab; loaded by js/test.js. */
(() => {
  "use strict";
  const { CHINESE_LEVELS, element, SECTION_HEADINGS, SUMMARY_RULES } = HSKTest;

  const exampleRoot = HSKTest.asset("assets/examples/");

  function exampleImage(name) {
    const image = element("img", "hsk-pic");
    image.src = exampleRoot + name;
    image.alt = "Example picture";
    image.decoding = "async";
    return image;
  }

  function box(mark = "") {
    const value = element("span", "hsk-box", mark);
    if (!mark) value.setAttribute("aria-hidden", "true");
    return value;
  }

  function bracket(mark = "") {
    const value = element("span", "hsk-bracket", "（" + (mark ? "　" + mark + "　" : "　　　") + "）");
    if (!mark) value.setAttribute("aria-hidden", "true");
    return value;
  }

  function letter(value) {
    return element("span", "hsk-letter", value);
  }

  function range(from, to) {
    return from === to ? String(from) : from + "-" + to;
  }

  // Renders one printed page. The paper's own furniture (headings, 第…题 lines, worked examples,
  // footer) only appears where the printed booklet has it. The page renders into container;
  // scroller is the pane that scrolls (the pan and zoom viewport).
  function renderBookletPage(container, {
    scroller = container, paper, section, page, questionNumber, summaryRead = false, fromMemory = false, chinese, picture, onQuestion,
  }) {
    const level = Number(paper.level);
    const controls = new Map();
    const wrapper = element("div", "hsk-booklet");
    const leaf = element("article", "hsk-booklet-leaf");
    leaf.lang = "zh-Hans";
    leaf.dataset.level = String(level);
    leaf.dataset.task = page.task;

    const zh = (tag, className, text) => chinese(tag, className, text);

    function number(n, label = n + ".") {
      const control = element(onQuestion ? "button" : "span", "hsk-number", label);
      control.lang = "en";
      if (onQuestion) {
        control.type = "button";
        control.setAttribute("aria-label", "Question " + n + ": go to its answer");
        control.addEventListener("click", () => onQuestion(n));
      }
      controls.set(n, control);
      return control;
    }

    function speakerLine(line) {
      const row = element("p", "hsk-line");
      if (line.speaker) row.append(element("span", "hsk-speaker", line.speaker + "："));
      if (line.star) row.append(element("span", "hsk-star", "★"));
      if (line.before != null) {
        row.append(zh("span", "", line.before), bracket(line.answer), zh("span", "", line.after ?? ""));
      } else {
        row.append(zh("span", "", line.text));
      }
      return row;
    }

    function optionList(options, layout = "row") {
      const list = element("ul", "hsk-options hsk-options-" + layout);
      list.setAttribute("role", "list");
      for (const option of options) {
        const item = element("li", "hsk-option");
        item.append(letter(option.value), zh("span", "hsk-option-text", option.text));
        if (option.mark) item.append(element("span", "hsk-tick", option.mark));
        list.append(item);
      }
      return list;
    }

    // HSK 5-6 print answer choices one per line; lower levels print them across the line.
    function choiceLayout(options) {
      if (level >= 5) return options.every(({ text }) => Array.from(text).length <= 4) ? "row" : "stack";
      return options.some(({ text }) => Array.from(text).length > 14) ? "stack" : "row";
    }

    function exampleLabel() {
      return element("span", "hsk-example-label", "例如：");
    }

    function renderExample(example) {
      const block = element("div", "hsk-example hsk-example-" + example.type);
      block.setAttribute("aria-label", "Worked example");
      if (example.type === "set") {
        const body = element("div", "hsk-example-body");
        body.append(...example.lines.map(speakerLine));
        block.append(exampleLabel(), body, box(example.answer));
      } else if (example.type === "bank") {
        const body = element("div", "hsk-example-body");
        body.append(...example.lines.map((line) => speakerLine(line.before != null ? { ...line, answer: example.answer } : line)));
        block.append(exampleLabel(), body);
      } else if (example.type === "choice") {
        const body = element("div", "hsk-example-body");
        body.append(...example.lines.map(speakerLine), speakerLine(example.question));
        const options = example.options.map((text, index) => {
          const value = String.fromCharCode(65 + index);
          return { value, text, mark: value === example.answer ? "√" : "" };
        });
        body.append(optionList(options, choiceLayout(options)));
        block.append(exampleLabel(), body);
      } else if (example.type === "judge") {
        const body = element("div", "hsk-example-body");
        for (const item of example.items) {
          const entry = element("div", "hsk-example-item");
          const statement = element("p", "hsk-line hsk-statement");
          statement.append(element("span", "hsk-star", "★"), zh("span", "", item.statement), bracket(item.mark));
          entry.append(zh("p", "hsk-line", item.text), statement);
          body.append(entry);
        }
        block.append(exampleLabel(), body);
      } else if (example.type === "order") {
        const body = element("div", "hsk-example-body");
        body.append(optionList(example.parts.map((text, index) => ({ value: String.fromCharCode(65 + index), text })), "stack"));
        block.append(exampleLabel(), body, element("span", "hsk-answer-line", Array.from(example.answer).join(" ")));
      } else if (example.type === "sentence") {
        const body = element("div", "hsk-example-body");
        body.append(zh("p", "hsk-words", example.words.join("　")), zh("p", "hsk-answer-line", example.answer));
        block.append(exampleLabel(), body);
      } else if (example.type === "character") {
        const body = element("div", "hsk-example-body");
        const line = element("p", "hsk-line");
        const blank = element("ruby", "hsk-pinyin-blank");
        blank.append(example.answer, element("rt", "", example.pinyin));
        line.append(zh("span", "", example.before), "（", blank, "）", zh("span", "", example.after));
        body.append(line);
        block.append(exampleLabel(), body);
      }
      return block;
    }

    // Tables for the picture tasks of HSK 1-2, exactly as ruled on the printed page.
    function pictureTable(columns) {
      const table = element("table", "hsk-table hsk-table-" + page.task);
      const body = element("tbody");
      table.append(body);
      const example = page.example;
      if (page.task === "listenPictureJudge" && example?.type === "pictureJudge") {
        example.rows.forEach((row, index) => {
          const tr = element("tr", "hsk-table-example");
          if (index === 0) {
            const label = element("th", "hsk-table-number", "例如：");
            label.rowSpan = example.rows.length;
            tr.append(label);
          }
          const cell = element("td", "hsk-table-picture");
          cell.append(exampleImage(row.image));
          tr.append(cell, element("td", "hsk-table-mark", row.mark));
          body.append(tr);
        });
      } else if (page.task === "readPicture" && example?.type === "wordPicture") {
        example.rows.forEach((row, index) => {
          const tr = element("tr", "hsk-table-example");
          if (index === 0) {
            const label = element("th", "hsk-table-number", "例如：");
            label.rowSpan = example.rows.length;
            tr.append(label);
          }
          const cell = element("td", "hsk-table-picture");
          cell.append(exampleImage(row.image));
          tr.append(cell, zh("td", "hsk-table-word", row.word), element("td", "hsk-table-mark", row.mark));
          body.append(tr);
        });
      } else if (page.task === "listenPictures" && example?.type === "pictureChoice") {
        const tr = element("tr", "hsk-table-example");
        tr.append(element("th", "hsk-table-number", "例如："));
        example.images.forEach((image, index) => {
          const value = String.fromCharCode(65 + index);
          const cell = element("td", "hsk-table-choice");
          const caption = element("span", "hsk-choice-caption");
          caption.append(letter(value), element("span", "hsk-tick", value === example.answer ? "√" : ""));
          cell.append(exampleImage(image), caption);
          tr.append(cell);
        });
        body.append(tr);
      }
      for (const question of page.questions) {
        const tr = element("tr");
        const head = element("th", "hsk-table-number");
        head.append(number(question.n));
        tr.append(head);
        if (page.task === "listenPictures") {
          for (const option of question.options) {
            const cell = element("td", "hsk-table-choice");
            const caption = element("span", "hsk-choice-caption");
            caption.append(letter(option.value));
            cell.append(picture(option.image, "Question " + question.n + ", picture " + option.value), caption);
            tr.append(cell);
          }
        } else {
          const cell = element("td", "hsk-table-picture");
          if (question.picture) cell.append(picture(question.picture, "Question " + question.n));
          tr.append(cell);
          if (page.task === "readPicture") tr.append(zh("td", "hsk-table-word", question.prompt ?? ""));
          tr.append(element("td", "hsk-table-mark"));
        }
        body.append(tr);
      }
      table.dataset.columns = String(columns);
      return table;
    }

    function pictureSet(options) {
      const grid = element("div", "hsk-picture-set");
      grid.setAttribute("role", "list");
      for (const option of options) {
        const item = element("figure", "hsk-picture-set-item");
        item.setAttribute("role", "listitem");
        item.append(letter(option.value), picture(option.image, "Picture " + option.value));
        grid.append(item);
      }
      return grid;
    }

    function sentenceBank(options, stacked) {
      const list = element("ul", stacked ? "hsk-sentence-bank" : "hsk-word-bank");
      list.setAttribute("role", "list");
      for (const option of options) {
        const item = element("li");
        item.append(letter(option.value), zh("span", "", option.text));
        list.append(item);
      }
      return list;
    }

    function questionList(className = "") {
      const list = element("ol", "hsk-questions " + className);
      list.setAttribute("role", "list");
      return list;
    }

    function questionItem(question, ...content) {
      const item = element("li", "hsk-question");
      item.append(number(question.n));
      const body = element("div", "hsk-question-body");
      body.append(...content.filter(Boolean));
      item.append(body);
      return item;
    }

    function starLine(text, mark) {
      const line = element("p", "hsk-line hsk-statement");
      line.append(element("span", "hsk-star", "★"), zh("span", "", text));
      if (mark !== undefined) line.append(bracket(mark));
      return line;
    }

    function choiceOptions(question) {
      return question.options?.length ? optionList(question.options, choiceLayout(question.options)) : null;
    }

    function passageText(block) {
      const text = element("div", "hsk-passage");
      if (block.figure) {
        const figure = element("figure", "hsk-passage-figure");
        figure.append(picture(block.figure, "Illustration for questions " + range(block.from, block.to)));
        text.append(figure);
      }
      if (!block.passage) return text;
      if (block.passageParts) {
        const paragraph = zh("p", "hsk-passage-text");
        for (const part of block.passageParts) {
          if (typeof part === "string") paragraph.append(part);
          else {
            const gap = number(part.question, "（" + part.question + "）");
            gap.classList.add("hsk-gap");
            paragraph.append(gap);
          }
        }
        text.append(paragraph);
      } else {
        text.append(zh("p", "hsk-passage-text", block.passage));
      }
      return text;
    }

    function characterLine(question) {
      const line = element("p", "hsk-line");
      const parts = (question.prompt ?? "").split(/（[\s　]*）/u);
      parts.forEach((part, index) => {
        line.append(zh("span", "", part));
        if (index < parts.length - 1) {
          const blank = element("ruby", "hsk-pinyin-blank");
          blank.append("　　", element("rt", "", question.pinyin ?? ""));
          line.append("（", blank, "）");
        }
      });
      return line;
    }

    function renderContent() {
      const content = element("div", "hsk-content");
      const task = page.task;
      if (["listenPictureJudge", "listenPictures", "readPicture"].includes(task)) {
        content.append(pictureTable(task === "listenPictures" ? 4 : task === "readPicture" ? 4 : 3));
        return content;
      }
      for (const block of page.blocks) {
        if (block.kind === "set") {
          if (block.sharedOptions?.some(({ image }) => image)) content.append(pictureSet(block.sharedOptions));
          else if (task === "replies" && level === 1) {
            // HSK 1 prints questions and replies side by side, the example on the first row.
            const grid = element("div", "hsk-reply-grid");
            const rows = [];
            if (page.example) rows.push({ example: page.example });
            rows.push(...block.questions.map((question) => ({ question })));
            rows.forEach((row, index) => {
              const left = element("div", "hsk-reply-prompt");
              if (row.example) {
                left.append(exampleLabel(), ...row.example.lines.map(speakerLine));
              } else {
                left.append(number(row.question.n), zh("span", "", row.question.prompt ?? ""));
              }
              const option = block.sharedOptions[index];
              const right = element("div", "hsk-reply-option");
              if (option) right.append(letter(option.value), zh("span", "", option.text));
              grid.append(left, box(row.example?.answer ?? ""), right);
            });
            content.append(grid);
            continue;
          } else {
            content.append(sentenceBank(block.sharedOptions ?? [], task === "replies"));
          }
          if (page.example) content.append(renderExample(page.example));
          const list = questionList("hsk-questions-set");
          for (const question of block.questions) {
            const item = questionItem(question, question.prompt ? zh("p", "hsk-line", question.prompt) : null);
            if (task !== "bank") item.append(box());
            list.append(item);
          }
          content.append(list);
          continue;
        }
        if (block.kind === "passage") {
          if (task === "summary") {
            const rules = element("ol", "hsk-summary-rules");
            for (const rule of SUMMARY_RULES) rules.append(element("li", "", rule));
            content.append(rules);
            if (summaryRead) {
              content.append(passageText(block));
            } else {
              const item = element("p", "hsk-summary-collected");
              item.append(number(block.from), fromMemory ? "（阅读材料已收回，请把作文直接写在答题卡上。）" : "");
              content.append(item);
            }
            continue;
          }
          const multiple = block.from !== block.to;
          const group = element("section", "hsk-passage-group");
          if (multiple) group.append(element("p", "hsk-group-label", range(block.from, block.to) + "．"));
          if (multiple || task === "cloze" || task === "blanks") {
            group.append(passageText(block));
            if (task === "blanks") {
              group.append(sentenceBank(block.sharedOptions ?? [], true));
            } else {
              const list = questionList();
              for (const question of block.questions) {
                const prompt = question.prompt && task !== "cloze"
                  ? (level <= 4 ? starLine(question.prompt) : zh("p", "hsk-line", question.prompt)) : null;
                list.append(questionItem(question, prompt, choiceOptions(question)));
              }
              group.append(list);
            }
          } else {
            const [question] = block.questions;
            const list = questionList();
            list.append(questionItem(question, passageText(block),
              question.prompt ? (level <= 4 ? starLine(question.prompt) : zh("p", "hsk-line", question.prompt)) : null,
              choiceOptions(question)));
            group.append(list);
          }
          content.append(group);
          continue;
        }
      }
      const items = page.blocks.filter((block) => block.kind === "item").flatMap((block) => block.questions);
      if (!items.length) return content;
      if (page.example && !["listenMatch", "readMatch", "replies", "bank"].includes(task)) content.append(renderExample(page.example));
      const list = questionList("hsk-questions-" + task);
      for (const question of items) {
        if (task === "listenJudge") {
          list.append(questionItem(question, starLine(question.prompt ?? "", "")));
        } else if (task === "judge") {
          list.append(questionItem(question, zh("p", "hsk-line", question.context ?? ""), starLine(question.prompt ?? "", "")));
        } else if (task === "listenChoice" || task === "errors") {
          list.append(questionItem(question, question.prompt ? zh("p", "hsk-line", question.prompt) : null, choiceOptions(question)));
        } else if (task === "statements" || task === "gaps") {
          list.append(questionItem(question, zh("p", "hsk-passage-text", question.prompt ?? ""), choiceOptions(question)));
        } else if (task === "order") {
          const parts = question.parts.map((text, index) => ({ value: String.fromCharCode(65 + index), text }));
          const item = questionItem(question, optionList(parts, "stack"));
          item.append(element("span", "hsk-answer-line"));
          list.append(item);
        } else if (task === "sentences") {
          list.append(questionItem(question, zh("p", "hsk-words", question.words.join("　"))));
        } else if (task === "characters") {
          list.append(questionItem(question, characterLine(question)));
        } else if (task === "pictures") {
          const figure = element("figure", "hsk-write-picture");
          if (question.picture) figure.append(picture(question.picture, "Question " + question.n));
          const word = /“(.+)”/u.exec(question.prompt ?? "")?.[1] ?? "";
          figure.append(zh("figcaption", "", word));
          list.append(questionItem(question, figure));
        } else if (task === "compositions") {
          const words = question.words?.length ? zh("p", "hsk-words", question.words.join("、")) : null;
          const image = question.picture ? picture(question.picture, "Picture for question " + question.n) : null;
          if (image) image.classList.add("hsk-composition-picture");
          list.append(questionItem(question, zh("p", "hsk-line", question.prompt ?? ""), words, image));
        } else {
          list.append(questionItem(question, question.prompt ? zh("p", "hsk-line", question.prompt) : null, choiceOptions(question)));
        }
      }
      content.append(list);
      return content;
    }

    if (page.sectionStart) leaf.append(element("h3", "hsk-section", SECTION_HEADINGS[section.id] ?? section.titleZh));
    if (page.partStart) leaf.append(element("p", "hsk-part", page.titleZh));
    if (summaryRead) leaf.append(element("p", "hsk-part", "阅读材料"));
    if (page.range && !summaryRead) {
      const line = element("p", "hsk-range", "第" + range(page.range.from, page.range.to) + "题");
      if (page.range.direction) line.append("：" + page.range.direction);
      leaf.append(line);
    }
    const tableTasks = ["listenPictureJudge", "listenPictures", "readPicture"];
    const setTasks = ["listenMatch", "readMatch", "replies", "bank"];
    const content = renderContent();
    if (page.example && !summaryRead && !tableTasks.includes(page.task) && !setTasks.includes(page.task)
      && !content.querySelector(".hsk-example")) {
      content.prepend(renderExample(page.example));
    }
    leaf.append(content);
    const footer = element("footer", "hsk-footer", paper.id + " - " + page.printed);
    footer.lang = "en";
    leaf.append(footer);
    wrapper.append(leaf);
    container.replaceChildren(wrapper);

    let current;
    function updateQuestion(target, { focus = false, reveal = focus } = {}) {
      const control = controls.get(target);
      if (current !== control) {
        current?.removeAttribute("aria-current");
        control?.setAttribute("aria-current", "true");
        current = control;
      }
      if (!control) return;
      if (reveal) {
        const visible = scroller.getBoundingClientRect();
        const position = control.getBoundingClientRect();
        if (position.top < visible.top || position.bottom > visible.bottom) {
          scroller.scrollTop += position.top - visible.top - 16;
        }
        if (position.left < visible.left || position.right > visible.right) {
          scroller.scrollLeft += position.left - visible.left - 16;
        }
      }
      if (focus) control.focus({ preventScroll: true });
    }

    updateQuestion(questionNumber);
    return updateQuestion;
  }

  // The printed cover: title, level, paper code (样卷 for the sample papers) and the 注意 notice.
  function renderCoverPage(container, { paper, notes, candidate = "" }) {
    const wrapper = element("div", "hsk-booklet");
    const leaf = element("article", "hsk-booklet-leaf hsk-cover");
    leaf.lang = "zh-Hans";
    const title = element("header", "hsk-cover-title");
    title.append(
      element("p", "hsk-cover-name", "新汉语水平考试"),
      element("h3", "hsk-cover-level", "HSK（" + CHINESE_LEVELS[paper.level] + "级）"),
    );
    const code = element("p", "hsk-cover-code", paper.info?.sample ? "样　卷" : paper.id);
    code.lang = paper.info?.sample ? "zh-Hans" : "en";
    title.append(code);
    const notice = element("section", "hsk-cover-notice");
    notice.append(element("h4", "", "注　意"));
    const list = element("ol", "hsk-cover-notes");
    for (const note of notes) {
      const item = element("li", "", note.text);
      if (note.items) {
        const sub = element("ol", "hsk-cover-subnotes");
        for (const line of note.items) sub.append(element("li", "", line));
        item.append(sub);
      }
      list.append(item);
    }
    notice.append(list);
    const candidateLine = element("dl", "hsk-cover-candidate");
    candidateLine.append(element("dt", "", "姓名"), element("dd", "", candidate || "　"));
    const publisher = element("p", "hsk-cover-publisher", "中国　北京　国家汉办 / 孔子学院总部　编制");
    leaf.append(title, notice, candidateLine, publisher);
    wrapper.append(leaf);
    container.replaceChildren(wrapper);
  }

  Object.assign(HSKTest, { renderBookletPage, renderCoverPage });
})();
