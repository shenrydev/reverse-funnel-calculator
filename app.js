// Builds the stage, source and what-if fields, reads what is typed, hands it
// to funnel.js, and writes the result to the page. Nothing here stores or
// sends anything.
(function () {
  "use strict";

  var Calc = window.RevFunnel;
  var Share = window.RevFunnelShare;
  var Csv = window.RevFunnelCsv;
  var Report = window.RevFunnelReport;
  var Chart = window.RevFunnelChart;

  var CSV_NAME = "reverse-funnel-stages.csv";

  // How many stage and source rows the page holds right now.
  var stageCount = 0;
  var sourceCount = 0;
  // How many monthly weight fields the page holds: 0, 3 or 12.
  var weightCount = 0;
  // The period the weight fields were built for.
  var weightPeriod = "";
  // The period and start date the "how much is done" choices were built for.
  var doneKey = null;
  // The stage names the capacity check's choices were built for.
  var capacityKey = null;
  var lastResult = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function empty(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  // Today's date on this device, as YYYY-MM-DD. Used to pick the opening
  // start date and to say when a create by date has already passed.
  function todayIso() {
    var now = new Date();
    var month = now.getMonth() + 1;
    var day = now.getDate();
    return now.getFullYear() + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
  }

  // A labelled field. The label points at the input by id.
  function field(labelText, input, labelId) {
    var box = make("div", "field");
    var label = make("label", "", labelText);
    label.setAttribute("for", input.id);
    if (labelId) label.id = labelId;
    box.appendChild(label);
    box.appendChild(input);
    return box;
  }

  function textInput(id, value) {
    var input = make("input");
    input.type = "text";
    input.id = id;
    input.maxLength = Calc.MAX_NAME;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.value = value;
    return input;
  }

  function numberInput(id, value, max) {
    var input = make("input");
    input.type = "number";
    input.id = id;
    input.min = "0";
    if (max) input.max = max;
    input.step = "any";
    input.autocomplete = "off";
    input.setAttribute("inputmode", "decimal");
    input.value = value;
    return input;
  }

  function button(text, onClick) {
    var node = make("button", "button button-small", text);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  }

  // One block for each stage: its name, then the step to the next stage.
  function buildStages(state) {
    var box = byId("stages");
    empty(box);
    stageCount = state.stages.length;
    state.stages.forEach(function (stage, index) {
      var last = index === stageCount - 1;
      var row = make("div", "stage");
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", "Stage " + (index + 1));
      var where = index === 0 ? " (top of the funnel)" : last ? " (the won deal)" : "";
      row.appendChild(field("Stage " + (index + 1) + " name" + where, textInput("stage-name-" + index, stage.name)));
      if (!last) {
        var pair = make("div", "pair");
        pair.appendChild(field("", numberInput("stage-rate-" + index, stage.rate, "100"), "stage-rate-label-" + index));
        pair.appendChild(field("", numberInput("stage-days-" + index, stage.days, String(Calc.MAX_DAYS)), "stage-days-label-" + index));
        row.appendChild(pair);
      }
      var remove = button("Remove stage " + (index + 1), function () {
        change(function (current) {
          return Calc.removeStage(current, index);
        }, "add-stage", "stage-status", "Stage removed.");
      });
      remove.disabled = stageCount <= Calc.MIN_STAGES;
      row.appendChild(remove);
      box.appendChild(row);
    });
    byId("add-stage").disabled = stageCount >= Calc.MAX_STAGES;
  }

  // One block for each source: name, share, the tick, and its own rates.
  function buildSources(state) {
    var box = byId("sources");
    empty(box);
    sourceCount = state.sources.length;
    state.sources.forEach(function (source, index) {
      var row = make("div", "source");
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", "Source " + (index + 1));
      var pair = make("div", "pair");
      pair.appendChild(field("Source " + (index + 1) + " name", textInput("source-name-" + index, source.name)));
      pair.appendChild(field("Share of the revenue target (%)", numberInput("source-share-" + index, source.share, "100")));
      row.appendChild(pair);
      row.appendChild(field("", numberInput("source-cost-" + index, source.cost), "source-cost-label-" + index));

      var tick = make("label", "check");
      tick.setAttribute("for", "source-own-" + index);
      var box2 = make("input");
      box2.type = "checkbox";
      box2.id = "source-own-" + index;
      box2.checked = source.own === true;
      tick.appendChild(box2);
      tick.appendChild(make("span", "", "Different rates for this source"));
      row.appendChild(tick);

      var rates = make("div", "pair");
      rates.id = "source-rates-" + index;
      rates.hidden = !source.own;
      for (var step = 0; step < stageCount - 1; step++) {
        rates.appendChild(
          field("", numberInput("source-rate-" + index + "-" + step, source.rates[step], "100"), "source-rate-label-" + index + "-" + step)
        );
      }
      row.appendChild(rates);
      row.appendChild(button("Remove source " + (index + 1), function () {
        change(function (current) {
          return Calc.removeSource(current, index);
        }, "add-source", "source-status", "Source removed.");
      }));
      box.appendChild(row);
    });
    byId("add-source").disabled = sourceCount >= Calc.MAX_SOURCES;
  }

  function buildWhatIf(state) {
    var box = byId("whatif-rates");
    empty(box);
    for (var step = 0; step < stageCount - 1; step++) {
      box.appendChild(field("", numberInput("whatif-rate-" + step, state.whatIf.rates[step], "100"), "whatif-rate-label-" + step));
    }
  }

  // One weight field for each month of a quarter or a year.
  function buildWeights(state) {
    var box = byId("weights");
    empty(box);
    weightCount = state.weights.length;
    weightPeriod = state.period;
    for (var month = 0; month < weightCount; month++) {
      box.appendChild(field("", numberInput("weight-" + month, state.weights[month]), "weight-label-" + month));
    }
    byId("weights-none").hidden = weightCount > 0;
  }

  // The choices for how much of the period is done: one for each month. They
  // name the month when the period starts on the first of one. Built again
  // only when the period or the start date changes.
  function buildDone(state) {
    var key = state.period + " " + state.start;
    var select = byId("done");
    if (key !== doneKey) {
      doneKey = key;
      empty(select);
      var none = make("option", "", "Not set");
      none.value = "";
      select.appendChild(none);
      var labels = Calc.monthLabels(state.start, state.period);
      labels.forEach(function (label, index) {
        var text = labels.length === 1 ? "The whole month" : index + 1 + " of " + labels.length + " months";
        if (labels.length > 1 && label.indexOf("Month ") !== 0) text += ", to the end of " + label;
        var option = make("option", "", text);
        option.value = String(index + 1);
        select.appendChild(option);
      });
    }
    select.value = state.actuals.months;
  }

  // One count so far for each stage.
  function buildActuals(state) {
    var box = byId("actuals");
    empty(box);
    state.actuals.counts.forEach(function (count, index) {
      box.appendChild(field("", numberInput("actual-" + index, count), "actual-label-" + index));
    });
  }

  // One open count for each stage before the last.
  function buildOpen(state) {
    var box = byId("open");
    empty(box);
    state.open.forEach(function (count, index) {
      box.appendChild(field("", numberInput("open-" + index, count), "open-label-" + index));
    });
  }

  // The choices of stage for the capacity check: one for each stage, by
  // name. Built again only when a stage name or the number of stages changes.
  function buildCapacity(state, names) {
    var key = JSON.stringify(names);
    var select = byId("capacity-stage");
    if (key !== capacityKey) {
      capacityKey = key;
      empty(select);
      var none = make("option", "", "Not set");
      none.value = "";
      select.appendChild(none);
      names.forEach(function (name, index) {
        var option = make("option", "", name);
        option.value = String(index);
        select.appendChild(option);
      });
    }
    select.value = state.capacity.stage;
  }

  // The labels that carry a stage or source name, or a month, follow what is typed.
  function refreshLabels(state) {
    var names = state.stages.map(function (stage, index) {
      return stage.name || "Stage " + (index + 1);
    });
    var months = Calc.monthLabels(state.start, state.period);
    for (var month = 0; month < weightCount; month++) byId("weight-label-" + month).textContent = "Weight for " + months[month];
    byId("cost-label").textContent = "Cost for each " + names[0] + " (optional)";
    for (var stage = 0; stage < stageCount; stage++) byId("actual-label-" + stage).textContent = names[stage] + " count so far (optional)";
    buildDone(state);
    for (var open = 0; open < stageCount - 1; open++) byId("open-label-" + open).textContent = names[open] + " open now (optional)";
    buildCapacity(state, names);
    byId("capacity-max-label").textContent =
      "The most " + (state.capacity.stage === "" ? "of that stage" : names[Number(state.capacity.stage)]) + " one rep can handle in a week (optional)";
    for (var each = 0; each < sourceCount; each++) {
      byId("source-cost-label-" + each).textContent =
        (state.sources[each].name || "Source " + (each + 1)) + ": cost for each " + names[0] + " (optional, blank uses the overall cost)";
    }
    for (var step = 0; step < stageCount - 1; step++) {
      var pair = names[step] + " to " + names[step + 1];
      byId("stage-rate-label-" + step).textContent = pair + " rate (%)";
      byId("stage-days-label-" + step).textContent = "Days from " + pair + " (optional)";
      byId("whatif-rate-label-" + step).textContent = "What-if " + pair + " rate (%)";
      for (var index = 0; index < sourceCount; index++) {
        var source = state.sources[index].name || "Source " + (index + 1);
        byId("source-rate-label-" + index + "-" + step).textContent = source + ": " + pair + " rate (%)";
      }
    }
    for (var s = 0; s < sourceCount; s++) byId("source-rates-" + s).hidden = !state.sources[s].own;
  }

  // Puts a whole set of inputs on the page. The set is made well formed
  // first, so only short text and a fixed number of rows can land here.
  function applyState(input) {
    var state = Calc.normalize(input);
    byId("target").value = state.target;
    byId("deal").value = state.deal;
    byId("period").value = state.period;
    byId("start").value = state.start;
    byId("reps").value = state.reps;
    byId("points").value = state.points;
    byId("whatif-deal").value = state.whatIf.deal;
    byId("cost").value = state.cost;
    byId("capacity-max").value = state.capacity.max;
    buildStages(state);
    buildSources(state);
    buildWhatIf(state);
    buildWeights(state);
    buildActuals(state);
    buildOpen(state);
    refreshLabels(state);
    if (state.open.join("") !== "") byId("open-details").open = true;
    if (state.capacity.stage + state.capacity.max !== "") byId("capacity-details").open = true;
    if (state.weights.join("") !== "") byId("weights-details").open = true;
    if (state.actuals.months + state.actuals.counts.join("") !== "") byId("actuals-details").open = true;
    var costs = state.cost + state.sources.map(function (source) {
      return source.cost;
    }).join("");
    if (costs !== "") byId("cost-details").open = true;
    if (state.sources.length > 0) byId("split-details").open = true;
    var whatIf = state.whatIf.deal !== "" || state.whatIf.rates.join("") !== "";
    if (whatIf) byId("whatif-details").open = true;
  }

  // The inputs as the page holds them now.
  function readForm() {
    var stages = [];
    var sources = [];
    var whatIfRates = [];
    var counts = [];
    var open = [];
    for (var i = 0; i < stageCount; i++) {
      var last = i === stageCount - 1;
      stages.push({
        name: byId("stage-name-" + i).value,
        rate: last ? "" : byId("stage-rate-" + i).value,
        days: last ? "" : byId("stage-days-" + i).value,
      });
      if (!last) whatIfRates.push(byId("whatif-rate-" + i).value);
      if (!last) open.push(byId("open-" + i).value);
      counts.push(byId("actual-" + i).value);
    }
    for (var s = 0; s < sourceCount; s++) {
      var rates = [];
      for (var step = 0; step < stageCount - 1; step++) rates.push(byId("source-rate-" + s + "-" + step).value);
      sources.push({
        name: byId("source-name-" + s).value,
        share: byId("source-share-" + s).value,
        own: byId("source-own-" + s).checked === true,
        rates: rates,
        cost: byId("source-cost-" + s).value,
      });
    }
    var weights = [];
    for (var month = 0; month < weightCount; month++) weights.push(byId("weight-" + month).value);
    return Calc.normalize({
      target: byId("target").value,
      period: byId("period").value,
      start: byId("start").value,
      deal: byId("deal").value,
      reps: byId("reps").value,
      points: byId("points").value,
      stages: stages,
      sources: sources,
      whatIf: { deal: byId("whatif-deal").value, rates: whatIfRates },
      weights: weights,
      cost: byId("cost").value,
      actuals: { months: byId("done").value, counts: counts },
      open: open,
      capacity: { stage: byId("capacity-stage").value, max: byId("capacity-max").value },
    });
  }

  function setStatus(id, text) {
    var status = byId(id);
    status.textContent = text;
    setTimeout(function () {
      if (status.textContent === text) status.textContent = "";
    }, 4000);
  }

  // Adds or removes a row: reads the page, changes the set of inputs with a
  // function from funnel.js, rebuilds the rows and puts the focus somewhere
  // that still exists.
  function change(edit, focusId, statusId, message) {
    applyState(edit(readForm()));
    render();
    var target = byId(focusId);
    if (target && !target.disabled) target.focus();
    setStatus(statusId, message);
  }

  function headCell(text, scope) {
    var node = make("th", "", text);
    node.setAttribute("scope", scope);
    return node;
  }

  function tableRow(body, head, cells, className) {
    var row = make("tr", className || "");
    row.appendChild(headCell(head, "row"));
    cells.forEach(function (text) {
      row.appendChild(make("td", "", text));
    });
    body.appendChild(row);
  }

  function headRow(head, titles) {
    empty(head);
    var row = make("tr");
    titles.forEach(function (title) {
      row.appendChild(headCell(title, "col"));
    });
    head.appendChild(row);
  }

  function list(id, blockId, items) {
    var box = byId(id);
    empty(box);
    items.forEach(function (text) {
      box.appendChild(make("li", "", text));
    });
    byId(blockId).hidden = items.length === 0;
  }

  function tenth(value) {
    return value === null ? "Not available" : Calc.formatNumber(value, 1);
  }

  // Works everything out from what is typed and redraws the results.
  function render() {
    var state = readForm();
    // A new period has different months, so a weight typed for the old one,
    // or a number of months done in it, means nothing in the new one. They
    // are cleared, never kept by position.
    if (state.period !== weightPeriod) {
      var hadWeights = state.weights.join("") !== "";
      // Read from the field itself: a choice that does not fit the new period is already left out of `state`.
      var hadDone = byId("done").value !== "";
      state.weights = state.weights.map(function () {
        return "";
      });
      state.actuals.months = "";
      buildWeights(state);
      var cleared = [];
      if (hadWeights) cleared.push("the monthly weights");
      if (hadDone) cleared.push("how much of the period is done");
      if (cleared.length > 0) {
        setStatus("start-status", "The period changed, so " + cleared.join(" and ") + (hadWeights ? " were" : " was") + " cleared.");
      }
    }
    refreshLabels(state);
    var result = Calc.compute(state, todayIso());
    lastResult = result;
    var stages = result.stages;
    var top = result.top;
    var last = stages[stages.length - 1];

    byId("example-note").hidden = JSON.stringify(state) !== JSON.stringify(Calc.example(todayIso()));
    byId("copy-box").hidden = true;
    byId("basis").textContent = Report.basisLine(result, Calc);
    list("problems", "problems-block", result.problems);
    list("warnings", "warnings-block", result.warnings);

    byId("deals").textContent = result.deals === null ? "No figure yet" : Calc.formatCount(result.deals);
    byId("deals-note").textContent = result.dealsNote;
    byId("top-line").textContent =
      (top.count === null
        ? "The " + top.name + " count cannot be worked out yet. See what is missing above."
        : top.name + " count needed at the top of the funnel: " + Calc.formatCount(top.count) + ".") +
      " Full cycle from " + top.name + " to " + last.name + ": " + Calc.formatNumber(result.cycleDays) + " days.";

    Chart.draw(byId("chart"), stages.map(function (stage, index) {
      return { name: stage.name, count: stage.count, other: result.whatIf.active ? result.whatIf.stages[index].count : undefined };
    }), Calc.formatCount);
    byId("chart-key").hidden = !result.whatIf.active;

    var hasReps = result.reps !== null;
    byId("rep-head").hidden = !hasReps;
    var stageRows = byId("stage-rows");
    empty(stageRows);
    stages.forEach(function (stage, index) {
      var cells = [index === stages.length - 1 ? "" : Calc.formatRate(stage.rate), Calc.formatCount(stage.count), tenth(stage.perMonth), tenth(stage.perWeek)];
      if (hasReps) cells.push(tenth(stage.perRep));
      tableRow(stageRows, stage.name, cells);
    });
    byId("per-note").textContent =
      "Per month is the count divided by " + result.period.months + (result.period.months === 1 ? " month" : " months") +
      ". Per week is the count divided by " + Calc.formatNumber(result.period.weeks) + " weeks." +
      (hasReps ? " Per rep is the count divided by " + Calc.formatNumber(result.reps) + " reps, for the whole period." : "") +
      " These are rounded up to one decimal.";

    var hasDates = result.period.start !== null;
    byId("dates-wrap").hidden = !hasDates;
    byId("dates-note").textContent = hasDates
      ? "The latest date the last of each stage's volume must exist for the deals to close by " + Calc.formatDate(result.period.end) + ", the last day of the period."
      : "Enter the first day of the period to see the dates.";
    var dateRows = byId("date-rows");
    empty(dateRows);
    if (hasDates) {
      stages.forEach(function (stage, index) {
        tableRow(dateRows, stage.name, [
          index === stages.length - 1 ? "" : stage.days === null ? "Not set" : Calc.formatNumber(stage.days),
          Calc.formatNumber(stage.daysToClose),
          Calc.formatDate(stage.createBy),
          stage.note,
        ], stage.flag ? "flagged" : "");
      });
    }

    byId("split-block").hidden = !result.split.active;
    var splitRows = byId("split-rows");
    empty(splitRows);
    if (result.split.active) {
      var sources = result.split.sources;
      headRow(byId("split-head"), ["Stage"].concat(sources.map(function (source) {
        return source.name + " (" + Calc.formatNumber(source.share) + "%" + (source.own ? ", own rates" : "") + ")";
      })).concat(["Total"]));
      stages.forEach(function (stage, index) {
        tableRow(splitRows, stage.name, sources.map(function (source) {
          return Calc.formatCount(source.counts[index]);
        }).concat([Calc.formatCount(stage.count)]));
      });
    }

    if (result.split.active) {
      var funnels = Report.sourceTable(result, Calc);
      headRow(byId("source-funnel-head"), funnels.headers);
      var funnelRows = byId("source-funnel-rows");
      empty(funnelRows);
      funnels.rows.forEach(function (cells, index) {
        tableRow(funnelRows, cells[0], cells.slice(1), index === funnels.rows.length - 1 ? "total" : "");
      });
      var used = Report.sourceRatesTable(result, Calc);
      headRow(byId("source-rates-head"), used.headers);
      var usedRows = byId("source-rates-rows");
      empty(usedRows);
      used.rows.forEach(function (cells) {
        tableRow(usedRows, cells[0], cells.slice(1));
      });
    }
    var reconcile = byId("reconcile");
    empty(reconcile);
    result.split.notes.forEach(function (note) {
      reconcile.appendChild(make("li", "", note));
    });

    var progress = result.progress;
    byId("progress-block").hidden = !progress.active;
    byId("progress-basis").textContent = progress.basis;
    byId("progress-basis").hidden = progress.basis === "";
    byId("progress-sentence").textContent = progress.sentence || progress.note;
    byId("progress-wrap").hidden = !progress.compared;
    byId("progress-help").hidden = !progress.compared;
    var progressRows = byId("progress-rows");
    empty(progressRows);
    if (progress.compared) {
      var soFar = Report.progressTable(result, Calc);
      headRow(byId("progress-head"), soFar.headers);
      soFar.rows.forEach(function (cells, index) {
        tableRow(progressRows, cells[0], cells.slice(1), index === progress.behind ? "most" : "");
      });
    }

    byId("month-block").hidden = !result.monthly.show;
    byId("month-note").textContent = result.monthly.note;
    var monthRows = byId("month-rows");
    empty(monthRows);
    if (result.monthly.show) {
      var byMonth = Report.monthTable(result, Calc);
      headRow(byId("month-head"), byMonth.headers);
      byMonth.rows.forEach(function (cells, index) {
        tableRow(monthRows, cells[0], cells.slice(1), index === byMonth.rows.length - 1 ? "total" : "");
      });
    }

    var pipeline = result.pipeline;
    byId("open-block").hidden = !pipeline.active;
    byId("open-sentence").textContent = pipeline.sentence || pipeline.note;
    byId("open-wrap").hidden = !pipeline.usable;
    byId("open-note").hidden = !pipeline.usable;
    var openRows = byId("open-rows");
    empty(openRows);
    if (pipeline.usable) {
      var inHand = Report.pipelineTable(result, Calc);
      headRow(byId("open-head"), inHand.headers);
      inHand.rows.forEach(function (cells) {
        tableRow(openRows, cells[0], cells.slice(1));
      });
    }
    list("open-lines", "open-lines-block", pipeline.lines);
    var openNotes = byId("open-notes");
    empty(openNotes);
    // With a sentence above, a note that something cannot be carried goes in the list.
    (pipeline.sentence && pipeline.note ? [pipeline.note] : []).concat(pipeline.notes).forEach(function (note) {
      openNotes.appendChild(make("li", "", note));
    });
    openNotes.hidden = openNotes.firstChild === null;

    var calendar = result.calendar;
    byId("calendar-note").textContent = calendar.note;
    byId("calendar-block").hidden = !calendar.show;
    var calendarRows = byId("calendar-rows");
    empty(calendarRows);
    var calendarSentences = byId("calendar-sentences");
    empty(calendarSentences);
    if (calendar.show) {
      var created = Report.calendarTable(result, Calc);
      headRow(byId("calendar-head"), created.headers);
      created.rows.forEach(function (cells, index) {
        var month = calendar.rows[index];
        tableRow(calendarRows, cells[0], cells.slice(1), index >= created.rows.length - created.totals ? "total" : month.past ? "flagged" : "");
      });
      calendar.sentences.forEach(function (sentence) {
        calendarSentences.appendChild(make("li", "", sentence));
      });
    }
    calendarSentences.hidden = calendarSentences.firstChild === null;

    var capacity = result.capacity;
    byId("capacity-block").hidden = !capacity.active;
    byId("capacity-sentence").textContent = capacity.compared ? capacity.sentence : capacity.note;
    byId("capacity-basis").textContent = capacity.basis;
    byId("capacity-basis").hidden = capacity.basis === "";
    byId("capacity-months").textContent = capacity.monthSentence;
    byId("capacity-months").hidden = capacity.monthSentence === "";
    byId("capacity-wrap").hidden = capacity.months.length === 0;
    byId("capacity-note").hidden = !capacity.compared;
    var capacityRows = byId("capacity-rows");
    empty(capacityRows);
    if (capacity.months.length > 0) {
      var loads = Report.capacityTable(result, Calc);
      headRow(byId("capacity-head"), loads.headers);
      loads.rows.forEach(function (cells, index) {
        tableRow(capacityRows, cells[0], cells.slice(1), capacity.months[index].over ? "flagged" : index === capacity.peak ? "most" : "");
      });
    }

    var spend = result.spend;
    var hasSpend = spend.total !== null;
    byId("spend-block").hidden = !spend.active;
    byId("spend-sentence").textContent = hasSpend ? spend.sentence : spend.note;
    byId("spend-whatif").textContent = spend.whatIf ? spend.whatIf.sentence : "";
    byId("spend-whatif").hidden = !spend.whatIf;
    byId("spend-wrap").hidden = !(hasSpend && result.split.active);
    var spendRows = byId("spend-rows");
    empty(spendRows);
    if (hasSpend && result.split.active) {
      var bySource = Report.spendTable(result, Calc);
      headRow(byId("spend-head"), bySource.headers);
      bySource.rows.forEach(function (cells, index) {
        tableRow(spendRows, cells[0], cells.slice(1), index === bySource.rows.length - 1 ? "total" : "");
      });
    }

    var sensitivity = result.sensitivity;
    var hasSensitivity = sensitivity.points !== null;
    byId("sens-wrap").hidden = !hasSensitivity;
    byId("sens-sentence").textContent = hasSensitivity ? sensitivity.sentence : sensitivity.note;
    var sensRows = byId("sens-rows");
    empty(sensRows);
    if (hasSensitivity) {
      var points = Calc.formatNumber(sensitivity.points);
      headRow(byId("sens-head"), [
        "Step", "Rate now", top.name + " at " + points + " points lower", "Change", top.name + " at " + points + " points higher", "Change",
      ]);
      sensitivity.rows.forEach(function (item) {
        tableRow(sensRows, item.from + " to " + item.to, [
          Calc.formatRate(item.rate),
          item.down ? Calc.formatCount(item.down.count) : "Not possible",
          item.down ? Report.signed(Calc, item.down.change) : "",
          item.up ? Calc.formatCount(item.up.count) : "Not possible",
          item.up ? Report.signed(Calc, item.up.change) : "",
        ], item.step === sensitivity.most ? "most" : "");
      });
    }

    byId("whatif-block").hidden = !result.whatIf.active;
    byId("whatif-changes").textContent = result.whatIf.changes;
    byId("whatif-sentence").textContent = result.whatIf.sentence;
    var whatIfRows = byId("whatif-rows");
    empty(whatIfRows);
    result.whatIf.stages.forEach(function (stage) {
      tableRow(whatIfRows, stage.name, [Calc.formatCount(stage.base), Calc.formatCount(stage.count), Report.signed(Calc, stage.change)]);
    });
  }

  // Shows text in a read-only box to copy by hand, for when the clipboard is not available.
  function showCopyBox(text, label) {
    byId("copy-box-label").textContent = label;
    var area = byId("copy-text");
    area.value = text;
    byId("copy-box").hidden = false;
    area.focus();
    area.select();
  }

  function copyText(text, doneMessage, boxLabel) {
    function done() {
      setStatus("copy-status", doneMessage);
    }
    function fallback() {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.className = "offscreen";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (error) {}
      document.body.removeChild(area);
      if (ok) done();
      else showCopyBox(text, boxLabel);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }

  // The download is built in the browser and saved straight to the device.
  // The file name is always the one fixed name above.
  function saveFile(text, type, fileName, doneMessage) {
    try {
      var blob = new Blob([text], { type: type });
      var url = URL.createObjectURL(blob);
      var link = make("a", "offscreen");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
      setStatus("copy-status", doneMessage);
    } catch (error) {
      setStatus("copy-status", "The download did not work in this browser.");
    }
  }

  // The inputs travel in the part of the address after the "#", which a
  // browser never sends to a server. The link is only built when someone asks
  // for it. The address bar is never updated while typing, so the numbers
  // stay out of browser history.
  function inputsLink() {
    return location.href.split("#")[0] + "#" + Share.encode(readForm());
  }

  // Fills the page from a shared link, then removes the inputs from the
  // address. A fragment that is not a well formed set of inputs is left alone
  // and ignored.
  function readHash() {
    var state = Share.decode(location.hash);
    if (state === null) return false;
    applyState(state);
    try {
      history.replaceState(null, "", location.href.split("#")[0]);
    } catch (error) {
      // Some browsers refuse this for local files. The tool still works.
    }
    return true;
  }

  applyState(Calc.emptyState(todayIso()));
  var opened = readHash();
  render();
  if (opened) setStatus("start-status", "Numbers loaded from the link.");

  window.addEventListener("hashchange", function () {
    if (readHash()) {
      render();
      setStatus("start-status", "Numbers loaded from the link.");
    }
  });

  byId("inputs").addEventListener("input", render);
  byId("inputs").addEventListener("change", render);

  byId("load-example").addEventListener("click", function () {
    applyState(Calc.example(todayIso()));
    render();
    setStatus("start-status", "Example loaded. Every number in it is made up.");
  });

  byId("clear").addEventListener("click", function () {
    applyState(Calc.emptyState(todayIso()));
    render();
    setStatus("start-status", "Cleared.");
  });

  byId("add-stage").addEventListener("click", function () {
    var at = stageCount - 1;
    change(Calc.addStage, "stage-name-" + at, "stage-status", "Stage added before the last one.");
  });

  byId("add-source").addEventListener("click", function () {
    var at = sourceCount;
    change(Calc.addSource, "source-name-" + at, "source-status", "Source added.");
  });

  byId("copy-summary").addEventListener("click", function () {
    copyText(Report.buildSummary(lastResult, Calc), "Summary copied.", "Copy this summary by hand");
  });

  // A link is only copied when it can hold every value on the page. A field
  // the link cannot carry is named, and nothing is copied.
  byId("copy-link").addEventListener("click", function () {
    var check = Share.check(readForm());
    if (check.refused.length > 0) {
      byId("copy-status").textContent =
        "Link not copied. A link cannot carry " + check.refused.join("; ") +
        ". It holds plain numbers of 0 or more, with at most 15 digits before the point and 6 after. Change " +
        (check.refused.length === 1 ? "that field" : "those fields") + " and try again.";
      return;
    }
    if (check.tooLong) {
      byId("copy-status").textContent =
        "Link not copied. With names this long the link would be longer than the " + Share.MAX_LENGTH +
        " characters a link may be. Shorten a stage or source name and try again.";
      return;
    }
    var rounded = check.rounded.length === 0 ? "" : " Rounded to 6 decimals in the link: " + check.rounded.join("; ") + ".";
    copyText(inputsLink(), "Link copied." + rounded + " Anyone with it can see these numbers.", "Copy this link by hand");
  });

  byId("save-csv").addEventListener("click", function () {
    var rows = Report.buildCsvRows(lastResult);
    saveFile("\ufeff" + Csv.serialize(rows), "text/csv;charset=utf-8", CSV_NAME, "Saved " + CSV_NAME + ".");
  });

  byId("print").addEventListener("click", function () {
    window.print();
  });
})();
