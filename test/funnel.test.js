// Tests for the math in funnel.js: numbers, rounding, dates, the funnel
// itself, sources, sensitivity and the what-if.
const test = require("node:test");
const assert = require("node:assert/strict");

const F = require("../funnel.js");

const TODAY = "2026-12-28";
const example = () => F.example(TODAY);
const run = (state, today) => F.compute(state, today === undefined ? TODAY : today);

// A small funnel that is easy to check by hand: 100,000 / 5,000 = 20 deals.
const simple = (changes) =>
  Object.assign(
    {
      target: "100000",
      deal: "5000",
      period: "quarter",
      start: "2027-01-01",
      points: "5",
      stages: [
        { name: "Lead", rate: "20", days: "7" },
        { name: "Meeting", rate: "50", days: "14" },
        { name: "Opportunity", rate: "25", days: "30" },
        { name: "Closed won" },
      ],
    },
    changes || {}
  );
const counts = (result) => result.stages.map((stage) => stage.count);

// Reading numbers.

for (const [text, value] of [
  ["0", 0],
  ["12", 12],
  ["12.5", 12.5],
  [" 7 ", 7],
  [".5", 0.5],
  ["5.", 5],
  ["-3", -3],
  ["000123", 123],
]) {
  test(`toNumber reads ${JSON.stringify(text)} as ${value}`, () => {
    assert.equal(F.toNumber(text), value);
  });
}

for (const text of ["", " ", "abc", "12abc", "1e5", "0x10", "1,000", "1 000", "--1", "1.2.3", "Infinity", "NaN", "$5", "5%", "=1+1"]) {
  test(`toNumber refuses ${JSON.stringify(text)}`, () => {
    assert.equal(F.toNumber(text), null);
  });
}

test("toNumber refuses values that are not text or a finite number", () => {
  [null, undefined, NaN, Infinity, -Infinity, {}, [], true, () => 1].forEach((value) => assert.equal(F.toNumber(value), null));
  assert.equal(F.toNumber(4.5), 4.5);
});

test("toNumber refuses a number too long to be finite", () => {
  assert.equal(F.toNumber("9".repeat(400)), null);
});

// Rounding.

test("roundUp takes any fraction up to the next whole number", () => {
  assert.equal(F.roundUp(27.0001), 28);
  assert.equal(F.roundUp(27.5), 28);
  assert.equal(F.roundUp(27.9999), 28);
  assert.equal(F.roundUp(0.01), 1);
});

test("roundUp leaves a whole number alone", () => {
  [0, 1, 20, 4546, 1e12].forEach((value) => assert.equal(F.roundUp(value), value));
});

test("roundUp does not push a whole number up because of floating point error", () => {
  // 21 / 0.35 is 60.00000000000001 in floating point.
  assert.ok(21 / (35 / 100) > 60);
  assert.equal(Math.ceil(21 / (35 / 100)), 61);
  assert.equal(F.roundUp(21 / (35 / 100)), 60);
  assert.equal(F.roundUp(57 / (57 / 100)), 100);
});

test("roundUp still rounds up a real fraction, however small it looks", () => {
  assert.equal(F.roundUp(200.001), 201);
  assert.equal(F.roundUp(1.000001), 2);
});

test("roundUp gives null for what is not a finite number", () => {
  [null, undefined, NaN, Infinity, "12"].forEach((value) => assert.equal(F.roundUp(value), null));
});

test("roundUpTenth rounds up to one decimal", () => {
  assert.equal(F.roundUpTenth(9.2593), 9.3);
  assert.equal(F.roundUpTenth(9.3), 9.3);
  assert.equal(F.roundUpTenth(2.1368), 2.2);
  assert.equal(F.roundUpTenth(7), 7);
  assert.equal(F.roundUpTenth(null), null);
});

// Formatting.

test("formatCount adds thousands separators and never uses the locale", () => {
  assert.equal(F.formatCount(0), "0");
  assert.equal(F.formatCount(999), "999");
  assert.equal(F.formatCount(1000), "1,000");
  assert.equal(F.formatCount(4546), "4,546");
  assert.equal(F.formatCount(1234567890), "1,234,567,890");
  assert.equal(F.formatCount(-1221), "-1,221");
});

test("formatCount says so when there is no figure or it is too large", () => {
  assert.equal(F.formatCount(null), "Not available");
  assert.equal(F.formatCount(Infinity), "Not available");
  assert.equal(F.formatCount(1e30), "Too large to show");
});

test("formatNumber keeps up to two decimals and drops trailing zeros", () => {
  assert.equal(F.formatNumber(500000), "500,000");
  assert.equal(F.formatNumber(27.7777, 4), "27.7777");
  assert.equal(F.formatNumber(12.5), "12.5");
  assert.equal(F.formatNumber(12.504), "12.5");
  assert.equal(F.formatNumber(1515.2, 1), "1,515.2");
  assert.equal(F.formatNumber(-0.001), "0");
  assert.equal(F.formatNumber(null), "Not available");
});

test("formatRate writes a percent, or says the rate is not set", () => {
  assert.equal(F.formatRate(25), "25%");
  assert.equal(F.formatRate(12.5), "12.5%");
  assert.equal(F.formatRate(null), "Not set");
});

// Dates.

test("parseDate and isoDate round trip a real date", () => {
  ["2027-01-01", "2024-02-29", "1999-12-31", "2100-06-15"].forEach((text) => assert.equal(F.isoDate(F.parseDate(text)), text));
});

for (const text of ["", "2027-1-1", "01/01/2027", "2027-02-30", "2027-13-01", "2027-00-10", "2025-02-29", "1800-01-01", "3000-01-01", "2027-01-01T00:00", "<b>", null, 20270101]) {
  test(`parseDate refuses ${JSON.stringify(text)}`, () => {
    assert.equal(F.parseDate(text), null);
  });
}

test("formatDate writes the month in words", () => {
  assert.equal(F.formatDate("2027-03-31"), "Mar 31, 2027");
  assert.equal(F.formatDate("2026-12-05"), "Dec 5, 2026");
  assert.equal(F.formatDate("nope"), "Not available");
});

test("addMonths keeps the day of the month, across a year end", () => {
  const add = (text, months) => F.isoDate(F.addMonths(F.parseDate(text), months));
  assert.equal(add("2027-01-01", 3), "2027-04-01");
  assert.equal(add("2026-11-15", 3), "2027-02-15");
  assert.equal(add("2027-01-01", 12), "2028-01-01");
});

test("addMonths uses the last day of a month that is too short", () => {
  const add = (text, months) => F.isoDate(F.addMonths(F.parseDate(text), months));
  assert.equal(add("2027-01-31", 1), "2027-02-28");
  assert.equal(add("2024-01-31", 1), "2024-02-29");
  assert.equal(add("2027-03-31", 3), "2027-06-30");
});

test("the opening start date is the first day of next month", () => {
  assert.equal(F.nextMonthStart("2026-12-28"), "2027-01-01");
  assert.equal(F.nextMonthStart("2027-02-01"), "2027-03-01");
  assert.equal(F.nextMonthStart("bad"), "");
});

test("the example starts at the next calendar quarter", () => {
  assert.equal(F.nextQuarterStart("2026-12-28"), "2027-01-01");
  assert.equal(F.nextQuarterStart("2027-01-01"), "2027-04-01");
  assert.equal(F.nextQuarterStart("2027-05-20"), "2027-07-01");
  assert.equal(F.nextQuarterStart("2027-09-30"), "2027-10-01");
  assert.equal(F.nextQuarterStart("bad"), "");
});

// Names and the shape of the inputs.

test("cleanName turns line breaks and control characters into spaces and trims", () => {
  assert.equal(F.cleanName("  Qualified\r\n lead\t "), "Qualified lead");
  assert.equal(F.cleanName("a\u0000b\u2028c"), "a b c");
  assert.equal(F.cleanName(42), "");
});

test("cleanName cuts at 40 characters without splitting a character in two", () => {
  assert.equal(F.cleanName("x".repeat(60)).length, 40);
  const cut = F.cleanName("x".repeat(39) + "\ud83d\ude00");
  assert.equal(cut, "x".repeat(39));
});

test("normalize makes a usable set of inputs out of nothing at all", () => {
  [undefined, null, 5, "text", [], {}].forEach((input) => {
    const state = F.normalize(input);
    assert.equal(state.stages.length, 2);
    assert.equal(state.period, "quarter");
    assert.deepEqual(state.sources, []);
    assert.deepEqual(state.whatIf, { deal: "", rates: [""] });
  });
});

test("normalize keeps at most eight stages and four sources", () => {
  const state = F.normalize({
    stages: Array.from({ length: 12 }, (unused, index) => ({ name: "S" + index, rate: "50" })),
    sources: Array.from({ length: 9 }, () => ({ name: "X", share: "10" })),
  });
  assert.equal(state.stages.length, 8);
  assert.equal(state.sources.length, 4);
  state.sources.forEach((source) => assert.equal(source.rates.length, 7));
  assert.equal(state.whatIf.rates.length, 7);
});

test("normalize drops the rate and days of the last stage, which leads nowhere", () => {
  const state = F.normalize({ stages: [{ name: "A", rate: "10", days: "3" }, { name: "B", rate: "99", days: "9" }] });
  assert.deepEqual(state.stages[1], { name: "B", rate: "", days: "" });
});

test("normalize refuses a period or a date it does not know", () => {
  const state = F.normalize({ period: "decade", start: "2027-02-31" });
  assert.equal(state.period, "quarter");
  assert.equal(state.start, "");
});

test("normalize is not fooled by a prototype key as the period", () => {
  ["__proto__", "constructor", "toString", "hasOwnProperty"].forEach((period) => assert.equal(F.normalize({ period }).period, "quarter"));
});

test("normalize gives the same result when run twice", () => {
  const once = F.normalize(example());
  assert.deepEqual(F.normalize(once), once);
});

test("the opening page has the five example stage names and no numbers", () => {
  const state = F.emptyState(TODAY);
  assert.deepEqual(state.stages.map((stage) => stage.name), ["Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won"]);
  state.stages.forEach((stage) => assert.equal(stage.rate + stage.days, ""));
  assert.equal(state.target + state.deal + state.reps, "");
  assert.equal(state.points, "5");
  assert.equal(state.start, "2027-01-01");
});

// Adding and removing rows.

test("a new stage goes in just before the last one, with a blank rate everywhere", () => {
  const state = F.addStage(example());
  assert.deepEqual(state.stages.map((stage) => stage.name), ["Lead", "Qualified lead", "Meeting", "Opportunity", "Stage 5", "Closed won"]);
  assert.deepEqual(state.stages[4], { name: "Stage 5", rate: "", days: "" });
  assert.equal(state.stages[3].rate, "22");
  assert.deepEqual(state.sources[1].rates, ["10", "30", "50", "20", ""]);
  assert.deepEqual(state.whatIf.rates, ["", "", "", "27", ""]);
});

test("a ninth stage is not added", () => {
  let state = example();
  for (let i = 0; i < 10; i++) state = F.addStage(state);
  assert.equal(state.stages.length, 8);
});

test("removing a middle stage removes the step that led out of it", () => {
  const state = F.removeStage(example(), 1);
  assert.deepEqual(state.stages.map((stage) => stage.name + ":" + stage.rate), ["Lead:25", "Meeting:50", "Opportunity:22", "Closed won:"]);
  assert.deepEqual(state.sources[1].rates, ["10", "50", "20"]);
  assert.deepEqual(state.whatIf.rates, ["", "", "27"]);
});

test("removing the last stage removes the step that led into it", () => {
  const state = F.removeStage(example(), 4);
  assert.deepEqual(state.stages.map((stage) => stage.name + ":" + stage.rate), ["Lead:25", "Qualified lead:40", "Meeting:50", "Opportunity:"]);
  assert.deepEqual(state.sources[1].rates, ["10", "30", "50"]);
  assert.deepEqual(state.whatIf.rates, ["", "", ""]);
});

test("a funnel never drops below two stages, and a bad index removes nothing", () => {
  let state = example();
  for (let i = 0; i < 10; i++) state = F.removeStage(state, 0);
  assert.equal(state.stages.length, 2);
  [-1, 9, 1.5, "0", NaN, null].forEach((index) => assert.equal(F.removeStage(example(), index).stages.length, 5));
});

test("a source can be added up to four and removed by position", () => {
  let state = F.emptyState(TODAY);
  for (let i = 0; i < 6; i++) state = F.addSource(state);
  assert.deepEqual(state.sources.map((source) => source.name), ["Source 1", "Source 2", "Source 3", "Source 4"]);
  state = F.removeSource(state, 1);
  assert.deepEqual(state.sources.map((source) => source.name), ["Source 1", "Source 3", "Source 4"]);
  assert.equal(F.removeSource(state, 7).sources.length, 3);
});

// Checking amounts and rates.

test("an amount must be a number above zero and not too large", () => {
  assert.deepEqual(F.amountOf("500000"), { value: 500000, problem: null });
  assert.equal(F.amountOf("").problem, "blank");
  assert.equal(F.amountOf("abc").problem, "not a number");
  assert.equal(F.amountOf("0").problem, "not above 0");
  assert.equal(F.amountOf("-5").problem, "not above 0");
  assert.equal(F.amountOf("1" + "0".repeat(16)).problem, "too large");
});

test("a rate must be above 0 and at most 100", () => {
  assert.deepEqual(F.rateOf("25"), { value: 25, problem: null });
  assert.deepEqual(F.rateOf("100"), { value: 100, problem: null });
  assert.deepEqual(F.rateOf("0.5"), { value: 0.5, problem: null });
  assert.equal(F.rateOf("").problem, "is blank");
  assert.equal(F.rateOf("x").problem, "is not a number");
  assert.match(F.rateOf("0").problem, /^is 0%/);
  assert.equal(F.rateOf("-1").problem, "is below 0%");
  assert.equal(F.rateOf("100.01").problem, "is over 100%");
});

// The chain.

test("the chain divides by each rate in turn, from the deals back to the top", () => {
  assert.deepEqual(F.chain(20, [20, 50, 25]), [800, 160, 80, 20]);
});

test("a missing rate stops the chain there and leaves the stages after it alone", () => {
  assert.deepEqual(F.chain(20, [20, null, 25]), [null, null, 80, 20]);
  assert.deepEqual(F.chain(20, [20, 0, 25]), [null, null, 80, 20]);
  assert.deepEqual(F.chain(20, [null, 50, 25]), [null, 160, 80, 20]);
});

test("the chain never divides by zero, a negative rate or a rate over 100", () => {
  [0, -5, 101, NaN, Infinity, "25", undefined].forEach((rate) => {
    const exact = F.chain(10, [rate]);
    assert.deepEqual(exact, [null, 10]);
  });
});

test("the chain with no deals figure has no figures", () => {
  assert.deepEqual(F.chain(null, [50, 50]), [null, null, null]);
});

// The simple funnel.

test("deals needed is the target divided by the deal size", () => {
  const result = run(simple());
  assert.equal(result.dealsExact, 20);
  assert.equal(result.deals, 20);
  assert.equal(result.dealsNote, "100,000 / 5,000 = 20 deals exactly.");
});

test("deals needed is rounded up, and the note says so", () => {
  const result = run(simple({ deal: "8000" }));
  assert.equal(result.dealsExact, 12.5);
  assert.equal(result.deals, 13);
  assert.equal(result.dealsNote, "100,000 / 8,000 = 12.5, rounded up to 13 because part of a deal cannot be closed.");
});

test("every stage is the next stage divided by the rate between them", () => {
  assert.deepEqual(counts(run(simple())), [800, 160, 80, 20]);
});

test("stage counts come from the exact deals figure, not the rounded one", () => {
  const result = run(simple({ deal: "8000" }));
  // 12.5 / 0.25 = 50, not 13 / 0.25 = 52.
  assert.deepEqual(result.stages.map((stage) => stage.exact), [500, 100, 50, 12.5]);
  assert.deepEqual(counts(result), [500, 100, 50, 13]);
});

test("each count is rounded up on its own from its exact figure", () => {
  const result = run(simple({ target: "100000", deal: "7000" }));
  const exact = 100000 / 7000;
  assert.equal(result.stages[3].count, 15);
  assert.equal(result.stages[2].count, Math.ceil(exact / 0.25));
  assert.equal(result.stages[1].count, Math.ceil(exact / 0.25 / 0.5));
  assert.equal(result.stages[0].count, Math.ceil(exact / 0.25 / 0.5 / 0.2));
  // Rounding the deals first would have given 15 / 0.25 / 0.5 / 0.2 = 600.
  assert.equal(result.stages[0].count, 572);
});

