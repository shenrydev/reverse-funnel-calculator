// Tests for the CSV writer in csv.js and the rows built for the download.
const test = require("node:test");
const assert = require("node:assert/strict");

const Csv = require("../csv.js");
const Report = require("../report.js");
const F = require("../funnel.js");

const TODAY = "2026-12-28";
const allRowsFor = (state) => Report.buildCsvRows(F.compute(state, TODAY));
// The blocks for the open pipeline, the creation calendar and the capacity
// check always come last. The rows above them are the file as it was before
// those blocks existed, and the older tests below read only that part, so
// they prove it has not moved.
const NEWER = ["Open pipeline", "Creation calendar", "Capacity check"];
const olderPart = (rows) => {
  const at = rows.findIndex((row) => NEWER.includes(row[0]));
  return at < 0 ? rows : rows.slice(0, at - 1);
};
const rowsFor = (state) => olderPart(allRowsFor(state));
const exampleRows = () => rowsFor(F.example(TODAY));

for (const start of ["=", "+", "-", "@", "\t", "\r"]) {
  test(`a text cell that starts with ${JSON.stringify(start)} gets a leading apostrophe`, () => {
    assert.equal(Csv.safeCell(start + "SUM(A1:A9)"), "'" + start + "SUM(A1:A9)");
  });
}

test("well known formula attacks are written as text", () => {
  ['=HYPERLINK("http://bad.example","Click")', "=cmd|' /C calc'!A0", "+1+1", "-2+3", "@SUM(1,1)"].forEach((attack) => {
    assert.equal(Csv.safeCell(attack).charAt(0), "'");
  });
});

test("ordinary text is left alone", () => {
  ["Qualified lead", "A-1", "3 = 3", "a+b", "", "100%"].forEach((text) => assert.equal(Csv.safeCell(text), text));
});

test("a real number is written as a number, a negative one included", () => {
  assert.equal(Csv.safeCell(4546), "4546");
  assert.equal(Csv.safeCell(0), "0");
  assert.equal(Csv.safeCell(-883), "-883");
  assert.equal(Csv.safeCell(27.77777777777778), "27.77777777777778");
});

test("a number typed as text is still made safe", () => {
  assert.equal(Csv.safeCell("-2"), "'-2");
  assert.equal(Csv.safeCell("+15550100"), "'+15550100");
});

test("nothing, and numbers that are not finite, become plain text", () => {
  assert.equal(Csv.safeCell(null), "");
  assert.equal(Csv.safeCell(undefined), "");
  assert.equal(Csv.safeCell(NaN), "NaN");
  assert.equal(Csv.safeCell(-Infinity), "'-Infinity");
});

test("cells with commas, quotes or line breaks are quoted, and quotes are doubled", () => {
  assert.equal(Csv.serialize([["a,b", 'say "hi"', "two\nlines", "plain"]]), '"a,b","say ""hi""","two\nlines",plain');
});

test("a formula cell with a comma is made safe first and quoted second", () => {
  assert.equal(Csv.serialize([["=SUM(1,2)"]]), '"\'=SUM(1,2)"');
});

test("rows are joined with CRLF, which every spreadsheet reads", () => {
  assert.equal(Csv.serialize([["a", "b"], [1, 2]]), "a,b\r\n1,2");
});

test("the download's fixed columns", () => {
  assert.deepEqual(Report.CSV_HEADERS, [
    "Stage",
    "Rate to next stage %",
    "Days to next stage",
    "Needed (exact)",
    "Needed (rounded up)",
    "Per month",
    "Per week",
    "Per rep",
    "Days before the period ends",
    "Create by",
    "Date note",
  ]);
});

test("the example's download opens with a header row and one row for each stage", () => {
  const rows = exampleRows();
  // 6 rows for the stages, 5 for the months, 8 for the spend and 5 for the sources, each block after an empty row.
  assert.equal(rows.length, 24);
  assert.deepEqual(rows[0], Report.CSV_HEADERS.concat(["Inbound needed", "Outbound needed", "Partner needed", "What if needed", "What if change"]));
  rows.forEach((row) => assert.equal(row.length, 16));
});

test("the example's first row holds the exact figure, the rounded count and the date", () => {
  assert.deepEqual(exampleRows()[1], [
    "Lead", 25, 5, 4545.454545454545, 4546, 1515.2, 349.7, 1136.4, 96, "2026-12-25",
    "Already in the past, and before the period starts", 1263, 2778, 506, 3663, -883,
  ]);
});

