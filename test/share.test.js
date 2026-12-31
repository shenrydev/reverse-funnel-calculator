// Tests for the link that carries the inputs, in share.js.
const test = require("node:test");
const assert = require("node:assert/strict");

const Share = require("../share.js");
const F = require("../funnel.js");

const TODAY = "2026-12-28";
const example = () => F.example(TODAY);
// The example's link as it was before monthly weights and costs existed. It
// must keep loading for as long as the format is v=1.
const OLD_LINK =
  "v=1&t=500000&p=quarter&d=2027-01-01&a=18000&n=4&k=5&s=Lead:25:5,Qualified%20lead:40:10,Meeting:50:21,Opportunity:22:60,Closed%20won::" +
  "&c=Inbound:50:0:///,Outbound:30:1:10/30/50/20,Partner:20:0:///&w=:///27";
const LINK = OLD_LINK + "&m=20/30/50&x=40:/60/";
const SMALL = "v=1&t=100&p=month&d=&a=10&n=&k=5&s=A:50:,B::";
const back = (state) => F.normalize(Share.decode(Share.encode(state)));

test("the example becomes one fixed line of text", () => {
  assert.equal(Share.encode(example()), LINK);
});

test("the example survives the round trip", () => {
  assert.deepEqual(back(example()), example());
});

test("a round trip gives the same results", () => {
  const before = F.compute(example(), TODAY);
  const after = F.compute(Share.decode("#" + Share.encode(example())), TODAY);
  assert.deepEqual(after, before);
});

test("the opening page survives the round trip, blanks and all", () => {
  const empty = F.emptyState(TODAY);
  assert.equal(Share.encode(empty), "v=1&t=&p=quarter&d=2027-01-01&a=&n=&k=5&s=Lead::,Qualified%20lead::,Meeting::,Opportunity::,Closed%20won::");
  assert.deepEqual(back(empty), empty);
});

for (const count of [2, 3, 4, 5, 6, 7, 8]) {
  test(`a funnel of ${count} stages survives the round trip`, () => {
    const stages = Array.from({ length: count }, (unused, index) => ({ name: "Stage " + index, rate: String(10 + index), days: String(index) }));
    const state = F.normalize({
      target: "1000", deal: "10", period: "year", start: "2027-06-01", points: "2.5", stages,
      sources: [{ name: "One", share: "100", own: true, rates: stages.slice(1).map((stage, index) => String(index + 1)) }],
      whatIf: { deal: "20", rates: stages.slice(1).map(() => "9") },
    });
    assert.deepEqual(back(state), state);
  });
}

for (const period of ["month", "quarter", "year"]) {
  test(`the period ${period} survives the round trip`, () => {
    const state = F.normalize(Object.assign(example(), { period }));
    assert.equal(back(state).period, period);
  });
}

test("one to four sources survive the round trip, with and without their own rates", () => {
  for (let count = 1; count <= 4; count++) {
    const state = example();
    state.sources = Array.from({ length: count }, (unused, index) => ({
      name: "Source " + index, share: String(10 * (index + 1)), own: index % 2 === 0, rates: ["1", "", "3.5", ""],
    }));
    assert.deepEqual(back(state), F.normalize(state));
  }
});

