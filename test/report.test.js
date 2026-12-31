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
  assert.deepEqual(titles, ["### Warnings", "### Needed at each stage", "### Create by dates", "### By source", "### Each source's own funnel", "### By month", "### Creation calendar", "### Spend needed", "### Sensitivity", "### What if"]);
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
  ["jo@corp.example", "jo@<!-- -->corp.example"],
  ["Leads (ask sam.lee@team.example)", "Leads (ask sam.lee@<!-- -->team.example)"],
  ["@handle and a@b", "@<!-- -->handle and a@<!-- -->b"],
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

test("an email address in a name is split after the at sign, so it cannot become a mailto link or a mention", () => {
  // A backslash or an entity does not stop the link: the renderer joins the
  // text again first. An empty HTML comment splits it and shows nothing.
  assert.equal(Report.escapeMarkdown("jo@corp.example"), "jo@<!-- -->corp.example");
  assert.equal(Report.escapeMarkdown("mailto:jo@corp.example"), "mailto\\:jo@<!-- -->corp.example");
  assert.equal(Report.escapeMarkdown("Ask @someone now"), "Ask @<!-- -->someone now");
  assert.equal(Report.escapeMarkdown("a@b@c.example"), "a@<!-- -->b@<!-- -->c.example");
  // An at sign with no letter or digit after it starts nothing and is left alone.
  assert.equal(Report.escapeMarkdown("5 @ 20 and x@"), "5 @ 20 and x@");
  // The only markup the escape ever adds is that one fixed comment.
  assert.equal(Report.escapeMarkdown("<b>jo@corp.example</b>"), "&lt;b&gt;jo@<!-- -->corp.example&lt;/b&gt;");
  const state = F.example(TODAY);
  state.stages[0].name = "jo@corp.example";
  state.stages[4].name = "won@corp.example";
  state.sources[0].name = "in@corp.example";
  const text = summary(state);
  assert.ok(text.includes("jo@<!-- -->corp.example"));
  // No "@" in the summary is followed straight by a letter or a digit.
  assert.doesNotMatch(text, /@[A-Za-z0-9]/);
  assert.doesNotMatch(text.replace(/<!-- -->/g, ""), /<|>/);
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
  assert.deepEqual(titles, ["### Warnings", "### Needed at each stage", "### Create by dates", "### By source", "### Each source's own funnel", "### Creation calendar", "### Sensitivity", "### What if"]);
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

// Each source's own funnel, and the actuals so far.

const SO_FAR = { months: "1", counts: ["800", "150", "30", "20", "4"] };
const withActuals = (actuals, changes) => Object.assign(F.example(TODAY), { actuals: actuals || SO_FAR }, changes || {});

test("the example's summary shows each source as a funnel of its own, with the rates it uses", () => {
  const part = section(exampleText(), "Each source's own funnel");
  assert.equal(part, [
    "### Each source's own funnel",
    "",
    "| Source | Share | Revenue | Closed won | Rates | Lead to Closed won rate | Lead for each Closed won | Lead needed | Lead per week | Share of all Lead |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    "| Inbound | 50% | 250,000 | 14 | The main rates | 1.1% | 90.91 | 1,263 | 97.2 | 27.78% |",
    "| Outbound | 30% | 150,000 | 9 | Its own | 0.3% | 333.33 | 2,778 | 213.7 | 61.11% |",
    "| Partner | 20% | 100,000 | 6 | The main rates | 1.1% | 90.91 | 506 | 38.9 | 11.11% |",
    "| Total | 100% | 500,000 | 28 |  | 0.6111% | 163.64 | 4,546 | 349.7 | 100% |",
    "",
    "The rate each source uses at each step:",
    "",
    "| Step | Inbound | Outbound | Partner | Main rates |",
    "| --- | --- | --- | --- | --- |",
    "| Lead to Qualified lead | 25% | 10% | 25% | 25% |",
    "| Qualified lead to Meeting | 40% | 30% | 40% | 40% |",
    "| Meeting to Opportunity | 50% | 50% | 50% | 50% |",
    "| Opportunity to Closed won | 22% | 20% | 22% | 22% |",
    "",
    "- The sources add up to the plan. At full precision their Lead counts sum to 4,545.4545, the figure the total of 4,546 is rounded up from.",
    "- Each source is rounded up on its own, so the shown source counts add up to more than the shown total at Lead (4,547 against 4,546), Qualified lead (721 against 720), Meeting (262 against 261), Opportunity (132 against 131) and Closed won (29 against 28). That is rounding, not extra volume.",
    "- At the main rates alone the whole target would need a Lead count of 2,526. With each source's own rates the plan needs 4,546, which is 2,020 more.",
    "",
    Report.SOURCE_NOTE,
    "",
  ].join("\n"));
});

test("the total row of the source table is the plan itself", () => {
  const result = F.compute(F.example(TODAY), TODAY);
  const made = Report.sourceTable(result, F);
  const total = made.rows[made.rows.length - 1];
  assert.equal(total[3], F.formatCount(result.deals));
  assert.equal(total[7], F.formatCount(result.top.count));
  assert.equal(total[8], F.formatNumber(result.top.perWeek, 1));
  made.rows.forEach((cells) => assert.equal(cells.length, made.headers.length));
  const rates = Report.sourceRatesTable(result, F);
  rates.rows.forEach((cells) => assert.equal(cells.length, rates.headers.length));
  assert.equal(rates.rows.length, result.stages.length - 1);
});

test("with no sources the summary has no source funnel, and with shares over 100% neither", () => {
  const none = F.example(TODAY);
  none.sources = [];
  assert.doesNotMatch(summary(none), /Each source's own funnel|The rate each source uses|add up to the plan/);
  const over = F.example(TODAY);
  over.sources[0].share = "90";
  assert.doesNotMatch(summary(over), /Each source's own funnel|The rate each source uses/);
});

test("a source with a missing rate shows what is not available, never a wrong figure", () => {
  const state = F.example(TODAY);
  state.sources[1].rates[1] = "";
  const part = section(summary(state), "Each source's own funnel");
  assert.ok(part.includes("| Outbound | 30% | 150,000 | 9 | Its own | Not available | Not available | Not available | Not available | Not available |"));
  assert.ok(part.includes("| Total | 100% | 500,000 | 28 |  | Not available | Not available | Not available | Not available | Not available |"));
  assert.ok(part.includes("| Qualified lead to Meeting | 40% | Not set | 40% | 40% |"));
  assert.ok(part.includes("- The sources cannot be added up at Lead until the rates named above are filled in."));
  assert.doesNotMatch(part, /NaN|null|undefined|Infinity/);
});

test("the example with actuals: the basis, the stage furthest behind and one row for each stage", () => {
  const part = section(summary(withActuals()), "Actuals so far against the plan");
  assert.equal(part, [
    "### Actuals so far against the plan",
    "",
    "1 of 3 months is done. 20% of the period's volume was planned by now, by the monthly weights.",
    "",
    "Furthest behind is Meeting: 30 so far against 53 planned by now, which is 57.67% of the plan to date and 23 short. To still reach 261 it needs 231 more, which is 115.1 a month for the 2 months left. The plan for those months was 104.1 a month.",
    "",
    "| Stage | Planned by now | Actual so far | Ahead or behind | Of plan to date | Still needed | Needed a month from here | Needed a week from here | Planned a month from here |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    "| Lead | 910 | 800 | Behind by 110 | 88% | 3,746 | 1,872.8 | 432.2 | 1,818.2 |",
    "| Qualified lead | 144 | 150 | Ahead by 6 | 104.21% | 570 | 284.9 | 65.8 | 287.9 |",
    "| Meeting | 53 | 30 | Behind by 23 | 57.67% | 231 | 115.1 | 26.6 | 104.1 |",
    "| Opportunity | 27 | 20 | Behind by 7 | 76.89% | 111 | 55.1 | 12.7 | 52.1 |",
    "| Closed won | 6 | 4 | Behind by 2 | 72% | 24 | 11.9 | 2.8 | 11.2 |",
    "",
    Report.PROGRESS_NOTE,
    "",
  ].join("\n"));
});

test("with no actuals the summary is word for word what it was", () => {
  assert.doesNotMatch(exampleText(), /Actuals so far|Planned by now|Furthest behind/);
  const blank = withActuals({ months: "", counts: ["", "", "", "", ""] });
  assert.equal(summary(blank), exampleText());
});

test("a stage with no count has blank cells, and the pace columns go when the period is done", () => {
  const some = section(summary(withActuals({ months: "2", counts: ["", "150", "", "", "0"] })), "Actuals so far against the plan");
  assert.ok(some.includes("| Lead | 2,273 | Not set |  |  |  |  |  | 2,272.8 |"));
  assert.ok(some.includes("| Closed won | 14 | 0 | Behind by 14 | 0% | 28 | 27.8 | 6.5 | 13.9 |"));
  const over = section(summary(withActuals({ months: "3", counts: SO_FAR.counts })), "Actuals so far against the plan");
  assert.ok(over.includes("| Stage | Planned by now | Actual so far | Ahead or behind | Of plan to date | Still needed |\n"));
  assert.ok(over.includes("| Lead | 4,546 | 800 | Behind by 3,746 | 17.6% | 3,746 |\n"));
  assert.ok(over.includes("3 of 3 months are done, so the whole plan was due by now."));
  const onPlan = section(summary(withActuals({ months: "1", counts: ["910", "", "", "", ""] })), "Actuals so far against the plan");
  assert.ok(onPlan.includes("| Lead | 910 | 910 | On plan | 100.1% | 3,636 |"));
  assert.ok(onPlan.includes("No stage with a count so far is behind its plan to date."));
});

test("counts with no months done give the section one line that says what to choose", () => {
  const part = section(summary(withActuals({ months: "", counts: SO_FAR.counts })), "Actuals so far against the plan");
  assert.equal(part.trim(), "### Actuals so far against the plan\n\nChoose how much of the period is done to compare the counts so far with the plan.");
});

test("every table row with sources and actuals has the same number of cells as its header", () => {
  for (const state of [withActuals(), withActuals({ months: "3", counts: SO_FAR.counts }), withActuals(SO_FAR, { period: "month" }), withActuals(SO_FAR, { sources: [] })]) {
    let width = 0;
    summary(F.normalize(state)).split("\n").forEach((line) => {
      if (!line.startsWith("| ")) {
        width = 0;
        return;
      }
      const cells = line.replace(/\\\|/g, "").split("|").length;
      if (width === 0) width = cells;
      assert.equal(cells, width, line);
    });
  }
});

for (const [name, escaped] of [
  ["<script>alert(1)</script>", "&lt;script&gt;alert(1)&lt;/script&gt;"],
  ["a | b", "a \\| b"],
  ["[x](http://bad.example)", "\\[x\\](http\\://bad.example)"],
  ["jo@corp.example", "jo@<!-- -->corp.example"],
  ["**bold**", "\\*\\*bold\\*\\*"],
]) {
  test(`a name of ${JSON.stringify(name.slice(0, 12))} is escaped in the source funnel and the actuals`, () => {
    const state = withActuals();
    state.stages[0].name = name;
    state.stages[2].name = name + "2";
    state.stages[4].name = name;
    state.sources[1].name = name;
    const text = summary(state);
    const sources = section(text, "Each source's own funnel");
    assert.ok(sources.includes("| Source | Share | Revenue | " + escaped + " | Rates | " + escaped + " to " + escaped + " rate | " + escaped + " for each " + escaped + " | "), "header");
    assert.ok(sources.includes("| " + escaped + " | 30% | 150,000 | 9 | Its own |"), "source row");
    assert.ok(sources.includes("| Step | Inbound | " + escaped + " | Partner | Main rates |"), "rates header");
    assert.ok(sources.includes("their " + escaped + " counts sum to"), "note");
    const actuals = section(text, "Actuals so far against the plan");
    assert.ok(actuals.includes("| " + escaped + " | 910 | 800 | Behind by 110 |"), "actuals row");
    assert.ok(actuals.includes("Furthest behind is " + escaped + "2: 30 so far"), "sentence");
    assert.doesNotMatch(text.replace(/<!-- -->/g, ""), /<|>/);
    assert.doesNotMatch(text, /@[A-Za-z0-9]/);
    assert.doesNotMatch(text.replace(/\\\[/g, "").replace(/\\\]/g, ""), /\[x\]\(/);
  });
}

test("the notes under the two new sections say plainly what they are not", () => {
  assert.match(Report.PROGRESS_NOTE, /It takes no credit for a later stage being ahead/);
  assert.match(Report.PROGRESS_NOTE, /This is arithmetic from the counts typed in, not a forecast of where the period will end\.$/);
  assert.match(Report.SOURCE_NOTE, /Each source's count is rounded up on its own/);
});

// The creation calendar, the open pipeline and the capacity check in the summary.

const withNew = (open, capacity, changes) => Object.assign(F.example(TODAY), { open: open || [], capacity: capacity || {} }, changes || {});
const FULL = () => withNew(["200", "50", "30", "10"], { stage: "2", max: "3" });

test("the example's creation calendar section", () => {
  assert.equal(section(exampleText(), "Creation calendar"), [
    "### Creation calendar",
    "",
    "Each month's deals, by the monthly weights, are taken to close evenly across the days of the month. Each stage is created its days to Closed won earlier: Lead 96 days, Qualified lead 91 days, Meeting 81 days and Opportunity 60 days.",
    "",
    "| Create in | Lead | Qualified lead | Meeting | Opportunity | Closed won | Note |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    "| Sep 2026 | 118 | 0 | 0 | 0 | 0 | Already over, and before the period starts |",
    "| Oct 2026 | 987 | 140 | 34 | 0 | 0 | Already over, and before the period starts |",
    "| Nov 2026 | 1,609 | 233 | 72 | 25 | 0 | Already over, and before the period starts |",
    "| Dec 2026 | 1,833 | 349 | 118 | 43 | 0 | Before the period starts |",
    "| Jan 2027 | 0 | 0 | 38 | 63 | 6 |  |",
    "| Feb 2027 | 0 | 0 | 0 | 0 | 9 |  |",
    "| Mar 2027 | 0 | 0 | 0 | 0 | 14 |  |",
    "| Before the period starts | 4,546 | 720 | 223 | 68 | 0 |  |",
    "| Whole plan | 4,546 | 720 | 261 | 131 | 28 |  |",
    "",
    "- To be created in months that end before the period starts on Jan 1, 2027: Lead 4,546, Qualified lead 720, Meeting 223 and Opportunity 68.",
    "- In months that are already over: Lead 2,713, Qualified lead 372, Meeting 105 and Opportunity 25. Whatever of that does not exist yet cannot close on plan at the stage lengths given.",
    "",
    Report.CALENDAR_NOTE,
    "",
  ].join("\n"));
});

test("the calendar table: a row for each calendar month, then what falls before the period, then the total", () => {
  const result = F.compute(F.example(TODAY), TODAY);
  const made = Report.calendarTable(result, F);
  assert.equal(made.rows.length, result.calendar.rows.length + 2);
  assert.equal(made.totals, 2);
  made.rows.forEach((cells) => assert.equal(cells.length, made.headers.length));
  // With nothing before the period there is no such row.
  const state = F.example(TODAY);
  state.stages.forEach((stage) => (stage.days = ""));
  const flat = Report.calendarTable(F.compute(state, TODAY), F);
  assert.equal(flat.totals, 1);
  assert.deepEqual(flat.rows.map((cells) => cells[0]), ["Jan 2027", "Feb 2027", "Mar 2027", "Whole plan"]);
});

test("the calendar section is left out with no start date, and the by month note points at it", () => {
  const state = F.example(TODAY);
  state.start = "";
  assert.doesNotMatch(summary(state), /### Creation calendar/);
  assert.match(Report.MONTH_NOTE, /This is a flat split of the volume: every stage gets the same share in the same month\. It is not when to create it\. The creation calendar is the table that moves each stage earlier by its days\.$/);
  assert.match(Report.CALENDAR_NOTE, /Every unit is taken to need exactly the days typed for each step/);
});

test("the open pipeline section shows the table, the arithmetic and the notes", () => {
  assert.equal(section(summary(FULL()), "Open pipeline already in hand"), [
    "### Open pipeline already in hand",
    "",
    "Carried forward at the remaining rates, the open pipeline should become 8.49 Closed won. The plan needs 27.7778, so 19.29 still have to come from new Lead. That takes a Lead count of 3,156, not 4,546.",
    "",
    "| Stage | Plan needs | Open now | Rate from here to Closed won | Should become Closed won | Open here or later, counted here | Still to create |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    "| Lead | 4,546 | 200 | 0.6111% | 1.22 | 1,389.58 | 3,156 |",
    "| Qualified lead | 720 | 50 | 3.8596% | 1.93 | 188.35 | 532 |",
    "| Meeting | 261 | 30 | 10.6796% | 3.2 | 50 | 211 |",
    "| Opportunity | 131 | 10 | 21.3592% | 2.14 | 10 | 121 |",
    "| Closed won | 28 |  |  |  |  | 28 |",
    "",
    "The arithmetic, at full precision:",
    "",
    "- Lead: 4,545.45 needed - 200 open at this stage - 315.79 (50 open at Qualified lead / 15.8333%) - 524.27 (30 open at Meeting / 5.7222%) - 349.51 (10 open at Opportunity / 2.8611%) = 3,155.88, shown as 3,156.",
    "- Qualified lead: 719.7 needed - 50 open at this stage - 83.01 (30 open at Meeting / 36.1404%) - 55.34 (10 open at Opportunity / 18.0702%) = 531.35, shown as 532.",
    "- Meeting: 260.1 needed - 30 open at this stage - 20 (10 open at Opportunity / 50%) = 210.1, shown as 211.",
    "- Opportunity: 130.05 needed - 10 open at this stage = 120.05, shown as 121.",
    "",
    "- A source has its own rates, so the open pipeline is carried at the plan's blended rate for each step: the count needed at the next stage divided by the count needed at this one.",
    "- Counting the full days from its stage, what is open at Lead (96 days) would close after the period ends on Mar 31, 2027. It is still counted, so take off what you do not expect to close in time.",
    "",
    Report.PIPELINE_NOTE,
    "",
  ].join("\n"));
});

test("with open pipeline the calendar's total row says still to create", () => {
  const text = section(summary(FULL()), "Creation calendar");
  assert.ok(text.includes("| Still to create | 3,156 | 532 | 211 | 121 | 28 |  |"));
  assert.doesNotMatch(text, /Whole plan/);
  assert.ok(text.includes("The counts are what still has to be created after the open pipeline, taken off every month in the same proportion."));
});

test("the capacity check section says plainly when the plan needs more than the maximum, and by how much", () => {
  assert.equal(section(summary(FULL()), "Capacity check"), [
    "### Capacity check",
    "",
    "The plan needs more than the maximum. Spread over the 13 weeks of the quarter, it needs 4.1 Meeting for each rep each week, which is 1.1 more than the maximum of 3 you typed. At 3 a week that volume takes 5.4 reps, and the plan has 4.",
    "",
    "210.1 Meeting still to create / 13 weeks / 4 reps = 4.0404 for each rep each week, shown rounded up as 4.1.",
    "",
    "By the creation calendar the busiest month is Dec 2026: 95 Meeting, which is 5.5 for each rep each week. 2 of 7 months need more than the maximum of 3: Nov 2026 (by 0.4) and Dec 2026 (by 2.5).",
    "",
    "| Create in | Meeting | For each rep each week | Against the maximum of 3 |",
    "| --- | --- | --- | --- |",
    "| Sep 2026 | 0 | 0 | Within |",
    "| Oct 2026 | 28 | 1.6 | Within |",
    "| Nov 2026 | 58 | 3.4 | Over by 0.4 |",
    "| Dec 2026 | 95 | 5.5 | Over by 2.5 |",
    "| Jan 2027 | 31 | 1.8 | Within |",
    "| Feb 2027 | 0 | 0 | Within |",
    "| Mar 2027 | 0 | 0 | Within |",
    "",
    Report.CAPACITY_NOTE,
    "",
  ].join("\n"));
});

test("with no maximum the capacity table has no column to compare with, and the page's own words name no figure", () => {
  const text = section(summary(withNew([], { stage: "2", max: "" })), "Capacity check");
  assert.ok(text.includes("| Create in | Meeting | For each rep each week |\n"));
  assert.ok(text.includes("| Dec 2026 | 118 | 6.8 |\n"));
  assert.doesNotMatch(text, /Within|Over by/);
  assert.match(Report.CAPACITY_NOTE, /The page has none of its own and does not say what a rep should handle\./);
  assert.doesNotMatch(Report.CAPACITY_NOTE + Report.PIPELINE_NOTE + Report.CALENDAR_NOTE, /typical|usually|most teams|benchmark/i);
});

test("a section that cannot be worked out says what it needs, and one that is not asked for is left out", () => {
  const text = summary(withNew(["abc", "", "", ""], { stage: "", max: "4" }));
  assert.equal(section(text, "Open pipeline already in hand"), "### Open pipeline already in hand\n\nNo open count can be used yet. See the notes above.\n");
  assert.equal(section(text, "Capacity check").split("\n")[2], "Choose a stage to check its figures for each rep each week.");
  assert.doesNotMatch(exampleText(), /### Open pipeline|### Capacity check/);
  const noReps = summary(withNew([], { stage: "2", max: "4" }, { reps: "" }));
  assert.ok(noReps.includes("Enter the number of reps to see the Meeting figure for each rep each week."));
});

test("the new sections sit between the by month table and the spend", () => {
  const titles = summary(FULL()).split("\n").filter((line) => line.startsWith("### "));
  assert.deepEqual(titles.slice(5), ["### By month", "### Open pipeline already in hand", "### Creation calendar", "### Capacity check", "### Spend needed", "### Sensitivity", "### What if"]);
});

test("a hostile stage name is escaped in every new table, sentence and line of arithmetic", () => {
  const state = FULL();
  state.stages[2].name = "<b>x</b>|[a](http://bad.example)";
  state.stages[0].name = "me@bad.example *x*";
  const text = summary(state);
  for (const title of ["Open pipeline already in hand", "Creation calendar", "Capacity check"]) {
    const part = section(text, title);
    assert.doesNotMatch(part, /<img|<b>/, title);
    assert.doesNotMatch(part, /[^\\]\|\[a\]/, title);
    assert.doesNotMatch(part, /@bad/, title);
    assert.ok(part.includes("me@<!-- -->bad.example \\*x\\*") || title === "Capacity check", title);
    assert.ok(part.includes("&lt;b&gt;x&lt;/b&gt;\\|\\[a\\](http\\://bad.example)"), title);
    // Every table row still has as many cells as its header.
    let width = 0;
    part.split("\n").forEach((line) => {
      if (!line.startsWith("| ")) {
        width = 0;
        return;
      }
      const cells = line.split(/(?<!\\) \| /).length;
      if (width === 0) width = cells;
      assert.equal(cells, width, line);
    });
  }
});

test("an @ before a letter or a digit of any script, not only an unaccented one, cannot become a mention in the Markdown", () => {
  assert.equal(Report.escapeMarkdown("ask @\u00e9mile about it"), "ask @<!-- -->\u00e9mile about it");
  assert.equal(Report.escapeMarkdown("@\u03a9mega and odette@\u00e9cole.example"), "@<!-- -->\u03a9mega and odette@<!-- -->\u00e9cole.example");
  assert.equal(Report.escapeMarkdown("cc @\u043e\u043b\u044c\u0433\u0430 and @\u0663abc"), "cc @<!-- -->\u043e\u043b\u044c\u0433\u0430 and @<!-- -->\u0663abc");
  // An @ before a space or a mark is still left as it is.
  assert.equal(Report.escapeMarkdown("5 @ 10, @"), "5 @ 10, @");
});
