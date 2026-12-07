/* Home screen: colour wash + big ghost word when a menu item is hovered or focused */
(function () {
  "use strict";
  var screen = document.querySelector(".screen");
  var ghost = document.querySelector(".screen__ghost");
  if (!screen) return;
  var links = document.querySelectorAll(".mainnav a[data-tint]");
  var clearTimer;

  function on(link) {
    clearTimeout(clearTimer);
    links.forEach(function (l) { l.classList.toggle("is-active", l === link); });
    screen.setAttribute("data-tint", link.getAttribute("data-tint"));
    if (ghost) ghost.textContent = link.textContent;
  }
  function off() {
    clearTimer = setTimeout(function () {
      screen.removeAttribute("data-tint");
      links.forEach(function (l) { l.classList.remove("is-active"); });
    }, 120);
  }

  links.forEach(function (l) {
    l.addEventListener("mouseenter", function () { on(l); });
    l.addEventListener("focus", function () { on(l); });
    l.addEventListener("mouseleave", off);
    l.addEventListener("blur", off);
  });
})();