test("rates that divide evenly never gain a deal from floating point error", () => {
  // 21 deals at a 35% rate is exactly 60, though the division gives 60.00000000000001.
  const result = run(simple({ target: "105000", stages: [{ name: "A", rate: "50" }, { name: "B", rate: "35" }, { name: "C" }] }));
  assert.deepEqual(counts(result), [120, 60, 21]);
});

test("per month, per week and per rep divide the exact count and round up to one decimal", () => {
  const result = run(simple({ reps: "3" }));
  const top = result.stages[0];
  assert.equal(top.perMonth, 266.7);
  assert.equal(top.perWeek, 61.6);
  assert.equal(top.perRep, 266.7);
  assert.equal(result.stages[3].perWeek, 1.6);
});

for (const [period, months, weeks] of [["month", 1, 52 / 12], ["quarter", 3, 13], ["year", 12, 52]]) {
  test(`a ${period} is ${months} months and ${Math.round(weeks * 100) / 100} weeks`, () => {
    const result = run(simple({ period }));
    assert.equal(result.period.months, months);
    assert.ok(Math.abs(result.period.weeks - weeks) < 1e-9);
    assert.equal(result.stages[0].perMonth, F.roundUpTenth(800 / months));
    assert.equal(result.stages[0].perWeek, F.roundUpTenth(800 / weeks));
  });
}

test("with no reps there is no per rep figure and no warning", () => {
  const result = run(simple());
  assert.equal(result.reps, null);
  result.stages.forEach((stage) => assert.equal(stage.perRep, null));
  assert.deepEqual(result.warnings, []);
});

for (const reps of ["0", "-2", "abc"]) {
  test(`reps typed as ${JSON.stringify(reps)} are left out with a warning, not divided by`, () => {
    const result = run(simple({ reps }));
    assert.equal(result.reps, null);
    result.stages.forEach((stage) => assert.equal(stage.perRep, null));
    assert.ok(result.warnings.some((warning) => /number of reps/.test(warning)));
  });
}

test("a part-time rep count is allowed", () => {
  assert.equal(run(simple({ reps: "2.5" })).stages[0].perRep, 320);
});

test("a funnel of two stages works", () => {
  const result = run(simple({ stages: [{ name: "Opportunity", rate: "25" }, { name: "Won" }] }));
  assert.deepEqual(counts(result), [80, 20]);
  assert.equal(result.sensitivity.rows.length, 1);
});

test("a funnel of eight stages works", () => {
  const stages = Array.from({ length: 8 }, (unused, index) => ({ name: "S" + (index + 1), rate: "50", days: "1" }));
  const result = run(simple({ stages }));
  assert.deepEqual(counts(result), [2560, 1280, 640, 320, 160, 80, 40, 20]);
  assert.equal(result.cycleDays, 7);
});

test("a rate of 100% passes the count straight through", () => {
  const result = run(simple({ stages: [{ name: "A", rate: "100" }, { name: "B", rate: "100" }, { name: "C" }] }));
  assert.deepEqual(counts(result), [20, 20, 20]);
});

test("a stage with no name is called by its position", () => {
  const result = run(simple({ stages: [{ name: "", rate: "50" }, { name: "  ", rate: "50" }, { name: "Won" }] }));
  assert.deepEqual(result.stages.map((stage) => stage.name), ["Stage 1", "Stage 2", "Won"]);
});

// Blank, zero and wrong input.

test("a blank page says what is missing and shows no figures", () => {
  const result = run(F.emptyState(TODAY));
  assert.equal(result.ready, false);
  assert.equal(result.deals, null);
  assert.deepEqual(counts(result), [null, null, null, null, null]);
  assert.deepEqual(result.problems.slice(0, 2), ["Enter a revenue target.", "Enter an average deal size."]);
  assert.equal(result.problems.length, 6);
});

for (const [field, value, message] of [
  ["target", "0", "The revenue target must be above 0."],
  ["target", "-100", "The revenue target must be above 0."],
  ["target", "lots", "The revenue target is not a number."],
  ["target", "9".repeat(17), "The revenue target is too large to work with."],
  ["deal", "0", "The average deal size must be above 0."],
  ["deal", "-1", "The average deal size must be above 0."],
  ["deal", "1e3", "The average deal size is not a number."],
  ["deal", "", "Enter an average deal size."],
]) {
  test(`${field} typed as ${JSON.stringify(value.slice(0, 8))} gives no figures and says why`, () => {
    const result = run(simple({ [field]: value }));
    assert.equal(result.ready, false);
    assert.equal(result.deals, null);
    assert.deepEqual(counts(result), [null, null, null, null]);
    assert.ok(result.problems.includes(message), result.problems.join(" | "));
  });
}

test("a deal size of zero never divides by zero", () => {
  const result = run(simple({ deal: "0" }));
  JSON.stringify(result, (key, value) => {
    assert.ok(typeof value !== "number" || isFinite(value), key);
    return value;
  });
});

for (const [rate, words] of [
  ["", "is blank"],
  ["0", "is 0%, and at 0% no volume is ever enough"],
  ["-10", "is below 0%"],
  ["150", "is over 100%"],
  ["abc", "is not a number"],
]) {
  test(`a middle rate typed as ${JSON.stringify(rate)} stops the count there and says what is missing`, () => {
    const stages = simple().stages.map((stage) => Object.assign({}, stage));
    stages[1].rate = rate;
    const result = run(simple({ stages }));
    assert.deepEqual(counts(result), [null, null, 80, 20]);
    assert.equal(result.deals, 20);
    assert.deepEqual(result.problems, [
      "The rate from Meeting to Opportunity " + words + ". The count for Meeting and every stage before it cannot be worked out.",
    ]);
    assert.equal(result.sensitivity.points, null);
    assert.equal(result.sensitivity.note, "The sensitivity table needs a count for Lead first.");
  });
}

test("a blank first rate only hides the top stage", () => {
  const stages = simple().stages.map((stage) => Object.assign({}, stage));
  stages[0].rate = "";
  const result = run(simple({ stages }));
  assert.deepEqual(counts(result), [null, 160, 80, 20]);
  assert.deepEqual(result.problems, ["The rate from Lead to Meeting is blank. The count for Lead cannot be worked out."]);
});

test("the largest allowed target with the smallest rates still gives finite figures or none", () => {
  const stages = Array.from({ length: 8 }, (unused, index) => ({ name: "S" + index, rate: "0.000001" }));
  const result = run(simple({ target: "1" + "0".repeat(15), deal: "0.01", stages }));
  result.stages.forEach((stage) => assert.ok(stage.exact === null || isFinite(stage.exact)));
  assert.equal(F.formatCount(result.stages[0].count), "Too large to show");
});

test("no figure anywhere in a result is NaN or infinite, whatever is typed", () => {
  const junk = ["", "0", "-1", "abc", "1e999", "999999999999999999999", "0.0000001", "100", "101", "<b>", "=1+1", null, undefined, {}, []];
  junk.forEach((value) => {
    const state = {
      target: value, deal: value, reps: value, points: value, period: value, start: value,
      stages: [{ name: value, rate: value, days: value }, { name: "B", rate: value, days: value }, { name: "C" }],
      sources: [{ name: value, share: value, own: true, rates: [value, value] }, { name: "S", share: value }],
      whatIf: { deal: value, rates: [value, value] },
    };
    JSON.stringify(run(state), (key, item) => {
      assert.ok(typeof item !== "number" || isFinite(item), key + " for " + String(value));
      return item;
    });
  });
});

test("compute does not change the inputs it is given", () => {
  const state = example();
  const before = JSON.stringify(state);
  run(state);
  assert.equal(JSON.stringify(state), before);
});

// The cycle and the create by dates.

test("the full cycle is the days between every pair of stages, added up", () => {
  const result = run(simple());
  assert.equal(result.cycleDays, 51);
  assert.deepEqual(result.stages.map((stage) => stage.daysToClose), [51, 44, 30, 0]);
});

test("the period ends the day before the same date three months on", () => {
  const result = run(simple());
  assert.deepEqual(result.period, { name: "quarter", months: 3, weeks: 13, start: "2027-01-01", end: "2027-03-31", days: 90 });
});

test("a month and a year end on the right day, leap years included", () => {
  assert.equal(run(simple({ period: "month", start: "2028-02-01" })).period.end, "2028-02-29");
  assert.equal(run(simple({ period: "month", start: "2027-02-01" })).period.end, "2027-02-28");
  assert.equal(run(simple({ period: "year", start: "2027-07-01" })).period.end, "2028-06-30");
  assert.equal(run(simple({ period: "year", start: "2027-01-01" })).period.days, 365);
  assert.equal(run(simple({ period: "year", start: "2028-01-01" })).period.days, 366);
});

test("create by is the last day of the period minus the days from that stage to the won deal", () => {
  const result = run(simple());
  assert.deepEqual(result.stages.map((stage) => stage.createBy), ["2027-02-08", "2027-02-15", "2027-03-01", "2027-03-31"]);
  result.stages.forEach((stage) => assert.equal(stage.flag, null));
  assert.deepEqual(result.warnings, []);
});

test("a create by date before the period starts is flagged, and the warning names the stages", () => {
  const result = run(simple({ period: "month" }), "2026-06-01");
  // The month ends Jan 31. Leads must exist 51 days before, on Dec 11.
  assert.deepEqual(result.stages.map((stage) => stage.createBy), ["2026-12-11", "2026-12-18", "2027-01-01", "2027-01-31"]);
  assert.deepEqual(result.stages.map((stage) => stage.flag), ["before start", "before start", null, null]);
  assert.equal(result.stages[0].note, "Before the period starts");
  assert.ok(result.warnings.includes(
    "Must exist before the period starts on Jan 1, 2027: Lead (by Dec 11, 2026) and Meeting (by Dec 18, 2026). Volume created inside the period is too late for these at the stage lengths given."
  ));
});

test("a create by date that has already passed is flagged, and the warning names the stages", () => {
  const result = run(simple(), "2027-02-10");
  assert.deepEqual(result.stages.map((stage) => stage.flag), ["past", null, null, null]);
  assert.equal(result.stages[0].note, "Already in the past");
  assert.ok(result.warnings.includes(
    "Create by date already in the past: Lead (Feb 8, 2027). Whatever did not exist by then cannot close inside the period at the stage lengths given."
  ));
});

test("a create by date that is today is not in the past", () => {
  assert.equal(run(simple(), "2027-02-08").stages[0].flag, null);
  assert.equal(run(simple(), "2027-02-09").stages[0].flag, "past");
});

test("a create by date on the first day of the period is not before it", () => {
  const result = run(simple({ period: "month" }), "2026-06-01");
  assert.equal(result.stages[2].createBy, "2027-01-01");
  assert.equal(result.stages[2].flag, null);
});

test("a date can be both in the past and before the period", () => {
  const result = run(simple({ period: "month" }), "2026-12-15");
  assert.equal(result.stages[0].flag, "both");
  assert.equal(result.stages[0].note, "Already in the past, and before the period starts");
  assert.equal(result.stages[1].flag, "before start");
});

test("a cycle longer than the period is said plainly", () => {
  const result = run(simple({ period: "month" }), "2026-06-01");
  assert.ok(result.warnings.includes(
    "The full cycle is 51 days and the period is 31 days long. Lead volume created on the first day of the period cannot close inside it."
  ));
});

test("a period that is already over is said plainly", () => {
  const result = run(simple(), "2027-06-01");
  assert.ok(result.warnings.includes("The period ended on Mar 31, 2027, which is before today."));
  result.stages.forEach((stage) => assert.equal(stage.flag, "past"));
});

test("with no start date there are no dates, and the result says what to enter", () => {
  const result = run(simple({ start: "" }));
  result.stages.forEach((stage) => {
    assert.equal(stage.createBy, null);
    assert.equal(stage.flag, null);
  });
  assert.equal(result.period.start, null);
  assert.equal(result.period.end, null);
  assert.deepEqual(result.warnings, ["Enter a start date to see the create by dates."]);
  assert.deepEqual(counts(result), [800, 160, 80, 20]);
});

test("with no usable today, nothing is called past", () => {
  const result = run(simple(), "not a date");
  result.stages.forEach((stage) => assert.equal(stage.flag, null));
});

test("blank days count as zero, and the result says how many were blank", () => {
  const stages = simple().stages.map((stage) => Object.assign({}, stage));
  stages[1].days = "";
  const result = run(simple({ stages }));
  assert.equal(result.cycleDays, 37);
  assert.equal(result.blankDays, 1);
  assert.ok(result.warnings.includes("1 step has no days, so it counts as 0 days in the cycle and the dates."));
});

test("with no days at all, every stage is due on the last day and nothing is warned about", () => {
  const stages = simple().stages.map((stage) => ({ name: stage.name, rate: stage.rate }));
  const result = run(simple({ stages }));
  assert.equal(result.cycleDays, 0);
  result.stages.forEach((stage) => assert.equal(stage.createBy, "2027-03-31"));
  assert.deepEqual(result.warnings, []);
});

for (const days of ["-5", "abc", "99999"]) {
  test(`days typed as ${JSON.stringify(days)} count as zero with a warning`, () => {
    const stages = simple().stages.map((stage) => Object.assign({}, stage));
    stages[0].days = days;
    const result = run(simple({ stages }));
    assert.equal(result.cycleDays, 44);
    assert.ok(result.warnings.includes("The days from Lead to Meeting are not a number from 0 to 3650, so they count as 0."));
  });
}

test("part days are rounded up to a whole day for the date, so the date is never late", () => {
  const stages = simple().stages.map((stage) => Object.assign({}, stage));
  stages[2].days = "30.5";
  const result = run(simple({ stages }));
  assert.equal(result.stages[2].daysToClose, 30.5);
  assert.equal(result.stages[2].createBy, "2027-02-28");
});

// Sources.

const split = (sources) => simple({ sources });

test("sources that share the main rates add up to the same totals as no split", () => {
  const result = run(split([{ name: "Inbound", share: "60" }, { name: "Outbound", share: "40" }]));
  assert.deepEqual(counts(result), [800, 160, 80, 20]);
  assert.equal(result.split.active, true);
  assert.deepEqual(result.split.sources.map((source) => source.counts), [[480, 96, 48, 12], [320, 64, 32, 8]]);
});

test("a source with its own rates is worked back with them, and the total is the sum", () => {
  const result = run(split([
    { name: "Inbound", share: "50" },
    { name: "Outbound", share: "50", own: true, rates: ["10", "50", "20"] },
  ]));
  assert.deepEqual(result.split.sources[0].counts, [400, 80, 40, 10]);
  assert.deepEqual(result.split.sources[1].counts, [1000, 100, 50, 10]);
  assert.deepEqual(counts(result), [1400, 180, 90, 20]);
});

test("each source is rounded up on its own, and the total from the exact sum", () => {
  const result = run(split([{ name: "A", share: "33" }, { name: "B", share: "33" }, { name: "C", share: "34" }]));
  assert.deepEqual(result.split.sources.map((source) => source.counts[3]), [7, 7, 7]);
  assert.equal(result.stages[3].count, 20);
});

test("shares under 100% leave the rest at the main rates as Unassigned, with a warning", () => {
  const result = run(split([{ name: "Inbound", share: "70" }]));
  assert.deepEqual(result.split.sources.map((source) => source.name), ["Inbound", "Unassigned"]);
  assert.equal(result.split.sources[1].share, 30);
  assert.deepEqual(counts(result), [800, 160, 80, 20]);
  assert.ok(result.warnings.includes(
    "The source shares add up to 70%. The other 30% of the target is worked out at the main rates and shown as Unassigned."
  ));
});

test("shares over 100% leave the split out and say so", () => {
  const result = run(split([{ name: "A", share: "80" }, { name: "B", share: "40" }]));
  assert.equal(result.split.active, false);
  assert.deepEqual(result.split.sources, []);
  assert.deepEqual(counts(result), [800, 160, 80, 20]);
  assert.deepEqual(result.problems, [
    "The source shares add up to 120%, which is more than 100%. The split is left out until they add up to 100% or less.",
  ]);
});

