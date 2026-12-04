/* check-papers.mjs — checks the Test tab's mock test library (web/data/tests/).
 *
 * Every paper, its pictures, its recording and its manifest entry, the answer
 * sheets, and every paper built through the app's own exam model and marked
 * against its key. Run it after editing a paper (web/data/tests/README.md):
 *
 *   node scripts/check-papers.mjs [--json]
 */
import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const webRoot = fileURLToPath(new URL("../web/", import.meta.url));
const dataRoot = join(webRoot, "data");
const testsRoot = join(dataRoot, "tests");
const testsDir = join(testsRoot, "papers");
const audioDir = join(testsRoot, "listening");
const answerCardDir = join(testsRoot, "assets");
// The source documents the papers were typed from: local only, outside the site.
const sourcesDir = fileURLToPath(new URL("../sources/tests/", import.meta.url));

/* The exam model is the app's own (js/test/), run here as the page runs it. */
const model = vm.createContext({ HSKTest: {} });
for (const name of ["exam-standards", "exam-model"]) {
  vm.runInContext(await readFile(join(webRoot, "js", "test", name + ".js"), "utf8"), model, { filename: name + ".js" });
}
const { buildExam, EXAM_FORMAT, scoreExam } = model.HSKTest;
const levels = [1, 2, 3, 4, 5, 6];
const markedCounts = [40, 60, 80, 95, 98, 100];
const paperId = /^H([1-6])\d{4}[A-Z]?$/;
const pictureName = /^H([1-6])\d{4}[A-Z]?-[\dA-Z]+\.(?:jpe?g|png|webp)$/;
const isText = value => typeof value === "string" && value.trim().length > 0;
const isObject = value => value && typeof value === "object" && !Array.isArray(value);
const isTextList = value => Array.isArray(value) && value.length > 0 && value.every(isText);

const issues = [];
const picturePromptDefaults = [];
let pictureReferences = 0;
let modelQuestions = 0;
let numberedBlanks = 0;
let mappedAnswerRows = 0;

async function fileNames(directory, { optional = false } = {}) {
  try {
    return (await readdir(directory, { withFileTypes: true }))
      .filter(entry => entry.isFile())
      .map(entry => entry.name)
      .sort();
  } catch (error) {
    if (!optional || error.code !== "ENOENT") issues.push(`Cannot list ${directory} (${error.code})`);
    return [];
  }
}

/* A data file is HSKDATA("<its path under data/, without .js>", <JSON>); —
   the name is what the page waits for, so it has to match where the file is. */
async function readData(path) {
  const name = path.slice(dataRoot.length + 1).replace(/\\/g, "/").replace(/\.js$/, "");
  try {
    const text = await readFile(path, "utf8");
    const match = /^HSKDATA\(("[^"]+"), ([\s\S]*)\);\s*$/.exec(text);
    if (!match) throw Object.assign(new Error(), { code: "not an HSKDATA file" });
    if (JSON.parse(match[1]) !== name) throw Object.assign(new Error(), { code: `named ${match[1]}, expected "${name}"` });
    return JSON.parse(match[2]);
  } catch (error) {
    issues.push(`Cannot read ${path} (${error.code ?? "invalid JSON"})`);
    return null;
  }
}

function isCardRectangle(value) {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isFinite)) return false;
  const [x, y, width, height] = value;
  return x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= 1.000001 && y + height <= 1.000001;
}

