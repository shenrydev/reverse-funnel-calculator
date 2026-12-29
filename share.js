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
// A link made before m and x existed has neither, and reads as it always did.
// A number is plain digits with an optional decimal part. A name is percent
// encoded. Anything that is not exactly this is ignored whole.
(function (root) {
  "use strict";

  var VERSION = "1";
  // A fragment longer than this is not even looked at.
  var MAX_LENGTH = 4000;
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
  var OPTIONAL = ["c", "w", "m", "x"];

  // A typed number as it goes into the link, or nothing when it is not a
  // plain number. Text is never copied into the link as it is.
  function number(value) {
    var text = typeof value === "number" && isFinite(value) ? String(value) : typeof value === "string" ? value.trim() : "";
    return NUMBER.test(text) ? text : "";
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
    return parts.join("&");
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
    };
  }

  var api = { VERSION: VERSION, MAX_LENGTH: MAX_LENGTH, encode: encode, decode: decode };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RevFunnelShare = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
