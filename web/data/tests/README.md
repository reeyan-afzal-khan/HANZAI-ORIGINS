# The mock test library

Everything the Test tab sits: 220 past HSK papers, their pictures, their recordings and the official answer sheets. It came from the HSK Logbook app.

| Folder | Holds |
| --- | --- |
| `papers/hsk1/` … `papers/hsk6/` | one data file per paper, and the paper's `pictures/` |
| `listening/hsk1/` … `listening/hsk6/` | one recording per paper, `<id>.webm` (Opus, 32 kbit/s mono) |
| `listening/manifest.js` | every recording: its paper, file, length in seconds and size in bytes |
| `assets/` | the answer sheets (`sheets/`, the printed sheets drawn again as SVG, and `sheets.js`, where each answer goes on them), the HSK 1–2 pinyin (`pinyin.js`) and the worked examples' pictures (`examples/`) |
| `sources/tests/` (at the repository root) | local only, never committed or published: the HSK guide, the booklet scans the papers were typed from, and the untouched picture scans |

A data file is the JSON the paper was typed as, inside one call that names the file:

```js
HSKDATA("tests/papers/hsk1/H11220", {
  "id": "H11220",
  …
});
```

The name is the file's path under the site without `.js`, and it has to match: the page loads a paper with a script tag (`loadData` in `js/core.js`), so it opens from disk, over http and in the Android app alike, and the name is how the page knows which file arrived. `listening/manifest.js` and the two tables in `assets/` are wrapped the same way. Inside the call everything is plain JSON. The app builds the same exam interface for every paper with `js/test/exam-model.js`.

## The papers

Each level contains one data file per paper and a directory of question images.

```
papers/
├── hsk1/            36 papers, 40 questions each
│   ├── H10000.js
│   ├── H10901.js
│   ├── …
│   └── pictures/    1–5's and 21–25's pictures (H11220-3.jpg), 6–10's three each (H11220-7A.jpg …), the sets for 11–15 and 26–30 (H11220-11A.jpg …)
├── hsk2/            33 papers, 60 questions each
│   ├── H20000.js
│   ├── H20901.js
│   ├── …
│   └── pictures/    1–10's pictures (H21220-3.jpg), and each picture of the sets for 11–15, 16–20 and 36–40 (H21220-11A.jpg …)
├── hsk3/            38 papers, 80 questions each
│   ├── H30000.js
│   ├── H31001.js
│   ├── …
│   └── pictures/    each picture of a paper's two sets, cut from its pages: H31001-1A.jpg … -1F (1–5), -2A … -2E (6–10)
├── hsk4/            35 papers, 100 questions each
│   ├── H40000.js
│   ├── H41001.js
│   ├── …
│   └── pictures/    the picture each of 96–100 is written about: H41001-96.jpg … -100
├── hsk5/            40 papers, 100 questions each
│   ├── H51000.js
│   ├── …
│   └── pictures/    a passage's illustration, by its first question (H51001-71.jpg), and composition 100's picture (H51001-100.jpg)
└── hsk6/            38 papers, 101 questions each
    ├── H60000.js
    ├── …
    └── pictures/    a passage's illustration, by its first question: H61001-71.jpg, -76, -81 …
```

Identical pictures share a file even across levels. For example, an HSK 3 question can reference `H11332-3.jpg` in `hsk1/pictures/`. The level in the file name determines its folder. Use distinct files for distinct pictures, including different readings on otherwise identical clock faces.

Images consist of individual photographs, drawings, and passage illustrations. Crop scans to the edges of each image and preserve their legibility. Many images are about 300 pixels on their longest side, which reflects the source booklet's resolution.

Fifty papers survive only as camera scans of printed booklets. Their pictures are cleaned for print: the halftone screen is softened, the paper is levelled to white and the ink to black, specks are removed, and each picture is trimmed with an even margin. When a scanned picture is the same photograph as a clean one from another paper, the scanned paper references the clean file instead. The untouched scans are kept in `sources/tests/picture-originals/` at the repository root, which is not published.

A file is named by the paper's code as printed on it (`H41001`, or `H51553B` for a lettered variant). Each level is sat differently, and the file follows the exam:

|                   | HSK 1                                             | HSK 2                                             | HSK 3                                             | HSK 4                                             | HSK 5                                          | HSK 6                                            |
| ----------------- | ------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------ |
| Listening         | 15 min: 1–5 a phrase judged against a picture (√ ×); 6–10 one of three pictures (A–C); 11–15 a dialogue matched to a picture (A–F); 16–20 A–C | 25 min: 1–10 a sentence judged against a picture (√ ×); 11–20 a dialogue matched to a picture (A–F, A–E); 21–35 A–C | 35 min: 1–10 a dialogue matched to a picture (A–F, A–E); 11–20 a statement, true or false (√ ×); 21–40 A–C | 30 min: 1–10 a statement, true or false (√ ×); 11–45 A–D | 30 min: 1–45 A–D                         | 35 min: 1–15 the statement that matches what was heard; 16–30 interviews; 31–50 passages — all A–D |
| Reading           | 17 min: 21–25 a picture and a word, judged (√ ×); 26–30 a sentence matched to a picture (A–F); 31–35 the answer to a question (A–F); 36–40 a blank filled from a bank of six words (A–F) | 22 min: 36–40 a sentence matched to a picture (A–F); 41–45 a blank filled from a bank of six words (A–F); 46–50 a ★ statement judged against a short text (√ ×); 51–60 the sentence that goes with another (A–F, A–E) | 30 min: 41–50 the sentence that goes with another (A–F, A–E); 51–60 a blank filled from a bank of six words (A–F); 61–70 a text and a question, A–C | 40 min: 46–55 a blank filled from a bank of six words (A–F); 56–65 three sentences to order (BCA); 66–85 a text and a question | 45 min: 46–60 cloze passages; 61–70 statements; 71–90 passages | 50 min: 51–60 the sentence with a mistake; 61–70 the group of words that fills a sentence's blanks; 71–80 five sentences into a passage's five gaps (A–E); 81–100 passages |
| Writing           | none                                              | none                                              | 15 min: 71–75 words to order; 76–80 the character for the pinyin over a blank | 25 min: 86–95 words to order; 96–100 a sentence about a picture, with a word | 40 min: 91–98 words to order; 99–100 compositions | 45 min: 101 an article to read and summarise in about 400 characters |

## The file

The parts come in the order they are sat, the answer key last. Every question carries its own number `n`; options are in order, A–D (A–C at HSK 2 and 3, A–F for a bank). Paragraphs in a text are `\n`.

HSK 1 and 2 print pinyin over every line. None of it is kept: the app sets its own over the Chinese, read off the syllabus the way every other reading in it is, so a paper file holds the characters alone.

### HSK 1

```jsonc
{
  "id": "H11220",
  "level": "1",
  "listening": [
    {"n": 1, "kind": "tf", "picture": "H11220-1.jpg"},             // 1–5: the phrase heard, judged against this picture
    {"n": 6, "pictures": ["H11220-6A.jpg", "H11220-6B.jpg", "H11220-6C.jpg"]},   // 6–10: one of three pictures
    {"n": 16, "options": ["星期一", "星期三", "星期四"]}           // 16–20: A–C
  ],
  "match": [                        // the picture sets, heard (11–15) or read (26–30), as at HSK 2
    {"from": 11, "to": 15, "letters": "ABCDEF", "pictures": ["H11220-11A.jpg", …], "questions": [{"n": 11}, …]},
    {"from": 26, "to": 30, "letters": "ABCDEF", "pictures": ["H11220-26A.jpg", …], "questions": [{"n": 26, "text": "你想吃哪一个？"}, …]}
  ],
  "words": [                        // 21–25: a picture and the word printed by it, judged
    {"n": 21, "kind": "tf", "picture": "H11220-21.jpg", "word": "菜"}
  ],
  "replies": [                      // 31–35: questions, and the six answers A–F (F is the worked example's)
    {"from": 31, "to": 35, "options": ["椅子上。", "没呢。", "几本书。", "25岁。", "钱小姐。", "好的，谢谢！"],
     "questions": [{"n": 31, "text": "这些衣服是谁买的？"}, …]}
  ],
  "bank": [                         // 36–40: six words, five sentences, the blank （　　）
    {"from": 36, "to": 40, "options": ["哪儿", "不", "出租车", "名字", "做", "有"], "questions": [{"n": 36, "text": "对不起，能请你坐那儿吗？这儿（　　）人了。"}, …]}
  ],
  "answers": {"1": "√", …, "6": "C", …, "11": "A", …, "21": "×", …, "40": "A"}
}
```

H11555D question 9 shares the pictures from H11226 question 6. H11555D question 10 shares the pictures from H11335 question 7.

### HSK 2