for (const name of ["R&D: stage, one/two", "A=B&C#D", "50% (est.)", "Étape qualifiée", "商談", "It's a 'lead'", "a:b:c,d,e", "x".repeat(40), "\ud83d\ude00 hot lead"]) {
  test(`the stage name ${JSON.stringify(name.slice(0, 20))} survives the round trip`, () => {
    const state = example();
    state.stages[1].name = name;
    state.sources[0].name = name;
    const encoded = Share.encode(state);
    assert.match(encoded, /^[A-Za-z0-9\-_.!~*'()%:,\/&=]+$/);
    const decoded = Share.decode(encoded);
    assert.equal(decoded.stages[1].name, name);
    assert.equal(decoded.sources[0].name, name);
  });
}

test("a name is cleaned and cut to 40 characters on the way in and on the way out", () => {
  const state = example();
  state.stages[0].name = "  Lead\r\nwith\ta break " + "y".repeat(80);
  const decoded = Share.decode(Share.encode(state));
  assert.equal(decoded.stages[0].name.length, 40);
  assert.ok(decoded.stages[0].name.startsWith("Lead with a break yyy"));
  const long = Share.decode(SMALL.replace("s=A:", "s=" + "z".repeat(200) + ":"));
  assert.equal(long.stages[0].name, "z".repeat(40));
});

test("a name with half of a character pair is left out, not thrown on", () => {
  const state = example();
  state.stages[0].name = "bad\ud83d";
  const decoded = Share.decode(Share.encode(state));
  assert.notEqual(decoded, null);
  assert.equal(decoded.stages[0].name, "");
});

test("a typed value that is not a plain number is written as blank, never as its own text", () => {
  const state = example();
  state.target = "<script>";
  state.deal = "-5";
  state.reps = "1e9";
  state.points = "=1+1";
  state.stages[0].rate = "25%";
  state.stages[0].days = "five";
  state.sources[0].share = "half";
  state.whatIf.deal = "javascript:alert(1)";
  const encoded = Share.encode(state);
  assert.match(encoded, /^v=1&t=&p=quarter&d=2027-01-01&a=&n=&k=&s=Lead::,/);
  assert.match(encoded, /&c=Inbound::0:\/\/\/,/);
  assert.doesNotMatch(encoded, /script|alert|half|five|1e9/);
  assert.notEqual(Share.decode(encoded), null);
});

test("a period or date that is not valid is written as the default or blank", () => {
  const encoded = Share.encode(Object.assign(example(), { period: "<b>", start: "tomorrow" }));
  assert.match(encoded, /&p=quarter&d=&a=/);
});

test("the what-if and the sources are left out of the link when there are none", () => {
  const state = example();
  state.sources = [];
  state.whatIf = { deal: "", rates: ["", "", "", ""] };
  const encoded = Share.encode(state);
  assert.doesNotMatch(encoded, /&c=|&w=/);
  assert.deepEqual(back(state), F.normalize(state));
});

test("a leading # is allowed, since that is how the browser hands it over", () => {
  assert.deepEqual(Share.decode("#" + SMALL), Share.decode(SMALL));
  assert.notEqual(Share.decode(SMALL), null);
});

test("a decoded link holds only short text, true or false, and lists", () => {
  const decoded = Share.decode(LINK);
  JSON.stringify(decoded, (key, value) => {
    assert.ok(["string", "boolean", "object"].includes(typeof value), key);
    if (typeof value === "string") assert.ok(value.length <= 40);
    return value;
  });
});

// Hostile and malformed links. Every one must be ignored whole.
const hostile = [
  ["nothing", ""],
  ["only a #", "#"],
  ["an ordinary anchor", "#results"],
  ["a script tag", "#<script>alert(1)</script>"],
  ["a script tag after the version", "#v=1&t=<script>alert(document.domain)</script>"],
  ["a javascript address", "#javascript:alert(1)"],
  ["a prototype key", "#__proto__[x]=1&constructor[prototype][y]=2"],
  ["a prototype key as a field", SMALL + "&__proto__=1"],
  ["the wrong version", SMALL.replace("v=1", "v=2")],
  ["no version", SMALL.replace("v=1&", "")],
  ["the version in the wrong place", "t=100&v=1&p=month&d=&a=10&n=&k=5&s=A:50:,B::"],
  ["a missing key", SMALL.replace("&k=5", "")],
  ["a key given twice", SMALL + "&t=5"],
  ["an unknown key", SMALL + "&z=5"],
  ["a key of two letters", SMALL.replace("&a=10", "&aa=10")],
  ["a negative target", SMALL.replace("t=100", "t=-100")],
  ["a target in exponent form", SMALL.replace("t=100", "t=1e9")],
  ["a target with 16 digits", SMALL.replace("t=100", "t=" + "9".repeat(16))],
  ["a target with a formula", SMALL.replace("t=100", "t==1+1")],
  ["a period that does not exist", SMALL.replace("p=month", "p=decade")],
  ["a date in the wrong shape", SMALL.replace("d=", "d=01/01/2027")],
  ["one stage", SMALL.replace("s=A:50:,B::", "s=A::")],
  ["nine stages", SMALL.replace("s=A:50:,B::", "s=" + "A:50:,".repeat(8) + "B::")],
  ["a stage with too few parts", SMALL.replace("A:50:", "A:50")],
  ["a stage with too many parts", SMALL.replace("A:50:", "A:50:1:1")],
  ["a rate on the last stage", SMALL.replace("B::", "B:50:")],
  ["a rate that is not a number", SMALL.replace("A:50:", "A:fifty:")],
  ["a name with a raw angle bracket", SMALL.replace("s=A:", "s=<b>:")],
  ["a name with a raw space", SMALL.replace("s=A:", "s=A B:")],
  ["a name with a broken percent code", SMALL.replace("s=A:", "s=%E0%A4%A:")],
  ["a name of 500 encoded characters", SMALL.replace("s=A:", "s=" + "a".repeat(500) + ":")],
  ["five sources", SMALL + "&c=" + "S:10:0:,".repeat(4) + "S:10:0:"],
  ["a source with the wrong number of rates", SMALL + "&c=S:10:1:5/5"],
  ["a source whose tick is not 0 or 1", SMALL + "&c=S:10:2:"],
  ["a source with a share that is not a number", SMALL + "&c=S:ten:0:"],
  ["an empty list of sources", SMALL + "&c="],
  ["a what-if with the wrong number of rates", SMALL + "&w=:5/5/5"],
  ["a what-if with no colon", SMALL + "&w=5"],
  ["a what-if rate that is not a number", SMALL + "&w=:x"],
  ["a megabyte of text", SMALL + "&c=" + "S".repeat(1000000)],
  ["a link just over the length limit", "v=1&" + "t".repeat(Share.MAX_LENGTH)],
];
for (const [name, fragment] of hostile) {
  test(`a link with ${name} is ignored whole`, () => {
    assert.equal(Share.decode(fragment), null);
    assert.equal(Share.decode("#" + fragment.replace(/^#/, "")), null);
  });
}

test("decode refuses anything that is not text", () => {
  [null, undefined, 5, {}, [], true, () => "v=1"].forEach((value) => assert.equal(Share.decode(value), null));
});

test("markup hidden in an encoded name comes back as plain text of at most 40 characters", () => {
  const decoded = Share.decode(SMALL.replace("s=A:", "s=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E:"));
  assert.equal(decoded.stages[0].name, "<img src=x onerror=alert(1)>");
  const result = F.compute(decoded, TODAY);
  assert.equal(result.stages[0].name, "<img src=x onerror=alert(1)>");
});

test("control characters hidden in an encoded name are turned into spaces", () => {
  const decoded = Share.decode(SMALL.replace("s=A:", "s=A%0D%0A%00%09B:"));
  assert.equal(decoded.stages[0].name, "A B");
});

test("the share module touches nothing but text", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "share.js"), "utf8");
  assert.doesNotMatch(source, /\bdocument\b|\bwindow\b|\blocation\b|\bhistory\b|\bnavigator\b/);
});

// Monthly weights (m) and costs (x). Both were added after the first
// release, as optional keys of the same v=1 format.

test("a link made before weights and costs existed still loads, with no weights and no costs", () => {
  const decoded = Share.decode(OLD_LINK);
  assert.notEqual(decoded, null);
  assert.deepEqual(decoded.weights, ["", "", ""]);
  assert.equal(decoded.cost, "");
  assert.deepEqual(decoded.sources.map((source) => source.cost), ["", "", ""]);
  const old = F.compute(decoded, TODAY);
  const now = F.compute(example(), TODAY);
  ["deals", "stages", "split", "sensitivity", "whatIf", "warnings", "problems"].forEach((key) => assert.deepEqual(old[key], now[key], key));
  assert.equal(old.monthly.active, false);
  assert.equal(old.monthly.show, false);
  assert.equal(old.spend.active, false);
});

test("an old link reads into exactly the fields it always held", () => {
  const strip = (state) => {
    const copy = JSON.parse(JSON.stringify(state));
    delete copy.weights;
    delete copy.cost;
    delete copy.actuals;
    delete copy.open;
    delete copy.capacity;
    copy.sources.forEach((source) => delete source.cost);
    return copy;
  };
  assert.deepEqual(strip(Share.decode(SMALL)), {
    target: "100", period: "month", start: "", deal: "10", reps: "", points: "5",
    stages: [{ name: "A", rate: "50", days: "" }, { name: "B", rate: "", days: "" }],
    sources: [],
    whatIf: { deal: "", rates: [""] },
  });
  assert.deepEqual(strip(Share.decode(OLD_LINK)), strip(example()));
  const opening = "v=1&t=&p=quarter&d=2027-01-01&a=&n=&k=5&s=Lead::,Qualified%20lead::,Meeting::,Opportunity::,Closed%20won::";
  assert.deepEqual(F.normalize(Share.decode(opening)), F.emptyState(TODAY));
});

test("an old link written out again is the same text, with nothing added", () => {
  assert.equal(Share.encode(F.normalize(Share.decode(OLD_LINK))), OLD_LINK);
  assert.equal(Share.encode(F.normalize(Share.decode(SMALL))), SMALL);
});

test("weights are written only when there is one, and only for a quarter or a year", () => {
  const state = example();
  state.weights = ["", "", ""];
  assert.doesNotMatch(Share.encode(state), /&m=/);
  state.weights = ["", "0", ""];
  assert.match(Share.encode(state), /&m=\/0\/(&|$)/);
  const month = F.normalize(Object.assign(example(), { period: "month" }));
  assert.doesNotMatch(Share.encode(month), /&m=/);
  // Even a set of inputs that was not made well formed first cannot put weights on a month.
  assert.doesNotMatch(Share.encode(Object.assign(example(), { period: "month" })), /&m=/);
});

test("twelve weights for a year survive the round trip", () => {
  const weights = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11.5", ""];
  const state = F.normalize(Object.assign(example(), { period: "year", weights }));
  assert.match(Share.encode(state), /&m=1\/2\/3\/4\/5\/6\/7\/8\/9\/10\/11\.5\/&/);
  assert.deepEqual(back(state), state);
  assert.deepEqual(back(state).weights, weights);
});

test("costs survive the round trip with no sources, with some, and with only source costs", () => {
  const none = example();
  none.sources = [];
  assert.match(Share.encode(none), /&x=40:$/);
  assert.deepEqual(back(none), F.normalize(none));
  const only = example();
  only.cost = "";
  assert.match(Share.encode(only), /&x=:\/60\/$/);
  assert.deepEqual(back(only), F.normalize(only));
  const all = example();
  all.sources.forEach((source, index) => (source.cost = String(index * 2.5)));
  assert.match(Share.encode(all), /&x=40:0\/2\.5\/5$/);
  assert.deepEqual(back(all), F.normalize(all));
  const one = example();
  one.sources = [one.sources[0]];
  assert.match(Share.encode(one), /&x=40:$/);
  assert.deepEqual(back(one), F.normalize(one));
});

test("the cost key is left out when there is no cost anywhere", () => {
  const state = example();
  state.cost = "";
  state.sources.forEach((source) => (source.cost = ""));
  assert.doesNotMatch(Share.encode(state), /&x=/);
  assert.deepEqual(back(state), F.normalize(state));
});

test("a weight or a cost that is not a plain number is written as blank, never as its own text", () => {
  const state = example();
  state.weights = ["-5", "<b>", "2"];
  state.cost = "=1+1";
  state.sources[0].cost = "javascript:alert(1)";
  state.sources[1].cost = "1e9";
  state.sources[2].cost = "7";
  const encoded = Share.encode(state);
  assert.match(encoded, /&m=\/\/2&x=:\/\/7$/);
  assert.doesNotMatch(encoded, /script|alert|1e9|<|=1\+1/);
  assert.notEqual(Share.decode(encoded), null);
});

test("the two new keys can come in either order, like the other optional keys", () => {
  const a = Share.decode(OLD_LINK + "&m=20/30/50&x=40:/60/");
  const b = Share.decode(OLD_LINK + "&x=40:/60/&m=20/30/50");
  assert.notEqual(a, null);
  assert.deepEqual(a, b);
  assert.deepEqual(F.normalize(a), example());
});

const QUARTER = "v=1&t=100&p=quarter&d=&a=10&n=&k=5&s=A:50:,B::";
const hostileNew = [
  ["weights on a period of one month", SMALL + "&m=1"],
  ["an empty weight list on a period of one month", SMALL + "&m="],
  ["two weights for a quarter", QUARTER + "&m=1/2"],
  ["four weights for a quarter", QUARTER + "&m=1/2/3/4"],
  ["three weights for a year", QUARTER.replace("p=quarter", "p=year") + "&m=1/2/3"],
  ["thirteen weights for a year", QUARTER.replace("p=quarter", "p=year") + "&m=" + "1/".repeat(12) + "1"],
  ["a negative weight", QUARTER + "&m=1/-2/3"],
  ["a weight in exponent form", QUARTER + "&m=1/1e5/3"],
  ["a weight that is text", QUARTER + "&m=1/two/3"],
  ["a weight with markup", QUARTER + "&m=1/<b>/3"],
  ["a weight with 16 digits", QUARTER + "&m=1/" + "9".repeat(16) + "/3"],
  ["weights joined by commas", QUARTER + "&m=1,2,3"],
  ["weights given twice", QUARTER + "&m=1/2/3&m=1/2/3"],
  ["a cost with no colon", QUARTER + "&x=40"],
  ["a cost with two colons", QUARTER + "&x=40::"],
  ["a negative cost", QUARTER + "&x=-40:"],
  ["a cost that is text", QUARTER + "&x=forty:"],
  ["a cost that is a formula", QUARTER + "&x==1+1:"],
  ["a cost with markup", QUARTER + "&x=<script>alert(1)</script>:"],
  ["a source cost when there are no sources", QUARTER + "&x=40:5"],
  ["source cost places when there are no sources", QUARTER + "&x=40:/"],
  ["too few source costs", QUARTER + "&c=S:50:0:,T:50:0:&x=40:5"],
  ["too many source costs", QUARTER + "&c=S:50:0:,T:50:0:&x=40:5/6/7"],
  ["a source cost that is text", QUARTER + "&c=S:50:0:,T:50:0:&x=40:5/six"],
  ["a negative source cost", QUARTER + "&c=S:50:0:,T:50:0:&x=40:5/-6"],
  ["a cost given twice", QUARTER + "&x=40:&x=41:"],
  ["a prototype key next to the new keys", QUARTER + "&m=1/2/3&x=40:&__proto__=1"],
  ["a fifth optional key", QUARTER + "&c=S:50:0:&w=:&m=1/2/3&x=40:&y=1"],
  ["a megabyte of weights", QUARTER + "&m=" + "1/".repeat(500000) + "1"],
];
for (const [name, fragment] of hostileNew) {
  test(`a link with ${name} is ignored whole`, () => {
    assert.equal(Share.decode(fragment), null);
    assert.equal(Share.decode("#" + fragment), null);
  });
}

test("the well formed versions of those links are read", () => {
  assert.deepEqual(Share.decode(QUARTER + "&m=1/2/3").weights, ["1", "2", "3"]);
  assert.deepEqual(Share.decode(QUARTER + "&m=//").weights, ["", "", ""]);
  assert.equal(Share.decode(QUARTER + "&x=40:").cost, "40");
  assert.equal(Share.decode(QUARTER + "&x=:").cost, "");
  assert.equal(Share.decode(SMALL + "&x=0.5:").cost, "0.5");
  assert.deepEqual(Share.decode(QUARTER + "&c=S:50:0:,T:50:0:&x=:5/").sources.map((source) => source.cost), ["5", ""]);
  // The costs are read whichever side of the sources they come on.
  assert.deepEqual(Share.decode(QUARTER + "&x=:5/&c=S:50:0:,T:50:0:").sources.map((source) => source.cost), ["5", ""]);
});

test("a decoded link with weights and costs holds only short text, true or false, and lists", () => {
  const decoded = Share.decode(LINK);
  assert.deepEqual(Object.keys(decoded).sort(), ["actuals", "capacity", "cost", "deal", "open", "period", "points", "reps", "sources", "stages", "start", "target", "weights", "whatIf"]);
  decoded.weights.concat([decoded.cost]).concat(decoded.sources.map((source) => source.cost)).forEach((value) => {
    assert.equal(typeof value, "string");
    assert.match(value, /^(\d{1,15}(\.\d{1,6})?)?$/);
  });
});

test("the reader knows fifteen keys and no others", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "share.js"), "utf8");
  assert.match(source, /var REQUIRED = \["v", "t", "p", "d", "a", "n", "k", "s"\];/);
  assert.match(source, /var OPTIONAL = \["c", "w", "m", "x", "r", "o", "q"\];/);
  assert.match(source, /var VERSION = "1";/);
});

