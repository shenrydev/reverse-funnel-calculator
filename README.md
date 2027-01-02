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
- **Each source's own funnel:** sources already carry their own conversion rates, so the results show each one as a funnel of its own: its revenue, its deals, the rate it uses at every step, its rate from the first stage to a won deal, and the lead count that asks for. The page then says whether the sources add up to the plan, where rounding shows more, and what the same target would need at the main rates alone.
- **Actuals so far against the plan:** choose how much of the period is done and type the count each stage has reached. The page shows planned by now against actual, what is still needed, the pace needed for the rest of the period, and which stage is furthest behind. You choose the month, so the page does not read the date for this. Leave it blank and nothing changes.
- **Sensitivity:** a table of how the top of the funnel changes when each rate moves up or down by a number of points you set, and one sentence that names the step that matters most.
- **What if:** a second scenario, such as a better close rate or a larger deal, side by side with the first, with the difference at every stage.
- **Monthly weighting, for a seasonal business:** for a quarter or a year, give each month a weight. A table of month by stage shows the count each month carries. The weights are normalised, so 2, 3 and 5 mean the same as 20, 30 and 50. Leave them blank for an even split.
- **A creation calendar that respects stage lag:** for each stage, how many must be created in which calendar month so the deals close on plan, months before the period starts included. It uses the days between stages and the monthly weights you already typed, and says how much falls before the period and in months that are already over.
- **Open pipeline already in hand:** type how many are open at each stage right now. Each count is carried forward at the remaining rates and taken off what still has to be created, with every line of the arithmetic shown. Leave it blank and nothing changes.
- **Capacity check:** choose a stage and type the most of it one rep can handle in a week, such as meetings held. The page shows the figure for each rep each week, across the period and for each calendar month, and says plainly when the plan needs more than your maximum and by how much. There is no built-in maximum.
- **Spend needed:** type what one lead costs you, overall or for each source, and see the spend the plan implies in total, for each month and for each source, and the cost that works out to for each deal. It is arithmetic from your own cost.
- **A funnel chart and a table:** the chart is drawn by the page itself, and the same numbers are in a table under it and in the chart's text description.
- **Says what is missing:** a blank rate or a rate of 0% never produces a wrong number. The stages that depend on it show "Not available" and the page says which rate to fill in.
- **Copy summary as Markdown, Download CSV, Print, and Copy link to these inputs.** A link holds every number on the page or it is not copied: a value it cannot carry is named, and a value it has to round to 6 decimals is named too.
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
- **Each source's own funnel:** a source's revenue = the target x its share. Its deals = that revenue / the average deal size. Its rate from the first stage to a won deal = its rates multiplied together, and the first stage count for each deal = 1 / that rate. Its share of the first stage = its count / the total. The whole target is also worked back at the main rates alone, with no split, to show what the sources' own rates add or save.
- **Actuals so far:** planned by now = a stage's exact count x the share of the period that is done. That share is the sum of the shares of the months done, by the monthly weights, or months done / months in the period with no weights. Ahead or behind = the count so far - the planned by now count as shown. Of plan to date = the count so far / the exact planned by now figure. Still needed = the stage's exact count - the count so far, and never below 0. Needed a month from here = still needed / the months left, and needed a week = still needed / the weeks left. Planned a month from here = what the plan left for those months / the months left. The stage furthest behind is the one with the lowest share of its plan to date.
- **Sensitivity:** one step's rate is moved up and down by the number of points you set, in every source at once, and the top of the funnel is worked out again. A point is one percent of the stage before, so 20% up 5 points is 25%. A move that would take a rate to 0% or below, or over 100%, is shown as "Not possible". The step that matters most is the one where the same gain cuts the top of the funnel the most.
- **What if:** the same math with the rates and the deal size you changed. A source with its own rates moves by the same number of points as the main rate did.
- **By month:** a month's share = its weight / the sum of the weights. A month's count at a stage = the stage's exact count x that share. With no weights each month's share is 1 / the months in the period. A period of one month has nothing to weight.
- **Creation calendar:** each month's deals, by the monthly weights, are taken to close evenly across the days of that month. A stage's volume for those deals is created its days to the won deal earlier, day for day, and each of those days is counted in its calendar month. So with 60 days from a stage to the won deal, the volume behind the deals of March 1 to March 31, 2027 is created December 31 to January 30, one thirty-first of it each day. The last day a stage is created on is its create by date.
- **Open pipeline:** what an open count should become = the count x the plan's rate from its stage to the won deal. Still to create at a stage = the count the plan needs there - what is open at that stage - what is open at each later stage / the plan's rate from this stage to that one, and never below 0. An open opportunity has already been a meeting, so with a 50% rate from meeting to opportunity it counts as 2 meetings that no longer have to be held. The plan's rate between two stages is the later stage's count needed / the earlier stage's, which is the main rates multiplied together, or the blend of the sources when a source has its own. The first stage still to create is the same figure as working the funnel back from the deals the open pipeline does not cover. With open pipeline typed, the creation calendar and the capacity check use what is still to create, taken off every month in the same proportion.
- **Capacity check:** for each rep each week = the stage's count to create / the weeks in the period / the reps. For one calendar month it is that month's count in the creation calendar / (52 / 12) weeks / the reps. Over by = that figure - the maximum you typed. Reps it takes = the count each week / the maximum.
- **Spend** = the exact count at the first stage x the cost you typed for one of them. When the target is split, each source's count is multiplied by its own cost, or by the overall cost if it has none, and the results are added up. A month's spend = the total x that month's share. **Cost for each deal** = spend / the exact deals figure. The what-if's spend is the same sum with the what-if's counts.

