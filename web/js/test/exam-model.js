/* test/exam-model.js — turns a paper file into the exam the app sits (sections, parts, timings)
   and marks a set of answers against its key. Test tab; loaded by js/test.js. */
(() => {
  "use strict";
  const { CHINESE_PARTS, EXAMPLES, paperInfo, partDirection } = HSKTest;

  // The archived papers use the six-level HSK paper-test format.
  const EXAM_FORMAT = {
    1: { listening: 15, transfer: 3, reading: 17, writing: 0, questions: 40 },
    2: { listening: 25, transfer: 3, reading: 22, writing: 0, questions: 60 },
    3: { listening: 35, transfer: 5, reading: 30, writing: 15, questions: 80 },
    4: { listening: 30, transfer: 5, reading: 40, writing: 25, questions: 100 },
    5: { listening: 30, transfer: 5, reading: 45, writing: 40, questions: 100 },
    6: { listening: 35, transfer: 5, reading: 50, writing: 45, summaryRead: 10, questions: 101 },
  };

  const sections = [
    { id: "listening", title: "Listening", titleZh: "听力" },
    { id: "reading", title: "Reading", titleZh: "阅读" },
    { id: "writing", title: "Writing", titleZh: "书写" },
  ];

  const tasks = {
    listenPictureJudge: {
      source: "listening", kind: "tf", title: "Listen and judge",
      directions: "Decide whether the picture matches what you hear.",
    },
    listenJudge: {
      source: "listening", kind: "tf", title: "Listen and judge",
      directions: "Decide whether the statement matches what you hear.",
    },
    listenPictures: {
      source: "listening", title: "Choose a picture",
      directions: "Listen and select the matching picture.",
    },
    listenChoice: {
      source: "listening", title: "Listen and choose",
      directions: "Listen and select the best answer.",
    },
    listenMatch: {
      source: "match", title: "Match the pictures",
      directions: "Match what you hear to a picture from the set.",
    },
    readPicture: {
      source: "words", kind: "tf", title: "Judge the picture",
      directions: "Decide whether the word matches the picture.",
    },
    readMatch: {
      source: "match", title: "Match the pictures",
      directions: "Match the sentence to a picture from the set.",
    },
    replies: {
      source: "replies", title: "Match the sentences",
      directions: "Choose the sentence from the set that goes with the prompt.",
    },
    bank: {
      source: "bank", title: "Complete the sentences",
      directions: "Choose a word or phrase from the bank to fill the blank.",
    },
    judge: {
      source: "judge", kind: "tf", title: "Read and judge",
      directions: "Decide whether the statement is true based on the short text.",
    },
    passages: {
      source: "passages", title: "Read the passage",
      directions: "Read the passage and answer the question.",
    },
    cloze: {
      source: "cloze", title: "Complete the passage",
      directions: "Choose the answer that fits the numbered blank.",
    },
    statements: {
      source: "statements", title: "Choose a statement",
      directions: "Choose the statement supported by the short text.",
    },
    errors: {
      source: "errors", title: "Find the mistake",
      directions: "Select the sentence that contains an error.",
    },
    gaps: {
      source: "gaps", title: "Fill the blanks",
      directions: "Select the group of words that best completes the sentence.",
    },
    blanks: {
      source: "blanks", title: "Complete the passage",
      directions: "Choose a sentence from the set to fill the numbered blank.",
    },
    order: {
      source: "order", kind: "order", title: "Put the sentences in order",
      directions: "Select the sentences in order. Select a sentence again to remove it.",
    },
    sentences: {
      source: "sentences", kind: "sentence", title: "Arrange the words",
      directions: "Arrange the words to make a complete sentence.",
    },
    characters: {
      source: "characters", kind: "character", title: "Write the character",
      directions: "Write the Chinese character for the pinyin at the blank.",
    },
    pictures: {
      source: "pictures", kind: "manual", title: "Write from a picture",
      directions: "Write a sentence about the picture using the given word.",
    },
    compositions: {
      source: "compositions", kind: "manual", title: "Write a short essay",
      directions: "Write about 80 Chinese characters using the prompt below.",
      targetLength: 80,
    },
    summary: {
      source: "summary", kind: "manual", title: "Summarise the article",
      directions: "Read the article, then write a summary of about 400 Chinese characters.",
      targetLength: 400,
    },
  };

  function taskTitle(task) {
    return tasks[task]?.title ?? "";
  }

  // Each pair gives the last question and task of one printed part, in test order.
  const layouts = {
    1: [
      [[5, "listenPictureJudge"], [10, "listenPictures"], [15, "listenMatch"], [20, "listenChoice"]],
      [[25, "readPicture"], [30, "readMatch"], [35, "replies"], [40, "bank"]],
    ],
    2: [
      [[10, "listenPictureJudge"], [20, "listenMatch"], [30, "listenChoice"], [35, "listenChoice"]],
      [[40, "readMatch"], [45, "bank"], [50, "judge"], [60, "replies"]],
    ],
    3: [
      [[10, "listenMatch"], [20, "listenJudge"], [30, "listenChoice"], [40, "listenChoice"]],
      [[50, "replies"], [60, "bank"], [70, "passages"]],
      [[75, "sentences"], [80, "characters"]],
    ],
    4: [
      [[10, "listenJudge"], [25, "listenChoice"], [45, "listenChoice"]],
      [[55, "bank"], [65, "order"], [85, "passages"]],
      [[95, "sentences"], [100, "pictures"]],
    ],
    5: [
      [[20, "listenChoice"], [45, "listenChoice"]],
      [[60, "cloze"], [70, "statements"], [90, "passages"]],
      [[98, "sentences"], [100, "compositions"]],
    ],
    6: [
      [[15, "listenChoice"], [30, "listenChoice"], [50, "listenChoice"]],
      [[60, "errors"], [70, "gaps"], [80, "blanks"], [100, "passages"]],
      [[101, "summary"]],
    ],
  };

  const letters = "ABCDEF";
  const trueFalseOptions = [
    { value: "√", text: "√", label: "True" },
    { value: "×", text: "×", label: "False" },
  ];

  function textOptions(choices) {
    return choices.map((text, index) => ({ value: letters[index], text }));
  }

  function imageOptions(pictures, labels = letters) {
    return pictures.map((image, index) => ({ value: labels[index], text: "", image }));
  }

  function normaliseQuestion(row, task, sharedOptions) {
    const { kind = "choice", targetLength } = tasks[task];
    const question = { n: row.n, kind, markable: kind !== "manual" };
    const prompt = task === "summary" ? row.prompt || "请把这篇文章缩写成一篇400字左右的短文。"
      : row.prompt ?? row.statement ?? row.q ?? row.text ?? row.word;
    if (prompt) question.prompt = prompt;
    if (typeof row.picture === "string") question.picture = row.picture;
    if (targetLength) question.targetLength = targetLength;

    if (kind === "tf") {
      question.options = trueFalseOptions;
      if (row.statement) question.context = row.text;
    } else if (kind === "order") {
      question.parts = row.parts;
    } else if (kind === "sentence") {
      question.words = row.words;
    } else if (kind === "character") {
      question.pinyin = row.pinyin;
    } else if (kind === "manual") {
      if (row.word) question.prompt = `用“${row.word}”写一句话。`;
      if (task === "compositions" && !prompt && question.picture) {
        question.prompt = "请结合这张图片写一篇80字左右的短文。";
      }
      if (row.words) question.words = row.words;
    } else {
      question.options = sharedOptions ?? (row.pictures ? imageOptions(row.pictures) : textOptions(row.options ?? []));
    }
    return question;
  }

  function splitNumberedBlanks(passage, questions) {
    const numbers = new Set(questions.map(({ n }) => n));
    const parts = [];
    let start = 0;
    for (const match of passage.matchAll(/（([1-9]\d*)）/gu)) {
      const question = Number(match[1]);
      if (!numbers.has(question)) continue;
      if (start < match.index) parts.push(passage.slice(start, match.index));
      parts.push({ question });
      start = match.index + match[0].length;
    }
    if (!parts.length) return undefined;
    if (start < passage.length) parts.push(passage.slice(start));
    return parts;
  }

  // Question sets share a printed picture or sentence bank, and each opens with its own 第…题 line.
  const setTasks = new Set(["listenMatch", "readMatch", "replies", "bank"]);
  // Questions per printed page; long reading items fit fewer to a page.
  const pageCapacity = { statements: 3, gaps: 4, errors: 4, passages: 4, compositions: 2, summary: 1 };

  function partBlocks(rows, task, first, last) {
    const blocks = [];
    for (const row of rows) {
      if (row.questions) {
        const members = row.questions.filter(({ n }) => n >= first && n <= last).sort((a, b) => a.n - b.n);
        if (!members.length) continue;
        const sharedOptions = row.pictures ? imageOptions(row.pictures, row.letters) : row.options && textOptions(row.options);
        const passageParts = row.text && (task === "cloze" || task === "blanks")
          ? splitNumberedBlanks(row.text, members) : undefined;
        blocks.push({
          kind: setTasks.has(task) ? "set" : "passage",
          from: members[0].n,
          to: members.at(-1).n,
          ...(sharedOptions && { sharedOptions }),
          ...(row.text && { passage: row.text }),
          ...(passageParts && { passageParts }),
          ...(typeof row.figure === "string" && { figure: row.figure }),
          questions: members.map((question) => normaliseQuestion(question, task, sharedOptions)),
        });
      } else if (row.n >= first && row.n <= last) {
        const question = normaliseQuestion(row, task);
        blocks.push(task === "summary"
          ? { kind: "passage", from: row.n, to: row.n, passage: row.text, questions: [question] }
          : { kind: "item", from: row.n, to: row.n, questions: [question] });
      }
    }
    blocks.sort((a, b) => a.from - b.from);
    for (const block of blocks) {
      for (const question of block.questions) Object.defineProperty(question, "block", { value: block });
    }
    return blocks;
  }

  // Question sets and multi-question passages fill a page of their own. Runs of single questions are
  // spread evenly over as few pages as their capacity allows, so no page is left with one straggler.
  function paginate(blocks, task) {
    const limit = pageCapacity[task] ?? 5;
    const pages = [];
    let run = [];
    const flush = () => {
      const count = Math.ceil(run.length / limit);
      for (let page = 0, start = 0; page < count; page++) {
        const size = Math.ceil((run.length - start) / (count - page));
        pages.push(run.slice(start, start + size));
        start += size;
      }
      run = [];
    };
    for (const block of blocks) {
      if (block.kind === "set" || block.questions.length > 1) {
        flush();
        pages.push([block]);
      } else {
        run.push(block);
      }
    }
    flush();
    return pages;
  }

  // A question set's worked example answers with the one option its questions leave unused.
  function resolveExample(example, block, key) {
    if (!example || (example.type !== "set" && example.type !== "bank")) return example;
    const used = new Set(block?.questions.map(({ n }) => String(key?.[n] ?? "").trim().toUpperCase()));
    const unused = (block?.sharedOptions ?? []).map(({ value }) => value).filter((letter) => !used.has(letter));
    return unused.length === 1 ? { ...example, answer: unused[0] } : null;
  }

  function pagesForPart(rows, task, { level, part, partIndex, first, last, key }) {
    const definition = tasks[task];
    const direction = partDirection(level, partIndex);
    const examples = EXAMPLES[level] ?? {};
    return paginate(partBlocks(rows, task, first, last), task).map((blocks, index) => {
      const questions = blocks.flatMap((block) => block.questions);
      const page = {
        task,
        part: part + 1,
        title: definition.title,
        titleZh: `第${CHINESE_PARTS[part]}部分`,
        directions: definition.directions,
        partStart: index === 0,
        blocks,
        questions,
        first: questions[0].n,
        last: questions.at(-1).n,
      };
      const set = blocks[0].kind === "set";
      if (set || index === 0) {
        const from = set ? blocks[0].from : first;
        const to = set ? blocks[0].to : last;
        page.range = { from, to, direction };
        const example = resolveExample(examples[from], set ? blocks[0] : null, key);
        if (example) page.example = example;
      }
      return page;
    });
  }

  function buildExam(paper) {
    const level = String(paper.level);
    const format = EXAM_FORMAT[level];
    if (!format) throw new Error(`Unsupported HSK level ${level}`);

    let last = 0;
    let partIndex = 0;
    let printed = 0;
    const parts = [];
    const exam = {
      id: paper.id,
      level,
      info: paperInfo(paper.id),
      questionCount: format.questions,
      parts,
      sections: layouts[level].map((layout, sectionIndex) => {
        const section = sections[sectionIndex];
        const first = last + 1;
        const pages = layout.flatMap(([end, task], part) => {
          const start = last + 1;
          last = end;
          parts.push({ section: section.id, part: part + 1, task, title: tasks[task].title, first: start, last: end });
          return pagesForPart(paper[tasks[task].source] ?? [], task, {
            level, part, partIndex: partIndex++, first: start, last: end, key: paper.answers,
          });
        });
        const questionCount = last - first + 1;
        const numbers = pages.flatMap(({ questions }) => questions.map(({ n }) => n));
        if (numbers.length !== questionCount || numbers.some((number, index) => number !== first + index)) {
          throw new Error(`${paper.id} has incomplete or out-of-order ${section.id} questions`);
        }
        pages[0].sectionStart = true;
        for (const page of pages) page.printed = ++printed;
        return { ...section, minutes: format[section.id], first, last, questionCount, pages };
      }),
    };
    exam.pageCount = printed;
    return exam;
  }

  const trueFalseValues = {
    "√": "√", "✓": "√", "✔": "√", T: "√", TRUE: "√", "对": "√",
    "×": "×", "✗": "×", "✘": "×", X: "×", F: "×", FALSE: "×", "错": "×",
  };

  function answerText(value) {
    return (Array.isArray(value) ? value.join("") : String(value ?? "")).trim();
  }

  function normaliseAnswer(kind, value) {
    const text = answerText(value).normalize("NFKC");
    if (kind === "tf") return trueFalseValues[text.toUpperCase()] ?? "";
    if (kind === "sentence" || kind === "character") return text.replace(/[\s\p{P}]+/gu, "");
    return text.replace(/[\s\p{P}]+/gu, "").toUpperCase();
  }

  function scoreExam(exam, answers, key) {
    const items = {};
    const sectionScores = exam.sections.map((section) => {
      const stats = { id: section.id, title: section.title, correct: 0, total: 0, answered: 0, manual: 0 };
      for (const { questions } of section.pages) {
        for (const question of questions) {
          const { n, kind, markable } = question;
          const response = answerText(answers?.[n]);
          const expected = markable ? answerText(key?.[n]) : "";
          const accepted = expected.split(/[/／]/).map((value) => normaliseAnswer(kind, value)).filter(Boolean);
          let status = "unkeyed";
          if (response) stats.answered += 1;
          if (!markable) {
            stats.manual += 1;
            status = "manual";
          } else if (accepted.length) {
            stats.total += 1;
            const correct = accepted.includes(normaliseAnswer(kind, response));
            if (correct) stats.correct += 1;
            status = correct ? "correct" : response ? "incorrect" : "unanswered";
          }
          items[n] = { status, response, expected };
        }
      }
      return stats;
    });

    const totals = { correct: 0, total: 0, answered: 0, manual: 0 };
    for (const stats of sectionScores) {
      for (const key of Object.keys(totals)) totals[key] += stats[key];
    }
    const parts = (exam.parts ?? []).map(({ section, part, task, first, last }) => {
      const stats = { section, part, task, correct: 0, total: 0, answered: 0, manual: 0 };
      for (let n = first; n <= last; n++) {
        const item = items[n];
        if (!item) continue;
        if (item.response) stats.answered += 1;
        if (item.status === "manual") stats.manual += 1;
        else if (item.status !== "unkeyed") {
          stats.total += 1;
          if (item.status === "correct") stats.correct += 1;
        }
      }
      return stats;
    });
    return { ...totals, sections: sectionScores, parts, items };
  }

  // Each section is reported out of 100, as on the HSK score report. Sections without an answer key
  // (open writing tasks) are estimated from the sections that were marked.
  const PASS_MARKS = { 1: 120, 2: 120, 3: 180, 4: 180, 5: 180, 6: 180 };

  function scaledScore(level, sections) {
    const marked = sections.filter((section) => section.total > 0);
    const scores = Object.fromEntries(sections.map((section) => [section.id,
      section.total > 0 ? Math.round(section.correct / section.total * 100) : null]));
    const maximum = sections.length * 100;
    const sum = marked.reduce((total, section) => total + scores[section.id], 0);
    const estimated = marked.length < sections.length;
    const total = marked.length ? Math.round(estimated ? sum / marked.length * sections.length : sum) : 0;
    const pass = PASS_MARKS[level] ?? Math.round(maximum * .6);
    return { sections: scores, total, maximum, pass, passed: total >= pass, estimated };
  }

  Object.assign(HSKTest, { EXAM_FORMAT, taskTitle, buildExam, scoreExam, PASS_MARKS, scaledScore });
})();