test("shares that add up to 100 in decimals are not called short", () => {
  const result = run(split([{ name: "A", share: "33.3" }, { name: "B", share: "33.3" }, { name: "C", share: "33.4" }]));
  assert.equal(result.split.sources.length, 3);
  assert.deepEqual(result.warnings, []);
});

for (const share of ["", "abc", "-20", "250"]) {
  test(`a share typed as ${JSON.stringify(share)} counts as 0% with a warning`, () => {
    const result = run(split([{ name: "Inbound", share }, { name: "Outbound", share: "100" }]));
    assert.equal(result.split.sources[0].share, 0);
    assert.deepEqual(result.split.sources[0].counts, [0, 0, 0, 0]);
    assert.deepEqual(counts(result), [800, 160, 80, 20]);
    assert.ok(result.warnings.some((warning) => /^Inbound: the share /.test(warning)));
  });
}

test("a source's own blank rate is reported under the source's name", () => {
  const result = run(split([{ name: "Inbound", share: "50" }, { name: "Outbound", share: "50", own: true, rates: ["10", "", "20"] }]));
  assert.deepEqual(result.problems, [
    "Outbound: the rate from Meeting to Opportunity is blank. The count for Meeting and every stage before it cannot be worked out.",
  ]);
  assert.deepEqual(result.split.sources[0].counts, [400, 80, 40, 10]);
  assert.deepEqual(result.split.sources[1].counts, [null, null, 50, 10]);
  assert.deepEqual(counts(result), [null, null, 90, 20]);
});

test("a source with no share cannot hold the totals back, whatever its rates", () => {
  const result = run(split([{ name: "Inbound", share: "100" }, { name: "Later", share: "0", own: true, rates: ["", "", ""] }]));
  assert.deepEqual(counts(result), [800, 160, 80, 20]);
  assert.deepEqual(result.problems, []);
});

test("blank main rates are not reported when every source brings its own", () => {
  const stages = simple().stages.map((stage) => ({ name: stage.name }));
  const result = run(simple({ stages, sources: [{ name: "Only", share: "100", own: true, rates: ["20", "50", "25"] }] }));
  assert.deepEqual(result.problems, []);
  assert.deepEqual(counts(result), [800, 160, 80, 20]);
});

test("a source with no name is called by its position", () => {
  const result = run(split([{ name: "", share: "100" }]));
  assert.equal(result.split.sources[0].name, "Source 1");
});

// Sensitivity.

test("sensitivity moves one rate at a time by the points and reworks the top of the funnel", () => {
  const result = run(simple());
  const rows = result.sensitivity.rows;
  assert.equal(result.sensitivity.points, 5);
  assert.deepEqual(rows.map((row) => row.from + ">" + row.to), ["Lead>Meeting", "Meeting>Opportunity", "Opportunity>Closed won"]);
  // 20 deals / 0.25 / 0.5 / 0.25 = 640, and / 0.15 = 1066.67.
  assert.deepEqual(rows[0].up, { rate: 25, exact: 640, count: 640, change: -160 });
  assert.equal(rows[0].down.count, 1067);
  assert.equal(rows[0].down.change, 267);
  assert.equal(rows[1].up.count, Math.ceil(20 / 0.25 / 0.55 / 0.2));
  assert.equal(rows[2].up.count, Math.ceil(20 / 0.3 / 0.5 / 0.2));
});

test("a change is the difference between two shown counts", () => {
  const result = run(simple());
  result.sensitivity.rows.forEach((row) => {
    assert.equal(row.up.change, row.up.count - result.stages[0].count);
    assert.equal(row.down.change, row.down.count - result.stages[0].count);
  });
});

test("the step that matters most is the one where the same gain saves the most at the top", () => {
  const result = run(simple());
  assert.equal(result.sensitivity.most, 0);
  assert.equal(
    result.sensitivity.sentence,
    "The step that matters most is Lead to Meeting. Raising it by 5 points, from 20% to 25%, cuts the Lead count needed from 800 to 640, which is 160 fewer."
  );
});

test("the lowest rate matters most wherever it sits in the funnel", () => {
  const stages = [{ name: "A", rate: "60" }, { name: "B", rate: "10" }, { name: "C", rate: "40" }, { name: "D" }];
  assert.equal(run(simple({ stages })).sensitivity.most, 1);
});

test("a rate cannot be moved to zero or below, or over 100", () => {
  const stages = [{ name: "A", rate: "5" }, { name: "B", rate: "98" }, { name: "C" }];
  const rows = run(simple({ stages })).sensitivity.rows;
  assert.equal(rows[0].down, null);
  assert.notEqual(rows[0].up, null);
  assert.equal(rows[1].up, null);
  assert.notEqual(rows[1].down, null);
});

test("moving a rate up to exactly 100 is allowed", () => {
  const stages = [{ name: "A", rate: "95" }, { name: "B" }];
  const rows = run(simple({ stages })).sensitivity.rows;
  assert.deepEqual(rows[0].up, { rate: 100, exact: 20, count: 20, change: -2 });
});

test("when no rate can go up, the result says so", () => {
  const stages = [{ name: "A", rate: "99" }, { name: "B" }];
  const result = run(simple({ stages }));
  assert.equal(result.sensitivity.most, null);
  assert.equal(result.sensitivity.sentence, "No step can be raised by 5 points without going over 100%.");
});

for (const [points, note] of [
  ["", "Enter a number of points to see the sensitivity table."],
  ["0", "The number of points must be above 0 and below 100."],
  ["-5", "The number of points must be above 0 and below 100."],
  ["100", "The number of points must be above 0 and below 100."],
  ["five", "The number of points must be above 0 and below 100."],
]) {
  test(`points typed as ${JSON.stringify(points)} give no table and a plain reason`, () => {
    const result = run(simple({ points }));
    assert.equal(result.sensitivity.points, null);
    assert.deepEqual(result.sensitivity.rows, []);
    assert.equal(result.sensitivity.note, note);
  });
}

test("the points can be a fraction or a single point", () => {
  const one = run(simple({ points: "1" }));
  assert.match(one.sensitivity.sentence, /Raising it by 1 point, from 20% to 21%,/);
  const half = run(simple({ points: "2.5" }));
  assert.equal(half.sensitivity.rows[0].up.rate, 22.5);
});

test("with sources, the same step moves in every source at once", () => {
  const result = run(split([
    { name: "Inbound", share: "50" },
    { name: "Outbound", share: "50", own: true, rates: ["10", "50", "20"] },
  ]));
  const up = result.sensitivity.rows[0].up;
  // Inbound at 25% and outbound at 15%: 10/.25/.5/.25 + 10/.2/.5/.15.
  assert.equal(up.count, Math.ceil(10 / 0.25 / 0.5 / 0.25 + 10 / 0.2 / 0.5 / 0.15));
  assert.match(result.sensitivity.sentence, /Raising it by 5 points in every source, from 20% to 25%,/);
});

test("a step is not possible when any source would leave 0% to 100%", () => {
  const result = run(split([
    { name: "Inbound", share: "50" },
    { name: "Outbound", share: "50", own: true, rates: ["4", "50", "20"] },
  ]));
  assert.equal(result.sensitivity.rows[0].down, null);
  assert.notEqual(result.sensitivity.rows[0].up, null);
});

// The what-if.

test("with nothing typed there is no what-if", () => {
  const result = run(simple());
  assert.equal(result.whatIf.active, false);
  assert.deepEqual(result.whatIf.stages, []);
});

test("a better close rate needs less at every stage before it", () => {
  const result = run(simple({ whatIf: { rates: ["", "", "40"] } }));
  assert.equal(result.whatIf.active, true);
  assert.deepEqual(result.whatIf.rates, [20, 50, 40]);
  assert.deepEqual(result.whatIf.stages.map((stage) => stage.count), [500, 100, 50, 20]);
  assert.deepEqual(result.whatIf.stages.map((stage) => stage.change), [-300, -60, -30, 0]);
  assert.equal(result.whatIf.sentence, "The what-if needs a Lead count of 500, which is 300 fewer than the base of 800.");
  assert.equal(result.whatIf.changes, "Changed in the what-if: Opportunity to Closed won rate 25% to 40%.");
});

test("the what-if says in words what was changed, the deal size included", () => {
  const result = run(simple({ whatIf: { deal: "6000", rates: ["30", "", ""] } }));
  assert.equal(result.whatIf.changes, "Changed in the what-if: average deal size 5,000 to 6,000; Lead to Meeting rate 20% to 30%.");
});

test("a larger deal size in the what-if needs fewer deals", () => {
  const result = run(simple({ whatIf: { deal: "10000" } }));
  assert.equal(result.whatIf.deals, 10);
  assert.deepEqual(result.whatIf.stages.map((stage) => stage.count), [400, 80, 40, 10]);
});

test("a worse what-if says how much more is needed", () => {
  const result = run(simple({ whatIf: { rates: ["10", "", ""] } }));
  assert.equal(result.whatIf.sentence, "The what-if needs a Lead count of 1,600, which is 800 more than the base of 800.");
});

test("a what-if equal to the base says it is the same", () => {
  const result = run(simple({ whatIf: { rates: ["20", "", ""] } }));
  assert.equal(result.whatIf.sentence, "The what-if needs the same Lead count as the base: 800.");
});

test("a what-if rate can fill in a rate the base is missing", () => {
  const stages = simple().stages.map((stage) => Object.assign({}, stage));
  stages[0].rate = "";
  const result = run(simple({ stages, whatIf: { rates: ["20", "", ""] } }));
  assert.equal(result.stages[0].count, null);
  assert.equal(result.whatIf.stages[0].count, 800);
  assert.equal(result.whatIf.stages[0].change, null);
  assert.match(result.whatIf.sentence, /cannot be compared at Lead/);
});

for (const [rate, words] of [["0", "is 0%, and at 0% no volume is ever enough"], ["120", "is over 100%"], ["-3", "is below 0%"]]) {
  test(`a what-if rate typed as ${JSON.stringify(rate)} is reported and never divided by`, () => {
    const result = run(simple({ whatIf: { rates: ["", rate, ""] } }));
    assert.ok(result.problems.includes("What-if: the rate from Meeting to Opportunity " + words + "."));
    assert.deepEqual(result.whatIf.stages.map((stage) => stage.count), [null, null, 80, 20]);
    assert.deepEqual(counts(result), [800, 160, 80, 20]);
  });
}

test("a what-if deal size of zero is reported and never divided by", () => {
  const result = run(simple({ whatIf: { deal: "0" } }));
  assert.ok(result.problems.includes("What-if: the average deal size must be above 0."));
  assert.equal(result.whatIf.deals, null);
  assert.deepEqual(result.whatIf.stages.map((stage) => stage.count), [null, null, null, null]);
});

test("in the what-if a source with its own rates moves by the same number of points", () => {
  const result = run(simple({
    sources: [{ name: "Inbound", share: "50" }, { name: "Outbound", share: "50", own: true, rates: ["10", "50", "20"] }],
    whatIf: { rates: ["", "", "30"] },
  }));
  // The main close rate goes from 25 to 30, so outbound goes from 20 to 25.
  assert.equal(result.whatIf.stages[2].count, Math.ceil(10 / 0.3 + 10 / 0.25));
  assert.equal(result.whatIf.stages[0].count, Math.ceil(10 / 0.3 / 0.5 / 0.2 + 10 / 0.25 / 0.5 / 0.1));
});

test("a what-if that would push a source's own rate outside 0% to 100% is reported", () => {
  const result = run(simple({
    sources: [{ name: "Inbound", share: "50" }, { name: "Outbound", share: "50", own: true, rates: ["10", "50", "90"] }],
    whatIf: { rates: ["", "", "40"] },
  }));
  assert.ok(result.problems.includes("What-if: Outbound's rate from Opportunity to Closed won would move outside 0% to 100%."));
  assert.equal(result.whatIf.stages[2].count, null);
});

// The built-in example, as run on 2026-12-28.

test("the example is 500,000 in a quarter at 18,000 a deal, with three sources", () => {
  const state = example();
  assert.equal(state.target, "500000");
  assert.equal(state.deal, "18000");
  assert.equal(state.period, "quarter");
  assert.equal(state.start, "2027-01-01");
  assert.equal(state.reps, "4");
  assert.deepEqual(state.stages.map((stage) => [stage.name, stage.rate, stage.days].join("|")), [
    "Lead|25|5", "Qualified lead|40|10", "Meeting|50|21", "Opportunity|22|60", "Closed won||",
  ]);
  assert.deepEqual(state.sources.map((source) => [source.name, source.share, source.own].join("|")), ["Inbound|50|false", "Outbound|30|true", "Partner|20|false"]);
  assert.deepEqual(state.sources[1].rates, ["10", "30", "50", "20"]);
  assert.deepEqual(state.whatIf, { deal: "", rates: ["", "", "", "27"] });
});

test("the example needs 28 deals, rounded up from 27.7778", () => {
  const result = run(example());
  assert.equal(result.deals, 28);
  assert.equal(result.dealsNote, "500,000 / 18,000 = 27.7778, rounded up to 28 because part of a deal cannot be closed.");
  assert.deepEqual(result.problems, []);
});

test("the example's counts at each stage", () => {
  const result = run(example());
  assert.deepEqual(counts(result), [4546, 720, 261, 131, 28]);
  assert.deepEqual(result.stages.map((stage) => stage.perMonth), [1515.2, 239.9, 86.8, 43.4, 9.3]);
  assert.deepEqual(result.stages.map((stage) => stage.perWeek), [349.7, 55.4, 20.1, 10.1, 2.2]);
  assert.deepEqual(result.stages.map((stage) => stage.perRep), [1136.4, 180, 65.1, 32.6, 7]);
});

test("the example's counts for each source", () => {
  const result = run(example());
  assert.deepEqual(result.split.sources.map((source) => source.counts), [
    [1263, 316, 127, 64, 14],
    [2778, 278, 84, 42, 9],
    [506, 127, 51, 26, 6],
  ]);
});

test("the example's cycle is 96 days against a 90 day quarter, with dates before the start", () => {
  const result = run(example());
  assert.equal(result.cycleDays, 96);
  assert.equal(result.period.days, 90);
  assert.deepEqual(result.stages.map((stage) => stage.createBy), ["2026-12-25", "2026-12-30", "2027-01-09", "2027-01-30", "2027-03-31"]);
  assert.deepEqual(result.stages.map((stage) => stage.flag), ["both", "before start", null, null, null]);
  assert.equal(result.warnings.length, 3);
});

test("the example's sensitivity names the first step, where outbound converts least", () => {
  const result = run(example());
  assert.equal(result.sensitivity.most, 0);
  assert.equal(
    result.sensitivity.sentence,
    "The step that matters most is Lead to Qualified lead. Raising it by 5 points in every source, from 25% to 30%, cuts the Lead count needed from 4,546 to 3,325, which is 1,221 fewer."
  );
  assert.deepEqual(result.sensitivity.rows.map((row) => row.up.change), [-1221, -593, -413, -883]);
  assert.deepEqual(result.sensitivity.rows.map((row) => row.down.change), [3220, 808, 505, 1446]);
});

test("the example's what-if, a close rate of 27%, needs 883 fewer leads", () => {
  const result = run(example());
  assert.deepEqual(result.whatIf.stages.map((stage) => stage.count), [3663, 583, 211, 106, 28]);
  assert.deepEqual(result.whatIf.stages.map((stage) => stage.change), [-883, -137, -50, -25, 0]);
  assert.equal(result.whatIf.sentence, "The what-if needs a Lead count of 3,663, which is 883 fewer than the base of 4,546.");
});

test("the example stays the same set of numbers on another day, apart from its dates", () => {
  const later = F.example("2027-08-10");
  assert.equal(later.start, "2027-10-01");
  const result = F.compute(later, "2027-08-10");
  assert.deepEqual(counts(result), [4546, 720, 261, 131, 28]);
  assert.equal(result.period.end, "2027-12-31");
});

// Monthly weights, for a seasonal business.

