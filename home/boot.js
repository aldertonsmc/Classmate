// Classmate: runs before first paint. Sets the appearance (so dark never flashes cream), asks early for the hero picture and
// skips the launch moment when coming back from a game in the same session.
(function () {
  "use strict";
  var root = document.documentElement, pref = "auto";
  try {
    var s = JSON.parse(localStorage.getItem("classmate.v1"));
    if (s && (s.theme === "light" || s.theme === "dark")) pref = s.theme;
    // The big picture at the top is the last game played. The page's own <img> starts on Cube Cracker (the first-run
    // hero); when it will be another game, ask for that picture now so it is ready when home.js swaps it in.
    var last = s && s.last && s.last.id;
    if (last === "added-time" || last === "wild-track" || last === "pin-drop") {
      var l = document.createElement("link");
      l.rel = "preload"; l.as = "image"; l.href = "home/art/" + last + ".jpg"; l.setAttribute("fetchpriority", "high");
      document.head.appendChild(l);
    }
  } catch (e) {}
  var dark = pref === "dark" || (pref === "auto" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
  root.setAttribute("data-theme", dark ? "dark" : "light");
  root.setAttribute("data-pref", pref);
  // Two theme-color metas follow the system; when the appearance is forced, both take the chosen colour.
  if (pref !== "auto") {
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute("content", dark ? "#131a33" : "#fffaf0");
  }
  try {
    if (sessionStorage.getItem("classmate.launched")) root.classList.add("no-launch");
    else sessionStorage.setItem("classmate.launched", "1");
  } catch (e) {}
  root.classList.add("js");
})();
