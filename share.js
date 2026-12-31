// Packs the inputs into the part of a link after the "#", and reads them
// back. Browsers never send that part of an address to a server.
// Pure text in, pure data out: no DOM and no network.
//
// The format is a fixed list of keys joined by "&":
//   v=1                 the format version
//   t=500000            revenue target
//   p=quarter           month, quarter or year
//   d=2027-01-01        start date
//   a=18000             average deal size
//   n=4                 reps
//   k=5                 points for the sensitivity table
//   s=Lead:25:5,...     stages, each name:rate:days
//   c=Inbound:50:0:,... sources, each name:share:own:rate/rate/... (optional)
//   w=:///27            what-if, deal:rate/rate/... (optional)
//   m=20/30/50          monthly weights, one for each month of a quarter or
//                       a year (optional, added after the first release)
//   x=40:/60/           cost at the top of the funnel, overall:source/source/...
//                       with one place for each source (optional, added after
//                       the first release)
//   r=1:900/140//25/5   actuals so far, months done:count/count/... with one
//                       place for each stage (optional, added with the
//                       actuals so far)
//   o=200/50/30/10     open pipeline, one place for each stage before the
//                       last (optional, added with the open pipeline)
//   q=2:4               capacity check, the place of the stage counted from
//                       0:the most one rep can handle in a week (optional,
//                       added with the capacity check)
// A link made before m, x, r, o and q existed has none of them, and reads as
// it always did.
// A number is plain digits with an optional decimal part, at most 15 digits
// before the point and 6 after. A name is percent encoded. Anything that is
// not exactly this is ignored whole.
//
// The link holds every value the page works with, or it is not made at all:
// check() names each field that cannot be carried, and the page refuses to
// copy a link while there is one.
(function (root) {
  "use strict";

  var VERSION = "1";
  // A fragment longer than this is not even looked at. It is above the
  // longest link the page itself can make: the most stages and sources, every
  // name at full length in characters that each take 9 in a link, and every
  // number at full length. A test builds that link and reads it back.
  var MAX_LENGTH = 6500;
  var MIN_STAGES = 2;
  var MAX_STAGES = 8;
  var MAX_SOURCES = 4;
  var MAX_NAME = 40;
  var NUMBER = /^(\d{1,15}(\.\d{1,6})?)?$/;
  var NAME = /^[A-Za-z0-9\-_.!~*'()%]{0,480}$/;
  var DATE = /^(\d{4}-\d{2}-\d{2})?$/;
  var PERIOD = /^(month|quarter|year)$/;
  var MONTHS = { month: 1, quarter: 3, year: 12 };
  var REQUIRED = ["v", "t", "p", "d", "a", "n", "k", "s"];
  var OPTIONAL = ["c", "w", "m", "x", "r", "o", "q"];
  var DONE = /^(\d{1,2})?$/;
  var PLACE = /^[0-7]?$/;

  // What a number field can hold that funnel.js reads as a number, without a
  // sign: "12", "12.", "12.5" or ".5".
  var TYPED = /^(\d+\.?\d*|\.\d+)$/;
  var MAX_WHOLE = 15;
  var MAX_DECIMALS = 6;

  // Adds one to a number written as digits.
  function addOne(digits) {
    var out = "";
    var carry = 1;
    for (var i = digits.length - 1; i >= 0; i--) {
      var sum = digits.charCodeAt(i) - 48 + carry;
      carry = sum > 9 ? 1 : 0;
      out = String(sum % 10) + out;
    }
    return carry ? "1" + out : out;
  }

  // A typed number as the link can hold it. `how` says what happened:
  //   "blank"    nothing was typed
  //   "same"     carried with the same value, perhaps written another way,
  //              such as ".5" as "0.5"
  //   "rounded"  carried rounded to 6 decimals
  //   "refused"  cannot be carried: not a plain number, negative, too long
  //              before the point, or so small that rounding would make it 0
  // The work is done on the digits as text, so no precision is lost.
  function carry(value) {
    var text = typeof value === "number" && isFinite(value) ? String(value) : typeof value === "string" ? value.trim() : "";
    if (text === "") return { text: "", how: "blank" };
    if (NUMBER.test(text)) return { text: text, how: "same" };
    if (!TYPED.test(text)) return { text: "", how: "refused" };
    var cut = text.indexOf(".");
    var whole = (cut < 0 ? text : text.slice(0, cut)).replace(/^0+/, "");
    var part = cut < 0 ? "" : text.slice(cut + 1);
    var how = "same";
    if (part.length > MAX_DECIMALS) {
      var dropped = part.slice(MAX_DECIMALS);
      var kept = whole + part.slice(0, MAX_DECIMALS);
      if (/[1-9]/.test(dropped)) {
        how = "rounded";
        if (dropped.charAt(0) >= "5") kept = addOne(kept);
      }
      whole = kept.slice(0, kept.length - MAX_DECIMALS).replace(/^0+/, "");
      part = kept.slice(kept.length - MAX_DECIMALS);
    }
    part = part.replace(/0+$/, "");
    if (whole.length > MAX_WHOLE) return { text: "", how: "refused" };
    // A number above 0 is never rounded down to 0, which would change what it means.
    if (how === "rounded" && whole === "" && part === "") return { text: "", how: "refused" };
    return { text: (whole === "" ? "0" : whole) + (part === "" ? "" : "." + part), how: how };
  }

  // A typed number as it goes into the link, or nothing when it cannot be
  // carried. Text is never copied into the link as it is.
  function number(value) {
    return carry(value).text;
  }

  function cleanName(value) {
    var text = typeof value === "string" ? value : "";
    text = text.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
    if (text.length > MAX_NAME) {
      text = text.slice(0, MAX_NAME);
      var last = text.charCodeAt(text.length - 1);
      if (last >= 0xd800 && last <= 0xdbff) text = text.slice(0, -1);
      text = text.trim();
    }
    return text;
  }

  function name(value) {
    try {
      return encodeURIComponent(cleanName(value));
    } catch (error) {
      // A name with half of a character pair cannot be encoded. It is left out.
      return "";
    }
  }

  function rates(list, steps) {
    var out = [];
    for (var i = 0; i < steps; i++) out.push(number(Array.isArray(list) ? list[i] : ""));
    return out.join("/");
  }

  function period(value) {
    return typeof value === "string" && PERIOD.test(value) ? value : "quarter";
  }

  // How many months of the period are done: 1 to the months in the period, or blank.
  function monthsDone(value, months) {
    var text = typeof value === "number" && isFinite(value) ? String(value) : typeof value === "string" ? value.trim() : "";
    if (!/^\d{1,2}$/.test(text)) return "";
    var count = Number(text);
    return count >= 1 && count <= months ? String(count) : "";
  }

  // The place of a stage that the funnel has, counted from 0, or blank.
  function stagePlace(value, count) {
    var text = typeof value === "number" && isFinite(value) ? String(value) : typeof value === "string" ? value.trim() : "";
    return /^[0-7]$/.test(text) && Number(text) < count ? text : "";
  }

  // `state` is the set of inputs in the shape funnel.js normalize() returns.
  function encode(state) {
    var stages = state.stages;
    var steps = stages.length - 1;
    var parts = [
      "v=" + VERSION,
      "t=" + number(state.target),
      "p=" + period(state.period),
      "d=" + (typeof state.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(state.start) ? state.start : ""),
      "a=" + number(state.deal),
      "n=" + number(state.reps),
      "k=" + number(state.points),
      "s=" + stages.map(function (stage, index) {
        var last = index === steps;
        return name(stage.name) + ":" + (last ? "" : number(stage.rate)) + ":" + (last ? "" : number(stage.days));
      }).join(","),
    ];
    if (state.sources && state.sources.length > 0) {
      parts.push("c=" + state.sources.map(function (source) {
        return name(source.name) + ":" + number(source.share) + ":" + (source.own ? "1" : "0") + ":" + rates(source.rates, steps);
      }).join(","));
    }
    var whatIf = state.whatIf || {};
    var whatIfRates = rates(whatIf.rates, steps);
    if (number(whatIf.deal) !== "" || /\d/.test(whatIfRates)) parts.push("w=" + number(whatIf.deal) + ":" + whatIfRates);
    // The weights and the costs are only written when there is one to carry.
    var months = MONTHS[period(state.period)];
    var weights = rates(state.weights, months);
    if (months > 1 && /\d/.test(weights)) parts.push("m=" + weights);
    var costs = (state.sources || []).map(function (source) {
      return number(source.cost);
    }).join("/");
    if (number(state.cost) !== "" || /\d/.test(costs)) parts.push("x=" + number(state.cost) + ":" + costs);
    // The actuals so far, only when a month is chosen or a count is typed.
    var actuals = state.actuals || {};
    var done = monthsDone(actuals.months, months);
    var counts = rates(actuals.counts, stages.length);
    if (done !== "" || /\d/.test(counts)) parts.push("r=" + done + ":" + counts);
    // The open pipeline, only when a count is typed.
    var open = rates(state.open, steps);
    if (/\d/.test(open)) parts.push("o=" + open);
    // The capacity check, only when a stage is chosen or a maximum is typed.
    var capacity = state.capacity || {};
    var place = stagePlace(capacity.stage, stages.length);
    if (place !== "" || number(capacity.max) !== "") parts.push("q=" + place + ":" + number(capacity.max));
    return parts.join("&");
  }

  // Looks at every field before a link is made. Returns the fields the link
  // cannot carry, and the fields it carries rounded to 6 decimals, each in
  // words, and whether the link would be longer than the reader allows. A
  // link is only copied when `refused` is empty and `tooLong` is false.
  function check(state) {
    var refused = [];
    var rounded = [];
    var stages = state.stages;
    var steps = stages.length - 1;
    function look(value, label) {
      var how = carry(value).how;
      if (how === "refused") refused.push(label);
      else if (how === "rounded") rounded.push(label);
    }
    function lookName(value, label) {
      if (cleanName(value) !== "" && name(value) === "") refused.push(label);
    }
    function stageName(index) {
      return cleanName(stages[index].name) || "Stage " + (index + 1);
    }
    function step(index) {
      return stageName(index) + " to " + stageName(index + 1);
    }
    look(state.target, "the revenue target");
    look(state.deal, "the average deal size");
    look(state.reps, "the number of reps");
    look(state.points, "the sensitivity points");
    stages.forEach(function (stage, index) {
      lookName(stage.name, "the name of stage " + (index + 1));
      if (index === steps) return;
      look(stage.rate, "the " + step(index) + " rate");
      look(stage.days, "the days from " + step(index));
    });
    (state.sources || []).forEach(function (source, index) {
      var label = cleanName(source.name) || "Source " + (index + 1);
      lookName(source.name, "the name of source " + (index + 1));
      look(source.share, label + ": the share");
      for (var i = 0; i < steps; i++) look(Array.isArray(source.rates) ? source.rates[i] : "", label + ": the " + step(i) + " rate");
      look(source.cost, label + ": the cost");
    });
    var whatIf = state.whatIf || {};
    look(whatIf.deal, "the what-if deal size");
    for (var w = 0; w < steps; w++) look(Array.isArray(whatIf.rates) ? whatIf.rates[w] : "", "the what-if " + step(w) + " rate");
    var months = MONTHS[period(state.period)];
    for (var m = 0; m < months && months > 1; m++) look(Array.isArray(state.weights) ? state.weights[m] : "", "the weight for month " + (m + 1));
    look(state.cost, "the cost");
    var actuals = state.actuals || {};
    stages.forEach(function (stage, index) {
      look(Array.isArray(actuals.counts) ? actuals.counts[index] : "", "the " + stageName(index) + " count so far");
    });
    for (var o = 0; o < steps; o++) look(Array.isArray(state.open) ? state.open[o] : "", "the open " + stageName(o) + " count");
    look((state.capacity || {}).max, "the capacity maximum");
    // The "#" in front counts towards the length the reader allows.
    return { refused: refused, rounded: rounded, tooLong: encode(state).length + 1 > MAX_LENGTH };
  }

  function readName(text) {
    if (!NAME.test(text)) return null;
    try {
      return cleanName(decodeURIComponent(text));
    } catch (error) {
      return null;
    }
  }

  function readRates(text, steps) {
    var list = text.split("/");
    if (list.length !== steps) return null;
    for (var i = 0; i < list.length; i++) if (!NUMBER.test(list[i])) return null;
    return list;
  }

  // Returns the inputs, or null when the text is not a well formed set of
  // inputs. A leading "#" is allowed. Every number is checked against a fixed
  // pattern, and every name is cleaned and cut to a fixed length.
  function decode(fragment) {
    if (typeof fragment !== "string" || fragment.length > MAX_LENGTH) return null;
    var text = fragment.charAt(0) === "#" ? fragment.slice(1) : fragment;
    if (text.slice(0, 4) !== "v=" + VERSION + "&") return null;
    var found = Object.create(null);
    var pairs = text.split("&");
    if (pairs.length < REQUIRED.length || pairs.length > REQUIRED.length + OPTIONAL.length) return null;
    for (var i = 0; i < pairs.length; i++) {
      var cut = pairs[i].indexOf("=");
      if (cut !== 1) return null;
      var key = pairs[i].charAt(0);
      if (REQUIRED.indexOf(key) < 0 && OPTIONAL.indexOf(key) < 0) return null;
      if (key in found) return null;
      found[key] = pairs[i].slice(2);
    }
    for (var r = 0; r < REQUIRED.length; r++) if (!(REQUIRED[r] in found)) return null;
    if (found.v !== VERSION || !PERIOD.test(found.p) || !DATE.test(found.d)) return null;
    if (!NUMBER.test(found.t) || !NUMBER.test(found.a) || !NUMBER.test(found.n) || !NUMBER.test(found.k)) return null;

    var items = found.s.split(",");
    if (items.length < MIN_STAGES || items.length > MAX_STAGES) return null;
    var steps = items.length - 1;
    var stages = [];
    for (var s = 0; s < items.length; s++) {
      var fields = items[s].split(":");
      if (fields.length !== 3) return null;
      var stageName = readName(fields[0]);
      if (stageName === null || !NUMBER.test(fields[1]) || !NUMBER.test(fields[2])) return null;
      if (s === steps && (fields[1] !== "" || fields[2] !== "")) return null;
      stages.push({ name: stageName, rate: fields[1], days: fields[2] });
    }

    var sources = [];
    if ("c" in found) {
      var list = found.c.split(",");
      if (list.length < 1 || list.length > MAX_SOURCES) return null;
      for (var c = 0; c < list.length; c++) {
        var parts = list[c].split(":");
        if (parts.length !== 4) return null;
        var sourceName = readName(parts[0]);
        var sourceRates = readRates(parts[3], steps);
        if (sourceName === null || sourceRates === null || !NUMBER.test(parts[1]) || !/^[01]$/.test(parts[2])) return null;
        sources.push({ name: sourceName, share: parts[1], own: parts[2] === "1", rates: sourceRates, cost: "" });
      }
    }

    var whatIf = { deal: "", rates: [] };
    for (var w = 0; w < steps; w++) whatIf.rates.push("");
    if ("w" in found) {
      var halves = found.w.split(":");
      if (halves.length !== 2 || !NUMBER.test(halves[0])) return null;
      var whatIfRates = readRates(halves[1], steps);
      if (whatIfRates === null) return null;
      whatIf = { deal: halves[0], rates: whatIfRates };
    }

    // Monthly weights: exactly one for each month of the period, and none for
    // a period of one month.
    var weights = [];
    var months = MONTHS[found.p];
    for (var m = 0; m < months && months > 1; m++) weights.push("");
    if ("m" in found) {
      if (months === 1) return null;
      weights = readRates(found.m, months);
      if (weights === null) return null;
    }

    // Costs: the overall one, then one place for each source.
    var cost = "";
    if ("x" in found) {
      var sides = found.x.split(":");
      if (sides.length !== 2 || !NUMBER.test(sides[0])) return null;
      cost = sides[0];
      if (sources.length === 0) {
        if (sides[1] !== "") return null;
      } else {
        var costs = readRates(sides[1], sources.length);
        if (costs === null) return null;
        for (var x = 0; x < sources.length; x++) sources[x].cost = costs[x];
      }
    }

    // Actuals so far: the months done, which must fit the period, then one
    // place for each stage.
    var actuals = { months: "", counts: [] };
    for (var a = 0; a < stages.length; a++) actuals.counts.push("");
    if ("r" in found) {
      var pieces = found.r.split(":");
      if (pieces.length !== 2 || !DONE.test(pieces[0])) return null;
      if (pieces[0] !== "" && monthsDone(pieces[0], months) !== pieces[0]) return null;
      var counts = readRates(pieces[1], stages.length);
      if (counts === null) return null;
      actuals = { months: pieces[0], counts: counts };
    }

    // Open pipeline: one place for each stage before the last.
    var open = [];
    for (var o = 0; o < steps; o++) open.push("");
    if ("o" in found) {
      open = readRates(found.o, steps);
      if (open === null) return null;
    }

    // The capacity check: the place of a stage the funnel has, then the maximum.
    var capacity = { stage: "", max: "" };
    if ("q" in found) {
      var ends = found.q.split(":");
      if (ends.length !== 2 || !PLACE.test(ends[0]) || !NUMBER.test(ends[1])) return null;
      if (ends[0] !== "" && Number(ends[0]) >= stages.length) return null;
      capacity = { stage: ends[0], max: ends[1] };
    }

    return {
      target: found.t,
      period: found.p,
      start: found.d,
      deal: found.a,
      reps: found.n,
      points: found.k,
      stages: stages,
      sources: sources,
      whatIf: whatIf,
      weights: weights,
      cost: cost,
      actuals: actuals,
      open: open,
      capacity: capacity,
    };
  }

  var api = { VERSION: VERSION, MAX_LENGTH: MAX_LENGTH, encode: encode, decode: decode, check: check };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RevFunnelShare = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