const months = (result) => result.monthly.months;
const shares = (result) => months(result).map((month) => Number(month.percent.toFixed(4)));
// Walks a result and fails on any number that is not finite. The copy of
// the inputs is skipped, since it holds what was typed as text.
const allFinite = (value, where) => {
  if (typeof value === "number") assert.ok(Number.isFinite(value), where);
  else if (value && typeof value === "object") {
    Object.keys(value).forEach((key) => {
      if (where !== "result" || key !== "state") allFinite(value[key], where + "." + key);
    });
  }
  else if (typeof value === "string") assert.doesNotMatch(value, /NaN|Infinity|undefined/, where);
};

test("normalize keeps one weight for each month of a quarter or a year, and none for a month", () => {
  assert.deepEqual(F.normalize({ period: "quarter" }).weights, ["", "", ""]);
  assert.deepEqual(F.normalize({ period: "year" }).weights, ["", "", "", "", "", "", "", "", "", "", "", ""]);
  assert.deepEqual(F.normalize({ period: "month", weights: ["5", "6", "7"] }).weights, []);
  assert.deepEqual(F.normalize({ period: "quarter", weights: ["1", "2", "3", "4", "5"] }).weights, ["1", "2", "3"]);
  assert.deepEqual(F.normalize({ period: "year", weights: ["1", "2", "3"] }).weights, ["1", "2", "3", "", "", "", "", "", "", "", "", ""]);
});

test("normalize turns weights and costs that are not text into blanks, and cuts long text", () => {
  [undefined, null, "20,30,50", 5, {}, true].forEach((weights) => assert.deepEqual(F.normalize({ weights }).weights, ["", "", ""]));
  const state = F.normalize({ weights: [null, { a: 1 }, "9".repeat(80)], cost: ["40"], sources: [{ name: "A", cost: { x: 1 } }, { name: "B", cost: 12.5 }] });
  assert.deepEqual(state.weights, ["", "", "9".repeat(24)]);
  assert.equal(state.cost, "");
  assert.deepEqual(state.sources.map((source) => source.cost), ["", "12.5"]);
  assert.equal(F.normalize({}).cost, "");
});

test("the opening page has no weights and no cost", () => {
  const state = F.emptyState(TODAY);
  assert.deepEqual(state.weights, ["", "", ""]);
  assert.equal(state.cost, "");
  const result = run(state);
  assert.equal(result.monthly.active, false);
  assert.equal(result.monthly.show, false);
  assert.equal(result.spend.active, false);
});

test("the example weights the quarter 20, 30 and 50", () => {
  const result = run(example());
  assert.equal(result.monthly.active, true);
  assert.equal(result.monthly.even, false);
  assert.equal(result.monthly.show, true);
  assert.equal(result.monthly.note, "The weights add up to 100. Each month's share is its weight divided by 100.");
  assert.deepEqual(months(result).map((month) => month.label), ["Jan 2027", "Feb 2027", "Mar 2027"]);
  assert.deepEqual(shares(result), [20, 30, 50]);
  assert.deepEqual(months(result).map((month) => month.counts), [
    [910, 144, 53, 27, 6],
    [1364, 216, 79, 40, 9],
    [2273, 360, 131, 66, 14],
  ]);
  // The weights change nothing else.
  assert.deepEqual(counts(result), [4546, 720, 261, 131, 28]);
  assert.equal(result.warnings.length, 3);
});

test("a month's count is the stage's exact count times the month's share, rounded up on its own", () => {
  const result = run(simple({ weights: ["1", "1", "2"] }));
  assert.deepEqual(result.stages.map((stage) => stage.exact), [800, 160, 80, 20]);
  assert.deepEqual(shares(result), [25, 25, 50]);
  assert.deepEqual(months(result).map((month) => month.exact), [[200, 40, 20, 5], [200, 40, 20, 5], [400, 80, 40, 10]]);
  const thirds = run(simple({ weights: ["1", "1", "1"] }));
  // 800 / 3 = 266.67, which is shown as 267 in each month, so the column adds up to 801.
  assert.deepEqual(months(thirds).map((month) => month.counts[0]), [267, 267, 267]);
});

test("the months always add up to the whole, at full precision", () => {
  [["20", "30", "50"], ["1", "1", "1"], ["0.1", "0.2", "0.7"], ["7", "0", "13"], ["3", "", ""]].forEach((weights) => {
    const result = run(Object.assign(example(), { weights }));
    result.stages.forEach((stage, index) => {
      const sum = months(result).reduce((total, month) => total + month.exact[index], 0);
      assert.ok(Math.abs(sum - stage.exact) < 1e-6, weights.join("/") + " at " + stage.name);
    });
    assert.ok(Math.abs(months(result).reduce((total, month) => total + month.share, 0) - 1) < 1e-12);
  });
});

test("weights are normalised: only their proportions matter", () => {
  const a = run(simple({ weights: ["20", "30", "50"] }));
  const b = run(simple({ weights: ["2", "3", "5"] }));
  const c = run(simple({ weights: ["0.4", "0.6", "1"] }));
  assert.deepEqual(shares(b), shares(a));
  assert.deepEqual(shares(c), shares(a));
  assert.deepEqual(months(b).map((month) => month.counts), months(a).map((month) => month.counts));
  assert.equal(b.monthly.note, "The weights add up to 10. Each month's share is its weight divided by 10.");
  assert.equal(c.monthly.note, "The weights add up to 2. Each month's share is its weight divided by 2.");
});

test("with no weights the months are split evenly and the table stays out of the way", () => {
  const result = run(simple());
  assert.equal(result.monthly.available, true);
  assert.equal(result.monthly.active, false);
  assert.equal(result.monthly.even, true);
  assert.equal(result.monthly.show, false);
  assert.equal(result.monthly.note, "No weights are set, so each of the 3 months gets an even share.");
  assert.deepEqual(shares(result), [33.3333, 33.3333, 33.3333]);
  assert.deepEqual(result.warnings, []);
  // Weights of only spaces are blanks too.
  assert.equal(run(simple({ weights: [" ", "", "  "] })).monthly.active, false);
});

test("weights that are all 0 cannot be split by, so the months are even and the page says so", () => {
  const result = run(simple({ weights: ["0", "0", "0"] }));
  assert.equal(result.monthly.active, true);
  assert.equal(result.monthly.even, true);
  assert.equal(result.monthly.show, true);
  assert.deepEqual(shares(result), [33.3333, 33.3333, 33.3333]);
  assert.deepEqual(result.warnings, ["Every monthly weight is 0, so there is nothing to split by and the months are split evenly."]);
  assert.equal(result.monthly.note, "Every weight is 0, so each of the 3 months gets an even share.");
  allFinite(result, "result");
  // A lone 0 next to blanks is the same case, and it is not reported twice.
  assert.deepEqual(run(simple({ weights: ["", "0", ""] })).warnings, result.warnings);
});

test("a blank month next to a weighted one counts as 0, and the page names it", () => {
  const result = run(simple({ weights: ["", "30", "70"] }));
  assert.deepEqual(shares(result), [0, 30, 70]);
  assert.deepEqual(months(result)[0].counts, [0, 0, 0, 0]);
  assert.deepEqual(result.warnings, ["Jan 2027 has no weight, so it counts as 0 and gets none of the volume. Leave every month blank for an even split."]);
  const two = run(simple({ weights: ["", "", "4"] }));
  assert.deepEqual(shares(two), [0, 0, 100]);
  assert.deepEqual(two.warnings, ["Jan 2027 and Feb 2027 have no weight, so they count as 0 and get none of the volume. Leave every month blank for an even split."]);
  assert.deepEqual(months(two)[2].counts, [800, 160, 80, 20]);
});

for (const bad of ["-5", "abc", "1e5", "0x10", "=1+1", "<b>", "5%", "1,000", "9".repeat(17), "Infinity", "NaN"]) {
  test(`a weight of ${JSON.stringify(bad.slice(0, 10))} counts as 0 and is reported, never used`, () => {
    const result = run(simple({ weights: ["10", bad, "30"] }));
    assert.deepEqual(shares(result), [25, 0, 75]);
    assert.deepEqual(result.warnings, ["The weight for Feb 2027 is not a number of 0 or more, so it counts as 0."]);
    assert.deepEqual(counts(result), [800, 160, 80, 20]);
    allFinite(result, "result");
    // Nothing of what was typed is repeated back.
    if (!/^\d+$/.test(bad)) assert.ok(!JSON.stringify(result.warnings).includes(bad));
  });
}

test("weights that are all wrong fall back to an even split, with both reasons given", () => {
  const result = run(simple({ weights: ["-1", "-2", "x"] }));
  assert.deepEqual(shares(result), [33.3333, 33.3333, 33.3333]);
  assert.deepEqual(result.warnings, [
    "The weight for Jan 2027, Feb 2027 and Mar 2027 is not a number of 0 or more, so they count as 0.",
    "Every monthly weight is 0, so there is nothing to split by and the months are split evenly.",
  ]);
});

test("a year has twelve months to weight, named from the start date", () => {
  const weights = ["1", "1", "1", "1", "1", "1", "1", "1", "1", "1", "4", "6"];
  const result = run(simple({ period: "year", start: "2027-03-01", weights }));
  assert.deepEqual(months(result).map((month) => month.label), [
    "Mar 2027", "Apr 2027", "May 2027", "Jun 2027", "Jul 2027", "Aug 2027", "Sep 2027", "Oct 2027", "Nov 2027", "Dec 2027", "Jan 2028", "Feb 2028",
  ]);
  assert.deepEqual(shares(result), [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 20, 30]);
  assert.deepEqual(months(result)[11].counts, [240, 48, 24, 6]);
  assert.equal(result.monthly.note, "The weights add up to 20. Each month's share is its weight divided by 20.");
});

test("months are numbered when there is no start date, and say where they start when it is not the 1st", () => {
  assert.deepEqual(F.monthLabels("", "quarter"), ["Month 1", "Month 2", "Month 3"]);
  assert.deepEqual(F.monthLabels("2027-01-15", "quarter"), ["Month 1, from Jan 15, 2027", "Month 2, from Feb 15, 2027", "Month 3, from Mar 15, 2027"]);
  // A day that a later month does not have becomes that month's last day.
  assert.deepEqual(F.monthLabels("2027-01-31", "quarter"), ["Month 1, from Jan 31, 2027", "Month 2, from Feb 28, 2027", "Month 3, from Mar 31, 2027"]);
  assert.deepEqual(F.monthLabels("2027-11-01", "quarter"), ["Nov 2027", "Dec 2027", "Jan 2028"]);
  assert.equal(F.monthLabels("2027-01-01", "year").length, 12);
  assert.deepEqual(F.monthLabels("2027-01-01", "month"), ["Jan 2027"]);
  ["decade", "__proto__", "constructor", undefined, null, 3].forEach((period) => assert.deepEqual(F.monthLabels("2027-01-01", period), []));
  ["tomorrow", null, undefined, 5, "2027-02-31"].forEach((start) => assert.deepEqual(F.monthLabels(start, "quarter"), ["Month 1", "Month 2", "Month 3"]));
  const result = run(simple({ start: "", weights: ["", "1", "1"] }));
  assert.ok(result.warnings.includes("Month 1 has no weight, so it counts as 0 and gets none of the volume. Leave every month blank for an even split."));
});

test("a period of one month has nothing to weight, and weights left over are ignored", () => {
  const result = run(simple({ period: "month", weights: ["1", "-2", "x"] }));
  assert.equal(result.monthly.available, false);
  assert.equal(result.monthly.active, false);
  assert.equal(result.monthly.show, false);
  assert.deepEqual(result.monthly.months, []);
  assert.equal(result.warnings.filter((warning) => /weight/.test(warning)).length, 0);
  assert.deepEqual(result.warnings, run(simple({ period: "month" })).warnings);
});

test("a missing rate leaves a month's count empty for the stages it reaches, never a wrong number", () => {
  const state = simple({ weights: ["1", "1", "2"] });
  state.stages[1].rate = "0";
  const result = run(state);
  assert.deepEqual(months(result).map((month) => month.counts), [[null, null, 20, 5], [null, null, 20, 5], [null, null, 40, 10]]);
  allFinite(result, "result");
});

test("the weights follow the inputs when a stage is added or removed and when the period changes", () => {
  assert.deepEqual(F.addStage(example()).weights, ["20", "30", "50"]);
  assert.deepEqual(F.removeStage(example(), 1).weights, ["20", "30", "50"]);
  assert.deepEqual(F.addSource(example()).weights, ["20", "30", "50"]);
  assert.equal(F.normalize(Object.assign(example(), { period: "year" })).weights.length, 12);
  assert.deepEqual(F.normalize(Object.assign(example(), { period: "month" })).weights, []);
});

// Spend needed, from a cost typed for the top of the funnel.

test("a cost is blank, 0 or more, or refused", () => {
  assert.deepEqual(F.costOf(""), { value: null, blank: true, problem: null });
  assert.deepEqual(F.costOf("  "), { value: null, blank: true, problem: null });
  assert.deepEqual(F.costOf(undefined), { value: null, blank: true, problem: null });
  assert.deepEqual(F.costOf("40"), { value: 40, blank: false, problem: null });
  assert.deepEqual(F.costOf("0"), { value: 0, blank: false, problem: null });
  assert.deepEqual(F.costOf("12.75"), { value: 12.75, blank: false, problem: null });
  ["-1", "abc", "1e3", "=1+1", "40 each", "9".repeat(17), {}, [], true].forEach((value) => {
    assert.deepEqual(F.costOf(value), { value: null, blank: false, problem: "not a number of 0 or more" });
  });
});

test("spend is the exact count at the top times the cost, and the cost for each deal is spend over deals", () => {
  const result = run(simple({ cost: "10" }));
  assert.equal(result.spend.active, true);
  assert.equal(result.spend.unit, "Lead");
  assert.equal(result.spend.total, 8000);
  assert.equal(result.spend.perDeal, 400);
  assert.equal(result.spend.sentence, "At the cost you typed, the plan implies a spend of 8,000 for the quarter. That is 400 for each deal: 8,000 / 20 deals.");
  assert.deepEqual(result.spend.sources, [{ name: "All", share: 100, cost: 10, own: false, exact: 800, count: 800, spend: 8000 }]);
  assert.equal(result.spend.whatIf, null);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.problems, []);
});

test("spend uses the exact count, not the rounded up one", () => {
  // 100,000 / 7,000 = 14.2857 deals, and 14.2857 / 0.3 = 47.619 leads, shown as 48.
  const result = run({ target: "100000", deal: "7000", period: "month", stages: [{ name: "Lead", rate: "30" }, { name: "Won" }], cost: "100" });
  assert.equal(result.top.count, 48);
  assert.ok(Math.abs(result.spend.total - 4761.904761904762) < 1e-9);
  assert.notEqual(result.spend.total, 4800);
  assert.ok(Math.abs(result.spend.perDeal - 100 / 0.3) < 1e-9);
});

test("with no weights the spend is split evenly by month, and the by month table appears", () => {
  const result = run(simple({ cost: "10" }));
  assert.equal(result.monthly.active, false);
  assert.equal(result.monthly.show, true);
  months(result).forEach((month) => assert.ok(Math.abs(month.spend - 8000 / 3) < 1e-9));
});

test("a month's spend follows its weight, and the months add up to the total", () => {
  const result = run(simple({ cost: "10", weights: ["1", "1", "2"] }));
  assert.deepEqual(months(result).map((month) => month.spend), [2000, 2000, 4000]);
  const year = run(simple({ period: "year", cost: "3.5", weights: ["3", "1", "4", "1", "5", "9", "2", "6", "5", "3", "5", "8"] }));
  assert.ok(Math.abs(months(year).reduce((total, month) => total + month.spend, 0) - year.spend.total) < 1e-6);
});

test("the example's spend: 40 for each lead, 60 for an outbound one", () => {
  const result = run(example());
  assert.equal(F.formatNumber(result.spend.total), "237,373.74");
  assert.equal(F.formatNumber(result.spend.perDeal), "8,545.45");
  assert.equal(result.spend.sentence, "At the cost you typed, the plan implies a spend of 237,373.74 for the quarter. That is 8,545.45 for each deal: 237,373.74 / 27.7778 deals.");
  assert.deepEqual(result.spend.sources.map((source) => [source.name, source.cost, source.own, source.count, F.formatNumber(source.spend)]), [
    ["Inbound", 40, false, 1263, "50,505.05"],
    ["Outbound", 60, true, 2778, "166,666.67"],
    ["Partner", 40, false, 506, "20,202.02"],
  ]);
  assert.deepEqual(months(result).map((month) => F.formatNumber(month.spend)), ["47,474.75", "71,212.12", "118,686.87"]);
  const bySource = result.spend.sources.reduce((total, source) => total + source.spend, 0);
  assert.ok(Math.abs(bySource - result.spend.total) < 1e-6);
  assert.equal(result.spend.whatIf.sentence, "In the what-if the spend is 190,946.5, which is 46,427.24 less than the base. That is 6,874.07 for each deal.");
});