// What the calculator reads as a number and what the link carries must be the
// same set of values, or the copy must be refused. A link never drops a field
// without saying so.
const withField = (text) => {
  const state = example();
  state.stages[0].rate = text;
  return state;
};

for (const [typed, written] of [
  [".5", "0.5"],
  ["5.", "5"],
  ["0005", "0005"],
  ["33.3333333", "33.333333"],
  ["33.3333335", "33.333334"],
  ["0.9999999", "1"],
  ["99.99999951", "100"],
  ["12.5000000000", "12.5"],
  ["0000000000000000012.5", "12.5"],
  ["999999999999999", "999999999999999"],
]) {
  test(`the typed number ${typed} goes into the link as ${written}`, () => {
    const encoded = Share.encode(withField(typed));
    assert.match(encoded, new RegExp("&s=Lead:" + written.replace(".", "\\.") + ":5,"));
    const decoded = Share.decode(encoded);
    assert.equal(decoded.stages[0].rate, written);
    assert.equal(Share.check(withField(typed)).refused.length, 0);
    // The value is the same to within the rounding to 6 decimals.
    assert.ok(Math.abs(F.toNumber(decoded.stages[0].rate) - F.toNumber(typed)) <= 5e-7);
  });
}

test("a number is only called rounded when its value changed", () => {
  assert.deepEqual(Share.check(withField("33.3333333")).rounded, ["the Lead to Qualified lead rate"]);
  for (const typed of [".5", "5.", "12.5000000000", "0005", "25"]) assert.deepEqual(Share.check(withField(typed)).rounded, [], typed);
});

