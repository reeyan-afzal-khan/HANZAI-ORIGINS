/* test/progress.js — progress over finished mock tests: the strip above the paper list and the
   logbook's analytics. Test tab; loaded by js/test.js. */
(() => {
  "use strict";
  const { element, paperInfo, scaledScore, taskTitle } = HSKTest;

  const sectionNames = { listening: "Listening", reading: "Reading", writing: "Writing" };
  const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
  const longDayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
  const percentFormat = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 0 });
  const svgNamespace = "http://www.w3.org/2000/svg";

  function svg(tag, attributes = {}) {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    return node;
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return "—";
    const minutes = Math.round(seconds / 60);
    if (minutes < 1) return "under 1 min";
    if (minutes < 60) return minutes + " min";
    return Math.floor(minutes / 60) + " h " + String(minutes % 60).padStart(2, "0") + " min";
  }

  // Logbook entries that hold an automatically scored mock test, oldest first.
  function mockAttempts(entries) {
    return entries.filter((entry) => entry.mockResult).map((entry) => {
      const result = entry.mockResult;
      const level = Number(result.level);
      return {
        entryId: entry.id,
        paperId: result.paperId,
        level,
        completedAt: result.completedAt,
        duration: Number.isFinite(result.duration) ? result.duration : null,
        correct: result.correct,
        total: result.total,
        sections: result.sections,
        parts: Array.isArray(result.parts) ? result.parts : [],
        scaled: scaledScore(level, result.sections),
      };
    }).sort((a, b) => a.completedAt - b.completedAt);
  }

  function levelSummary(attempts, level, papers = []) {
    const history = attempts.filter((attempt) => attempt.level === level);
    const latest = history.at(-1);
    const previous = history.at(-2);
    const best = history.reduce((top, attempt) => !top || attempt.scaled.total > top.scaled.total ? attempt : top, null);
    const recent = history.slice(-5);
    const average = recent.length ? Math.round(recent.reduce((sum, attempt) => sum + attempt.scaled.total, 0) / recent.length) : null;
    const passes = history.filter((attempt) => attempt.scaled.passed).length;
    const covered = new Set(history.map((attempt) => attempt.paperId));
    const time = history.reduce((sum, attempt) => sum + (attempt.duration ?? 0), 0);
    const sections = new Map();
    const parts = new Map();
    for (const attempt of history) {
      for (const section of attempt.sections) {
        const stats = sections.get(section.id) ?? { id: section.id, correct: 0, total: 0 };
        stats.correct += section.correct;
        stats.total += section.total;
        sections.set(section.id, stats);
      }
      for (const part of attempt.parts) {
        const key = part.section + "-" + part.part;
        const stats = parts.get(key) ?? { section: part.section, part: part.part, task: part.task, correct: 0, total: 0, attempts: 0 };
        stats.correct += part.correct;
        stats.total += part.total;
        stats.attempts += 1;
        parts.set(key, stats);
      }
    }
    const markedParts = [...parts.values()].filter((part) => part.total >= 3);
    const weakest = markedParts.reduce((low, part) => !low || part.correct / part.total < low.correct / low.total ? part : low, null);
    const next = papers.find((paper) => !covered.has(paper.id))
      ?? [...papers].sort((a, b) => bestFor(history, a.id) - bestFor(history, b.id))[0];
    return {
      level, history, latest, previous, best, average, passes, covered, time, next, weakest,
      sections: [...sections.values()], parts: [...parts.values()],
      maximum: latest?.scaled.maximum ?? (level <= 2 ? 200 : 300),
      pass: latest?.scaled.pass ?? (level <= 2 ? 120 : 180),
    };
  }

  function bestFor(history, paperId) {
    return Math.max(-1, ...history.filter((attempt) => attempt.paperId === paperId).map((attempt) => attempt.scaled.total));
  }

  function partName(part) {
    return sectionNames[part.section] + " · Part " + part.part + (taskTitle(part.task) ? " — " + taskTitle(part.task) : "");
  }

  function statusIcon(passed) {
    const icon = svg("svg", { class: "exam-status-icon", viewBox: "0 0 16 16", "aria-hidden": "true" });
    icon.append(svg("path", { d: passed ? "M4 8.5 7 11 12 5" : "M5 5l6 6M11 5l-6 6" }));
    return icon;
  }

  function statusChip(passed, pass) {
    const chip = element("span", "progress-status");
    chip.dataset.status = passed ? "pass" : "below";
    chip.append(statusIcon(passed), passed ? "Pass" : "Below pass mark");
    chip.title = "Pass mark " + pass;
    return chip;
  }

  function statTile(label, value, unit, ...details) {
    const tile = element("article", "progress-stat");
    const figure = element("p", "progress-stat-value");
    figure.append(element("strong", "", value));
    if (unit) figure.append(element("span", "progress-stat-unit", unit));
    tile.append(element("h3", "progress-stat-label", label), figure, ...details.filter(Boolean));
    return tile;
  }

  function detail(text, className = "") {
    return element("p", "progress-stat-detail " + className, text);
  }

  function meter(fraction, label) {
    const track = element("div", "progress-meter");
    track.setAttribute("role", "img");
    track.setAttribute("aria-label", label);
    const fill = element("span");
    fill.style.width = Math.max(0, Math.min(1, fraction)) * 100 + "%";
    track.append(fill);
    return track;
  }

  // Twelve most recent scores in the de-emphasis ink, the latest in the accent.
  function sparkline(history, maximum, pass) {
    const recent = history.slice(-12);
    if (recent.length < 2) return null;
    const width = 132;
    const height = 34;
    const x = (index) => 4 + index * (width - 8) / (recent.length - 1);
    const y = (value) => height - 4 - value / maximum * (height - 8);
    const chart = svg("svg", { class: "progress-spark", viewBox: `0 0 ${width} ${height}`, width, height, role: "img",
      "aria-label": "Last " + recent.length + " scores: " + recent.map((attempt) => attempt.scaled.total).join(", ") });
    chart.append(svg("line", { class: "progress-spark-pass", x1: 0, x2: width, y1: y(pass), y2: y(pass) }));
    chart.append(svg("polyline", { class: "progress-spark-line", points: recent.map((attempt, index) => x(index) + "," + y(attempt.scaled.total)).join(" ") }));
    const last = recent.at(-1);
    chart.append(svg("circle", { class: "progress-spark-dot", cx: x(recent.length - 1), cy: y(last.scaled.total), r: 4 }));
    return chart;
  }

  function sectionBars(summary) {
    const list = element("ul", "progress-bars");
    list.setAttribute("aria-label", "Accuracy by section");
    for (const section of summary.sections) {
      const item = element("li");
      const fraction = section.total ? section.correct / section.total : null;
      const bar = element("span", "progress-bar");
      const fill = element("span", "progress-bar-fill");
      fill.style.width = (fraction ?? 0) * 100 + "%";
      bar.append(fill);
      bar.setAttribute("aria-hidden", "true");
      item.append(element("span", "progress-bar-label", sectionNames[section.id]), bar,
        element("span", "progress-bar-value", fraction === null ? "Self-review" : percentFormat.format(fraction)));
      item.title = section.total ? section.correct + " of " + section.total + " marked questions correct" : "Open writing tasks are self-reviewed";
      list.append(item);
    }
    return list;
  }

  function nextPaperButton(paper, onPick, label) {
    const button = element("button", "exam-quiet progress-next");
    button.type = "button";
    button.append(element("span", "", label), element("strong", "", paper.id));
    button.addEventListener("click", () => onPick(paper));
    return button;
  }

  // The progress strip at the top of the paper list, for the selected level.
  function renderProgress(container, { level, attempts, papers, onPick }) {
    const summary = levelSummary(attempts, level, papers);
    const heading = element("header", "progress-heading");
    const title = element("h2", "", "HSK " + level + " progress");
    title.id = "progress-title";
    // The logbook and every test's analytics are on the You page.
    const link = element("a", "progress-link", "Your logbook");
    link.href = "#you";
    heading.append(title, link);
    container.setAttribute("aria-labelledby", "progress-title");

    if (!summary.history.length) {
      const empty = element("div", "progress-empty");
      const sample = papers.find((paper) => paperInfo(paper.id).sample);
      const first = sample ?? papers[0];
      empty.append(element("p", "", "No HSK " + level + " mock tests yet. Each finished test is scored like the real exam and saved here automatically."));
      if (first) empty.append(nextPaperButton(first, onPick, sample ? "Start with the official sample" : "Start with"));
      container.replaceChildren(heading, empty);
      return summary;
    }

    const { best, latest, previous, maximum, pass } = summary;
    const grid = element("div", "progress-grid");
    const bestTile = statTile("Best score", String(best.scaled.total), "/ " + maximum,
      statusChip(best.scaled.passed, pass),
      detail(best.paperId + " · " + dayFormat.format(best.completedAt) + (best.scaled.estimated ? " · writing estimated" : "")));
    bestTile.classList.add("progress-stat-hero");
    const change = previous ? latest.scaled.total - previous.scaled.total : null;
    const delta = change === null ? detail("First scored test at this level")
      : detail((change > 0 ? "+" : change < 0 ? "−" : "±") + Math.abs(change) + " vs previous test", change > 0 ? "is-up" : change < 0 ? "is-down" : "");
    const latestTile = statTile("Latest score", String(latest.scaled.total), "/ " + maximum, delta, sparkline(summary.history, maximum, pass));
    const papersTile = statTile("Papers completed", String(summary.covered.size), "/ " + papers.length,
      meter(papers.length ? summary.covered.size / papers.length : 0, summary.covered.size + " of " + papers.length + " papers completed"),
      detail(summary.history.length + (summary.history.length === 1 ? " test" : " tests") + " · " + summary.passes + " passed"));
    const averageTile = statTile("Average, last " + Math.min(5, summary.history.length), String(summary.average), "/ " + maximum,
      detail("Pass mark " + pass + " · practised " + formatDuration(summary.time)));
    grid.append(bestTile, latestTile, averageTile, papersTile);

    const focus = element("div", "progress-focus");
    const sections = element("section", "progress-panel");
    sections.append(element("h3", "", "Accuracy by section"), sectionBars(summary));
    const advice = element("section", "progress-panel progress-advice");
    advice.append(element("h3", "", "Focus next"));
    if (summary.weakest) {
      const weak = element("p", "progress-weakest");
      weak.append(element("strong", "", percentFormat.format(summary.weakest.correct / summary.weakest.total)),
        " correct in " + partName(summary.weakest));
      advice.append(weak);
    }
    if (summary.next) advice.append(nextPaperButton(summary.next, onPick, summary.covered.has(summary.next.id) ? "Retake your lowest paper" : "Up next"));
    focus.append(sections, advice);
    container.replaceChildren(heading, grid, focus);
    return summary;
  }

  // Score history as a line with the pass mark; hover or arrow keys read each test.
  function trendChart(summary) {
    const figure = element("figure", "trend");
    const history = summary.history.slice(-24);
    const host = element("div", "trend-plot");
    host.tabIndex = 0;
    host.setAttribute("role", "img");
    host.setAttribute("aria-label", "HSK " + summary.level + " scores over the last " + history.length + " tests. Use the arrow keys to read each test.");
    const tip = element("div", "trend-tip");
    tip.hidden = true;
    host.append(tip);
    figure.append(host);
    const table = element("table", "exam-sr-only");
    const caption = element("caption", "", "HSK " + summary.level + " score history");
    const head = element("tr");
    for (const label of ["Date", "Paper", "Score", "Result"]) head.append(element("th", "", label));
    table.append(caption, head);
    for (const attempt of history) {
      const row = element("tr");
      row.append(element("td", "", longDayFormat.format(attempt.completedAt)), element("td", "", attempt.paperId),
        element("td", "", attempt.scaled.total + " / " + attempt.scaled.maximum), element("td", "", attempt.scaled.passed ? "Pass" : "Below pass mark"));
      table.append(row);
    }
    figure.append(table);

    let active = history.length - 1;
    let geometry;
    function draw() {
      const width = Math.max(260, host.clientWidth || 600);
      const height = 220;
      const pad = { top: 16, right: 48, bottom: 28, left: 40 };
      const maximum = summary.maximum;
      const x = (index) => pad.left + (history.length === 1 ? (width - pad.left - pad.right) / 2
        : index * (width - pad.left - pad.right) / (history.length - 1));
      const y = (value) => pad.top + (1 - value / maximum) * (height - pad.top - pad.bottom);
      const chart = svg("svg", { class: "trend-svg", width, height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" });
      const step = maximum <= 200 ? 50 : 100;
      for (let value = 0; value <= maximum; value += step) {
        chart.append(svg("line", { class: "trend-grid", x1: pad.left, x2: width - pad.right, y1: y(value), y2: y(value) }));
        const label = svg("text", { class: "trend-axis", x: pad.left - 8, y: y(value) + 4, "text-anchor": "end" });
        label.textContent = String(Math.round(value));
        chart.append(label);
      }
      chart.append(svg("line", { class: "trend-pass", x1: pad.left, x2: width - pad.right, y1: y(summary.pass), y2: y(summary.pass) }));
      const passLabel = svg("text", { class: "trend-axis trend-pass-label", x: width - pad.right + 6, y: y(summary.pass) + 4 });
      passLabel.textContent = "Pass " + summary.pass;
      chart.append(passLabel);
      const points = history.map((attempt, index) => [x(index), y(attempt.scaled.total)]);
      if (points.length > 1) {
        chart.append(svg("path", { class: "trend-area", d: "M" + points.map((point) => point.join(",")).join("L")
          + `L${points.at(-1)[0]},${y(0)}L${points[0][0]},${y(0)}Z` }));
        chart.append(svg("polyline", { class: "trend-line", points: points.map((point) => point.join(",")).join(" ") }));
      }
      for (const [index, [cx, cy]] of points.entries()) {
        chart.append(svg("circle", { class: "trend-dot" + (history[index].scaled.passed ? "" : " is-below"), cx, cy, r: index === points.length - 1 ? 5 : 4 }));
      }
      const last = history.at(-1);
      const end = svg("text", { class: "trend-end", x: points.at(-1)[0] + 9, y: points.at(-1)[1] - 8 });
      end.textContent = String(last.scaled.total);
      chart.append(end);
      // Date labels thin out to fit the width; the latest test is always labelled.
      const every = Math.ceil(history.length / Math.max(2, Math.floor((width - pad.left - pad.right) / 64)));
      for (const [index, attempt] of history.entries()) {
        const latest = index === history.length - 1;
        if (!latest && (index % every || history.length - 1 - index < every)) continue;
        const label = svg("text", { class: "trend-axis", x: x(index), y: height - 8, "text-anchor": "middle" });
        label.textContent = dayFormat.format(attempt.completedAt);
        chart.append(label);
      }
      const crosshair = svg("line", { class: "trend-crosshair", x1: 0, x2: 0, y1: pad.top, y2: height - pad.bottom, visibility: "hidden" });
      chart.append(crosshair);
      host.querySelector("svg")?.remove();
      host.prepend(chart);
      geometry = { x, points, crosshair, width };
    }

    function show(index) {
      if (!geometry && host.isConnected) draw();
      if (!geometry || !history.length) return;
      active = Math.max(0, Math.min(history.length - 1, index));
      const attempt = history[active];
      const [cx, cy] = geometry.points[active];
      geometry.crosshair.setAttribute("x1", cx);
      geometry.crosshair.setAttribute("x2", cx);
      geometry.crosshair.setAttribute("visibility", "visible");
      tip.replaceChildren(
        element("strong", "", attempt.scaled.total + " / " + attempt.scaled.maximum),
        element("span", "", attempt.paperId + " · " + longDayFormat.format(attempt.completedAt)),
        element("span", "", (attempt.scaled.passed ? "✓ Pass" : "✕ Below pass mark") + (attempt.scaled.estimated ? " · writing estimated" : "")),
      );
      tip.hidden = false;
      const left = Math.min(Math.max(cx + 12, 8), geometry.width - 190);
      tip.style.left = left + "px";
      tip.style.top = Math.max(4, cy - 58) + "px";
    }

    function hide() {
      tip.hidden = true;
      geometry?.crosshair.setAttribute("visibility", "hidden");
    }

    host.addEventListener("pointermove", (event) => {
      if (!geometry) return;
      const bounds = host.getBoundingClientRect();
      const pointer = event.clientX - bounds.left;
      let nearest = 0;
      geometry.points.forEach(([cx], index) => {
        if (Math.abs(cx - pointer) < Math.abs(geometry.points[nearest][0] - pointer)) nearest = index;
      });
      show(nearest);
    });
    host.addEventListener("pointerleave", () => { if (document.activeElement !== host) hide(); });
    host.addEventListener("focus", () => show(active));
    host.addEventListener("blur", hide);
    host.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        show(active + (event.key === "ArrowRight" ? 1 : -1));
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        show(event.key === "Home" ? 0 : history.length - 1);
      }
    });
    const observer = new ResizeObserver(() => {
      if (!host.isConnected) {
        observer.disconnect();
        return;
      }
      draw();
      if (!tip.hidden) show(active);
    });
    observer.observe(host);
    requestAnimationFrame(draw);
    return figure;
  }

  // Accuracy for each printed part, grouped by section; the weakest part (if given) is marked.
  // questions(part), when given, adds a column of per-question results (the score report uses it).
  function partTable(parts, weakest = null) {
    const table = element("table", "analytics-parts");
    const head = element("tr");
    const labels = ["Part", "Correct", "Accuracy"];
    for (const label of labels) head.append(element("th", "", label));
    const thead = element("thead");
    thead.append(head);
    table.append(thead);
    for (const section of ["listening", "reading", "writing"]) {
      const rows = parts.filter((part) => part.section === section).sort((a, b) => a.part - b.part);
      if (!rows.length) continue;
      const body = element("tbody");
      const group = element("tr", "analytics-group");
      const label = element("th", "", sectionNames[section]);
      label.colSpan = labels.length;
      label.scope = "rowgroup";
      group.append(label);
      body.append(group);
      for (const part of rows) {
        const row = element("tr");
        const fraction = part.total ? part.correct / part.total : null;
        const bar = element("span", "progress-bar");
        const fill = element("span", "progress-bar-fill");
        fill.style.width = (fraction ?? 0) * 100 + "%";
        bar.append(fill);
        bar.setAttribute("aria-hidden", "true");
        const accuracy = element("td", "analytics-accuracy");
        accuracy.append(bar, element("span", "", fraction === null ? "Self-review" : percentFormat.format(fraction)));
        const name = element("th", "", "Part " + part.part + (taskTitle(part.task) ? " · " + taskTitle(part.task) : ""));
        name.scope = "row";
        if (weakest && part.section === weakest.section && part.part === weakest.part) {
          row.dataset.weakest = "true";
          name.append(element("span", "analytics-flag", "Weakest"));
        }
        row.append(name, element("td", "", part.total ? part.correct + " / " + part.total : "—"), accuracy);
        body.append(row);
      }
      table.append(body);
    }
    return table;
  }

  // The score report's results by part: each part's score with its question numbers underneath,
  // narrow enough to sit beside the answer review.
  function partResults(parts, questions = null) {
    const container = element("div", "part-results");
    for (const section of ["listening", "reading", "writing"]) {
      const rows = parts.filter((part) => part.section === section).sort((a, b) => a.part - b.part);
      if (!rows.length) continue;
      const group = element("section", "part-results-group");
      const list = element("ul", "part-results-list");
      for (const part of rows) {
        const item = element("li", "part-result");
        const head = element("div", "part-result-head");
        const score = part.total ? part.correct + " / " + part.total + " · " + percentFormat.format(part.correct / part.total)
          : "Self-review";
        head.append(element("h4", "part-result-name", "Part " + part.part + (taskTitle(part.task) ? " · " + taskTitle(part.task) : "")),
          element("span", "part-result-score", score));
        item.append(head);
        const content = questions?.(part);
        if (content) item.append(content);
        list.append(item);
      }
      group.append(element("h3", "", sectionNames[section]), list);
      container.append(group);
    }
    return container;
  }

  // The full logbook dashboard: every level at a glance, then the selected level in depth.
  function renderAnalytics(container, { level, attempts, catalog }) {
    const levels = [1, 2, 3, 4, 5, 6].map((value) => levelSummary(attempts, value, catalog.filter((paper) => Number(paper.level) === value)));
    const totalTime = attempts.reduce((sum, attempt) => sum + (attempt.duration ?? 0), 0);
    const papers = new Set(attempts.map((attempt) => attempt.paperId));
    const passes = attempts.filter((attempt) => attempt.scaled.passed).length;
    const kpis = element("div", "progress-grid analytics-kpis");
    kpis.append(
      statTile("Mock tests finished", String(attempts.length), "", detail(passes + " passed the pass mark")),
      statTile("Practice time", formatDuration(totalTime), "", detail("Time spent in finished tests")),
      statTile("Papers covered", String(papers.size), "/ " + catalog.length, meter(catalog.length ? papers.size / catalog.length : 0, papers.size + " of " + catalog.length + " papers")),
      statTile("Highest level passed", (() => {
        const passed = levels.filter((summary) => summary.passes > 0).map((summary) => summary.level);
        return passed.length ? "HSK " + Math.max(...passed) : "—";
      })(), "", detail("Based on scaled section scores")),
    );

    const overview = element("section", "progress-panel analytics-levels");
    overview.append(element("h3", "", "All levels"));
    const scroll = element("div", "exam-table-scroll");
    const table = element("table", "analytics-level-table");
    const head = element("tr");
    for (const label of ["Level", "Tests", "Best", "Latest", "Average (last 5)", "Passed", "Papers"]) head.append(element("th", "", label));
    const thead = element("thead");
    thead.append(head);
    const body = element("tbody");
    for (const summary of levels) {
      const row = element("tr");
      if (summary.level === level) row.setAttribute("aria-current", "true");
      // A row picks the level shown in depth below the table (exam.js).
      row.dataset.level = String(summary.level);
      row.tabIndex = 0;
      row.title = "Show HSK " + summary.level + " in detail";
      const name = element("th", "", "HSK " + summary.level);
      name.scope = "row";
      const has = summary.history.length > 0;
      row.append(name,
        element("td", "", String(summary.history.length)),
        element("td", "", has ? summary.best.scaled.total + " / " + summary.maximum : "—"),
        element("td", "", has ? String(summary.latest.scaled.total) : "—"),
        element("td", "", has ? String(summary.average) : "—"),
        element("td", "", has ? summary.passes + " of " + summary.history.length : "—"),
        element("td", "", summary.covered.size + " / " + catalog.filter((paper) => Number(paper.level) === summary.level).length));
      body.append(row);
    }
    table.append(thead, body);
    scroll.append(table);
    overview.append(scroll);

    const current = levels[level - 1];
    const detailGrid = element("div", "analytics-detail");
    const trendPanel = element("section", "progress-panel analytics-trend");
    trendPanel.append(element("h3", "", "HSK " + level + " score trend"));
    const breakdown = element("section", "progress-panel analytics-breakdown");
    breakdown.append(element("h3", "", "HSK " + level + " accuracy by part"));
    if (current.history.length) {
      trendPanel.append(element("p", "analytics-note", "Scaled like the score report: each section out of 100, pass mark " + current.pass + "."), trendChart(current));
      const scroll = element("div", "exam-table-scroll");
      scroll.append(partTable(current.parts, current.weakest));
      breakdown.append(scroll);
    } else {
      trendPanel.append(element("p", "analytics-note", "Finish an HSK " + level + " mock test to see your score trend."));
      breakdown.append(element("p", "analytics-note", "Part-by-part accuracy appears after your first HSK " + level + " test."));
    }
    detailGrid.append(trendPanel, breakdown);
    container.replaceChildren(kpis, overview, detailGrid);
  }

  Object.assign(HSKTest, {
    formatDuration, mockAttempts, levelSummary, partName, renderProgress, partResults, renderAnalytics, statusIcon
  });
})();