### Odd weights and costs

- **Every weight blank:** an even split. The by month table then only appears if there is a spend to split.
- **Some weights blank:** once any month has a weight, a blank month counts as 0 and gets none of the volume. The page names the months.
- **A weight that is negative or not a number:** counts as 0, and the page names the month.
- **Every weight 0:** there is nothing to split by, so the months are split evenly and the page says so.
- **A cost of 0:** a real answer. That volume adds no spend.
- **A cost that is negative or not a number:** left out and reported. A source then uses the overall cost if there is one.
- **A source with no cost and no overall cost:** the total cannot be worked out, so no spend is shown and the page names the source. It never fills the gap with a guess.

### Odd actuals

- **No month chosen and no counts:** nothing is shown and nothing else changes.
- **Counts but no month chosen:** the page asks for the month. It does not guess from the date.
- **A stage with no count:** it keeps its planned by now figure and is not compared.
- **A count that is negative or not a number:** left out, and the page names the stage.
- **A count of 0:** a real count. The stage is at 0% of its plan to date.
- **Every month done:** the whole plan was due, there is no pace left to give, and the page says how far short the stage furthest behind ended.
- **A period of one month:** the only choice is the whole month.
- **The period is changed:** how much is done is cleared, and so are the monthly weights, because a month of the old period means nothing in the new one. The page says so. The counts are kept.

### Odd open counts and capacity

- **Every open count blank:** nothing is shown and nothing else changes.
- **An open count of 0:** a real count. It takes nothing off.
- **An open count that is negative or not a number:** left out, and the page names the stage.
- **More open than the plan needs:** still to create is 0, never below, and the line of arithmetic says so.
- **Open pipeline that cannot close in time:** if today plus the full days from a stage is after the period ends, the page names the stage. It is still counted. The same goes for open pipeline that would close before the period starts.
- **The last stage:** it has no open count, because a won deal is not open. Every deal still has to be won, so its still to create is the whole plan.
- **No stage chosen for the capacity check:** nothing is shown. A maximum with no stage asks for the stage.
- **No maximum:** the figures are shown and nothing is judged.
- **A maximum of 0, a negative one or text:** nothing is compared with it, and the page says so.
- **No reps:** the capacity check asks for the number of reps.
- **No start date:** there is no creation calendar, and the capacity check gives only the figure across the period.
- **A cycle of many years:** the calendar lists the last 36 calendar months one by one and adds up everything earlier in one row.
- **A stage is added or removed:** each open count and the capacity check stay with their own stage. Removing the stage that is checked clears the choice.

