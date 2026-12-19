/* Pure simulation engine: no DOM, so it can be unit-tested in Node. */
(function (root) {
  "use strict";
  var D = (typeof module !== "undefined" && module.exports) ? require("./story-data.js") : root.StoryData;
  var A = D.ASSUME;

  function start(story) {
    return {
      m: 0, cash: story.cash, debt: 0, apr: 0, income: 0, essentials: story.essentials,
      missNext: false, defaults: 0, infl: 1, earned: 0, interest: 0, fees: 0, flags: {},
      hist: [{ m: 0, cash: story.cash, debt: 0, net: story.cash }],
    };
  }

  function real(s) { return (s.cash - s.debt) / s.infl; }

  function available(choice, s) {
    if (choice.requires === "debt") return s.debt > 1;
    if (choice.requires === "noDebt") return s.debt <= 1;
    if (choice.requires === "cash3000") return s.cash >= 3000;
    return true;
  }

  function apply(s, choice) {
    var fx = typeof choice.fx === "function" ? choice.fx(s) : choice.fx;
    if (fx.cash) s.cash += fx.cash;
    if (fx.debt) {
      s.debt += fx.debt;
      var rate = typeof fx.apr === "string" ? A[fx.apr] : fx.apr;
      if (rate) s.apr = Math.max(s.apr, rate);
    }
    if (fx.payDebt) { var p = Math.min(s.debt, fx.payDebt); s.debt -= p; s.cash -= p; }
    if (fx.income) s.income += fx.income;
    if (fx.essentials) s.essentials += fx.essentials;
    if (fx.flag) s.flags[fx.flag] = true;
    if (fx.miss) s.missNext = true;
  }

  function tick(s, story) {
    var base = story.income[Math.min(s.m, story.income.length - 1)];
    s.cash += base + s.income - s.essentials;
    if (s.cash < 0) { s.debt += -s.cash; s.cash = 0; s.apr = Math.max(s.apr, A.shortfallApr); }
    var gain = s.cash * A.savingsRate / 12; s.cash += gain; s.earned += gain;
    if (s.debt > 0) {
      var cost = s.debt * s.apr / 12; s.debt += cost; s.interest += cost;
      var pay = Math.min(s.debt, s.debt * A.minPayment);
      if (!s.missNext && s.cash >= pay) { s.cash -= pay; s.debt -= pay; }
      else { s.defaults++; s.debt += A.lateFee; s.fees += A.lateFee; s.apr += A.penaltyRise; }
    }
    s.missNext = false;
    s.infl *= 1 + A.inflation / 12;
    s.m++;
    s.hist.push({ m: s.m, cash: s.cash, debt: s.debt, net: s.cash - s.debt });
  }

  function playRound(s, story, round, choice) {
    apply(s, choice);
    for (var i = 0; i < round.months; i++) tick(s, story);
  }

  /* Replay a whole story. picks[i] = chosen choice id; omit to use the smart option. */
  function run(story, picks) {
    var s = start(story);
    story.rounds.forEach(function (r, i) {
      var list = r.choices.filter(function (c) { return available(c, s); });
      var c = list.filter(function (x) { return x.id === (picks && picks[i]); })[0] ||
              list.filter(function (x) { return x.smart; })[0] || list[0];
      playRound(s, story, r, c);
    });
    return s;
  }

  var out = { start: start, apply: apply, tick: tick, playRound: playRound, available: available, run: run, real: real, ASSUME: A };
  if (typeof module !== "undefined" && module.exports) module.exports = out;
  else root.StoryEngine = out;
})(typeof window !== "undefined" ? window : this);
