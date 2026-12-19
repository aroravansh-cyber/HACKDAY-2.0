/* Shared by every page: preferences (theme, font size, currency), navigation, icons.
 * Only these display preferences are kept in localStorage. Financial inputs and plans
 * are never written to any browser storage. */
(function () {
  "use strict";

  var KEY = "fundpilot_prefs";
  var DEFAULTS = { theme: "light", font: "medium", currency: "INR" };
  var CURRENCIES = {
    INR: { symbol: "\u20b9", locale: "en-IN" },
    USD: { symbol: "$", locale: "en-US" },
    EUR: { symbol: "\u20ac", locale: "en-IE" },
    GBP: { symbol: "\u00a3", locale: "en-GB" },
  };
  var THEMES = ["light", "dark"];
  var FONTS = ["small", "medium", "large"];

  var prefs = Object.assign({}, DEFAULTS);
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (THEMES.indexOf(saved.theme) > -1) prefs.theme = saved.theme;
    if (FONTS.indexOf(saved.font) > -1) prefs.font = saved.font;
    if (CURRENCIES[saved.currency]) prefs.currency = saved.currency;
  } catch (e) { /* storage unavailable: use defaults */ }

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ }
  }

  function apply() {
    var root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.dataset.font = prefs.font;
    document.querySelectorAll("[data-theme-set]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.themeSet === prefs.theme));
    });
    document.querySelectorAll("[data-theme-pick]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.themePick === prefs.theme));
    });
    document.querySelectorAll("[data-font-pick]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.fontPick === prefs.font));
    });
    document.querySelectorAll("[data-cur-symbol]").forEach(function (el) {
      el.textContent = CURRENCIES[prefs.currency].symbol;
    });
    var sel = document.getElementById("currency");
    if (sel) sel.value = prefs.currency;
  }

  function set(key, value) {
    prefs[key] = value;
    persist();
    apply();
    window.dispatchEvent(new CustomEvent("fp:prefschange", { detail: { key: key, prefs: Object.assign({}, prefs) } }));
  }

  function reset() {
    prefs = Object.assign({}, DEFAULTS);
    persist();
    apply();
    window.dispatchEvent(new CustomEvent("fp:prefschange", { detail: { key: "all", prefs: Object.assign({}, prefs) } }));
  }

  function formatMoney(amount, currency) {
    var code = CURRENCIES[currency] ? currency : prefs.currency;
    try {
      return new Intl.NumberFormat(CURRENCIES[code].locale, {
        style: "currency", currency: code, minimumFractionDigits: 0, maximumFractionDigits: 2,
      }).format(amount);
    } catch (e) {
      return CURRENCIES[code].symbol + Number(amount).toFixed(2);
    }
  }

  window.FP = {
    getPrefs: function () { return Object.assign({}, prefs); },
    set: set,
    reset: reset,
    formatMoney: formatMoney,
    currencies: CURRENCIES,
    locale: function () { return CURRENCIES[prefs.currency].locale; },
    icons: function (root) { if (window.lucide) window.lucide.createIcons(root ? { root: root } : undefined); },
  };

  document.addEventListener("DOMContentLoaded", function () {
    // Theme toggles (desktop header + mobile menu)
    document.querySelectorAll("[data-theme-set]").forEach(function (b) {
      b.addEventListener("click", function () { set("theme", b.dataset.themeSet); });
    });

    // Mobile menu
    var btn = document.getElementById("menuBtn");
    var menu = document.getElementById("mobileMenu");
    var overlay = document.getElementById("menuOverlay");
    function toggle(open) {
      menu.classList.toggle("open", open);
      overlay.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      var icon = btn.querySelector("svg, i");
      if (icon) {
        btn.innerHTML = '<i data-lucide="' + (open ? "x" : "menu") + '" class="icon"></i>';
        FP.icons(btn);
      }
    }
    if (btn && menu && overlay) {
      btn.addEventListener("click", function () { toggle(!menu.classList.contains("open")); });
      overlay.addEventListener("click", function () { toggle(false); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") toggle(false); });
      window.addEventListener("resize", function () { if (window.innerWidth > 760) toggle(false); });
    }

    apply();
    FP.icons();
  });
})();
