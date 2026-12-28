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