for (const typed of ["-5", "1e5", "0.0000001", ".00000049", "1234567890123456", "1000000000000000", "999999999999999.9999999", "abc", "1,000", "0x10", "+5", "5 5"]) {
  test(`the typed value ${typed} is refused at copy time, with the field named`, () => {
    const check = Share.check(withField(typed));
    assert.deepEqual(check.refused, ["the Lead to Qualified lead rate"]);
    // The link itself never holds the text as typed.
    assert.match(Share.encode(withField(typed)), /&s=Lead::5,/);
  });
}

test("the example and the opening page have nothing refused and nothing rounded", () => {
  assert.deepEqual(Share.check(example()), { refused: [], rounded: [], tooLong: false });
  assert.deepEqual(Share.check(F.emptyState(TODAY)), { refused: [], rounded: [], tooLong: false });
});

test("every kind of field is looked at, and each is named in words", () => {
  const state = example();
  const bad = "-1";
  state.target = bad;
  state.deal = bad;
  state.reps = bad;
  state.points = bad;
  state.stages[1].rate = bad;
  state.stages[2].days = bad;
  state.sources[0].share = bad;
  state.sources[1].rates[3] = bad;
  state.sources[2].cost = bad;
  state.sources[2].name = "";
  state.whatIf.deal = bad;
  state.whatIf.rates[0] = bad;
  state.weights[2] = bad;
  state.cost = bad;
  state.actuals.counts[4] = bad;
  assert.deepEqual(Share.check(state).refused, [
    "the revenue target",
    "the average deal size",
    "the number of reps",
    "the sensitivity points",
    "the Qualified lead to Meeting rate",
    "the days from Meeting to Opportunity",
    "Inbound: the share",
    "Outbound: the Opportunity to Closed won rate",
    "Source 3: the cost",
    "the what-if deal size",
    "the what-if Lead to Qualified lead rate",
    "the weight for month 3",
    "the cost",
    "the Closed won count so far",
  ]);
});