test("the example's last row is the won deals, with no rate or days to a next stage", () => {
  assert.deepEqual(exampleRows()[5], ["Closed won", "", "", 27.77777777777778, 28, 9.3, 2.2, 7, 0, "2027-03-31", "", 14, 9, 6, 28, 0]);
});

test("the example's file as written", () => {
  const lines = Csv.serialize(exampleRows()).split("\r\n");
  assert.equal(lines.length, 24);
  assert.equal(lines[2], "Qualified lead,40,10,719.6969696969697,720,239.9,55.4,180,91,2026-12-30,Before the period starts,316,278,127,583,-137");
  assert.equal(lines[1], 'Lead,25,5,4545.454545454545,4546,1515.2,349.7,1136.4,96,2026-12-25,"Already in the past, and before the period starts",1263,2778,506,3663,-883');
});

test("numbers in the download are numbers, not text", () => {
  exampleRows().slice(1, 6).forEach((row) => {
    [3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15].forEach((column) => assert.equal(typeof row[column], "number", "column " + column));
  });
});

test("with no sources and no what-if the download has only the fixed columns", () => {
  const state = F.example(TODAY);
  state.sources = [];
  state.whatIf = { deal: "", rates: [] };
  state.weights = [];
  state.cost = "";
  const rows = rowsFor(state);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[0], Report.CSV_HEADERS);
  rows.forEach((row) => assert.equal(row.length, 11));
});

test("a figure that cannot be worked out is an empty cell, never NaN or the word null", () => {
  const rows = rowsFor(F.emptyState(TODAY));
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[1].slice(0, 9), ["Lead", "", "", "", "", "", "", "", 0]);
  assert.doesNotMatch(Csv.serialize(rows), /NaN|null|undefined|Infinity/);
});

test("with no start date the create by column is empty", () => {
  const state = F.example(TODAY);
  state.start = "";
  rowsFor(state).slice(1, 6).forEach((row) => assert.equal(row[9], ""));
});

for (const name of ['=HYPERLINK("http://bad.example","Lead")', "+15550100", "-Lead", "@lead", "=1+1"]) {
  test(`a stage named ${name.slice(0, 12)} cannot start a formula in the file`, () => {
    const state = F.example(TODAY);
    state.stages[0].name = name;
    const line = Csv.serialize(rowsFor(state)).split("\r\n")[1];
    assert.ok(line.startsWith("'" + name.slice(0, 10)) || line.startsWith('"\'' + name.slice(0, 10)), line.slice(0, 40));
  });
}

test("a source name that is a formula is neutralized in the header row", () => {
  const state = F.example(TODAY);
  state.sources[0].name = "=cmd|' /C calc'!A0";
  const header = Csv.serialize(rowsFor(state)).split("\r\n")[0];
  assert.ok(header.includes(",'=cmd|' /C calc'!A0 needed,"), header);
});

test("a stage name with a tab or a line break in front loses it, so it cannot hide a formula from the check", () => {
  const state = F.example(TODAY);
  state.stages[0].name = "\t=1+1\r\n=2+2";
  const rows = rowsFor(state);
  assert.equal(rows[1][0], "=1+1 =2+2");
  assert.ok(Csv.serialize(rows).split("\r\n")[1].startsWith("'=1+1 =2+2,"));
});

test("no text cell of the example file starts a formula once written", () => {
  exampleRows().forEach((row) => row.forEach((cell) => {
    if (typeof cell !== "number") assert.doesNotMatch(Csv.safeCell(cell), /^[=+\-@\t\r]/);
  }));
});

test("the written example file parses back to 24 lines of 16 cells", () => {
  const lines = Csv.serialize(exampleRows()).split("\r\n");
  assert.equal(lines.length, 24);
  lines.forEach((line) => {
    // Count cells by walking the line and skipping quoted commas.
    let cells = 1;
    let quoted = false;
    for (const char of line) {
      if (char === '"') quoted = !quoted;
      else if (char === "," && !quoted) cells++;
    }
    assert.equal(cells, 16);
  });
});

// The month and spend blocks that follow the stage rows.