async function inspectAnswerCards(cardsByLevel) {
  const fieldsByLevel = new Map();
  for (const level of levels) {
    const cards = cardsByLevel?.[level];
    const sides = level <= 3 ? ["front"] : ["front", "back"];
    if (!Array.isArray(cards) || cards.length !== sides.length) {
      issues.push(`HSK ${level} has an invalid number of original answer card sides`);
      continue;
    }

    const questionFields = new Map();
    fieldsByLevel.set(level, questionFields);
    for (const [index, side] of sides.entries()) {
      const card = cards[index];
      const image = `sheets/hsk${level}-${side}.webp`;
      const file = await stat(join(answerCardDir, image)).catch(() => null);
      if (card?.image !== image || !file?.isFile() || file.size === 0 || !Number.isSafeInteger(card.width)
        || card.width <= 0 || !Number.isSafeInteger(card.height) || card.height <= 0 || !isObject(card.fields)
        || !isObject(card.numbers)) {
        issues.push(`HSK ${level} ${side} has an invalid original answer card`);
        continue;
      }
      for (const [number, fields] of Object.entries(card.fields)) {
        const n = Number(number);
        if (!Number.isInteger(n) || n < 1 || n > EXAM_FORMAT[level].questions || !isObject(fields)
          || !Object.keys(fields).length || !Object.entries(fields).every(([value, rectangle]) =>
            /^(?:[A-F√×]|write)$/u.test(value) && isCardRectangle(rectangle))) {
          issues.push(`HSK ${level} ${side} has invalid answer card positions for question ${number}`);
          continue;
        }
        const unnumbered = level === 6 && side === "back" && n === 101;
        if (!unnumbered && !isCardRectangle(card.numbers[n])) {
          issues.push(`HSK ${level} ${side} has no printed question number position for ${number}`);
        }
        if (questionFields.has(n) && !(level === 6 && n === 101)) {
          issues.push(`HSK ${level} repeats answer card positions for question ${n}`);
        }
        questionFields.set(n, fields);
      }

      const expectedGrids = level === 6 ? [[101, 20, side === "front" ? 3 : 22]]
        : level === 5 && side === "back" ? [[99, 16, 6], [100, 16, 6]] : [];
      for (const [n, columns, rows] of expectedGrids) {
        const grid = card.composition?.[n];
        if (!isCardRectangle(card.fields[n]?.write) || grid?.columns !== columns || grid?.rows !== rows) {
          issues.push(`HSK ${level} ${side} needs a ${columns} by ${rows} answer card grid for question ${n}`);
        }
      }
    }
  }
  return fieldsByLevel;
}

function normalizeWriting(text) {
  return text.normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");
}

function canOrderWords(answer, words) {
  if (!words.length) return answer.length === 0;
  return words.some((word, index) => answer.startsWith(word)
    && canOrderWords(answer.slice(word.length), [...words.slice(0, index), ...words.slice(index + 1)]));
}

function checkQuestion(question, group, key, id, level, report) {
  const n = question.n;
  if (n > markedCounts[level - 1]) {
    if (!isText(question.prompt) && !isText(question.word)) {
      if (level === 5 && n === 100 && isText(question.picture)) picturePromptDefaults.push(id);
      else report(`Question ${n} has no writing prompt`);
    }
    return;
  }
  if (!isText(key)) {
    report(`Question ${n} has no answer key`);
  }

  if (question.kind === "tf" || "statement" in question) {
    if (!isText(question.picture) && !isText(question.text)) report(`Question ${n} has no statement or picture`);
    if (isText(key) && !/^[√×✓✗TF对错]$/i.test(key.trim())) report(`Question ${n} has an invalid true/false key`);
    return;
  }
  if ("parts" in question) {
    if (!isTextList(question.parts) || question.parts.length !== 3) report(`Question ${n} has incomplete sentence-order parts`);
    if (isText(key) && [...key.trim().toUpperCase()].sort().join("") !== "ABC") report(`Question ${n} has an invalid sentence-order key`);
    return;
  }
  if ("words" in question) {
    if (!isTextList(question.words)) report(`Question ${n} has missing words to reorder`);
    else if (isText(key)) {
      const words = question.words.map(normalizeWriting);
      if (!key.split(/[/／]/).every(answer => canOrderWords(normalizeWriting(answer), words))) {
        report(`Question ${n} cannot be assembled from its words`);
      }
    }
    return;
  }
  if (level === 3 && n >= 76) {
    if (!isText(question.pinyin) || !isText(question.text)) report(`Question ${n} needs a pinyin prompt and sentence`);
    if (isText(key) && !/^\p{Script=Han}(?:[/／]\p{Script=Han})*$/u.test(key.trim())) report(`Question ${n} has an invalid character key`);
    return;
  }

  const choices = "options" in question ? question.options
    : question.pictures ?? group?.options ?? group?.pictures;
  if (!isTextList(choices) || choices.length < 3 || choices.length > 6) {
    report(`Question ${n} has missing or invalid choices`);
    return;
  }
  const letters = "ABCDEF".slice(0, choices.length);
  if (isText(key) && (key.trim().length !== 1 || !letters.includes(key.trim().toUpperCase()))) {
    report(`Question ${n} has a key outside its available choices`);
  }
}