test("a name the link cannot hold is refused too, not left out without a word", () => {
  const state = example();
  state.stages[0].name = "bad\ud83d";
  state.sources[1].name = "\udc00x";
  assert.deepEqual(Share.check(state).refused, ["the name of stage 1", "the name of source 2"]);
});

// A small fixed random source, so the run is the same every time.
function randomSource(seed) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

// Text that funnel.js toNumber reads as a number, of every shape a field can hold.
function typedNumbers(count) {
  const random = randomSource(20261230);
  const digits = (length) => Array.from({ length }, () => String(Math.floor(random() * 10))).join("");
  const out = [];
  while (out.length < count) {
    const whole = digits(Math.floor(random() * 19));
    const dot = random() < 0.7;
    const part = dot ? digits(Math.floor(random() * 11)) : "";
    const text = (random() < 0.1 ? "-" : "") + whole + (dot ? "." : "") + part;
    if (text.length <= 24 && F.toNumber(text) !== null) out.push(text);
  }
  return out;
}

// Each way a number field reaches the link, as [set, get].
const fieldKinds = [
  ["target", (s, v) => (s.target = v), (d) => d.target],
  ["deal", (s, v) => (s.deal = v), (d) => d.deal],
  ["reps", (s, v) => (s.reps = v), (d) => d.reps],
  ["points", (s, v) => (s.points = v), (d) => d.points],
  ["stage rate", (s, v) => (s.stages[2].rate = v), (d) => d.stages[2].rate],
  ["stage days", (s, v) => (s.stages[3].days = v), (d) => d.stages[3].days],
  ["source share", (s, v) => (s.sources[0].share = v), (d) => d.sources[0].share],
  ["source rate", (s, v) => (s.sources[1].rates[2] = v), (d) => d.sources[1].rates[2]],
  ["source cost", (s, v) => (s.sources[2].cost = v), (d) => d.sources[2].cost],
  ["what-if deal", (s, v) => (s.whatIf.deal = v), (d) => d.whatIf.deal],
  ["what-if rate", (s, v) => (s.whatIf.rates[1] = v), (d) => d.whatIf.rates[1]],
  ["weight", (s, v) => (s.weights[1] = v), (d) => d.weights[1]],
  ["cost", (s, v) => (s.cost = v), (d) => d.cost],
  ["count so far", (s, v) => (s.actuals.counts[2] = v), (d) => d.actuals.counts[2]],
];

test("every number the calculator accepts either makes the round trip or is refused at copy time", () => {
  const samples = typedNumbers(600).concat([".5", "5.", "0.", ".0", "33.3333333", "1000000000000000", "999999999999999.999999", "0.0000004", "0.0000005", "00000000000000000000001", "-0", "-.5"]);
  let carried = 0;
  let refused = 0;
  samples.forEach((typed, index) => {
    const [kind, set, get] = fieldKinds[index % fieldKinds.length];
    // What the page hands over: the typed text after funnel.js has cut it to size.
    const state = example();
    set(state, typed);
    const normal = F.normalize(state);
    const held = get(normal);
    assert.notEqual(F.toNumber(held), null, `${kind} ${typed}`);
    const check = Share.check(normal);
    if (check.refused.length > 0) {
      refused += 1;
      assert.equal(check.refused.length, 1, `${kind} ${typed}`);
      return;
    }
    carried += 1;
    const decoded = Share.decode("#" + Share.encode(normal));
    assert.notEqual(decoded, null, `${kind} ${typed}`);
    const after = get(decoded);
    assert.notEqual(after, "", `${kind} ${typed} was dropped`);
    const was = F.toNumber(held);
    const is = F.toNumber(after);
    if (check.rounded.length === 0) assert.equal(is, was, `${kind} ${typed}`);
    else assert.ok(Math.abs(is - was) <= 5e-7 + Math.abs(was) * 1e-15, `${kind} ${typed}`);
    // Everything else on the page is untouched by the trip.
    set(decoded, held);
    assert.deepEqual(F.normalize(decoded), normal, `${kind} ${typed}`);
    // A value that needed no rounding gives the very same results.
    if (check.rounded.length === 0) {
      set(decoded, after);
      assert.deepEqual(F.compute(decoded, TODAY).stages, F.compute(normal, TODAY).stages, `${kind} ${typed}`);
    }
  });
  // Both outcomes really happen in the sample.
  assert.ok(carried > 100, String(carried));
  assert.ok(refused > 100, String(refused));
});

