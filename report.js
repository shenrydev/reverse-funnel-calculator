// Builds the text the page hands out: the Markdown summary and the rows of
// the CSV download. Pure data in, pure text out: no DOM and no network.
// `result` is what funnel.js compute() returned and `format` is funnel.js
// itself, which holds the number and date formats. Every typed name is
// escaped before it goes into Markdown, so a stage or source name cannot add
// Markdown or HTML, break a table, or become a link. A bare email address
// would be turned into a mailto link, so it is split after the "@".
(function (root) {
  "use strict";

  var TITLE = "Reverse Funnel Calculator";
  var DISCLAIMER =
    "This is planning arithmetic from the numbers typed in. It is not a forecast and it is not a benchmark.";
  var ROUNDING =
    "Every figure is worked out at full precision. Counts are rounded up to a whole number only when shown, and each count is rounded up on its own, so multiplying two shown counts can be off by one. Per month, per week and per rep figures are rounded up to one decimal. A change is the difference between two shown counts.";

  var MONTH_NOTE =
    "Each month gets its share of every stage's count, rounded up on its own, so a column can add up to a little more than its total. This is a flat split of the volume: every stage gets the same share in the same month. It is not when to create it. The creation calendar is the table that moves each stage earlier by its days.";
  var SPEND_NOTE =
    "Spend is the exact count needed at the top of the funnel times the cost typed in. It is arithmetic from your own cost. It is not a budget, a quote or a forecast of what that volume will cost.";

  var PROGRESS_NOTE =
    "Each stage is compared with its own plan to date: its count for the whole period times the share of the period that is done. Still needed is the stage's whole count minus its count so far. It takes no credit for a later stage being ahead, and a later stage can be behind only because its volume has not had time to arrive. This is arithmetic from the counts typed in, not a forecast of where the period will end.";
  var PIPELINE_NOTE =
    "An open count at a stage is taken off that stage. An open count at a later stage has already passed this one, so it is carried back at the plan's rate between the two stages and taken off as well. Open pipeline is carried forward at the same rates as new volume, and it is not checked against anything. This is arithmetic from the counts typed in, not a forecast of what will close.";
  var CALENDAR_NOTE =
    "Each cell is the count to create in that calendar month, rounded up on its own, so a column can add up to a little more than its total. Every unit is taken to need exactly the days typed for each step, and deals to close evenly across the days of a month. Calendar days are counted, not working days.";
  var CAPACITY_NOTE =
    "The maximum is the one you typed. The page has none of its own and does not say what a rep should handle. A calendar month is taken as 52 / 12 weeks, and the volume is divided evenly across the reps, with no ramp, territories or time off.";
  var SOURCE_NOTE =
    "Each source is worked back on its own from its share of the revenue target, with the main rates or its own. Each source's count is rounded up on its own, so a row can add up to one or two more than the total. The total is rounded up from the exact sum.";

  // Cuts text to a limit without splitting a character in two.
  function cut(text, limit) {
    if (text.length <= limit) return text;
    var kept = text.slice(0, limit);
    var last = kept.charCodeAt(kept.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) kept = kept.slice(0, -1);
    return kept + "...";
  }

  // Makes one value safe to place in Markdown. Backslash goes first so the
  // escapes added after it are not escaped again.
  function escapeMarkdown(value, limit) {
    var text = String(value === undefined || value === null ? "" : value);
    text = text.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, " ").trim();
    text = cut(text, limit > 0 ? limit : 600);
    return text
      .replace(/\\/g, "\\\\")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/[|`*_\[\]~#]/g, "\\$&")
      .replace(/\b(https?|ftp|mailto):/gi, "$1\\:")
      .replace(/\bwww\./gi, function (match) {
        return match.slice(0, 3) + "\\.";
      })
      // A bare email address, or an at sign before a name, would become a
      // link or a mention. Renderers join the text around a backslash or an
      // entity again before they look for one, so neither stops it. An empty
      // HTML comment does: it shows nothing and splits the text in two.
      .replace(/@(?=[\p{L}\p{N}])/gu, "@<!-- -->");
  }

  var esc = escapeMarkdown;

  function signed(format, change) {
    if (change === null || change === undefined) return "Not available";
    return (change > 0 ? "+" : "") + format.formatCount(change);
  }

  function tenth(format, value) {
    return value === null || value === undefined ? "Not available" : format.formatNumber(value, 1);
  }

  // One sentence that says what the target is and over which period.
  function basisLine(result, format) {
    var period = result.period;
    var text = "Revenue target " + (result.target === null ? "not set" : format.formatNumber(result.target)) + " in one " + period.name;
    if (period.start) text += ", from " + format.formatDate(period.start) + " to " + format.formatDate(period.end);
    text += ". Average deal size " + (result.deal === null ? "not set" : format.formatNumber(result.deal)) + ".";
    if (result.reps !== null) text += " Reps: " + format.formatNumber(result.reps) + ".";
    return text;
  }

  function money(format, value) {
    return value === null || value === undefined ? "Not available" : format.formatNumber(value);
  }

  // The by month table: one row for each month, one column for each stage,
  // and the month's spend when there is one. Used by the page and the summary.
  function monthTable(result, format) {
    var withSpend = result.spend.total !== null;
    var headers = ["Month", "Share"].concat(result.stages.map(function (stage) {
      return stage.name;
    }));
    if (withSpend) headers.push("Spend");
    var rows = result.monthly.months.map(function (month) {
      var cells = [month.label, format.formatNumber(month.percent) + "%"].concat(month.counts.map(format.formatCount));
      if (withSpend) cells.push(money(format, month.spend));
      return cells;
    });
    var total = ["Whole period", "100%"].concat(result.stages.map(function (stage) {
      return format.formatCount(stage.count);
    }));
    if (withSpend) total.push(money(format, result.spend.total));
    rows.push(total);
    return { headers: headers, rows: rows };
  }

  // The spend by source table. The first cell of each row is a source name.
  function spendTable(result, format) {
    var unit = result.spend.unit;
    var rows = result.spend.sources.map(function (source) {
      return [
        source.name,
        source.cost === null ? "Not set" : format.formatNumber(source.cost) + (source.own ? "" : " (overall)"),
        format.formatCount(source.count),
        money(format, source.spend),
      ];
    });
    rows.push(["Total", "", format.formatCount(result.top.count), money(format, result.spend.total)]);
    return { headers: ["Source", "Cost for each " + unit, unit + " needed", "Spend"], rows: rows };
  }

  // Each source as a funnel of its own: one row for each source, then the
  // total. The first cell of each row is a source name.
  function sourceTable(result, format) {
    var stages = result.stages;
    var top = stages[0];
    var last = stages[stages.length - 1];
    var percent = function (value) {
      return value === null || value === undefined ? "Not available" : format.formatNumber(value) + "%";
    };
    var rows = result.split.sources.map(function (source) {
      return [
        source.name,
        format.formatNumber(source.share) + "%",
        money(format, source.revenue),
        format.formatCount(source.counts[stages.length - 1]),
        source.own ? "Its own" : "The main rates",
        source.overallRate === null ? "Not available" : format.formatNumber(source.overallRate, 4) + "%",
        money(format, source.perDeal),
        format.formatCount(source.counts[0]),
        tenth(format, source.perWeek),
        percent(source.topShare),
      ];
    });
    var blended = top.exact === null || top.exact === 0 || result.dealsExact === null ? null : (result.dealsExact / top.exact) * 100;
    rows.push([
      "Total",
      format.formatNumber(result.split.sources.reduce(function (sum, source) {
        return sum + source.share;
      }, 0)) + "%",
      money(format, result.target),
      format.formatCount(result.deals),
      "",
      blended === null ? "Not available" : format.formatNumber(blended, 4) + "%",
      blended === null ? "Not available" : format.formatNumber(100 / blended),
      format.formatCount(top.count),
      tenth(format, top.perWeek),
      top.count === null ? "Not available" : "100%",
    ]);
    return {
      headers: [
        "Source", "Share", "Revenue", last.name, "Rates", top.name + " to " + last.name + " rate", top.name + " for each " + last.name,
        top.name + " needed", top.name + " per week", "Share of all " + top.name,
      ],
      rows: rows,
    };
  }

  // The rate each source uses at each step, next to the main rates.
  function sourceRatesTable(result, format) {
    var stages = result.stages;
    var rows = [];
    for (var step = 0; step < stages.length - 1; step++) {
      rows.push([stages[step].name + " to " + stages[step + 1].name].concat(result.split.sources.map(function (source) {
        return format.formatRate(source.rates[step]);
      })).concat([format.formatRate(stages[step].rate)]));
    }
    return {
      headers: ["Step"].concat(result.split.sources.map(function (source) {
        return source.name;
      })).concat(["Main rates"]),
      rows: rows,
    };
  }

  function plain(format, value) {
    return value === null || value === undefined ? "Not set" : format.formatNumber(value);
  }

  // Actuals so far against the plan: one row for each stage. The pace
  // columns are left out once the whole period is done.
  function progressTable(result, format) {
    var progress = result.progress;
    var rest = progress.monthsLeft > 0;
    var headers = ["Stage", "Planned by now", "Actual so far", "Ahead or behind", "Of plan to date", "Still needed"];
    if (rest) headers.push("Needed a month from here", "Needed a week from here", "Planned a month from here");
    var rows = progress.rows.map(function (item) {
      var cells = [
        item.name,
        format.formatCount(item.planned),
        plain(format, item.actual),
        item.status === "" ? "" : item.status === "On plan" ? "On plan" : item.status + " by " + format.formatNumber(Math.abs(item.gap)),
        item.percent === null ? "" : format.formatNumber(item.percent) + "%",
        item.actual === null ? "" : format.formatCount(item.remaining),
      ];
      if (rest) cells.push(item.actual === null ? "" : tenth(format, item.pacePerMonth), item.actual === null ? "" : tenth(format, item.pacePerWeek), tenth(format, item.planPerMonth));
      return cells;
    });
    return { headers: headers, rows: rows };
  }

  // Open pipeline: one row for each stage, with what is open, what it
  // should become, and what still has to be created.
  function pipelineTable(result, format) {
    var last = result.pipeline.last;
    var rows = result.pipeline.rows.map(function (item, index) {
      var won = index === result.pipeline.rows.length - 1;
      return [
        item.name,
        format.formatCount(item.plan),
        won ? "" : plain(format, item.open).replace("Not set", ""),
        won || item.rateToWon === null ? "" : format.formatRate(item.rateToWon),
        won || item.open === null ? "" : money(format, item.becomes),
        won || item.counted === null ? "" : format.formatNumber(item.counted),
        format.formatCount(item.still),
      ];
    });
    return {
      headers: ["Stage", "Plan needs", "Open now", "Rate from here to " + last, "Should become " + last, "Open here or later, counted here", "Still to create"],
      rows: rows,
    };
  }

  // The creation calendar: one row for each calendar month, one column for
  // each stage. The last cell of each row says when the month is before the
  // period or already over.
  function calendarTable(result, format) {
    var calendar = result.calendar;
    var headers = ["Create in"].concat(result.stages.map(function (stage) {
      return stage.name;
    })).concat(["Note"]);
    var rows = calendar.rows.map(function (item) {
      return [item.label].concat(item.counts.map(format.formatCount)).concat([item.note]);
    });
    if (calendar.before) rows.push(["Before the period starts"].concat(calendar.before.counts.map(format.formatCount)).concat([""]));
    rows.push([calendar.afterOpen ? "Still to create" : "Whole plan"].concat(calendar.total.counts.map(format.formatCount)).concat([""]));
    return { headers: headers, rows: rows, totals: calendar.before ? 2 : 1 };
  }

  // The capacity check by calendar month, for the stage that is checked.
  function capacityTable(result, format) {
    var capacity = result.capacity;
    var withMax = capacity.max !== null;
    var headers = ["Create in", capacity.name, "For each rep each week"];
    if (withMax) headers.push("Against the maximum of " + format.formatNumber(capacity.max));
    var rows = capacity.months.map(function (item) {
      var cells = [item.label, format.formatCount(item.count), item.perRepWeek === null ? "" : format.formatNumber(item.perRepWeek, 1)];
      if (withMax) cells.push(item.over === null ? "" : item.over ? "Over by " + format.formatNumber(item.by, 1) : "Within");
      return cells;
    });
    return { headers: headers, rows: rows };
  }

  function row(cells) {
    return "| " + cells.join(" | ") + " |";
  }

  function table(headers, rows) {
    return [row(headers), row(headers.map(function () {
      return "---";
    }))].concat(rows.map(row));
  }

  // A table whose every cell may hold a typed name.
  function escapedTable(made) {
    return table(made.headers.map(function (header) {
      return esc(header);
    }), made.rows.map(function (cells) {
      return cells.map(function (cell) {
        return esc(cell);
      });
    }));
  }

  // The Markdown summary.
  function buildSummary(result, format) {
    var top = result.top;
    var lines = ["## " + TITLE, "", DISCLAIMER, "", esc(basisLine(result, format)), ""];
    lines.push("- **Deals needed:** " + format.formatCount(result.deals) + (result.dealsNote ? " (" + result.dealsNote.replace(/\.$/, "") + ")" : ""));
    lines.push("- **" + esc(top.name) + " count needed:** " + format.formatCount(top.count));
    lines.push("- **Full cycle:** " + format.formatNumber(result.cycleDays) + " days from " + esc(top.name) + " to " + esc(result.stages[result.stages.length - 1].name));

    if (result.problems.length > 0) {
      lines.push("", "### What is missing", "");
      result.problems.forEach(function (problem) {
        lines.push("- " + esc(problem));
      });
    }
    if (result.warnings.length > 0) {
      lines.push("", "### Warnings", "");
      result.warnings.forEach(function (warning) {
        lines.push("- " + esc(warning));
      });
    }

    var hasReps = result.reps !== null;
    var headers = ["Stage", "Rate to next stage", "Needed", "Per month", "Per week"];
    if (hasReps) headers.push("Per rep");
    lines.push("", "### Needed at each stage", "");
    lines = lines.concat(table(headers, result.stages.map(function (stage, index) {
      var cells = [
        esc(stage.name),
        index === result.stages.length - 1 ? "" : format.formatRate(stage.rate),
        format.formatCount(stage.count),
        tenth(format, stage.perMonth),
        tenth(format, stage.perWeek),
      ];
      if (hasReps) cells.push(tenth(format, stage.perRep));
      return cells;
    })));

    if (result.period.start) {
      lines.push("", "### Create by dates", "", "The latest date each stage's volume must exist for the deals to close by " + format.formatDate(result.period.end) + ".", "");
      lines = lines.concat(table(["Stage", "Days to next stage", "Days before the period ends", "Create by", "Note"], result.stages.map(function (stage, index) {
        return [
          esc(stage.name),
          index === result.stages.length - 1 ? "" : stage.days === null ? "Not set" : format.formatNumber(stage.days),
          format.formatNumber(stage.daysToClose),
          format.formatDate(stage.createBy),
          stage.note,
        ];
      })));
    }

    if (result.split.active) {
      var sources = result.split.sources;
      lines.push("", "### By source", "");
      lines = lines.concat(table(["Stage"].concat(sources.map(function (source) {
        return esc(source.name) + " (" + format.formatNumber(source.share) + "%" + (source.own ? ", own rates" : "") + ")";
      })).concat(["Total"]), result.stages.map(function (stage, index) {
        return [esc(stage.name)].concat(sources.map(function (source) {
          return format.formatCount(source.counts[index]);
        })).concat([format.formatCount(stage.count)]);
      })));
    }

    if (result.split.active) {
      lines.push("", "### Each source's own funnel", "");
      lines = lines.concat(escapedTable(sourceTable(result, format)));
      lines.push("", "The rate each source uses at each step:", "");
      lines = lines.concat(escapedTable(sourceRatesTable(result, format)));
      lines.push("");
      result.split.notes.forEach(function (note) {
        lines.push("- " + esc(note));
      });
      lines.push("", SOURCE_NOTE);
    }

    if (result.progress.active) {
      lines.push("", "### Actuals so far against the plan", "");
      if (!result.progress.compared) lines.push(esc(result.progress.note));
      else {
        lines.push(esc(result.progress.basis), "");
        lines.push(esc(result.progress.sentence || result.progress.note), "");
        lines = lines.concat(escapedTable(progressTable(result, format)));
        lines.push("", PROGRESS_NOTE);
      }
    }

    if (result.monthly.show) {
      var byMonth = monthTable(result, format);
      lines.push("", "### By month", "", esc(result.monthly.note), "");
      lines = lines.concat(table(byMonth.headers.map(function (header) {
        return esc(header);
      }), byMonth.rows.map(function (cells) {
        return cells.map(function (cell) {
          return esc(cell);
        });
      })));
      lines.push("", MONTH_NOTE);
    }

    if (result.pipeline.active) {
      lines.push("", "### Open pipeline already in hand", "");
      if (!result.pipeline.usable) lines.push(esc(result.pipeline.note));
      else {
        lines.push(esc(result.pipeline.sentence || result.pipeline.note), "");
        lines = lines.concat(escapedTable(pipelineTable(result, format)));
        if (result.pipeline.lines.length > 0) {
          lines.push("", "The arithmetic, at full precision:", "");
          result.pipeline.lines.forEach(function (line) {
            lines.push("- " + esc(line));
          });
        }
        if (result.pipeline.notes.length > 0) {
          lines.push("");
          result.pipeline.notes.forEach(function (note) {
            lines.push("- " + esc(note));
          });
        }
        lines.push("", PIPELINE_NOTE);
      }
    }

    if (result.calendar.show) {
      lines.push("", "### Creation calendar", "", esc(result.calendar.note), "");
      lines = lines.concat(escapedTable(calendarTable(result, format)));
      if (result.calendar.sentences.length > 0) {
        lines.push("");
        result.calendar.sentences.forEach(function (sentence) {
          lines.push("- " + esc(sentence));
        });
      }
      lines.push("", CALENDAR_NOTE);
    }

    if (result.capacity.active) {
      lines.push("", "### Capacity check", "");
      if (!result.capacity.compared) lines.push(esc(result.capacity.note));
      else {
        lines.push(esc(result.capacity.sentence), "", esc(result.capacity.basis));
        if (result.capacity.months.length > 0) {
          lines.push("", esc(result.capacity.monthSentence), "");
          lines = lines.concat(escapedTable(capacityTable(result, format)));
        }
        lines.push("", CAPACITY_NOTE);
      }
    }

    if (result.spend.active) {
      lines.push("", "### Spend needed", "");
      if (result.spend.total === null) lines.push(esc(result.spend.note));
      else {
        lines.push(esc(result.spend.sentence));
        if (result.spend.whatIf) lines.push("", esc(result.spend.whatIf.sentence));
        if (result.split.active) {
          var bySource = spendTable(result, format);
          lines.push("");
          lines = lines.concat(table(bySource.headers.map(function (header) {
            return esc(header);
          }), bySource.rows.map(function (cells) {
            return cells.map(function (cell) {
              return esc(cell);
            });
          })));
        }
      }
      lines.push("", SPEND_NOTE);
    }

    var sensitivity = result.sensitivity;
    if (sensitivity.points !== null) {
      var points = format.formatNumber(sensitivity.points);
      lines.push("", "### Sensitivity", "", esc(sensitivity.sentence), "");
      lines = lines.concat(table(
        ["Step", "Rate now", esc(top.name) + " at " + points + " points lower", "Change", esc(top.name) + " at " + points + " points higher", "Change"],
        sensitivity.rows.map(function (item) {
          return [
            esc(item.from) + " to " + esc(item.to),
            format.formatRate(item.rate),
            item.down ? format.formatCount(item.down.count) : "Not possible",
            item.down ? signed(format, item.down.change) : "",
            item.up ? format.formatCount(item.up.count) : "Not possible",
            item.up ? signed(format, item.up.change) : "",
          ];
        })
      ));
    }

    if (result.whatIf.active) {
      lines.push("", "### What if", "");
      if (result.whatIf.changes) lines.push(esc(result.whatIf.changes), "");
      lines.push(esc(result.whatIf.sentence), "");
      lines = lines.concat(table(["Stage", "Base", "What if", "Change"], result.whatIf.stages.map(function (stage) {
        return [esc(stage.name), format.formatCount(stage.base), format.formatCount(stage.count), signed(format, stage.change)];
      })));
    }

    lines.push("", ROUNDING);
    return lines.join("\n") + "\n";
  }

  var CSV_HEADERS = [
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
  ];

  function blank(value) {
    return value === null || value === undefined ? "" : value;
  }

  // One row for each stage, under one header row. Numbers stay numbers.
  // csv.js makes every text cell safe before it is written.
  function buildCsvRows(result) {
    var sources = result.split.active ? result.split.sources : [];
    var headers = CSV_HEADERS.slice();
    sources.forEach(function (source) {
      headers.push(source.name + " needed");
    });
    if (result.whatIf.active) headers.push("What if needed", "What if change");
    var rows = [headers];
    result.stages.forEach(function (stage, index) {
      var cells = [
        stage.name,
        blank(stage.rate),
        blank(stage.days),
        blank(stage.exact),
        blank(stage.count),
        blank(stage.perMonth),
        blank(stage.perWeek),
        blank(stage.perRep),
        stage.daysToClose,
        blank(stage.createBy),
        stage.note,
      ];
      sources.forEach(function (source) {
        cells.push(blank(source.counts[index]));
      });
      if (result.whatIf.active) cells.push(blank(result.whatIf.stages[index].count), blank(result.whatIf.stages[index].change));
      rows.push(cells);
    });

    // Two more blocks follow the stage rows, each after an empty row, when
    // there is something to put in them: the months, and the spend.
    if (result.monthly.show) {
      var withSpend = result.spend.total !== null;
      var monthHeaders = ["Month", "Share %"];
      result.stages.forEach(function (stage) {
        monthHeaders.push(stage.name + " needed");
      });
      if (withSpend) monthHeaders.push("Spend");
      rows.push([], monthHeaders);
      result.monthly.months.forEach(function (month) {
        var cells = [month.label, month.percent].concat(month.counts.map(blank));
        if (withSpend) cells.push(blank(month.spend));
        rows.push(cells);
      });
    }
    if (result.spend.total !== null) {
      var unit = result.spend.unit;
      rows.push([], ["Spend", "Share of target %", "Cost for each " + unit, unit + " needed (exact)", "Spend"]);
      result.spend.sources.forEach(function (source) {
        rows.push([source.name, source.share, blank(source.cost), blank(source.exact), blank(source.spend)]);
      });
      if (result.spend.sources.length > 1) rows.push(["Total", "", "", blank(result.top.exact), result.spend.total]);
      rows.push(["Implied cost for each deal", "", "", "", result.spend.perDeal]);
      if (result.spend.whatIf) rows.push(["What if total", "", "", "", result.spend.whatIf.total]);
    }
    // Two more optional blocks: each source as a funnel of its own, and the
    // actuals so far against the plan.
    if (result.split.active) {
      var names = result.stages.map(function (stage) {
        return stage.name;
      });
      var sourceHeaders = ["Source", "Share of target %", "Revenue", names[names.length - 1] + " needed (exact)"];
      for (var step = 0; step < names.length - 1; step++) sourceHeaders.push(names[step] + " to " + names[step + 1] + " rate %");
      sourceHeaders.push(names[0] + " to " + names[names.length - 1] + " rate %", names[0] + " for each " + names[names.length - 1], names[0] + " needed (exact)", "Share of all " + names[0] + " %");
      rows.push([], sourceHeaders);
      result.split.sources.forEach(function (source) {
        rows.push([source.name, source.share, blank(source.revenue), blank(source.dealsExact)].concat(source.rates.map(blank)).concat([
          blank(source.overallRate), blank(source.perDeal), blank(source.exact[0]), blank(source.topShare),
        ]));
      });
    }
    if (result.progress.compared) {
      var left = result.progress.monthsLeft;
      rows.push([], [
        "Actuals so far", "Months done", "Months left", "Planned by now (exact)", "Planned by now (rounded up)", "Actual so far", "Ahead or behind",
        "Of plan to date %", "Still needed (exact)", "Needed a month from here", "Needed a week from here", "Planned a month from here",
      ]);
      result.progress.rows.forEach(function (item) {
        rows.push([
          item.name, result.progress.monthsDone, left, blank(item.plannedExact), blank(item.planned), blank(item.actual), blank(item.gap),
          blank(item.percent), blank(item.remainingExact), blank(item.pacePerMonth), blank(item.pacePerWeek), blank(item.planPerMonth),
        ]);
      });
    }
    // Three more optional blocks, always after everything that was there
    // before them: the open pipeline, the creation calendar and the capacity
    // check.
    if (result.pipeline.usable) {
      var won = result.pipeline.last;
      rows.push([], [
        "Open pipeline", "Plan needs (exact)", "Open now", "Rate from here to " + won + " %", "Should become " + won,
        "Open here or later, counted here", "Still to create (exact)", "Still to create (rounded up)",
      ]);
      result.pipeline.rows.forEach(function (item) {
        rows.push([item.name, blank(item.planExact), blank(item.open), blank(item.rateToWon), blank(item.becomes), blank(item.counted), blank(item.stillExact), blank(item.still)]);
      });
    }
    if (result.calendar.show) {
      var calendarHeaders = ["Creation calendar"];
      result.stages.forEach(function (stage) {
        calendarHeaders.push(stage.name + " to create (exact)");
      });
      calendarHeaders.push("Calendar note");
      rows.push([], calendarHeaders);
      result.calendar.rows.forEach(function (item) {
        rows.push([item.label].concat(item.exact.map(blank)).concat([item.note]));
      });
      rows.push([result.calendar.afterOpen ? "Still to create" : "Whole plan"].concat(result.calendar.total.exact.map(blank)).concat([""]));
    }
    if (result.capacity.compared) {
      var checked = result.capacity;
      rows.push([], ["Capacity check", checked.name + " to create (exact)", "For each rep each week (exact)", "Maximum typed", "Over the maximum", "Over by"]);
      var capacityRow = function (label, exact, each, over, by) {
        rows.push([label, blank(exact), blank(each), blank(checked.max), over === null ? "" : over ? "Yes" : "No", blank(by)]);
      };
      capacityRow("Whole " + result.period.name, checked.exact, checked.perRepWeekExact, checked.over, checked.by);
      checked.months.forEach(function (item) {
        capacityRow(item.label, item.exact, item.perRepWeekExact, item.over, item.by);
      });
    }
    // Every row is as wide as the widest, so the file is a clean grid.
    var width = rows.reduce(function (most, cells) {
      return Math.max(most, cells.length);
    }, 0);
    rows.forEach(function (cells) {
      while (cells.length < width) cells.push("");
    });
    return rows;
  }

  var api = {
    TITLE: TITLE,
    DISCLAIMER: DISCLAIMER,
    ROUNDING: ROUNDING,
    CSV_HEADERS: CSV_HEADERS,
    MONTH_NOTE: MONTH_NOTE,
    SPEND_NOTE: SPEND_NOTE,
    PROGRESS_NOTE: PROGRESS_NOTE,
    SOURCE_NOTE: SOURCE_NOTE,
    PIPELINE_NOTE: PIPELINE_NOTE,
    CALENDAR_NOTE: CALENDAR_NOTE,
    CAPACITY_NOTE: CAPACITY_NOTE,
    pipelineTable: pipelineTable,
    calendarTable: calendarTable,
    capacityTable: capacityTable,
    sourceTable: sourceTable,
    sourceRatesTable: sourceRatesTable,
    progressTable: progressTable,
    monthTable: monthTable,
    spendTable: spendTable,
    escapeMarkdown: escapeMarkdown,
    basisLine: basisLine,
    signed: signed,
    buildSummary: buildSummary,
    buildCsvRows: buildCsvRows,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RevFunnelReport = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
