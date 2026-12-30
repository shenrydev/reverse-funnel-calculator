// Tests for the Markdown summary in report.js.
const test = require("node:test");
const assert = require("node:assert/strict");

const Report = require("../report.js");
const F = require("../funnel.js");

const TODAY = "2026-12-28";
const summary = (state, today) => Report.buildSummary(F.compute(state, today || TODAY), F);
const exampleText = () => summary(F.example(TODAY));
const section = (text, title) => {
  const start = text.indexOf("### " + title + "\n");
  assert.ok(start >= 0, title);
  const end = text.indexOf("\n### ", start + 4);
  return text.slice(start, end < 0 ? text.length : end);
};

test("the summary opens with the title, the disclaimer and the basis", () => {
  const lines = exampleText().split("\n");
  assert.deepEqual(lines.slice(0, 5), [
    "## Reverse Funnel Calculator",
    "",
    "This is planning arithmetic from the numbers typed in. It is not a forecast and it is not a benchmark.",
    "",
    "Revenue target 500,000 in one quarter, from Jan 1, 2027 to Mar 31, 2027. Average deal size 18,000. Reps: 4.",
  ]);
});

test("the example's headline figures", () => {
  const text = exampleText();
  assert.ok(text.includes("- **Deals needed:** 28 (500,000 / 18,000 = 27.7778, rounded up to 28 because part of a deal cannot be closed)\n"));
  assert.ok(text.includes("- **Lead count needed:** 4,546\n"));
  assert.ok(text.includes("- **Full cycle:** 96 days from Lead to Closed won\n"));
});

test("the example's stage table", () => {
  assert.equal(section(exampleText(), "Needed at each stage"), [
    "### Needed at each stage",
    "",
    "| Stage | Rate to next stage | Needed | Per month | Per week | Per rep |",
    "| --- | --- | --- | --- | --- | --- |",
    "| Lead | 25% | 4,546 | 1,515.2 | 349.7 | 1,136.4 |",
    "| Qualified lead | 40% | 720 | 239.9 | 55.4 | 180 |",
    "| Meeting | 50% | 261 | 86.8 | 20.1 | 65.1 |",
    "| Opportunity | 22% | 131 | 43.4 | 10.1 | 32.6 |",
    "| Closed won |  | 28 | 9.3 | 2.2 | 7 |",
    "",
  ].join("\n"));
});

test("the example's create by table, with its notes", () => {
  assert.equal(section(exampleText(), "Create by dates"), [
    "### Create by dates",
    "",
    "The latest date each stage's volume must exist for the deals to close by Mar 31, 2027.",
    "",
    "| Stage | Days to next stage | Days before the period ends | Create by | Note |",
    "| --- | --- | --- | --- | --- |",
    "| Lead | 5 | 96 | Dec 25, 2026 | Already in the past, and before the period starts |",
    "| Qualified lead | 10 | 91 | Dec 30, 2026 | Before the period starts |",
    "| Meeting | 21 | 81 | Jan 9, 2027 |  |",
    "| Opportunity | 60 | 60 | Jan 30, 2027 |  |",
    "| Closed won |  | 0 | Mar 31, 2027 |  |",
    "",
  ].join("\n"));
});

test("the example's three warnings are listed", () => {
  const lines = section(exampleText(), "Warnings").split("\n").filter((line) => line.startsWith("- "));
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^- The full cycle is 96 days and the period is 90 days long\./);
  assert.match(lines[1], /^- Must exist before the period starts on Jan 1, 2027: Lead \(by Dec 25, 2026\) and Qualified lead \(by Dec 30, 2026\)\./);
  assert.match(lines[2], /^- Create by date already in the past: Lead \(Dec 25, 2026\)\./);
});

test("the example's source table", () => {
  assert.equal(section(exampleText(), "By source"), [
    "### By source",
    "",
    "| Stage | Inbound (50%) | Outbound (30%, own rates) | Partner (20%) | Total |",
    "| --- | --- | --- | --- | --- |",
    "| Lead | 1,263 | 2,778 | 506 | 4,546 |",
    "| Qualified lead | 316 | 278 | 127 | 720 |",
    "| Meeting | 127 | 84 | 51 | 261 |",
    "| Opportunity | 64 | 42 | 26 | 131 |",
    "| Closed won | 14 | 9 | 6 | 28 |",
    "",
  ].join("\n"));
});