test("the example's month block: a header, then one row for each month", () => {
  const rows = exampleRows();
  assert.deepEqual(rows[6], new Array(16).fill(""));
  assert.deepEqual(rows[7].slice(0, 8), ["Month", "Share %", "Lead needed", "Qualified lead needed", "Meeting needed", "Opportunity needed", "Closed won needed", "Spend"]);
  assert.deepEqual(rows.slice(8, 11).map((row) => row.slice(0, 7)), [
    ["Jan 2027", 20, 910, 144, 53, 27, 6],
    ["Feb 2027", 30, 1364, 216, 79, 40, 9],
    ["Mar 2027", 50, 2273, 360, 131, 66, 14],
  ]);
  rows.slice(8, 11).forEach((row) => assert.equal(typeof row[7], "number"));
  const spend = rows.slice(8, 11).reduce((total, row) => total + row[7], 0);
  assert.ok(Math.abs(spend - 237373.73737373736) < 1e-6);
});

test("the example's spend block: each source, the total, the cost for each deal and the what-if", () => {
  const rows = exampleRows();
  assert.deepEqual(rows[11], new Array(16).fill(""));
  assert.deepEqual(rows[12].slice(0, 5), ["Spend", "Share of target %", "Cost for each Lead", "Lead needed (exact)", "Spend"]);
  assert.deepEqual(rows.slice(13, 16).map((row) => row.slice(0, 3)), [["Inbound", 50, 40], ["Outbound", 30, 60], ["Partner", 20, 40]]);
  assert.deepEqual(rows[16].slice(0, 4), ["Total", "", "", 4545.454545454545]);
  assert.equal(rows[17][0], "Implied cost for each deal");
  assert.ok(Math.abs(rows[17][4] - 8545.454545454544) < 1e-9);
  assert.equal(rows[18][0], "What if total");
  assert.ok(Math.abs(rows[18][4] - 190946.50205761322) < 1e-6);
  const lines = Csv.serialize(rows).split("\r\n");
  assert.equal(lines[9], "Feb 2027,30,1364,216,79,40,9,71212.1212121212,,,,,,,,");
  assert.equal(lines[14], "Outbound,30,60,2777.7777777777774,166666.66666666663,,,,,,,,,,,");
});

test("every row of the download is as wide as the header, whatever blocks it has", () => {
  const variants = [F.example(TODAY), F.emptyState(TODAY)];
  const noSources = F.example(TODAY);
  noSources.sources = [];
  noSources.whatIf = { deal: "", rates: [] };
  variants.push(noSources);
  const year = F.normalize(Object.assign(F.example(TODAY), { period: "year" }));
  year.stages = year.stages.slice(0, 1).concat([{ name: "Won" }]);
  variants.push(F.normalize(year));
  variants.forEach((state) => {
    const rows = rowsFor(state);
    rows.forEach((row) => assert.equal(row.length, rows[0].length));
    assert.doesNotMatch(Csv.serialize(rows), /NaN|null|undefined|Infinity/);
  });
});

test("weights with no cost add the month block and no spend column or spend block", () => {
  const state = F.example(TODAY);
  state.cost = "";
  state.sources[1].cost = "";
  const rows = rowsFor(state);
  // The stage rows, the month block and the source block.
  assert.equal(rows.length, 16);
  assert.equal(rows[12][0], "Source");
  assert.deepEqual(rows[7].slice(0, 8), ["Month", "Share %", "Lead needed", "Qualified lead needed", "Meeting needed", "Opportunity needed", "Closed won needed", ""]);
});

test("a cost with no sources adds one spend row and no total row", () => {
  const state = F.example(TODAY);
  state.sources = [];
  state.weights = [];
  state.period = "month";
  const rows = rowsFor(state);
  // An empty row, the header, one row for everything, the cost for each deal and the what-if.
  assert.equal(rows.length, 6 + 5);
  assert.equal(rows[10][0], "What if total");
  assert.deepEqual(rows[7].slice(0, 5), ["Spend", "Share of target %", "Cost for each Lead", "Lead needed (exact)", "Spend"]);
  assert.deepEqual(rows[8].slice(0, 3), ["All", 100, 40]);
  assert.equal(rows[9][0], "Implied cost for each deal");
});

test("a spend that cannot be worked out adds no spend block", () => {
  const state = F.example(TODAY);
  state.cost = "abc";
  state.sources[1].cost = "";
  assert.equal(rowsFor(state).length, 16);
  state.weights = [];
  assert.equal(rowsFor(state).length, 11);
  rowsFor(state).forEach((row) => assert.notEqual(row[0], "Spend"));
});

test("a twelve month year with a start in the middle of a month quotes its month names", () => {
  const state = F.normalize(Object.assign(F.example(TODAY), { period: "year", start: "2027-01-15" }));
  const lines = Csv.serialize(rowsFor(state)).split("\r\n");
  assert.equal(lines.length, 6 + 14 + 8 + 5);
  assert.ok(lines[8].startsWith('"Month 1, from Jan 15, 2027",20,'), lines[8]);
  assert.ok(lines[19].startsWith('"Month 12, from Dec 15, 2027",0,0,0,0,0,0,0,'), lines[19]);
});