```jsonc
{
  "id": "H21220",
  "level": "2",
  "listening": [
    {"n": 1, "kind": "tf", "picture": "H21220-1.jpg"},            // 1–10: the sentence heard, judged against this picture
    {"n": 21, "options": ["医生", "服务员", "汉语老师"]}            // 21–35: A–C
  ],
  "match": [                        // the picture sets, heard (11–20) or read (36–40)
    {"from": 11, "to": 15, "letters": "ABCDEF", "pictures": ["H21220-11A.jpg", …], "questions": [{"n": 11}, …]},
    {"from": 16, "to": 20, "letters": "ABCDE", "pictures": ["H21220-16A.jpg", …], "questions": [{"n": 16}, …]},
    {"from": 36, "to": 40, "letters": "ABCDEF", "pictures": ["H21220-36A.jpg", …],
     "questions": [{"n": 36, "text": "这个送给你，希望你能喜欢。"}, …]}   // a read set's questions carry their sentences
  ],
  "bank": [                         // 41–45: six words, five sentences, the blank （　　）
    {"from": 41, "to": 45, "options": ["所以", "慢", "比", "送", "贵", "大家"], "questions": [{"n": 41, "text": "今天的课就上到这儿，（　　）还有什么问题吗？"}]}
  ],
  "judge": [                        // 46–50: a short text, and the ★ statement to judge against it
    {"n": 46, "text": "他们学校很大，有100多个老师和2000多个学生。", "statement": "他们学校有100多个学生。"}
  ],
  "replies": [                      // 51–60: as at HSK 3
    {"from": 51, "to": 55, "options": ["你和你妻子是怎么认识的？", "…"], "questions": [{"n": 51, "text": "她从7岁就开始学习跳舞。"}]}
  ],
  "answers": {
    "1": "×", …, "11": "F", …, "21": "A", …, "46": "×", …, "60": "B"
  }
}
```

### HSK 3

```jsonc
{
  "id": "H31001",
  "level": "3",
  "match": [                        // 1–10: a picture set, one picture to each dialogue heard
    {"from": 1, "to": 5, "letters": "ABCDEF",          // six pictures; the one left over is the paper's example
     "pictures": ["H31001-1A.jpg", "H31001-1B.jpg", "H31001-1C.jpg", "H31001-1D.jpg", "H31001-1E.jpg", "H31001-1F.jpg"],   // one a letter, in pictures/
     "questions": [{"n": 1}, {"n": 2}, {"n": 3}, {"n": 4}, {"n": 5}]},
    {"from": 6, "to": 10, "letters": "ABCDE", "pictures": ["H31001-2A.jpg", …], "questions": […]}
  ],
  "listening": [
    {"n": 11, "kind": "tf", "text": "北京话和普通话是相同的。"},      // 11–20: the statement, judged true or false
    {"n": 21, "options": ["迟到了", "生病了", "生气了"]}              // 21–40: A–C
  ],
  "replies": [                      // 41–50: sentences, and the five or six that go with them
    {"from": 41, "to": 45,
     "options": ["太好了！需要我帮忙吗？", "…", "…", "…", "当然。我们先坐公共汽车，然后换地铁。", "…"],   // A–F; E is the paper's example
     "questions": [{"n": 41, "text": "我的作业早就完成了。"}]}
  ],
  "bank": [                         // 51–60: as at HSK 4 — six words, five sentences, the blank （　　）
    {"from": 51, "to": 55, "options": ["…", "…", "…", "…", "声音", "…"], "questions": [{"n": 51, "text": "…（　　）…"}]}
  ],
  "passages": [                     // 61–70: a short text and one question, A–C
    {"from": 61, "to": 61, "text": "人们常说：今天工作不努力，明天努力找工作。",
     "questions": [{"n": 61, "q": "这句话的意思主要是：", "options": ["…", "…", "…"]}]}
  ],
  "sentences": [                    // 71–75: words to put in order
    {"n": 71, "words": ["弟弟", "笑了", "高兴地"]}
  ],
  "characters": [                   // 76–80: a character left out, its pinyin printed over the blank
    {"n": 76, "text": "医院离这儿很远，我们坐（　　）租车去吧。", "pinyin": "chū"}
  ],
  "answers": {
    "1": "F", …, "11": "√", …, "21": "B", …, "71": "弟弟高兴地笑了。", …, "76": "出", …
  }
}
```

### HSK 5

