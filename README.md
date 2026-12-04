# HANZAI-ORIGINS

An offline app for learning to read and write Chinese characters. Start with **Characters** to explore 3,000 HSK characters, their components and stroke order, and practise writing. Use **Read** to open an EPUB or paste Chinese text, look up words, and practise characters in context. Use **Test** to sit 220 past HSK papers (HSK 2.0, levels 1–6), timed and marked like the real exam, with every result kept in a logbook.

Progress stays on your device. Settings includes reading preferences, themes, Chinese fonts and the mock test papers' look.

## The character map

**Characters → Tree** draws a family as a map, left to right, and plays it as a
role-playing game's skill tree. Pick a radical from **Radicals** (or a character
from any entry) and the map shows:

- **Built from**: the parts of the core, where it has any (木 is 十 and 八).
- **Core**: the radical or character itself.
- **Tier I**: every character built on it, with its recipe on the link
  (氵 `+每` → 海): a card each for a small family, a group per HSK level for a
  big one.
- **Further tiers and words**: open a character (its `+N` knob, Space, or
  **Expand on map**) to see what is built on it in turn, and the words it writes.
  A word that uses two characters on the map, such as 海洋 from 海 and 洋, is
  linked from both, so separate paths meet in the vocabulary they make.
- **Words**: each character's list holds its HSK words and the common everyday
  words the official list leaves out, such as 你好 from 你 and 好, marked
  **Everyday**. A list shows its first six; **Show more** pages through the rest.
- **Also filed under**: every other character the radical index files under the
  radical, so a radical's map always shows all of its characters.
- **Word maps**: search a word (你好), or pick one in a list and press **Map this
  word** (or **G**), and the map shows how it is built: each character's parts,
  each character, then the word and the longer words it appears in. The panel
  explains it character by character: what each part brings (meaning or sound),
  how the parts sit, and the dictionary's account of the character.

- Every character is a skill: locked, ready, learned (★★) or mastered (★★★).
  One star comes from recognising it in a quest or meeting it in your deck, two
  from finishing its writing quest, three from mastering its card.
- A character opens once the one it is built on is learned: learn 木 and its
  first tier opens. A component with no entry of its own (氵, 扌) holds nothing
  back. A word is ready once all its characters are learned. **Train anyway**
  practises a locked character early.
- **Next quest**, over the map, always names what to learn next. A quest is a
  short study, recognition and guided-writing round. First recognition earns
  10 XP and first writing completion 20 XP per character; every 150 XP raises
  your scholar level (Novice, Apprentice, Initiate, Scribe…).