test("a cost of 0 is a real answer: a spend of 0", () => {
  const result = run(simple({ cost: "0" }));
  assert.equal(result.spend.active, true);
  assert.equal(result.spend.total, 0);
  assert.equal(result.spend.perDeal, 0);
  assert.deepEqual(result.warnings, []);
});

for (const bad of ["-40", "forty", "1e3", "=40", "<script>", "40 each", "9".repeat(17)]) {
  test(`a cost of ${JSON.stringify(bad.slice(0, 10))} gives no spend, and the page says why`, () => {
    const result = run(simple({ cost: bad }));
    assert.equal(result.spend.active, true);
    assert.equal(result.spend.total, null);
    assert.equal(result.spend.perDeal, null);
    assert.deepEqual(result.warnings, ["The cost for each Lead is not a number of 0 or more, so it is left out."]);
    assert.equal(result.spend.note, "The spend cannot be worked out until the cost for each Lead is a number of 0 or more.");
    months(result).forEach((month) => assert.equal(month.spend, null));
    assert.deepEqual(counts(result), [800, 160, 80, 20]);
    allFinite(result, "result");
  });
}

const withSources = (sources, changes) => simple(Object.assign({ sources }, changes || {}));

test("each source uses its own cost when it has one and the overall cost when it does not", () => {
  const result = run(withSources([{ name: "Inbound", share: "50" }, { name: "Outbound", share: "50", cost: "30" }], { cost: "10" }));
  assert.deepEqual(result.spend.sources.map((source) => [source.name, source.cost, source.own, source.exact, source.spend]), [
    ["Inbound", 10, false, 400, 4000],
    ["Outbound", 30, true, 400, 12000],
  ]);
  assert.equal(result.spend.total, 16000);
  assert.equal(result.spend.perDeal, 800);
});

test("costs on every source are enough: no overall cost is needed", () => {
  const result = run(withSources([{ name: "Inbound", share: "25", cost: "0" }, { name: "Outbound", share: "75", cost: "20" }]));
  assert.equal(result.spend.active, true);
  assert.equal(result.spend.cost, null);
  assert.equal(result.spend.total, 12000);
  assert.deepEqual(result.warnings, []);
});

test("a source with no cost and no overall cost stops the total, and is named", () => {
  const result = run(withSources([{ name: "Inbound", share: "40" }, { name: "Outbound", share: "30", cost: "20" }, { name: "Partner", share: "30" }]));
  assert.equal(result.spend.total, null);
  assert.equal(result.spend.note, "The spend cannot be worked out: Inbound and Partner have no cost for each Lead. Enter an overall cost, or a cost for every source.");
  assert.deepEqual(result.spend.sources.map((source) => source.spend), [null, 4800, null]);
  const one = run(withSources([{ name: "Inbound", share: "40", cost: "5" }, { name: "Outbound", share: "60" }]));
  assert.equal(one.spend.note, "The spend cannot be worked out: Outbound has no cost for each Lead. Enter an overall cost, or a cost for every source.");
});

test("a source's cost that is not a number falls back to the overall cost, or is left out, and is reported", () => {
  const sources = [{ name: "Inbound", share: "50", cost: "-9" }, { name: "Outbound", share: "50", cost: "30" }];
  const withOverall = run(withSources(sources, { cost: "10" }));
  assert.deepEqual(withOverall.warnings, ["Inbound: the cost for each Lead is not a number of 0 or more, so the overall cost is used."]);
  assert.equal(withOverall.spend.total, 16000);
  assert.equal(withOverall.spend.sources[0].own, false);
  const without = run(withSources(sources));
  assert.deepEqual(without.warnings, ["Inbound: the cost for each Lead is not a number of 0 or more, so it is left out."]);
  assert.equal(without.spend.total, null);
  assert.match(without.spend.note, /^The spend cannot be worked out: Inbound has no cost for each Lead\./);
});

test("the part of the target no source covers is costed at the overall cost", () => {
  const result = run(withSources([{ name: "Inbound", share: "60", cost: "5" }], { cost: "10" }));
  assert.deepEqual(result.spend.sources.map((source) => [source.name, source.cost, source.spend]), [["Inbound", 5, 2400], ["Unassigned", 10, 3200]]);
  assert.equal(result.spend.total, 5600);
  const none = run(withSources([{ name: "Inbound", share: "60", cost: "5" }]));
  assert.equal(none.spend.note, "The spend cannot be worked out: Unassigned has no cost for each Lead. Enter an overall cost, or a cost for every source.");
});

test("a source with a share of 0 adds no spend and cannot hold the total back", () => {
  const result = run(withSources([{ name: "Inbound", share: "100", cost: "10" }, { name: "Later", share: "0" }]));
  assert.equal(result.spend.total, 8000);
  assert.equal(result.spend.sources[1].spend, 0);
  assert.equal(result.spend.note, "");
});

test("when the shares are over 100% the split is left out and so are the source costs", () => {
  const sources = [{ name: "A", share: "80", cost: "99" }, { name: "B", share: "80", cost: "99" }];
  const withOverall = run(withSources(sources, { cost: "10" }));
  assert.equal(withOverall.split.active, false);
  assert.equal(withOverall.spend.total, 8000);
  assert.deepEqual(withOverall.spend.sources.map((source) => source.name), ["All"]);
  assert.equal(run(withSources(sources)).spend.active, false);
});

test("with a rate missing there is no spend, and the page says a count is needed first", () => {
  const state = simple({ cost: "10" });
  state.stages[0].rate = "";
  const result = run(state);
  assert.equal(result.spend.total, null);
  assert.equal(result.spend.note, "The spend needs a count for Lead first. See what is missing above.");
  allFinite(result, "result");
  const blank = run(Object.assign(F.emptyState(TODAY), { cost: "10" }));
  assert.equal(blank.spend.total, null);
  allFinite(blank, "result");
});

test("the what-if has its own spend, from its own count at the top", () => {
  // A close rate of 50% instead of 25% halves the leads: 400 instead of 800.
  const better = run(simple({ cost: "10", whatIf: { rates: ["", "", "50"] } }));
  assert.equal(better.spend.whatIf.total, 4000);
  assert.equal(better.spend.whatIf.change, -4000);
  assert.equal(better.spend.whatIf.perDeal, 200);
  assert.equal(better.spend.whatIf.sentence, "In the what-if the spend is 4,000, which is 4,000 less than the base. That is 200 for each deal.");
  // A smaller deal needs more deals and more leads: 100,000 / 2,500 = 40 deals, 1,600 leads.
  const smaller = run(simple({ cost: "10", whatIf: { deal: "2500" } }));
  assert.equal(smaller.spend.whatIf.sentence, "In the what-if the spend is 16,000, which is 8,000 more than the base. That is 400 for each deal.");
  // A what-if that changes nothing costs the same.
  const same = run(simple({ cost: "10", whatIf: { rates: ["20", "", ""] } }));
  assert.equal(same.spend.whatIf.sentence, "In the what-if the spend is 8,000, the same as the base. That is 400 for each deal.");
  // A what-if that cannot be worked out has no spend.
  assert.equal(run(simple({ cost: "10", whatIf: { rates: ["", "", "0"] } })).spend.whatIf, null);
});

test("a one month period has a spend and no by month table", () => {
  const result = run(simple({ period: "month", cost: "10" }));
  assert.equal(result.spend.total, 8000);
  assert.match(result.spend.sentence, /for the month\./);
  assert.equal(result.monthly.show, false);
});

test("the cost is named after the first stage, whatever it is called", () => {
  const state = simple({ cost: "x" });
  state.stages[0].name = "Signup";
  const result = run(state);
  assert.equal(result.spend.unit, "Signup");
  assert.deepEqual(result.warnings, ["The cost for each Signup is not a number of 0 or more, so it is left out."]);
});

test("costs follow the inputs when a stage or a source is added or removed", () => {
  assert.equal(F.addStage(example()).cost, "40");
  assert.deepEqual(F.removeStage(example(), 2).sources.map((source) => source.cost), ["", "60", ""]);
  assert.deepEqual(F.addSource(example()).sources.map((source) => source.cost), ["", "60", "", ""]);
  assert.deepEqual(F.removeSource(example(), 0).sources.map((source) => source.cost), ["60", ""]);
});

test("inputs made before weights and costs existed give the same figures as they always did", () => {
  const old = example();
  delete old.weights;
  delete old.cost;
  old.sources.forEach((source) => delete source.cost);
  const before = run(old);
  const now = run(example());
  ["deals", "dealsExact", "stages", "split", "sensitivity", "whatIf", "problems", "warnings", "cycleDays"].forEach((key) => {
    assert.deepEqual(before[key], now[key], key);
  });
  assert.equal(before.monthly.active, false);
  assert.equal(before.spend.active, false);
});

test("junk in every weight and cost never produces a number that is not finite", () => {
  const junk = ["", " ", "0", "-0", "-1", "1e308", "9".repeat(15), "0.0000001", "abc", "NaN", "Infinity", "<img>", "=1", null, undefined, {}, [], 7, -7, NaN, Infinity];
  junk.forEach((a, i) => {
    const b = junk[(i * 7 + 3) % junk.length];
    const c = junk[(i * 11 + 5) % junk.length];
    ["month", "quarter", "year"].forEach((period) => {
      const state = Object.assign(example(), { period, weights: [a, b, c, a, b, c, a, b, c, a, b, c], cost: b });
      state.sources[0].cost = a;
      state.sources[2].cost = c;
      const result = run(state);
      allFinite(result, "result");
      result.monthly.months.forEach((month) => assert.ok(month.share >= 0 && month.share <= 1));
      assert.ok(result.spend.total === null || result.spend.total >= 0);
    });
  });
});

test("a very large cost on a very large funnel is refused or shown as too large, never as a wrong figure", () => {
  const state = { target: "1000000000000000", deal: "0.000001", period: "quarter", stages: [{ name: "A", rate: "0.0001" }, { name: "B", rate: "0.0001" }, { name: "C" }], cost: "1000000000000000" };
  const result = run(state);
  allFinite(result, "result");
  assert.equal(F.formatNumber(result.spend.total), "Too large to show");
});

// Actuals so far against the plan.

const withActuals = (months, list, changes) => Object.assign(example(), { actuals: { months, counts: list } }, changes || {});
const SO_FAR = ["800", "150", "30", "20", "4"];

test("with no months done and no counts, nothing about actuals is active and nothing else changes", () => {
  const plain = run(example());
  assert.equal(plain.progress.active, false);
  assert.equal(plain.progress.compared, false);
  assert.deepEqual(plain.progress.rows, []);
  assert.equal(plain.progress.sentence, "");
  assert.equal(plain.progress.note, "");
  assert.deepEqual(plain.state.actuals, { months: "", counts: ["", "", "", "", ""] });
  // A state with no actuals key at all, as an old link gives, is the same.
  const old = example();
  delete old.actuals;
  assert.deepEqual(run(old), plain);
  // Actuals change nothing outside their own block.
  const withThem = run(withActuals("1", SO_FAR));
  ["stages", "split", "monthly", "spend", "sensitivity", "whatIf", "problems", "warnings", "deals", "dealsNote"].forEach((key) => {
    assert.deepEqual(withThem[key], plain[key], key);
  });
});

test("the example one month in: planned by now follows the monthly weights", () => {
  const progress = run(withActuals("1", SO_FAR)).progress;
  assert.equal(progress.active, true);
  assert.equal(progress.compared, true);
  assert.equal(progress.monthsDone, 1);
  assert.equal(progress.monthsLeft, 2);
  assert.ok(Math.abs(progress.share - 0.2) < 1e-12);
  assert.equal(progress.basis, "1 of 3 months is done. 20% of the period's volume was planned by now, by the monthly weights.");
  assert.deepEqual(progress.rows.map((row) => row.planned), [910, 144, 53, 27, 6]);
  assert.deepEqual(progress.rows.map((row) => row.actual), [800, 150, 30, 20, 4]);
  assert.deepEqual(progress.rows.map((row) => row.gap), [-110, 6, -23, -7, -2]);
  assert.deepEqual(progress.rows.map((row) => row.status), ["Behind", "Ahead", "Behind", "Behind", "Behind"]);
  assert.deepEqual(progress.rows.map((row) => row.remaining), [3746, 570, 231, 111, 24]);
  assert.deepEqual(progress.rows.map((row) => row.pacePerMonth), [1872.8, 284.9, 115.1, 55.1, 11.9]);
  assert.deepEqual(progress.rows.map((row) => row.pacePerWeek), [432.2, 65.8, 26.6, 12.7, 2.8]);
  assert.deepEqual(progress.rows.map((row) => row.planPerMonth), [1818.2, 287.9, 104.1, 52.1, 11.2]);
  assert.deepEqual(progress.rows.map((row) => F.formatNumber(row.percent)), ["88", "104.21", "57.67", "76.89", "72"]);
  assert.equal(progress.behind, 2);
  assert.equal(
    progress.sentence,
    "Furthest behind is Meeting: 30 so far against 53 planned by now, which is 57.67% of the plan to date and 23 short. " +
      "To still reach 261 it needs 231 more, which is 115.1 a month for the 2 months left. The plan for those months was 104.1 a month."
  );
});

test("the figures behind a row are the plain sums the README states", () => {
  const result = run(withActuals("1", SO_FAR));
  const lead = result.progress.rows[0];
  assert.ok(Math.abs(lead.plannedExact - result.stages[0].exact * 0.2) < 1e-9);
  assert.ok(Math.abs(lead.remainingExact - (result.stages[0].exact - 800)) < 1e-9);
  assert.equal(lead.pacePerMonth, F.roundUpTenth(lead.remainingExact / 2));
  assert.equal(lead.pacePerWeek, F.roundUpTenth(lead.remainingExact / (2 * 52 / 12)));
  assert.equal(lead.planPerMonth, F.roundUpTenth((result.stages[0].exact * 0.8) / 2));
  assert.ok(Math.abs(lead.percent - (800 / lead.plannedExact) * 100) < 1e-9);
  assert.equal(lead.plan, result.stages[0].count);
});

test("with no weights the months done are an even share of the period", () => {
  const progress = run(withActuals("2", SO_FAR, { weights: [] })).progress;
  assert.ok(Math.abs(progress.share - 2 / 3) < 1e-12);
  assert.equal(progress.basis, "2 of 3 months are done. 66.67% of the period's volume was planned by now, with the months split evenly.");
  assert.deepEqual(progress.rows.map((row) => row.planned), [3031, 480, 174, 87, 19]);
  assert.equal(progress.monthsLeft, 1);
  assert.match(progress.sentence, /for the 1 month left\. The plan for that month was /);
});

test("a year with weights: the share done is the sum of the months done", () => {
  const state = F.normalize(withActuals("3", ["100", "", "", "", "2"], { period: "year", weights: ["1", "1", "2", "", "", "", "", "", "", "", "", "4"] }));
  const progress = run(state).progress;
  assert.ok(Math.abs(progress.share - 0.5) < 1e-12);
  assert.equal(progress.monthsLeft, 9);
  assert.equal(progress.rows[0].planned, F.roundUp(run(state).stages[0].exact / 2));
  // Only stages with a count are compared.
  assert.deepEqual(progress.rows.map((row) => row.status), ["Behind", "", "", "", "Behind"]);
  assert.deepEqual(progress.rows.map((row) => row.remaining), [4446, null, null, null, 26]);
});

test("every month done is the whole plan, with no pace left to give", () => {
  const progress = run(withActuals("3", SO_FAR)).progress;
  assert.equal(progress.share, 1);
  assert.equal(progress.monthsLeft, 0);
  assert.equal(progress.basis, "3 of 3 months are done, so the whole plan was due by now.");
  assert.deepEqual(progress.rows.map((row) => row.planned), [4546, 720, 261, 131, 28]);
  progress.rows.forEach((row) => {
    assert.equal(row.pacePerMonth, null);
    assert.equal(row.pacePerWeek, null);
    assert.equal(row.planPerMonth, null);
  });
  assert.equal(
    progress.sentence,
    "Furthest behind is Meeting: 30 so far against 261 planned by now, which is 11.53% of the plan to date and 231 short. The period is over, 231 short of the 261 needed."
  );
});