```jsonc
{
  "id": "H51553B",
  "level": "5",
  "listening": [                    // 1–45: options only — the recording is the material
    {"n": 1, "options": ["3月初", "3月15号", "4月中旬", "4月底"]}
  ],
  "cloze": [                        // 46–60: a passage with numbered blanks, three or four each
    {
      "from": 46, "to": 48,
      "text": "…黄色可视性高，可以唤起人们的危险意识。（46），这并不是…",   // use （n） for each numbered blank
      "questions": [{"n": 46, "options": ["然而", "不然", "可见", "从此"]}]
    }
  ],
  "statements": [                   // 61–70: a short text and four statements about it
    {"n": 61, "text": "用茶量的多少与…", "options": ["花茶在南方更受欢迎", "…", "…", "…"]}
  ],
  "passages": [                     // 71–90: a passage with two to five questions
    {
      "from": 71, "to": 74,
      "text": "…",
      "figure": "H51001-71.jpg",      // the picture printed with it, in pictures/ — where the paper has one
      "questions": [{"n": 71, "q": "关于孔融，可以知道什么？", "options": ["家住洛阳", "…", "…", "…"]}]
    }
  ],
  "sentences": [                    // 91–98: words to put in order
    {"n": 91, "words": ["锻炼", "健身房", "去", "他", "偶尔", "会"]}
  ],
  "compositions": [                 // 99–100: a word list to write from, and a picture
    {"n": 99, "prompt": "请结合下列词语（要全部使用，顺序不分先后），写一篇80字左右的短文。", "words": ["挑战", "自信", "困难", "关键", "收获"]},
    {"n": 100, "prompt": "请结合这张图片写一篇80字左右的短文。", "picture": "H51001-100.jpg"}
  ],
  "answers": {                      // the key — see below
    "1": "C", "2": "B", …, "91": "他偶尔会去健身房锻炼。", …
  }
}
```

### HSK 4

```jsonc
{
  "id": "H41001",
  "level": "4",
  "listening": [                    // 1–10: the statement read out, judged true or false
    {"n": 1, "kind": "tf", "text": "飞机还没起飞。"},
    {"n": 11, "options": ["办签证", "去学校", "打网球", "打羽毛球"]}   // 11–45: A–D
  ],
  "bank": [                         // 46–55: two banks of six words, five sentences each
    {
      "from": 46, "to": 50,
      "options": ["禁止", "海洋", "推迟", "坚持", "顺便", "估计"],   // A–F; the one left over is the paper's example
      "questions": [{"n": 46, "text": "你去买啤酒吗？（　　）帮我买一盒牛奶吧。"}]   // the blank is （　　）
    }
  ],
  "order": [                        // 56–65: three sentences to put in order; the key is their letters, "BCA"
    {"n": 56, "parts": ["她就给我留下了极深的印象", "那就是她特别热情、特别友好", "第一次和王小姐见面"]}
  ],
  "passages": [                     // 66–85: a short text and one question (two for a "80-81." text)
    {
      "from": 66, "to": 66,
      "text": "小时候弟弟比我矮…",
      "questions": [{"n": 66, "q": "根据这句话，可以知道现在：", "options": ["我一米八", "…", "…", "…"]}]
    }
  ],
  "sentences": [                    // 86–95: words to put in order
    {"n": 86, "words": ["音乐", "喜欢", "流行", "他", "听"]}
  ],
  "pictures": [                     // 96–100: a word to write a sentence with, about a picture
    {"n": 96, "word": "试", "picture": "H41001-96.jpg"}   // the picture, in pictures/
  ],
  "answers": {
    "1": "√", "2": "×", …, "46": "E", …, "56": "BCA", …, "86": "他喜欢听流行音乐。", …
  }
}
```

### HSK 6

```jsonc
{
  "id": "H61001",
  "level": "6",
  "listening": [                    // 1–50: options only — the recording is the material
    {"n": 1, "options": ["他们去动物园了", "他们遇到了老虎", "生物学家吓晕了", "经济学家一直在跑"]}
  ],
  "errors": [                       // 51–60: four sentences, one of them with a mistake in it
    {"n": 51, "options": ["秋天是北京一年中最美好的季节。", "…", "…", "…"]}
  ],
  "gaps": [                         // 61–70: a sentence with three to five blanks, and four groups of words
    {"n": 61,
     "text": "高中生与初中生相比，在做出判断和决定前能更多地（　　）各种事实和可能性，（　　）行动的各种可能后果…",   // a blank is （　　）
     "options": ["考察　预料　明显", "考虑　预计　迅速", "考验　预见　充分", "思考　预测　显著"]}   // the words of a group are apart by 　(U+3000)
  ],
  "blanks": [                       // 71–80: two passages of five gaps, five sentences A–E to fill them
    {"from": 71, "to": 75,
     "text": "…一点儿也没少啊，（71），无人动过鱼。…",            // a gap is its own number in brackets
     "options": ["地球重力的地区差异", "…", "…", "…", "…"],       // A–E, one to each gap
     "figure": "H61001-71.jpg",                                  // the picture printed with the passage, in pictures/
     "questions": [{"n": 71}, {"n": 72}, {"n": 73}, {"n": 74}, {"n": 75}]}
  ],
  "passages": [                     // 81–100: five passages, four questions each
    {"from": 81, "to": 84, "text": "…", "figure": "H61001-81.jpg",
     "questions": [{"n": 81, "q": "根据第1段，我经常失望是因为：", "options": ["车里太挤", "…", "…", "…"]}]}
  ],
  "summary": [                      // 101: the article to read, then write up — not marked
    {"n": 101, "prompt": "请把这篇文章缩写成一篇短文，字数为400字左右，标题自拟。只需复述文章内容，不需加入自己的观点。",
     "text": "有位医生年纪大了，但是他的医术非常高明…"}
  ],
  "answers": {
    "1": "D", …, "71": "D", …, "100": "C"      // 101 is a piece of writing and has no key
  }
}
```