// The longest link the page can make. A name holds 40 characters, and a
// character of three bytes takes 9 characters in a link. A number holds 15
// digits, a point and 6 decimals.
function longest() {
  const name = "\u5546".repeat(F.MAX_NAME);
  const full = "9".repeat(15) + "." + "9".repeat(6);
  const steps = F.MAX_STAGES - 1;
  return F.normalize({
    target: full, period: "year", start: "2027-01-01", deal: full, reps: full, points: full,
    stages: Array.from({ length: F.MAX_STAGES }, () => ({ name, rate: full, days: full })),
    sources: Array.from({ length: F.MAX_SOURCES }, () => ({ name, share: full, own: true, rates: Array(steps).fill(full), cost: full })),
    whatIf: { deal: full, rates: Array(steps).fill(full) },
    weights: Array(12).fill(full),
    cost: full,
  });
}

test("eight stages and four sources with names of 40 three byte characters make a link that opens", () => {
  const name = "\u5546".repeat(40);
  const state = F.normalize({
    target: "500000", period: "quarter", start: "2027-01-01", deal: "18000", points: "5",
    stages: Array.from({ length: 8 }, (unused, index) => ({ name, rate: index < 7 ? "50" : "", days: "" })),
    sources: Array.from({ length: 4 }, () => ({ name, share: "25", own: false, rates: [] })),
  });
  const encoded = Share.encode(state);
  assert.ok(encoded.length > 4000, String(encoded.length));
  assert.deepEqual(F.normalize(Share.decode("#" + encoded)), state);
  assert.equal(Share.check(state).tooLong, false);
});

test("the longest link the page can make is under the length limit and reads back whole", () => {
  const state = longest();
  const encoded = Share.encode(state);
  assert.ok(encoded.length + 1 <= Share.MAX_LENGTH, String(encoded.length));
  // The limit is the worst case with a little room, not a guess far above it.
  assert.ok(Share.MAX_LENGTH - encoded.length < 500, String(encoded.length));
  assert.deepEqual(F.normalize(Share.decode("#" + encoded)), state);
  assert.deepEqual(Share.check(state), { refused: [], rounded: [], tooLong: false });
  // No name can take more room than these do.
  for (const sample of ["x", "\u00e9", "\u5546", "\ud83d\ude00", "%", " "]) {
    const text = sample.repeat(40).slice(0, 40);
    assert.ok(encodeURIComponent(text).length <= 360, sample);
  }
});

// The actuals so far: an optional key, added after weights and costs.
const ACTUALS_LINK = LINK + "&r=1:800/150/30/20/4";
const withActuals = (months, counts) => Object.assign(example(), { actuals: { months, counts } });

test("the actuals so far travel as one optional key at the end", () => {
  const state = F.normalize(withActuals("1", ["800", "150", "30", "20", "4"]));
  assert.equal(Share.encode(state), ACTUALS_LINK);
  assert.deepEqual(back(state), state);
  assert.deepEqual(F.compute(Share.decode("#" + ACTUALS_LINK), TODAY), F.compute(state, TODAY));
});

test("a link with no actuals has no r key, so the example's link is what it was", () => {
  assert.equal(Share.encode(example()), LINK);
  assert.doesNotMatch(Share.encode(F.emptyState(TODAY)), /&r=/);
  assert.equal(Share.encode(F.normalize(withActuals("", ["", "", "", "", ""]))), LINK);
});

test("months done alone, and counts alone, each make the trip", () => {
  const months = F.normalize(withActuals("2", []));
  assert.match(Share.encode(months), /&r=2:\/\/\/\/$/);
  assert.deepEqual(back(months), months);
  const counts = F.normalize(withActuals("", ["", "", "0", "", "12.5"]));
  assert.match(Share.encode(counts), /&r=:\/\/0\/\/12\.5$/);
  assert.deepEqual(back(counts), counts);
});

for (const count of [2, 5, 8]) {
  test(`actuals for a funnel of ${count} stages survive the round trip, in a month, a quarter and a year`, () => {
    for (const [period, done] of [["month", "1"], ["quarter", "3"], ["year", "12"], ["year", "7"]]) {
      const stages = Array.from({ length: count }, (unused, index) => ({ name: "S" + index, rate: "50", days: "1" }));
      const state = F.normalize({
        target: "1000", deal: "10", period, start: "2027-01-01", points: "5", stages,
        actuals: { months: done, counts: stages.map((stage, index) => String(index * 3)) },
      });
      assert.deepEqual(back(state), state);
      assert.equal(back(state).actuals.months, done);
    }
  });
}

test("a link made before the actuals existed reads with none, and writes out as it was", () => {
  for (const link of [OLD_LINK, LINK, SMALL]) {
    const decoded = Share.decode(link);
    assert.equal(decoded.actuals.months, "");
    assert.deepEqual(decoded.actuals.counts, decoded.stages.map(() => ""));
    assert.equal(Share.encode(F.normalize(decoded)), link);
    assert.equal(F.compute(decoded, TODAY).progress.active, false);
  }
});

test("an old link gives the same results as the same inputs typed in", () => {
  const typed = example();
  delete typed.actuals;
  assert.deepEqual(F.compute(Share.decode(LINK), TODAY), F.compute(typed, TODAY));
  const older = F.normalize(Object.assign(example(), { weights: [], cost: "" }));
  older.sources.forEach((source) => (source.cost = ""));
  assert.deepEqual(F.compute(Share.decode(OLD_LINK), TODAY), F.compute(older, TODAY));
});

