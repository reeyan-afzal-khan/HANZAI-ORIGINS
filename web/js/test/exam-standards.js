/* test/exam-standards.js — the HSK's fixed facts: sample papers, section headings, each part's
   printed directions and the worked examples. Test tab; loaded by js/test.js. */
(() => {
  "use strict";

  // Conventions shared by every paper of a level, as printed in the official sample papers
  // (样卷 H10000, H20000, H30000, H40000, H51000 and H60000). Every archived paper follows them.

  const SAMPLE_PAPERS = ["H10000", "H20000", "H30000", "H40000", "H51000", "H60000"];
  const CHINESE_LEVELS = ["", "一", "二", "三", "四", "五", "六"];
  const CHINESE_PARTS = ["一", "二", "三", "四"];
  const SECTION_HEADINGS = {
    listening: "一、听　力",
    reading: "二、阅　读",
    writing: "三、书　写",
  };

  // Paper codes read H + level + two-digit year + two-digit sitting (+ optional version letter).
  function paperInfo(id) {
    const sample = SAMPLE_PAPERS.includes(id);
    const match = /^H([1-6])(\d{2})(\d{2})([A-Z]?)$/.exec(id);
    if (!match) return { id, sample, level: 0, year: null, sitting: null, version: "" };
    return {
      id,
      sample,
      level: Number(match[1]),
      year: sample ? null : 2000 + Number(match[2]),
      sitting: sample ? null : Number(match[3]),
      version: match[4],
    };
  }

  // The 注意 notice on the cover, computed from the timings the app enforces.
  function coverNotes(exam, format) {
    const total = 5 + format.listening + format.transfer + format.reading + format.writing;
    const count = exam.sections.length === 2 ? "两" : "三";
    return [
      {
        text: `一、HSK（${CHINESE_LEVELS[exam.level]}级）分${count}部分：`,
        items: exam.sections.map((section, index) => `${index + 1}．${section.titleZh}（${section.questionCount}题，`
          + `${section.id === "listening" ? "约" : ""}${format[section.id]}分钟）`),
      },
      { text: `二、听力结束后，有${format.transfer}分钟填写答题卡。` },
      { text: `三、全部考试约${total}分钟（含考生填写个人信息时间5分钟）。` },
    ];
  }

  // HSK 4-6 print a direction after each 第…题 line; HSK 1-3 print the question range only.
  const directions = {
    4: ["判断对错。", "请选出正确答案。", "请选出正确答案。", "选词填空。", "排列顺序。", "请选出正确答案。", "完成句子。", "看图，用词造句。"],
    5: ["请选出正确答案。", "请选出正确答案。", "请选出正确答案。", "请选出与试题内容一致的一项。", "请选出正确答案。", "完成句子。", "写短文。"],
    6: ["请选出与所听内容一致的一项。", "请选出正确答案。", "请选出正确答案。", "请选出有语病的一项。", "选词填空。", "选句填空。", "请选出正确答案。", "缩写。"],
  };

  function partDirection(level, partIndex) {
    return directions[level]?.[partIndex] ?? "";
  }

  const SUMMARY_RULES = [
    "（1）仔细阅读下面这篇文章，时间为10分钟，阅读时不能抄写、记录。",
    "（2）10分钟后，监考收回阅读材料，请你将这篇文章缩写成一篇短文，时间为35分钟。",
    "（3）标题自拟。只需复述文章内容，不需加入自己的观点。",
    "（4）字数为400左右。",
    "（5）请把作文直接写在答题卡上。",
  ];

  // Worked examples (例如), keyed by level and the first question of the part or question set they open.
  // "set" examples answer with the one picture or sentence the questions leave unused, so the letter is
  // read from each paper's answer key.
  const EXAMPLES = {
    1: {
      1: { type: "pictureJudge", rows: [{ image: "hsk1-l1-yes.jpg", mark: "√" }, { image: "hsk1-l1-no.jpg", mark: "×" }] },
      6: { type: "pictureChoice", images: ["hsk1-l2-a.jpg", "hsk1-l2-b.jpg", "hsk1-l2-c.jpg"], answer: "A" },
      11: { type: "set", lines: [{ speaker: "女", text: "你好！" }, { speaker: "男", text: "你好！很高兴认识你。" }] },
      16: {
        type: "choice",
        lines: [{ text: "下午我去商店，我想买一些水果。" }],
        question: { speaker: "问", text: "她下午去哪里？" },
        options: ["商店", "医院", "学校"],
        answer: "A",
      },
      21: {
        type: "wordPicture",
        rows: [{ image: "hsk1-r1-dianshi.jpg", word: "电视", mark: "×" }, { image: "hsk1-r1-feiji.jpg", word: "飞机", mark: "√" }],
      },
      26: { type: "set", lines: [{ text: "我很喜欢这本书。" }] },
      31: { type: "set", lines: [{ text: "你喝水吗？" }] },
      36: { type: "bank", lines: [{ before: "你叫什么", after: "？" }] },
    },
    2: {
      1: { type: "pictureJudge", rows: [{ image: "hsk2-l1-yes.jpg", mark: "√" }, { image: "hsk2-l1-no.jpg", mark: "×" }] },
      11: { type: "set", lines: [{ speaker: "男", text: "你喜欢什么运动？" }, { speaker: "女", text: "我最喜欢踢足球。" }] },
      21: {
        type: "choice",
        lines: [{ speaker: "男", text: "小王，这里有几个杯子，哪个是你的？" }, { speaker: "女", text: "左边那个红色的是我的。" }],
        question: { speaker: "问", text: "小王的杯子是什么颜色的？" },
        options: ["红色", "黑色", "白色"],
        answer: "A",
      },
      31: {
        type: "choice",
        lines: [
          { speaker: "女", text: "请在这儿写您的名字。" },
          { speaker: "男", text: "是这儿吗？" },
          { speaker: "女", text: "不是，是这儿。" },
          { speaker: "男", text: "好，谢谢。" },
        ],
        question: { speaker: "问", text: "男的要写什么？" },
        options: ["名字", "时间", "房间号"],
        answer: "A",
      },
      36: { type: "set", lines: [{ text: "每个星期六，我都去打篮球。" }] },
      41: { type: "bank", lines: [{ before: "这儿的羊肉很好吃，但是也很", after: "。" }] },
      46: {
        type: "judge",
        items: [
          { text: "现在是11点30分，他们已经游了20分钟了。", statement: "他们11点10分开始游泳。", mark: "√" },
          { text: "我会跳舞，但跳得不怎么样。", statement: "我跳得非常好。", mark: "×" },
        ],
      },
      51: { type: "set", lines: [{ text: "他还在教室里学习。" }] },
    },
    3: {
      1: {
        type: "set",
        lines: [{ speaker: "男", text: "喂，请问张经理在吗？" }, { speaker: "女", text: "他正在开会，您半个小时以后再打，好吗？" }],
      },
      11: {
        type: "judge",
        items: [
          { text: "为了让自己更健康，他每天都花一个小时去锻炼身体。", statement: "他希望自己很健康。", mark: "√" },
          {
            text: "今天我想早点儿回家。看了看手表，才5点。过了一会儿再看表，还是5点，我这才发现我的手表不走了。",
            statement: "那块儿手表不是他的。",
            mark: "×",
          },
        ],
      },
      21: {
        type: "choice",
        lines: [{ speaker: "男", text: "小王，帮我开一下门，好吗？谢谢！" }, { speaker: "女", text: "没问题。您去超市了？买了这么多东西。" }],
        question: { speaker: "问", text: "男的想让小王做什么？" },
        options: ["开门", "拿东西", "去超市买东西"],
        answer: "A",
      },
      31: {
        type: "choice",
        lines: [
          { speaker: "女", text: "晚饭做好了，准备吃饭了。" },
          { speaker: "男", text: "等一会儿，比赛还有三分钟就结束了。" },
          { speaker: "女", text: "快点儿吧，一起吃，菜冷了就不好吃了。" },
          { speaker: "男", text: "你先吃，我马上就看完了。" },
        ],
        question: { speaker: "问", text: "男的在做什么？" },
        options: ["洗澡", "吃饭", "看电视"],
        answer: "C",
      },
      41: { type: "set", lines: [{ text: "你知道怎么去那儿吗？" }] },
      51: { type: "bank", lines: [{ before: "她说话的", after: "多好听啊！" }] },
      56: { type: "bank", lines: [{ speaker: "A", before: "你有什么", after: "？" }, { speaker: "B", text: "我喜欢体育。" }] },
      61: {
        type: "choice",
        lines: [{ text: "您是来参加今天会议的吗？您来早了一点儿，现在才八点半。您先进来坐吧。" }],
        question: { star: true, text: "会议最可能几点开始？" },
        options: ["8点", "8点半", "9点"],
        answer: "C",
      },
      71: { type: "sentence", words: ["小船", "上", "一", "河", "条", "有"], answer: "河上有一条小船。" },
      76: { type: "character", before: "没", answer: "关", pinyin: "guān", after: "系，别难过，高兴点儿。" },
    },
    4: {
      1: {
        type: "judge",
        items: [
          { text: "我想去办个信用卡，今天下午你有时间吗？陪我去一趟银行？", statement: "他打算下午去银行。", mark: "√" },
          {
            text: "现在我很少看电视，其中一个原因是，广告太多了，不管什么时间，也不管什么节目，只要你打开电视，总能看到那么多的广告，浪费我的时间。",
            statement: "他喜欢看电视广告。",
            mark: "×",
          },
        ],
      },
      11: {
        type: "choice",
        lines: [{ speaker: "女", text: "该加油了，去机场的路上有加油站吗？" }, { speaker: "男", text: "有，你放心吧。" }],
        question: { speaker: "问", text: "男的主要是什么意思？" },
        options: ["去机场", "快到了", "油是满的", "有加油站"],
        answer: "D",
      },
      26: {
        type: "choice",
        lines: [
          { speaker: "男", text: "把这个文件复印五份，一会儿拿到会议室发给大家。" },
          { speaker: "女", text: "好的。会议是下午三点吗？" },
          { speaker: "男", text: "改了。三点半，推迟了半个小时。" },
          { speaker: "女", text: "好，602会议室没变吧？" },
          { speaker: "男", text: "对，没变。" },
        ],
        question: { speaker: "问", text: "会议几点开始？" },
        options: ["两点", "3点", "3:30", "6点"],
        answer: "C",
      },
      46: { type: "bank", lines: [{ before: "她每天都", after: "走路上下班，所以身体一直很不错。" }] },
      51: { type: "bank", lines: [{ speaker: "A", before: "今天真冷啊，好像白天最高", after: "才2℃。" }, { speaker: "B", text: "刚才电视里说明天更冷。" }] },
      56: { type: "order", parts: ["可是今天起晚了", "平时我骑自行车上下班", "所以就打车来公司"], answer: "BAC" },
      66: {
        type: "choice",
        lines: [{ text: "她很活泼，说话很有趣，总能给我们带来快乐，我们都很喜欢和她在一起。" }],
        question: { star: true, text: "她是个什么样的人？" },
        options: ["幽默", "马虎", "骄傲", "害羞"],
        answer: "A",
      },
      86: { type: "sentence", words: ["那座桥", "800年的", "历史", "有", "了"], answer: "那座桥有800年的历史了。" },
    },
    5: {
      91: { type: "sentence", words: ["发表", "这篇论文", "什么时候", "是", "的"], answer: "这篇论文是什么时候发表的？" },
    },
    6: {},
  };

  Object.assign(HSKTest, {
    SAMPLE_PAPERS, CHINESE_LEVELS, CHINESE_PARTS, SECTION_HEADINGS, paperInfo, coverNotes,
    partDirection, SUMMARY_RULES, EXAMPLES
  });
})();