### Rounding

Every figure is worked out at full precision. Nothing is rounded along the way.

- A count is rounded up to a whole number only when it is shown, and each count is rounded up on its own from its exact figure. Stage counts start from the exact deals figure, not the rounded one. So a shown count times a shown rate can be off by one from the next shown count.
- A figure that is a whole number apart from floating point error is not rounded up. 21 deals at a 35% rate is 60, not 61, although a computer works out 21 / 0.35 as 60.00000000000001.
- Per month, per week and per rep figures are rounded up to one decimal.
- A change, in the sensitivity and what-if tables, is one shown count minus the other shown count.
- A month's count is rounded up on its own from its exact figure, so a column of the by month table can add up to a little more than its total.
- Planned by now and still needed are rounded up on their own from their exact figures. The pace figures are rounded up to one decimal. Of plan to date uses the exact planned figure, so it can differ slightly from the count so far divided by the shown one.
- Spend is never rounded up. It comes from the exact count, not the shown one, so it can be slightly less than the shown count times the cost. It is shown to two decimals. The months and the sources add up to the total.
- A cell of the creation calendar is rounded up on its own from its exact figure, so a column can add up to a little more than its total. Still to create is rounded up from its exact figure, not from the shown plan count minus the open count.
- The capacity figures are rounded up to one decimal. Over by is worked out from the exact figure and then rounded up, so it can differ by 0.1 from the shown figure minus the maximum. Whether the plan is over the maximum is decided on the exact figure.
- A create by date uses whole days. Part of a day is rounded up, so the date is never late.
- The CSV download has both the exact figure and the rounded up count for each stage. When there are weights or a spend, the months and the spend follow the stage rows as two more blocks. A block for the sources follows when the target is split, and a block for the actuals when a month is chosen. The open pipeline, the creation calendar and the capacity check each add a block after all of those, so every row that was in the file before them is where it was.

## The example

"Load an example" fills in made-up numbers: a revenue target of 500,000 in one quarter, an average deal size of 18,000, 4 reps, five stages, monthly weights and a cost for each lead. The quarter is always the next calendar quarter, so the example does not go stale. The figures below are from a run on December 30, 2026, when that quarter starts on January 1, 2027.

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

Each source is also shown as a funnel of its own:

| Source | Share | Revenue | Closed won | Rates | Lead to Closed won rate | Lead for each Closed won | Lead needed | Lead per week | Share of all Lead |
|---|---|---|---|---|---|---|---|---|---|
| Inbound | 50% | 250,000 | 14 | The main rates | 1.1% | 90.91 | 1,263 | 97.2 | 27.78% |
| Outbound | 30% | 150,000 | 9 | Its own | 0.3% | 333.33 | 2,778 | 213.7 | 61.11% |
| Partner | 20% | 100,000 | 6 | The main rates | 1.1% | 90.91 | 506 | 38.9 | 11.11% |
| Total | 100% | 500,000 | 28 |  | 0.6111% | 163.64 | 4,546 | 349.7 | 100% |

Under it the page says whether the sources add up to the plan:

- The sources add up to the plan. At full precision their Lead counts sum to 4,545.4545, the figure the total of 4,546 is rounded up from.
- Each source is rounded up on its own, so the shown source counts add up to more than the shown total at Lead (4,547 against 4,546), Qualified lead (721 against 720), Meeting (262 against 261), Opportunity (132 against 131) and Closed won (29 against 28). That is rounding, not extra volume.
- At the main rates alone the whole target would need a Lead count of 2,526. With each source's own rates the plan needs 4,546, which is 2,020 more.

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

The creation calendar puts each stage in the calendar months it has to be created in:

Each month's deals, by the monthly weights, are taken to close evenly across the days of the month. Each stage is created its days to Closed won earlier: Lead 96 days, Qualified lead 91 days, Meeting 81 days and Opportunity 60 days.