const QUARTER_LINK = "v=1&t=100&p=quarter&d=&a=10&n=&k=5&s=A:50:,B::";
for (const [name, fragment] of [
  ["actuals with no colon", QUARTER_LINK + "&r=1"],
  ["actuals with two colons", QUARTER_LINK + "&r=1:5/5:"],
  ["too few counts", QUARTER_LINK + "&r=1:5"],
  ["too many counts", QUARTER_LINK + "&r=1:5/5/5"],
  ["a month that is 0", QUARTER_LINK + "&r=0:5/5"],
  ["a fourth month of a quarter", QUARTER_LINK + "&r=4:5/5"],
  ["a second month of a one month period", SMALL + "&r=2:5/5"],
  ["a thirteenth month of a year", QUARTER_LINK.replace("p=quarter", "p=year") + "&r=13:5/5"],
  ["a month with a leading zero", QUARTER_LINK + "&r=01:5/5"],
  ["a month with a decimal", QUARTER_LINK + "&r=1.5:5/5"],
  ["a month of three digits", QUARTER_LINK + "&r=100:5/5"],
  ["a month that is a word", QUARTER_LINK + "&r=one:5/5"],
  ["a negative count", QUARTER_LINK + "&r=1:-5/5"],
  ["a count in exponent form", QUARTER_LINK + "&r=1:1e5/5"],
  ["a count that is markup", QUARTER_LINK + "&r=1:<img src=x onerror=alert(1)>/5"],
  ["a count that is a formula", QUARTER_LINK + "&r=1:=1+1/5"],
  ["a count of 16 digits", QUARTER_LINK + "&r=1:" + "9".repeat(16) + "/5"],
  ["the actuals given twice", QUARTER_LINK + "&r=1:5/5&r=1:5/5"],
  ["a prototype key next to the actuals", QUARTER_LINK + "&r=1:5/5&__proto__=1"],
]) {
  test(`a link with ${name} is ignored whole`, () => {
    assert.equal(Share.decode(fragment), null);
    assert.equal(Share.decode("#" + fragment), null);
  });
}

test("the well formed versions of those actuals are read", () => {
  assert.deepEqual(Share.decode(QUARTER_LINK + "&r=1:5/5").actuals, { months: "1", counts: ["5", "5"] });
  assert.deepEqual(Share.decode(QUARTER_LINK + "&r=3:/").actuals, { months: "3", counts: ["", ""] });
  assert.deepEqual(Share.decode(QUARTER_LINK + "&r=:0.5/").actuals, { months: "", counts: ["0.5", ""] });
  assert.deepEqual(Share.decode(SMALL + "&r=1:/7").actuals, { months: "1", counts: ["", "7"] });
  // The key is read wherever it comes among the optional ones.
  assert.deepEqual(Share.decode(QUARTER_LINK + "&r=2:1/2&m=1/2/3").actuals, { months: "2", counts: ["1", "2"] });
});

test("months done that do not fit are never written, and odd counts are carried or refused like any number", () => {
  assert.doesNotMatch(Share.encode(withActuals("4", [])), /&r=/);
  assert.doesNotMatch(Share.encode(withActuals("<b>", [])), /&r=|<b>/);
  assert.match(Share.encode(withActuals("1", [".5", "7.", "33.3333333", "", ""])), /&r=1:0\.5\/7\/33\.333333\/\/$/);
  const check = Share.check(F.normalize(withActuals("1", ["-5", "", "33.3333333", "", "1e3"])));
  assert.deepEqual(check.refused, ["the Lead count so far", "the Closed won count so far"]);
  assert.deepEqual(check.rounded, ["the Meeting count so far"]);
});

test("the longest link with actuals in every place is still under the length limit", () => {
  const state = longest();
  const full = "9".repeat(15) + "." + "9".repeat(6);
  state.actuals = { months: "12", counts: Array(F.MAX_STAGES).fill(full) };
  const encoded = Share.encode(F.normalize(state));
  assert.match(encoded, /&r=12:9/);
  assert.ok(encoded.length + 1 <= Share.MAX_LENGTH, String(encoded.length));
  assert.ok(Share.MAX_LENGTH - encoded.length < 300, String(encoded.length));
  assert.deepEqual(F.normalize(Share.decode("#" + encoded)), F.normalize(state));
  assert.equal(Share.check(F.normalize(state)).tooLong, false);
});

// The open pipeline and the capacity check: two optional keys, added last.

const NEW_LINK = LINK + "&o=200/50/30/10&q=2:4";
const withNew = (open, capacity) => Object.assign(example(), { open, capacity });

test("the open pipeline and the capacity check travel as two optional keys at the end", () => {
  const state = F.normalize(withNew(["200", "50", "30", "10"], { stage: "2", max: "4" }));
  assert.equal(Share.encode(state), NEW_LINK);
  assert.deepEqual(back(state), state);
  assert.deepEqual(Share.decode(NEW_LINK).open, ["200", "50", "30", "10"]);
  assert.deepEqual(Share.decode(NEW_LINK).capacity, { stage: "2", max: "4" });
});

test("a link with neither has no o key and no q key, so the example's link is what it was", () => {
  assert.equal(Share.encode(example()), LINK);
  assert.equal(Share.encode(F.normalize(withNew(["", "", "", ""], { stage: "", max: "" }))), LINK);
  assert.doesNotMatch(Share.encode(example()), /&o=|&q=/);
});

test("a link made before the open pipeline and the capacity check existed reads with neither, and writes out as it was", () => {
  for (const link of [OLD_LINK, LINK, ACTUALS_LINK, SMALL]) {
    const decoded = Share.decode(link);
    assert.ok(decoded.open.every((value) => value === ""), link);
    assert.deepEqual(decoded.capacity, { stage: "", max: "" });
    assert.equal(decoded.open.length, decoded.stages.length - 1);
    assert.equal(Share.encode(F.normalize(decoded)), link);
  }
});

test("an old link gives the same figures as before the three features, with every new part off", () => {
  for (const link of [OLD_LINK, LINK, ACTUALS_LINK]) {
    const result = F.compute(F.normalize(Share.decode(link)), TODAY);
    assert.deepEqual(result.stages.map((stage) => stage.count), [4546, 720, 261, 131, 28]);
    assert.deepEqual(result.stages.map((stage) => stage.createBy), ["2026-12-25", "2026-12-30", "2027-01-09", "2027-01-30", "2027-03-31"]);
    assert.equal(result.pipeline.active, false);
    assert.equal(result.capacity.active, false);
    assert.equal(result.calendar.afterOpen, false);
  }
});

