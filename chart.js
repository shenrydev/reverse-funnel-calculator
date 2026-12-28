// Draws the funnel: one centered bar for each stage, in plain SVG. No library.
// Each bar's width is a number set as an SVG attribute, in proportion to the
// stage's count, and the stage name and count are written beside it as text.
// Colors come from classes in style.css.
(function (root) {
  "use strict";

  var SVG = "http://www.w3.org/2000/svg";

  function el(name, attrs) {
    var node = document.createElementNS(SVG, name);
    Object.keys(attrs || {}).forEach(function (key) {
      node.setAttribute(key, attrs[key]);
    });
    return node;
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // A bar width from 1 to 100, whatever was passed in. A stage with a count
  // always gets a bar that can be seen.
  function clamp(share) {
    var value = Math.round(Number(share) * 100) / 100;
    return isFinite(value) ? Math.min(100, Math.max(1, value)) : 1;
  }

  // `stages` is a list of { name, count, other }. `count` is the base count
  // and `other` is the what-if count, or undefined when there is no what-if.
  // `countText` turns a count into the text to show.
  function draw(container, stages, countText) {
    while (container.firstChild) container.removeChild(container.firstChild);
    var largest = 0;
    stages.forEach(function (stage) {
      [stage.count, stage.other].forEach(function (value) {
        if (typeof value === "number" && isFinite(value) && value > largest) largest = value;
      });
    });
    var words = [];
    stages.forEach(function (stage) {
      var known = typeof stage.count === "number" && isFinite(stage.count);
      var compared = typeof stage.other === "number" && isFinite(stage.other);
      var row = make("div", "funnel-row");
      row.appendChild(make("span", "funnel-name", stage.name));
      var svg = el("svg", { class: "funnel-bar", viewBox: "0 0 100 10", preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" });
      svg.appendChild(el("rect", { class: "bar-track", x: 0, y: 0, width: 100, height: 10 }));
      if (known && largest > 0) {
        var width = clamp((stage.count / largest) * 100);
        svg.appendChild(el("rect", { class: "bar-fill", x: (100 - width) / 2, y: 0, width: width, height: compared ? 6 : 10 }));
      }
      if (compared && largest > 0) {
        var other = clamp((stage.other / largest) * 100);
        svg.appendChild(el("rect", { class: "bar-other", x: (100 - other) / 2, y: 7, width: other, height: 3 }));
      }
      row.appendChild(svg);
      row.appendChild(make("span", "funnel-value", known ? countText(stage.count) : "No figure"));
      container.appendChild(row);
      words.push(stage.name + ": " + (known ? countText(stage.count) : "no figure") + (compared ? ", what if " + countText(stage.other) : ""));
    });
    container.setAttribute(
      "aria-label",
      "Funnel chart of the count needed at each stage. " + words.join(". ") + ". The table below has the same figures."
    );
  }

  var api = { draw: draw };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RevFunnelChart = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