function inspectPictures(value, pictureFiles, report) {
  if (Array.isArray(value)) {
    for (const entry of value) inspectPictures(entry, pictureFiles, report);
    return;
  }
  if (!isObject(value)) return;

  for (const [field, item] of Object.entries(value)) {
    const references = field === "picture" || field === "figure" ? [item]
      : field === "pictures" && Array.isArray(item) ? item.filter(name => typeof name === "string") : [];
    for (const reference of references) {
      if (field === "picture" && reference === true) continue;
      pictureReferences += 1;
      const match = typeof reference === "string" && pictureName.exec(reference);
      if (!match || !pictureFiles.get(Number(match[1])).has(reference)) report(`Missing picture ${String(reference)}`);
    }
    inspectPictures(item, pictureFiles, report);
  }
}

function inspectExam(paper, level, cardFields, report) {
  const format = EXAM_FORMAT[level];
  const marked = markedCounts[level - 1];
  let exam;
  try {
    exam = buildExam(paper);
  } catch (error) {
    report(`Cannot load the shared exam layout (${error.message})`);
    return;
  }

  let nextQuestion = 1;
  for (const section of exam.sections) {
    const first = nextQuestion;
    for (const page of section.pages) {
      const { questions, task, part } = page;
      const firstQuestion = questions[0]?.n;
      if (!isText(task) || !Number.isInteger(part) || part < 1 || !isText(page.directions)
        || page.first !== firstQuestion || page.last !== questions.at(-1)?.n) {
        report(`Question ${firstQuestion} has invalid exam layout metadata`);
      }

      const blockQuestions = (page.blocks ?? []).flatMap(block => block.questions);
      if (!page.blocks?.length || blockQuestions.length !== questions.length
        || blockQuestions.some((question, index) => question !== questions[index])) {
        report(`Questions ${page.first}–${page.last} have invalid page blocks in the exam layout`);
      }
      for (const block of page.blocks ?? []) {
        const from = block.questions[0]?.n;
        if (task === "cloze" || task === "blanks") {
          const gaps = (block.passageParts ?? []).filter(piece => typeof piece !== "string").map(piece => piece.question);
          if (gaps.length !== block.questions.length || gaps.some((n, index) => n !== block.questions[index].n)) {
            report(`Questions ${block.from}–${block.to} need a matching numbered blank (（n）) in the passage`);
          }
          numberedBlanks += gaps.length;
        }
        if ((task === "passages" || task === "summary") && !isText(block.passage)) {
          report(`Question ${from} has no passage in the exam layout`);
        }
        if (/(?:样卷|试卷|参考)\s*答案\s*(?:一\s*[、.．]?\s*)?听\s*力\s*[1１]\s*[.．、]\s*[A-F√×]/u.test(block.passage ?? "")) {
          report(`Question ${from} contains a listening answer key in the passage`);
        }
      }
      if (page.range && (!Number.isInteger(page.range.from) || page.range.from !== firstQuestion)) {
        report(`Question ${firstQuestion} has an invalid printed question range`);
      }
      if (page.example === null) report(`Question ${firstQuestion} has no unused option for the worked example`);

      for (const question of questions) {
        const { n, kind, options } = question;
        if (n !== nextQuestion) report(`Question ${n} appears where question ${nextQuestion} is expected`);
        nextQuestion += 1;
        if (kind === "choice" || kind === "tf") {
          const validOptions = options?.length >= 2 && options.every(option => isText(option.value)
            && (isText(option.text) || isText(option.image)));
          if (!validOptions || new Set(options.map(option => option.value)).size !== options.length) {
            report(`Question ${n} has invalid options in the exam layout`);
          }
        } else if (kind === "manual" && !isText(question.prompt)) {
          report(`Question ${n} has no writing prompt in the exam layout`);
        }

        if (cardFields) {
          const printed = cardFields.get(n);
          const expected = options?.map(({ value }) => value) ?? ["write"];
          if (expected.every(value => Object.hasOwn(printed ?? {}, value))) mappedAnswerRows += 1;
          else report(`Question ${n} has missing original answer card positions`);
        }
      }
    }
    if (section.first !== first || section.last !== nextQuestion - 1 || section.questionCount !== nextQuestion - first
      || section.minutes !== format[section.id]) {
      report(`Invalid ${section.id} section metadata in the exam layout`);
    }
  }
  const count = nextQuestion - 1;
  if (count !== format.questions || exam.questionCount !== count) report("Incorrect question count in the shared exam layout");
  modelQuestions += count;

  const responses = Object.fromEntries(Object.entries(paper.answers ?? {}).map(([n, key]) => [
    n, String(key).split(/[/／]/u)[0],
  ]));
  const score = scoreExam(exam, responses, paper.answers);
  if (score.correct !== marked || score.total !== marked || score.manual !== format.questions - marked) {
    report("Answer key does not score correctly in the shared exam layout");
  }
}