for (const name of ['=HYPERLINK("http://bad.example","x")', "+15550100", "-Lead", "@lead", "=cmd|' /C calc'!A0"]) {
  test(`a name of ${name.slice(0, 12)} cannot start a formula in the month or spend blocks`, () => {
    const state = F.example(TODAY);
    state.stages[0].name = name;
    state.sources[0].name = name;
    const rows = rowsFor(state);
    const lines = Csv.serialize(rows).split("\r\n");
    // The month header's first stage column, and the spend block's source row.
    assert.equal(rows[7][2], F.cleanName(name) + " needed");
    assert.equal(rows[13][0], F.cleanName(name));
    assert.ok(lines[13].startsWith("'") || lines[13].startsWith('"\''), lines[13].slice(0, 40));
    rows.forEach((row) => row.forEach((cell) => {
      if (typeof cell !== "number") assert.doesNotMatch(Csv.safeCell(cell), /^[=+\-@\t\r]/);
    }));
  });
}

// The source block and the actuals block that follow the others.

const SO_FAR = { months: "1", counts: ["800", "150", "30", "20", "4"] };

test("the example's source block: a header, then each source with its rates and its own funnel", () => {
  const rows = exampleRows();
  assert.deepEqual(rows[19], new Array(16).fill(""));
  assert.deepEqual(rows[20].slice(0, 12), [
    "Source", "Share of target %", "Revenue", "Closed won needed (exact)",
    "Lead to Qualified lead rate %", "Qualified lead to Meeting rate %", "Meeting to Opportunity rate %", "Opportunity to Closed won rate %",
    "Lead to Closed won rate %", "Lead for each Closed won", "Lead needed (exact)", "Share of all Lead %",
  ]);
  assert.deepEqual(rows.slice(21, 24).map((row) => row.slice(0, 3)), [["Inbound", 50, 250000], ["Outbound", 30, 150000], ["Partner", 20, 100000]]);
  assert.deepEqual(rows[22].slice(4, 8), [10, 30, 50, 20]);
  assert.deepEqual(rows[21].slice(4, 8), [25, 40, 50, 22]);
  rows.slice(21, 24).forEach((row) => row.slice(1, 12).forEach((cell) => assert.equal(typeof cell, "number")));
  const leads = rows.slice(21, 24).reduce((total, row) => total + row[10], 0);
  assert.ok(Math.abs(leads - rows[1][3]) < 1e-6);
  const shares = rows.slice(21, 24).reduce((total, row) => total + row[11], 0);
  assert.ok(Math.abs(shares - 100) < 1e-9);
});

test("with no sources there is no source block, and with no actuals no actuals block", () => {
  const state = F.example(TODAY);
  state.sources = [];
  const text = Csv.serialize(rowsFor(state));
  assert.doesNotMatch(text, /\nSource,|Actuals so far/);
  assert.doesNotMatch(Csv.serialize(exampleRows()), /Actuals so far/);
});

test("the actuals block: one row for each stage, numbers as numbers, blanks for what is not typed", () => {
  const state = Object.assign(F.example(TODAY), { actuals: { months: "1", counts: ["800", "", "30", "20", "4"] } });
  const rows = rowsFor(state);
  assert.equal(rows.length, 24 + 7);
  assert.deepEqual(rows[24], new Array(16).fill(""));
  assert.deepEqual(rows[25].slice(0, 12), [
    "Actuals so far", "Months done", "Months left", "Planned by now (exact)", "Planned by now (rounded up)", "Actual so far", "Ahead or behind",
    "Of plan to date %", "Still needed (exact)", "Needed a month from here", "Needed a week from here", "Planned a month from here",
  ]);
  assert.deepEqual(rows[26].slice(0, 3), ["Lead", 1, 2]);
  assert.ok(Math.abs(rows[26][3] - 909.090909090909) < 1e-9);
  assert.deepEqual(rows[26].slice(4, 7), [910, 800, -110]);
  assert.deepEqual(rows[26].slice(9, 12), [1872.8, 432.2, 1818.2]);
  // A stage with no count keeps its plan and leaves the rest empty.
  assert.deepEqual(rows[27].slice(4, 12), [144, "", "", "", "", "", "", 287.9]);
  assert.deepEqual(rows.slice(26, 31).map((row) => row[0]), ["Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won"]);
  rows.forEach((row) => assert.equal(row.length, 16));
  assert.doesNotMatch(Csv.serialize(rows), /NaN|null|undefined|Infinity/);
});