test("the example's sensitivity table, with the sentence that names the step", () => {
  assert.equal(section(exampleText(), "Sensitivity"), [
    "### Sensitivity",
    "",
    "The step that matters most is Lead to Qualified lead. Raising it by 5 points in every source, from 25% to 30%, cuts the Lead count needed from 4,546 to 3,325, which is 1,221 fewer.",
    "",
    "| Step | Rate now | Lead at 5 points lower | Change | Lead at 5 points higher | Change |",
    "| --- | --- | --- | --- | --- | --- |",
    "| Lead to Qualified lead | 25% | 7,766 | +3,220 | 3,325 | -1,221 |",
    "| Qualified lead to Meeting | 40% | 5,354 | +808 | 3,953 | -593 |",
    "| Meeting to Opportunity | 50% | 5,051 | +505 | 4,133 | -413 |",
    "| Opportunity to Closed won | 22% | 5,992 | +1,446 | 3,663 | -883 |",
    "",
  ].join("\n"));
});

test("the example's what-if table, and the summary ends with the rounding rule", () => {
  assert.equal(section(exampleText(), "What if"), [
    "### What if",
    "",
    "Changed in the what-if: Opportunity to Closed won rate 22% to 27%.",
    "",
    "The what-if needs a Lead count of 3,663, which is 883 fewer than the base of 4,546.",
    "",
    "| Stage | Base | What if | Change |",
    "| --- | --- | --- | --- |",
    "| Lead | 4,546 | 3,663 | -883 |",
    "| Qualified lead | 720 | 583 | -137 |",
    "| Meeting | 261 | 211 | -50 |",
    "| Opportunity | 131 | 106 | -25 |",
    "| Closed won | 28 | 28 | 0 |",
    "",
    Report.ROUNDING,
    "",
  ].join("\n"));
});

test("the example's sections come in a fixed order", () => {
  const titles = exampleText().split("\n").filter((line) => line.startsWith("### "));
  assert.deepEqual(titles, ["### Warnings", "### Needed at each stage", "### Create by dates", "### By source", "### By month", "### Spend needed", "### Sensitivity", "### What if"]);
});

test("every table row in the example has the same number of cells as its header", () => {
  let width = 0;
  exampleText().split("\n").forEach((line) => {
    if (!line.startsWith("| ")) {
      width = 0;
      return;
    }
    const cells = line.split(" | ").length;
    if (width === 0) width = cells;
    assert.equal(cells, width, line);
  });
});

