/* FundPilot calculator. Pure state machine (testable in Node) + a thin DOM layer. */
(function (root) {
  "use strict";

  var OPS = { "+": "+", "-": "\u2212", "*": "\u00d7", "/": "\u00f7" };
  var MAX_DIGITS = 15;

  function clean(n) { return Number(n.toPrecision(12)); }

  /** Evaluate [num, op, num, ...] with * and / before + and -. Throws "DIV0" on division by zero. */
  function evaluate(tokens) {
    var t = tokens.slice(), i;
    for (i = 1; i < t.length; i += 2) {
      if (t[i] === "*" || t[i] === "/") {
        if (t[i] === "/" && t[i + 1] === 0) throw new Error("DIV0");
        var v = t[i] === "*" ? t[i - 1] * t[i + 1] : t[i - 1] / t[i + 1];
        t.splice(i - 1, 3, v);
        i -= 2;
      }
    }
    var result = t[0];
    for (i = 1; i < t.length; i += 2) result = t[i] === "+" ? result + t[i + 1] : result - t[i + 1];
    return clean(result);
  }

  function createCalculator() {
    var s = { tokens: [], entry: "", done: false, error: null, expr: "" };

    function numToEntry(n) {
      if (!isFinite(n)) return "0";
      return Math.abs(n) >= 1e15 || (Math.abs(n) < 1e-9 && n !== 0) ? n.toExponential(6) : String(n);
    }
    function resetIfNeeded() {
      if (s.error) { s.tokens = []; s.entry = ""; s.error = null; s.expr = ""; s.done = false; }
    }
    function startFresh() {
      if (s.done) { s.tokens = []; s.entry = ""; s.done = false; s.expr = ""; }
    }

    var api = {
      state: s,
      digit: function (d) {
        resetIfNeeded(); startFresh();
        if (s.entry === "0") s.entry = d === "0" ? "0" : d;
        else if (s.entry.replace(/[-.]/g, "").length < MAX_DIGITS) s.entry += d;
        s.expr = tokensText(s.tokens);
      },
      dot: function () {
        resetIfNeeded(); startFresh();
        if (s.entry === "") s.entry = "0.";
        else if (s.entry.indexOf(".") === -1 && s.entry.indexOf("e") === -1) s.entry += ".";
      },
      operator: function (op) {
        resetIfNeeded();
        s.done = false;
        if (s.entry !== "") { s.tokens.push(Number(s.entry)); s.entry = ""; }
        else if (s.tokens.length === 0) s.tokens.push(0);
        var last = s.tokens[s.tokens.length - 1];
        if (typeof last === "string") s.tokens[s.tokens.length - 1] = op;
        else s.tokens.push(op);
        s.expr = tokensText(s.tokens);
      },
      percent: function () {
        resetIfNeeded();
        if (s.entry === "") return;
        var cur = Number(s.entry), pending = s.tokens[s.tokens.length - 1];
        if ((pending === "+" || pending === "-") && s.tokens.length >= 2) {
          var left = evaluate(s.tokens.slice(0, -1).concat([]));
          cur = clean(left * cur / 100);
        } else cur = clean(cur / 100);
        s.entry = numToEntry(cur);
        s.done = false;
      },
      equals: function () {
        resetIfNeeded();
        var tokens = s.tokens.slice();
        if (s.entry !== "") tokens.push(Number(s.entry));
        if (typeof tokens[tokens.length - 1] === "string") tokens.pop();
        if (tokens.length === 0) return;
        if (tokens.length === 1) { s.entry = numToEntry(tokens[0]); s.tokens = []; s.done = true; s.expr = ""; return; }
        var text = tokensText(tokens) + " =";
        try {
          var result = evaluate(tokens);
          s.entry = numToEntry(result); s.tokens = []; s.done = true; s.expr = text;
        } catch (e) {
          s.error = "Cannot divide by zero"; s.tokens = []; s.entry = ""; s.expr = text;
        }
      },
      clear: function () { s.tokens = []; s.entry = ""; s.done = false; s.error = null; s.expr = ""; },
      del: function () {
        if (s.error) return api.clear();
        if (s.done) { s.done = false; s.expr = ""; }
        if (s.entry !== "") s.entry = s.entry.slice(0, -1);
        else if (typeof s.tokens[s.tokens.length - 1] === "string") {
          s.tokens.pop();
          s.entry = numToEntry(s.tokens.pop());
        }
        if (s.entry === "-" ) s.entry = "";
        s.expr = tokensText(s.tokens);
      },
      press: function (k) {
        if (/^[0-9]$/.test(k)) api.digit(k);
        else if (k === ".") api.dot();
        else if (OPS[k]) api.operator(k);
        else if (k === "percent") api.percent();
        else if (k === "equals") api.equals();
        else if (k === "clear") api.clear();
        else if (k === "delete") api.del();
      },
      display: function () {
        if (s.error) return s.error;
        return s.entry === "" ? (s.tokens.length ? numToEntry(s.tokens[s.tokens.length - 2] || 0) : "0") : s.entry;
      },
    };
    return api;
  }

  function tokensText(tokens) {
    return tokens.map(function (t) { return typeof t === "string" ? OPS[t] : formatNumber(t); }).join(" ");
  }
  function formatNumber(n, locale) {
    if (Math.abs(n) >= 1e15) return n.toExponential(6);
    return n.toLocaleString(locale || "en-IN", { maximumFractionDigits: 10 });
  }
  function formatEntry(entry, locale) {
    if (entry === "" ) return "0";
    if (entry.indexOf("e") > -1) return entry;
    var neg = entry.charAt(0) === "-" ? "-" : "";
    var body = neg ? entry.slice(1) : entry;
    var parts = body.split(".");
    var int = Number(parts[0] || "0").toLocaleString(locale || "en-IN", { maximumFractionDigits: 0 });
    return neg + int + (parts.length > 1 ? "." + parts[1] : "");
  }

  var api = { createCalculator: createCalculator, evaluate: evaluate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.FPCalc = api;

  // ---------------- DOM layer ----------------
  if (typeof document === "undefined") return;
  document.addEventListener("DOMContentLoaded", function () {
    var valueEl = document.getElementById("calcValue");
    var exprEl = document.getElementById("calcExpr");
    if (!valueEl) return;
    var calc = createCalculator();

    function render() {
      var loc = (root.FP && root.FP.locale()) || "en-IN";
      valueEl.classList.toggle("err", !!calc.state.error);
      valueEl.textContent = calc.state.error ? calc.state.error : formatEntry(calc.display(), loc);
      exprEl.textContent = calc.state.expr + (calc.state.entry !== "" && !calc.state.done && calc.state.tokens.length ? " " : "");
    }

    document.querySelectorAll("[data-key]").forEach(function (b) {
      b.addEventListener("click", function () { calc.press(b.dataset.key); render(); });
    });

    document.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key, map = { Enter: "equals", "=": "equals", Backspace: "delete", Escape: "clear", Delete: "clear", "%": "percent", ",": "." };
      var action = map[k] || (/^[0-9.+\-*/]$/.test(k) ? k : null);
      if (!action) return;
      e.preventDefault();
      calc.press(action);
      render();
    });
    render();
  });
})(typeof window !== "undefined" ? window : globalThis);