| Create in | Lead | Qualified lead | Meeting | Opportunity | Closed won | Note |
|---|---|---|---|---|---|---|
| Sep 2026 | 118 | 0 | 0 | 0 | 0 | Already over, and before the period starts |
| Oct 2026 | 987 | 140 | 34 | 0 | 0 | Already over, and before the period starts |
| Nov 2026 | 1,609 | 233 | 72 | 25 | 0 | Already over, and before the period starts |
| Dec 2026 | 1,833 | 349 | 118 | 43 | 0 | Before the period starts |
| Jan 2027 | 0 | 0 | 38 | 63 | 6 |  |
| Feb 2027 | 0 | 0 | 0 | 0 | 9 |  |
| Mar 2027 | 0 | 0 | 0 | 0 | 14 |  |
| Before the period starts | 4,546 | 720 | 223 | 68 | 0 |  |
| Whole plan | 4,546 | 720 | 261 | 131 | 28 |  |

- To be created in months that end before the period starts on Jan 1, 2027: Lead 4,546, Qualified lead 720, Meeting 223 and Opportunity 68.
- In months that are already over: Lead 2,713, Qualified lead 372, Meeting 105 and Opportunity 25. Whatever of that does not exist yet cannot close on plan at the stage lengths given.

The by month table above puts 910 leads in January. The calendar puts none there: with 96 days from a lead to a won deal, every lead behind this quarter's deals is due before the quarter starts.

### The example with open pipeline and a capacity check

The example has neither. To see them, load the example, type open counts of 200, 50, 30 and 10, choose Meeting as the stage to check and type a maximum of 3. Like every number in the example, those are made up.

Carried forward at the remaining rates, the open pipeline should become 8.49 Closed won. The plan needs 27.7778, so 19.29 still have to come from new Lead. That takes a Lead count of 3,156, not 4,546.

| Stage | Plan needs | Open now | Rate from here to Closed won | Should become Closed won | Open here or later, counted here | Still to create |
|---|---|---|---|---|---|---|
| Lead | 4,546 | 200 | 0.6111% | 1.22 | 1,389.58 | 3,156 |
| Qualified lead | 720 | 50 | 3.8596% | 1.93 | 188.35 | 532 |
| Meeting | 261 | 30 | 10.6796% | 3.2 | 50 | 211 |
| Opportunity | 131 | 10 | 21.3592% | 2.14 | 10 | 121 |
| Closed won | 28 |  |  |  |  | 28 |

The arithmetic, at full precision:

- Lead: 4,545.45 needed - 200 open at this stage - 315.79 (50 open at Qualified lead / 15.8333%) - 524.27 (30 open at Meeting / 5.7222%) - 349.51 (10 open at Opportunity / 2.8611%) = 3,155.88, shown as 3,156.
- Qualified lead: 719.7 needed - 50 open at this stage - 83.01 (30 open at Meeting / 36.1404%) - 55.34 (10 open at Opportunity / 18.0702%) = 531.35, shown as 532.
- Meeting: 260.1 needed - 30 open at this stage - 20 (10 open at Opportunity / 50%) = 210.1, shown as 211.
- Opportunity: 130.05 needed - 10 open at this stage = 120.05, shown as 121.

The page adds two notes:

- A source has its own rates, so the open pipeline is carried at the plan's blended rate for each step: the count needed at the next stage divided by the count needed at this one.
- Counting the full days from its stage, what is open at Lead (96 days) would close after the period ends on Mar 31, 2027. It is still counted, so take off what you do not expect to close in time.

The creation calendar then holds what is still to create, and its last row reads:

| Create in | Lead | Qualified lead | Meeting | Opportunity | Closed won | Note |
|---|---|---|---|---|---|---|
| Still to create | 3,156 | 532 | 211 | 121 | 28 |  |

The capacity check, for Meeting against a maximum of 3:

The plan needs more than the maximum. Spread over the 13 weeks of the quarter, it needs 4.1 Meeting for each rep each week, which is 1.1 more than the maximum of 3 you typed. At 3 a week that volume takes 5.4 reps, and the plan has 4.