test("counts with no months done add no actuals block, and a finished period has empty pace cells", () => {
  const noMonths = Object.assign(F.example(TODAY), { actuals: { months: "", counts: SO_FAR.counts } });
  assert.equal(rowsFor(noMonths).length, 24);
  const over = rowsFor(Object.assign(F.example(TODAY), { actuals: { months: "3", counts: SO_FAR.counts } }));
  assert.deepEqual(over[26].slice(0, 3), ["Lead", 3, 0]);
  assert.deepEqual(over[26].slice(9, 12), ["", "", ""]);
});

test("every row is as wide as the header with sources and actuals, for two to eight stages", () => {
  for (const count of [2, 5, 8]) {
    const stages = Array.from({ length: count }, (unused, index) => ({ name: "S" + index, rate: "50", days: "1" }));
    const state = F.normalize({
      target: "1000", deal: "10", period: "year", start: "2027-01-01", points: "5", stages,
      sources: [{ name: "A", share: "60", own: true, rates: stages.map(() => "40") }, { name: "B", share: "30" }],
      actuals: { months: "5", counts: stages.map(() => "3") },
    });
    const rows = rowsFor(state);
    rows.forEach((row) => assert.equal(row.length, rows[0].length));
    assert.doesNotMatch(Csv.serialize(rows), /NaN|null|undefined|Infinity/);
    assert.ok(rows.some((row) => row[0] === "Unassigned"));
  }
});

for (const name of ['=HYPERLINK("http://bad.example","x")', "+15550100", "-Lead", "@lead", "=cmd|' /C calc'!A0"]) {
  test(`a name of ${name.slice(0, 12)} cannot start a formula in the source or actuals blocks`, () => {
    const state = Object.assign(F.example(TODAY), { actuals: SO_FAR });
    state.stages[0].name = name;
    state.sources[0].name = name;
    const rows = rowsFor(state);
    const lines = Csv.serialize(rows).split("\r\n");
    assert.equal(rows[21][0], F.cleanName(name));
    assert.equal(rows[26][0], F.cleanName(name));
    assert.equal(rows[20][4], F.cleanName(name) + " to Qualified lead rate %");
    for (const index of [21, 26]) assert.ok(lines[index].startsWith("'") || lines[index].startsWith('"\''), lines[index].slice(0, 40));
    rows.forEach((row) => row.forEach((cell) => {
      if (typeof cell !== "number") assert.doesNotMatch(Csv.safeCell(cell), /^[=+\-@\t\r]/);
    }));
  });
}

// The three newest blocks: the open pipeline, the creation calendar and the
// capacity check. They always follow everything that was there before.

const blockAt = (rows, title) => rows.findIndex((row) => row[0] === title);
const FULL = () => Object.assign(F.example(TODAY), { open: ["200", "50", "30", "10"], capacity: { stage: "2", max: "3" } });

test("the file as it was is still there, unchanged, above the new blocks", () => {
  const all = allRowsFor(F.example(TODAY));
  const older = exampleRows();
  assert.equal(older.length, 24);
  assert.deepEqual(all.slice(0, 24), older);
  assert.deepEqual(all[24], new Array(16).fill(""));
  assert.equal(all[25][0], "Creation calendar");
  assert.equal(all.length, 34);
  // The fixed columns have not moved or grown.
  assert.deepEqual(all[0].slice(0, 11), Report.CSV_HEADERS);
  all.forEach((row) => assert.equal(row.length, 16));
  const withActuals = allRowsFor(Object.assign(F.example(TODAY), { actuals: SO_FAR }));
  assert.equal(blockAt(withActuals, "Actuals so far"), 25);
  assert.equal(blockAt(withActuals, "Creation calendar"), 32);
});

test("the calendar block: one row for each calendar month with exact figures, then the total", () => {
  const all = allRowsFor(F.example(TODAY));
  const at = blockAt(all, "Creation calendar");
  assert.deepEqual(all[at].slice(0, 7), [
    "Creation calendar", "Lead to create (exact)", "Qualified lead to create (exact)", "Meeting to create (exact)", "Opportunity to create (exact)", "Closed won to create (exact)", "Calendar note",
  ]);
  assert.deepEqual(all.slice(at + 1).map((row) => row[0]), ["Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026", "Jan 2027", "Feb 2027", "Mar 2027", "Whole plan"]);
  assert.equal(all[at + 1][6], "Already over, and before the period starts");
  assert.equal(typeof all[at + 1][1], "number");
  // The months add up to the total row.
  for (let column = 1; column <= 5; column++) {
    const sum = all.slice(at + 1, at + 8).reduce((total, row) => total + row[column], 0);
    assert.ok(Math.abs(sum - all[at + 8][column]) < 1e-6);
  }
  assert.ok(Math.abs(all[at + 8][1] - 4545.454545454545) < 1e-9);
});

