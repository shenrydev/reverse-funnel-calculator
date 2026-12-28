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

test("the example's download has a header row and one row for each stage", () => {
  const rows = exampleRows();
  assert.equal(rows.length, 6);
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
  assert.equal(lines.length, 6);
  assert.equal(lines[2], "Qualified lead,40,10,719.6969696969697,720,239.9,55.4,180,91,2026-12-30,Before the period starts,316,278,127,583,-137");
  assert.equal(lines[1], 'Lead,25,5,4545.454545454545,4546,1515.2,349.7,1136.4,96,2026-12-25,"Already in the past, and before the period starts",1263,2778,506,3663,-883');
});

test("numbers in the download are numbers, not text", () => {
  exampleRows().slice(1).forEach((row) => {
    [3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15].forEach((column) => assert.equal(typeof row[column], "number", "column " + column));
  });
});

test("with no sources and no what-if the download has only the fixed columns", () => {
  const state = F.example(TODAY);
  state.sources = [];
  state.whatIf = { deal: "", rates: [] };
  const rows = rowsFor(state);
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

test("the written example file parses back to 6 lines of 16 cells", () => {
  const lines = Csv.serialize(exampleRows()).split("\r\n");
  assert.equal(lines.length, 6);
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
