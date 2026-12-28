// Tests for the link that carries the inputs, in share.js.
const test = require("node:test");
const assert = require("node:assert/strict");

const Share = require("../share.js");
const F = require("../funnel.js");

const TODAY = "2026-12-28";
const example = () => F.example(TODAY);
const LINK =
  "v=1&t=500000&p=quarter&d=2027-01-01&a=18000&n=4&k=5&s=Lead:25:5,Qualified%20lead:40:10,Meeting:50:21,Opportunity:22:60,Closed%20won::" +
  "&c=Inbound:50:0:///,Outbound:30:1:10/30/50/20,Partner:20:0:///&w=:///27";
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
