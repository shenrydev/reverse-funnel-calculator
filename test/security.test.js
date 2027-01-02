// Guards the promises in SECURITY.md so a later change cannot quietly break them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const scripts = ["guard.js", "funnel.js", "share.js", "csv.js", "report.js", "chart.js", "app.js"];
const html = read("index.html");
const F = require("../funnel.js");

const TODAY = "2026-12-28";
const PAGE = "https://shenrydev.github.io/reverse-funnel-calculator/";
// The example's link as it was before monthly weights and costs existed, and as it is now.
const OLD_EXAMPLE_LINK =
  "#v=1&t=500000&p=quarter&d=2027-01-01&a=18000&n=4&k=5&s=Lead:25:5,Qualified%20lead:40:10,Meeting:50:21,Opportunity:22:60,Closed%20won::" +
  "&c=Inbound:50:0:///,Outbound:30:1:10/30/50/20,Partner:20:0:///&w=:///27";
const EXAMPLE_LINK = OLD_EXAMPLE_LINK + "&m=20/30/50&x=40:/60/";

// Every file in the project, apart from what git and the editor keep.
function listFiles(dir, prefix) {
  let found = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    if (entry.name === ".git" || entry.name === "node_modules") return;
    const name = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.isDirectory()) found = found.concat(listFiles(path.join(dir, entry.name), name));
    else found.push(name);
  });
  return found.sort();
}
// The download as it was before the open pipeline, the creation calendar and
// the capacity check added their blocks, which always come last.
function olderLines(text) {
  const lines = text.split("\r\n");
  const at = lines.findIndex((line) => /^(Open pipeline|Creation calendar|Capacity check),/.test(line));
  return at < 0 ? lines : lines.slice(0, at - 1);
}
const files = listFiles(root, "");
const textFiles = files.filter((name) => !/\.png$/.test(name));

test("the page forbids all network requests and unsafe script sinks", () => {
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /script-src 'self'(;|$)/);
  assert.match(policy, /require-trusted-types-for 'script'/);
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval|https?:|\*/);
});

test("the policy is exactly the one the series uses, with nothing loosened", () => {
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.equal(
    policy,
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types 'none'"
  );
  assert.equal(html.match(/Content-Security-Policy/g).length, 1);
});

test("the policy allows no connections, frames, fonts, media or objects", () => {
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.doesNotMatch(policy, /connect-src|frame-src|child-src|font-src|media-src|object-src|worker-src|manifest-src/);
});

test("the policy comes before anything the page loads", () => {
  assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<link"));
  assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<script"));
});

test("the page sends no referrer when a link is followed", () => {
  assert.match(html, /<meta name="referrer" content="no-referrer" \/>/);
});