test("a period of one month has one choice: the month is done", () => {
  const state = F.normalize(withActuals("1", ["5000", "", "", "", "30"], { period: "month" }));
  const progress = run(state).progress;
  assert.equal(progress.share, 1);
  assert.equal(progress.basis, "The month is done, so the whole plan was due by now.");
  assert.deepEqual(progress.rows.map((row) => row.status), ["Ahead", "", "", "", "Ahead"]);
  assert.equal(progress.sentence, "No stage with a count so far is behind its plan to date.");
  assert.equal(progress.behind, null);
});

test("a stage that is ahead of the whole period's count needs nothing more", () => {
  const progress = run(withActuals("1", ["9000", "", "", "", "28"])).progress;
  assert.equal(progress.rows[0].remaining, 0);
  assert.equal(progress.rows[0].pacePerMonth, 0);
  assert.equal(progress.rows[4].status, "Ahead");
  assert.equal(progress.rows[4].remaining, 0);
  assert.equal(progress.sentence, "No stage with a count so far is behind its plan to date.");
});

test("a count equal to the plan to date is on plan, and a count of 0 is a real count", () => {
  const progress = run(withActuals("1", ["910", "0", "", "", ""])).progress;
  assert.equal(progress.rows[0].status, "On plan");
  assert.equal(progress.rows[0].gap, 0);
  assert.equal(progress.rows[1].status, "Behind");
  assert.equal(progress.rows[1].actual, 0);
  assert.equal(progress.rows[1].percent, 0);
  assert.equal(progress.rows[1].remaining, 720);
  assert.equal(progress.behind, 1);
  assert.match(progress.sentence, /^Furthest behind is Qualified lead: 0 so far against 144 planned by now, which is 0% of the plan to date and 144 short\./);
});

test("counts with no months done, and months done with no counts, each say what is missing", () => {
  const onlyCounts = run(withActuals("", SO_FAR)).progress;
  assert.equal(onlyCounts.active, true);
  assert.equal(onlyCounts.compared, false);
  assert.deepEqual(onlyCounts.rows, []);
  assert.equal(onlyCounts.note, "Choose how much of the period is done to compare the counts so far with the plan.");
  const onlyMonths = run(withActuals("1", [])).progress;
  assert.equal(onlyMonths.compared, true);
  assert.equal(onlyMonths.note, "Type a count so far for at least one stage to compare it with the plan.");
  assert.equal(onlyMonths.sentence, "");
  assert.deepEqual(onlyMonths.rows.map((row) => row.planned), [910, 144, 53, 27, 6]);
  assert.deepEqual(onlyMonths.rows.map((row) => row.planPerMonth), [1818.2, 287.9, 104.1, 52.1, 11.2]);
});

for (const bad of ["-5", "abc", "1e5", "0x10", "=1+1", "<b>", "9".repeat(17), "NaN"]) {
  test(`a count so far of ${bad.slice(0, 8)} is left out and named, never used`, () => {
    const result = run(withActuals("1", [bad, "150", "", "", ""]));
    assert.ok(result.warnings.includes("The count so far for Lead is not a number of 0 or more, so it is left out."));
    assert.equal(result.progress.rows[0].actual, null);
    assert.equal(result.progress.rows[0].status, "");
    assert.equal(result.progress.rows[1].status, "Ahead");
  });
}

for (const bad of ["0", "4", "13", "-1", "1.5", "1e0", "abc", " ", "<b>", "100", null, undefined, {}, [], 0, 4, NaN, Infinity]) {
  test(`months done of ${JSON.stringify(bad) || String(bad)} in a quarter counts as not set`, () => {
    assert.equal(F.normalize(withActuals(bad, [])).actuals.months, "");
  });
}

test("months done is kept only when it fits the period", () => {
  assert.equal(F.normalize(withActuals("3", [])).actuals.months, "3");
  assert.equal(F.normalize(withActuals(2, [])).actuals.months, "2");
  assert.equal(F.normalize(withActuals("03", [])).actuals.months, "3");
  assert.equal(F.normalize(withActuals("12", [], { period: "year" })).actuals.months, "12");
  assert.equal(F.normalize(withActuals("13", [], { period: "year" })).actuals.months, "");
  assert.equal(F.normalize(withActuals("1", [], { period: "month" })).actuals.months, "1");
  assert.equal(F.normalize(withActuals("2", [], { period: "month" })).actuals.months, "");
});

test("the counts so far follow the stages when one is added or removed", () => {
  const state = withActuals("1", SO_FAR);
  assert.deepEqual(F.addStage(state).actuals.counts, ["800", "150", "30", "20", "", "4"]);
  assert.deepEqual(F.removeStage(state, 1).actuals.counts, ["800", "30", "20", "4"]);
  assert.deepEqual(F.removeStage(state, 4).actuals.counts, ["800", "150", "30", "20"]);
  assert.equal(F.addStage(state).actuals.months, "1");
  // There is always exactly one place for each stage.
  assert.deepEqual(F.normalize(withActuals("1", ["1", "2", "3", "4", "5", "6", "7"])).actuals.counts, ["1", "2", "3", "4", "5"]);
  assert.deepEqual(F.normalize(withActuals("1", "junk")).actuals.counts, ["", "", "", "", ""]);
  assert.deepEqual(F.normalize(Object.assign(example(), { actuals: "junk" })).actuals, { months: "", counts: ["", "", "", "", ""] });
});

test("a stage whose plan cannot be worked out has no plan to date, and the rest still compare", () => {
  const state = withActuals("1", SO_FAR);
  state.sources = [];
  state.stages[1].rate = "";
  const progress = run(state).progress;
  assert.deepEqual(progress.rows.map((row) => row.planned), [null, null, 51, 26, 6]);
  assert.deepEqual(progress.rows.map((row) => row.status), ["", "", "Behind", "Behind", "Behind"]);
  assert.equal(progress.rows[0].remaining, null);
  assert.equal(progress.rows[0].pacePerMonth, null);
  // With no target at all nothing can be compared, and the page is told so.
  const none = run(withActuals("1", SO_FAR, { target: "" })).progress;
  assert.equal(none.note, "No count so far can be compared with the plan yet. See the notes above.");
  assert.equal(none.sentence, "");
});

test("junk in the actuals never produces a number that is not finite", () => {
  const junk = ["", " ", "0", "-0", "-1", "1e308", "9".repeat(15), "0.0000001", "abc", "NaN", "Infinity", "<img>", "=1", null, undefined, {}, [], 7, -7, NaN, Infinity];
  junk.forEach((a, i) => {
    const b = junk[(i * 7 + 3) % junk.length];
    for (const months of ["1", "2", "3", a]) {
      for (const base of [example(), simple(), F.emptyState(TODAY)]) {
        const result = run(Object.assign(base, { actuals: { months, counts: [a, b, a, b, a] } }));
        JSON.stringify(result.progress, (key, value) => {
          if (typeof value === "number") assert.ok(isFinite(value), key);
          if (typeof value === "string") assert.doesNotMatch(value, /NaN|Infinity|undefined|null/, key);
          return value;
        });
      }
    }
  });
});

// Each source as a funnel of its own.

test("each source of the example is a funnel of its own: revenue, deals, its rate to a won deal and its lead count", () => {
  const sources = run(example()).split.sources;
  assert.deepEqual(sources.map((source) => source.revenue), [250000, 150000, 100000]);
  assert.deepEqual(sources.map((source) => F.formatNumber(source.dealsExact, 4)), ["13.8889", "8.3333", "5.5556"]);
  assert.deepEqual(sources.map((source) => F.formatNumber(source.overallRate, 4)), ["1.1", "0.3", "1.1"]);
  assert.deepEqual(sources.map((source) => F.formatNumber(source.perDeal)), ["90.91", "333.33", "90.91"]);
  assert.deepEqual(sources.map((source) => source.counts[0]), [1263, 2778, 506]);
  assert.deepEqual(sources.map((source) => source.perWeek), [97.2, 213.7, 38.9]);
  assert.deepEqual(sources.map((source) => F.formatNumber(source.topShare)), ["27.78", "61.11", "11.11"]);
  assert.deepEqual(sources[1].rates, [10, 30, 50, 20]);
  assert.deepEqual(sources[0].rates, [25, 40, 50, 22]);
});

test("a source's figures are the plain sums the README states", () => {
  const result = run(example());
  result.split.sources.forEach((source) => {
    assert.ok(Math.abs(source.revenue - result.target * (source.share / 100)) < 1e-6);
    assert.ok(Math.abs(source.dealsExact - source.revenue / result.deal) < 1e-9);
    const product = source.rates.reduce((all, rate) => all * (rate / 100), 1);
    assert.ok(Math.abs(source.overallRate - product * 100) < 1e-9);
    assert.ok(Math.abs(source.exact[0] - source.dealsExact / product) < 1e-6);
    assert.ok(Math.abs(source.perDeal - source.exact[0] / source.dealsExact) < 1e-6);
  });
});

test("the sources reconcile to the plan: revenue, deals and every stage add up at full precision", () => {
  const result = run(example());
  const sum = (pick) => result.split.sources.reduce((total, source) => total + pick(source), 0);
  assert.ok(Math.abs(sum((source) => source.revenue) - result.target) < 1e-6);
  assert.ok(Math.abs(sum((source) => source.dealsExact) - result.dealsExact) < 1e-9);
  result.stages.forEach((stage, index) => assert.ok(Math.abs(sum((source) => source.exact[index]) - stage.exact) < 1e-6, stage.name));
  assert.ok(Math.abs(sum((source) => source.topShare) - 100) < 1e-9);
});

test("the example's notes say the sources add up, where rounding shows more, and what the own rates add", () => {
  const split = run(example()).split;
  assert.deepEqual(split.notes, [
    "The sources add up to the plan. At full precision their Lead counts sum to 4,545.4545, the figure the total of 4,546 is rounded up from.",
    "Each source is rounded up on its own, so the shown source counts add up to more than the shown total at Lead (4,547 against 4,546), " +
      "Qualified lead (721 against 720), Meeting (262 against 261), Opportunity (132 against 131) and Closed won (29 against 28). That is rounding, not extra volume.",
    "At the main rates alone the whole target would need a Lead count of 2,526. With each source's own rates the plan needs 4,546, which is 2,020 more.",
  ]);
  assert.deepEqual(split.rounding.map((item) => [item.name, item.sum, item.total, item.over]), [
    ["Lead", 4547, 4546, 1], ["Qualified lead", 721, 720, 1], ["Meeting", 262, 261, 1], ["Opportunity", 132, 131, 1], ["Closed won", 29, 28, 1],
  ]);
  assert.deepEqual(split.main.counts, [2526, 632, 253, 127, 28]);
});

test("sources that all use the main rates say the split changes nothing", () => {
  const state = simple({ sources: [{ name: "A", share: "50" }, { name: "B", share: "50" }] });
  const result = run(state);
  assert.deepEqual(result.split.notes, [
    "The sources add up to the plan. At full precision their Lead counts sum to 800, the figure the total of 800 is rounded up from.",
    "The shown source counts add up to the shown total at every stage.",
    "Every source uses the main rates, so splitting the target does not change the totals.",
  ]);
  assert.deepEqual(result.split.rounding, []);
  assert.deepEqual(counts(result), counts(run(simple())));
});

test("own rates that are better than the main rates say the plan needs fewer", () => {
  const state = simple({ sources: [{ name: "A", share: "100", own: true, rates: ["40", "50", "25"] }] });
  const notes = run(state).split.notes;
  assert.equal(notes[2], "At the main rates alone the whole target would need a Lead count of 800. With each source's own rates the plan needs 400, which is 400 fewer.");
  const same = run(simple({ sources: [{ name: "A", share: "100", own: true, rates: ["20", "50", "25"] }] })).split.notes;
  assert.equal(same[2], "At the main rates alone the whole target would need a Lead count of 800. With each source's own rates the plan needs 800, the same.");
});

test("shares short of 100% are said plainly, and the rest is shown as Unassigned", () => {
  const state = simple({ sources: [{ name: "A", share: "60" }, { name: "B", share: "15" }] });
  const split = run(state).split;
  assert.deepEqual(split.sources.map((source) => source.name), ["A", "B", "Unassigned"]);
  assert.ok(split.notes.includes(
    "The shares add up to 75%, not 100%. The other 25% of the target has no source. It is shown as Unassigned at the main rates, so the totals still cover the whole target."
  ));
  assert.equal(split.sources[2].revenue, 25000);
  assert.equal(split.sources[2].counts[0], 200);
});

test("shares over 100% leave the split out, with no source funnels and no notes", () => {
  const split = run(simple({ sources: [{ name: "A", share: "80" }, { name: "B", share: "30" }] })).split;
  assert.equal(split.active, false);
  assert.deepEqual(split.sources, []);
  assert.deepEqual(split.notes, []);
  assert.equal(split.main, null);
});

test("a source with a missing rate has no rate to a won deal, and the notes say what cannot be added up", () => {
  const state = simple({ sources: [{ name: "A", share: "50" }, { name: "B", share: "50", own: true, rates: ["20", "", "25"] }] });
  const split = run(state).split;
  assert.equal(split.sources[1].overallRate, null);
  assert.equal(split.sources[1].perDeal, null);
  assert.equal(split.sources[1].perWeek, null);
  assert.equal(split.sources[1].topShare, null);
  assert.equal(split.sources[0].topShare, null);
  assert.equal(split.notes[0], "The sources cannot be added up at Lead until the rates named above are filled in.");
  // The stages that can be added up still are.
  assert.deepEqual(split.rounding, []);
  assert.equal(split.notes.length, 1 + 0 + 0);
});

test("a source with no share has a funnel of zeros and takes no part in the sums", () => {
  const state = simple({ sources: [{ name: "A", share: "100" }, { name: "B", share: "0", own: true, rates: ["", "", ""] }] });
  const split = run(state).split;
  assert.equal(split.sources[1].revenue, 0);
  assert.equal(split.sources[1].topShare, 0);
  assert.equal(split.sources[0].topShare, 100);
  assert.equal(split.notes[2], "Every source uses the main rates, so splitting the target does not change the totals.");
});

test("junk in the sources never puts NaN or a missing word in a note or a figure", () => {
  const junk = ["", "0", "-1", "abc", "1e999", "100", "101", "50", "0.0000001", null, undefined, {}, []];
  junk.forEach((a, i) => {
    const b = junk[(i * 5 + 2) % junk.length];
    const result = run(simple({ target: i % 4 === 0 ? a : "100000", sources: [{ name: "A", share: a, own: i % 2 === 0, rates: [a, b, a] }, { name: "", share: b, own: true, rates: [b, "50", "25"] }] }));
    JSON.stringify(result.split, (key, value) => {
      if (typeof value === "number") assert.ok(isFinite(value), key);
      if (typeof value === "string") assert.doesNotMatch(value, /NaN|Infinity|undefined|null/, key);
      return value;
    });
  });
});

// The creation calendar: when each stage has to be created, by calendar month.

const calendarOf = (result) => result.calendar.rows.map((row) => [row.label].concat(row.exact.map((value) => (value === null ? null : Number(value.toFixed(4))))));

// The same sum done the slow way, one closing day at a time: each day of each
// month of the period gets an even share of that month's volume, and the
// stage's part of it is created that stage's days earlier.
function slowCalendar(state) {
  const result = run(state);
  const start = F.parseDate(result.state.start);
  const months = result.period.months;
  const found = new Map();
  result.stages.forEach((stage, index) => {
    if (stage.exact === null) return;
    const back = Math.ceil(stage.daysToClose - 1e-9);
    for (let m = 0; m < months; m++) {
      const opens = F.addMonths(start, m);
      const length = F.addMonths(start, m + 1) - opens;
      const share = months === 1 ? 1 : result.monthly.months[m].share;
      for (let day = opens; day < opens + length; day++) {
        const label = F.formatDate(F.isoDate(day - back)).replace(/ \d+,/, "");
        if (!found.has(label)) found.set(label, result.stages.map(() => 0));
        found.get(label)[index] += (stage.exact * share) / length;
      }
    }
  });
  return found;
}

