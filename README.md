# HANZAI-ORIGINS

<img src="web/icons/icon-512.png" alt="hanzai-origins" width="170" align="left" hspace="20" />

**An offline app for learning to read and write Chinese characters. Start with **Characters** to explore 3,000 HSK characters, their components and stroke order, and practise writing. Use **Read** to open an EPUB or paste Chinese text, look up words, and practise characters in context. Use **Test** to sit 220 past HSK papers (HSK 2.0, levels 1–6), timed and marked like the real exam, with every result kept in a logbook.**

**[Open the dashboard →](https://reeyan-afzal-khan.github.io/HANZAI-ORIGINS/)**

[Features](#features) · [Run and build](#run-and-build) · [Licences](#licences) · [HSK papers](#the-hsk-papers-and-recordings)

<br clear="left" />

## Features

- **Characters**: every HSK character with its readings, meanings, components and stroke order, and writing practice. **Tree** maps a radical's family as a skill tree: a character opens once the one it is built on is learned, through short recognition and writing quests.
- **Read**: open an EPUB or paste Chinese text, tap a word to look it up, and practise its characters in context.
- **Test**: 220 past HSK 2.0 papers with their recordings, sat as on paper. Five minutes for your details, then each section on its own clock, closing when time is up. As in the exam room, nothing keeps track for you: no count of answers, no flags, no jumping from a question to its answer. The score report gives each section out of 100 and shows every answer against the key, and the logbook keeps your history.
- No account and no backend: progress stays on your device. Press `?` in the app for its keyboard shortcuts.

## Run and build

The app is the static site in `web/`. It needs [Node.js](https://nodejs.org) 22 or later.

```powershell
.\scripts\setup.ps1    # Windows: checks Node.js and installs the npm packages
.\scripts\run.ps1      # serves web/ at http://localhost:5178 and opens it
```

On macOS and Linux, run `sh scripts/setup.sh`, then `sh scripts/run.sh`.

| Command | What it does |
| --- | --- |
| `npm run serve` | Development preview at http://localhost:5178, with offline caching off |
| `npm run serve:release` | The site as published, with its service worker, at http://localhost:5179 |
| `npm run build` | Stamps `web/` before publishing; the Pages workflow runs it on every push to `main` |
| `npm run check:papers` | Checks every mock test paper, answer key and recording |
| `npm run android:sync`, `android:apk` | Builds the Android app (JDK 17, Android SDK 34) |

The generated data in `web/` is committed, so nothing has to be downloaded to run, build or publish. The Android app leaves out the mock tests (about 1.4 GB) and loads them from the site. The paper format is described in [`web/data/tests/README.md`](web/data/tests/README.md).

## Licences

**This project.** Copyright © 2026 reeyan-afzal-khan. All rights reserved: the code, the interface and the content made for this project may not be copied, modified or redistributed without permission. See [`LICENSE`](LICENSE).

**Third-party material** keeps its own licence, and what this project adapted from share-alike or copyleft material is offered under the same licence as its source. Each item's copyright notice, licence text and changes are in [`web/licenses/`](web/licenses/NOTICES.md), and the fonts' in [`web/fonts/LICENSES.txt`](web/fonts/LICENSES.txt); both ship with the site and the app.

| Material | Used for | Licence |
| --- | --- | --- |
| [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | Word and character meanings | CC BY-SA 4.0 |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (OpenSubtitles 2018) | Ranking everyday words | CC BY-SA 4.0 |
| [complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) | HSK glosses and frequencies | MIT |
| [ivankra/hsk30](https://github.com/ivankra/hsk30) (the HSK 3.0 standard, GF 0025—2021) | Words, characters, grammar points | MIT |
| [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) `dictionary.txt` | Decompositions and etymologies | LGPL-3.0-or-later |
| [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) | Stroke order | Arphic Public License |
| [hanziDB](https://github.com/ruddfawcett/hanziDB.csv) | Frequency, stroke counts, radicals | MIT |
| [Hanzi Writer](https://github.com/chanind/hanzi-writer) 3.7.3 | Stroke animation and writing quizzes | MIT |
| Rust standard library | The WebAssembly engine | MIT or Apache-2.0 |
| [AR PL KaitiM GB](https://packages.debian.org/stable/fonts/fonts-arphic-gkai00mp) (文鼎PL简中楷) and [AR PL UKai](https://www.freedesktop.org/wiki/Software/CJKUnifonts) | Printed Kai and extended glyph coverage | Arphic Public License |
| [OpenCC-JS](https://github.com/nk2028/opencc-js) and [OpenCC data](https://github.com/nk2028/opencc-data) | Offline Simplified and Traditional reading modes | MIT and Apache 2.0 |
| [LXGW WenKai](https://github.com/lxgw/LxgwWenKai) | The few characters the Kai lacks | SIL OFL 1.1 |
| [Zhuque Fangsong](https://github.com/TrionesType/zhuque) | The bundled FangSong face | SIL OFL 1.1 |
| [Huiwen Mincho Improved](https://github.com/bosswnx/huiwenmincho-improved) (匯文明朝體, by 特里王) | The bundled Huiwen Mincho face | Its author's terms (free use and redistribution); fixes CC0 1.0 |
| [Resource Han Rounded](https://github.com/CyanoHao/Resource-Han-Rounded) (by Cyano Hao, from Source Han Sans) | The bundled rounded (Yuan) face | SIL OFL 1.1 |
| Fraunces, Archivo, Noto Serif SC | Interface type, loaded from Google Fonts | SIL OFL 1.1 |

## The HSK papers and recordings

`web/data/tests/` holds 220 past and sample HSK 2.0 papers (levels 1–6) with their recordings, pictures, answer keys and the official answer sheets. The papers were typed from the published booklets, the pictures cut from them (scans cleaned up), the answer sheets drawn again as vector pictures from scans of the printed ones, and the recordings re-encoded to save space.

**They are not this project's work and are not under its licence.** Their copyright stays with Hanban (now the Center for Language Education and Cooperation) and Chinese Testing International (CTI), who set and publish the HSK. Nothing here grants any right in them.

They are included on this basis:

- **Published for practice.** The exam's organisers published these papers and recordings for candidates to prepare with, and they are publicly available. This app uses them for that purpose only.
- **Free and non-commercial.** The app costs nothing, shows no ads, needs no account and sells nothing.
- **Credited and faithful.** Each paper appears under its official code, laid out as printed and with its own recording. None is presented as this project's work or as an official product.
- **Removed on request.** A rights holder who objects to any of it can [open an issue](https://github.com/reeyan-afzal-khan/HANZAI-ORIGINS/issues), and it will be taken down promptly.

This is the project's good-faith position, not a licence from the rights holders.

HSK (汉语水平考试) is a trademark of its owner. HANZAI-ORIGINS is independent and is not affiliated with or endorsed by Hanban, the Center for Language Education and Cooperation or Chinese Testing International. The Discord themes borrow Discord's colours; Discord is a trademark of Discord Inc.