test("the page loads nothing from another site", () => {
  const loaded = [...html.matchAll(/<(?:script|link|img|iframe)[^>]*\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(loaded.length > 0);
  for (const url of loaded) assert.doesNotMatch(url, /^(https?:)?\/\//, `${url} is loaded from another site`);
});

test("everything the page loads is a file in the project", () => {
  const loaded = [...html.matchAll(/<(?:script|link)[^>]*\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(loaded, ["style.css"].concat(scripts));
  loaded.forEach((name) => assert.ok(files.includes(name), name));
});

test("the page has no images, frames, forms that post, or embedded objects", () => {
  assert.doesNotMatch(html, /<(img|iframe|object|embed|video|audio|source|base)\b/i);
  assert.doesNotMatch(html, /\saction\s*=|\smethod\s*=|<input[^>]*type="(submit|file|hidden)"/i);
});

test("the page has no inline scripts, handlers, or styles", () => {
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /\sstyle\s*=|<style/i);
});

test("the frame guard runs before every other script", () => {
  const order = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, scripts);
  assert.ok(html.indexOf('<script src="guard.js">') < html.indexOf("<body"));
});

test("the page stays hidden until the frame guard says it is the top page", () => {
  const css = read("style.css");
  assert.match(css, /main \{\s*visibility: hidden;\s*\}/);
  assert.match(css, /\.ready main \{\s*visibility: visible;\s*\}/);
  assert.match(css, /\.framed main \{\s*display: none;\s*\}/);
  assert.match(read("guard.js"), /framed = window\.top !== window\.self/);
});

test("the frame guard hides the page when it is framed and shows it when it is not", () => {
  const run = (top, self) => {
    const document = { documentElement: { className: "" } };
    const window = { self };
    Object.defineProperty(window, "top", { get: top });
    vm.runInNewContext(read("guard.js"), { window, document });
    return document.documentElement.className;
  };
  const self = {};
  assert.equal(run(() => self, self), "ready");
  assert.equal(run(() => ({}), self), "framed");
  assert.equal(
    run(() => {
      throw new Error("blocked");
    }, self),
    "framed"
  );
});

test("scripts never build HTML from text, run text as code, store data, or call out", () => {
  const banned =
    /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function|localStorage|sessionStorage|indexedDB|document\.cookie|\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|\bimport\s*\(/;
  for (const name of scripts) assert.doesNotMatch(read(name), banned, `${name} uses a banned API`);
  assert.doesNotMatch(html, banned);
});

test("scripts open no windows, workers, sockets or channels", () => {
  const banned =
    /window\.open|postMessage|new Worker|SharedWorker|serviceWorker|RTCPeerConnection|BroadcastChannel|new Image|\.src\s*=|setAttribute\(\s*["']src["']|require\s*\(/;
  for (const name of scripts) assert.doesNotMatch(read(name), banned, `${name} uses a banned API`);
});

test("scripts never run a string on a timer", () => {
  for (const name of scripts) {
    assert.doesNotMatch(read(name), /set(Timeout|Interval)\(\s*["'`]/, name);
    assert.doesNotMatch(read(name), /setInterval/, name);
  }
});

test("scripts never set inline styles, which the policy would block", () => {
  const banned = /\.style\b|cssText|setAttribute\(\s*["']style["']|createElement\(\s*["']style["']\)/;
  for (const name of scripts) assert.doesNotMatch(read(name), banned, `${name} sets a style from script`);
});

test("text is only ever placed on the page as plain text", () => {
  const app = read("app.js");
  // Every node is built by one helper that sets textContent.
  assert.match(app, /node\.textContent = text/);
  for (const name of scripts) {
    assert.doesNotMatch(read(name), /createContextualFragment|DOMParser|srcdoc|\.setHTML|document\.execCommand\(\s*["']insertHTML|createHTML|trustedTypes/, name);
  }
});

test("only the page script, the chart and the frame guard touch the page", () => {
  ["funnel.js", "share.js", "csv.js", "report.js"].forEach((name) => {
    assert.doesNotMatch(read(name), /\bdocument\b|\bwindow\b|\bnavigator\b|\blocation\b|\bhistory\b/, name);
  });
});

test("the math reads the clock nowhere: today is handed to it", () => {
  ["funnel.js", "share.js", "csv.js", "report.js", "chart.js"].forEach((name) => {
    assert.doesNotMatch(read(name), /new Date\(\s*\)|Date\.now|performance\.now/, name);
  });
  assert.equal(read("app.js").match(/new Date\(\)/g).length, 1);
});

test("nothing uses the device's locale, so the same inputs give the same text everywhere", () => {
  for (const name of scripts) assert.doesNotMatch(read(name), /toLocale|Intl\./, name);
});

test("a shared link is read by one function that only accepts the fixed format", () => {
  const app = read("app.js");
  const reader = app.slice(app.indexOf("function readHash()"), app.indexOf("applyState(Calc.emptyState(todayIso()));"));
  assert.ok(reader.length > 0);
  // The fragment goes straight to the strict reader and nowhere else.
  assert.match(reader, /var state = Share\.decode\(location\.hash\);/);
  assert.match(reader, /if \(state === null\) return false;/);
  assert.equal(app.match(/location\.hash/g).length, 1);
  assert.doesNotMatch(app, /location\.search|URLSearchParams|decodeURI|unescape|document\.referrer|document\.URL|window\.name/);
  // The strict reader checks every number and every name against a fixed pattern.
  const share = read("share.js");
  assert.match(share, /var NUMBER = \/\^\(\\d\{1,15\}\(\\\.\\d\{1,6\}\)\?\)\?\$\/;/);
  assert.match(share, /var NAME = \/\^\[A-Za-z0-9\\-_\.!~\*'\(\)%\]\{0,480\}\$\/;/);
  assert.match(share, /if \(typeof fragment !== "string" \|\| fragment\.length > MAX_LENGTH\) return null;/);
  assert.equal(share.match(/decodeURIComponent\(/g).length, 1);
});

test("inputs are made well formed again before anything is put on the page", () => {
  const app = read("app.js");
  const apply = app.slice(app.indexOf("function applyState("), app.indexOf("function readForm("));
  assert.match(apply, /var state = Calc\.normalize\(input\);/);
  assert.equal(app.match(/\.checked = /g).length, 1);
  assert.equal(app.match(/Calc\.normalize\(/g).length, 2);
});

test("typing never changes the address, so the numbers stay out of browser history", () => {
  const app = read("app.js");
  assert.doesNotMatch(app, /pushState|location\.hash\s*=|location\.href\s*=|location\.assign|location\.replace|location\s*=/);
  // The one allowed use removes a link's inputs from the address after reading them.
  assert.equal(app.match(/replaceState/g).length, 1);
  assert.match(app, /replaceState\(null, "", location\.href\.split\("#"\)\[0\]\)/);
  for (const name of scripts.filter((item) => item !== "app.js")) assert.doesNotMatch(read(name), /replaceState|pushState|location/, name);
});

test("the page has no link that jumps to a part of itself, which would change the address", () => {
  assert.doesNotMatch(html, /href="#/);
});

test("the link is only built when its button is pressed", () => {
  const app = read("app.js");
  assert.equal(app.match(/inputsLink\(\)/g).length, 2);
  const builder = app.slice(app.indexOf("function inputsLink()"), app.indexOf("function readHash()"));
  assert.match(builder, /return location\.href\.split\("#"\)\[0\] \+ "#" \+ Share\.encode\(readForm\(\)\);/);
  assert.equal(app.match(/Share\.encode\(/g).length, 1);
});

test("the only web address a script puts in a link is a file it just built", () => {
  const app = read("app.js");
  assert.deepEqual(app.match(/\.href = [^;]+;/g), [".href = url;"]);
  assert.match(app, /var url = URL\.createObjectURL\(blob\);/);
  for (const name of scripts.filter((item) => item !== "app.js")) assert.doesNotMatch(read(name), /\.href\b/, name);
});

test("the page itself links to three fixed places, each with rel noopener", () => {
  const links = [...html.matchAll(/<a\s([^>]*)>/g)].map((m) => m[1]);
  assert.deepEqual(
    links.map((attrs) => attrs.match(/href="([^"]+)"/)[1]),
    [PAGE, "https://seankhenry.com/?intent=project#contact", "https://github.com/shenrydev/reverse-funnel-calculator"]
  );
  links.forEach((attrs) => assert.match(attrs, /rel="noopener"/));
  assert.doesNotMatch(html, /target="_blank"/);
});

test("the download is saved by one function under one fixed name", () => {
  const app = read("app.js");
  assert.equal(app.match(/\.download = /g).length, 1);
  assert.match(app, /link\.download = fileName;/);
  assert.match(app, /var CSV_NAME = "reverse-funnel-stages\.csv";/);
  assert.equal(app.match(/saveFile\(/g).length, 2);
  assert.equal(app.match(/new Blob\(/g).length, 1);
});

test("the CSV download goes through the writer that makes formula cells safe", () => {
  const app = read("app.js");
  assert.match(app, /saveFile\("\\ufeff" \+ Csv\.serialize\(rows\), "text\/csv;charset=utf-8", CSV_NAME/);
  assert.equal(app.match(/Csv\./g).length, 1);
  assert.match(read("csv.js"), /return \/\^\[=\+\\-@\\t\\r\]\/\.test\(text\) \? "'" \+ text : text;/);
});

test("the page writes to the clipboard when asked and never reads it", () => {
  for (const name of scripts) assert.doesNotMatch(read(name), /readText|clipboard\.read|["']paste["']/, name);
  assert.equal(read("app.js").match(/clipboard\.writeText\(/g).length, 1);
});

test("the only attributes a script sets are a fixed, harmless few", () => {
  const allowed = ["for", "role", "aria-label", "inputmode", "scope", "readonly"];
  const names = [];
  ["app.js", "chart.js"].forEach((name) => {
    [...read(name).matchAll(/setAttribute\(\s*"([^"]+)"/g)].forEach((m) => names.push(m[1]));
  });
  assert.ok(names.length > 0);
  names.forEach((name) => assert.ok(allowed.includes(name), `setAttribute("${name}")`));
});

test("the chart sets its own attributes from a fixed list and its widths from clamped numbers", () => {
  const chart = read("chart.js");
  assert.match(chart, /function clamp\(share\)/);
  assert.match(chart, /var width = clamp\(\(stage\.count \/ largest\) \* 100\);/);
  assert.match(chart, /var other = clamp\(\(stage\.other \/ largest\) \* 100\);/);
  const keys = [...chart.matchAll(/[{,]\s*"?([a-zA-Z-]+[a-zA-Z0-9]*)"?:/g)].map((m) => m[1]);
  const allowed = ["class", "viewBox", "preserveAspectRatio", "aria-hidden", "focusable", "x", "y", "width", "height", "draw"];
  keys.forEach((key) => assert.ok(allowed.includes(key), `chart attribute ${key}`));
});

test("there are no dependencies to compromise", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.optionalDependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
  assert.deepEqual(pkg.scripts, { test: "node --test" });
  assert.deepEqual(Object.keys(pkg).sort(), ["description", "license", "name", "private", "scripts", "version"]);
});

test("there is no lock file, no installed package folder and no build output", () => {
  ["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "node_modules", "dist", "build"].forEach((name) => {
    assert.equal(fs.existsSync(path.join(root, name)), false, name);
  });
});

test("the list of files in the project is pinned", () => {
  assert.deepEqual(files, [
    ".gitattributes",
    ".github/ISSUE_TEMPLATE/bug_report.md",
    ".github/ISSUE_TEMPLATE/config.yml",
    ".github/ISSUE_TEMPLATE/feature_request.md",
    ".github/dependabot.yml",
    ".github/workflows/test.yml",
    "CONTRIBUTING.md",
    "LICENSE",
    "README.md",
    "SECURITY.md",
    "app.js",
    "chart.js",
    "csv.js",
    "funnel.js",
    "guard.js",
    "index.html",
    "package.json",
    "report.js",
    "screenshot.png",
    "share.js",
    "style.css",
    "test/csv.test.js",
    "test/funnel.test.js",
    "test/report.test.js",
    "test/security.test.js",
    "test/share.test.js",
  ]);
});

test("the tests load only Node's own modules and the project's own files", () => {
  files.filter((name) => name.startsWith("test/")).forEach((name) => {
    [...read(name).matchAll(/require\("([^"]+)"\)/g)].forEach((m) => {
      assert.match(m[1], /^(node:(test|assert\/strict|fs|path|vm)|\.\.\/[a-z]+\.js)$/, `${name} requires ${m[1]}`);
    });
  });
});

test("the test workflow is pinned to a commit, read-only, and runs on Linux and Windows", () => {
  const workflow = read(".github/workflows/test.yml");
  const uses = [...workflow.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  assert.equal(uses.length, 1);
  assert.match(uses[0], /^actions\/checkout@[0-9a-f]{40}$/);
  assert.match(workflow, /permissions:\s*\n\s*contents: read/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /os: \[ubuntu-latest, windows-latest\]/);
  assert.match(workflow, /- run: node --test/);
});

test("no file in the project has a long dash", () => {
  for (const name of textFiles) {
    const text = read(name);
    assert.ok(!text.includes(String.fromCharCode(0x2014)), `${name} has an em dash`);
    assert.ok(!text.includes(String.fromCharCode(0x2013)), `${name} has an en dash`);
  }
});

test("no file name has a character that Windows refuses", () => {
  files.forEach((name) => assert.match(name, /^[A-Za-z0-9._\/-]+$/, name));
});

test("the styles set no fixed width that could push a narrow screen sideways", () => {
  const css = read("style.css");
  assert.doesNotMatch(css, /(^|[\s;{])(min-)?width:\s*\d{3,}px/);
  assert.doesNotMatch(css, /@import|url\(|expression\(|javascript:/i);
});

test("text that carries a typed name wraps, so one long word cannot push a narrow screen sideways", () => {
  const css = read("style.css");
  assert.match(css, /\.results p \{\s*overflow-wrap: anywhere;\s*\}/);
  assert.match(css, /\.field label \{\s*overflow-wrap: anywhere;\s*\}/);
  assert.match(css, /\.notes li \{[^}]*overflow-wrap: anywhere;/);
  // Every paragraph a script fills with a name is inside the results.
  const results = html.slice(html.indexOf('<section id="results"'), html.indexOf('<section id="how"'));
  ["top-line", "sens-sentence", "whatif-changes", "whatif-sentence", "spend-sentence", "spend-whatif", "month-note", "progress-basis", "progress-sentence"].forEach((id) => {
    assert.match(results, new RegExp(`<p class="body" id="${id}">`), id);
  });
});

test("every control on the page has a label, and every button has words on it", () => {
  const ids = [...html.matchAll(/<(?:input|select|textarea|progress)\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["target", "deal", "period", "start", "reps", "whatif-deal", "cost", "done", "capacity-stage", "capacity-max", "points", "copy-text"]);
  ids.forEach((id) => assert.match(html, new RegExp(`<label for="${id}"`), `${id} has no label`));
  const buttons = [...html.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)];
  assert.equal(buttons.length, 8);
  buttons.forEach((m) => {
    assert.ok(m[1].trim().length > 3, m[0]);
    assert.match(m[0], /type="button"/);
  });
});

test("every table that can scroll sideways can be reached and scrolled from the keyboard", () => {
  const wraps = [...html.matchAll(/<div\b([^>]*class="table-wrap"[^>]*)>/g)].map((m) => m[1]);
  assert.equal(wraps.length, 13);
  wraps.forEach((attrs) => {
    assert.match(attrs, /tabindex="0"/);
    assert.match(attrs, /role="region"/);
    assert.match(attrs, /aria-labelledby="[a-z-]+"/);
  });
  assert.equal(html.match(/<table\b/g).length, 13);
  assert.match(html, /<div id="chart" class="funnel-chart" role="img"><\/div>/);
});

test("no id is used twice on the page", () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test("the page says in plain words that it is not a forecast and not a benchmark", () => {
  assert.match(html.replace(/\s+/g, " "), /This is planning arithmetic from your own numbers\. It is not a forecast and it is not a benchmark\./);
  assert.match(html.replace(/\s+/g, " "), /These are example numbers\. They are made up, not typical figures\. Replace them with your own\./);
});

test("the page and the docs carry no prices and no sales pitch beyond the one footer line", () => {
  for (const name of ["index.html", "README.md", "SECURITY.md", "CONTRIBUTING.md"]) {
    // The table of other tools names the Discount Impact Calculator. That one row, word for word, is set aside, and the word stays refused everywhere else.
    const toolRow = "| [Discount Impact Calculator](https://seankhenry.com/tools/discount-impact-calculator) | What a discount does to margin per deal and how many more deals it takes to make the same total margin, with the working shown line by line. Runs in the browser. | [Source](https://github.com/shenrydev/discount-impact-calculator) |";
    assert.doesNotMatch(name === "README.md" ? read(name).replace(toolRow, "") : read(name), /hire me|book a call|pricing|\$\d|per seat|subscription|discount|limited time/i, name);
  }
  assert.equal(html.match(/Talk to Sean Henry/g).length, 1);
});

test("no file states a statistic or an industry figure as fact", () => {
  for (const name of textFiles.filter((item) => !item.startsWith("test/"))) {
    assert.doesNotMatch(read(name), /industry (average|standard)|studies show|research shows|according to|on average, (companies|teams)|best in class|top performers/i, name);
  }
});

// A stand-in for the page, with just enough of the DOM to run the page's
// scripts in Node. It records every element the scripts make and every
// attribute they set, so the tests below can check where text ends up.
// Today is always 2026-12-28 in it.
function openPage(hash) {
  const made = [];
  const downloads = [];
  const blobs = new Map();
  const byId = {};
  const copied = [];
  class Node {
    constructor(tag) {
      this.tagName = tag;
      this.children = [];
      this.attributes = {};
      this.listeners = {};
      this.text = "";
      this.value = "";
      this.checked = false;
      this.hidden = false;
      this.disabled = false;
      this.className = "";
      made.push(this);
    }
    set id(value) {
      this.idValue = value;
      byId[value] = this;
    }
    get id() {
      return this.idValue;
    }
    set textContent(value) {
      this.children = [];
      this.text = String(value);
    }
    get textContent() {
      return this.text + this.children.map((child) => child.textContent).join("");
    }
    get firstChild() {
      return this.children[0] || null;
    }
    appendChild(child) {
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      this.children = this.children.filter((item) => item !== child);
    }
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    }
    addEventListener(type, handler) {
      (this.listeners[type] = this.listeners[type] || []).push(handler);
    }
    fire(type) {
      (this.listeners[type] || []).forEach((handler) => handler({ target: this }));
    }
    focus() {
      context.focused = this.id;
    }
    select() {}
    click() {
      if (this.tagName === "a") downloads.push({ name: this.download, text: blobs.get(this.href) });
      else if (!this.disabled) this.fire("click");
    }
  }
  // The elements index.html already holds.
  [...html.matchAll(/<([a-z0-9]+)\b[^>]*\sid="([^"]+)"/g)].forEach((m) => {
    new Node(m[1]).id = m[2];
  });
  const location = { href: PAGE + (hash || ""), hash: hash || "" };
  const replaced = [];
  const windowListeners = {};
  class FixedDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(2026, 11, 28, 12);
      else super(...args);
    }
  }
  const context = {
    document: {
      body: new Node("body"),
      getElementById: (id) => byId[id] || null,
      createElement: (tag) => new Node(tag),
      createElementNS: (ns, tag) => new Node(tag),
      createTextNode: (text) => {
        const node = new Node("#text");
        node.text = String(text);
        return node;
      },
      execCommand: () => false,
    },
    location,
    history: {
      replaceState: (state, title, url) => {
        replaced.push(url);
        location.href = url;
        location.hash = "";
      },
    },
    navigator: { clipboard: { writeText: (text) => (copied.push(text), { then: (done) => done() }) } },
    setTimeout: () => 0,
    Date: FixedDate,
    Blob: function (parts) {
      this.text = parts.join("");
    },
    URL: {
      createObjectURL: (blob) => {
        const url = "blob:" + blobs.size;
        blobs.set(url, blob.text);
        return url;
      },
      revokeObjectURL: () => {},
    },
    focused: null,
  };
  context.window = context;
  context.globalThis = context;
  context.addEventListener = (type, handler) => (windowListeners[type] = handler);
  context.print = () => {};
  vm.createContext(context);
  scripts.slice(1).forEach((name) => vm.runInContext(read(name), context, { filename: name }));
  const get = (id) => byId[id];
  const text = (id) => get(id).textContent;
  const rows = (id) => get(id).children.map((row) => row.children.map((cell) => cell.textContent));
  return {
    get,
    text,
    rows,
    made,
    downloads,
    copied,
    replaced,
    location,
    focused: () => context.focused,
    click: (id) => get(id).click(),
    // Types into a field the way a person would: the value changes, then the form hears about it.
    type: (id, value) => {
      get(id).value = value;
      get("inputs").fire("input");
    },
    tick: (id, on) => {
      get(id).checked = on;
      get("inputs").fire("change");
    },
    stageNames: () => get("stages").children.map((row) => row.children[0].children[1].value),
    openLink: (fragment) => {
      location.hash = fragment;
      location.href = location.href.split("#")[0] + fragment;
      windowListeners.hashchange();
    },
  };
}

test("a fresh page has the five example stage names, no numbers, and says what is missing", () => {
  const page = openPage();
  assert.deepEqual(page.stageNames(), ["Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won"]);
  assert.equal(page.get("target").value, "");
  assert.equal(page.get("period").value, "quarter");
  assert.equal(page.get("start").value, "2027-01-01");
  assert.equal(page.get("points").value, "5");
  assert.equal(page.text("deals"), "No figure yet");
  assert.equal(page.get("problems-block").hidden, false);
  assert.equal(page.get("problems").children.length, 6);
  assert.equal(page.get("example-note").hidden, true);
  assert.equal(page.get("split-block").hidden, true);
  assert.equal(page.get("whatif-block").hidden, true);
  assert.deepEqual(page.replaced, []);
});

test("the example fills the page with the figures the math tests expect", () => {
  const page = openPage();
  page.click("load-example");
  assert.equal(page.text("deals"), "28");
  assert.equal(page.text("deals-note"), "500,000 / 18,000 = 27.7778, rounded up to 28 because part of a deal cannot be closed.");
  assert.equal(page.text("basis"), "Revenue target 500,000 in one quarter, from Jan 1, 2027 to Mar 31, 2027. Average deal size 18,000. Reps: 4.");
  assert.equal(page.text("top-line"), "Lead count needed at the top of the funnel: 4,546. Full cycle from Lead to Closed won: 96 days.");
  assert.deepEqual(page.rows("stage-rows"), [
    ["Lead", "25%", "4,546", "1,515.2", "349.7", "1,136.4"],
    ["Qualified lead", "40%", "720", "239.9", "55.4", "180"],
    ["Meeting", "50%", "261", "86.8", "20.1", "65.1"],
    ["Opportunity", "22%", "131", "43.4", "10.1", "32.6"],
    ["Closed won", "", "28", "9.3", "2.2", "7"],
  ]);
  assert.deepEqual(page.rows("date-rows"), [
    ["Lead", "5", "96", "Dec 25, 2026", "Already in the past, and before the period starts"],
    ["Qualified lead", "10", "91", "Dec 30, 2026", "Before the period starts"],
    ["Meeting", "21", "81", "Jan 9, 2027", ""],
    ["Opportunity", "60", "60", "Jan 30, 2027", ""],
    ["Closed won", "", "0", "Mar 31, 2027", ""],
  ]);
  assert.deepEqual(page.rows("split-head"), [["Stage", "Inbound (50%)", "Outbound (30%, own rates)", "Partner (20%)", "Total"]]);
  assert.deepEqual(page.rows("split-rows")[0], ["Lead", "1,263", "2,778", "506", "4,546"]);
  assert.deepEqual(page.rows("sens-rows")[0], ["Lead to Qualified lead", "25%", "7,766", "+3,220", "3,325", "-1,221"]);
  assert.deepEqual(page.rows("whatif-rows")[0], ["Lead", "4,546", "3,663", "-883"]);
  assert.equal(page.text("whatif-sentence"), "The what-if needs a Lead count of 3,663, which is 883 fewer than the base of 4,546.");
  assert.equal(page.get("warnings").children.length, 3);
  assert.equal(page.get("problems-block").hidden, true);
  assert.equal(page.get("example-note").hidden, false);
  assert.equal(page.get("split-details").open, true);
  assert.equal(page.get("whatif-details").open, true);
  assert.match(page.get("chart").attributes["aria-label"], /^Funnel chart of the count needed at each stage\. Lead: 4,546, what if 3,663\. /);
  assert.match(page.get("chart").attributes["aria-label"], /Closed won: 28, what if 28\. The table below has the same figures\.$/);
});

test("the rows marked on the page are the flagged dates and the step that matters most", () => {
  const page = openPage();
  page.click("load-example");
  assert.deepEqual(page.get("date-rows").children.map((row) => row.className), ["flagged", "flagged", "", "", ""]);
  assert.deepEqual(page.get("sens-rows").children.map((row) => row.className), ["most", "", "", ""]);
});

test("typing updates the results at once and never touches the address", () => {
  const page = openPage();
  page.type("target", "100000");
  page.type("deal", "8000");
  assert.equal(page.text("deals"), "13");
  assert.equal(page.text("deals-note"), "100,000 / 8,000 = 12.5, rounded up to 13 because part of a deal cannot be closed.");
  page.type("stage-rate-3", "25");
  assert.deepEqual(page.rows("stage-rows")[3], ["Opportunity", "25%", "50", "16.7", "3.9"]);
  assert.equal(page.get("rep-head").hidden, true);
  page.type("reps", "2");
  assert.deepEqual(page.rows("stage-rows")[3], ["Opportunity", "25%", "50", "16.7", "3.9", "25"]);
  assert.equal(page.get("problems").children.length, 3);
  assert.deepEqual(page.replaced, []);
  assert.equal(page.location.hash, "");
  assert.equal(page.location.href, PAGE);
});

test("a rate of 0% shows no figure for the stages before it, and no NaN anywhere", () => {
  const page = openPage();
  page.click("load-example");
  page.type("stage-rate-1", "0");
  assert.deepEqual(page.rows("stage-rows").map((row) => row[2]), ["Not available", "Not available", "261", "131", "28"]);
  assert.equal(page.get("problems-block").hidden, false);
  assert.match(page.get("problems").children[0].textContent, /^The rate from Qualified lead to Meeting is 0%, and at 0% no volume is ever enough\./);
  assert.equal(page.get("sens-wrap").hidden, true);
  assert.equal(page.text("sens-sentence"), "The sensitivity table needs a count for Lead first.");
  page.made.forEach((node) => assert.doesNotMatch(node.text, /NaN|Infinity|undefined|null/));
});

test("renaming a stage renames it in the labels and the results", () => {
  const page = openPage();
  page.click("load-example");
  page.type("stage-name-0", "Signup");
  assert.equal(page.text("stage-rate-label-0"), "Signup to Qualified lead rate (%)");
  assert.equal(page.text("stage-days-label-0"), "Days from Signup to Qualified lead (optional)");
  assert.equal(page.text("whatif-rate-label-0"), "What-if Signup to Qualified lead rate (%)");
  assert.equal(page.text("source-rate-label-1-0"), "Outbound: Signup to Qualified lead rate (%)");
  assert.equal(page.rows("stage-rows")[0][0], "Signup");
  assert.equal(page.get("example-note").hidden, true);
});

test("a stage can be added up to eight and removed down to two, by button", () => {
  const page = openPage();
  page.click("add-stage");
  assert.deepEqual(page.stageNames(), ["Lead", "Qualified lead", "Meeting", "Opportunity", "Stage 5", "Closed won"]);
  assert.equal(page.focused(), "stage-name-4");
  page.click("add-stage");
  page.click("add-stage");
  assert.equal(page.get("add-stage").disabled, true);
  page.click("add-stage");
  assert.equal(page.stageNames().length, 8);
  const removeButton = (index) => page.get("stages").children[index].children.slice(-1)[0];
  assert.equal(removeButton(0).textContent, "Remove stage 1");
  for (let i = 0; i < 6; i++) removeButton(1).click();
  assert.deepEqual(page.stageNames(), ["Lead", "Closed won"]);
  assert.equal(removeButton(0).disabled, true);
  assert.equal(removeButton(1).disabled, true);
  removeButton(0).click();
  assert.deepEqual(page.stageNames(), ["Lead", "Closed won"]);
  assert.equal(page.get("add-stage").disabled, false);
  assert.equal(page.focused(), "add-stage");
});

test("what was typed is kept when a stage is added or removed", () => {
  const page = openPage();
  page.click("load-example");
  page.click("add-stage");
  assert.equal(page.get("stage-rate-0").value, "25");
  assert.equal(page.get("stage-rate-4").value, "");
  assert.equal(page.get("source-rate-1-3").value, "20");
  assert.equal(page.get("whatif-rate-3").value, "27");
  assert.equal(page.get("target").value, "500000");
});

test("a source can be added up to four, ticked for its own rates, and removed", () => {
  const page = openPage();
  for (let i = 0; i < 5; i++) page.click("add-source");
  assert.equal(page.get("sources").children.length, 4);
  assert.equal(page.get("add-source").disabled, true);
  assert.equal(page.get("split-details").open, true);
  assert.equal(page.get("source-rates-0").hidden, true);
  page.tick("source-own-0", true);
  assert.equal(page.get("source-rates-0").hidden, false);
  assert.equal(page.get("source-rates-0").children.length, 4);
  page.get("sources").children[3].children.slice(-1)[0].click();
  assert.equal(page.get("sources").children.length, 3);
  assert.equal(page.get("source-own-0").checked, true);
  assert.equal(page.get("add-source").disabled, false);
});

test("every field a script builds has a label that points at it", () => {
  const page = openPage();
  page.click("load-example");
  const inputs = [];
  const walk = (node) => {
    if (node.tagName === "input") inputs.push(node);
    node.children.forEach(walk);
  };
  ["stages", "sources", "whatif-rates", "weights"].forEach((id) => walk(page.get(id)));
  // Stage names, stage rates and days, each source's name, share, cost and tick,
  // each source's own rates, the what-if rates and the three monthly weights.
  assert.equal(inputs.length, 5 + 8 + 3 * 4 + 3 * 4 + 4 + 3);
  const labels = page.made.filter((node) => node.tagName === "label" && node.attributes.for);
  inputs.forEach((input) => {
    const label = labels.filter((item) => item.attributes.for === input.id).slice(-1)[0];
    assert.ok(label, input.id);
    assert.ok(label.textContent.length > 5, input.id);
    assert.ok(["text", "number", "checkbox"].includes(input.type), input.id);
  });
});

test("clearing takes every number away and leaves the five example names", () => {
  const page = openPage();
  page.click("load-example");
  page.click("clear");
  assert.deepEqual(page.stageNames(), ["Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won"]);
  assert.equal(page.get("target").value + page.get("deal").value + page.get("reps").value + page.get("whatif-deal").value, "");
  assert.equal(page.get("sources").children.length, 0);
  assert.equal(page.text("deals"), "No figure yet");
  assert.equal(page.get("example-note").hidden, true);
});

test("the copied link holds the inputs, and opening it restores them and cleans the address", () => {
  const page = openPage();
  page.click("load-example");
  page.click("copy-link");
  assert.deepEqual(page.copied, [PAGE + EXAMPLE_LINK]);
  assert.deepEqual(page.replaced, []);
  const opened = openPage(EXAMPLE_LINK);
  assert.equal(opened.text("deals"), "28");
  assert.deepEqual(opened.rows("stage-rows")[0], ["Lead", "25%", "4,546", "1,515.2", "349.7", "1,136.4"]);
  assert.equal(opened.get("source-own-1").checked, true);
  assert.equal(opened.get("whatif-rate-3").value, "27");
  assert.equal(opened.get("example-note").hidden, false);
  // The inputs are taken out of the address once they are read.
  assert.deepEqual(opened.replaced, [PAGE]);
});

test("a number the link has to rewrite is carried, and the status line says when it was rounded", () => {
  const page = openPage();
  page.click("load-example");
  page.type("stage-rate-0", ".5");
  page.type("stage-rate-1", "33.3333333");
  page.click("copy-link");
  assert.equal(page.copied.length, 1);
  assert.match(page.copied[0], /&s=Lead:0\.5:5,Qualified%20lead:33\.333333:10,/);
  assert.equal(page.text("copy-status"), "Link copied. Rounded to 6 decimals in the link: the Qualified lead to Meeting rate. Anyone with it can see these numbers.");
  const opened = openPage(page.copied[0].slice(PAGE.length));
  assert.equal(opened.get("stage-rate-0").value, "0.5");
  assert.equal(opened.get("stage-rate-1").value, "33.333333");
  assert.equal(opened.rows("stage-rows")[0][2], page.rows("stage-rows")[0][2]);
});

test("a value the link cannot carry stops the copy, and the field is named", () => {
  const page = openPage();
  page.click("load-example");
  page.type("target", "-500000");
  page.type("stage-days-2", "1e2");
  page.click("copy-link");
  assert.deepEqual(page.copied, []);
  assert.equal(page.get("copy-box").hidden, true);
  assert.equal(
    page.text("copy-status"),
    "Link not copied. A link cannot carry the revenue target; the days from Meeting to Opportunity. It holds plain numbers of 0 or more, " +
      "with at most 15 digits before the point and 6 after. Change those fields and try again."
  );
  // Once the fields are put right the link is copied as before.
  page.type("target", "500000");
  page.type("stage-days-2", "21");
  page.click("copy-link");
  assert.deepEqual(page.copied, [PAGE + EXAMPLE_LINK]);
  assert.equal(page.text("copy-status"), "Link copied. Anyone with it can see these numbers.");
});

test("a link pasted into a page that is already open replaces the inputs", () => {
  const page = openPage();
  page.type("target", "999");
  page.openLink("#v=1&t=100000&p=month&d=2027-02-01&a=5000&n=&k=5&s=Opp:25:30,Won::");
  assert.equal(page.get("target").value, "100000");
  assert.equal(page.get("period").value, "month");
  assert.deepEqual(page.stageNames(), ["Opp", "Won"]);
  assert.deepEqual(page.rows("stage-rows"), [["Opp", "25%", "80", "80", "18.5"], ["Won", "", "20", "20", "4.7"]]);
  assert.deepEqual(page.rows("date-rows")[0], ["Opp", "30", "30", "Jan 29, 2027", "Before the period starts"]);
});

for (const [name, fragment] of [
  ["a script tag", "#<script>alert(1)</script>"],
  ["a script tag after the version", "#v=1&t=<script>alert(document.domain)</script>"],
  ["an image with a handler as a raw stage name", "#v=1&t=1&p=month&d=&a=1&n=&k=5&s=<img src=x onerror=alert(1)>:50:,B::"],
  ["a javascript address", "#javascript:alert(1)"],
  ["a prototype key", "#__proto__[x]=1&constructor[prototype][y]=2"],
  ["nine stages", "#v=1&t=1&p=month&d=&a=1&n=&k=5&s=" + "A:50:,".repeat(8) + "B::"],
  ["a rate that is not a number", "#v=1&t=1&p=month&d=&a=1&n=&k=5&s=A:fifty:,B::"],
  ["a megabyte of text", "#v=1&t=" + "1".repeat(1000000)],
  ["an ordinary anchor", "#results"],
  ["weights that are markup", "#v=1&t=1&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&m=<img src=x onerror=alert(1)>/1/1"],
  ["a negative weight", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&m=1/-1/1"],
  ["weights on a one month period", "#v=1&t=7&p=month&d=&a=1&n=&k=5&s=A:50:,B::&m=1/1/1"],
  ["a cost that is a script", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&x=<script>alert(1)</script>:"],
  ["a cost for a source that is not there", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&x=5:6/7"],
  ["a count so far that is markup", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&r=1:<img src=x onerror=alert(1)>/1"],
  ["a count so far that is negative", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&r=1:-1/1"],
  ["a month done that the period does not have", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&r=4:1/1"],
  ["a month done that is a script", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&r=<script>alert(1)</script>:1/1"],
  ["a count so far for a stage that is not there", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&r=1:1/1/1"],
  ["an open count that is markup", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&o=<img src=x onerror=alert(1)>"],
  ["an open count that is negative", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&o=-1"],
  ["an open count for a stage that is not there", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&o=1/1"],
  ["a capacity stage that is not there", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&q=5:4"],
  ["a capacity stage that is a script", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&q=<script>alert(1)</script>:4"],
  ["a capacity maximum that is markup", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&q=1:<svg onload=alert(1)>"],
  ["a capacity maximum that is negative", "#v=1&t=7&p=quarter&d=&a=1&n=&k=5&s=A:50:,B::&q=1:-4"],
]) {
  test(`a link with ${name} changes nothing on the page`, () => {
    const page = openPage(fragment);
    assert.deepEqual(page.stageNames(), ["Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won"]);
    assert.equal(page.get("target").value, "");
    assert.deepEqual(page.replaced, []);
    // No part of the fragment was written anywhere.
    const marker = fragment.slice(1, 14);
    page.made.forEach((node) => {
      assert.ok(!node.text.includes(marker));
      assert.ok(!String(node.value).includes(marker));
      Object.keys(node.attributes).forEach((key) => assert.ok(!node.attributes[key].includes(marker)));
    });
    // The same link pasted into the open page, after typing, leaves what was typed alone.
    page.type("target", "4242");
    page.openLink(fragment);
    assert.equal(page.get("target").value, "4242");
  });
}

test("hostile stage and source names only ever land as plain text, escaped in Markdown and neutralized in the CSV", () => {
  const stage = '=HYPERLINK("http://bad.example")<b>x</b>';
  assert.equal(stage.length, 40);
  const source = "<script>alert(1)</script>[x](y)";
  // Arrives through a well formed link, which is the only way in besides typing.
  const link = EXAMPLE_LINK.replace("s=Lead:", "s=" + encodeURIComponent(stage) + ":").replace("c=Inbound:", "c=" + encodeURIComponent(source) + ":");
  const page = openPage(link);
  assert.equal(page.get("stage-name-0").value, stage);
  assert.equal(page.rows("stage-rows")[0][0], stage);
  assert.equal(page.rows("split-head")[0][1], source + " (50%)");
  page.made.forEach((node) => {
    // Typed text is only ever a field's value, plain text, or the chart's description.
    Object.keys(node.attributes).forEach((key) => {
      if (key !== "aria-label") assert.ok(!/bad\.example|alert\(1\)/.test(node.attributes[key]), key);
    });
    assert.ok(node.href === undefined || !/bad\.example|alert/.test(String(node.href)));
    assert.ok(!/bad\.example|alert/.test(String(node.id)));
    assert.ok(!/bad\.example|alert/.test(node.className));
  });
  page.click("copy-summary");
  const summary = page.copied[0];
  assert.ok(summary.includes('| =HYPERLINK("http\\://bad.example")&lt;b&gt;x&lt;/b&gt; | 25% | 4,546 |'));
  assert.ok(summary.includes("| &lt;script&gt;alert(1)&lt;/script&gt;\\[x\\](y) (50%) |"));
  assert.doesNotMatch(summary, /<|>/);
  page.click("save-csv");
  assert.deepEqual(page.downloads.map((file) => file.name), ["reverse-funnel-stages.csv"]);
  const lines = olderLines(page.downloads[0].text);
  assert.equal(lines.length, 24);
  assert.ok(lines[0].startsWith("\ufeffStage,Rate to next stage %,"));
  assert.ok(lines[1].startsWith('"\'=HYPERLINK(""http://bad.example"")<b>x</b>",25,5,'), lines[1].slice(0, 60));
});

test("the download of the example is the file the CSV tests expect, with a byte order mark", () => {
  const page = openPage();
  page.click("load-example");
  page.click("save-csv");
  const lines = page.downloads[0].text.split("\r\n");
  assert.equal(lines[0].charCodeAt(0), 0xfeff);
  assert.equal(lines[2], "Qualified lead,40,10,719.6969696969697,720,239.9,55.4,180,91,2026-12-30,Before the period starts,316,278,127,583,-137");
});

test("the copied summary of the example is the Markdown the report tests expect", () => {
  const page = openPage();
  page.click("load-example");
  page.click("copy-summary");
  const Report = require("../report.js");
  assert.equal(page.copied[0], Report.buildSummary(F.compute(F.example(TODAY), TODAY), F));
  assert.ok(page.copied[0].startsWith("## Reverse Funnel Calculator\n"));
});

test("the page makes no link of its own, apart from the one that saves a file", () => {
  const page = openPage(EXAMPLE_LINK);
  page.click("copy-summary");
  page.click("copy-link");
  assert.equal(page.made.filter((node) => node.tagName === "a").length, 0);
  page.click("save-csv");
  const links = page.made.filter((node) => node.tagName === "a");
  assert.equal(links.length, 1);
  assert.match(links[0].href, /^blob:/);
});

test("the funnel's bars take their widths from numbers between 1 and 100, widest at the top", () => {
  const page = openPage();
  page.click("load-example");
  const fills = page.made.filter((node) => node.tagName === "rect" && node.attributes.class === "bar-fill").slice(-5);
  const widths = fills.map((node) => Number(node.attributes.width));
  assert.deepEqual(widths, [100, 15.84, 5.74, 2.88, 1]);
  fills.forEach((node, index) => assert.equal(Number(node.attributes.x), (100 - widths[index]) / 2));
  const others = page.made.filter((node) => node.tagName === "rect" && node.attributes.class === "bar-other").slice(-5);
  assert.deepEqual(others.map((node) => Number(node.attributes.width)), [80.58, 12.82, 4.64, 2.33, 1]);
});

// Monthly weights and spend, on the page.

test("a fresh page has three blank weight fields, no cost, and neither new block", () => {
  const page = openPage();
  assert.equal(page.get("weights").children.length, 3);
  assert.deepEqual([0, 1, 2].map((index) => page.get("weight-" + index).value), ["", "", ""]);
  assert.deepEqual([0, 1, 2].map((index) => page.text("weight-label-" + index)), ["Weight for Jan 2027", "Weight for Feb 2027", "Weight for Mar 2027"]);
  assert.equal(page.get("weights-none").hidden, true);
  assert.equal(page.get("cost").value, "");
  assert.equal(page.text("cost-label"), "Cost for each Lead (optional)");
  assert.equal(page.get("month-block").hidden, true);
  assert.equal(page.get("spend-block").hidden, true);
  assert.notEqual(page.get("weights-details").open, true);
  assert.notEqual(page.get("cost-details").open, true);
});

test("the example shows the month by stage table and the spend, with the figures the math tests expect", () => {
  const page = openPage();
  page.click("load-example");
  assert.equal(page.get("month-block").hidden, false);
  assert.equal(page.text("month-note"), "The weights add up to 100. Each month's share is its weight divided by 100.");
  assert.deepEqual(page.rows("month-head"), [["Month", "Share", "Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won", "Spend"]]);
  assert.deepEqual(page.rows("month-rows"), [
    ["Jan 2027", "20%", "910", "144", "53", "27", "6", "47,474.75"],
    ["Feb 2027", "30%", "1,364", "216", "79", "40", "9", "71,212.12"],
    ["Mar 2027", "50%", "2,273", "360", "131", "66", "14", "118,686.87"],
    ["Whole period", "100%", "4,546", "720", "261", "131", "28", "237,373.74"],
  ]);
  assert.deepEqual(page.get("month-rows").children.map((row) => row.className), ["", "", "", "total"]);
  assert.equal(page.get("spend-block").hidden, false);
  assert.equal(page.text("spend-sentence"), "At the cost you typed, the plan implies a spend of 237,373.74 for the quarter. That is 8,545.45 for each deal: 237,373.74 / 27.7778 deals.");
  assert.equal(page.text("spend-whatif"), "In the what-if the spend is 190,946.5, which is 46,427.24 less than the base. That is 6,874.07 for each deal.");
  assert.equal(page.get("spend-wrap").hidden, false);
  assert.deepEqual(page.rows("spend-head"), [["Source", "Cost for each Lead", "Lead needed", "Spend"]]);
  assert.deepEqual(page.rows("spend-rows"), [
    ["Inbound", "40 (overall)", "1,263", "50,505.05"],
    ["Outbound", "60", "2,778", "166,666.67"],
    ["Partner", "40 (overall)", "506", "20,202.02"],
    ["Total", "", "4,546", "237,373.74"],
  ]);
  assert.equal(page.get("weights-details").open, true);
  assert.equal(page.get("cost-details").open, true);
  assert.equal(page.get("source-cost-1").value, "60");
  assert.equal(page.text("source-cost-label-1"), "Outbound: cost for each Lead (optional, blank uses the overall cost)");
  // The weights and the cost add no warning of their own.
  assert.equal(page.get("warnings").children.length, 3);
});

test("a link made before weights and costs existed opens as it always did, with neither new block", () => {
  const page = openPage(OLD_EXAMPLE_LINK);
  assert.equal(page.text("deals"), "28");
  assert.deepEqual(page.rows("stage-rows")[0], ["Lead", "25%", "4,546", "1,515.2", "349.7", "1,136.4"]);
  assert.deepEqual(page.rows("split-rows")[0], ["Lead", "1,263", "2,778", "506", "4,546"]);
  assert.deepEqual(page.rows("whatif-rows")[0], ["Lead", "4,546", "3,663", "-883"]);
  assert.equal(page.get("warnings").children.length, 3);
  assert.equal(page.get("month-block").hidden, true);
  assert.equal(page.get("spend-block").hidden, true);
  assert.deepEqual([0, 1, 2].map((index) => page.get("weight-" + index).value), ["", "", ""]);
  assert.equal(page.get("cost").value + page.get("source-cost-0").value + page.get("source-cost-1").value + page.get("source-cost-2").value, "");
  assert.deepEqual(page.replaced, [PAGE]);
  // Copying the link again gives the old link back, with nothing added.
  page.click("copy-link");
  assert.deepEqual(page.copied, [PAGE + OLD_EXAMPLE_LINK]);
  // Its download is the stage rows and the block for the sources it has.
  page.click("save-csv");
  assert.equal(olderLines(page.downloads[0].text).length, 11);
  assert.doesNotMatch(page.downloads[0].text, /Month,|Spend|Actuals so far/);
});

test("changing the period rebuilds the weight fields: twelve for a year, none for a month", () => {
  const page = openPage();
  page.click("load-example");
  page.type("period", "year");
  assert.equal(page.get("weights").children.length, 12);
  // The quarter's weights are not kept by position: every month starts blank.
  assert.deepEqual([0, 1, 2, 3, 11].map((index) => page.get("weight-" + index).value), ["", "", "", "", ""]);
  assert.equal(page.text("start-status"), "The period changed, so the monthly weights were cleared.");
  assert.equal(page.text("weight-label-11"), "Weight for Dec 2027");
  assert.equal(page.rows("month-rows").length, 13);
  assert.equal(page.text("month-note"), "No weights are set, so each of the 12 months gets an even share.");
  assert.deepEqual(page.rows("month-rows")[0].slice(0, 3), ["Jan 2027", "8.33%", "379"]);
  assert.deepEqual(page.rows("month-rows")[3].slice(0, 3), ["Apr 2027", "8.33%", "379"]);
  page.get("warnings").children.forEach((item) => assert.doesNotMatch(item.textContent, /no weight/));
  // Weights typed for the year are used, and cleared again by the next change.
  page.type("weight-3", "7");
  assert.deepEqual(page.rows("month-rows")[3].slice(0, 3), ["Apr 2027", "100%", "4,546"]);
  page.type("period", "month");
  assert.equal(page.get("weights").children.length, 0);
  assert.equal(page.get("weights-none").hidden, false);
  assert.equal(page.get("month-block").hidden, true);
  assert.equal(page.get("spend-block").hidden, false);
  page.type("period", "quarter");
  assert.equal(page.get("weights").children.length, 3);
  assert.deepEqual([0, 1, 2].map((index) => page.get("weight-" + index).value), ["", "", ""]);
  assert.equal(page.get("weights-none").hidden, true);
  // With a cost and no weights the table is there, split evenly.
  assert.equal(page.get("month-block").hidden, false);
  assert.equal(page.text("month-note"), "No weights are set, so each of the 3 months gets an even share.");
  assert.equal(page.rows("month-rows")[0][1], "33.33%");
});

test("weights are cleared when the period changes, and kept by everything else", () => {
  const page = openPage();
  page.click("load-example");
  // Typing elsewhere, and changing the start date, leaves the weights alone.
  page.type("target", "600000");
  page.type("start", "2027-04-01");
  assert.deepEqual([0, 1, 2].map((index) => page.get("weight-" + index).value), ["20", "30", "50"]);
  assert.notEqual(page.text("start-status"), "The period changed, so the monthly weights were cleared.");
  page.type("period", "year");
  assert.deepEqual(Array.from({ length: 12 }, (unused, index) => page.get("weight-" + index).value), Array(12).fill(""));
  // Going straight back does not bring them back either.
  page.type("period", "quarter");
  assert.deepEqual([0, 1, 2].map((index) => page.get("weight-" + index).value), ["", "", ""]);
  // With no weights to lose there is nothing to say.
  const plain = openPage();
  plain.type("period", "year");
  assert.equal(plain.text("start-status"), "");
  // A link sets its own period and its own weights, and they are kept.
  const opened = openPage("#v=1&t=1200&p=year&d=2027-01-01&a=10&n=&k=5&s=A:50:,B::&m=1/2/3/4/5/6/7/8/9/10/11/12");
  assert.equal(opened.get("weight-11").value, "12");
  assert.equal(opened.text("start-status"), "Numbers loaded from the link.");
});

test("typing a weight shows the by month table, and odd weights are explained", () => {
  const page = openPage();
  page.type("target", "100000");
  page.type("deal", "5000");
  ["20", "50", "25", "50"].forEach((rate, index) => page.type("stage-rate-" + index, rate));
  assert.equal(page.get("month-block").hidden, true);
  page.type("weight-2", "3");
  assert.equal(page.get("month-block").hidden, false);
  assert.deepEqual(page.rows("month-rows").map((row) => row[1]), ["0%", "0%", "100%", "100%"]);
  assert.equal(page.get("warnings").children.slice(-1)[0].textContent, "Jan 2027 and Feb 2027 have no weight, so they count as 0 and get none of the volume. Leave every month blank for an even split.");
  page.type("weight-0", "1");
  page.type("weight-1", "-4");
  assert.deepEqual(page.rows("month-rows").map((row) => row[1]), ["25%", "0%", "75%", "100%"]);
  assert.equal(page.get("warnings").children.slice(-1)[0].textContent, "The weight for Feb 2027 is not a number of 0 or more, so it counts as 0.");
  ["0", "0", "0"].forEach((weight, index) => page.type("weight-" + index, weight));
  assert.deepEqual(page.rows("month-rows").map((row) => row[1]), ["33.33%", "33.33%", "33.33%", "100%"]);
  assert.equal(page.get("warnings").children.slice(-1)[0].textContent, "Every monthly weight is 0, so there is nothing to split by and the months are split evenly.");
  assert.equal(page.text("month-note"), "Every weight is 0, so each of the 3 months gets an even share.");
  page.made.forEach((node) => assert.doesNotMatch(node.text, /NaN|Infinity|undefined|null/));
  assert.deepEqual(page.replaced, []);
});

test("typing a cost shows the spend, with no source table until the target is split", () => {
  const page = openPage();
  page.type("target", "100000");
  page.type("deal", "5000");
  ["20", "50", "25", "50"].forEach((rate, index) => page.type("stage-rate-" + index, rate));
  assert.equal(page.get("spend-block").hidden, true);
  page.type("cost", "10");
  assert.equal(page.get("spend-block").hidden, false);
  assert.equal(page.text("spend-sentence"), "At the cost you typed, the plan implies a spend of 16,000 for the quarter. That is 800 for each deal: 16,000 / 20 deals.");
  assert.equal(page.get("spend-wrap").hidden, true);
  assert.equal(page.get("spend-whatif").hidden, true);
  assert.equal(page.get("spend-rows").children.length, 0);
  page.type("cost", "-10");
  assert.equal(page.text("spend-sentence"), "The spend cannot be worked out until the cost for each Lead is a number of 0 or more.");
  assert.equal(page.get("month-block").hidden, true);
  page.type("cost", "");
  assert.equal(page.get("spend-block").hidden, true);
});

test("a source with no cost and no overall cost is named, and the spend shows no figure", () => {
  const page = openPage();
  page.click("load-example");
  page.type("cost", "");
  assert.equal(page.text("spend-sentence"), "The spend cannot be worked out: Inbound and Partner have no cost for each Lead. Enter an overall cost, or a cost for every source.");
  assert.equal(page.get("spend-wrap").hidden, true);
  assert.deepEqual(page.rows("month-head"), [["Month", "Share", "Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won"]]);
  page.type("source-cost-0", "0");
  page.type("source-cost-2", "12.5");
  assert.match(page.text("spend-sentence"), /^At the cost you typed, the plan implies a spend of 172,979\.8 for the quarter\./);
  assert.deepEqual(page.rows("spend-rows")[0], ["Inbound", "0", "1,263", "0"]);
});

test("the cost and weight labels follow the first stage's name and the start date", () => {
  const page = openPage();
  page.click("load-example");
  page.type("stage-name-0", "Signup");
  assert.equal(page.text("cost-label"), "Cost for each Signup (optional)");
  assert.equal(page.text("source-cost-label-0"), "Inbound: cost for each Signup (optional, blank uses the overall cost)");
  assert.deepEqual(page.rows("spend-head"), [["Source", "Cost for each Signup", "Signup needed", "Spend"]]);
  page.type("start", "2027-04-15");
  assert.equal(page.text("weight-label-1"), "Weight for Month 2, from May 15, 2027");
  assert.equal(page.rows("month-rows")[1][0], "Month 2, from May 15, 2027");
  page.type("start", "");
  assert.equal(page.text("weight-label-1"), "Weight for Month 2");
});

test("weights and costs are kept when a stage or a source is added, and cleared by Clear", () => {
  const page = openPage();
  page.click("load-example");
  page.click("add-stage");
  page.click("add-source");
  assert.deepEqual([0, 1, 2].map((index) => page.get("weight-" + index).value), ["20", "30", "50"]);
  assert.equal(page.get("cost").value, "40");
  assert.deepEqual([0, 1, 2, 3].map((index) => page.get("source-cost-" + index).value), ["", "60", "", ""]);
  page.click("clear");
  assert.deepEqual([0, 1, 2].map((index) => page.get("weight-" + index).value), ["", "", ""]);
  assert.equal(page.get("cost").value, "");
  assert.equal(page.get("month-block").hidden, true);
  assert.equal(page.get("spend-block").hidden, true);
});

test("the copied summary and the download carry the months and the spend", () => {
  const page = openPage();
  page.click("load-example");
  page.click("copy-summary");
  assert.ok(page.copied[0].includes("### By month\n"));
  assert.ok(page.copied[0].includes("| Mar 2027 | 50% | 2,273 | 360 | 131 | 66 | 14 | 118,686.87 |"));
  assert.ok(page.copied[0].includes("### Spend needed\n"));
  page.click("save-csv");
  const lines = page.downloads[0].text.split("\r\n");
  assert.equal(lines[8], "Jan 2027,20,910,144,53,27,6,47474.74747474748,,,,,,,,");
  assert.equal(lines[17], "Implied cost for each deal,,,,8545.454545454544,,,,,,,,,,,");
});

test("the page says the spend is arithmetic from the cost typed in, in the same words as the summary", () => {
  const Report = require("../report.js");
  const flat = html.replace(/\s+/g, " ");
  assert.ok(flat.includes(Report.SPEND_NOTE));
  assert.ok(flat.includes(Report.MONTH_NOTE));
  assert.match(Report.SPEND_NOTE, /It is arithmetic from your own cost\. It is not a budget, a quote or a forecast of what that volume will cost\./);
  // The spend and month blocks are part of the results, so they print with them.
  const results = html.slice(html.indexOf('<section id="results"'), html.indexOf('<section id="how"'));
  assert.ok(results.includes('id="month-block"') && results.includes('id="spend-block"'));
  assert.doesNotMatch(results.slice(results.indexOf('id="month-block"'), results.indexOf('id="sens-title"')), /no-print/);
});

// Each source's own funnel, and the actuals so far, on the page.

const ACTUALS_LINK = EXAMPLE_LINK + "&r=1:800/150/30/20/4";
const typeActuals = (page) => {
  page.type("done", "1");
  ["800", "150", "30", "20", "4"].forEach((count, index) => page.type("actual-" + index, count));
};
const options = (page) => page.get("done").children.map((option) => option.value + "=" + option.textContent);

test("a fresh page has a count so far field for each stage, a choice of months, and no actuals block", () => {
  const page = openPage();
  assert.equal(page.get("actuals").children.length, 5);
  assert.deepEqual([0, 4].map((index) => page.text("actual-label-" + index)), ["Lead count so far (optional)", "Closed won count so far (optional)"]);
  assert.deepEqual([0, 1, 2, 3, 4].map((index) => page.get("actual-" + index).value), ["", "", "", "", ""]);
  assert.equal(page.get("done").value, "");
  assert.equal(page.get("progress-block").hidden, true);
  assert.equal(page.get("split-block").hidden, true);
  assert.deepEqual(page.rows("reconcile"), []);
  // The opening period starts on Jan 1, 2027, so the choices name the months.
  assert.deepEqual(options(page), ["=Not set", "1=1 of 3 months, to the end of Jan 2027", "2=2 of 3 months, to the end of Feb 2027", "3=3 of 3 months, to the end of Mar 2027"]);
});

test("the example shows each source as a funnel of its own, the rates it uses, and whether the sources add up", () => {
  const page = openPage();
  page.click("load-example");
  assert.deepEqual(page.rows("source-funnel-head")[0], [
    "Source", "Share", "Revenue", "Closed won", "Rates", "Lead to Closed won rate", "Lead for each Closed won", "Lead needed", "Lead per week", "Share of all Lead",
  ]);
  assert.deepEqual(page.rows("source-funnel-rows"), [
    ["Inbound", "50%", "250,000", "14", "The main rates", "1.1%", "90.91", "1,263", "97.2", "27.78%"],
    ["Outbound", "30%", "150,000", "9", "Its own", "0.3%", "333.33", "2,778", "213.7", "61.11%"],
    ["Partner", "20%", "100,000", "6", "The main rates", "1.1%", "90.91", "506", "38.9", "11.11%"],
    ["Total", "100%", "500,000", "28", "", "0.6111%", "163.64", "4,546", "349.7", "100%"],
  ]);
  assert.equal(page.get("source-funnel-rows").children[3].className, "total");
  assert.deepEqual(page.rows("source-rates-head")[0], ["Step", "Inbound", "Outbound", "Partner", "Main rates"]);
  assert.deepEqual(page.rows("source-rates-rows")[0], ["Lead to Qualified lead", "25%", "10%", "25%", "25%"]);
  assert.deepEqual(page.rows("source-rates-rows")[3], ["Opportunity to Closed won", "22%", "20%", "22%", "22%"]);
  const notes = page.get("reconcile").children.map((item) => item.textContent);
  assert.deepEqual(notes, F.compute(F.example(TODAY), TODAY).split.notes);
  assert.equal(notes.length, 3);
  assert.equal(notes[2], "At the main rates alone the whole target would need a Lead count of 2,526. With each source's own rates the plan needs 4,546, which is 2,020 more.");
  // The table that was there before is unchanged.
  assert.deepEqual(page.rows("split-rows")[0], ["Lead", "1,263", "2,778", "506", "4,546"]);
  // Taking the sources away takes the block away, notes and all.
  [2, 1, 0].forEach((index) => page.get("sources").children[index].children.slice(-1)[0].click());
  assert.equal(page.get("split-block").hidden, true);
  assert.deepEqual(page.rows("reconcile"), []);
});

test("unticking a source's own rates changes its funnel and the notes at once", () => {
  const page = openPage();
  page.click("load-example");
  page.tick("source-own-1", false);
  assert.deepEqual(page.rows("source-funnel-rows")[1].slice(0, 8), ["Outbound", "30%", "150,000", "9", "The main rates", "1.1%", "90.91", "758"]);
  const notes = page.get("reconcile").children.map((item) => item.textContent);
  assert.equal(notes[notes.length - 1], "Every source uses the main rates, so splitting the target does not change the totals.");
  page.type("source-share-2", "5");
  assert.ok(page.get("reconcile").children.some((item) => /^The shares add up to 85%, not 100%\. The other 15% of the target has no source\./.test(item.textContent)));
  assert.equal(page.rows("source-funnel-rows")[3][0], "Unassigned");
});

test("choosing a month and typing counts shows planned by now, the pace needed and the stage furthest behind", () => {
  const page = openPage();
  page.click("load-example");
  assert.equal(page.get("progress-block").hidden, true);
  typeActuals(page);
  assert.equal(page.get("progress-block").hidden, false);
  assert.equal(page.text("progress-basis"), "1 of 3 months is done. 20% of the period's volume was planned by now, by the monthly weights.");
  assert.equal(
    page.text("progress-sentence"),
    "Furthest behind is Meeting: 30 so far against 53 planned by now, which is 57.67% of the plan to date and 23 short. " +
      "To still reach 261 it needs 231 more, which is 115.1 a month for the 2 months left. The plan for those months was 104.1 a month."
  );
  assert.deepEqual(page.rows("progress-head")[0], [
    "Stage", "Planned by now", "Actual so far", "Ahead or behind", "Of plan to date", "Still needed", "Needed a month from here", "Needed a week from here", "Planned a month from here",
  ]);
  assert.deepEqual(page.rows("progress-rows"), [
    ["Lead", "910", "800", "Behind by 110", "88%", "3,746", "1,872.8", "432.2", "1,818.2"],
    ["Qualified lead", "144", "150", "Ahead by 6", "104.21%", "570", "284.9", "65.8", "287.9"],
    ["Meeting", "53", "30", "Behind by 23", "57.67%", "231", "115.1", "26.6", "104.1"],
    ["Opportunity", "27", "20", "Behind by 7", "76.89%", "111", "55.1", "12.7", "52.1"],
    ["Closed won", "6", "4", "Behind by 2", "72%", "24", "11.9", "2.8", "11.2"],
  ]);
  // Only the stage furthest behind is marked.
  assert.deepEqual(page.get("progress-rows").children.map((row) => row.className), ["", "", "most", "", ""]);
  // Nothing else on the page moved.
  assert.equal(page.text("deals"), "28");
  assert.deepEqual(page.rows("stage-rows")[0], ["Lead", "25%", "4,546", "1,515.2", "349.7", "1,136.4"]);
  assert.equal(page.get("example-note").hidden, true);
  // Taking the actuals away again takes the block away.
  page.type("done", "");
  [0, 1, 2, 3, 4].forEach((index) => page.type("actual-" + index, ""));
  assert.equal(page.get("progress-block").hidden, true);
  assert.equal(page.get("example-note").hidden, false);
});

test("counts with no month chosen, and a month with no counts, each say what to do next", () => {
  const page = openPage();
  page.click("load-example");
  page.type("actual-0", "800");
  assert.equal(page.get("progress-block").hidden, false);
  assert.equal(page.text("progress-sentence"), "Choose how much of the period is done to compare the counts so far with the plan.");
  assert.equal(page.get("progress-wrap").hidden, true);
  assert.equal(page.get("progress-help").hidden, true);
  assert.equal(page.get("progress-basis").hidden, true);
  assert.deepEqual(page.rows("progress-rows"), []);
  page.type("actual-0", "");
  page.type("done", "2");
  assert.equal(page.text("progress-sentence"), "Type a count so far for at least one stage to compare it with the plan.");
  assert.equal(page.get("progress-wrap").hidden, false);
  assert.deepEqual(page.rows("progress-rows")[0], ["Lead", "2,273", "Not set", "", "", "", "", "", "2,272.8"]);
  page.type("actual-0", "-3");
  assert.ok(page.get("warnings").children.some((item) => item.textContent === "The count so far for Lead is not a number of 0 or more, so it is left out."));
  assert.deepEqual(page.rows("progress-rows")[0].slice(0, 4), ["Lead", "2,273", "Not set", ""]);
});

test("when every month is done the pace columns go and the sentence says the period is over", () => {
  const page = openPage();
  page.click("load-example");
  typeActuals(page);
  page.type("done", "3");
  assert.deepEqual(page.rows("progress-head")[0], ["Stage", "Planned by now", "Actual so far", "Ahead or behind", "Of plan to date", "Still needed"]);
  assert.deepEqual(page.rows("progress-rows")[4], ["Closed won", "28", "4", "Behind by 24", "14.4%", "24"]);
  assert.match(page.text("progress-sentence"), /The period is over, 231 short of the 261 needed\.$/);
  assert.equal(page.text("progress-basis"), "3 of 3 months are done, so the whole plan was due by now.");
});

test("the copied link holds the actuals, and opening it restores them with their section open", () => {
  const page = openPage();
  page.click("load-example");
  typeActuals(page);
  page.click("copy-link");
  assert.deepEqual(page.copied, [PAGE + ACTUALS_LINK]);
  const opened = openPage(ACTUALS_LINK);
  assert.equal(opened.get("done").value, "1");
  assert.deepEqual([0, 1, 2, 3, 4].map((index) => opened.get("actual-" + index).value), ["800", "150", "30", "20", "4"]);
  assert.equal(opened.get("actuals-details").open, true);
  assert.deepEqual(opened.rows("progress-rows"), page.rows("progress-rows"));
  assert.equal(opened.text("progress-sentence"), page.text("progress-sentence"));
  assert.deepEqual(opened.replaced, [PAGE]);
  // A link with no actuals leaves the section closed and the block hidden.
  const plain = openPage(EXAMPLE_LINK);
  assert.notEqual(plain.get("actuals-details").open, true);
  assert.equal(plain.get("progress-block").hidden, true);
  assert.equal(plain.get("done").value, "");
});

test("a link made before the actuals existed opens with the same figures as ever, and copies back as it was", () => {
  for (const link of [OLD_EXAMPLE_LINK, EXAMPLE_LINK]) {
    const page = openPage(link);
    assert.equal(page.text("deals"), "28");
    assert.deepEqual(page.rows("stage-rows"), [
      ["Lead", "25%", "4,546", "1,515.2", "349.7", "1,136.4"],
      ["Qualified lead", "40%", "720", "239.9", "55.4", "180"],
      ["Meeting", "50%", "261", "86.8", "20.1", "65.1"],
      ["Opportunity", "22%", "131", "43.4", "10.1", "32.6"],
      ["Closed won", "", "28", "9.3", "2.2", "7"],
    ]);
    assert.deepEqual(page.rows("split-rows")[0], ["Lead", "1,263", "2,778", "506", "4,546"]);
    assert.deepEqual(page.rows("whatif-rows")[0], ["Lead", "4,546", "3,663", "-883"]);
    assert.equal(page.get("progress-block").hidden, true);
    page.click("copy-link");
    assert.deepEqual(page.copied, [PAGE + link]);
  }
});

test("changing the period clears how much is done, says so, and offers the new period's months", () => {
  const page = openPage();
  page.click("load-example");
  typeActuals(page);
  page.type("period", "year");
  assert.equal(page.get("done").value, "");
  assert.equal(page.text("start-status"), "The period changed, so the monthly weights and how much of the period is done were cleared.");
  assert.equal(options(page).length, 13);
  assert.equal(options(page)[12], "12=12 of 12 months, to the end of Dec 2027");
  // The counts are kept, and the page asks for the month again.
  assert.equal(page.get("actual-0").value, "800");
  assert.equal(page.text("progress-sentence"), "Choose how much of the period is done to compare the counts so far with the plan.");
  page.type("done", "6");
  assert.equal(page.text("progress-basis"), "6 of 12 months are done. 50% of the period's volume was planned by now, with the months split evenly.");
  page.type("period", "month");
  assert.equal(page.text("start-status"), "The period changed, so how much of the period is done was cleared.");
  assert.deepEqual(options(page), ["=Not set", "1=The whole month"]);
  page.type("done", "1");
  assert.equal(page.text("progress-basis"), "The month is done, so the whole plan was due by now.");
});

test("the choices follow the start date, and a start in the middle of a month only counts the months", () => {
  const page = openPage();
  page.click("load-example");
  page.type("done", "2");
  page.type("start", "2027-04-01");
  assert.deepEqual(options(page).slice(1), ["1=1 of 3 months, to the end of Apr 2027", "2=2 of 3 months, to the end of May 2027", "3=3 of 3 months, to the end of Jun 2027"]);
  // The choice is kept: it is a number of months, not a date.
  assert.equal(page.get("done").value, "2");
  page.type("start", "2027-04-15");
  assert.deepEqual(options(page).slice(1), ["1=1 of 3 months", "2=2 of 3 months", "3=3 of 3 months"]);
  page.type("start", "");
  assert.deepEqual(options(page).slice(1), ["1=1 of 3 months", "2=2 of 3 months", "3=3 of 3 months"]);
  assert.equal(page.get("done").value, "2");
});

test("the counts so far follow the stages when one is added, removed or renamed, and Clear takes them away", () => {
  const page = openPage();
  page.click("load-example");
  typeActuals(page);
  page.click("add-stage");
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((index) => page.get("actual-" + index).value), ["800", "150", "30", "20", "", "4"]);
  assert.equal(page.get("done").value, "1");
  page.get("stages").children[1].children.slice(-1)[0].click();
  assert.deepEqual([0, 1, 2, 3, 4].map((index) => page.get("actual-" + index).value), ["800", "30", "20", "", "4"]);
  page.type("stage-name-0", "Signup");
  assert.equal(page.text("actual-label-0"), "Signup count so far (optional)");
  assert.equal(page.rows("progress-rows")[0][0], "Signup");
  page.click("clear");
  assert.equal(page.get("done").value, "");
  assert.deepEqual([0, 1, 2, 3, 4].map((index) => page.get("actual-" + index).value), ["", "", "", "", ""]);
  assert.equal(page.get("progress-block").hidden, true);
});

test("every count so far field and the month choice has a label, and the new tables have a name", () => {
  const page = openPage();
  page.click("load-example");
  const labels = page.made.filter((node) => node.tagName === "label").map((node) => node.attributes.for);
  [0, 1, 2, 3, 4].forEach((index) => assert.ok(labels.includes("actual-" + index), "actual-" + index));
  assert.match(html, /<label for="done">How much of the period is done<\/label>\s*<select id="done"><\/select>/);
  for (const [wrap, title] of [["source-funnel", "source-funnel-title"], ["source-rates", "source-rates-title"], ["progress", "progress-title"]]) {
    assert.match(html, new RegExp(`<div[^>]*class="table-wrap" tabindex="0" role="region" aria-labelledby="${title}">\\s*<table id="${wrap}-table">`), wrap);
    assert.match(html, new RegExp(`<h[34] id="${title}">`), title);
  }
  assert.match(html, /<ul id="reconcile" class="notes" aria-labelledby="reconcile-title"><\/ul>/);
});

test("hostile names in the source funnel and the actuals only ever land as plain text", () => {
  const stage = '=HYPERLINK("http://bad.example")<b>x</b>';
  const source = "<script>alert(1)</script>[x](y)";
  const link = ACTUALS_LINK.replace("s=Lead:", "s=" + encodeURIComponent(stage) + ":").replace("c=Inbound:", "c=" + encodeURIComponent(source) + ":");
  const page = openPage(link);
  assert.equal(page.rows("source-funnel-rows")[0][0], source);
  assert.equal(page.rows("source-funnel-head")[0][7], stage + " needed");
  assert.equal(page.rows("source-rates-head")[0][1], source);
  assert.equal(page.rows("progress-rows")[0][0], stage);
  assert.equal(page.text("actual-label-0"), stage + " count so far (optional)");
  assert.ok(page.get("reconcile").children[0].textContent.includes(stage));
  page.made.forEach((node) => {
    Object.keys(node.attributes).forEach((key) => {
      if (key !== "aria-label") assert.ok(!/bad\.example|alert\(1\)/.test(node.attributes[key]), key);
    });
    assert.ok(node.href === undefined || !/bad\.example|alert/.test(String(node.href)));
    assert.ok(!/bad\.example|alert/.test(String(node.id)));
    assert.ok(!/bad\.example|alert/.test(node.className));
    // Typed text is never an option's value or a table's class.
    if (node.tagName === "option") assert.match(String(node.value), /^\d{0,2}$/);
  });
  page.click("copy-summary");
  const summary = page.copied[0];
  assert.ok(summary.includes('| =HYPERLINK("http\\://bad.example")&lt;b&gt;x&lt;/b&gt; | 910 | 800 | Behind by 110 |'));
  assert.ok(summary.includes("| &lt;script&gt;alert(1)&lt;/script&gt;\\[x\\](y) | 50% | 250,000 |"));
  assert.doesNotMatch(summary, /<|>/);
  page.click("save-csv");
  const lines = olderLines(page.downloads[0].text);
  assert.equal(lines.length, 31);
  assert.ok(lines[21].startsWith("<script>alert(1)</script>[x](y),50,250000,"));
  assert.ok(lines[26].startsWith('"\'=HYPERLINK(""http://bad.example"")<b>x</b>",1,2,'), lines[26]);
  lines.forEach((line) => assert.doesNotMatch(line, /^[=+\-@]/));
});

test("the copied summary and the download carry each source's funnel and the actuals", () => {
  const page = openPage();
  page.click("load-example");
  typeActuals(page);
  page.click("copy-summary");
  assert.ok(page.copied[0].includes("### Each source's own funnel\n"));
  assert.ok(page.copied[0].includes("| Outbound | 30% | 150,000 | 9 | Its own | 0.3% | 333.33 | 2,778 | 213.7 | 61.11% |"));
  assert.ok(page.copied[0].includes("### Actuals so far against the plan\n"));
  assert.ok(page.copied[0].includes("| Meeting | 53 | 30 | Behind by 23 | 57.67% | 231 | 115.1 | 26.6 | 104.1 |"));
  page.click("save-csv");
  const lines = olderLines(page.downloads[0].text);
  assert.equal(lines.length, 31);
  assert.equal(lines[22], "Outbound,30,150000,8.333333333333334,10,30,50,20,0.3,333.33333333333337,2777.7777777777774,61.11111111111111,,,,");
  assert.equal(lines[28], "Meeting,1,2,52.02020202020202,53,30,-23,57.66990291262136,230.1010101010101,115.1,26.6,104.1,,,,");
});

test("the page says what the actuals are and are not, in the same words as the summary", () => {
  const Report = require("../report.js");
  const flat = html.replace(/\s+/g, " ");
  assert.ok(flat.includes(Report.PROGRESS_NOTE));
  assert.ok(flat.includes("You choose the month: the page does not read the date for this."));
  assert.ok(flat.includes("Leave it all blank to skip it."));
  // The actuals add no new reading of the clock. Today is still read in one place.
  assert.equal(read("app.js").match(/new Date\(/g).length, 1);
  const actuals = read("app.js").slice(read("app.js").indexOf("function buildDone("), read("app.js").indexOf("// The labels that carry a stage or source name"));
  assert.ok(actuals.length > 0);
  assert.doesNotMatch(actuals, /Date|todayIso/);
  const math = read("funnel.js");
  const progress = math.slice(math.indexOf("// Actuals so far against the plan."), math.indexOf("var deals = roundUp(dealsExact);"));
  assert.ok(progress.length > 0);
  assert.doesNotMatch(progress, /today|Date/);
});

// The creation calendar, the open pipeline and the capacity check, on the page.

const NEW_LINK = EXAMPLE_LINK + "&o=200/50/30/10&q=2:3";
const choices = (page, id) => page.get(id).children.map((option) => [option.value, option.textContent]);
const items = (page, id) => page.get(id).children.map((item) => item.textContent);

test("a fresh page has an open count field for each stage before the last, a choice of stage, and no new block", () => {
  const page = openPage();
  assert.equal(page.get("open").children.length, 4);
  assert.deepEqual([0, 1, 2, 3].map((index) => page.get("open-" + index).value), ["", "", "", ""]);
  assert.equal(page.get("open-4"), undefined);
  assert.equal(page.text("open-label-0"), "Lead open now (optional)");
  assert.equal(page.text("open-label-3"), "Opportunity open now (optional)");
  assert.deepEqual(choices(page, "capacity-stage"), [["", "Not set"], ["0", "Lead"], ["1", "Qualified lead"], ["2", "Meeting"], ["3", "Opportunity"], ["4", "Closed won"]]);
  assert.equal(page.get("capacity-stage").value, "");
  assert.equal(page.get("capacity-max").value, "");
  assert.equal(page.text("capacity-max-label"), "The most of that stage one rep can handle in a week (optional)");
  assert.equal(page.get("open-block").hidden, true);
  assert.equal(page.get("capacity-block").hidden, true);
  assert.equal(page.get("calendar-block").hidden, true);
  assert.equal(page.text("calendar-note"), "The creation calendar needs a revenue target and an average deal size first.");
  assert.notEqual(page.get("open-details").open, true);
  assert.notEqual(page.get("capacity-details").open, true);
});

test("the example shows the creation calendar, with the months that are over marked and the totals at the foot", () => {
  const page = openPage();
  page.click("load-example");
  assert.equal(page.get("calendar-block").hidden, false);
  assert.deepEqual(page.rows("calendar-head"), [["Create in", "Lead", "Qualified lead", "Meeting", "Opportunity", "Closed won", "Note"]]);
  assert.deepEqual(page.rows("calendar-rows"), [
    ["Sep 2026", "118", "0", "0", "0", "0", "Already over, and before the period starts"],
    ["Oct 2026", "987", "140", "34", "0", "0", "Already over, and before the period starts"],
    ["Nov 2026", "1,609", "233", "72", "25", "0", "Already over, and before the period starts"],
    ["Dec 2026", "1,833", "349", "118", "43", "0", "Before the period starts"],
    ["Jan 2027", "0", "0", "38", "63", "6", ""],
    ["Feb 2027", "0", "0", "0", "0", "9", ""],
    ["Mar 2027", "0", "0", "0", "0", "14", ""],
    ["Before the period starts", "4,546", "720", "223", "68", "0", ""],
    ["Whole plan", "4,546", "720", "261", "131", "28", ""],
  ]);
  assert.deepEqual(page.get("calendar-rows").children.map((row) => row.className), ["flagged", "flagged", "flagged", "", "", "", "", "total", "total"]);
  assert.equal(items(page, "calendar-sentences").length, 2);
  assert.equal(page.get("calendar-sentences").hidden, false);
  assert.match(page.text("calendar-note"), /^Each month's deals, by the monthly weights, are taken to close evenly across the days of the month\./);
  // The example has no open pipeline and no capacity check.
  assert.equal(page.get("open-block").hidden, true);
  assert.equal(page.get("capacity-block").hidden, true);
  assert.equal(page.get("example-note").hidden, false);
});

test("the calendar goes when the start date goes, and says why", () => {
  const page = openPage();
  page.click("load-example");
  page.type("start", "");
  assert.equal(page.get("calendar-block").hidden, true);
  assert.equal(page.text("calendar-note"), "Enter the first day of the period to see the creation calendar.");
  assert.equal(page.get("calendar-rows").children.length, 0);
});

test("typing open counts shows what they should become, the arithmetic, and what is still to create", () => {
  const page = openPage();
  page.click("load-example");
  page.type("open-0", "200");
  page.type("open-1", "50");
  page.type("open-2", "30");
  page.type("open-3", "10");
  assert.equal(page.get("open-block").hidden, false);
  assert.equal(
    page.text("open-sentence"),
    "Carried forward at the remaining rates, the open pipeline should become 8.49 Closed won. The plan needs 27.7778, so 19.29 still have to come from new Lead. That takes a Lead count of 3,156, not 4,546."
  );
  assert.deepEqual(page.rows("open-rows"), [
    ["Lead", "4,546", "200", "0.6111%", "1.22", "1,389.58", "3,156"],
    ["Qualified lead", "720", "50", "3.8596%", "1.93", "188.35", "532"],
    ["Meeting", "261", "30", "10.6796%", "3.2", "50", "211"],
    ["Opportunity", "131", "10", "21.3592%", "2.14", "10", "121"],
    ["Closed won", "28", "", "", "", "", "28"],
  ]);
  assert.deepEqual(items(page, "open-lines"), F.compute(Object.assign(F.example(TODAY), { open: ["200", "50", "30", "10"] }), TODAY).pipeline.lines);
  assert.equal(items(page, "open-lines")[3], "Opportunity: 130.05 needed - 10 open at this stage = 120.05, shown as 121.");
  assert.equal(items(page, "open-notes").length, 2);
  // The plan's own table is untouched, and the calendar now holds what is still to create.
  assert.deepEqual(page.rows("stage-rows")[0], ["Lead", "25%", "4,546", "1,515.2", "349.7", "1,136.4"]);
  assert.deepEqual(page.rows("calendar-rows")[8], ["Still to create", "3,156", "532", "211", "121", "28", ""]);
  assert.match(page.text("calendar-note"), /The counts are what still has to be created after the open pipeline/);
  assert.equal(page.get("example-note").hidden, true);
  // Taking the counts away again puts everything back.
  [0, 1, 2, 3].forEach((index) => page.type("open-" + index, ""));
  assert.equal(page.get("open-block").hidden, true);
  assert.deepEqual(page.rows("calendar-rows")[8], ["Whole plan", "4,546", "720", "261", "131", "28", ""]);
  assert.equal(page.get("example-note").hidden, false);
});

test("an open count that cannot be used is named, and the block says there is nothing to use", () => {
  const page = openPage();
  page.click("load-example");
  page.type("open-0", "-5");
  assert.equal(page.get("open-block").hidden, false);
  assert.equal(page.text("open-sentence"), "No open count can be used yet. See the notes above.");
  assert.equal(page.get("open-wrap").hidden, true);
  assert.equal(page.get("open-lines-block").hidden, true);
  assert.ok(items(page, "warnings").includes("The open count for Lead is not a number of 0 or more, so it is left out."));
});

test("choosing a stage and typing a maximum says plainly that the plan needs more, and by how much", () => {
  const page = openPage();
  page.click("load-example");
  page.type("capacity-stage", "2");
  assert.equal(page.get("capacity-block").hidden, false);
  assert.equal(page.text("capacity-max-label"), "The most Meeting one rep can handle in a week (optional)");
  assert.equal(page.text("capacity-sentence"), "Spread over the 13 weeks of the quarter, the plan needs 5.1 Meeting for each rep each week. Type the most one rep can handle in a week to compare.");
  assert.deepEqual(page.rows("capacity-head"), [["Create in", "Meeting", "For each rep each week"]]);
  page.type("capacity-max", "6");
  assert.equal(page.text("capacity-sentence"), "Spread over the 13 weeks of the quarter, the plan needs 5.1 Meeting for each rep each week, which is within the maximum of 6 you typed.");
  assert.match(page.text("capacity-months"), /The plan needs more than the maximum in some months: 1 of 7 months needs more than the maximum of 6: Dec 2026 \(by 0\.8\)\.$/);
  page.type("capacity-max", "3");
  assert.equal(
    page.text("capacity-sentence"),
    "The plan needs more than the maximum. Spread over the 13 weeks of the quarter, it needs 5.1 Meeting for each rep each week, which is 2.1 more than the maximum of 3 you typed. At 3 a week that volume takes 6.7 reps, and the plan has 4."
  );
  assert.equal(page.text("capacity-basis"), "260.1 Meeting / 13 weeks / 4 reps = 5.0019 for each rep each week, shown rounded up as 5.1.");
  assert.deepEqual(page.rows("capacity-head"), [["Create in", "Meeting", "For each rep each week", "Against the maximum of 3"]]);
  assert.deepEqual(page.rows("capacity-rows"), [
    ["Sep 2026", "0", "0", "Within"],
    ["Oct 2026", "34", "2", "Within"],
    ["Nov 2026", "72", "4.2", "Over by 1.2"],
    ["Dec 2026", "118", "6.8", "Over by 3.8"],
    ["Jan 2027", "38", "2.2", "Within"],
    ["Feb 2027", "0", "0", "Within"],
    ["Mar 2027", "0", "0", "Within"],
  ]);
  assert.deepEqual(page.get("capacity-rows").children.map((row) => row.className), ["", "", "flagged", "flagged", "", "", ""]);
});

test("the capacity check asks for what it lacks: the stage, the reps", () => {
  const page = openPage();
  page.click("load-example");
  page.type("capacity-max", "3");
  assert.equal(page.get("capacity-block").hidden, false);
  assert.equal(page.text("capacity-sentence"), "Choose a stage to check its figures for each rep each week.");
  assert.equal(page.get("capacity-wrap").hidden, true);
  assert.equal(page.get("capacity-note").hidden, true);
  page.type("capacity-stage", "2");
  page.type("reps", "");
  assert.equal(page.text("capacity-sentence"), "Enter the number of reps to see the Meeting figure for each rep each week.");
  page.type("reps", "4");
  page.type("capacity-max", "0");
  assert.ok(items(page, "warnings").includes("The most Meeting for each rep each week is not a number above 0, so nothing is compared with it."));
  assert.doesNotMatch(page.text("capacity-sentence"), /maximum/);
});

test("the page has no maximum of its own: the field opens blank, and nothing is compared until one is typed", () => {
  assert.match(html, /<input id="capacity-max" type="number" inputmode="decimal" min="0" step="any" autocomplete="off" \/>/);
  assert.doesNotMatch(html, /id="capacity-max"[^>]*\svalue=/);
  assert.ok(html.replace(/\s+/g, " ").includes("There is no built-in maximum: the only one is the number you type."));
  assert.equal(F.example(TODAY).capacity.max, "");
  assert.equal(F.emptyState(TODAY).capacity.max, "");
  const page = openPage();
  page.click("load-example");
  page.type("capacity-stage", "2");
  assert.doesNotMatch(page.text("capacity-sentence") + page.text("capacity-months"), /maximum|Over|Within/);
  page.rows("capacity-rows").forEach((cells) => assert.equal(cells.length, 3));
});

test("the copied link holds the open pipeline and the capacity check, and opening it restores them with their sections open", () => {
  const page = openPage();
  page.click("load-example");
  ["200", "50", "30", "10"].forEach((value, index) => page.type("open-" + index, value));
  page.type("capacity-stage", "2");
  page.type("capacity-max", "3");
  page.click("copy-link");
  assert.deepEqual(page.copied, [PAGE + NEW_LINK]);
  const opened = openPage(NEW_LINK);
  assert.deepEqual([0, 1, 2, 3].map((index) => opened.get("open-" + index).value), ["200", "50", "30", "10"]);
  assert.equal(opened.get("capacity-stage").value, "2");
  assert.equal(opened.get("capacity-max").value, "3");
  assert.equal(opened.get("open-details").open, true);
  assert.equal(opened.get("capacity-details").open, true);
  assert.deepEqual(opened.rows("open-rows"), page.rows("open-rows"));
  assert.deepEqual(opened.rows("calendar-rows"), page.rows("calendar-rows"));
  assert.deepEqual(opened.rows("capacity-rows"), page.rows("capacity-rows"));
  assert.equal(opened.text("capacity-sentence"), page.text("capacity-sentence"));
  assert.match(opened.text("capacity-sentence"), /which is 1\.1 more than the maximum of 3 you typed/);
  assert.deepEqual(opened.replaced, [PAGE]);
});

test("a link made before the three features existed opens with the same figures as ever, both new sections closed, and copies back as it was", () => {
  for (const link of [OLD_EXAMPLE_LINK, EXAMPLE_LINK, ACTUALS_LINK]) {
    const page = openPage(link);
    assert.equal(page.text("deals"), "28");
    assert.deepEqual(page.rows("stage-rows").map((cells) => cells[2]), ["4,546", "720", "261", "131", "28"]);
    assert.deepEqual(page.rows("date-rows").map((cells) => cells[3]), ["Dec 25, 2026", "Dec 30, 2026", "Jan 9, 2027", "Jan 30, 2027", "Mar 31, 2027"]);
    assert.deepEqual(page.rows("sens-rows")[0], ["Lead to Qualified lead", "25%", "7,766", "+3,220", "3,325", "-1,221"]);
    assert.equal(page.get("open-block").hidden, true);
    assert.equal(page.get("capacity-block").hidden, true);
    assert.notEqual(page.get("open-details").open, true);
    assert.notEqual(page.get("capacity-details").open, true);
    assert.deepEqual([0, 1, 2, 3].map((index) => page.get("open-" + index).value), ["", "", "", ""]);
    assert.equal(page.get("capacity-stage").value, "");
    // The calendar is of the whole plan.
    assert.equal(page.rows("calendar-rows").slice(-1)[0][0], "Whole plan");
    page.click("copy-link");
    assert.deepEqual(page.copied, [PAGE + link]);
  }
});

test("the open counts and the capacity check follow the stages when one is added, removed or renamed, and Clear takes them away", () => {
  const page = openPage(NEW_LINK);
  page.click("add-stage");
  assert.deepEqual([0, 1, 2, 3, 4].map((index) => page.get("open-" + index).value), ["200", "50", "30", "10", ""]);
  assert.equal(page.get("capacity-stage").value, "2");
  assert.equal(choices(page, "capacity-stage").length, 7);
  assert.equal(choices(page, "capacity-stage")[5][1], "Stage 5");
  // Remove the first stage: Meeting is now the second stage, and still the one that is checked.
  page.get("stages").children[0].children.slice(-1)[0].click();
  assert.deepEqual([0, 1, 2, 3].map((index) => page.get("open-" + index).value), ["50", "30", "10", ""]);
  assert.equal(page.get("capacity-stage").value, "1");
  assert.equal(page.text("capacity-max-label"), "The most Meeting one rep can handle in a week (optional)");
  page.type("stage-name-1", "Demo");
  assert.equal(choices(page, "capacity-stage")[2][1], "Demo");
  assert.equal(page.text("open-label-1"), "Demo open now (optional)");
  assert.equal(page.text("capacity-max-label"), "The most Demo one rep can handle in a week (optional)");
  assert.equal(page.get("capacity-stage").value, "1");
  // Removing the stage that is checked clears the choice, and the page asks for one.
  page.get("stages").children[1].children.slice(-1)[0].click();
  assert.equal(page.get("capacity-stage").value, "");
  assert.equal(page.get("capacity-max").value, "3");
  assert.equal(page.text("capacity-sentence"), "Choose a stage to check its figures for each rep each week.");
  page.click("clear");
  assert.deepEqual([0, 1, 2, 3].map((index) => page.get("open-" + index).value), ["", "", "", ""]);
  assert.equal(page.get("capacity-max").value, "");
  assert.equal(page.get("open-block").hidden, true);
  assert.equal(page.get("capacity-block").hidden, true);
});

test("changing the period keeps the open counts and the capacity check, and rebuilds the calendar", () => {
  const page = openPage(NEW_LINK);
  page.type("period", "year");
  assert.deepEqual([0, 1, 2, 3].map((index) => page.get("open-" + index).value), ["200", "50", "30", "10"]);
  assert.equal(page.get("capacity-stage").value, "2");
  assert.equal(page.get("capacity-max").value, "3");
  const labels = page.rows("calendar-rows").map((cells) => cells[0]);
  assert.equal(labels[0], "Sep 2026");
  assert.equal(labels[labels.length - 3], "Dec 2027");
  assert.match(page.text("capacity-sentence"), /^Spread over the 52 weeks of the year,/);
});

test("every open count field and both capacity fields have a label, and the new tables have a name", () => {
  const page = openPage(NEW_LINK);
  [0, 1, 2, 3].forEach((index) => {
    const label = page.get("open-label-" + index);
    assert.equal(label.attributes.for, "open-" + index);
    assert.ok(label.textContent.length > 10);
  });
  assert.match(html, /<label for="capacity-stage">Stage to check<\/label>/);
  assert.match(html, /<label for="capacity-max" id="capacity-max-label">/);
  for (const [table, title] of [["open-table", "open-title"], ["calendar-table", "calendar-title"], ["capacity-table", "capacity-title"]]) {
    assert.match(html, new RegExp(`aria-labelledby="${title}">\\s*<table id="${table}">`));
    assert.match(html, new RegExp(`<h3 id="${title}">`));
  }
  assert.match(html, /<ul id="open-notes" class="notes notes-warn" aria-label="Notes on the open pipeline"><\/ul>/);
  assert.match(html, /<ul id="calendar-sentences" class="notes notes-warn" aria-label="Notes on the creation calendar"><\/ul>/);
});

test("hostile names in the open pipeline, the calendar and the capacity check only ever land as plain text", () => {
  const stage = '=HYPERLINK("http://bad.example")<b>x</b>';
  const second = "<script>alert(1)</script>[x](y)";
  const link = NEW_LINK.replace("s=Lead:", "s=" + encodeURIComponent(stage) + ":").replace(",Meeting:", "," + encodeURIComponent(second) + ":");
  const page = openPage(link);
  assert.equal(page.rows("open-rows")[0][0], stage);
  assert.equal(page.rows("calendar-head")[0][1], stage);
  assert.equal(page.rows("capacity-head")[0][1], second);
  assert.equal(choices(page, "capacity-stage")[3][1], second);
  assert.equal(page.get("capacity-stage").value, "2");
  assert.ok(page.text("open-label-0").startsWith(stage));
  assert.ok(items(page, "open-lines")[0].startsWith(stage + ": "));
  page.made.forEach((node) => {
    Object.keys(node.attributes).forEach((key) => {
      if (key !== "aria-label") assert.ok(!/bad\.example|alert\(1\)/.test(node.attributes[key]), key);
    });
    assert.ok(node.href === undefined || !/bad\.example|alert/.test(String(node.href)));
    assert.ok(!/bad\.example|alert/.test(String(node.id)));
    assert.ok(!/bad\.example|alert/.test(node.className));
    // An option's value is its place, never its name.
    if (node.tagName === "option") assert.match(String(node.value), /^\d{0,2}$/);
  });
  page.click("copy-summary");
  const summary = page.copied[0];
  assert.ok(summary.includes("### Open pipeline already in hand\n"));
  assert.ok(summary.includes('| =HYPERLINK("http\\://bad.example")&lt;b&gt;x&lt;/b&gt; | 4,546 | 200 |'));
  assert.ok(summary.includes("| Create in | &lt;script&gt;alert(1)&lt;/script&gt;\\[x\\](y) | For each rep each week |"));
  assert.doesNotMatch(summary, /<|>/);
  page.click("save-csv");
  const lines = page.downloads[0].text.split("\r\n");
  assert.ok(lines.some((line) => line.startsWith("Open pipeline,")));
  assert.ok(lines.some((line) => line.startsWith("Capacity check,<script>alert(1)</script>[x](y) to create (exact),")));
  lines.forEach((line) => assert.doesNotMatch(line.replace(/^\ufeff/, ""), /^[=+\-@]/));
  assert.ok(lines.some((line) => line.startsWith('"\'=HYPERLINK(""http://bad.example"")<b>x</b>",4545.4')));
});

test("the copied summary and the download carry the calendar, the open pipeline and the capacity check", () => {
  const Report = require("../report.js");
  const page = openPage(NEW_LINK);
  page.click("copy-summary");
  const state = Object.assign(F.example(TODAY), { open: ["200", "50", "30", "10"], capacity: { stage: "2", max: "3" } });
  assert.equal(page.copied[0], Report.buildSummary(F.compute(state, TODAY), F));
  assert.ok(page.copied[0].includes("| Nov 2026 | 58 | 3.4 | Over by 0.4 |"));
  page.click("save-csv");
  const lines = page.downloads[0].text.split("\r\n");
  assert.deepEqual(olderLines(page.downloads[0].text), lines.slice(0, 24));
  assert.equal(lines[25].split(",")[0], "Open pipeline");
  assert.equal(lines.length, 24 + 7 + 10 + 10);
  assert.equal(lines[lines.length - 5], "Nov 2026,57.68095703579574,3.3277475212959087,3,Yes,0.4,,,,,,,,,,");
});

test("the page says what the three new blocks are and are not, in the same words as the summary", () => {
  const Report = require("../report.js");
  const flat = html.replace(/\s+/g, " ");
  assert.ok(flat.includes(Report.PIPELINE_NOTE));
  assert.ok(flat.includes(Report.CALENDAR_NOTE));
  assert.ok(flat.includes(Report.CAPACITY_NOTE));
  assert.ok(flat.includes(Report.MONTH_NOTE));
  assert.ok(flat.includes("Leave it all blank and nothing changes."));
  assert.ok(flat.includes("<strong>Creation calendar</strong>"));
  assert.ok(flat.includes("<strong>Open pipeline</strong>"));
  assert.ok(flat.includes("<strong>Capacity check</strong>"));
  // The three features read the clock nowhere new. Today is still read in one place and handed to the math.
  assert.equal(read("app.js").match(/new Date\(/g).length, 1);
  const built = read("app.js").slice(read("app.js").indexOf("function buildOpen("), read("app.js").indexOf("// The labels that carry a stage or source name"));
  assert.ok(built.length > 0);
  assert.doesNotMatch(built, /Date|todayIso/);
  // The stage choices are rebuilt only from stage names, and a choice's value is its place.
  assert.match(built, /option\.value = String\(index\);/);
});

// The numbers and links in the README are checked against the code, so the
// docs cannot drift from what the page does.
const readme = read("README.md");

test("the README's creation calendar matches a real run", () => {
  const Report = require("../report.js");
  const result = F.compute(F.example(TODAY), TODAY);
  const made = Report.calendarTable(result, F);
  assert.ok(readme.includes("| " + made.headers.join(" | ") + " |"));
  made.rows.forEach((cells) => assert.ok(readme.includes("| " + cells.join(" | ") + " |"), cells.join(" | ")));
  assert.ok(readme.includes(result.calendar.note));
  result.calendar.sentences.forEach((sentence) => assert.ok(readme.includes("- " + sentence), sentence));
  assert.ok(readme.includes(`The by month table above puts ${F.formatCount(result.monthly.months[0].counts[0])} leads in January. The calendar puts none there`));
  assert.equal(result.calendar.rows[4].label, "Jan 2027");
  assert.equal(result.calendar.rows[4].counts[0], 0);
  assert.ok(readme.includes(`the calendar lists the last ${F.MAX_CALENDAR_MONTHS} calendar months one by one`));
  // The worked dates in "How it is worked out": 60 days before March 1 and March 31, 2027.
  assert.equal(F.formatDate(F.isoDate(F.parseDate("2027-03-01") - 60)), "Dec 31, 2026");
  assert.equal(F.formatDate(F.isoDate(F.parseDate("2027-03-31") - 60)), "Jan 30, 2027");
  assert.ok(readme.includes("the volume behind the deals of March 1 to March 31, 2027 is created December 31 to January 30"));
});

test("the README's open pipeline and capacity figures match a real run", () => {
  const Report = require("../report.js");
  const Share = require("../share.js");
  const state = Object.assign(F.example(TODAY), { open: ["200", "50", "30", "10"], capacity: { stage: "2", max: "3" } });
  const result = F.compute(state, TODAY);
  assert.ok(readme.includes("type open counts of 200, 50, 30 and 10, choose Meeting as the stage to check and type a maximum of 3"));
  for (const made of [Report.pipelineTable(result, F), Report.capacityTable(result, F)]) {
    assert.ok(readme.includes("| " + made.headers.join(" | ") + " |"));
    made.rows.forEach((cells) => assert.ok(readme.includes("| " + cells.join(" | ") + " |"), cells.join(" | ")));
  }
  assert.ok(readme.includes(result.pipeline.sentence));
  assert.equal(result.pipeline.lines.length, 4);
  result.pipeline.lines.concat(result.pipeline.notes).forEach((line) => assert.ok(readme.includes("- " + line), line));
  const calendar = Report.calendarTable(result, F);
  assert.ok(readme.includes("| " + calendar.rows[calendar.rows.length - 1].join(" | ") + " |"));
  assert.ok(readme.includes(result.capacity.sentence));
  assert.ok(readme.includes(result.capacity.basis));
  assert.ok(readme.includes(result.capacity.monthSentence));
  const link = Share.encode(F.normalize(state));
  assert.ok(readme.includes("`" + link.slice(link.indexOf("&o=")) + "`"));
});

test("the README says that the 1.1 over the maximum in its capacity example is an exact 1.0404 rounded up", () => {
  const state = Object.assign(F.example(TODAY), { open: ["200", "50", "30", "10"], capacity: { stage: "2", max: "3" } });
  const capacity = F.compute(state, TODAY).capacity;
  const exact = capacity.perRepWeekExact - 3;
  assert.equal(exact.toFixed(4), "1.0404");
  assert.match(capacity.sentence, /it needs 4\.1 Meeting for each rep each week, which is 1\.1 more than the maximum of 3 you typed/);
  assert.ok(
    readme.includes(
      capacity.basis +
        ` The 1.1 is rounded up too: ${capacity.perRepWeekExact.toFixed(4)} - 3 = ${exact.toFixed(4)} over the maximum, shown rounded up as 1.1. It is worked out from the exact figure, not from the shown 4.1.`
    )
  );
  assert.doesNotMatch(readme, /shown rounded up as 4\.1\.\n/);
});

test("the README keeps the limits of the three new features honest", () => {
  const limits = readme.slice(readme.indexOf("## Limits"), readme.indexOf("## Security"));
  assert.ok(limits.includes("Open pipeline is carried forward at the same rates as new volume."));
  assert.ok(limits.includes("The page does not know how long an open deal has been in its stage."));
  assert.ok(limits.includes("The creation calendar takes every unit to need exactly the days you typed for each step"));
  assert.ok(limits.includes("The tool holds no figure for what a rep can handle and does not say whether yours is reasonable."));
  assert.ok(readme.includes("There is no built-in maximum."));
  assert.doesNotMatch(readme, /reps? (can|should) (typically|usually|normally)|a typical rep|most reps/i);
});

test("the README links the live demo and only known places", () => {
  assert.ok(readme.includes("**[Try the live demo](" + PAGE + ")**"));
  const links = [...readme.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => m[1]);
  assert.ok(links.length > 20);
  links.forEach((url) => assert.match(url, /^https:\/\/(seankhenry\.com(\/tools\/[a-z-]+)?|github\.com\/shenrydev\/[A-Za-z-]+(\/actions\/workflows\/test\.yml(\/badge\.svg)?)?|shenrydev\.github\.io\/reverse-funnel-calculator\/)$/, url));
});

test("the README lists the other tools in the series and leaves this one out", () => {
  const start = readme.indexOf("## More free GTM tools");
  const table = readme.slice(start, readme.indexOf("## Contributing"));
  const rows = table.split("\n").filter((line) => /^\| \[/.test(line));
  assert.equal(rows.length, 19);
  rows.forEach((row) => {
    assert.match(row, /^\| \[[^\]]+\]\(https:\/\/seankhenry\.com\/tools\/[a-z-]+\) \| [^|]+ \| \[Source\]\(https:\/\/github\.com\/shenrydev\/[A-Za-z-]+\) \|$/);
  });
  assert.ok(table.includes("[GTM Systems Scorecard](https://seankhenry.com/tools/gtm-systems-scorecard)"));
  assert.ok(table.includes("[Source](https://github.com/shenrydev/GTM-Systems-Scorecard)"));
  assert.doesNotMatch(table, /reverse-funnel/i);
  // The two tools from the same launch round.
  assert.ok(table.includes("| [ICP Account Scorer](https://seankhenry.com/tools/icp-account-scorer) |"));
  assert.ok(table.includes("[Source](https://github.com/shenrydev/ICP-account-scorer)"));
  assert.ok(table.includes("| [Pipeline Coverage Calculator](https://seankhenry.com/tools/pipeline-coverage-calculator) |"));
  assert.ok(table.includes("[Source](https://github.com/shenrydev/pipeline-coverage-calculator)"));
  // Every other tool in the series has a row, with its page and its source.
  for (const [name, page, repo] of [
    ["Speed-to-Lead Calculator", "speed-to-lead-calculator", "speed-to-lead-calculator"],
    ["CRM Dedupe Auditor", "crm-dedupe-auditor", "crm-dedupe-auditor"],
    ["Rev Share and Payout Calculator", "rev-share-payout-calculator", "rev-share-payout-calculator"],
    ["Dedupe CLI", "dedupe-cli", "Dedupe-CLI"],
    ["GTM Agent Skills", "gtm-agent-skills", "gtm-agent-skills"],
    ["GTM MCP Server", "gtm-mcp-server", "GTMMCPserver"],
    ["Awesome GTM Engineering", "awesome-gtm-engineering", "awesome-gtm-engineering"],
    ["Agent Guardrail Starter", "agent-guardrail-starter", "agent-guardrail-starter"],
    ["Account Research Brief", "account-research-brief", "account-research-brief"],
    ["Call Transcript to CRM Notes", "call-transcript-to-crm-notes", "call-transcript-to-crm-notes"],
    ["Sales Capacity Planner", "sales-capacity-planner", "sales-capacity-planner"],
    ["CAC Payback and LTV Calculator", "cac-payback-ltv-calculator", "cac-payback-ltv-calculator"],
    ["Sales Commission Calculator", "sales-commission-calculator", "sales-commission-calculator"],
    ["Discount Impact Calculator", "discount-impact-calculator", "discount-impact-calculator"],
    ["Outbound Math Calculator", "outbound-math-calculator", "outbound-math-calculator"],
  ]) {
    const row = rows.find((line) => line.startsWith(`| [${name}](https://seankhenry.com/tools/${page}) |`));
    assert.ok(row, name);
    assert.ok(row.endsWith(`| [Source](https://github.com/shenrydev/${repo}) |`), name);
  }
  assert.ok(rows.some((line) => line.includes("(https://seankhenry.com/tools/revops-plugin)") && line.includes("(https://github.com/shenrydev/RevOpspluginforClaudeCode)")));
  // No tool is listed twice, and the series is not given a count that goes stale.
  const names = rows.map((row) => row.match(/^\| \[([^\]]+)\]/)[1]);
  assert.equal(new Set(names).size, names.length);
  assert.ok(table.includes("This is one of a series of open source tools."));
  assert.doesNotMatch(table, /one of (two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|\d+)\b/i);
});

test("the README's month and spend figures match a real run", () => {
  const Report = require("../report.js");
  const result = F.compute(F.example(TODAY), TODAY);
  const byMonth = Report.monthTable(result, F);
  const bySource = Report.spendTable(result, F);
  assert.ok(readme.includes("| " + byMonth.headers.join(" | ") + " |"));
  assert.ok(readme.includes("| " + bySource.headers.join(" | ") + " |"));
  byMonth.rows.concat(bySource.rows).forEach((cells) => assert.ok(readme.includes("| " + cells.join(" | ") + " |"), cells.join(" | ")));
  assert.ok(readme.includes(result.monthly.note));
  assert.ok(readme.includes(result.spend.sentence));
  assert.ok(readme.includes(result.spend.whatIf.sentence));
  const state = F.example(TODAY);
  assert.ok(readme.includes(`The months are weighted ${state.weights.slice(0, 2).join(", ")} and ${state.weights[2]}.`));
  assert.ok(readme.includes(`The example's cost is ${state.cost} for each lead, and ${state.sources[1].cost} for an outbound one.`));
});

test("the README keeps the limits of the weights and the spend honest", () => {
  const limits = readme.slice(readme.indexOf("## Limits"), readme.indexOf("## Security"));
  assert.ok(limits.includes("Spend is arithmetic from the cost you type. It is not a budget, a quote or a forecast of what leads will cost."));
  assert.ok(limits.includes("Monthly weights are your own guess at the season."));
  // The flat split is still said to be flat, and the calendar's own limits are given.
  assert.ok(limits.includes("The by month table is a flat split: every stage gets the same share in the same month."));
  assert.ok(limits.includes("The creation calendar is the table that respects lag, by moving each stage earlier by its days."));
  assert.doesNotMatch(limits, /not a calendar of when to create each lead|A real funnel lags/);
  assert.ok(limits.includes("It leaves out pay, tools, and anything spent further down the funnel."));
  assert.doesNotMatch(readme, /cost per lead (is|averages|should be) \d|typical cost|average cost per lead/i);
});

test("the README's example figures match a real run", () => {
  const result = F.compute(F.example(TODAY), TODAY);
  result.stages.forEach((stage, index) => {
    const whatIf = result.whatIf.stages[index];
    const line = `| ${stage.name} | ${F.formatCount(stage.count)} | ${F.formatNumber(stage.perWeek, 1)} | ${F.formatDate(stage.createBy)} | ${F.formatCount(whatIf.count)} |`;
    assert.ok(readme.includes(line), line);
  });
  assert.ok(readme.includes(result.dealsNote));
  assert.ok(readme.includes(result.sensitivity.sentence));
  assert.ok(readme.includes(result.whatIf.sentence));
  assert.ok(readme.includes(`a full cycle of ${result.cycleDays} days against a period of ${result.period.days} days`));
  result.split.sources.forEach((source) => {
    assert.ok(readme.includes(`| ${source.name} | ${source.share}% | ${source.own ? "Its own" : "The main rates"} | ${F.formatCount(source.counts[0])} | ${F.formatCount(source.counts[4])} |`), source.name);
  });
});

test("the README's source funnel and its notes match a real run", () => {
  const Report = require("../report.js");
  const result = F.compute(F.example(TODAY), TODAY);
  const made = Report.sourceTable(result, F);
  assert.ok(readme.includes("| " + made.headers.join(" | ") + " |"));
  made.rows.forEach((cells) => assert.ok(readme.includes("| " + cells.join(" | ") + " |"), cells.join(" | ")));
  assert.equal(result.split.notes.length, 3);
  result.split.notes.forEach((note) => assert.ok(readme.includes("- " + note), note));
});

test("the README's actuals figures match a real run", () => {
  const Report = require("../report.js");
  const Share = require("../share.js");
  const state = Object.assign(F.example(TODAY), { actuals: { months: "1", counts: ["800", "150", "30", "20", "4"] } });
  const result = F.compute(state, TODAY);
  const made = Report.progressTable(result, F);
  assert.ok(readme.includes("| " + made.headers.join(" | ") + " |"));
  made.rows.forEach((cells) => assert.ok(readme.includes("| " + cells.join(" | ") + " |"), cells.join(" | ")));
  assert.ok(readme.includes(result.progress.basis));
  assert.ok(readme.includes(result.progress.sentence));
  assert.ok(readme.includes("type counts so far of 800, 150, 30, 20 and 4"));
  const link = Share.encode(F.normalize(state));
  assert.ok(readme.includes("`" + link.slice(link.indexOf("&r=")) + "`"));
});

test("the README keeps the limits of the actuals and the link honest", () => {
  const limits = readme.slice(readme.indexOf("## Limits"), readme.indexOf("## Security"));
  assert.ok(limits.includes("Still needed takes no credit for a later stage being ahead"));
  assert.ok(limits.includes("It is not a forecast of where the period will end."));
  assert.ok(limits.includes("The page does not read the date to work out how far through the period you are."));
  assert.ok(limits.includes("A value the link cannot hold stops the copy, and the page names the field."));
  assert.doesNotMatch(readme, /on track to|will hit|will miss|is likely to/i);
});

test("the docs give the link's real limits", () => {
  const Share = require("../share.js");
  const security = read("SECURITY.md");
  assert.equal(Share.MAX_LENGTH, 6500);
  assert.ok(security.includes("no longer than 6,500 characters"));
  assert.ok(security.includes("the fifteen known one-letter keys"));
  assert.match(read("share.js"), /var REQUIRED = \[("\w", ){7}"\w"\];\s+var OPTIONAL = \[("\w", ){6}"\w"\];/);
  assert.ok(readme.includes("at most 15 digits before the point and 6 after"));
  assert.ok(security.includes("more than 15 digits before the point"));
});

test("the README's limits on stages and sources match the code", () => {
  assert.ok(readme.includes(`${F.MIN_STAGES} to ${F.MAX_STAGES} stages`));
  assert.ok(readme.includes(`up to ${F.MAX_SOURCES} sources`));
  assert.ok(readme.includes(`${F.MAX_NAME} characters`));
});

test("the README shows the screenshot, and the file is a real PNG", () => {
  assert.match(readme, /\]\(screenshot\.png\)\]\(https:\/\/shenrydev\.github\.io\/reverse-funnel-calculator\/\)/);
  const png = fs.readFileSync(path.join(root, "screenshot.png"));
  assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
  // The width is stored as four bytes at offset 16.
  assert.equal(png.readUInt32BE(16), 1280);
});

test("SECURITY.md names every script the page loads, and the count it gives is right", () => {
  const security = read("SECURITY.md");
  ["index.html"].concat(scripts).forEach((name) => assert.ok(security.includes("`" + name + "`"), name));
  assert.match(security, /It is eight small files/);
  assert.equal(scripts.length + 1, 8);
});