210.1 Meeting still to create / 13 weeks / 4 reps = 4.0404 for each rep each week, shown rounded up as 4.1. The 1.1 is rounded up too: 4.0404 - 3 = 1.0404 over the maximum, shown rounded up as 1.1. It is worked out from the exact figure, not from the shown 4.1.

By the creation calendar the busiest month is Dec 2026: 95 Meeting, which is 5.5 for each rep each week. 2 of 7 months need more than the maximum of 3: Nov 2026 (by 0.4) and Dec 2026 (by 2.5).

| Create in | Meeting | For each rep each week | Against the maximum of 3 |
|---|---|---|---|
| Sep 2026 | 0 | 0 | Within |
| Oct 2026 | 28 | 1.6 | Within |
| Nov 2026 | 58 | 3.4 | Over by 0.4 |
| Dec 2026 | 95 | 5.5 | Over by 2.5 |
| Jan 2027 | 31 | 1.8 | Within |
| Feb 2027 | 0 | 0 | Within |
| Mar 2027 | 0 | 0 | Within |

A link to those inputs ends in `&o=200/50/30/10&q=2:3`. A link with neither is the same text it was before they existed.

### The example with actuals

The example has no actuals, because its quarter has not started. To see them, load the example, choose "1 of 3 months" and type counts so far of 800, 150, 30, 20 and 4. Like every number in the example, those are made up.

1 of 3 months is done. 20% of the period's volume was planned by now, by the monthly weights.

| Stage | Planned by now | Actual so far | Ahead or behind | Of plan to date | Still needed | Needed a month from here | Needed a week from here | Planned a month from here |
|---|---|---|---|---|---|---|---|---|
| Lead | 910 | 800 | Behind by 110 | 88% | 3,746 | 1,872.8 | 432.2 | 1,818.2 |
| Qualified lead | 144 | 150 | Ahead by 6 | 104.21% | 570 | 284.9 | 65.8 | 287.9 |
| Meeting | 53 | 30 | Behind by 23 | 57.67% | 231 | 115.1 | 26.6 | 104.1 |
| Opportunity | 27 | 20 | Behind by 7 | 76.89% | 111 | 55.1 | 12.7 | 52.1 |
| Closed won | 6 | 4 | Behind by 2 | 72% | 24 | 11.9 | 2.8 | 11.2 |

Furthest behind is Meeting: 30 so far against 53 planned by now, which is 57.67% of the plan to date and 23 short. To still reach 261 it needs 231 more, which is 115.1 a month for the 2 months left. The plan for those months was 104.1 a month.