test("the open pipeline block and the capacity block follow when they are used", () => {
  const all = allRowsFor(FULL());
  const open = blockAt(all, "Open pipeline");
  const calendar = blockAt(all, "Creation calendar");
  const capacity = blockAt(all, "Capacity check");
  assert.ok(open === 25 && calendar > open && capacity > calendar);
  assert.deepEqual(all[open].slice(0, 8), [
    "Open pipeline", "Plan needs (exact)", "Open now", "Rate from here to Closed won %", "Should become Closed won", "Open here or later, counted here",
    "Still to create (exact)", "Still to create (rounded up)",
  ]);
  assert.deepEqual(all.slice(open + 1, open + 6).map((row) => [row[0], row[2], row[7]]), [
    ["Lead", 200, 3156], ["Qualified lead", 50, 532], ["Meeting", 30, 211], ["Opportunity", 10, 121], ["Closed won", "", 28],
  ]);
  assert.equal(all[calendar + 8][0], "Still to create");
  assert.deepEqual(all[capacity].slice(0, 6), ["Capacity check", "Meeting to create (exact)", "For each rep each week (exact)", "Maximum typed", "Over the maximum", "Over by"]);
  assert.equal(all[capacity + 1][0], "Whole quarter");
  assert.deepEqual(all[capacity + 1].slice(3, 6), [3, "Yes", 1.1]);
  assert.deepEqual(all.slice(capacity + 2).map((row) => [row[0], row[4], row[5]]), [
    ["Sep 2026", "No", ""], ["Oct 2026", "No", ""], ["Nov 2026", "Yes", 0.4], ["Dec 2026", "Yes", 2.5], ["Jan 2027", "No", ""], ["Feb 2027", "No", ""], ["Mar 2027", "No", ""],
  ]);
  all.forEach((row) => assert.equal(row.length, 16));
  assert.doesNotMatch(Csv.serialize(all), /NaN|null|undefined|Infinity/);
});

test("the new blocks are left out when there is nothing to put in them", () => {
  const noStart = allRowsFor(Object.assign(FULL(), { start: "", open: ["abc", "", "", ""], capacity: { stage: "", max: "3" } }));
  ["Open pipeline", "Creation calendar", "Capacity check"].forEach((title) => assert.equal(blockAt(noStart, title), -1, title));
  assert.equal(noStart.length, 24);
  const noMax = allRowsFor(Object.assign(F.example(TODAY), { capacity: { stage: "2", max: "" } }));
  const capacity = blockAt(noMax, "Capacity check");
  assert.deepEqual(noMax[capacity + 1].slice(3, 6), ["", "", ""]);
  assert.doesNotMatch(Csv.serialize(noMax), /NaN|null|undefined|Infinity/);
});

test("a stage name that is a formula is made safe in every new block, header and row", () => {
  const state = FULL();
  state.stages[2].name = '=HYPERLINK("http://bad.example","x")';
  state.stages[0].name = "+SUM(A1:A9)";
  const all = allRowsFor(state);
  const text = Csv.serialize(all.slice(blockAt(all, "Open pipeline")));
  text.split("\r\n").forEach((line) => {
    assert.doesNotMatch(line, /^[=+\-@]/, line);
    assert.doesNotMatch(line, /,[=+@]/, line);
    assert.doesNotMatch(line, /,"[=+@]/, line);
  });
  assert.ok(text.includes('"\'=HYPERLINK(""http://bad.example"",""x"") to create (exact)"'));
  assert.ok(text.includes("\r\n'+SUM(A1:A9),"));
});

test("a calendar with the earliest months added up in one row is written the same way", () => {
  const state = F.example(TODAY);
  state.stages[0].days = "3650";
  const all = allRowsFor(state);
  const at = blockAt(all, "Creation calendar");
  assert.equal(all[at + 1][0], "Before Apr 2024");
  assert.equal(all.length - at - 2, F.MAX_CALENDAR_MONTHS + 1);
});
