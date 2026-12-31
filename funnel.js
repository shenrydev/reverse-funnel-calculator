// The math of the Reverse Funnel Calculator. Starts from a revenue target and
// works backwards through the funnel. Pure data in, pure data out: no DOM and
// no network. Works in the browser and in Node.
//
// Rounding rule, used everywhere: every figure is worked out at full
// precision. A count is rounded up only when it is shown, and each count is
// rounded up on its own from its exact figure, never from another rounded one.
(function (root) {
  "use strict";

  var MIN_STAGES = 2;
  var MAX_STAGES = 8;
  var MAX_SOURCES = 4;
  // The longest a stage or source name may be.
  var MAX_NAME = 40;
  // The largest amount, and the most days between two stages, that are accepted.
  var MAX_VALUE = 1e15;
  var MAX_DAYS = 3650;
  var DEFAULT_STAGES = ["Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won"];
  var DEFAULT_POINTS = "5";
  var PERIODS = { month: 1, quarter: 3, year: 12 };
  // A year is taken as 52 weeks, so a month is 52 / 12 weeks and a quarter is 13.
  var WEEKS_PER_MONTH = 52 / 12;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DAY = 86400000;
  var UNASSIGNED = "Unassigned";
  // The most calendar months the creation calendar lists one by one. Months
  // earlier than that are added up in one row.
  var MAX_CALENDAR_MONTHS = 36;

  function isBlank(value) {
    return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
  }

  // A plain decimal number, or null. Text such as "1e5", "12abc" or "0x10"
  // is not a number here, and neither is anything that is not finite.
  function toNumber(value) {
    if (typeof value === "number") return isFinite(value) ? value : null;
    if (typeof value !== "string") return null;
    var text = value.trim();
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(text)) return null;
    var number = Number(text);
    return isFinite(number) ? number : null;
  }

  // Rounds a count up to a whole number. Division leaves tiny errors behind,
  // such as 21 / 0.35 giving 60.00000000000001. A figure that close to a whole
  // number is that whole number, so it is not pushed up to the next one.
  function roundUp(value) {
    if (typeof value !== "number" || !isFinite(value)) return null;
    var nearest = Math.round(value);
    if (Math.abs(value - nearest) <= 1e-9 * Math.max(1, Math.abs(value))) return nearest;
    return Math.ceil(value);
  }

  // Rounds a per month, per week or per rep figure up to the next tenth.
  function roundUpTenth(value) {
    if (typeof value !== "number" || !isFinite(value)) return null;
    var tenths = roundUp(value * 10);
    return tenths === null ? null : tenths / 10;
  }

  function group(digits) {
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  // A whole count with thousands separators. Never uses the device's locale,
  // so the same inputs give the same text everywhere.
  function formatCount(value) {
    if (value === null || value === undefined || !isFinite(value)) return "Not available";
    if (Math.abs(value) > MAX_VALUE) return "Too large to show";
    return (value < 0 ? "-" : "") + group(String(Math.abs(Math.round(value))));
  }

  // A figure with up to `places` decimals (2 unless told otherwise), with
  // trailing zeros dropped.
  function formatNumber(value, places) {
    if (value === null || value === undefined || !isFinite(value)) return "Not available";
    if (Math.abs(value) > MAX_VALUE) return "Too large to show";
    var fixed = Math.abs(value).toFixed(places === undefined ? 2 : places);
    var parts = fixed.split(".");
    var decimals = parts[1] ? parts[1].replace(/0+$/, "") : "";
    var text = group(parts[0]) + (decimals ? "." + decimals : "");
    return (value < 0 && Number(fixed) !== 0 ? "-" : "") + text;
  }

  function formatRate(value) {
    return value === null || value === undefined ? "Not set" : formatNumber(value, 4) + "%";
  }

  // Dates are whole days counted from 1970, read from and written as
  // YYYY-MM-DD. Nothing here uses the device's time zone.
  function parseDate(text) {
    if (typeof text !== "string") return null;
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
    if (!match) return null;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    if (year < 1900 || year > 2200) return null;
    var date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return Math.round(date.getTime() / DAY);
  }

  function pad(number) {
    return number < 10 ? "0" + number : String(number);
  }

  function isoDate(day) {
    if (day === null || day === undefined || !isFinite(day)) return null;
    var date = new Date(day * DAY);
    return date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" + pad(date.getUTCDate());
  }

  // "2027-03-31" as "Mar 31, 2027".
  function formatDate(iso) {
    var day = parseDate(iso);
    if (day === null) return "Not available";
    var date = new Date(day * DAY);
    return MONTHS[date.getUTCMonth()] + " " + date.getUTCDate() + ", " + date.getUTCFullYear();
  }

  // The same day of the month, `months` later. A day that does not exist in
  // the new month, such as the 31st, becomes that month's last day.
  function addMonths(day, months) {
    var date = new Date(day * DAY);
    var total = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
    var year = Math.floor(total / 12);
    var month = total - year * 12;
    var last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return Math.round(Date.UTC(year, month, Math.min(date.getUTCDate(), last)) / DAY);
  }

  // The first day of the next calendar month, and of the next calendar quarter.
  function nextMonthStart(todayIso) {
    var day = parseDate(todayIso);
    if (day === null) return "";
    var date = new Date(day * DAY);
    return isoDate(Math.round(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / DAY));
  }

  function nextQuarterStart(todayIso) {
    var day = parseDate(todayIso);
    if (day === null) return "";
    var date = new Date(day * DAY);
    var month = (Math.floor(date.getUTCMonth() / 3) + 1) * 3;
    return isoDate(Math.round(Date.UTC(date.getUTCFullYear(), month, 1) / DAY));
  }

  // A typed name with line breaks and control characters turned into spaces,
  // trimmed and cut to a fixed length without splitting a character in two.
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

  // What was typed in a number field, kept as short text. Never a number yet.
  function cleanField(value) {
    if (typeof value === "number" && isFinite(value)) return String(value);
    return typeof value === "string" ? value.trim().slice(0, 24) : "";
  }

  function fill(list, length, make) {
    var out = [];
    for (var i = 0; i < length; i++) out.push(make(Array.isArray(list) ? list[i] : undefined, i));
    return out;
  }

  // Turns anything into a well formed set of inputs: 2 to 8 stages, at most
  // four sources, every rate list the right length, one weight for each month
  // of a quarter or a year, one count so far for each stage, one open count
  // for each stage before the last, every value short text.
  // Nothing is judged here. Blank and wrong values are reported by compute().
  function normalize(input) {
    var raw = input && typeof input === "object" ? input : {};
    var list = Array.isArray(raw.stages) ? raw.stages.slice(0, MAX_STAGES) : [];
    while (list.length < MIN_STAGES) list.push({ name: DEFAULT_STAGES[list.length === 0 ? 0 : DEFAULT_STAGES.length - 1] });
    var steps = list.length - 1;
    var stages = list.map(function (stage, index) {
      var item = stage && typeof stage === "object" ? stage : {};
      var last = index === steps;
      return { name: cleanName(item.name), rate: last ? "" : cleanField(item.rate), days: last ? "" : cleanField(item.days) };
    });
    var sources = (Array.isArray(raw.sources) ? raw.sources.slice(0, MAX_SOURCES) : []).map(function (source) {
      var item = source && typeof source === "object" ? source : {};
      return {
        name: cleanName(item.name),
        share: cleanField(item.share),
        own: item.own === true,
        rates: fill(item.rates, steps, cleanField),
        cost: cleanField(item.cost),
      };
    });
    var whatIf = raw.whatIf && typeof raw.whatIf === "object" ? raw.whatIf : {};
    var period = Object.prototype.hasOwnProperty.call(PERIODS, raw.period) ? raw.period : "quarter";
    var actuals = raw.actuals && typeof raw.actuals === "object" ? raw.actuals : {};
    var capacity = raw.capacity && typeof raw.capacity === "object" ? raw.capacity : {};
    return {
      target: cleanField(raw.target),
      period: period,
      start: parseDate(raw.start) === null ? "" : raw.start.trim(),
      deal: cleanField(raw.deal),
      reps: cleanField(raw.reps),
      points: cleanField(raw.points),
      stages: stages,
      sources: sources,
      whatIf: { deal: cleanField(whatIf.deal), rates: fill(whatIf.rates, steps, cleanField) },
      // One weight for each month of a quarter or a year. One month has none.
      weights: PERIODS[period] > 1 ? fill(raw.weights, PERIODS[period], cleanField) : [],
      // What one unit at the top of the funnel costs. Optional.
      cost: cleanField(raw.cost),
      // How the period is going so far. Optional. `months` is how many whole
      // months of the period are done, and there is one count for each stage.
      actuals: { months: monthsDone(actuals.months, PERIODS[period]), counts: fill(actuals.counts, stages.length, cleanField) },
      // Pipeline that is open now: one count for each stage before the last.
      // Optional. Blank leaves the plan as it is.
      open: fill(raw.open, steps, cleanField),
      // The capacity check. Optional. `stage` is the place of the stage that
      // is checked, and `max` is the most of it one rep can handle in a week.
      capacity: { stage: stagePlace(capacity.stage, stages.length), max: cleanField(capacity.max) },
    };
  }

  // The place of a stage, counted from 0, as text, or blank.
  function stagePlace(value, count) {
    var text = cleanField(value);
    if (!/^\d$/.test(text)) return "";
    return Number(text) < count ? text : "";
  }

  // How many months of the period are done: a whole number from 1 to the
  // months in the period, as text, or blank.
  function monthsDone(value, months) {
    var text = cleanField(value);
    if (!/^\d{1,2}$/.test(text)) return "";
    var number = Number(text);
    return number >= 1 && number <= months ? String(number) : "";
  }

  // The page as it opens and after "Clear": the five example stage names and
  // no numbers.
  function emptyState(todayIso) {
    return normalize({
      period: "quarter",
      start: nextMonthStart(todayIso),
      points: DEFAULT_POINTS,
      stages: DEFAULT_STAGES.map(function (name) {
        return { name: name };
      }),
    });
  }

  // The built-in example. Every number is made up. It starts at the next
  // calendar quarter, so it does not go stale.
  function example(todayIso) {
    return normalize({
      target: "500000",
      period: "quarter",
      start: nextQuarterStart(todayIso),
      deal: "18000",
      reps: "4",
      points: "5",
      stages: [
        { name: "Lead", rate: "25", days: "5" },
        { name: "Qualified lead", rate: "40", days: "10" },
        { name: "Meeting", rate: "50", days: "21" },
        { name: "Opportunity", rate: "22", days: "60" },
        { name: "Closed won" },
      ],
      sources: [
        { name: "Inbound", share: "50", own: false, rates: [] },
        { name: "Outbound", share: "30", own: true, rates: ["10", "30", "50", "20"], cost: "60" },
        { name: "Partner", share: "20", own: false, rates: [] },
      ],
      whatIf: { deal: "", rates: ["", "", "", "27"] },
      weights: ["20", "30", "50"],
      cost: "40",
    });
  }

  // Adds a stage just before the last one, which stays the stage where the
  // deal is won. Every rate list gets a blank for the new step.
  function addStage(input) {
    var state = normalize(input);
    if (state.stages.length >= MAX_STAGES) return state;
    var at = state.stages.length - 1;
    state.stages.splice(at, 0, { name: "Stage " + (at + 1), rate: "", days: "" });
    state.sources.forEach(function (source) {
      source.rates.splice(at, 0, "");
    });
    state.whatIf.rates.splice(at, 0, "");
    state.actuals.counts.splice(at, 0, "");
    state.open.splice(at, 0, "");
    // The stage that is checked for capacity stays the same stage.
    if (state.capacity.stage !== "" && Number(state.capacity.stage) >= at) state.capacity.stage = String(Number(state.capacity.stage) + 1);
    return normalize(state);
  }

  // Removes a stage, and with it the step that led out of it. Removing the
  // last stage removes the step that led into it.
  function removeStage(input, index) {
    var state = normalize(input);
    var count = state.stages.length;
    if (count <= MIN_STAGES || !(index >= 0 && index < count) || Math.floor(index) !== index) return state;
    var step = Math.min(index, count - 2);
    state.stages.splice(index, 1);
    state.sources.forEach(function (source) {
      source.rates.splice(step, 1);
    });
    state.whatIf.rates.splice(step, 1);
    state.actuals.counts.splice(index, 1);
    // The last stage has no open count. Removing it leaves the stage before
    // it as the won deal, which has none either.
    state.open.splice(Math.min(index, count - 2), 1);
    if (state.capacity.stage !== "") {
      var checked = Number(state.capacity.stage);
      state.capacity.stage = checked === index ? "" : String(checked > index ? checked - 1 : checked);
    }
    return normalize(state);
  }

  function addSource(input) {
    var state = normalize(input);
    if (state.sources.length >= MAX_SOURCES) return state;
    state.sources.push({ name: "Source " + (state.sources.length + 1), share: "", own: false, rates: [], cost: "" });
    return normalize(state);
  }

  function removeSource(input, index) {
    var state = normalize(input);
    if (!(index >= 0 && index < state.sources.length) || Math.floor(index) !== index) return state;
    state.sources.splice(index, 1);
    return state;
  }

  // An amount that must be above zero: the target and the deal size.
  function amountOf(value) {
    if (isBlank(value)) return { value: null, problem: "blank" };
    var number = toNumber(value);
    if (number === null) return { value: null, problem: "not a number" };
    if (number <= 0) return { value: null, problem: "not above 0" };
    if (number > MAX_VALUE) return { value: null, problem: "too large" };
    return { value: number, problem: null };
  }

  // A conversion rate in percent. It must be above 0 and at most 100.
  function rateOf(value) {
    if (isBlank(value)) return { value: null, problem: "is blank" };
    var number = toNumber(value);
    if (number === null) return { value: null, problem: "is not a number" };
    if (number === 0) return { value: null, problem: "is 0%, and at 0% no volume is ever enough" };
    if (number < 0) return { value: null, problem: "is below 0%" };
    if (number > 100) return { value: null, problem: "is over 100%" };
    return { value: number, problem: null };
  }

  // What one unit at the top of the funnel costs. Blank is allowed and so is
  // 0, for volume that costs nothing. Anything else must be a plain number.
  function costOf(value) {
    if (isBlank(value)) return { value: null, blank: true, problem: null };
    var number = toNumber(value);
    if (number === null || number < 0 || number > MAX_VALUE) return { value: null, blank: false, problem: "not a number of 0 or more" };
    return { value: number, blank: false, problem: null };
  }

  // The name of each month of the period. A period that starts on the first
  // of a month names calendar months, such as "Jan 2027". One that starts on
  // another day says where each month starts. With no start date the months
  // are only numbered.
  function monthLabels(start, period) {
    var months = Object.prototype.hasOwnProperty.call(PERIODS, period) ? PERIODS[period] : 0;
    var startDay = parseDate(start);
    var labels = [];
    for (var i = 0; i < months; i++) {
      var label = "Month " + (i + 1);
      if (startDay !== null) {
        var date = new Date(addMonths(startDay, i) * DAY);
        if (new Date(startDay * DAY).getUTCDate() === 1) label = MONTHS[date.getUTCMonth()] + " " + date.getUTCFullYear();
        else label += ", from " + MONTHS[date.getUTCMonth()] + " " + date.getUTCDate() + ", " + date.getUTCFullYear();
      }
      labels.push(label);
    }
    return labels;
  }

  // Works back from the deals needed. exact[last] is the deals, and each
  // stage before it is the next stage divided by the rate between them. A
  // missing rate leaves that stage and every stage before it as null, so
  // nothing is ever divided by zero.
  function chain(deals, rates) {
    var exact = new Array(rates.length + 1);
    exact[rates.length] = typeof deals === "number" && isFinite(deals) ? deals : null;
    for (var i = rates.length - 1; i >= 0; i--) {
      var rate = rates[i];
      var next = exact[i + 1];
      var usable = next !== null && typeof rate === "number" && rate > 0 && rate <= 100;
      var value = usable ? next / (rate / 100) : null;
      exact[i] = value !== null && isFinite(value) ? value : null;
    }
    return exact;
  }

  // Adds up the tracks stage by stage. A track with no share of the target
  // adds nothing and cannot hold the total back.
  function totals(deals, tracks, rateLists) {
    var length = rateLists[0].length + 1;
    var sum = [];
    for (var i = 0; i < length; i++) sum.push(0);
    var each = tracks.map(function (track, index) {
      var exact = chain(deals === null ? null : deals * track.share, rateLists[index]);
      if (track.share > 0) {
        exact.forEach(function (value, stage) {
          sum[stage] = sum[stage] === null || value === null ? null : sum[stage] + value;
        });
      }
      return exact;
    });
    return { each: each, total: sum };
  }

  function plural(count, one, many) {
    return formatNumber(count) + " " + (count === 1 ? one : many);
  }

  function joinNames(names) {
    if (names.length <= 1) return names.join("");
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  function amountProblem(label, problem) {
    if (problem === "blank") return "Enter " + label + ".";
    if (problem === "not a number") return "The " + label.replace(/^an? /, "") + " is not a number.";
    if (problem === "too large") return "The " + label.replace(/^an? /, "") + " is too large to work with.";
    return "The " + label.replace(/^an? /, "") + " must be above 0.";
  }

  // The whole calculation. `input` is the set of inputs as typed, `todayIso`
  // is today's date as YYYY-MM-DD, used only to say when a date has passed.
  function compute(input, todayIso) {
    var state = normalize(input);
    var count = state.stages.length;
    var steps = count - 1;
    var problems = [];
    var warnings = [];
    var names = state.stages.map(function (stage, index) {
      return stage.name || "Stage " + (index + 1);
    });
    var stepName = function (index) {
      return names[index] + " to " + names[index + 1];
    };

    var target = amountOf(state.target);
    var deal = amountOf(state.deal);
    if (target.problem) problems.push(amountProblem("a revenue target", target.problem));
    if (deal.problem) problems.push(amountProblem("an average deal size", deal.problem));
    var dealsExact = target.value !== null && deal.value !== null ? target.value / deal.value : null;
    if (dealsExact !== null && !isFinite(dealsExact)) dealsExact = null;

    var months = PERIODS[state.period];
    var weeks = months * WEEKS_PER_MONTH;
    var startDay = parseDate(state.start);
    var endDay = startDay === null ? null : addMonths(startDay, months) - 1;
    var today = parseDate(todayIso);

    var reps = null;
    if (!isBlank(state.reps)) {
      var repCount = toNumber(state.reps);
      if (repCount === null || repCount <= 0 || repCount > MAX_VALUE) warnings.push("The number of reps is not a number above 0, so the per rep figures are left out.");
      else reps = repCount;
    }

    // The main rates, and who uses them.
    var main = state.stages.slice(0, steps).map(function (stage) {
      return rateOf(stage.rate);
    });
    var tracks = [];
    var shareTotal = 0;
    var splitActive = state.sources.length > 0;
    if (splitActive) {
      state.sources.forEach(function (source, index) {
        var name = source.name || "Source " + (index + 1);
        var share = 0;
        if (isBlank(source.share)) warnings.push(name + ": the share is blank, so it counts as 0%.");
        else {
          var typed = toNumber(source.share);
          if (typed === null || typed < 0 || typed > 100) warnings.push(name + ": the share is not a number from 0 to 100, so it counts as 0%.");
          else share = typed;
        }
        shareTotal += share;
        tracks.push({
          name: name,
          sharePercent: share,
          share: share / 100,
          own: source.own,
          rates: source.own ? source.rates.map(rateOf) : main,
          cost: source.cost,
        });
      });
      if (shareTotal > 100 + 1e-9) {
        problems.push(
          "The source shares add up to " + formatNumber(shareTotal) + "%, which is more than 100%. The split is left out until they add up to 100% or less."
        );
        splitActive = false;
        tracks = [];
      } else if (shareTotal < 100 - 1e-9) {
        var rest = 100 - shareTotal;
        warnings.push(
          "The source shares add up to " + formatNumber(shareTotal) + "%. The other " + formatNumber(rest) +
            "% of the target is worked out at the main rates and shown as " + UNASSIGNED + "."
        );
        tracks.push({ name: UNASSIGNED, sharePercent: rest, share: rest / 100, own: false, rates: main });
      }
    }
    if (!splitActive) tracks = [{ name: "All", sharePercent: 100, share: 1, own: false, rates: main }];

    // What is missing, said once for the main rates and once for each source's own.
    var mainUsed = tracks.some(function (track) {
      return !track.own && track.share > 0;
    });
    function reportRates(prefix, rates) {
      rates.forEach(function (rate, index) {
        if (!rate.problem) return;
        problems.push(
          prefix + "he rate from " + stepName(index) + " " + rate.problem + ". The count for " + names[index] +
            (index > 0 ? " and every stage before it" : "") + " cannot be worked out."
        );
      });
    }
    if (mainUsed) reportRates("T", main);
    tracks.forEach(function (track) {
      if (track.own && track.share > 0) reportRates(track.name + ": t", track.rates);
    });

    var values = function (rates) {
      return rates.map(function (rate) {
        return rate.value;
      });
    };
    var baseLists = tracks.map(function (track) {
      return values(track.rates);
    });
    var base = totals(dealsExact, tracks, baseLists);

    // Days between stages, the cycle, and the latest date for each stage.
    var blankDays = 0;
    var days = state.stages.slice(0, steps).map(function (stage, index) {
      if (isBlank(stage.days)) {
        blankDays += 1;
        return null;
      }
      var number = toNumber(stage.days);
      if (number === null || number < 0 || number > MAX_DAYS) {
        warnings.push("The days from " + stepName(index) + " are not a number from 0 to " + MAX_DAYS + ", so they count as 0.");
        return null;
      }
      return number;
    });
    var toClose = new Array(count);
    toClose[steps] = 0;
    for (var d = steps - 1; d >= 0; d--) toClose[d] = toClose[d + 1] + (days[d] === null ? 0 : days[d]);
    var cycleDays = toClose[0];
    var periodDays = startDay === null ? null : endDay - startDay + 1;

    var stages = names.map(function (name, index) {
      var exact = base.total[index];
      var back = roundUp(toClose[index]);
      var createDay = endDay === null ? null : endDay - back;
      var flag = null;
      if (createDay !== null) {
        var past = today !== null && createDay < today;
        var early = createDay < startDay;
        flag = past && early ? "both" : past ? "past" : early ? "before start" : null;
      }
      return {
        name: name,
        rate: index < steps ? main[index].value : null,
        days: index < steps ? days[index] : null,
        exact: exact,
        count: roundUp(exact),
        perMonth: exact === null ? null : roundUpTenth(exact / months),
        perWeek: exact === null ? null : roundUpTenth(exact / weeks),
        perRep: exact === null || reps === null ? null : roundUpTenth(exact / reps),
        daysToClose: toClose[index],
        createBy: isoDate(createDay),
        flag: flag,
        note:
          flag === "both" ? "Already in the past, and before the period starts"
          : flag === "past" ? "Already in the past"
          : flag === "before start" ? "Before the period starts"
          : "",
      };
    });

    if (startDay === null) warnings.push("Enter a start date to see the create by dates.");
    else {
      if (today !== null && endDay < today) warnings.push("The period ended on " + formatDate(isoDate(endDay)) + ", which is before today.");
      if (cycleDays > periodDays) {
        warnings.push(
          "The full cycle is " + plural(cycleDays, "day", "days") + " and the period is " + plural(periodDays, "day", "days") + " long. " +
            names[0] + " volume created on the first day of the period cannot close inside it."
        );
      }
      var early = stages.filter(function (stage) {
        return stage.flag === "before start" || stage.flag === "both";
      });
      if (early.length > 0) {
        warnings.push(
          "Must exist before the period starts on " + formatDate(state.start) + ": " + joinNames(early.map(function (stage) {
            return stage.name + " (by " + formatDate(stage.createBy) + ")";
          })) + ". Volume created inside the period is too late for these at the stage lengths given."
        );
      }
      var past = stages.filter(function (stage) {
        return stage.flag === "past" || stage.flag === "both";
      });
      if (past.length > 0) {
        warnings.push(
          "Create by date already in the past: " + joinNames(past.map(function (stage) {
            return stage.name + " (" + formatDate(stage.createBy) + ")";
          })) + ". Whatever did not exist by then cannot close inside the period at the stage lengths given."
        );
      }
    }
    if (blankDays > 0 && blankDays < steps) {
      warnings.push(plural(blankDays, "step has", "steps have") + " no days, so " + (blankDays === 1 ? "it counts" : "they count") + " as 0 days in the cycle and the dates.");
    }

    // The split, one column for each source. Each source is a funnel of its
    // own: its share of the revenue, its deals, the rates it uses, and what
    // that asks of the top of the funnel.
    var topTotal = base.total[0];
    var split = {
      active: splitActive,
      sources: !splitActive ? [] : tracks.map(function (track, index) {
        var exact = base.each[index];
        var rates = values(track.rates);
        var overall = rates.reduce(function (product, rate) {
          return product === null || rate === null ? null : (product * rate) / 100;
        }, 100);
        var used = track.share > 0;
        return {
          name: track.name,
          share: track.sharePercent,
          own: track.own,
          rates: rates,
          exact: exact,
          counts: exact.map(roundUp),
          revenue: target.value === null ? null : target.value * track.share,
          dealsExact: exact[steps],
          // The share of the first stage that ends as a won deal, in percent.
          overallRate: overall,
          // How many at the first stage it takes to win one deal.
          perDeal: overall === null ? null : 100 / overall,
          perWeek: exact[0] === null ? null : roundUpTenth(exact[0] / weeks),
          topShare: !used ? 0 : exact[0] === null || topTotal === null || topTotal === 0 ? null : (exact[0] / topTotal) * 100,
        };
      }),
      main: null,
      rounding: [],
      notes: [],
    };
    if (splitActive) {
      // The same target at the main rates alone, with no split.
      var mainExact = chain(dealsExact, values(main));
      split.main = { exact: mainExact, counts: mainExact.map(roundUp) };
      var hasOwn = tracks.some(function (track) {
        return track.own && track.share > 0;
      });
      if (topTotal === null) {
        split.notes.push("The sources cannot be added up at " + names[0] + " until the rates named above are filled in.");
      } else {
        split.notes.push(
          "The sources add up to the plan. At full precision their " + names[0] + " counts sum to " + formatNumber(topTotal, 4) +
            ", the figure the total of " + formatCount(roundUp(topTotal)) + " is rounded up from."
        );
      }
      // Where the rounded source counts do not add up to the rounded total.
      names.forEach(function (name, index) {
        var total = roundUp(base.total[index]);
        if (total === null) return;
        var sum = 0;
        tracks.forEach(function (track, each) {
          if (track.share > 0) sum += roundUp(base.each[each][index]);
        });
        if (sum !== total) split.rounding.push({ stage: index, name: name, sum: sum, total: total, over: sum - total });
      });
      if (split.rounding.length > 0) {
        split.notes.push(
          "Each source is rounded up on its own, so the shown source counts add up to more than the shown total at " +
            joinNames(split.rounding.map(function (item) {
              return item.name + " (" + formatCount(item.sum) + " against " + formatCount(item.total) + ")";
            })) + ". That is rounding, not extra volume."
        );
      } else if (topTotal !== null) split.notes.push("The shown source counts add up to the shown total at every stage.");
      if (shareTotal < 100 - 1e-9) {
        split.notes.push(
          "The shares add up to " + formatNumber(shareTotal) + "%, not 100%. The other " + formatNumber(100 - shareTotal) +
            "% of the target has no source. It is shown as " + UNASSIGNED + " at the main rates, so the totals still cover the whole target."
        );
      }
      if (!hasOwn) split.notes.push("Every source uses the main rates, so splitting the target does not change the totals.");
      else if (topTotal !== null && mainExact[0] !== null) {
        var withOwn = roundUp(topTotal);
        var atMain = roundUp(mainExact[0]);
        var apart = withOwn - atMain;
        split.notes.push(
          "At the main rates alone the whole target would need a " + names[0] + " count of " + formatCount(atMain) + ". With each source's own rates the plan needs " +
            formatCount(withOwn) + (apart === 0 ? ", the same." : ", which is " + formatCount(Math.abs(apart)) + (apart > 0 ? " more." : " fewer."))
        );
      } else if (topTotal !== null) {
        split.notes.push("Fill in every main rate to see what the same target would need with no source rates of its own.");
      }
    }

    // Sensitivity: move one step's rate up or down by a number of points, in
    // every source at once, and see what the top of the funnel becomes.
    var sensitivity = { points: null, rows: [], most: null, sentence: "", note: "" };
    var points = toNumber(state.points);
    var topCount = stages[0].count;
    if (isBlank(state.points)) sensitivity.note = "Enter a number of points to see the sensitivity table.";
    else if (points === null || points <= 0 || points >= 100) sensitivity.note = "The number of points must be above 0 and below 100.";
    else if (topCount === null) sensitivity.note = "The sensitivity table needs a count for " + names[0] + " first.";
    else {
      sensitivity.points = points;
      var moved = function (step, delta) {
        var possible = true;
        var lists = baseLists.map(function (list, index) {
          var copy = list.slice();
          copy[step] = copy[step] + delta;
          if (tracks[index].share > 0 && !(copy[step] > 0 && copy[step] <= 100)) possible = false;
          return copy;
        });
        if (!possible) return null;
        var top = totals(dealsExact, tracks, lists).total[0];
        var shown = roundUp(top);
        return shown === null ? null : { rate: main[step].value === null ? null : main[step].value + delta, exact: top, count: shown, change: shown - topCount };
      };
      var best = null;
      var ownRates = tracks.some(function (track) {
        return track.own && track.share > 0;
      });
      for (var s = 0; s < steps; s++) {
        var row = { step: s, from: names[s], to: names[s + 1], rate: main[s].value, down: moved(s, -points), up: moved(s, points) };
        sensitivity.rows.push(row);
        if (row.up && (best === null || row.up.change < best.up.change)) best = row;
      }
      if (best !== null && best.up.change < 0) {
        sensitivity.most = best.step;
        sensitivity.sentence =
          "The step that matters most is " + best.from + " to " + best.to + ". Raising it by " + plural(points, "point", "points") +
          (ownRates ? " in every source" : "") +
          (best.rate === null ? "" : ", from " + formatRate(best.rate) + " to " + formatRate(best.up.rate) + ",") +
          " cuts the " + names[0] + " count needed from " + formatCount(topCount) + " to " + formatCount(best.up.count) + ", which is " +
          formatCount(-best.up.change) + " fewer.";
      } else sensitivity.sentence = "No step can be raised by " + plural(points, "point", "points") + " without going over 100%.";
    }

    // The what-if: a second set of rates and deal size, side by side.
    var typedWhatIf = !isBlank(state.whatIf.deal) || state.whatIf.rates.some(function (rate) {
      return !isBlank(rate);
    });
    var whatIf = { active: false, deal: null, deals: null, dealsExact: null, rates: [], stages: [], changes: "", sentence: "" };
    var altEach = null;
    if (typedWhatIf) {
      var altDeal = deal.value;
      if (!isBlank(state.whatIf.deal)) {
        var typedDeal = amountOf(state.whatIf.deal);
        if (typedDeal.problem) problems.push("What-if: " + amountProblem("an average deal size", typedDeal.problem).replace(/^Enter an/, "enter an").replace(/^The/, "the"));
        altDeal = typedDeal.value;
      }
      var altMain = main.map(function (rate, index) {
        if (isBlank(state.whatIf.rates[index])) return rate;
        var typed = rateOf(state.whatIf.rates[index]);
        if (typed.problem) problems.push("What-if: the rate from " + stepName(index) + " " + typed.problem + ".");
        return typed;
      });
      var altLists = tracks.map(function (track, index) {
        if (!track.own) return values(altMain);
        // A source with its own rates moves by the same number of points.
        return baseLists[index].map(function (rate, step) {
          var changed = !isBlank(state.whatIf.rates[step]) && altMain[step].value !== null && main[step].value !== null;
          if (!changed || rate === null) return rate;
          var shifted = rate + (altMain[step].value - main[step].value);
          if (shifted > 0 && shifted <= 100) return shifted;
          if (track.share > 0) problems.push("What-if: " + track.name + "'s rate from " + stepName(step) + " would move outside 0% to 100%.");
          return null;
        });
      });
      var altDeals = target.value !== null && altDeal !== null ? target.value / altDeal : null;
      var alt = totals(altDeals, tracks, altLists);
      altEach = alt.each;
      whatIf.active = true;
      whatIf.deal = altDeal;
      whatIf.dealsExact = altDeals;
      whatIf.deals = roundUp(altDeals);
      whatIf.rates = values(altMain);
      whatIf.stages = names.map(function (name, index) {
        var shown = roundUp(alt.total[index]);
        var before = stages[index].count;
        return { name: name, base: before, exact: alt.total[index], count: shown, change: shown === null || before === null ? null : shown - before };
      });
      var changed = [];
      if (!isBlank(state.whatIf.deal) && altDeal !== null) {
        changed.push("average deal size " + (deal.value === null ? "not set" : formatNumber(deal.value)) + " to " + formatNumber(altDeal));
      }
      altMain.forEach(function (rate, index) {
        if (!isBlank(state.whatIf.rates[index]) && rate.value !== null) {
          changed.push(stepName(index) + " rate " + formatRate(main[index].value).replace("Not set", "not set") + " to " + formatRate(rate.value));
        }
      });
      whatIf.changes = changed.length > 0 ? "Changed in the what-if: " + changed.join("; ") + "." : "";
      var first = whatIf.stages[0];
      if (first.change === null) whatIf.sentence = "The what-if cannot be compared at " + names[0] + " until the missing figures above are filled in.";
      else if (first.change === 0) whatIf.sentence = "The what-if needs the same " + names[0] + " count as the base: " + formatCount(first.count) + ".";
      else {
        whatIf.sentence =
          "The what-if needs a " + names[0] + " count of " + formatCount(first.count) + ", which is " + formatCount(Math.abs(first.change)) +
          (first.change < 0 ? " fewer" : " more") + " than the base of " + formatCount(first.base) + ".";
      }
    }

    // Monthly weights, for a quarter or a year. Each month's share is its
    // weight divided by the sum of the weights. No weights at all is an even
    // split. Every stage is split by the same shares, from its exact count.
    var monthly = { available: months > 1, active: false, even: true, sum: null, note: "", months: [] };
    if (months > 1) {
      var labels = monthLabels(state.start, state.period);
      var blankMonths = [];
      var badMonths = [];
      var weightSum = 0;
      var typedWeights = state.weights.map(function (weight, index) {
        if (isBlank(weight)) {
          blankMonths.push(labels[index]);
          return null;
        }
        var number = toNumber(weight);
        if (number === null || number < 0 || number > MAX_VALUE) {
          badMonths.push(labels[index]);
          return null;
        }
        weightSum += number;
        return number;
      });
      monthly.active = blankMonths.length < months;
      var usable = monthly.active && weightSum > 0;
      if (monthly.active) {
        if (badMonths.length > 0) {
          warnings.push(
            "The weight for " + joinNames(badMonths) + " is not a number of 0 or more, so " + (badMonths.length === 1 ? "it counts" : "they count") + " as 0."
          );
        }
        if (!usable) {
          warnings.push("Every monthly weight is 0, so there is nothing to split by and the months are split evenly.");
          monthly.note = "Every weight is 0, so each of the " + months + " months gets an even share.";
        } else {
          if (blankMonths.length > 0) {
            warnings.push(
              joinNames(blankMonths) + (blankMonths.length === 1 ? " has" : " have") + " no weight, so " + (blankMonths.length === 1 ? "it counts" : "they count") +
                " as 0 and " + (blankMonths.length === 1 ? "gets" : "get") + " none of the volume. Leave every month blank for an even split."
            );
          }
          monthly.sum = weightSum;
          monthly.note = "The weights add up to " + formatNumber(weightSum, 6) + ". Each month's share is its weight divided by " + formatNumber(weightSum, 6) + ".";
        }
      } else monthly.note = "No weights are set, so each of the " + months + " months gets an even share.";
      monthly.even = !usable;
      monthly.months = labels.map(function (label, index) {
        var share = usable ? (typedWeights[index] === null ? 0 : typedWeights[index] / weightSum) : 1 / months;
        var exact = base.total.map(function (value) {
          return value === null ? null : value * share;
        });
        return { label: label, weight: usable ? (typedWeights[index] === null ? 0 : typedWeights[index]) : null, share: share, percent: share * 100, exact: exact, counts: exact.map(roundUp), spend: null };
      });
    }

    // Spend: the exact count at the top of the funnel times what one of them
    // costs. A source uses its own cost when it has one and the overall cost
    // when it does not. This is arithmetic from the cost typed in.
    var overallCost = costOf(state.cost);
    var spend = { active: false, unit: names[0], cost: overallCost.value, total: null, perDeal: null, sources: [], whatIf: null, sentence: "", note: "" };
    spend.active = !overallCost.blank || (splitActive && state.sources.some(function (source) {
      return !isBlank(source.cost);
    }));
    if (spend.active) {
      if (overallCost.problem) warnings.push("The cost for each " + names[0] + " is " + overallCost.problem + ", so it is left out.");
      var noCost = [];
      var spendTotal = 0;
      var altTotal = altEach === null ? null : 0;
      var money = function (count, cost) {
        if (count === null || cost === null) return null;
        var amount = count * cost;
        return isFinite(amount) ? amount : null;
      };
      spend.sources = tracks.map(function (track, index) {
        var own = costOf(track.cost);
        var cost = overallCost.value;
        if (own.problem) {
          warnings.push(
            track.name + ": the cost for each " + names[0] + " is " + own.problem + ", so " + (cost === null ? "it is left out." : "the overall cost is used.")
          );
        } else if (!own.blank) cost = own.value;
        var exact = base.each[index][0];
        var amount = track.share > 0 ? money(exact, cost) : 0;
        if (track.share > 0) {
          if (cost === null) noCost.push(track.name);
          spendTotal = spendTotal === null || amount === null ? null : spendTotal + amount;
          if (altTotal !== null) {
            var other = money(altEach[index][0], cost);
            altTotal = other === null ? null : altTotal + other;
          }
        }
        return { name: track.name, share: track.sharePercent, cost: cost, own: !own.blank && !own.problem, exact: exact, count: roundUp(exact), spend: amount };
      });
      if (noCost.length > 0) {
        spend.note = splitActive
          ? "The spend cannot be worked out: " + joinNames(noCost) + (noCost.length === 1 ? " has" : " have") + " no cost for each " + names[0] +
            ". Enter an overall cost, or a cost for every source."
          : "The spend cannot be worked out until the cost for each " + names[0] + " is a number of 0 or more.";
      } else if (spendTotal === null) spend.note = "The spend needs a count for " + names[0] + " first. See what is missing above.";
      else {
        spend.total = spendTotal;
        spend.perDeal = spendTotal / dealsExact;
        monthly.months.forEach(function (month) {
          month.spend = spendTotal * month.share;
        });
        spend.sentence =
          "At the cost you typed, the plan implies a spend of " + formatNumber(spendTotal) + " for the " + state.period + ". That is " +
          formatNumber(spend.perDeal) + " for each deal: " + formatNumber(spendTotal) + " / " + formatNumber(dealsExact, 4) + " deals.";
        if (whatIf.active && altTotal !== null && whatIf.dealsExact !== null) {
          var gap = altTotal - spendTotal;
          spend.whatIf = { total: altTotal, change: gap, perDeal: altTotal / whatIf.dealsExact };
          spend.whatIf.sentence =
            "In the what-if the spend is " + formatNumber(altTotal) +
            (Math.abs(gap) < 0.005 ? ", the same as the base." : ", which is " + formatNumber(Math.abs(gap)) + (gap < 0 ? " less" : " more") + " than the base.") +
            " That is " + formatNumber(spend.whatIf.perDeal) + " for each deal.";
        }
      }
    }
    // The by month table is worth showing once there are weights or a spend to split.
    monthly.show = monthly.available && (monthly.active || spend.total !== null);

    // Open pipeline already in hand. Optional: with no open count typed,
    // nothing here is active and nothing else changes. An open count at a
    // stage has already been created there, and one at a later stage has
    // already passed this one, so both are taken off what this stage still
    // has to create. A later stage's count is carried back at the plan's own
    // rate between the two stages: the later stage's count needed divided by
    // this stage's. That is the main rates multiplied together, or the blend
    // of the sources' rates when a source has its own.
    var pipeline = { active: false, usable: false, blended: false, last: names[steps], rows: [], covered: null, left: null, sentence: "", note: "", notes: [], lines: [] };
    var openCounts = state.open.map(function (value, index) {
      if (isBlank(value)) return null;
      var number = toNumber(value);
      if (number === null || number < 0 || number > MAX_VALUE) {
        warnings.push("The open count for " + names[index] + " is not a number of 0 or more, so it is left out.");
        return null;
      }
      return number;
    });
    pipeline.active = state.open.some(function (value) {
      return !isBlank(value);
    });
    // What still has to be created at each stage. With no open pipeline it is the plan.
    var toCreate = base.total.slice();
    if (pipeline.active) {
      var anyOpen = openCounts.some(function (value) {
        return value !== null;
      });
      if (!anyOpen) pipeline.note = "No open count can be used yet. See the notes above.";
      else if (dealsExact === null) pipeline.note = "Open pipeline needs a revenue target and an average deal size first.";
      else {
        pipeline.usable = true;
        pipeline.blended = tracks.some(function (track) {
          return track.own && track.share > 0;
        });
        var covered = 0;
        pipeline.rows = names.map(function (name, index) {
          var plan = base.total[index];
          var open = index < steps ? openCounts[index] : null;
          var rateToWon = index < steps && plan !== null && plan > 0 ? (dealsExact / plan) * 100 : null;
          var becomes = open === null || rateToWon === null ? null : (open * rateToWon) / 100;
          if (open !== null && open > 0) covered = covered === null || becomes === null ? null : covered + becomes;
          var terms = [];
          var counted = plan === null ? null : 0;
          for (var later = index; later < steps && plan !== null; later++) {
            if (openCounts[later] === null || openCounts[later] === 0) continue;
            // Stages after one with a count are never without one of their own.
            var between = (base.total[later] / plan) * 100;
            var worth = later === index ? openCounts[later] : openCounts[later] / (between / 100);
            terms.push({ stage: later, name: names[later], open: openCounts[later], rate: later === index ? null : between, counted: worth });
            counted += worth;
          }
          var stillExact = plan === null ? null : Math.max(0, plan - counted);
          if (stillExact !== null && stillExact <= 1e-9 * Math.max(1, plan)) stillExact = 0;
          toCreate[index] = stillExact;
          var line = "";
          if (plan !== null && terms.length > 0) {
            line = name + ": " + formatNumber(plan) + " needed" + terms.map(function (term) {
              return term.rate === null
                ? " - " + formatNumber(term.open) + " open at this stage"
                : " - " + formatNumber(term.counted) + " (" + formatNumber(term.open) + " open at " + term.name + " / " + formatRate(term.rate) + ")";
            }).join("") + (plan - counted < 0
              ? " is below 0, so nothing more has to be created here."
              : " = " + formatNumber(stillExact) + (roundUp(stillExact) === stillExact ? "." : ", shown as " + formatCount(roundUp(stillExact)) + "."));
            pipeline.lines.push(line);
          }
          return {
            name: name,
            planExact: plan,
            plan: roundUp(plan),
            open: open,
            rateToWon: rateToWon,
            becomes: becomes,
            terms: terms,
            counted: counted,
            stillExact: stillExact,
            still: roundUp(stillExact),
          };
        });
        var missing = pipeline.rows.filter(function (row, index) {
          return index < steps && row.open !== null && row.open > 0 && row.planExact === null;
        });
        if (missing.length > 0) {
          pipeline.note = "The open count for " + joinNames(missing.map(function (row) {
            return row.name;
          })) + " cannot be carried forward until the rates named above are filled in.";
        }
        if (covered !== null && missing.length === 0) {
          pipeline.covered = covered;
          pipeline.left = Math.max(0, dealsExact - covered);
          var first = pipeline.rows[0];
          pipeline.sentence = covered === 0 ? "Every open count is 0, so nothing is taken off the plan." :
            "Carried forward at the remaining rates, the open pipeline should become " + formatNumber(covered) + " " + names[steps] + ". The plan needs " +
            formatNumber(dealsExact, 4) + (covered >= dealsExact
              ? ", so the open pipeline covers all of it and no new " + names[0] + " has to be created."
              : ", so " + formatNumber(dealsExact - covered) + " still have to come from new " + names[0] + "." +
                (first.still === null ? "" : " That takes a " + names[0] + " count of " + formatCount(first.still) + ", not " + formatCount(first.plan) + "."));
        }
        if (pipeline.blended) {
          pipeline.notes.push(
            "A source has its own rates, so the open pipeline is carried at the plan's blended rate for each step: the count needed at the next stage divided by the count needed at this one."
          );
        }
        // Whether what is open now has time to close inside the period, if
        // each unit takes the full days from its stage.
        var late = [];
        var soon = [];
        pipeline.rows.forEach(function (row, index) {
          if (index >= steps || row.open === null || row.open === 0 || today === null || startDay === null) return;
          var closes = today + roundUp(toClose[index]);
          if (closes > endDay) late.push(row.name + " (" + plural(toClose[index], "day", "days") + ")");
          else if (closes < startDay) soon.push(row.name + " (" + plural(toClose[index], "day", "days") + ")");
        });
        if (late.length > 0) {
          pipeline.notes.push(
            "Counting the full days from its stage, what is open at " + joinNames(late) + " would close after the period ends on " + formatDate(isoDate(endDay)) +
              ". It is still counted, so take off what you do not expect to close in time."
          );
        }
        if (soon.length > 0) {
          pipeline.notes.push(
            "Counting the full days from its stage, what is open at " + joinNames(soon) + " would close before the period starts on " + formatDate(state.start) +
              ". A deal that closes before the period does not count toward this target, so leave out what you expect to close early."
          );
        }
      }
    }
    var afterOpen = pipeline.usable && openCounts.some(function (value) {
      return value !== null && value > 0;
    });

    // The creation calendar: for each stage, how many must be created in
    // which calendar month so the deals close on plan. The deals of each
    // month of the period, by the monthly weights, are taken to close evenly
    // across that month's days. A stage's volume for those deals is created
    // its days to the won deal earlier, so it is spread across the same
    // number of days, shifted back, and each day lands in its calendar month.
    var calendar = { available: startDay !== null, show: false, afterOpen: afterOpen, merged: false, lags: [], rows: [], before: null, past: null, note: "", sentences: [] };
    if (startDay === null) calendar.note = "Enter the first day of the period to see the creation calendar.";
    else if (dealsExact === null) calendar.note = "The creation calendar needs a revenue target and an average deal size first.";
    else {
      calendar.show = true;
      var monthKey = function (day) {
        var date = new Date(day * DAY);
        return date.getUTCFullYear() * 12 + date.getUTCMonth();
      };
      var keyEnd = function (key) {
        return Math.round(Date.UTC(Math.floor(key / 12), key - Math.floor(key / 12) * 12 + 1, 0) / DAY);
      };
      var keyLabel = function (key) {
        return MONTHS[key - Math.floor(key / 12) * 12] + " " + Math.floor(key / 12);
      };
      var lastKey = monthKey(endDay);
      var firstKey = monthKey(startDay - roundUp(toClose[0]));
      var buckets = [];
      for (var key = firstKey; key <= lastKey; key++) {
        buckets.push(toCreate.map(function (value) {
          return value === null ? null : 0;
        }));
      }
      for (var m = 0; m < months; m++) {
        var share = months === 1 ? 1 : monthly.months[m].share;
        var opens = addMonths(startDay, m);
        var length = addMonths(startDay, m + 1) - opens;
        for (var stage = 0; stage < count; stage++) {
          if (toCreate[stage] === null) continue;
          var cursor = opens - roundUp(toClose[stage]);
          var until = cursor + length - 1;
          while (cursor <= until) {
            var at = monthKey(cursor);
            var chunk = Math.min(keyEnd(at), until) - cursor + 1;
            buckets[at - firstKey][stage] += (toCreate[stage] * share * chunk) / length;
            cursor += chunk;
          }
        }
      }
      // A very long cycle reaches back many years. The earliest months are added up in one row.
      var skip = Math.max(0, buckets.length - MAX_CALENDAR_MONTHS);
      var entries = [];
      if (skip > 0) {
        calendar.merged = true;
        var sum = buckets[0].slice();
        for (var b = 1; b < skip; b++) {
          sum = sum.map(function (value, index) {
            return value === null ? null : value + buckets[b][index];
          });
        }
        entries.push({ label: "Before " + keyLabel(firstKey + skip), key: firstKey + skip - 1, exact: sum, merged: true });
      }
      for (var k = skip; k < buckets.length; k++) entries.push({ label: keyLabel(firstKey + k), key: firstKey + k, exact: buckets[k], merged: false });
      var none = function () {
        return toCreate.map(function (value) {
          return value === null ? null : 0;
        });
      };
      var beforeSum = none();
      var pastSum = none();
      var pastMonths = 0;
      calendar.rows = entries.map(function (entry) {
        var over = keyEnd(entry.key);
        var before = over < startDay;
        var past = today !== null && over < today;
        var add = function (total) {
          return total.map(function (value, index) {
            return value === null ? null : value + entry.exact[index];
          });
        };
        if (before) beforeSum = add(beforeSum);
        if (past) {
          pastSum = add(pastSum);
          pastMonths += 1;
        }
        return {
          label: entry.label,
          merged: entry.merged,
          exact: entry.exact,
          counts: entry.exact.map(roundUp),
          before: before,
          past: past,
          note: past && before ? "Already over, and before the period starts" : past ? "Already over" : before ? "Before the period starts" : "",
        };
      });
      calendar.total = { exact: toCreate.slice(), counts: toCreate.map(roundUp) };
      calendar.lags = names.map(function (name, index) {
        return { name: name, days: roundUp(toClose[index]) };
      });
      var listed = function (total) {
        var parts = [];
        total.forEach(function (value, index) {
          if (value !== null && value > 1e-9) parts.push(names[index] + " " + formatCount(roundUp(value)));
        });
        return parts;
      };
      var early = listed(beforeSum);
      if (early.length > 0) {
        calendar.before = { exact: beforeSum, counts: beforeSum.map(roundUp) };
        calendar.sentences.push("To be created in months that end before the period starts on " + formatDate(state.start) + ": " + joinNames(early) + ".");
      }
      var gone = listed(pastSum);
      if (gone.length > 0) {
        calendar.past = { exact: pastSum, counts: pastSum.map(roundUp), months: pastMonths };
        calendar.sentences.push(
          "In months that are already over: " + joinNames(gone) + ". Whatever of that does not exist yet cannot close on plan at the stage lengths given."
        );
      }
      calendar.note =
        (months === 1 ? "The deals" : "Each month's deals, " + (monthly.even ? "with the months split evenly" : "by the monthly weights") + ",") +
        " are taken to close evenly across the days of the month. Each stage is created its days to " + names[steps] + " earlier: " +
        joinNames(calendar.lags.slice(0, steps).map(function (lag) {
          return lag.name + " " + plural(lag.days, "day", "days");
        })) + "." +
        (blankDays === steps ? " No days between stages are set, so nothing is moved earlier." : "") +
        (afterOpen ? " The counts are what still has to be created after the open pipeline, taken off every month in the same proportion." : "");
    }

    // The capacity check: what one stage asks of each rep each week, against
    // a maximum typed in. There is no built-in maximum. A calendar month is
    // taken as 52 / 12 weeks, like the rest of the page.
    var capacity = {
      active: false, compared: false, stage: null, name: "", max: null, reps: reps, afterOpen: afterOpen, exact: null, perWeek: null, perRepWeekExact: null, perRepWeek: null,
      over: null, by: null, repsNeeded: null, months: [], overMonths: 0, peak: null, basis: "", sentence: "", monthSentence: "", note: "",
    };
    var typedMax = !isBlank(state.capacity.max);
    capacity.active = state.capacity.stage !== "" || typedMax;
    if (capacity.active && state.capacity.stage === "") capacity.note = "Choose a stage to check its figures for each rep each week.";
    else if (capacity.active) {
      var checkedStage = Number(state.capacity.stage);
      capacity.stage = checkedStage;
      capacity.name = names[checkedStage];
      var most = null;
      if (typedMax) {
        most = toNumber(state.capacity.max);
        if (most === null || most <= 0 || most > MAX_VALUE) {
          warnings.push("The most " + capacity.name + " for each rep each week is not a number above 0, so nothing is compared with it.");
          most = null;
        }
      }
      capacity.max = most;
      var load = toCreate[checkedStage];
      if (reps === null) capacity.note = "Enter the number of reps to see the " + capacity.name + " figure for each rep each week.";
      else if (load === null) capacity.note = "The capacity check needs a count for " + capacity.name + " first. See what is missing above.";
      else {
        capacity.compared = true;
        var isOver = function (value) {
          return most === null ? null : value > most * (1 + 1e-9);
        };
        var each = load / weeks / reps;
        capacity.exact = load;
        capacity.perWeek = roundUpTenth(load / weeks);
        capacity.perRepWeekExact = each;
        capacity.perRepWeek = roundUpTenth(each);
        capacity.over = isOver(each);
        capacity.by = capacity.over ? roundUpTenth(each - most) : null;
        capacity.repsNeeded = most === null ? null : roundUpTenth(load / weeks / most);
        capacity.basis =
          formatNumber(load) + " " + capacity.name + (afterOpen ? " still to create" : "") + " / " + formatNumber(weeks) + " weeks / " + plural(reps, "rep", "reps") +
          " = " + formatNumber(each, 4) + " for each rep each week" + (capacity.perRepWeek === each ? "." : ", shown rounded up as " + formatNumber(capacity.perRepWeek, 1) + ".");
        capacity.sentence = most === null
          ? "Spread over the " + formatNumber(weeks) + " weeks of the " + state.period + ", the plan needs " + formatNumber(capacity.perRepWeek, 1) + " " + capacity.name +
            " for each rep each week. Type the most one rep can handle in a week to compare."
          : capacity.over
            ? "The plan needs more than the maximum. Spread over the " + formatNumber(weeks) + " weeks of the " + state.period + ", it needs " + formatNumber(capacity.perRepWeek, 1) + " " + capacity.name +
              " for each rep each week, which is " + formatNumber(capacity.by, 1) + " more than the maximum of " + formatNumber(most) + " you typed. At " +
              formatNumber(most) + " a week that volume takes " + formatNumber(capacity.repsNeeded, 1) + " reps, and the plan has " + formatNumber(reps) + "."
            : "Spread over the " + formatNumber(weeks) + " weeks of the " + state.period + ", the plan needs " + formatNumber(capacity.perRepWeek, 1) + " " + capacity.name +
              " for each rep each week, which is within the maximum of " + formatNumber(most) + " you typed.";
        if (calendar.show) {
          var busiest = null;
          var overNames = [];
          capacity.months = calendar.rows.map(function (row, index) {
            // The row that adds up many early months is not one month, so it has no weekly figure.
            var monthEach = row.merged ? null : row.exact[checkedStage] / WEEKS_PER_MONTH / reps;
            var monthOver = monthEach === null ? null : isOver(monthEach);
            var item = {
              label: row.label,
              exact: row.exact[checkedStage],
              count: row.counts[checkedStage],
              perRepWeekExact: monthEach,
              perRepWeek: roundUpTenth(monthEach),
              over: monthOver,
              by: monthOver ? roundUpTenth(monthEach - most) : null,
            };
            if (monthEach !== null && (busiest === null || monthEach > busiest.perRepWeekExact)) {
              busiest = item;
              capacity.peak = index;
            }
            if (monthOver) overNames.push(item.label + " (by " + formatNumber(item.by, 1) + ")");
            return item;
          });
          capacity.overMonths = overNames.length;
          // With nothing in any month that is listed on its own, there is no busiest month.
          if (busiest !== null && !(busiest.perRepWeekExact > 0)) {
            busiest = null;
            capacity.peak = null;
          }
          if (busiest !== null) {
            var single = capacity.months.filter(function (item) {
              return item.perRepWeekExact !== null;
            }).length;
            capacity.monthSentence =
              "By the creation calendar the busiest month is " + busiest.label + ": " + formatCount(busiest.count) + " " + capacity.name + ", which is " +
              formatNumber(busiest.perRepWeek, 1) + " for each rep each week." +
              (most === null ? ""
                : overNames.length === 0 ? " No month needs more than the maximum."
                : (capacity.over ? " " : " The plan needs more than the maximum in some months: ") + overNames.length + " of " + single + (overNames.length === 1 ? " months needs" : " months need") + " more than the maximum of " + formatNumber(most) + ": " + joinNames(overNames) + ".");
          }
        }
      }
    }

    // Actuals so far against the plan. Optional: with no months done and no
    // counts typed, nothing here is active and nothing else changes. The plan
    // to date is each stage's exact count times the share of the months that
    // are done, by the same weights as the by month table. Each stage is
    // compared with its own plan, on its own.
    var progress = {
      active: false, compared: false, monthsDone: null, monthsLeft: null, share: null, percent: null,
      rows: [], behind: null, basis: "", sentence: "", note: "",
    };
    var doneText = state.actuals.months;
    var typedCounts = state.actuals.counts.map(function (value, index) {
      if (isBlank(value)) return null;
      var number = toNumber(value);
      if (number === null || number < 0 || number > MAX_VALUE) {
        warnings.push("The count so far for " + names[index] + " is not a number of 0 or more, so it is left out.");
        return null;
      }
      return number;
    });
    var anyTyped = state.actuals.counts.some(function (value) {
      return !isBlank(value);
    });
    progress.active = doneText !== "" || anyTyped;
    if (progress.active && doneText === "") {
      progress.note = "Choose how much of the period is done to compare the counts so far with the plan.";
    } else if (progress.active) {
      var done = Number(doneText);
      var left = months - done;
      var doneShare = 0;
      if (months === 1) doneShare = 1;
      else for (var each = 0; each < done; each++) doneShare += monthly.months[each].share;
      // Every month done is the whole period, whatever floating point says.
      if (left === 0) doneShare = 1;
      progress.compared = true;
      progress.monthsDone = done;
      progress.monthsLeft = left;
      progress.share = doneShare;
      progress.percent = doneShare * 100;
      progress.basis =
        (months === 1 ? "The month is done" : done + " of " + months + " months " + (done === 1 ? "is" : "are") + " done") +
        (left === 0 ? ", so the whole plan was due by now." : ". " + formatNumber(doneShare * 100) + "% of the period's volume was planned by now" +
          (monthly.even ? ", with the months split evenly." : ", by the monthly weights."));
      var worst = null;
      progress.rows = names.map(function (name, index) {
        var plan = base.total[index];
        var plannedExact = plan === null ? null : plan * doneShare;
        var planned = roundUp(plannedExact);
        var actual = typedCounts[index];
        var compare = actual !== null && planned !== null;
        var gap = compare ? actual - planned : null;
        var remainingExact = actual === null || plan === null ? null : Math.max(0, plan - actual);
        var planRest = plan === null ? null : Math.max(0, plan - plannedExact);
        var row = {
          name: name,
          planExact: plan,
          plan: roundUp(plan),
          plannedExact: plannedExact,
          planned: planned,
          actual: actual,
          gap: gap,
          percent: compare && plannedExact > 0 ? (actual / plannedExact) * 100 : null,
          remainingExact: remainingExact,
          remaining: roundUp(remainingExact),
          pacePerMonth: remainingExact === null || left === 0 ? null : roundUpTenth(remainingExact / left),
          pacePerWeek: remainingExact === null || left === 0 ? null : roundUpTenth(remainingExact / (left * WEEKS_PER_MONTH)),
          planPerMonth: planRest === null || left === 0 ? null : roundUpTenth(planRest / left),
          status: !compare ? "" : gap < 0 ? "Behind" : gap > 0 ? "Ahead" : "On plan",
        };
        if (row.status === "Behind" && row.percent !== null && (worst === null || row.percent < worst.percent)) {
          worst = row;
          progress.behind = index;
        }
        return row;
      });
      var compared = progress.rows.filter(function (row) {
        return row.status !== "";
      });
      if (!anyTyped) progress.note = "Type a count so far for at least one stage to compare it with the plan.";
      else if (compared.length === 0) progress.note = "No count so far can be compared with the plan yet. See the notes above.";
      else if (worst === null) {
        progress.sentence = "No stage with a count so far is behind its plan to date.";
      } else {
        progress.sentence =
          "Furthest behind is " + worst.name + ": " + formatNumber(worst.actual) + " so far against " + formatCount(worst.planned) + " planned by now, which is " +
          formatNumber(worst.percent) + "% of the plan to date and " + formatNumber(-worst.gap) + " short." +
          (left === 0
            ? " The period is over, " + formatCount(worst.remaining) + " short of the " + formatCount(worst.plan) + " needed."
            : " To still reach " + formatCount(worst.plan) + " it needs " + formatCount(worst.remaining) + " more, which is " + formatNumber(worst.pacePerMonth, 1) +
              " a month for the " + (left === 1 ? "1 month" : left + " months") + " left. The plan for " + (left === 1 ? "that month" : "those months") + " was " +
              formatNumber(worst.planPerMonth, 1) + " a month.");
      }
    }

    var deals = roundUp(dealsExact);
    var dealsNote = "";
    if (dealsExact !== null) {
      dealsNote = formatNumber(target.value) + " / " + formatNumber(deal.value) + " = " + formatNumber(dealsExact, 4) +
        (deals === dealsExact || Math.abs(deals - dealsExact) < 1e-9
          ? " deals exactly."
          : ", rounded up to " + formatCount(deals) + " because part of a deal cannot be closed.");
    }

    return {
      state: state,
      ready: dealsExact !== null,
      problems: problems,
      warnings: warnings,
      target: target.value,
      deal: deal.value,
      reps: reps,
      period: { name: state.period, months: months, weeks: weeks, start: startDay === null ? null : state.start, end: isoDate(endDay), days: periodDays },
      dealsExact: dealsExact,
      deals: deals,
      dealsNote: dealsNote,
      stages: stages,
      top: stages[0],
      cycleDays: cycleDays,
      blankDays: blankDays,
      split: split,
      sensitivity: sensitivity,
      whatIf: whatIf,
      monthly: monthly,
      spend: spend,
      progress: progress,
      pipeline: pipeline,
      calendar: calendar,
      capacity: capacity,
    };
  }

  var api = {
    MIN_STAGES: MIN_STAGES,
    MAX_STAGES: MAX_STAGES,
    MAX_SOURCES: MAX_SOURCES,
    MAX_NAME: MAX_NAME,
    MAX_VALUE: MAX_VALUE,
    MAX_DAYS: MAX_DAYS,
    MAX_CALENDAR_MONTHS: MAX_CALENDAR_MONTHS,
    DEFAULT_STAGES: DEFAULT_STAGES,
    DEFAULT_POINTS: DEFAULT_POINTS,
    PERIODS: PERIODS,
    UNASSIGNED: UNASSIGNED,
    isBlank: isBlank,
    toNumber: toNumber,
    roundUp: roundUp,
    roundUpTenth: roundUpTenth,
    formatCount: formatCount,
    formatNumber: formatNumber,
    formatRate: formatRate,
    parseDate: parseDate,
    isoDate: isoDate,
    formatDate: formatDate,
    addMonths: addMonths,
    nextMonthStart: nextMonthStart,
    nextQuarterStart: nextQuarterStart,
    cleanName: cleanName,
    normalize: normalize,
    emptyState: emptyState,
    example: example,
    addStage: addStage,
    removeStage: removeStage,
    addSource: addSource,
    removeSource: removeSource,
    amountOf: amountOf,
    rateOf: rateOf,
    costOf: costOf,
    monthLabels: monthLabels,
    chain: chain,
    compute: compute,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RevFunnel = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
