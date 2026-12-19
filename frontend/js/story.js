/* Story page UI. Choices live only in memory; nothing is stored or sent anywhere. */
document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  var E = window.StoryEngine, D = window.StoryData;
  var $ = function (id) { return document.getElementById(id); };
  var inr = function (n) { return FP.formatMoney(Math.round(n), "INR"); };
  var st = null, story = null, round = 0, picks = [], chart = null, locked = false;

  function esc(t) { var d = document.createElement("div"); d.textContent = t; return d.innerHTML; }
  function css(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

  // ----- assumptions panel -----
  var A = D.ASSUME, pct = function (v) { return Math.round(v * 100) + "%"; };
  $("assumptions").innerHTML = [
    ["Savings account interest", pct(A.savingsRate) + " a year"], ["Inflation (price rise)", pct(A.inflation) + " a year"],
    ["Bank personal loan", pct(A.bankLoanApr) + " a year"], ["Credit card balance", pct(A.cardApr) + " a year"],
    ["Informal moneylender", pct(A.lenderApr) + " a year"], ["Minimum payment", pct(A.minPayment) + " of debt a month"],
    ["Missed payment", "\u20b9" + A.lateFee + " fee, rate +" + Math.round(A.penaltyRise * 100) + " points"],
    ["Overdraft when money runs out", pct(A.shortfallApr) + " a year"],
  ].map(function (r) { return "<div><span>" + r[0] + "</span><b>" + r[1] + "</b></div>"; }).join("");

  // ----- picker -----
  $("picker").innerHTML = D.STORIES.map(function (s, i) {
    return '<button type="button" class="story-card" data-i="' + i + '"><span class="badge"><i data-lucide="' + s.icon + '" class="icon"></i></span>' +
      "<strong>" + esc(s.title) + "</strong><small>" + esc(s.tag) + " \u00b7 " + s.months + " months</small></button>";
  }).join("");
  $("picker").addEventListener("click", function (e) {
    var b = e.target.closest(".story-card"); if (b) begin(D.STORIES[+b.dataset.i]);
  });
  $("backBtn").addEventListener("click", showPicker);
  $("replayBtn").addEventListener("click", function () { begin(story); });
  $("otherBtn").addEventListener("click", showPicker);

  function showPicker() {
    $("play").hidden = true; $("debrief").hidden = true; $("pickerWrap").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function begin(s) {
    story = s; st = E.start(s); round = 0; picks = []; locked = false;
    $("pickerWrap").hidden = true; $("debrief").hidden = true; $("play").hidden = false;
    $("play").querySelector(".round-card").hidden = false;
    $("storyTitle").textContent = s.title; $("storyIntro").textContent = s.intro;
    drawChart(); stats(); showRound();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function stats() {
    $("sMonth").textContent = st.m; $("sCash").textContent = inr(st.cash); $("sDebt").textContent = inr(st.debt);
    $("sDebt").classList.toggle("neg", st.debt > 1);
  }

  function showRound() {
    var r = story.rounds[round];
    $("roundNo").textContent = "Decision " + (round + 1) + " of " + story.rounds.length;
    $("roundTitle").textContent = r.title; $("roundText").textContent = r.text;
    $("result").hidden = true; $("choices").hidden = false; locked = false;
    $("choices").innerHTML = r.choices.filter(function (c) { return E.available(c, st); }).map(function (c) {
      return '<button type="button" class="choice" data-id="' + c.id + '">' + esc(c.label) + "</button>";
    }).join("");
  }

  $("choices").addEventListener("click", function (e) {
    var b = e.target.closest(".choice"); if (!b || locked) return; locked = true;
    var r = story.rounds[round];
    var c = r.choices.filter(function (x) { return x.id === b.dataset.id; })[0];
    picks[round] = c.id;
    E.playRound(st, story, r, c);
    $("choices").hidden = true;
    $("resultText").textContent = c.after;
    var last = round === story.rounds.length - 1;
    $("nextBtn").querySelector("span").textContent = last ? "See my debrief" : "Next decision";
    $("result").hidden = false; stats(); drawChart();
    $("nextBtn").focus();
  });

  $("nextBtn").addEventListener("click", function () {
    if (round === story.rounds.length - 1) return debrief();
    round++; showRound();
  });

  // ----- chart -----
  function drawChart(smart) {
    if (!window.Chart) return;
    var labels = st.hist.map(function (h) { return "M" + h.m; });
    var sets = [
      { label: "Your savings", data: st.hist.map(function (h) { return Math.round(h.cash); }), borderColor: css("--primary"), backgroundColor: css("--primary"), tension: 0.25 },
      { label: "Your debt", data: st.hist.map(function (h) { return Math.round(h.debt); }), borderColor: css("--danger"), backgroundColor: css("--danger"), tension: 0.25 },
    ];
    if (smart) {
      sets.push({ label: "Net worth (your choices)", data: st.hist.map(function (h) { return Math.round(h.net); }), borderColor: css("--muted"), backgroundColor: css("--muted"), tension: 0.25 });
      sets.push({ label: "Net worth (smarter path)", data: smart.hist.map(function (h) { return Math.round(h.net); }), borderColor: css("--warning"), backgroundColor: css("--warning"), borderDash: [6, 4], tension: 0.25 });
      labels = smart.hist.length > st.hist.length ? smart.hist.map(function (h) { return "M" + h.m; }) : labels;
    }
    if (chart) chart.destroy();
    Chart.defaults.font.family = '"Inter", system-ui, sans-serif';
    Chart.defaults.color = css("--muted");
    chart = new Chart($("storyChart").getContext("2d"), {
      type: "line", data: { labels: labels, datasets: sets },
      options: { responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
        plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: function (c) { return c.dataset.label + ": " + inr(c.parsed.y); } } } },
        scales: { y: { ticks: { callback: function (v) { return inr(v); } }, grid: { color: css("--border") } }, x: { grid: { display: false } } } },
    });
  }
  window.addEventListener("fp:prefschange", function () { if (st) drawChart(!$("debrief").hidden ? E.run(story) : null); });

  // ----- debrief -----
  function debrief() {
    var smart = E.run(story);
    $("play").querySelector(".round-card").hidden = true;
    $("debrief").hidden = false;
    var net = st.cash - st.debt, sNet = smart.cash - smart.debt, gap = sNet - net;
    $("dHead").textContent = gap <= 1 ? "You found the smartest path." : "Your choices left you " + inr(gap) + " behind the smarter path.";
    $("dStats").innerHTML = [
      ["Savings at the end", inr(st.cash)], ["Debt at the end", inr(st.debt)],
      ["Interest paid", inr(st.interest)], ["Interest earned", inr(st.earned)],
      ["Late fees", inr(st.fees)], ["Net worth in today's money", inr(E.real(st))],
    ].map(function (r) { return '<div class="stat card"><div><small>' + r[0] + '</small><div class="num">' + r[1] + "</div></div></div>"; }).join("");
    var diffs = [], lessons = [];
    var s2 = E.start(story);
    story.rounds.forEach(function (r, i) {
      var c = r.choices.filter(function (x) { return x.id === picks[i]; })[0];
      var best = r.choices.filter(function (x) { return x.smart && E.available(x, s2); })[0];
      E.playRound(s2, story, r, c);
      lessons.push('<li><i data-lucide="lightbulb" class="icon"></i><span><b>' + esc(r.title) + ".</b> " + esc(c.lesson) + "</span></li>");
      if (best && best.id !== c.id) diffs.push('<li><i data-lucide="split" class="icon"></i><span>' + esc(r.title) + ": you chose <b>" + esc(c.label) + "</b>. A smarter option was <b>" + esc(best.label) + "</b>.</span></li>");
    });
    $("dDiffs").innerHTML = diffs.length ? diffs.join("") : '<li><i data-lucide="circle-check" class="icon"></i><span>Every choice matched the smarter path.</span></li>';
    $("dLessons").innerHTML = lessons.join("");
    drawChart(smart); FP.icons($("debrief"));
    $("debrief").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  var q = new URLSearchParams(location.search).get("story");
  D.STORIES.forEach(function (s) { if (s.id === q) begin(s); });
  FP.icons();
});
