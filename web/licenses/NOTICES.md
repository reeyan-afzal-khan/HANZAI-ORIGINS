# Third-party notices

HANZAI-ORIGINS bundles or adapts the material below. Each keeps its own licence, and what this
project adapted from share-alike or copyleft material is offered under the same licence as its
source. All of it is provided as is, without warranty, as its licences state. The project's own
terms are in `LICENSE` at the root of its repository; the HSK papers are covered in its README.

Paths are relative to `web/`, the folder the website and the Android app are built from. The
licence texts sit beside this file, and each data file made from this material opens with a
notice of what it was made from, how it was changed and when.

## Software

**OpenCC-JS** 1.4.2 (https://github.com/nk2028/opencc-js), the offline Chinese script converter
in `vendor/opencc.min.js`. Includes **OpenCC data** 1.4.2 (https://github.com/nk2028/opencc-data).
The converter code uses the MIT license (`OPENCC-JS-MIT.txt`), and the dictionaries use the
Apache License 2.0 (`OPENCC-DATA-APACHE-2.0.txt`).

## Data

**CC-CEDICT**, the community-maintained Chinese–English dictionary published by MDBG
(https://www.mdbg.net/chinese/dictionary?page=cc-cedict).
- Used for: the English meanings of words and characters in `data/vocab/`, `data/chars.js`,
  `data/extra.js` and `data/search.js`, partly by way of complete-hsk-vocabulary (below).
- Licence: Creative Commons Attribution-ShareAlike 4.0 International, `CC-BY-SA-4.0.txt`.
- Changed: cut down to the HSK words and characters and the everyday words, matched to the
  lists' readings and reformatted. These adaptations are licensed under CC BY-SA 4.0.

**FrequencyWords**, by Hermit Dave (https://github.com/hermitdave/FrequencyWords), built from the
OpenSubtitles 2018 corpus (https://www.opensubtitles.org, via OPUS).
- Used for: ranking the everyday words in `data/extra.js`.
- Licence: CC BY-SA 4.0 for the word lists, `CC-BY-SA-4.0.txt`.
- Changed: only the ranks of the Chinese list's words are used. Licensed under CC BY-SA 4.0.

**complete-hsk-vocabulary**, Copyright (c) 2026 Yanis Zafirópulos (aka Dr.Kameleon)
(https://github.com/drkameleon/complete-hsk-vocabulary).
- Used for: the HSK words' glosses (from CC-CEDICT, above) and frequency ranks.
- Licence: MIT, `MIT.txt`.

**The HSK 3.0 lists**: the word, character and grammar lists of the standard GF 0025—2021,
国际中文教育中文水平等级标准 (Ministry of Education of the PRC), as compiled in ivankra/hsk30
(https://github.com/ivankra/hsk30): Copyright (c) 2023 Ivan Krasilnikov; Copyright (c) 2021
Shawky; Copyright (c) 2021 Pleco Inc.
- Used for: every level's words, characters and grammar points.
- Licence: MIT, `MIT.txt`.

**Make Me a Hanzi**, `dictionary.txt` (https://github.com/skishore/makemeahanzi), derived there
from Unihan and CJKlib.
- Used for: how each character is built (its decomposition) and its etymology, in `data/chars.js`.
- Licence: GNU Lesser General Public License, version 3 or later, `LGPL-3.0.txt`, which adds
  permissions to the GNU General Public License version 3, `GPL-3.0.txt`.
- Changed: cut down to the HSK characters and reformatted. Licensed under LGPL-3.0-or-later.

**hanzi-writer-data** (https://github.com/chanind/hanzi-writer-data), derived from Make Me a
Hanzi's `graphics.txt`, whose outlines come from the Arphic PL KaitiM GB and Arphic PL UKai fonts
of Arphic Technology Co., Ltd.
- Used for: stroke order, in `data/strokes/`.
- Licence: Arphic Public License, `ARPHICPL.TXT`, unaltered as the licence requires.
- Changed: the per-character files merged into 256 by code point and their spacing removed; the
  data itself is as published. Each file states this at its top, with the date, as the licence
  asks of a changed file. Freely available under the Arphic Public License.

**hanziDB**, Copyright (c) 2017 Rudd Fawcett (https://github.com/ruddfawcett/hanziDB.csv), based on
Jun Da's Modern Chinese Character Frequency List.
- Used for: character frequency, stroke counts and radicals, in `data/chars.js`.
- Licence: MIT, `MIT.txt`.

## Code

**Hanzi Writer** 3.7.3, Copyright (c) 2014 David Chanin (https://github.com/chanind/hanzi-writer).
`vendor/hanzi-writer.min.js`, unmodified. Licence: MIT, `MIT.txt`.

**The Rust standard library**, copyright its contributors (https://www.rust-lang.org), compiled
into `js/web-engine.js`. Licence: MIT (`MIT.txt`) or Apache-2.0, at your option.

## Fonts

**AR PL KaitiM GB** (文鼎PL简中楷) 2.11, (c) Copyright 1994-1999, Arphic Technology Co., Ltd.,
from Debian's fonts-arphic-gkai00mp source. `fonts/hskker-kai-gb.woff2`, the printed Kai face,
was subsetted, renamed and converted from the original font. Its original Arphic Public License
is `ARPHIC-GB-LICENSE.txt`.

**AR PL UKai CN** (文鼎PL中楷) 0.2.20080216, (c) Copyright 1994-1999, Arphic Technology Co., Ltd.
and (c) Copyright 2003-2007 Arne Goetje (https://www.freedesktop.org/wiki/Software/CJKUnifonts),
from Debian's fonts-arphic-ukai package. `fonts/hskker-kai.woff2`, a Kai fallback for characters
missing from the GB face.
- Licence: Arphic Public License, `ARPHICPL.TXT`. The changed font is freely available under the
  same licence.

**LXGW WenKai** (霞鹜文楷) Regular v1.522, Copyright 2021-2026 LXGW and Copyright 2020 The Klee
Project Authors (https://github.com/lxgw/LxgwWenKai). `fonts/hskker-kai-extra.woff2`, the few
characters the Kai lacks that the app shows.

**Zhuque Fangsong** (朱雀仿宋) Regular v0.212, Copyright (c) 2023, Zhejiang JadeFoci Techonology
Co. LTD (https://github.com/TrionesType/zhuque). `fonts/hskker-fangsong.woff2`, the FangSong face.
- Licence, for these two: SIL Open Font License 1.1.

**Huiwen Mincho Improved** (汇文明朝体 符号修正版), release 20241203
(https://github.com/bosswnx/huiwenmincho-improved), which is 匯文明朝體 (Huiwen Mincho) by 特里王
(https://zhuanlan.zhihu.com/p/344103391) with some of its punctuation widened.
`fonts/hskker-huiwen.woff2`, the Huiwen Mincho face, and `fonts/hskker-huiwen-sample.woff2`, the
characters of its card in Settings.
- Licence: its author's terms: free to use, to embed and to pass on, and to make new fonts from,
  but not to be sold on its own. The fixes are dedicated to the public domain (CC0 1.0).

**Resource Han Rounded CN** Regular 0.990, Copyright © 2018—2022 Cyano Hao, Portions © 2014-2021
Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'
(https://github.com/CyanoHao/Resource-Han-Rounded): Source Han Sans with every glyph rounded.
`fonts/hskker-rounded.woff2`, the rounded face, and `fonts/hskker-rounded-sample.woff2`, the
characters of its card in Settings.
- Licence: SIL Open Font License 1.1. The copies are renamed ("HSKKER Rounded"), so they do not
  use the reserved name.

All five: their licences and copyright notices are in `fonts/LICENSES.txt`.
- Changed: each cut to the characters the app can show, renamed and converted to WOFF2. Each
  file says so, with the date, in its own name table.

Fraunces, Archivo and Noto Serif SC, and the other faces offered in Settings, are loaded from
Google Fonts under their own open licences and are not bundled.

## HSK papers

`data/tests/`: past and sample HSK papers with their recordings, pictures, answer keys and
answer sheets, © Hanban (now the Center for Language Education and Cooperation) and Chinese
Testing International. No licence in them is granted here; see the project README.

The answer sheets in `data/tests/assets/sheets/` are the printed sheets drawn again as vector
pictures, so that they stay sharp when zoomed; their design is the publishers'. Their lettering is
glyph outlines from three fonts, none of them included as a font:
- **Noto Serif SC** (the labels), © 2017-2023 Adobe, and **Noto Sans SC** (the title),
  © 2014-2021 Adobe, with Reserved Font Name 'Source' (https://github.com/notofonts/noto-cjk).
- **STIX General** (the question numbers and the bubbles' letters and digits), Copyright (c)
  2001-2010 by the STI Pub Companies, with Reserved Font Name STIX Fonts; portions copyright (c)
  1998-2003 MicroPress, Inc. and (c) 1990 Elsevier, Inc. (https://www.stixfonts.org).
- Licence, for all three: SIL Open Font License 1.1, which does not extend to documents made with
  the fonts.