test("a blank page gives a summary that says what is missing, with no NaN in it", () => {
  const text = summary(F.emptyState(TODAY));
  assert.ok(text.includes("- **Deals needed:** Not available\n"));
  assert.ok(text.includes("- **Lead count needed:** Not available\n"));
  const missing = section(text, "What is missing").split("\n").filter((line) => line.startsWith("- "));
  assert.equal(missing.length, 6);
  assert.equal(missing[0], "- Enter a revenue target.");
  assert.doesNotMatch(text, /NaN|null|undefined|Infinity/);
  assert.doesNotMatch(text, /### (By source|What if)/);
});

test("with no reps the per rep column is left out", () => {
  const state = F.example(TODAY);
  state.reps = "";
  const text = summary(state);
  assert.ok(text.includes("| Stage | Rate to next stage | Needed | Per month | Per week |\n"));
  assert.doesNotMatch(text.split("\n")[4], /Reps/);
});

test("with no start date the create by section is left out", () => {
  const state = F.example(TODAY);
  state.start = "";
  const text = summary(state);
  assert.doesNotMatch(text, /### Create by dates/);
  assert.ok(text.includes("Revenue target 500,000 in one quarter. Average deal size 18,000."));
});

test("a missing rate shows as Not set and a missing count as Not available", () => {
  const state = F.example(TODAY);
  state.sources = [];
  state.stages[1].rate = "";
  const text = summary(state);
  assert.ok(text.includes("| Lead | 25% | Not available | Not available | Not available | Not available |"));
  assert.ok(text.includes("| Qualified lead | Not set | Not available |"));
  assert.ok(text.includes("| Meeting | 50% | 253 |"));
});

for (const [name, escaped] of [
  ["<script>alert(1)</script>", "&lt;script&gt;alert(1)&lt;/script&gt;"],
  ["a | b", "a \\| b"],
  ["[click](http://bad.example)", "\\[click\\](http\\://bad.example)"],
  ["# Heading", "\\# Heading"],
  ["**bold** _it_ `code`", "\\*\\*bold\\*\\* \\_it\\_ \\`code\\`"],
  ["www.bad.example", "www\\.bad.example"],
  ["back\\slash", "back\\\\slash"],
  ["R&D", "R&amp;D"],
  ["<img src=x onerror=alert(1)>", "&lt;img src=x onerror=alert(1)&gt;"],
  ["jo@corp.example", "jo\\@corp.example"],
  ["Leads (ask sam.lee@team.example)", "Leads (ask sam.lee\\@team.example)"],
  ["@handle and a@b", "\\@handle and a\\@b"],
]) {
  test(`a stage named ${JSON.stringify(name.slice(0, 16))} is escaped everywhere in the summary`, () => {
    const state = F.example(TODAY);
    state.stages[0].name = name;
    state.sources[2].name = name;
    const text = summary(state);
    assert.ok(text.includes("| " + escaped + " | 25% | 4,546 |"), "stage table");
    assert.ok(text.includes("- **" + escaped + " count needed:** 4,546"), "headline");
    assert.ok(text.includes(" | " + escaped + " (20%) | Total |"), "source header");
    assert.ok(text.includes("| " + escaped + " to Qualified lead | 25% |"), "sensitivity");
    if (/[<>]/.test(name)) assert.doesNotMatch(text, /<|>/);
    if (name.includes("|")) text.split("\n").filter((line) => line.startsWith("| ")).forEach((line) => assert.doesNotMatch(line.replace(/\\\|/g, ""), /a \| b/));
  });
}

test("a name with line breaks cannot start a new line, a heading or a table row", () => {
  const state = F.example(TODAY);
  state.stages[0].name = "Lead\n## Injected\n| x | y |";
  const text = summary(state);
  assert.doesNotMatch(text, /^## Injected/m);
  assert.equal(text.split("\n").filter((line) => line.startsWith("## ")).length, 1);
});

test("an email address in a name is never left bare, so it cannot become a mailto link", () => {
  assert.equal(Report.escapeMarkdown("jo@corp.example"), "jo\\@corp.example");
  assert.equal(Report.escapeMarkdown("mailto:jo@corp.example"), "mailto\\:jo\\@corp.example");
  const state = F.example(TODAY);
  state.stages[0].name = "jo@corp.example";
  state.stages[4].name = "won@corp.example";
  state.sources[0].name = "in@corp.example";
  const text = summary(state);
  // Every "@" in the summary has a backslash in front of it.
  assert.ok(text.includes("\\@corp.example"));
  assert.doesNotMatch(text, /(^|[^\\])@/);
  // The backslash is escaped first, so a typed backslash cannot undo the escape.
  assert.equal(Report.escapeMarkdown("jo\\@corp.example"), "jo\\\\\\@corp.example");
});

test("escapeMarkdown handles nothing, numbers and very long text", () => {
  assert.equal(Report.escapeMarkdown(null), "");
  assert.equal(Report.escapeMarkdown(undefined), "");
  assert.equal(Report.escapeMarkdown(42), "42");
  assert.equal(Report.escapeMarkdown("x".repeat(700)).length, 603);
  assert.equal(Report.escapeMarkdown("abcdef", 3), "abc...");
});

test("a change is written with its sign, and a missing one in words", () => {
  assert.equal(Report.signed(F, 3220), "+3,220");
  assert.equal(Report.signed(F, -883), "-883");
  assert.equal(Report.signed(F, 0), "0");
  assert.equal(Report.signed(F, null), "Not available");
});

test("the basis line for a month with no reps and no date", () => {
  const result = F.compute({ target: "1000", deal: "100", period: "month", stages: [{ name: "A", rate: "50" }, { name: "B" }] }, TODAY);
  assert.equal(Report.basisLine(result, F), "Revenue target 1,000 in one month. Average deal size 100.");
});

test("the summary carries no long dash and ends with one line break", () => {
  const text = exampleText();
  assert.ok(!text.includes(String.fromCharCode(0x2014)) && !text.includes(String.fromCharCode(0x2013)));
  assert.ok(text.endsWith(".\n") && !text.endsWith("\n\n"));
});

// Monthly weights and spend.

test("the example's by month table, with the weights explained under the heading", () => {
  assert.equal(section(exampleText(), "By month"), [
    "### By month",
    "",
    "The weights add up to 100. Each month's share is its weight divided by 100.",
    "",
    "| Month | Share | Lead | Qualified lead | Meeting | Opportunity | Closed won | Spend |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    "| Jan 2027 | 20% | 910 | 144 | 53 | 27 | 6 | 47,474.75 |",
    "| Feb 2027 | 30% | 1,364 | 216 | 79 | 40 | 9 | 71,212.12 |",
    "| Mar 2027 | 50% | 2,273 | 360 | 131 | 66 | 14 | 118,686.87 |",
    "| Whole period | 100% | 4,546 | 720 | 261 | 131 | 28 | 237,373.74 |",
    "",
    Report.MONTH_NOTE,
    "",
  ].join("\n"));
});

test("the example's spend section says it is arithmetic from the cost typed in", () => {
  assert.equal(section(exampleText(), "Spend needed"), [
    "### Spend needed",
    "",
    "At the cost you typed, the plan implies a spend of 237,373.74 for the quarter. That is 8,545.45 for each deal: 237,373.74 / 27.7778 deals.",
    "",
    "In the what-if the spend is 190,946.5, which is 46,427.24 less than the base. That is 6,874.07 for each deal.",
    "",
    "| Source | Cost for each Lead | Lead needed | Spend |",
    "| --- | --- | --- | --- |",
    "| Inbound | 40 (overall) | 1,263 | 50,505.05 |",
    "| Outbound | 60 | 2,778 | 166,666.67 |",
    "| Partner | 40 (overall) | 506 | 20,202.02 |",
    "| Total |  | 4,546 | 237,373.74 |",
    "",
    Report.SPEND_NOTE,
    "",
  ].join("\n"));
  assert.match(Report.SPEND_NOTE, /It is arithmetic from your own cost\. It is not a budget, a quote or a forecast/);
});

test("with no weights and no cost the summary has neither section, as before", () => {
  const state = F.example(TODAY);
  state.weights = [];
  state.cost = "";
  state.sources[1].cost = "";
  const text = summary(state);
  assert.doesNotMatch(text, /### By month|### Spend needed|Spend|weight/);
  const titles = text.split("\n").filter((line) => line.startsWith("### "));
  assert.deepEqual(titles, ["### Warnings", "### Needed at each stage", "### Create by dates", "### By source", "### Sensitivity", "### What if"]);
});

test("weights without a cost give the by month table with no spend column", () => {
  const state = F.example(TODAY);
  state.cost = "";
  state.sources[1].cost = "";
  const text = summary(state);
  assert.ok(section(text, "By month").includes("| Month | Share | Lead | Qualified lead | Meeting | Opportunity | Closed won |\n"));
  assert.ok(section(text, "By month").includes("| Mar 2027 | 50% | 2,273 | 360 | 131 | 66 | 14 |\n"));
  assert.doesNotMatch(text, /### Spend needed/);
});

test("a cost without weights gives an even by month table and a spend section with no source table", () => {
  const text = summary({
    target: "100000", deal: "5000", period: "quarter", start: "2027-01-01", cost: "10",
    stages: [{ name: "Lead", rate: "20" }, { name: "Meeting", rate: "50" }, { name: "Opportunity", rate: "25" }, { name: "Closed won" }],
  });
  const byMonth = section(text, "By month");
  assert.ok(byMonth.includes("No weights are set, so each of the 3 months gets an even share."));
  assert.ok(byMonth.includes("| Jan 2027 | 33.33% | 267 | 54 | 27 | 7 | 2,666.67 |"));
  assert.ok(byMonth.includes("| Whole period | 100% | 800 | 160 | 80 | 20 | 8,000 |"));
  const spend = section(text, "Spend needed");
  assert.ok(spend.includes("a spend of 8,000 for the quarter. That is 400 for each deal: 8,000 / 20 deals."));
  assert.doesNotMatch(spend, /\| Source \|/);
});

test("a one month period with a cost has a spend section and no by month table", () => {
  const text = summary({ target: "100000", deal: "5000", period: "month", cost: "10", stages: [{ name: "Lead", rate: "20" }, { name: "Won" }] });
  assert.doesNotMatch(text, /### By month/);
  assert.ok(section(text, "Spend needed").includes("a spend of 1,000 for the month."));
});

test("a spend that cannot be worked out is explained, with no figure and no NaN", () => {
  const state = F.example(TODAY);
  state.cost = "";
  const text = summary(state);
  const spend = section(text, "Spend needed");
  assert.ok(spend.includes("The spend cannot be worked out: Inbound and Partner have no cost for each Lead. Enter an overall cost, or a cost for every source."));
  assert.doesNotMatch(spend, /\| Source \|/);
  assert.doesNotMatch(text, /NaN|Infinity|undefined|null/);
  // The by month table is still there for the weights, without a spend column.
  assert.ok(section(text, "By month").includes("| Mar 2027 | 50% | 2,273 | 360 | 131 | 66 | 14 |\n"));
});

test("a missing count shows as Not available in the by month table", () => {
  const state = F.example(TODAY);
  state.stages[0].rate = "";
  state.sources[1].rates[0] = "";
  const text = summary(state);
  assert.ok(section(text, "By month").includes("| Jan 2027 | 20% | Not available | 144 | 53 | 27 | 6 |"));
  assert.ok(section(text, "Spend needed").includes("The spend needs a count for Lead first. See what is missing above."));
});

test("hostile stage and source names are escaped in the by month and spend tables", () => {
  const state = F.example(TODAY);
  state.stages[0].name = "<img src=x>|[a](b)";
  state.stages[2].name = "*bold* `code`";
  state.sources[0].name = "</td><script>x</script>";
  const text = summary(state);
  const byMonth = section(text, "By month");
  assert.ok(byMonth.includes("| Month | Share | &lt;img src=x&gt;\\|\\[a\\](b) | Qualified lead | \\*bold\\* \\`code\\` | Opportunity | Closed won | Spend |"));
  const spend = section(text, "Spend needed");
  assert.ok(spend.includes("| Source | Cost for each &lt;img src=x&gt;\\|\\[a\\](b) | &lt;img src=x&gt;\\|\\[a\\](b) needed | Spend |"));
  assert.ok(spend.includes("| &lt;/td&gt;&lt;script&gt;x&lt;/script&gt; | 40 (overall) |"));
  assert.doesNotMatch(text, /<|>/);
  // Every row of both tables still has as many cells as its header.
  [byMonth, spend].forEach((part) => {
    const rows = part.split("\n").filter((line) => line.startsWith("| "));
    const width = rows[0].split(/(?<!\\)\|/).length;
    rows.forEach((line) => assert.equal(line.split(/(?<!\\)\|/).length, width, line));
  });
});

test("a hostile name in a warning about a source's cost is escaped", () => {
  const state = F.example(TODAY);
  state.sources[0].name = "[click](http://bad.example)";
  state.sources[0].cost = "-1";
  const text = summary(state);
  assert.ok(text.includes("- \\[click\\](http\\://bad.example): the cost for each Lead is not a number of 0 or more, so the overall cost is used."));
});

test("the month and spend tables give the page and the summary the same cells", () => {
  const result = F.compute(F.example(TODAY), TODAY);
  const byMonth = Report.monthTable(result, F);
  assert.deepEqual(byMonth.headers, ["Month", "Share", "Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won", "Spend"]);
  assert.equal(byMonth.rows.length, 4);
  byMonth.rows.forEach((cells) => assert.equal(cells.length, 8));
  const bySource = Report.spendTable(result, F);
  assert.deepEqual(bySource.headers, ["Source", "Cost for each Lead", "Lead needed", "Spend"]);
  assert.deepEqual(bySource.rows[3], ["Total", "", "4,546", "237,373.74"]);
  const text = exampleText();
  byMonth.rows.concat(bySource.rows).forEach((cells) => assert.ok(text.includes("| " + cells.join(" | ") + " |"), cells.join()));
});