test("with nothing typed for open pipeline or capacity, both are off and the calendar is the whole plan", () => {
  const result = run(example());
  assert.equal(result.pipeline.active, false);
  assert.equal(result.capacity.active, false);
  assert.equal(result.calendar.afterOpen, false);
  assert.deepEqual(result.calendar.total.counts, counts(result));
});

test("the calendar of a small funnel, checked by hand", () => {
  // 20 deals in a quarter from Jan 1, 2027, split evenly: 6.6667 a month.
  // Opportunity is 80 and sits 30 days before the won deal, so 26.6667 for
  // each month. January's deals close Jan 1 to 31, so their opportunities
  // are created Dec 2 to Jan 1: 30 of 31 days in December. February's are
  // created Jan 2 to 29. March's are created Jan 30 to Mar 1: 2 days in
  // January, 28 in February and 1 in March.
  const result = run(simple());
  const each = 80 / 3;
  const rows = result.calendar.rows;
  const opportunity = Object.fromEntries(rows.map((row) => [row.label, row.exact[2]]));
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
  close(opportunity["Dec 2026"], (each * 30) / 31);
  close(opportunity["Jan 2027"], each / 31 + each + (each * 2) / 31);
  close(opportunity["Feb 2027"], (each * 28) / 31);
  close(opportunity["Mar 2027"], each / 31);
  // Lead sits 51 days back. January's leads are created Nov 11 to Dec 11.
  assert.deepEqual(rows.map((row) => row.label), ["Nov 2026", "Dec 2026", "Jan 2027", "Feb 2027", "Mar 2027"]);
  close(rows[0].exact[0], ((800 / 3) * 20) / 31);
  // The won deals are not moved: a third in each month of the period.
  assert.deepEqual(rows.map((row) => Number(row.exact[3].toFixed(6))), [0, 0, 6.666667, 6.666667, 6.666667]);
  assert.deepEqual(result.calendar.lags, [
    { name: "Lead", days: 51 }, { name: "Meeting", days: 44 }, { name: "Opportunity", days: 30 }, { name: "Closed won", days: 0 },
  ]);
});

for (const [name, changes] of [
  ["the example", {}],
  ["a year with weights", { period: "year", weights: ["1", "0", "3", "", "2", "5", "1", "1", "4", "2", "0", "6"] }],
  ["a start in the middle of a month", { start: "2027-01-31" }],
  ["a leap year February", { start: "2028-02-01", period: "month" }],
  ["one month", { period: "month" }],
  ["a start on the 29th", { start: "2027-10-29", period: "year" }],
]) {
  test(`the calendar agrees with the sum done one day at a time: ${name}`, () => {
    const state = F.normalize(Object.assign(example(), changes));
    const result = run(state);
    const slow = slowCalendar(state);
    assert.equal(result.calendar.show, true);
    assert.equal(result.calendar.merged, false);
    result.calendar.rows.forEach((row) => {
      const expected = slow.get(row.label) || row.exact.map(() => 0);
      row.exact.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-6, `${row.label} ${index}: ${value} is not ${expected[index]}`));
    });
    // No month the slow sum found is missing from the table.
    slow.forEach((unused, label) => assert.ok(result.calendar.rows.some((row) => row.label === label), label));
  });
}

test("every column of the calendar adds up to the stage's exact count", () => {
  for (const state of [example(), simple(), F.normalize(Object.assign(example(), { period: "year", start: "2027-03-15" }))]) {
    const result = run(state);
    result.stages.forEach((stage, index) => {
      const sum = result.calendar.rows.reduce((total, row) => total + row.exact[index], 0);
      assert.ok(Math.abs(sum - stage.exact) < 1e-6 * stage.exact, stage.name);
      assert.equal(result.calendar.total.counts[index], stage.count);
    });
  }
});

test("the won deals in the calendar are the by month table when the period starts on the first", () => {
  const result = run(example());
  const last = result.stages.length - 1;
  const inPeriod = result.calendar.rows.slice(-3);
  assert.deepEqual(inPeriod.map((row) => row.label), result.monthly.months.map((month) => month.label));
  inPeriod.forEach((row, index) => assert.ok(Math.abs(row.exact[last] - result.monthly.months[index].exact[last]) < 1e-9));
  assert.deepEqual(inPeriod.map((row) => row.counts[last]), [6, 9, 14]);
});

test("the example's calendar: the leads all fall before the quarter, since the cycle is longer than it", () => {
  const result = run(example());
  assert.deepEqual(result.calendar.rows.map((row) => [row.label].concat(row.counts)), [
    ["Sep 2026", 118, 0, 0, 0, 0],
    ["Oct 2026", 987, 140, 34, 0, 0],
    ["Nov 2026", 1609, 233, 72, 25, 0],
    ["Dec 2026", 1833, 349, 118, 43, 0],
    ["Jan 2027", 0, 0, 38, 63, 6],
    ["Feb 2027", 0, 0, 0, 0, 9],
    ["Mar 2027", 0, 0, 0, 0, 14],
  ]);
  assert.deepEqual(result.calendar.before.counts, [4546, 720, 223, 68, 0]);
  assert.deepEqual(result.calendar.rows.map((row) => row.note), [
    "Already over, and before the period starts", "Already over, and before the period starts", "Already over, and before the period starts",
    "Before the period starts", "", "", "",
  ]);
  assert.equal(
    result.calendar.note,
    "Each month's deals, by the monthly weights, are taken to close evenly across the days of the month. Each stage is created its days to Closed won earlier: " +
      "Lead 96 days, Qualified lead 91 days, Meeting 81 days and Opportunity 60 days."
  );
  assert.deepEqual(result.calendar.sentences, [
    "To be created in months that end before the period starts on Jan 1, 2027: Lead 4,546, Qualified lead 720, Meeting 223 and Opportunity 68.",
    "In months that are already over: Lead 2,713, Qualified lead 372, Meeting 105 and Opportunity 25. Whatever of that does not exist yet cannot close on plan at the stage lengths given.",
  ]);
});

test("the last month a stage is created in holds its create by date, and the first holds the day its first unit is due", () => {
  const result = run(example());
  result.stages.forEach((stage, index) => {
    const used = result.calendar.rows.filter((row) => row.exact[index] > 0);
    assert.equal(used[used.length - 1].label, F.formatDate(stage.createBy).replace(/ \d+,/, ""), stage.name);
    const firstDay = F.isoDate(F.parseDate("2027-01-01") - stage.daysToClose);
    assert.equal(used[0].label, F.formatDate(firstDay).replace(/ \d+,/, ""), stage.name);
  });
});

test("what is already over follows today, and nothing is over when today is not known", () => {
  const early = run(example(), "2026-08-15").calendar;
  assert.equal(early.past, null);
  assert.equal(early.sentences.length, 1);
  assert.ok(early.rows.every((row) => !row.past));
  const late = run(example(), "2027-06-01").calendar;
  assert.ok(late.rows.every((row) => row.past));
  assert.deepEqual(late.past.counts, [4546, 720, 261, 131, 28]);
  assert.equal(late.rows[6].note, "Already over");
  const unknown = run(example(), "not a date").calendar;
  assert.ok(unknown.rows.every((row) => !row.past));
  // The month today is in is not over yet.
  assert.equal(run(example(), "2026-11-30").calendar.rows[2].past, false);
  assert.equal(run(example(), "2026-12-01").calendar.rows[2].past, true);
});

test("with no days between stages nothing is moved, and the calendar is the flat split", () => {
  const state = example();
  state.stages.forEach((stage) => (stage.days = ""));
  const result = run(state);
  assert.deepEqual(result.calendar.rows.map((row) => row.label), ["Jan 2027", "Feb 2027", "Mar 2027"]);
  result.calendar.rows.forEach((row, index) => {
    row.exact.forEach((value, stage) => assert.ok(Math.abs(value - result.monthly.months[index].exact[stage]) < 1e-9));
  });
  assert.equal(result.calendar.before, null);
  assert.match(result.calendar.note, /No days between stages are set, so nothing is moved earlier\.$/);
});