test("open counts alone, a stage alone, and a maximum alone each make the trip", () => {
  const onlyOpen = F.normalize(withNew(["", "50", "", ""], {}));
  assert.ok(Share.encode(onlyOpen).endsWith("&o=/50//"));
  assert.deepEqual(back(onlyOpen), onlyOpen);
  const onlyStage = F.normalize(withNew([], { stage: "0", max: "" }));
  assert.ok(Share.encode(onlyStage).endsWith("&q=0:"));
  assert.deepEqual(back(onlyStage), onlyStage);
  const onlyMax = F.normalize(withNew([], { stage: "", max: "7.5" }));
  assert.ok(Share.encode(onlyMax).endsWith("&q=:7.5"));
  assert.deepEqual(back(onlyMax), onlyMax);
  const last = F.normalize(withNew([], { stage: "4", max: "1" }));
  assert.ok(Share.encode(last).endsWith("&q=4:1"));
  assert.deepEqual(back(last), last);
});

test("the two new keys can come in any place among the optional keys", () => {
  const moved = OLD_LINK.replace("&c=", "&q=2:4&o=200/50/30/10&c=") + "&m=20/30/50&x=40:/60/";
  assert.deepEqual(F.normalize(Share.decode(moved)), F.normalize(Share.decode(NEW_LINK)));
});

for (const [name, tail] of [
  ["an open count that is markup", "&o=<img src=x onerror=alert(1)>"],
  ["an open count that is a script address", "&o=javascript:alert(1)"],
  ["a negative open count", "&o=-5"],
  ["an open count in exponent form", "&o=1e5"],
  ["too many open counts", "&o=1/2"],
  ["an open count for the last stage", "&o=1/"],
  ["an open count with too many digits", "&o=1234567890123456"],
  ["two open keys", "&o=1&o=2"],
  ["a capacity stage the funnel does not have", "&q=2:4"],
  ["a capacity stage that is not a place", "&q=x:4"],
  ["a capacity stage with a leading zero", "&q=01:4"],
  ["a negative capacity stage", "&q=-1:4"],
  ["a capacity stage of __proto__", "&q=__proto__:4"],
  ["a maximum that is markup", "&q=1:<script>alert(1)</script>"],
  ["a negative maximum", "&q=1:-4"],
  ["a maximum in exponent form", "&q=1:1e9"],
  ["a capacity key with no separator", "&q=14"],
  ["a capacity key with an extra part", "&q=1:4:5"],
  ["two capacity keys", "&q=1:4&q=0:2"],
  ["an unknown key next to the new ones", "&o=1&z=1"],
]) {
  test(`a link with ${name} is refused whole`, () => {
    assert.equal(Share.decode(QUARTER_LINK + tail), null);
  });
}

test("the well formed versions of those two keys are read", () => {
  assert.deepEqual(Share.decode(QUARTER_LINK + "&o=5").open, ["5"]);
  assert.deepEqual(Share.decode(QUARTER_LINK + "&o=").open, [""]);
  assert.deepEqual(Share.decode(QUARTER_LINK + "&o=0.5").open, ["0.5"]);
  assert.deepEqual(Share.decode(QUARTER_LINK + "&q=1:4").capacity, { stage: "1", max: "4" });
  assert.deepEqual(Share.decode(QUARTER_LINK + "&q=0:").capacity, { stage: "0", max: "" });
  assert.deepEqual(Share.decode(QUARTER_LINK + "&q=:").capacity, { stage: "", max: "" });
});

test("a decoded link with the new keys holds only short text in them", () => {
  const decoded = Share.decode(NEW_LINK);
  decoded.open.concat([decoded.capacity.max]).forEach((value) => {
    assert.equal(typeof value, "string");
    assert.match(value, /^(\d{1,15}(\.\d{1,6})?)?$/);
  });
  assert.match(decoded.capacity.stage, /^[0-7]?$/);
  assert.deepEqual(Object.keys(decoded.capacity).sort(), ["max", "stage"]);
});

test("an open count or a maximum the link cannot hold is never written as its own text, and is named at copy time", () => {
  const state = F.normalize(withNew(["-5", "<b>", "33.3333333", "1e3"], { stage: "9", max: "-4" }));
  const encoded = Share.encode(state);
  assert.ok(encoded.endsWith("&o=//33.333333/"), encoded);
  assert.doesNotMatch(encoded, /&q=|<|-5|1e3/);
  const check = Share.check(state);
  assert.deepEqual(check.refused, ["the open Lead count", "the open Qualified lead count", "the open Opportunity count", "the capacity maximum"]);
  assert.deepEqual(check.rounded, ["the open Meeting count"]);
  assert.deepEqual(Share.check(F.normalize(withNew(["200", "50", "30", "10"], { stage: "2", max: "4" }))), { refused: [], rounded: [], tooLong: false });
});

test("the longest link with open pipeline and a capacity check in every place is still under the length limit", () => {
  const state = longest();
  const full = "9".repeat(15) + "." + "9".repeat(6);
  state.actuals = { months: "12", counts: Array(F.MAX_STAGES).fill(full) };
  state.open = Array(F.MAX_STAGES - 1).fill(full);
  state.capacity = { stage: String(F.MAX_STAGES - 1), max: full };
  const encoded = Share.encode(F.normalize(state));
  assert.match(encoded, /&o=9[^&]*&q=7:9/);
  assert.ok(encoded.length + 1 <= Share.MAX_LENGTH, String(encoded.length));
  assert.deepEqual(F.normalize(Share.decode("#" + encoded)), F.normalize(state));
  assert.equal(Share.check(F.normalize(state)).tooLong, false);
});