A link to those inputs ends in `&r=1:800/150/30/20/4`. A link with no actuals is the same text it was before actuals existed.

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
- The revenue target is all new deals. The tool does not know about renewals or expansion. Take those off the target first. Pipeline you already have counts only when you type it as open pipeline.
- Open pipeline is carried forward at the same rates as new volume. Deals that are already far along often convert at a different rate, and the tool has no way to know yours. Type only what you expect to be worked.
- Open pipeline is one count for each stage, not split by source. When a source has its own rates it is carried at the plan's blended rate.
- Open pipeline is taken off every month of the creation calendar in the same proportion. In practice it closes sooner than new volume, so the early months may need less than shown and the late months more.
- The page does not know how long an open deal has been in its stage. Its check on whether open pipeline can close in time counts the full days from the stage.
- A create by date is the latest date for the last of a stage's volume. Most of the volume has to exist earlier.
- Create by dates count calendar days, not working days, and take no account of holidays.
- Stage days are the same for every source. Only the rates can differ by source.
- Monthly weights are your own guess at the season. The tool has no data that says what a season looks like, and it does not check the weights against anything.
- The by month table is a flat split: every stage gets the same share in the same month. It is kept because the spend and the actuals use it. The creation calendar is the table that respects lag, by moving each stage earlier by its days.
- The creation calendar takes every unit to need exactly the days you typed for each step, and deals to close evenly across the days of each month. Real stage lengths vary, so some volume has to exist earlier than shown.
- The creation calendar needs a start date and the days between stages. With no days typed nothing is moved, and it is the flat split.
- The capacity check compares against the maximum you type and nothing else. The tool holds no figure for what a rep can handle and does not say whether yours is reasonable.
- The capacity check divides the volume evenly across reps and across the weeks of a period or a month, with a month taken as 52 / 12 weeks. It checks one stage at a time and takes each unit of it as the same amount of work.
- The capacity figure across the period divides by the weeks of the period, although much of a stage's volume is created before the period starts. The figures by calendar month are the ones that follow the creation calendar.
- Spend is arithmetic from the cost you type. It is not a budget, a quote or a forecast of what leads will cost.
- The cost is taken as the same for every lead, however many you need. In practice the next lead often costs more than the last one, so the spend may need to be larger than shown.
- Spend covers the first stage only, at the cost you typed. It leaves out pay, tools, and anything spent further down the funnel.
- The cost for each deal is the spend divided by the deals needed. It is not a full cost of winning a customer.
- Actuals so far compare each stage with its own plan, on its own. Still needed takes no credit for a later stage being ahead, and it does not know how much of the volume already created is still on its way down the funnel.
- Later stages lag the earlier ones. A stage near the bottom can be behind early in a period only because its volume has not had time to arrive, so read the stage furthest behind as a place to look, not as a verdict.
- The plan to date splits every stage by the months done. It does not use the create by dates.
- The pace needed is arithmetic from the counts you type. It is not a forecast of where the period will end.
- The page does not read the date to work out how far through the period you are. You choose the month, and only whole months can be chosen.
- A source's rate from the first stage to a won deal is its step rates multiplied together. It says nothing about how long that takes.
- Per rep figures divide evenly. They do not know about ramp, territories or time off.
- A stage or source name can be up to 40 characters.
- A shared link holds numbers of 0 or more with at most 15 digits before the point and 6 after. A number with more decimals is rounded to 6 in the link and the page says which. A value the link cannot hold stops the copy, and the page names the field.
- A shared link carries every input, the revenue target, any cost, any count so far, any open count and any capacity maximum included. Anyone who has the link can read them.
- Nothing is saved. Close or reload the page and the numbers are gone, unless you copied a link or downloaded the file.

## Security

Nothing you type is sent anywhere, and the browser enforces that. Shared links carry the inputs in the link itself. Details and how to verify it are in [SECURITY.md](SECURITY.md).

## Run the tests

Needs Node 20 or newer. No install step.

```bash
node --test
```

There are 817 tests. They run on Linux and Windows on every push.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `funnel.js` | The math: numbers, rounding, dates, the funnel, sources and each one's own funnel, sensitivity, the what-if, monthly weights, spend, actuals so far, open pipeline, the creation calendar, the capacity check and the example. No DOM |
| `share.js` | Packs the inputs into a link and reads them back, refusing anything malformed, and says which fields a link cannot carry |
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

This is one of a series of open source tools. Each one is free, has no signup, and keeps your data on your machine. Three of them can optionally send text you pick to a model provider, with your own key, and only when you turn that on.

