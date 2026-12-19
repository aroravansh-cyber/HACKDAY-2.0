document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  document.querySelectorAll("[data-theme-pick]").forEach(function (b) {
    b.addEventListener("click", function () { FP.set("theme", b.dataset.themePick); });
  });
  document.querySelectorAll("[data-font-pick]").forEach(function (b) {
    b.addEventListener("click", function () { FP.set("font", b.dataset.fontPick); });
  });
  var cur = document.getElementById("currency");
  if (cur) cur.addEventListener("change", function () { FP.set("currency", cur.value); });
  var reset = document.getElementById("resetSettings");
  if (reset) reset.addEventListener("click", function () { FP.reset(); });

  var toggle = document.getElementById("aboutToggle");
  var body = document.getElementById("aboutBody");
  if (toggle && body) {
    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      body.hidden = open;
    });
  }
});