function inspectPaper(paper, id, level, pictureFiles, cardFields, report) {
  if (!isObject(paper)) {
    report("Invalid paper data");
    return;
  }
  if (paper.id !== id || String(paper.level) !== String(level)) report("Paper ID or level differs from its path");
  if (!isObject(paper.answers)) report("Answer key is missing or invalid");

  const expected = EXAM_FORMAT[level].questions;
  const seen = new Set();
  for (const entries of Object.values(paper).filter(Array.isArray)) {
    for (const entry of entries) {
      if (!isObject(entry)) {
        report("Invalid section entry");
        continue;
      }
      const group = Array.isArray(entry.questions) ? entry : null;
      for (const question of group?.questions ?? [entry]) {
        const n = question?.n;
        if (!Number.isInteger(n) || n < 1 || n > expected) {
          report(`Invalid question number ${String(n)}`);
          continue;
        }
        if (seen.has(n)) report(`Duplicate question ${n}`);
        seen.add(n);
        checkQuestion(question, group, paper.answers?.[n], id, level, report);
      }
    }
  }
  const missing = Array.from({ length: expected }, (_, index) => index + 1).filter(n => !seen.has(n));
  if (missing.length) report(`Missing questions ${missing.join(", ")}`);
  for (const n of Object.keys(paper.answers ?? {})) {
    if (!/^[1-9]\d*$/.test(n) || Number(n) > markedCounts[level - 1] || !seen.has(Number(n))) {
      report(`Answer key refers to unmarkable or missing question ${n}`);
    }
  }
  inspectPictures(paper, pictureFiles, report);
  inspectExam(paper, level, cardFields, report);
}

const [manifest, audioNames, library, cardFieldsByLevel] = await Promise.all([
  readData(join(audioDir, "manifest.js")),
  fileNames(audioDir),
  Promise.all(levels.map(async level => {
    const directory = join(testsDir, `hsk${level}`);
    const sourceDirectory = join(sourcesDir, `hsk${level}`);
    const [papers, pictures, sources, recordings] = await Promise.all([
      fileNames(directory),
      fileNames(join(directory, "pictures")),
      fileNames(sourceDirectory, { optional: true }),
      fileNames(join(audioDir, `hsk${level}`), { optional: true }),
    ]);
    return { level, directory, papers: papers.filter(name => name.endsWith(".js")), pictures, sources, recordings };
  })),
  readData(join(answerCardDir, "sheets.js")).then(inspectAnswerCards),
  readData(join(answerCardDir, "pinyin.js")).then(pinyin => {
    if (!isObject(pinyin) || !Object.keys(pinyin).length) issues.push("The pinyin table (tests/assets/pinyin.js) is empty");
  }),
]);

const records = new Map();
const manifestEntries = Array.isArray(manifest?.recordings) ? manifest.recordings : null;
if (!manifestEntries) issues.push("Listening manifest has no recording list");
for (const record of manifestEntries ?? []) {
  const match = typeof record?.id === "string" && paperId.exec(record.id);
  if (!match) {
    issues.push(`Listening manifest has an invalid paper ID (${String(record?.id)})`);
    continue;
  }
  const { id, level, file, bytes, duration } = record;
  if (records.has(id)) issues.push(`${id} is repeated in the listening manifest`);
  records.set(id, record);
  const validFiles = [`${id}.webm`, `hsk${match[1]}/${id}.webm`];
  if (String(level) !== match[1] || !validFiles.includes(file) || !Number.isSafeInteger(bytes) || bytes <= 0
    || !Number.isFinite(duration) || duration <= 0) {
    issues.push(`${id} has invalid listening metadata`);
  }
}