## The answer key

`answers` maps every automatically marked question number to its accepted answer. Each answer uses the format for its question type.

| Questions                        | Written as        |
| -------------------------------- | ----------------- |
| a four-way choice                | `"11": "B"`       |
| HSK 1 · 1–5 and 21–25, true or false | `"1": "√"` or `"1": "×"` |
| HSK 1 · 6–10 and 16–20, three-way | `"6": "C"` — A to C |
| HSK 1 · 11–15, 26–30, 31–35 and 36–40 | `"11": "A"` — A to F |
| HSK 2 · 1–10 and 46–50, true or false | `"1": "√"` or `"1": "×"` |
| HSK 2 · 11–20 and 36–40, the pictures; 41–45, the bank; 51–60, the replies | `"11": "F"` — A to F, or A to E for a set of five |
| HSK 2 · 21–35, three-way          | `"21": "A"` — A to C |
| HSK 3 · 21–40 and 61–70, three-way | `"21": "B"` — A to C |
| HSK 3 · 1–10, the pictures       | `"1": "F"` — A to F for 1–5, A to E for 6–10 |
| HSK 3 · 11–20, true or false     | `"11": "√"` or `"11": "×"` |
| HSK 3 · 41–50, the replies       | `"41": "C"` — A to F for 41–45, A to E for 46–50 |
| HSK 3 · 76–80, the characters    | `"76": "出"` — or two the key accepts, `"80": "元/圆"` |
| HSK 4 · 1–10, true or false      | `"1": "√"` or `"1": "×"` (✓ ✗ T F 对 错 are read the same) |
| HSK 4 · 46–55, the bank          | `"46": "E"`       |
| HSK 4 · 56–65, the order         | `"56": "BCA"`     |
| HSK 6 · 71–80, the five sentences | `"71": "D"` — A to E |
| the sentences (HSK 3 · 71–75, HSK 4 · 86–95, HSK 5 · 91–98) | `"86": "他喜欢听流行音乐。"` — marked on its characters alone, so punctuation does not matter; two orders the key accepts go with a slash, `"他终于同意了。/终于他同意了。"` |
| the writing (HSK 4 · 96–100, HSK 5 · 99–100, HSK 6 · 101) | no entry — nothing marks a piece of writing |

All 220 papers have answers for every automatically marked question. H31447 question 15 was verified against its recording. The H51438 key was reconstructed from its paper and recording.

## Editing

After editing a paper, run the library checker from the repository root (`npm run check:papers` does the same).

```sh
node scripts/check-papers.mjs
```

The checker verifies question numbering, answer keys, pictures and recordings, and that every data file carries its own name. It also builds every paper through the shared exam model and checks that its questions and numbered blanks appear in order and its key scores correctly.

## Adding papers

1. Add the transcribed questions to `papers/hsk<level>/<id>.js` using an existing paper of that level as the template, renamed inside to `HSKDATA("tests/papers/hsk<level>/<id>", …)`. Compare OCR text against the source and record each automatically marked answer.
2. Add individual question images to `papers/hsk<level>/pictures/` and reference the files from the paper. For cloze passages, use `（n）` for each numbered blank.
3. Add `<id>.webm` under `listening/hsk<level>/`. Add its ID, level, file path, byte count, and duration in seconds to `listening/manifest.js`.
4. Run `node scripts/check-papers.mjs`. Open the paper in the app to verify that grouped questions, images, and listening playback match the source.
