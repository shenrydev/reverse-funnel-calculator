// Builds the text the page hands out: the Markdown summary and the rows of
// the CSV download. Pure data in, pure text out: no DOM and no network.
// `result` is what funnel.js compute() returned and `format` is funnel.js
// itself, which holds the number and date formats. Every typed name is
// escaped before it goes into Markdown, so a stage or source name cannot add
// Markdown or HTML, break a table, or become a link. A bare email address
// would be turned into a mailto link, so "@" is escaped as well.
(function (root) {
  "use strict";

  var TITLE = "Reverse Funnel Calculator";
  var DISCLAIMER =
    "This is planning arithmetic from the numbers typed in. It is not a forecast and it is not a benchmark.";
  var ROUNDING =
    "Every figure is worked out at full precision. Counts are rounded up to a whole number only when shown, and each count is rounded up on its own, so multiplying two shown counts can be off by one. Per month, per week and per rep figures are rounded up to one decimal. A change is the difference between two shown counts.";

  var MONTH_NOTE =
    "Each month gets its share of every stage's count, rounded up on its own, so a column can add up to a little more than its total. The weights do not move the create by dates, which are for the period as a whole. Read this as a split of the volume, not as a calendar of when to create it.";
  var SPEND_NOTE =
    "Spend is the exact count needed at the top of the funnel times the cost typed in. It is arithmetic from your own cost. It is not a budget, a quote or a forecast of what that volume will cost.";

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
      .replace(/[|`*_\[\]~#@]/g, "\\$&")
      .replace(/\b(https?|ftp|mailto):/gi, "$1\\:")
      .replace(/\bwww\./gi, function (match) {
        return match.slice(0, 3) + "\\.";
      });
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

  function row(cells) {
    return "| " + cells.join(" | ") + " |";
  }

  function table(headers, rows) {
    return [row(headers), row(headers.map(function () {
      return "---";
    }))].concat(rows.map(row));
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