test("the weights move the calendar: a heavier last month pulls more volume into the months just before it", () => {
  const flat = run(simple()).calendar.rows;
  const late = run(simple({ weights: ["0", "0", "1"] })).calendar.rows;
  // With every deal closing in March, no lead is created before Jan 9.
  assert.deepEqual(late.map((row) => Number(row.exact[0].toFixed(4))), [0, 0, 593.5484, 206.4516, 0]);
  assert.ok(flat[0].exact[0] > 0);
  assert.match(run(simple({ weights: ["0", "0", "1"] })).calendar.note, /^Each month's deals, by the monthly weights,/);
  assert.match(run(simple()).calendar.note, /^Each month's deals, with the months split evenly,/);
  assert.match(run(simple({ period: "month" })).calendar.note, /^The deals are taken to close evenly/);
});

test("part of a day in the cycle is rounded up to a whole day, like the create by date", () => {
  const whole = run(simple()).calendar;
  const part = run(simple({ stages: [{ name: "Lead", rate: "20", days: "6.2" }, { name: "Meeting", rate: "50", days: "14" }, { name: "Opportunity", rate: "25", days: "30" }, { name: "Closed won" }] })).calendar;
  assert.equal(part.lags[0].days, 51);
  assert.deepEqual(calendarOf({ calendar: part }), calendarOf({ calendar: whole }));
});

test("the calendar says what it needs when there is no start date or no deals figure", () => {
  const noStart = run(simple({ start: "" })).calendar;
  assert.equal(noStart.show, false);
  assert.equal(noStart.available, false);
  assert.equal(noStart.note, "Enter the first day of the period to see the creation calendar.");
  assert.deepEqual(noStart.rows, []);
  const noTarget = run(simple({ target: "" })).calendar;
  assert.equal(noTarget.show, false);
  assert.equal(noTarget.note, "The creation calendar needs a revenue target and an average deal size first.");
});

test("a stage whose count cannot be worked out has no figure in the calendar, and the rest still do", () => {
  const state = simple();
  state.stages[0].rate = "";
  const result = run(state);
  result.calendar.rows.forEach((row) => {
    assert.equal(row.exact[0], null);
    assert.equal(row.counts[0], null);
    assert.notEqual(row.exact[1], null);
  });
  assert.equal(result.calendar.total.counts[0], null);
});

test("a cycle of many years is cut to a fixed number of rows, with the earliest months added up in one", () => {
  const state = simple();
  state.stages[0].days = "3650";
  state.stages[1].days = "3650";
  const result = run(state);
  const rows = result.calendar.rows;
  assert.equal(result.calendar.merged, true);
  assert.equal(rows.length, F.MAX_CALENDAR_MONTHS + 1);
  assert.equal(rows[0].merged, true);
  assert.equal(rows[0].label, "Before Apr 2024");
  assert.equal(rows[1].label, "Apr 2024");
  assert.equal(rows[rows.length - 1].label, "Mar 2027");
  // Nothing is lost: the one row holds every lead and every meeting.
  assert.ok(Math.abs(rows[0].exact[0] - 800) < 1e-6);
  assert.ok(Math.abs(rows[0].exact[1] - 160) < 1e-6);
  assert.equal(rows[0].before, true);
  assert.equal(rows[0].past, true);
  // The longest cycle the page accepts is still a short table.
  const most = F.normalize({
    target: "100", deal: "1", period: "year", start: "1900-01-01",
    stages: Array.from({ length: F.MAX_STAGES }, (unused, index) => ({ name: "S" + index, rate: "50", days: String(F.MAX_DAYS) })),
  });
  const far = run(most).calendar;
  assert.equal(far.rows.length, F.MAX_CALENDAR_MONTHS + 1);
  allFinite(far, "calendar");
});

test("junk in every field never puts NaN or a wrong type in the calendar, the open pipeline or the capacity check", () => {
  for (const junk of ["abc", "-5", "1e999", "0", "", "<b>", "0x10", " ", "99999999999999999999", null, undefined, {}, []]) {
    const state = Object.assign(example(), { open: [junk, junk, junk, junk], capacity: { stage: junk, max: junk }, reps: junk });
    const result = run(state);
    allFinite(result.calendar, "calendar");
    allFinite(result.pipeline, "pipeline");
    allFinite(result.capacity, "capacity");
    const other = run(Object.assign(example(), { open: ["5", junk, "5", junk], capacity: { stage: "1", max: junk } }));
    allFinite(other.pipeline, "pipeline");
    allFinite(other.capacity, "capacity");
  }
});

// Open pipeline already in hand.

const withOpen = (open, changes) => simple(Object.assign({ open }, changes || {}));

test("open pipeline is taken off each stage, with later stages carried back, checked by hand", () => {
  // 20 deals at 20%, 50% and 25% need 800 leads, 160 meetings and 80 opportunities.
  const result = run(withOpen(["100", "20", "8"]));
  const pipeline = result.pipeline;
  assert.equal(pipeline.active, true);
  assert.equal(pipeline.usable, true);
  // Opportunity: 80 - 8. Meeting: 160 - 20 - 8 / 50%. Lead: 800 - 100 - 20 / 20% - 8 / 10%.
  assert.deepEqual(pipeline.rows.map((row) => row.still), [520, 124, 72, 20]);
  assert.deepEqual(pipeline.rows.map((row) => Number(row.counted.toFixed(6))), [280, 36, 8, 0]);
  // 100 x 2.5% + 20 x 12.5% + 8 x 25% = 7 deals.
  assert.deepEqual(pipeline.rows.slice(0, 3).map((row) => Number(row.becomes.toFixed(6))), [2.5, 2.5, 2]);
  assert.deepEqual(pipeline.rows.slice(0, 3).map((row) => Number(row.rateToWon.toFixed(6))), [2.5, 12.5, 25]);
  assert.ok(Math.abs(pipeline.covered - 7) < 1e-9);
  assert.ok(Math.abs(pipeline.left - 13) < 1e-9);
  assert.equal(
    pipeline.sentence,
    "Carried forward at the remaining rates, the open pipeline should become 7 Closed won. The plan needs 20, so 13 still have to come from new Lead. That takes a Lead count of 520, not 800."
  );
  assert.deepEqual(pipeline.lines, [
    "Lead: 800 needed - 100 open at this stage - 100 (20 open at Meeting / 20%) - 80 (8 open at Opportunity / 10%) = 520.",
    "Meeting: 160 needed - 20 open at this stage - 16 (8 open at Opportunity / 50%) = 124.",
    "Opportunity: 80 needed - 8 open at this stage = 72.",
  ]);
  // The plan itself is not touched.
  assert.deepEqual(counts(result), [800, 160, 80, 20]);
});

test("the new volume still to create is the funnel worked back from the deals the open pipeline does not cover", () => {
  for (const open of [["100", "20", "8"], ["3", "", "1"], ["", "77.5", ""], ["0.5", "0.5", "0.5"]]) {
    const pipeline = run(withOpen(open)).pipeline;
    const fromLeft = F.chain(pipeline.left, [20, 50, 25])[0];
    assert.ok(Math.abs(pipeline.rows[0].stillExact - fromLeft) < 1e-6, open.join("/"));
  }
});

test("blank open counts leave every other figure exactly as it was", () => {
  const strip = (result) => {
    const copy = JSON.parse(JSON.stringify(result));
    delete copy.state;
    return copy;
  };
  assert.deepEqual(strip(run(withOpen(["", "", ""]))), strip(run(simple())));
  assert.deepEqual(strip(run(Object.assign(example(), { open: ["", "", "", ""], capacity: { stage: "", max: "" } }))), strip(run(example())));
  assert.equal(run(withOpen(["", "", ""])).pipeline.active, false);
});

test("open pipeline that covers the whole plan leaves nothing to create, and never a negative count", () => {
  const pipeline = run(withOpen(["", "", "500"])).pipeline;
  assert.deepEqual(pipeline.rows.map((row) => row.still), [0, 0, 0, 20]);
  assert.equal(pipeline.left, 0);
  assert.match(pipeline.sentence, /so the open pipeline covers all of it and no new Lead has to be created\.$/);
  assert.deepEqual(pipeline.lines, [
    "Lead: 800 needed - 5,000 (500 open at Opportunity / 10%) is below 0, so nothing more has to be created here.",
    "Meeting: 160 needed - 1,000 (500 open at Opportunity / 50%) is below 0, so nothing more has to be created here.",
    "Opportunity: 80 needed - 500 open at this stage is below 0, so nothing more has to be created here.",
  ]);
  // Exactly enough is 0, with no rounding noise.
  assert.deepEqual(run(withOpen(["", "", "80"])).pipeline.rows.map((row) => row.still), [0, 0, 0, 20]);
});

test("open leads do not reduce the later stages, which still have to be created from them", () => {
  const pipeline = run(withOpen(["300", "", ""])).pipeline;
  assert.deepEqual(pipeline.rows.map((row) => row.still), [500, 160, 80, 20]);
  assert.deepEqual(pipeline.lines, ["Lead: 800 needed - 300 open at this stage = 500."]);
});

test("an open count of 0 is a real count that changes nothing, and an odd one is left out and named", () => {
  const zero = run(withOpen(["0", "0", "0"]));
  assert.equal(zero.pipeline.usable, true);
  assert.equal(zero.pipeline.sentence, "Every open count is 0, so nothing is taken off the plan.");
  assert.deepEqual(zero.pipeline.rows.map((row) => row.still), [800, 160, 80, 20]);
  assert.equal(zero.calendar.afterOpen, false);
  for (const bad of ["-5", "abc", "1e3", "99999999999999999999"]) {
    const result = run(withOpen([bad, "20", ""]));
    assert.ok(result.warnings.includes("The open count for Lead is not a number of 0 or more, so it is left out."), bad);
    assert.deepEqual(result.pipeline.rows.map((row) => row.still), [700, 140, 80, 20]);
    const only = run(withOpen([bad, "", ""]));
    assert.equal(only.pipeline.usable, false);
    assert.equal(only.pipeline.note, "No open count can be used yet. See the notes above.");
    assert.deepEqual(only.calendar.total.counts, [800, 160, 80, 20]);
  }
});

test("open pipeline says what it needs when the target or a rate is missing", () => {
  const noTarget = run(withOpen(["5", "", ""], { target: "" })).pipeline;
  assert.equal(noTarget.usable, false);
  assert.equal(noTarget.note, "Open pipeline needs a revenue target and an average deal size first.");
  const state = withOpen(["50", "", "8"]);
  state.stages[0].rate = "";
  const result = run(state);
  assert.equal(result.pipeline.note, "The open count for Lead cannot be carried forward until the rates named above are filled in.");
  assert.equal(result.pipeline.sentence, "");
  assert.equal(result.pipeline.covered, null);
  // The stages that can be worked out still are.
  assert.deepEqual(result.pipeline.rows.map((row) => row.still), [null, 144, 72, 20]);
});

test("with a source's own rates, open pipeline is carried at the plan's blended rate, and the top still works back from the deals left", () => {
  const result = run(Object.assign(example(), { open: ["200", "50", "30", "10"] }));
  const pipeline = result.pipeline;
  assert.equal(pipeline.blended, true);
  assert.deepEqual(pipeline.rows.map((row) => row.still), [3156, 532, 211, 121, 28]);
  assert.equal(Number(pipeline.covered.toFixed(4)), 8.4919);
  // Lead still to create = the plan's lead count x the share of the deals not covered.
  assert.ok(Math.abs(pipeline.rows[0].stillExact - result.stages[0].exact * (pipeline.left / result.dealsExact)) < 1e-6);
  assert.match(pipeline.notes[0], /^A source has its own rates, so the open pipeline is carried at the plan's blended rate for each step/);
  assert.equal(run(withOpen(["5", "", ""])).pipeline.blended, false);
});

test("open pipeline is checked against the days it has left, both ways", () => {
  // Today is Dec 28, 2026 and the quarter ends Mar 31, 2027: 93 days away.
  const late = run(Object.assign(example(), { open: ["200", "50", "30", "10"] })).pipeline.notes;
  assert.equal(late.length, 2);
  assert.equal(
    late[1],
    "Counting the full days from its stage, what is open at Lead (96 days) would close after the period ends on Mar 31, 2027. It is still counted, so take off what you do not expect to close in time."
  );
  const soon = run(withOpen(["", "", "8"], { start: "2027-04-01" })).pipeline.notes;
  assert.deepEqual(soon, [
    "Counting the full days from its stage, what is open at Opportunity (30 days) would close before the period starts on Apr 1, 2027. A deal that closes before the period does not count toward this target, so leave out what you expect to close early.",
  ]);
  assert.deepEqual(run(withOpen(["100", "20", "8"])).pipeline.notes, []);
  assert.deepEqual(run(withOpen(["100", "20", "8"], { start: "" })).pipeline.notes, []);
  assert.deepEqual(run(withOpen(["100", "20", "8"]), "junk").pipeline.notes, []);
});

test("with open pipeline the calendar holds what is still to create, in the same shape as the plan's", () => {
  const plan = run(simple()).calendar;
  const net = run(withOpen(["100", "20", "8"])).calendar;
  assert.equal(net.afterOpen, true);
  assert.deepEqual(net.total.counts, [520, 124, 72, 20]);
  net.rows.forEach((row, index) => {
    [520 / 800, 124 / 160, 72 / 80, 1].forEach((scale, stage) => {
      assert.ok(Math.abs(row.exact[stage] - plan.rows[index].exact[stage] * scale) < 1e-9);
    });
  });
  assert.match(net.note, /The counts are what still has to be created after the open pipeline, taken off every month in the same proportion\.$/);
  assert.doesNotMatch(plan.note, /open pipeline/);
});

// The capacity check.

const withCapacity = (stage, max, changes) => simple(Object.assign({ reps: "2", capacity: { stage, max } }, changes || {}));

test("the capacity check divides a stage by the weeks and the reps, checked by hand", () => {
  // 160 meetings / 13 weeks / 2 reps = 6.1538.
  const capacity = run(withCapacity("1", "5")).capacity;
  assert.equal(capacity.active, true);
  assert.equal(capacity.compared, true);
  assert.equal(capacity.name, "Meeting");
  assert.ok(Math.abs(capacity.perRepWeekExact - 160 / 13 / 2) < 1e-12);
  assert.equal(capacity.perRepWeek, 6.2);
  assert.equal(capacity.perWeek, 12.4);
  assert.equal(capacity.over, true);
  // 6.1538 - 5 = 1.1538, rounded up to one decimal. 160 / 13 / 5 = 2.4615 reps.
  assert.equal(capacity.by, 1.2);
  assert.equal(capacity.repsNeeded, 2.5);
  assert.equal(
    capacity.sentence,
    "The plan needs more than the maximum. Spread over the 13 weeks of the quarter, it needs 6.2 Meeting for each rep each week, which is 1.2 more than the maximum of 5 you typed. " +
      "At 5 a week that volume takes 2.5 reps, and the plan has 2."
  );
  assert.equal(capacity.basis, "160 Meeting / 13 weeks / 2 reps = 6.1538 for each rep each week, shown rounded up as 6.2.");
});

test("a plan inside the maximum says so, and a figure equal to the maximum is not over it", () => {
  const inside = run(withCapacity("1", "7")).capacity;
  assert.equal(inside.over, false);
  assert.equal(inside.by, null);
  assert.equal(inside.sentence, "Spread over the 13 weeks of the quarter, the plan needs 6.2 Meeting for each rep each week, which is within the maximum of 7 you typed.");
  // 80 opportunities / 13 weeks / 2 reps against exactly that figure, and 130 meetings a rep against 5.
  const exact = run(withCapacity("2", String(80 / 13 / 2).slice(0, 8))).capacity;
  assert.equal(exact.over, true);
  const even = run(simple({ target: "650000", deal: "5000", reps: "2", capacity: { stage: "3", max: "5" } })).capacity;
  assert.equal(even.perRepWeekExact, 5);
  assert.equal(even.over, false);
  assert.equal(even.basis, "130 Closed won / 13 weeks / 2 reps = 5 for each rep each week.");
});

test("there is no built-in maximum: with none typed the figure is shown and nothing is judged", () => {
  const capacity = run(withCapacity("1", "")).capacity;
  assert.equal(capacity.compared, true);
  assert.equal(capacity.max, null);
  assert.equal(capacity.over, null);
  assert.equal(capacity.repsNeeded, null);
  assert.equal(capacity.sentence, "Spread over the 13 weeks of the quarter, the plan needs 6.2 Meeting for each rep each week. Type the most one rep can handle in a week to compare.");
  capacity.months.forEach((month) => assert.equal(month.over, null));
  assert.doesNotMatch(capacity.sentence + capacity.monthSentence, /maximum/);
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "funnel.js"), "utf8");
  assert.match(source, /There is no built-in maximum\./);
});

test("the capacity check by calendar month uses the creation calendar and names the months over the maximum", () => {
  const result = run(withCapacity("1", "5"));
  const capacity = result.capacity;
  assert.deepEqual(capacity.months.map((month) => month.label), result.calendar.rows.map((row) => row.label));
  capacity.months.forEach((month, index) => {
    const exact = result.calendar.rows[index].exact[1];
    assert.equal(month.exact, exact);
    assert.ok(Math.abs(month.perRepWeekExact - exact / (52 / 12) / 2) < 1e-12);
    assert.equal(month.over, month.perRepWeekExact > 5);
  });
  // Meetings sit 44 days back, 53.3333 for each month's deals. January's are
  // created Nov 18 to Dec 18 (13 days in November, 18 in December),
  // February's Dec 19 to Jan 15 (13 and 15), March's Jan 16 to Feb 15 (16
  // and 15). So November 22.37, December 55.73, January 56.1, February 25.81.
  // December is 55.73 / 4.3333 weeks / 2 reps = 6.43, which is 1.43 over 5.
  assert.deepEqual(capacity.months.map((month) => [month.label, month.count, month.perRepWeek, month.by]), [
    ["Nov 2026", 23, 2.6, null],
    ["Dec 2026", 56, 6.5, 1.5],
    ["Jan 2027", 57, 6.5, 1.5],
    ["Feb 2027", 26, 3, null],
    ["Mar 2027", 0, 0, null],
  ]);
  assert.equal(capacity.overMonths, 2);
  assert.equal(capacity.months[capacity.peak].label, "Jan 2027");
  assert.equal(
    capacity.monthSentence,
    "By the creation calendar the busiest month is Jan 2027: 57 Meeting, which is 6.5 for each rep each week. 2 of 5 months need more than the maximum of 5: Dec 2026 (by 1.5) and Jan 2027 (by 1.5)."
  );
});

test("a plan inside the maximum on average still says so plainly when a month is over it", () => {
  const capacity = run(withCapacity("1", "6.2")).capacity;
  assert.equal(capacity.over, false);
  assert.equal(capacity.overMonths, 2);
  assert.match(capacity.monthSentence, /The plan needs more than the maximum in some months: 2 of 5 months need more than the maximum of 6\.2: Dec 2026 \(by 0\.3\) and Jan 2027 \(by 0\.3\)\.$/);
  assert.match(run(withCapacity("1", "9")).capacity.monthSentence, /No month needs more than the maximum\.$/);
});

test("the capacity check says what it needs: a stage, the reps, a count", () => {
  const noStage = run(withCapacity("", "5")).capacity;
  assert.equal(noStage.active, true);
  assert.equal(noStage.compared, false);
  assert.equal(noStage.note, "Choose a stage to check its figures for each rep each week.");
  const noReps = run(withCapacity("1", "5", { reps: "" })).capacity;
  assert.equal(noReps.compared, false);
  assert.equal(noReps.note, "Enter the number of reps to see the Meeting figure for each rep each week.");
  const state = withCapacity("0", "5");
  state.stages[0].rate = "";
  assert.equal(run(state).capacity.note, "The capacity check needs a count for Lead first. See what is missing above.");
  assert.equal(run(withCapacity("", "")).capacity.active, false);
  // With no start date there is no calendar, and the average still stands.
  const noStart = run(withCapacity("1", "5", { start: "" })).capacity;
  assert.equal(noStart.compared, true);
  assert.deepEqual(noStart.months, []);
  assert.equal(noStart.monthSentence, "");
});

test("a maximum that is not a number above 0 is named and nothing is compared with it", () => {
  for (const bad of ["0", "-3", "abc", "1e2", "99999999999999999999"]) {
    const result = run(withCapacity("1", bad));
    assert.ok(result.warnings.includes("The most Meeting for each rep each week is not a number above 0, so nothing is compared with it."), bad);
    assert.equal(result.capacity.max, null);
    assert.equal(result.capacity.over, null);
    assert.equal(result.capacity.perRepWeek, 6.2);
  }
});

test("with open pipeline the capacity check uses what is still to create", () => {
  const capacity = run(withCapacity("1", "5", { open: ["100", "20", "8"] })).capacity;
  assert.equal(capacity.afterOpen, true);
  // 124 meetings still to create / 13 / 2 = 4.7692.
  assert.equal(capacity.perRepWeek, 4.8);
  assert.equal(capacity.over, false);
  assert.equal(capacity.basis, "124 Meeting still to create / 13 weeks / 2 reps = 4.7692 for each rep each week, shown rounded up as 4.8.");
});

test("the row that adds up many early months has no weekly figure and is never the busiest", () => {
  const state = withCapacity("0", "5");
  state.stages[0].days = "3650";
  const capacity = run(state).capacity;
  assert.equal(capacity.months[0].perRepWeek, null);
  assert.equal(capacity.months[0].over, null);
  // Every lead is in that one row, so the months listed one by one hold none.
  assert.equal(capacity.peak, null);
  assert.equal(capacity.monthSentence, "");
});

// The new inputs in the set of inputs.

test("the open counts are one for each stage before the last, and the capacity stage must be a stage the funnel has", () => {
  assert.deepEqual(F.normalize(simple()).open, ["", "", ""]);
  assert.deepEqual(F.normalize(simple({ open: ["1", "2", "3", "4", "5"] })).open, ["1", "2", "3"]);
  assert.deepEqual(F.normalize(simple({ open: "junk" })).open, ["", "", ""]);
  assert.deepEqual(F.normalize(simple({ open: [5, null, {}] })).open, ["5", "", ""]);
  assert.deepEqual(F.normalize(simple()).capacity, { stage: "", max: "" });
  assert.deepEqual(F.normalize(simple({ capacity: { stage: "3", max: " 4 " } })).capacity, { stage: "3", max: "4" });
  assert.deepEqual(F.normalize(simple({ capacity: { stage: 2, max: 4 } })).capacity, { stage: "2", max: "4" });
  for (const bad of ["4", "9", "-1", "1.5", "01", "abc", "__proto__", null, {}, []]) {
    assert.equal(F.normalize(simple({ capacity: { stage: bad, max: "" } })).capacity.stage, "", String(bad));
  }
  assert.deepEqual(F.normalize(simple({ capacity: "junk" })).capacity, { stage: "", max: "" });
  assert.deepEqual(F.emptyState(TODAY).open, ["", "", "", ""]);
  assert.deepEqual(example().open, ["", "", "", ""]);
  assert.deepEqual(example().capacity, { stage: "", max: "" });
});

test("adding and removing a stage keeps each open count and the capacity check with its own stage", () => {
  const state = simple({ open: ["100", "20", "8"], capacity: { stage: "2", max: "5" } });
  const added = F.addStage(state);
  assert.deepEqual(added.open, ["100", "20", "8", ""]);
  assert.equal(added.capacity.stage, "2");
  assert.equal(added.stages[2].name, "Opportunity");
  // The won deal moves along with the last stage.
  assert.equal(F.addStage(simple({ capacity: { stage: "3", max: "" } })).capacity.stage, "4");
  const removed = F.removeStage(state, 1);
  assert.deepEqual(removed.open, ["100", "8"]);
  assert.equal(removed.capacity.stage, "1");
  assert.equal(removed.stages[1].name, "Opportunity");
  // Removing the stage that is checked clears the choice and keeps the maximum.
  assert.deepEqual(F.removeStage(state, 2).capacity, { stage: "", max: "5" });
  assert.equal(F.removeStage(state, 3).capacity.stage, "2");
  // Removing the last stage leaves the one before it as the won deal, which has no open count.
  assert.deepEqual(F.removeStage(state, 3).open, ["100", "20"]);
  assert.deepEqual(F.removeStage(state, 0).open, ["20", "8"]);
  assert.equal(F.removeStage(state, 0).capacity.stage, "1");
});
