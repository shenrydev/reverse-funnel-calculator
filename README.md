# Reverse Funnel Calculator

[![Tests](https://github.com/shenrydev/reverse-funnel-calculator/actions/workflows/test.yml/badge.svg)](https://github.com/shenrydev/reverse-funnel-calculator/actions/workflows/test.yml)

Start from a revenue target and work backwards. See how many deals, opportunities, meetings, qualified leads and raw leads it takes, and the latest date each of them must exist for the deals to close inside the period.

It runs entirely in your browser. No signup, no API keys, no tracking.

**[Try the live demo](https://shenrydev.github.io/reverse-funnel-calculator/)**

## Screenshot

[![The results for the built-in example: 28 deals needed, three warnings about dates, a funnel chart of the five stages with the what-if as a thin second bar, a table of the count needed at each stage per month, per week and per rep, and a table of create by dates with two of them flagged](screenshot.png)](https://shenrydev.github.io/reverse-funnel-calculator/)

The built-in example, with made-up numbers, at 1280 pixels wide.

## What it does

- **Deals needed:** the revenue target divided by the average deal size, rounded up, with the division shown.
- **The count at every stage:** worked back from the deals through each conversion rate, with a per month, per week and per rep figure for each stage.
- **Your own stages:** the page opens with five example stage names (Lead, Qualified lead, Meeting, Opportunity, Closed won). Rename, add or remove them. A funnel can have 2 to 8 stages.
- **Full cycle:** the days between each pair of stages, added up.
- **Create by dates:** the latest date each stage's volume must exist for the deals to close inside the period, with a clear warning when that date is already in the past or falls before the period starts.
- **Sources:** split the target across up to 4 sources, such as inbound, outbound and partner. Each source has its share of revenue, and its own conversion rates if you tick "Different rates for this source".
- **Sensitivity:** a table of how the top of the funnel changes when each rate moves up or down by a number of points you set, and one sentence that names the step that matters most.
- **What if:** a second scenario, such as a better close rate or a larger deal, side by side with the first, with the difference at every stage.
- **Monthly weighting, for a seasonal business:** for a quarter or a year, give each month a weight. A table of month by stage shows the count each month carries. The weights are normalised, so 2, 3 and 5 mean the same as 20, 30 and 50. Leave them blank for an even split.
- **Spend needed:** type what one lead costs you, overall or for each source, and see the spend the plan implies in total, for each month and for each source, and the cost that works out to for each deal. It is arithmetic from your own cost.
- **A funnel chart and a table:** the chart is drawn by the page itself, and the same numbers are in a table under it and in the chart's text description.
- **Says what is missing:** a blank rate or a rate of 0% never produces a wrong number. The stages that depend on it show "Not available" and the page says which rate to fill in.
- **Copy summary as Markdown, Download CSV, Print, and Copy link to these inputs.**
- **Load an example and Clear:** try it with made-up numbers, then start again.
- **Keyboard and screen reader friendly:** every field has a label, every table can be reached and scrolled from the keyboard, and it works on a phone 360 pixels wide.

## Use it

Open the [live demo](https://shenrydev.github.io/reverse-funnel-calculator/), or download this repository and open `index.html`. There is nothing to install and nothing to build.

1. Type the revenue target, the average deal size, the period and its first day.
2. For each stage, type the share that moves on to the next stage. Add the days that step takes if you know it.
3. Read the results below the fields. They update as you type.

Use any one currency and leave out the symbol. Every number the page opens with or loads as an example is a placeholder to replace, not a typical figure.

## How it is worked out

- **Deals needed** = revenue target / average deal size, rounded up to a whole deal.
- **Count at a stage** = count at the next stage / the rate between them. It starts from the exact deals figure and works back to the top, one stage at a time.
- **Per month** = count / months in the period (1, 3 or 12). **Per week** = count / weeks in the period, with a year taken as 52 weeks, so a quarter is 13 weeks and a month is 4.33. **Per rep** = count / reps, for the whole period.
- **Full cycle** = the days between every pair of stages, added up. A blank counts as 0 days.
- **Create by** = the last day of the period, minus the days from that stage to the won deal. The last day of the period is the day before the same date 1, 3 or 12 months after the first day.
- **Sources:** each source gets its share of the revenue target and is worked back on its own, with the main rates or its own. A stage's total is the sum across sources. Shares that add up to less than 100% leave the rest at the main rates, shown as "Unassigned". Shares that add up to more than 100% are reported and the split is left out.
- **Sensitivity:** one step's rate is moved up and down by the number of points you set, in every source at once, and the top of the funnel is worked out again. A point is one percent of the stage before, so 20% up 5 points is 25%. A move that would take a rate to 0% or below, or over 100%, is shown as "Not possible". The step that matters most is the one where the same gain cuts the top of the funnel the most.
- **What if:** the same math with the rates and the deal size you changed. A source with its own rates moves by the same number of points as the main rate did.
- **By month:** a month's share = its weight / the sum of the weights. A month's count at a stage = the stage's exact count x that share. With no weights each month's share is 1 / the months in the period. A period of one month has nothing to weight.
- **Spend** = the exact count at the first stage x the cost you typed for one of them. When the target is split, each source's count is multiplied by its own cost, or by the overall cost if it has none, and the results are added up. A month's spend = the total x that month's share. **Cost for each deal** = spend / the exact deals figure. The what-if's spend is the same sum with the what-if's counts.

### Odd weights and costs

- **Every weight blank:** an even split. The by month table then only appears if there is a spend to split.
- **Some weights blank:** once any month has a weight, a blank month counts as 0 and gets none of the volume. The page names the months.
- **A weight that is negative or not a number:** counts as 0, and the page names the month.
- **Every weight 0:** there is nothing to split by, so the months are split evenly and the page says so.
- **A cost of 0:** a real answer. That volume adds no spend.
- **A cost that is negative or not a number:** left out and reported. A source then uses the overall cost if there is one.
- **A source with no cost and no overall cost:** the total cannot be worked out, so no spend is shown and the page names the source. It never fills the gap with a guess.

### Rounding

Every figure is worked out at full precision. Nothing is rounded along the way.

- A count is rounded up to a whole number only when it is shown, and each count is rounded up on its own from its exact figure. Stage counts start from the exact deals figure, not the rounded one. So a shown count times a shown rate can be off by one from the next shown count.
- A figure that is a whole number apart from floating point error is not rounded up. 21 deals at a 35% rate is 60, not 61, although a computer works out 21 / 0.35 as 60.00000000000001.
- Per month, per week and per rep figures are rounded up to one decimal.
- A change, in the sensitivity and what-if tables, is one shown count minus the other shown count.
- A month's count is rounded up on its own from its exact figure, so a column of the by month table can add up to a little more than its total.
- Spend is never rounded up. It comes from the exact count, not the shown one, so it can be slightly less than the shown count times the cost. It is shown to two decimals. The months and the sources add up to the total.
- A create by date uses whole days. Part of a day is rounded up, so the date is never late.
- The CSV download has both the exact figure and the rounded up count for each stage. When there are weights or a spend, the months and the spend follow the stage rows as two more blocks.

## The example

"Load an example" fills in made-up numbers: a revenue target of 500,000 in one quarter, an average deal size of 18,000, 4 reps, five stages, monthly weights and a cost for each lead. The quarter is always the next calendar quarter, so the example does not go stale. The figures below are from a run on December 29, 2026, when that quarter starts on January 1, 2027.

500,000 / 18,000 = 27.7778, rounded up to 28 because part of a deal cannot be closed.

| Stage | Needed | Per week | Create by | What if |
|---|---|---|---|---|
| Lead | 4,546 | 349.7 | Dec 25, 2026 | 3,663 |
| Qualified lead | 720 | 55.4 | Dec 30, 2026 | 583 |
| Meeting | 261 | 20.1 | Jan 9, 2027 | 211 |
| Opportunity | 131 | 10.1 | Jan 30, 2027 | 106 |
| Closed won | 28 | 2.2 | Mar 31, 2027 | 28 |

The main rates are 25%, 40%, 50% and 22%, and the steps take 5, 10, 21 and 60 days. That is a full cycle of 96 days against a period of 90 days, so the page warns that the leads and the qualified leads must exist before the quarter starts.

The target is split across three sources:

| Source | Share | Rates | Leads | Deals |
|---|---|---|---|---|
| Inbound | 50% | The main rates | 1,263 | 14 |
| Outbound | 30% | Its own | 2,778 | 9 |
| Partner | 20% | The main rates | 506 | 6 |

Each source is rounded up on its own, so the three deal counts add up to 29 while the total is 28.

The sensitivity table moves each rate by 5 points. The step that matters most is Lead to Qualified lead. Raising it by 5 points in every source, from 25% to 30%, cuts the Lead count needed from 4,546 to 3,325, which is 1,221 fewer.

The what-if raises the close rate from 22% to 27%. The what-if needs a Lead count of 3,663, which is 883 fewer than the base of 4,546.

The months are weighted 20, 30 and 50. The weights add up to 100. Each month's share is its weight divided by 100.

| Month | Share | Lead | Qualified lead | Meeting | Opportunity | Closed won | Spend |
|---|---|---|---|---|---|---|---|
| Jan 2027 | 20% | 910 | 144 | 53 | 27 | 6 | 47,474.75 |
| Feb 2027 | 30% | 1,364 | 216 | 79 | 40 | 9 | 71,212.12 |
| Mar 2027 | 50% | 2,273 | 360 | 131 | 66 | 14 | 118,686.87 |
| Whole period | 100% | 4,546 | 720 | 261 | 131 | 28 | 237,373.74 |

The example's cost is 40 for each lead, and 60 for an outbound one. Like every number in the example, those are made up.

| Source | Cost for each Lead | Lead needed | Spend |
|---|---|---|---|
| Inbound | 40 (overall) | 1,263 | 50,505.05 |
| Outbound | 60 | 2,778 | 166,666.67 |
| Partner | 40 (overall) | 506 | 20,202.02 |
| Total |  | 4,546 | 237,373.74 |

At the cost you typed, the plan implies a spend of 237,373.74 for the quarter. That is 8,545.45 for each deal: 237,373.74 / 27.7778 deals. In the what-if the spend is 190,946.5, which is 46,427.24 less than the base. That is 6,874.07 for each deal.

## Privacy

Nothing you type is sent anywhere, and the browser enforces that.

- There is no server, no login, no cookies, no storage and no analytics.
- The address bar does not change while you type. A link with your inputs is only built when you press "Copy link to these inputs".
- The inputs in a link sit after the `#`, the part of an address a browser never sends to a server. When someone opens the link, the page reads the inputs and removes them from the address.

Details and how to check it yourself are in [SECURITY.md](SECURITY.md).

## Limits

- It is arithmetic, not a forecast. The answer is only as good as the rates you type.
- It is not a benchmark. There is no data about other companies in it, and no rate on the page says what a rate should be.
- Every deal is treated as the average size, and every stage as taking its average days. Real deals vary, and a few large or slow ones can move the result.
- Rates are treated as fixed. In practice a rate often drops when volume is pushed up, so the top of the funnel may need to be larger than shown.
- The revenue target is all new deals. The tool does not know about pipeline you already have, renewals or expansion. Take those off the target first.
- A create by date is the latest date for the last of a stage's volume. Most of the volume has to exist earlier.
- Create by dates count calendar days, not working days, and take no account of holidays.
- Stage days are the same for every source. Only the rates can differ by source.
- Monthly weights are your own guess at the season. The tool has no data that says what a season looks like, and it does not check the weights against anything.
- The weights split the volume. They do not move the create by dates, which are for the period as a whole, so the by month table is a split and not a calendar of when to create each lead.
- Every stage is split by the same weights. A real funnel lags: the leads behind a strong month's deals come in earlier.
- Spend is arithmetic from the cost you type. It is not a budget, a quote or a forecast of what leads will cost.
- The cost is taken as the same for every lead, however many you need. In practice the next lead often costs more than the last one, so the spend may need to be larger than shown.
- Spend covers the first stage only, at the cost you typed. It leaves out pay, tools, and anything spent further down the funnel.
- The cost for each deal is the spend divided by the deals needed. It is not a full cost of winning a customer.
- Per rep figures divide evenly. They do not know about ramp, territories or time off.
- A stage or source name can be up to 40 characters.
- A shared link carries every input, the revenue target and any cost included. Anyone who has the link can read them.
- Nothing is saved. Close or reload the page and the numbers are gone, unless you copied a link or downloaded the file.

## Security

Nothing you type is sent anywhere, and the browser enforces that. Shared links carry the inputs in the link itself. Details and how to verify it are in [SECURITY.md](SECURITY.md).

## Run the tests

Needs Node 20 or newer. No install step.

```bash
node --test
```

There are 536 tests. They run on Linux and Windows on every push.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `funnel.js` | The math: numbers, rounding, dates, the funnel, sources, sensitivity, the what-if, monthly weights, spend and the example. No DOM |
| `share.js` | Packs the inputs into a link and reads them back, refusing anything malformed |
| `report.js` | Builds the Markdown summary and the CSV rows, and escapes every typed name |
| `csv.js` | Writes CSV text and makes formula cells safe |
| `chart.js` | Draws the funnel as plain SVG bars |
| `app.js` | Builds the fields on the page and connects them to the math |
| `guard.js` | Keeps the page hidden if another site tries to embed it |
| `style.css` | Styles, light and dark, and the print layout |
| `test/funnel.test.js` | Tests for the math, with zero, blank, huge, negative and non-numeric input |
| `test/share.test.js` | Tests for the link, with hostile input |
| `test/report.test.js` | Tests for the Markdown summary |
| `test/csv.test.js` | Tests for the CSV writer and the download's rows |
| `test/security.test.js` | Tests that the security promises still hold, including a run of the page's scripts against hostile links and hostile names |

## More free GTM tools

This is one of a series of open source tools. Each one is free, has no signup, and keeps your data on your machine.

| Tool | What it does | Code |
|---|---|---|
| [Speed-to-Lead Calculator](https://seankhenry.com/tools/speed-to-lead-calculator) | How fast your team answers new leads, and what the delay costs. Runs in the browser. | [Source](https://github.com/shenrydev/speed-to-lead-calculator) |
| [CRM Dedupe Auditor](https://seankhenry.com/tools/crm-dedupe-auditor) | Finds likely duplicate records in a CRM export and says why each pair matched. Runs in the browser. | [Source](https://github.com/shenrydev/crm-dedupe-auditor) |
| [Rev Share and Payout Calculator](https://seankhenry.com/tools/rev-share-payout-calculator) | Partner payouts, tiers, holds and statements from one file. Runs in the browser. | [Source](https://github.com/shenrydev/rev-share-payout-calculator) |
| [Dedupe CLI](https://seankhenry.com/tools/dedupe-cli) | Finds duplicate records in a CRM export from the command line, and writes a cleaned copy. | [Source](https://github.com/shenrydev/Dedupe-CLI) |
| [GTM Agent Skills](https://seankhenry.com/tools/gtm-agent-skills) | Twelve skills that teach a coding agent common RevOps jobs. | [Source](https://github.com/shenrydev/gtm-agent-skills) |
| [GTM MCP Server](https://seankhenry.com/tools/gtm-mcp-server) | A read-only local MCP server with thirteen tools for CRM exports. | [Source](https://github.com/shenrydev/GTMMCPserver) |
| [RevOps Plugin for Claude Code](https://seankhenry.com/tools/revops-plugin) | The skills, an analyst agent and the server in one install. | [Source](https://github.com/shenrydev/RevOpspluginforClaudeCode) |
| [Awesome GTM Engineering](https://seankhenry.com/tools/awesome-gtm-engineering) | A curated list of open source GTM tools, with the license on every entry. | [Source](https://github.com/shenrydev/awesome-gtm-engineering) |
| [Agent Guardrail Starter](https://seankhenry.com/tools/agent-guardrail-starter) | A plan, limits, approval, a receipt and an undo between an automated agent and changes to your CRM records. | [Source](https://github.com/shenrydev/agent-guardrail-starter) |
| [GTM Systems Scorecard](https://seankhenry.com/tools/gtm-systems-scorecard) | Grade your go-to-market systems in about five minutes and get a ranked list of your own gaps. Runs in the browser. | [Source](https://github.com/shenrydev/GTM-Systems-Scorecard) |
| [ICP Account Scorer](https://seankhenry.com/tools/icp-account-scorer) | Scores every account in a CSV from 0 to 100 against your ideal customer profile, with a tier and the reasons. Runs in the browser. | [Source](https://github.com/shenrydev/ICP-account-scorer) |
| [Pipeline Coverage Calculator](https://seankhenry.com/tools/pipeline-coverage-calculator) | Whether you have enough pipeline to hit the number, and how much more you need if not. Runs in the browser. | [Source](https://github.com/shenrydev/pipeline-coverage-calculator) |

## Contributing

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports with made-up numbers are the most useful.

## License

[MIT](LICENSE). Built by [Sean Henry](https://seankhenry.com).
