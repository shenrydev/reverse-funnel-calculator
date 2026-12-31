# Security

## What this tool does with your data

Nothing leaves your browser.

- There is no server, no database, no login, no cookies, and no analytics.
- The page has no third-party scripts, fonts, or images.
- A content security policy in `index.html` sets `default-src 'none'`. The browser itself refuses any network request the page tries to make, including to this project's author.
- Your numbers and stage names live only in the open page. Nothing is saved, on a server or in your browser. Reload the page and they are gone.
- The address bar does not change while you type, so your numbers do not end up in browser history.
- The example is built into the page. Loading it makes no request.
- The download is built by the page and handed to your browser to save on your device. It happens only when you press "Download CSV", and it makes no request.
- "Copy summary as Markdown" puts text on your clipboard when you press it, or shows it in a read-only box when the clipboard is not available. The page never reads your clipboard.
- "Copy link to these inputs" builds a link with your inputs after the `#`. Browsers do not send that part of an address to any server. When someone opens the link, the page reads the inputs and then removes them from the address. Anyone you send the link to can see the numbers and names in it, and the link you opened stays in your own history.
- The page reads your device's date, to choose the opening start date and to say when a date has passed. It is not sent anywhere. Actuals so far do not use it: you choose how much of the period is done. The creation calendar uses it to say which months are already over, and the open pipeline uses it to say when what is open cannot close inside the period.

## How to check this yourself

1. Open the page, then open your browser's developer tools and select the Network tab.
2. Type numbers, load the example, copy a summary and download the file. No requests appear.
3. Read the source. It is eight small files: `index.html`, `guard.js`, `funnel.js`, `share.js`, `csv.js`, `report.js`, `chart.js`, `app.js`.

You can also download the repo, turn off your internet connection, and open `index.html`. It works the same.

## What it defends against

| Attack | Defense |
|---|---|
| Your numbers being sent somewhere | The content security policy blocks every outbound request. There is no code that makes one. |
| A hostile shared link: script, markup or odd values after the `#` | The part after the `#` is read by one function. It must start with `v=1`, hold only the fifteen known one-letter keys, each at most once, and be no longer than 6,500 characters, which is just above the longest link the page itself can make. Every number must be plain digits with an optional decimal part, at most 15 digits before the point and 6 after. The period must be one of three words and the date must have the shape of a date. There must be 2 to 8 stages and at most 4 sources, and every list of rates must be the right length. Monthly weights must be exactly 3 for a quarter or 12 for a year, with none for one month, and source costs must be exactly one place for each source. Actuals so far must name a month the period has, as a whole number with no leading zero, and hold exactly one place for each stage. Open pipeline must hold exactly one place for each stage before the last. The capacity check must name a stage the funnel has, as one digit, and its maximum must be a plain number. The keys for weights, costs, actuals, open pipeline and the capacity check are optional, so a link made before they existed reads as it always did. Anything else is ignored whole, and the page opens as if there were no link. |
| A shared link that quietly leaves a number out | Before a link is copied, one function looks at every field. A number the link can hold another way is rewritten, such as `.5` as `0.5`. A number with more than 6 decimals is rounded and the page names it. A value the link cannot hold, such as a negative, text, or more than 15 digits before the point, stops the copy, and the page names the field. Nothing typed is ever copied into a link as it is. |
| Script or markup in a stage or source name, typed or carried in a link | A name is the only free text. Control characters and line breaks become spaces and it is cut at 40 characters. It is only ever placed as the value of its own field, as plain text, or in the text description of the chart. It is never placed in a link, a file name, an id or a class. |
| Script injection into the page | The page never builds HTML from text. Trusted Types is enforced, so browsers that support it refuse to let any script do so. Every label, figure and message is placed as plain text. |
| Running text as code | The policy blocks `eval` and similar. Inline scripts and inline styles are blocked too. |
| Another site embedding the tool to trick you (clickjacking) | The page stays hidden unless it is the top-level page. |
| A stage or source name that a spreadsheet would run as a formula when you open the CSV | The download is written by one function. A text cell that starts with `=`, `+`, `-`, `@`, a tab, or a carriage return gets a leading apostrophe, so it is shown as text. Line breaks and tabs in a name become spaces first. Counts and rates are written as plain numbers. |
| A stage or source name that holds Markdown, markup or a link, copied in the summary | Every name goes through one escape function. `\` is escaped first, then `&`, `<`, and `>` become entities, then `` \| ` * _ [ ] ~ # `` get a backslash. Line breaks become spaces, so a name cannot start a heading or a table row. A backslash is put into `http:`, `https:`, `ftp:`, `mailto:`, and `www.` so a bare address is not turned into a link. An empty HTML comment is put after an `@` that a letter or digit follows, so an email address is not turned into a link and a name is not turned into a mention. A backslash does not stop either, so the comment is used. It shows nothing, and it is the only markup the summary ever adds. |
| A typed value chosen to break the math: zero, a negative, text, or a number too large | A number field is read by one function that accepts plain decimal digits and nothing else. A rate of 0%, a blank rate or a deal size of zero is never divided by: the stages that depend on it show "Not available" and the page says what is missing. Amounts above 1,000,000,000,000,000 are refused. A monthly weight, a cost, a count so far, an open count or a capacity maximum that is negative or not a number is never used: a weight counts as 0, the others are left out, and the page says which. A capacity maximum of 0 is never divided by. The stage for the capacity check can only be one of the stages on the page. The creation calendar is cut to a fixed number of rows, however long the cycle. The months done can only be a whole number of months the period has. Weights that are all 0 are never divided by. No result is ever `NaN` or infinite, and a test feeds the math junk to check it. |
| A link on the page that leads somewhere unexpected | The page holds three fixed links, each marked `noopener`, and sends no referrer. Scripts make no links, apart from the one that saves the download. |
| A download with a misleading name | The download always has the same fixed file name. No typed text is used in a file name. |
| A value chosen to break the page's own code, such as `__proto__` | Inputs are kept in plain lists by position, never under a name taken from input. The link reader keeps its keys in an object with no prototype and accepts only the fifteen keys it knows. |
| A compromised dependency | There are none. |
| Tracking or data left behind | No cookies, no local storage, no analytics, and nothing written to the address while you type. |

Tests in `test/security.test.js` check these on every change, so a later edit cannot quietly remove one. They also run the page's scripts against hostile links and hostile names, and check where every piece of that text ends up.

## Limits you should know

- This is a static page hosted on GitHub Pages. Whoever controls this repository controls what the demo serves. If that matters to you, download the files, read them, and run your own copy.
- The frame protection relies on script, because GitHub Pages cannot send the response header that does this job natively. It fails closed: if scripts are disabled, the page stays hidden.
- Browser extensions you have installed can read any page you visit. No web page can prevent that.
- A downloaded file is an ordinary file on your device. It holds your figures and stage names. Whoever you send it to can read them.
- A shared link contains the inputs in it, the revenue target, any cost, any count so far, any open count and any capacity maximum you typed included. Anyone who has the link can read them, and it is stored in the history of any browser that opens it.
- Text on your clipboard can be read by whatever you paste it into.

## Supply chain

- Zero runtime dependencies and zero build step. What is in the repo is what runs.
- The test workflow pins its one GitHub Action to a commit and has read-only permissions.

## Reporting a problem

Open a private report from the repository's Security tab, under "Report a vulnerability". Please do not open a public issue for security problems.
