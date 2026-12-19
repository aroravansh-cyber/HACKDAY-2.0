/* FundPilot - Home page.
 * Form -> validation -> fetch(POST /api/analyze) -> results + charts.
 * Financial data lives only in JavaScript variables on this page. It is never written
 * to localStorage, sessionStorage, cookies or any database. */
(function () {
  "use strict";

  var API_BASE = ((window.FUNDPILOT_CONFIG || {}).API_BASE_URL || "http://127.0.0.1:5000").replace(/\/+$/, "");
  var MAX_GOAL_ROWS = 5;
  var REQUEST_TIMEOUT_MS = 70000; // free hosting can take ~1 minute to wake up
  var SLOW_NOTICE_MS = 4000;

  var $ = function (id) { return document.getElementById(id); };
  var form = $("planForm");
  if (!form) return;

  var charts = {};
  var lastResult = null; // in-memory only
  var lastCurrency = "INR";

  /* ---------- tiny DOM helpers (textContent only, so user text can never inject HTML) ---------- */
  function el(tag, opts, children) {
    var node = document.createElement(tag);
    opts = opts || {};
    if (opts.cls) node.className = opts.cls;
    if (opts.text != null) node.textContent = opts.text;
    if (opts.attrs) Object.keys(opts.attrs).forEach(function (k) { node.setAttribute(k, opts.attrs[k]); });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }
  function icon(name, cls) { return el("i", { cls: "icon " + (cls || ""), attrs: { "data-lucide": name } }); }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function money(n) { return FP.formatMoney(n, lastCurrency); }

  /* ---------- goals ---------- */
  var goalList = $("goalList");
  function addGoalRow(name, target) {
    if (goalList.children.length >= MAX_GOAL_ROWS) return;
    var idx = goalList.children.length;
    var nameInput = el("input", { attrs: { type: "text", maxlength: "60", placeholder: "Goal (e.g. Travel, Laptop)", "aria-label": "Goal name " + (idx + 1), autocomplete: "off" } });
    var targetInput = el("input", { cls: "has-suffix", attrs: { type: "number", inputmode: "decimal", min: "0", step: "any", placeholder: "Target (optional)", "aria-label": "Goal target amount " + (idx + 1) } });
    if (name) nameInput.value = name;
    if (target) targetInput.value = target;
    var remove = el("button", { cls: "icon-btn", attrs: { type: "button", "aria-label": "Remove goal" } }, [icon("trash-2")]);
    var row = el("div", { cls: "goal-row" }, [
      el("div", {}, [el("div", { cls: "input-wrap" }, [icon("target"), nameInput])]),
      el("div", { cls: "goal-target" }, [el("div", { cls: "input-wrap" }, [targetInput, el("span", { cls: "cur-sym", attrs: { "data-cur-symbol": "" } })])]),
      remove,
    ]);
    row._name = nameInput; row._target = targetInput;
    remove.addEventListener("click", function () {
      if (goalList.children.length === 1) { nameInput.value = ""; targetInput.value = ""; return; }
      goalList.removeChild(row);
      $("addGoal").hidden = false;
    });
    goalList.appendChild(row);
    if (goalList.children.length >= MAX_GOAL_ROWS) $("addGoal").hidden = true;
    FP.icons(row);
    document.querySelectorAll("[data-cur-symbol]").forEach(function (s) { s.textContent = FP.currencies[FP.getPrefs().currency].symbol; });
  }
  $("addGoal").addEventListener("click", function () { addGoalRow(); });
  addGoalRow();

  /* ---------- validation ---------- */
  var FIELD_LABELS = { income: "Monthly income", fixed: "Fixed expenses", variable: "Variable expenses", savings: "Existing savings" };

  function setError(id, message) {
    var input = $(id), err = $("err-" + id);
    if (err) err.textContent = message || "";
    if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
  }
  function clearErrors() {
    ["income", "fixed", "variable", "savings"].forEach(function (id) { setError(id, ""); });
    $("err-goals").textContent = "";
    showFormError("");
  }
  function showFormError(message) {
    var box = $("formError");
    box.hidden = !message;
    box.querySelector("span").textContent = message || "";
  }

  function readAmount(id, required) {
    var input = $(id), raw = input.value.trim();
    if (input.validity && input.validity.badInput) return { error: "Enter a valid number." };
    if (raw === "") return required ? { error: "Please enter " + FIELD_LABELS[id].toLowerCase() + "." } : { value: 0 };
    var n = Number(raw);
    if (!isFinite(n)) return { error: "Enter a valid number." };
    if (n < 0) return { error: "Amount cannot be negative." };
    if (n > 1e12) return { error: "Amount is too large." };
    return { value: n };
  }

  function collect() {
    clearErrors();
    var errors = 0, payload = {};
    [["income", true], ["fixed", true], ["variable", true], ["savings", false]].forEach(function (pair) {
      var r = readAmount(pair[0], pair[1]);
      if (r.error) { setError(pair[0], r.error); errors++; } else payload[pair[0]] = r.value;
    });

    var goals = [], goalError = "";
    Array.prototype.forEach.call(goalList.children, function (row) {
      var name = row._name.value.trim(), t = row._target.value.trim();
      row._name.setAttribute("aria-invalid", "false"); row._target.setAttribute("aria-invalid", "false");
      if (!name && !t) return;
      if (row._target.validity && row._target.validity.badInput) { goalError = "Goal target must be a valid number."; row._target.setAttribute("aria-invalid", "true"); return; }
      if (!name) { goalError = "Give each goal a name."; row._name.setAttribute("aria-invalid", "true"); return; }
      var target = null;
      if (t !== "") {
        target = Number(t);
        if (!isFinite(target) || target <= 0) { goalError = "Goal targets must be more than zero."; row._target.setAttribute("aria-invalid", "true"); return; }
      }
      goals.push({ name: name, target: target });
    });
    if (goalError) { $("err-goals").textContent = goalError; errors++; }

    return errors ? null : {
      income: payload.income,
      fixed_expenses: payload.fixed,
      variable_expenses: payload.variable,
      savings: payload.savings,
      goals: goals,
      priority: $("priority").value,
      notes: $("notes").value.trim(),
      currency: FP.getPrefs().currency,
    };
  }

  // Soft, live hint when expenses already exceed income
  function updateHint() {
    var inc = Number($("income").value), fx = Number($("fixed").value) || 0, vr = Number($("variable").value) || 0;
    var hint = $("liveHint");
    var show = $("income").value !== "" && isFinite(inc) && fx + vr > inc;
    hint.hidden = !show;
    if (show) hint.querySelector("span").textContent = "Your expenses are higher than your income. FundPilot can still show you how to close the gap.";
  }
  ["income", "fixed", "variable"].forEach(function (id) { $(id).addEventListener("input", updateHint); });

  /* ---------- API ---------- */
  function validResponse(d) {
    return d && typeof d === "object" && d.summary && typeof d.summary.income === "number" &&
      typeof d.summary.remaining === "number" && d.allocation && d.allocation.emergency &&
      d.charts && d.charts.allocation && Array.isArray(d.charts.allocation.values) &&
      Array.isArray(d.recommendations) && Array.isArray(d.warnings) && Array.isArray(d.observations) && Array.isArray(d.goal_plan);
  }

  function requestPlan(payload) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS);
    return fetch(API_BASE + "/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
    }).then(function (res) {
      clearTimeout(timer);
      return res.text().then(function (text) {
        var data = null;
        try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
        if (res.status === 400 && data && data.fields) { var err = new Error(data.error || "Invalid input"); err.fields = data.fields; throw err; }
        if (!res.ok) throw new Error((data && data.error) || "The server returned an error (" + res.status + "). Please try again.");
        if (!validResponse(data)) throw new Error("The server sent an unexpected response. Please try again.");
        return data;
      });
    }).catch(function (e) {
      clearTimeout(timer);
      if (e.name === "AbortError") throw new Error("The server took too long to respond. Please try again in a moment.");
      if (e instanceof TypeError) throw new Error("Cannot reach the FundPilot server. Check your internet connection and that the backend is running.");
      throw e;
    });
  }

  function setLoading(on) {
    var btn = $("submitBtn");
    btn.disabled = on;
    clear(btn);
    if (on) { btn.appendChild(el("span", { cls: "spinner", attrs: { "aria-hidden": "true" } })); btn.appendChild(el("span", { text: "Analysing..." })); }
    else { btn.appendChild(icon("sparkles")); btn.appendChild(el("span", { text: "Get My Plan" })); FP.icons(btn); }
  }

  var slowTimer = null;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var payload = collect();
    if (!payload) {
      var firstBad = form.querySelector('[aria-invalid="true"]');
      if (firstBad) firstBad.focus();
      return;
    }
    lastCurrency = payload.currency;
    setLoading(true);
    $("formStatus").textContent = "";
    slowTimer = setTimeout(function () { $("formStatus").textContent = "Still working. Free hosting can take up to a minute to wake up the first time."; }, SLOW_NOTICE_MS);

    requestPlan(payload).then(function (data) {
      lastResult = data;
      render(data);
    }).catch(function (err) {
      if (err.fields) {
        Object.keys(err.fields).forEach(function (key) {
          var map = { income: "income", fixed_expenses: "fixed", variable_expenses: "variable", savings: "savings" };
          if (map[key]) setError(map[key], err.fields[key]);
          else $("err-goals").textContent = err.fields[key];
        });
        showFormError("Please fix the highlighted fields.");
      } else showFormError(err.message);
    }).then(function () {
      clearTimeout(slowTimer);
      $("formStatus").textContent = "";
      setLoading(false);
    });
  });

  /* ---------- rendering ---------- */
  function render(d) {
    var s = d.summary;
    $("results").hidden = false;

    // alerts
    var alerts = $("alerts"); clear(alerts);
    d.warnings.forEach(function (w) {
      alerts.appendChild(el("div", { cls: "alert " + (w.level === "danger" ? "danger" : "warning"), attrs: { role: "alert" } }, [icon(w.level === "danger" ? "circle-alert" : "triangle-alert"), el("span", { text: w.message })]));
    });
    if (s.status === "surplus") alerts.appendChild(el("div", { cls: "alert info" }, [icon("circle-check"), el("span", { text: "Your plan is ready. Everything left over is assigned below, and nothing is allocated beyond what you have." })]));

    // stat cards
    var stats = $("stats"); clear(stats);
    [
      ["Total income", s.income, "wallet", false],
      ["Total expenses", s.total_expenses, "shopping-cart", false],
      ["Remaining available", s.remaining, "piggy-bank", s.remaining < 0],
    ].forEach(function (x) {
      stats.appendChild(el("div", { cls: "card stat" }, [
        el("div", { cls: "badge" }, [icon(x[2])]),
        el("div", {}, [el("small", { text: x[0] }), el("div", { cls: "num" + (x[3] ? " neg" : ""), text: money(x[1]) })]),
      ]));
    });

    // allocation cards
    var grid = $("allocGrid"); clear(grid);
    var surplusPositive = s.remaining > 0 && s.income > 0;
    [["emergency", "Emergency fund", "shield-check"], ["goals", "Goals", "target"], ["savings", "Savings and growth", "piggy-bank"], ["flexible", "Flexible money", "wallet"]].forEach(function (x) {
      var a = d.allocation[x[0]];
      grid.appendChild(el("div", { cls: "card alloc" }, [
        el("h3", {}, [icon(x[2]), el("span", { text: x[1] })]),
        el("div", { cls: "amount", text: money(a.amount) }),
        el("div", { cls: "sub", text: surplusPositive ? a.percent_of_surplus + "% of what is left" : "Nothing to allocate" }),
        el("div", { cls: "bar", attrs: { role: "presentation" } }, [el("i", { attrs: { style: "width:" + Math.min(100, a.percent_of_surplus) + "%" } })]),
      ]));
    });

    renderCharts(d);
    renderGoals(d);
    renderEmergency(d);

    var obs = $("observations"); clear(obs);
    if (!d.observations.length) obs.appendChild(el("li", {}, [icon("info"), el("span", { text: "Enter your income and expenses to see observations." })]));
    d.observations.forEach(function (o) { obs.appendChild(el("li", {}, [icon("circle-check"), el("span", { text: o })])); });

    var recs = $("recs"); clear(recs);
    if (!d.recommendations.length) recs.appendChild(el("p", { cls: "note", text: "No recommendations yet." }));
    d.recommendations.forEach(function (r) {
      recs.appendChild(el("div", { cls: "rec" }, [el("h3", {}, [icon("circle-check"), el("span", { text: r.title })]), el("p", { text: r.detail })]));
    });
    $("disclaimer").textContent = d.disclaimer || "";

    FP.icons($("results"));
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("results").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  function renderGoals(d) {
    var box = $("goalPlan"); clear(box);
    if (!d.goal_plan.length) {
      box.appendChild(el("p", { cls: "note", text: "You did not add a goal. Add one above, with a target amount, to see a month-by-month plan." }));
      return;
    }
    var thead = el("thead", {}, [el("tr", {}, ["Goal", "Target", "Per month", "Time to goal"].map(function (h) { return el("th", { text: h }); }))]);
    var tbody = el("tbody");
    d.goal_plan.forEach(function (g) {
      var time = g.months_to_goal ? (g.months_to_goal >= 12 ? (g.months_to_goal / 12).toFixed(1).replace(/\.0$/, "") + " years" : g.months_to_goal + " months") : (g.target ? "Needs a surplus" : "No target set");
      tbody.appendChild(el("tr", {}, [el("td", { text: g.name }), el("td", { text: g.target ? money(g.target) : "-" }), el("td", { text: money(g.monthly) }), el("td", { text: time })]));
    });
    box.appendChild(el("div", { cls: "table-wrap" }, [el("table", {}, [thead, tbody])]));
  }

  function renderEmergency(d) {
    var box = $("emergency"); clear(box);
    var e = d.emergency;
    if (!d.summary.total_expenses) { box.appendChild(el("p", { cls: "note", text: "Enter your expenses to see an emergency fund target." })); return; }
    var pct = e.target > 0 ? Math.min(100, e.current / e.target * 100) : 0;
    var rows = [
      ["Target (" + e.target_months + " months)", money(e.target)],
      ["Current savings", money(e.current)],
      ["Months covered", (e.months_covered == null ? "-" : e.months_covered) + ""],
      ["Still needed", money(e.gap)],
      ["Suggested per month", money(e.monthly_contribution)],
      ["Time to target", e.gap === 0 ? "Already there" : (e.months_to_target ? e.months_to_target + " months" : "-")],
    ];
    var kv = el("div", { cls: "kv" }, rows.map(function (r) { return el("div", {}, [el("span", { text: r[0] }), el("b", { text: r[1] })]); }));
    box.appendChild(kv);
    box.appendChild(el("div", { cls: "bar", attrs: { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(pct)), "aria-label": "Emergency fund progress" } }, [el("i", { attrs: { style: "width:" + pct + "%" } })]));
  }

  /* ---------- charts ---------- */
  var COLORS = {
    "Fixed expenses": "#475569", "Variable expenses": "#94a3b8", "Emergency fund": "#15803d",
    "Goals": "#f59e0b", "Savings and growth": "#4ade80", "Flexible": "#3b82f6",
    "Fixed": "#475569", "Variable": "#94a3b8", "Total expenses": "#15803d",
  };
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function hasData(values) { return values.some(function (v) { return v > 0; }); }

  function drawChart(key, canvasId, boxId, cfg, values, emptyText) {
    if (charts[key]) { charts[key].destroy(); delete charts[key]; }
    var box = $(boxId), empty = box.querySelector(".chart-empty"), canvas = $(canvasId);
    if (empty) box.removeChild(empty);
    if (!hasData(values)) {
      canvas.style.display = "none";
      box.appendChild(el("div", { cls: "chart-empty", text: emptyText }));
      return;
    }
    canvas.style.display = "";
    charts[key] = new Chart(canvas.getContext("2d"), cfg);
  }

  function renderCharts(d) {
    if (typeof Chart === "undefined") return;
    var text = css("--text"), muted = css("--muted"), grid = css("--border"), surface = css("--surface");
    Chart.defaults.font.family = '"Inter", system-ui, sans-serif';
    Chart.defaults.color = muted;
    function tipValue(c) {
      if (typeof c.parsed === "number") return c.parsed;
      return c.chart.options.indexAxis === "y" ? c.parsed.x : c.parsed.y;
    }
    var tip = { callbacks: { label: function (c) { return " " + c.label + ": " + money(tipValue(c)); } } };

    var a = d.charts.allocation;
    drawChart("allocation", "chartAllocation", "box-allocation", {
      type: "doughnut",
      data: { labels: a.labels, datasets: [{ data: a.values, backgroundColor: a.labels.map(function (l) { return COLORS[l] || "#22c55e"; }), borderColor: surface, borderWidth: 3 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom", labels: { color: text, boxWidth: 12, padding: 12 } }, tooltip: tip } },
    }, a.values, "Enter your income and expenses to see how money is split.");

    var x = d.charts.expenses;
    drawChart("expenses", "chartExpenses", "box-expenses", {
      type: "bar",
      data: { labels: x.labels, datasets: [{ data: x.values, backgroundColor: x.labels.map(function (l) { return COLORS[l]; }), borderRadius: 8, maxBarThickness: 56 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tip }, scales: { x: { ticks: { color: text }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: muted, callback: shortNumber }, grid: { color: grid } } } },
    }, x.values, "No expenses entered.");

    var b = d.charts.budget;
    drawChart("budget", "chartBudget", "box-budget", {
      type: "bar",
      data: { labels: b.labels, datasets: [{ data: b.values, backgroundColor: b.labels.map(function (l) { return COLORS[l]; }), borderRadius: 8, maxBarThickness: 34 }] },
      options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tip }, scales: { x: { beginAtZero: true, ticks: { color: muted, callback: shortNumber }, grid: { color: grid } }, y: { ticks: { color: text }, grid: { display: false } } } },
    }, b.values, "There is no surplus to distribute right now. Close the monthly gap first.");
  }

  function shortNumber(v) {
    var abs = Math.abs(v);
    if (abs >= 1e7 && lastCurrency === "INR") return (v / 1e7) + "Cr";
    if (abs >= 1e5 && lastCurrency === "INR") return (v / 1e5) + "L";
    if (abs >= 1e6) return (v / 1e6) + "M";
    if (abs >= 1e3) return (v / 1e3) + "k";
    return v;
  }

  // Re-colour charts when the theme changes
  window.addEventListener("fp:prefschange", function () { if (lastResult && !$("results").hidden) renderCharts(lastResult); });

  /* ---------- reset ---------- */
  $("resetBtn").addEventListener("click", resetAll);
  function resetAll() {
    form.reset();
    clear(goalList); $("addGoal").hidden = false; addGoalRow();
    clearErrors();
    $("liveHint").hidden = true;
    Object.keys(charts).forEach(function (k) { charts[k].destroy(); delete charts[k]; });
    lastResult = null;
    $("results").hidden = true;
    ["alerts", "stats", "allocGrid", "goalPlan", "emergency", "observations", "recs"].forEach(function (id) { clear($(id)); });
    window.scrollTo({ top: 0, behavior: "smooth" });
    $("income").focus({ preventScroll: true });
  }
})();
