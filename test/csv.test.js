// Tests for the CSV writer in csv.js and the rows built for the download.
const test = require("node:test");
const assert = require("node:assert/strict");

const Csv = require("../csv.js");
const Report = require("../report.js");
const F = require("../funnel.js");

const TODAY = "2026-12-28";
const rowsFor = (state) => Report.buildCsvRows(F.compute(state, TODAY));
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
  // 6 rows for the stages, 5 for the months and 8 for the spend, each block after an empty row.
  assert.equal(rows.length, 19);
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
  assert.equal(lines.length, 19);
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
  rowsFor(state).slice(1).forEach((row) => assert.equal(row[9], ""));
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

test("the written example file parses back to 19 lines of 16 cells", () => {
  const lines = Csv.serialize(exampleRows()).split("\r\n");
  assert.equal(lines.length, 19);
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
  assert.equal(rows.length, 11);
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
  assert.equal(rowsFor(state).length, 11);
  state.weights = [];
  assert.equal(rowsFor(state).length, 6);
});

test("a twelve month year with a start in the middle of a month quotes its month names", () => {
  const state = F.normalize(Object.assign(F.example(TODAY), { period: "year", start: "2027-01-15" }));
  const lines = Csv.serialize(rowsFor(state)).split("\r\n");
  assert.equal(lines.length, 6 + 14 + 8);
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