| Tool | What it does | Code |
|---|---|---|
| [Speed-to-Lead Calculator](https://seankhenry.com/tools/speed-to-lead-calculator) | How fast your team answers new leads, and what the delay costs. Runs in the browser. | [Source](https://github.com/shenrydev/speed-to-lead-calculator) |
| [CRM Dedupe Auditor](https://seankhenry.com/tools/crm-dedupe-auditor) | Finds likely duplicate records in a CRM export and says why each pair matched. Runs in the browser. | [Source](https://github.com/shenrydev/crm-dedupe-auditor) |
| [Rev Share and Payout Calculator](https://seankhenry.com/tools/rev-share-payout-calculator) | Partner payouts, tiers, holds and statements from one file. Runs in the browser. | [Source](https://github.com/shenrydev/rev-share-payout-calculator) |
| [Dedupe CLI](https://seankhenry.com/tools/dedupe-cli) | Finds duplicate records in a CRM export from the command line, and writes a cleaned copy. | [Source](https://github.com/shenrydev/Dedupe-CLI) |
| [GTM Agent Skills](https://seankhenry.com/tools/gtm-agent-skills) | Skills that teach a coding agent common RevOps jobs. | [Source](https://github.com/shenrydev/gtm-agent-skills) |
| [GTM MCP Server](https://seankhenry.com/tools/gtm-mcp-server) | A read-only local MCP server with tools for CRM exports. | [Source](https://github.com/shenrydev/GTMMCPserver) |
| [RevOps Plugin for Claude Code](https://seankhenry.com/tools/revops-plugin) | The skills, an analyst agent and the server in one install. | [Source](https://github.com/shenrydev/RevOpspluginforClaudeCode) |
| [Awesome GTM Engineering](https://seankhenry.com/tools/awesome-gtm-engineering) | A curated list of open source GTM tools, with the license on every entry. | [Source](https://github.com/shenrydev/awesome-gtm-engineering) |
| [Agent Guardrail Starter](https://seankhenry.com/tools/agent-guardrail-starter) | A plan, limits, approval, a receipt and an undo between an automated agent and changes to your CRM records. | [Source](https://github.com/shenrydev/agent-guardrail-starter) |
| [GTM Systems Scorecard](https://seankhenry.com/tools/gtm-systems-scorecard) | Grade your go-to-market systems in about five minutes and get a ranked list of your own gaps. Runs in the browser. | [Source](https://github.com/shenrydev/GTM-Systems-Scorecard) |
| [ICP Account Scorer](https://seankhenry.com/tools/icp-account-scorer) | Scores every account in a CSV from 0 to 100 against your ideal customer profile, with a tier and the reasons. Runs in the browser. | [Source](https://github.com/shenrydev/ICP-account-scorer) |
| [Pipeline Coverage Calculator](https://seankhenry.com/tools/pipeline-coverage-calculator) | Whether you have enough pipeline to hit the number, and how much more you need if not. Runs in the browser. | [Source](https://github.com/shenrydev/pipeline-coverage-calculator) |
| [Account Research Brief](https://seankhenry.com/tools/account-research-brief) | Paste what you already have about one account and get a one-page brief with fixed sections, every signal quoted from your own text. Runs in the browser. | [Source](https://github.com/shenrydev/account-research-brief) |
| [Call Transcript to CRM Notes](https://seankhenry.com/tools/call-transcript-to-crm-notes) | Paste one sales call transcript and get CRM-ready notes with fixed sections, every next step quoted from the transcript. Runs in the browser. | [Source](https://github.com/shenrydev/call-transcript-to-crm-notes) |
| [Sales Capacity Planner](https://seankhenry.com/tools/sales-capacity-planner) | How many reps you need, hired by when, to hit the number, from your own quota, ramp, attrition and hiring plan. Runs in the browser. | [Source](https://github.com/shenrydev/sales-capacity-planner) |
| [CAC Payback and LTV Calculator](https://seankhenry.com/tools/cac-payback-ltv-calculator) | What a customer costs to win, how long it takes to earn that back, and what a customer is worth, with the definition shown. Runs in the browser. | [Source](https://github.com/shenrydev/cac-payback-ltv-calculator) |
| [Sales Commission Calculator](https://seankhenry.com/tools/sales-commission-calculator) | What each rep is paid on a set of closed deals under a tiered plan, with quota, tiers, a cap and a draw, and the working shown line by line. Runs in the browser. | [Source](https://github.com/shenrydev/sales-commission-calculator) |
| [Discount Impact Calculator](https://seankhenry.com/tools/discount-impact-calculator) | What a discount does to margin per deal and how many more deals it takes to make the same total margin, with the working shown line by line. Runs in the browser. | [Source](https://github.com/shenrydev/discount-impact-calculator) |
| [Outbound Math Calculator](https://seankhenry.com/tools/outbound-math-calculator) | How many accounts, contacts, replies and touches it takes to hold the meetings you need, from your own rates, with a check against the team's time. Runs in the browser. | [Source](https://github.com/shenrydev/outbound-math-calculator) |

## Contributing

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports with made-up numbers are the most useful.

## License

[MIT](LICENSE). Built by [Sean Henry](https://seankhenry.com).
