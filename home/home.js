// Classmate home: offline support for the whole app, and the Install button.
(function () {
  "use strict";
  var ok = "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost");
  if (ok) {
    // The home screen's own worker, then each game's, so every game is saved for offline play before it is first opened.
    navigator.serviceWorker.register("sw.js").catch(function () {});
    window.addEventListener("load", function () {
      ["added-time/sw.js", "pin-drop/sw.js", "cube-cracker/sw.js"].forEach(function (u) {
        navigator.serviceWorker.register(u).catch(function () {});
      });
    });
  }
  var btn = document.getElementById("install"), ask = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); ask = e; btn.hidden = false; });
  btn.addEventListener("click", function () {
    if (!ask) return;
    ask.prompt();
    ask.userChoice.then(function () { ask = null; btn.hidden = true; }, function () {});
  });
  window.addEventListener("appinstalled", function () { btn.hidden = true; });
})();