Press the search icon over the map (or **/**) to jump to a character, a word (你好), toneless
pinyin (nihao) or a radical (竹). Drag to pan, scroll or pinch to zoom, and use
the small map in the bottom-left corner for big families (tap it to enlarge it,
then tap or drag on it to move there). Keys: arrows move, **Space** opens a character on the map, **Enter**
opens its entry, **Q** starts its quest, **G** makes it the core, **+ −** zoom,
**0** fits the map, **Backspace** goes back.

Quest results belong to the active local profile. No account or server is required.

Explanations use the bundled dictionary and decomposition data. Sound resemblance
is labelled as a learning clue rather than a claim about historical origins.

## Mock tests

**Test** (`#test`) holds the HSK Logbook's mock tests: 220 archived HSK 2.0 papers
across levels 1–6, each with its recording. Choose a level to see your progress at
that level and its papers, grouped by year with the official sample paper (样卷)
first. Select a paper to see its timings and your history with it, then **Begin
test**.

- A test runs like the paper-based exam: five minutes for your details and the
  booklet's cover, then listening, timed answer transfer and reading; levels 3–6
  add writing, and HSK 6 gives ten minutes to read the summary passage. Each
  section closes when its time runs out, and you can't go back to an earlier one.
- During a test the booklet and the original answer card fill the window side by
  side (on a phone, switch between them). Click a mark to answer, click it again to
  erase it, and click a printed question number to move between booklet and card.
  Both papers pan and zoom like a PDF viewer (drag, wheel, pinch, **− +**, **Fit**
  or **0**). The paper can't be selected or copied, as in the exam room.
- A test is finished or cancelled as a whole. **Cancel test** discards it, leaving
  the tab asks you to cancel first, and reloading cancels it.
- The score report gives each section out of 100 and the total, as on the official
  report (pass: 120 of 200 for HSK 1–2, 180 of 300 for HSK 3–6), then **Results by
  part** and **Review answers**: every question with your answer, the key and why.
  Open writing tasks are left for self-review. The report has its own address,
  `#test/review/<entry>`.
- **Logbook** (`#test/logbook`) shows every level at a glance, your score trend
  against the pass mark, accuracy by part with the weakest marked, and the practice
  history, where **Log a session** records other practice.
- **Settings → Mock tests**: print-style (black and white) pictures, and whether
  the mouse wheel zooms or scrolls the papers.

The logbook is saved in the browser. On the published site it carries over from the
HSK Logbook app, which shared the same address (reeyan-afzal-khan.github.io); a
logbook belongs to the first profile, and each other profile keeps its own.

## Run and build

Install Node.js 22 or later (with npm). From the repository root:

```sh
npm install
npm run serve          # development preview with offline caching disabled
npm run build          # release/web/
npm run serve:release  # http://localhost:5179
npm run build:pages    # release/web/ for GitHub Pages
npm run check:papers   # check the mock test library
```

Edit the site in `release/web/` or open `release/web/index.html` directly. Run `npm run build` before publishing to refresh the offline cache and asset URLs in place. Generated app data is committed, so a normal web build does not require downloading or rebuilding the source data.

`npm run check:papers` checks every mock test paper: IDs, question numbering, answer keys, recordings, picture references and pinyin, then loads each paper into the exam model to check the question flow and scoring. The paper format is described in `release/web/tests/README.md`. The Test tab's code (`release/web/js/test/`) and stylesheet (`test.css`) load the first time the tab opens, so Characters and Read carry none of it.

The web app ships a Rust WebAssembly engine for the reader (word segmentation, annotated markup, text import and book analysis), the character tree, the character map (each character's word list and the map's layout) and the EPUB fallback decompressor. The page shell stays plain HTML in `release/web/index.html`, so the browser can draw it without waiting for the engine, and small pieces of markup such as the character grid are built in JavaScript, where crossing into WebAssembly would cost more than it saves. After editing files in `src/engine/`, run `rustup target add wasm32-unknown-unknown` and `npm run build:rust`. The generated engine is bundled as a local script so it also loads offline. Run `node tools/check-rust.mjs` in a full Git checkout to compare its output and book-analysis time with the pre-migration version, and the character map's word lists and layout with a plain JavaScript version.

## Project layout

```text
release/
  web/          Editable web app used by the browser, GitHub Pages and Capacitor
    tests/      Mock test papers, their pictures and recordings (about 1.4 GB)
  android/      Android project and Gradle wrapper
src/
  engine/       Rust WebAssembly engine
  data/         Source dictionaries, HSK lists and example sentences
  themes/       Source palettes, textures and logo
  tests/        A source recording kept out of the site
tools/          Build scripts, development server and verification tools
.github/        GitHub Pages workflow
```

Edit browser code in `release/web/`. Change dictionaries and artwork under `src/` and use the corresponding npm commands to regenerate the bundled assets. The root contains the npm manifest and lockfile, Capacitor configuration, Git ignore rules and this guide.

## Android

Install JDK 17 and Android SDK platform 34 with build-tools 34.0.0. Set `JAVA_HOME` and `ANDROID_HOME`, or configure the SDK in `release/android/local.properties`.

```sh
npm run android:sync
npm run android:open
npm run android:apk
```

The APK leaves out the mock tests (`release/web/tests/`, about 1.4 GB): `npm run android:sync` removes them from the synced copy, and the app loads papers, pictures and recordings from the published site instead, so the Test tab needs a connection on Android.

The debug APK is written to `release/android/app/build/outputs/apk/debug/`. The helper selects the Windows or Unix Gradle wrapper automatically. For a release, run `node tools/android.mjs assembleRelease` after syncing. Signing uses `release/android/keystore.properties`; keep signing keys private and backed up.

Keep versions aligned in `package.json`, `release/web/js/core.js`, and `release/android/app/build.gradle`; the web build checks them.

## Data and assets

```sh
npm run sources       # download dictionary sources
npm run data          # regenerate dictionary, characters and reading examples
npm run strokes       # offline stroke-order data
npm run themes
npm run icons
npm run fonts         # Python, fonttools and brotli required
```

The Pages workflow checks the mock test library, then builds and publishes `release/web/` on pushes to `main`. Each build stamps the page, scripts and service worker together to keep cached versions consistent. The service worker keeps the app and the data it has used for offline use, but not the recordings, which stream from the site.

The published site is about 1.4 GB, nearly all of it the recordings. GitHub documents 1 GB as the limit for a Pages site; the HSK Logbook site, with the same recordings, has been published at the same size (1.4 GB).

Keyboard shortcuts: `1` Characters, `2` Read, `3` Test, `4` Settings, `?` help. During a mock test the keys belong to the test.

## Checking the Pages build

`tools/check-pages.cjs` checks HTTP startup, worker-controlled reloads and offline
reloads. With Playwright configured as for `check-ui.cjs`, build Pages and run
`node tools/check-pages.cjs http://127.0.0.1:5185/web/ --verify --serve`.

## Sources

- HSK lists: [ivankra/hsk30](https://github.com/ivankra/hsk30), MIT.
- Glosses: CC-CEDICT via [complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary), CC BY-SA 4.0.
- Everyday words: [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cedict), CC BY-SA 4.0, ranked by [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (OpenSubtitles 2018), CC BY-SA 4.0.
- Stroke order: [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data).
- Character breakdowns: [Make Me A Hanzi](https://github.com/skishore/makemeahanzi), LGPL / Arphic.
- Frequency and radicals: [hanziDB](https://github.com/ruddfawcett/hanziDB.csv).
- Font licensing: `release/web/fonts/LICENSES.txt`.