const knownAudio = new Map();
for (const { directory, names, level } of [
  { directory: audioDir, names: audioNames },
  ...library.map(({ level, recordings }) => ({ directory: join(audioDir, `hsk${level}`), names: recordings, level })),
]) {
  for (const name of names.filter(name => name.endsWith(".webm"))) {
    const id = name.slice(0, -5);
    const match = paperId.exec(id);
    if (!match || (level !== undefined && Number(match[1]) !== level)) {
      issues.push(`${name} is in an invalid listening location`);
      continue;
    }
    if (knownAudio.has(id)) issues.push(`${id} has more than one listening file`);
    else knownAudio.set(id, join(directory, name));
  }
}
const pictureFiles = new Map(library.map(({ level, pictures }) => [level, new Set(pictures)]));
const seenPapers = new Set();
const perPaper = [];
for (const { level, directory, papers, sources } of library) {
  const sourceNames = new Set(sources);
  for (const name of papers) {
    const id = name.slice(0, -3);
    if (Number(paperId.exec(id)?.[1]) !== level) {
      issues.push(`Invalid paper filename hsk${level}/${name}`);
      continue;
    }
    const report = message => issues.push(`${id} ${message}`);
    seenPapers.add(id);
    const audio = knownAudio.get(id);
    const record = records.get(id);
    const audioStat = audio ? await stat(audio).catch(() => null) : null;
    if (!audioStat?.isFile() || audioStat.size === 0) report("has no playable listening file");
    if (!record) report("has no manifest entry");
    else if (audioStat && record.bytes !== audioStat.size) report("has a listening size different from its manifest entry");
    else if (audioStat && record.file === `hsk${level}/${id}.webm` && audio !== join(audioDir, record.file)) {
      report("listening manifest points to a different level directory");
    }
    perPaper.push({ id, level, sourcePdf: sourceNames.has(`${id}.pdf`) });
    inspectPaper(await readData(join(directory, name)), id, level, pictureFiles, cardFieldsByLevel.get(level), report);
  }
}
for (const id of records.keys()) {
  if (!seenPapers.has(id)) issues.push(`${id} is in the listening manifest but has no paper`);
}
for (const id of knownAudio.keys()) {
  if (!records.has(id)) issues.push(`${id}.webm has no listening manifest entry`);
}

const availableSources = perPaper.filter(paper => paper.sourcePdf).length;
const combinedSource = library.find(entry => entry.level === 5).sources.includes("HSK 5 - Past Papers.docx");

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({
    paperCount: perPaper.length,
    audioCount: knownAudio.size,
    manifestCount: records.size,
    pictureReferences,
    modelQuestions,
    numberedBlanks,
    mappedAnswerRows,
    standaloneSourcePdfs: availableSources,
    combinedHsk5Source: combinedSource,
    picturePromptDefaults,
    papers: perPaper,
    issues,
  }, null, 2));
} else {
  console.log(`${perPaper.length} papers · ${knownAudio.size} recordings · ${records.size} manifest entries · ${pictureReferences} picture references`);
  console.log(`${modelQuestions} questions and ${numberedBlanks} numbered blanks in the shared exam layout`);
  console.log(`${mappedAnswerRows} questions have original answer card positions`);
  // sources/tests/ is local only (never committed), so a fresh checkout has none to count.
  if (!library.some(entry => entry.sources.length)) {
    console.log("No sources/tests/ here (it is local only), so the source PDFs were not counted");
  } else {
    console.log(`${availableSources}/${perPaper.length} standalone source PDFs`);
    for (const level of levels) {
      const missing = perPaper.filter(paper => paper.level === level && !paper.sourcePdf).map(paper => paper.id);
      if (missing.length) console.log(`HSK ${level} without a standalone source PDF (${missing.length}): ${missing.join(", ")}`);
    }
  }
  if (combinedSource) console.log("The combined HSK 5 source DOCX is available in sources/tests/hsk5.");
  if (picturePromptDefaults.length) {
    console.log(`${picturePromptDefaults.length} HSK 5 picture compositions use the standard direction in place of an empty prompt.`);
  }
  for (const issue of issues) console.error(issue);
  console.log(issues.length ? `${issues.length} library issues` : "No missing questions, answer keys, listening files, or referenced pictures.");
}

process.exitCode = issues.length ? 1 : 0;
