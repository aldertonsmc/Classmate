// Glad 2 Win inside Classmate: the three things every Classmate game does, kept apart from the game's own code.
// Load it once from index.html:  <script src="js/classmate.js" defer></script>   (a plain script; it also works as a module)
//  1. Registers the game's offline worker (sw.js), as the other games do.
//  2. First run only (no rider saved yet, and no private ?crew= names on the device): the character chosen first, or the
//     "Make your own" form, starts with the name and school year of the player made
//     on the Classmate home screen (`classmate.v1`, read only). The app's year number is the Australian "Year" number.
//  3. "Back to Classmate": a link with class "cmhome" (href "../") goes back in history when the player came from the
//     home screen, so the back gesture there closes the app and does not re-open this game.
(function () {
  'use strict';
  // ---- 1. offline worker
  try {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !/claude/.test(location.hostname)) {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () {});
    }
  } catch (e) {}

  // ---- 2. first-run prefill
  // The player made on the Classmate home screen: { name, year } or null. Treated as untrusted text: letters, numbers,
  // spaces, ' and - only, 12 characters at most. "Player" is the app's default, not a name.
  function classmatePlayer() {
    try {
      var p = JSON.parse(localStorage.getItem('classmate.v1')).player;
      if (!p || typeof p !== 'object') return null;
      var name = typeof p.name === 'string' ? p.name.replace(/[^\p{L}\p{N} '\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim() : '';
      var year = [2, 3, 4, 5, 6].indexOf(p.year) >= 0 ? p.year : 0;
      if (name === 'Player') name = '';
      return name || year ? { name: name, year: year } : null;
    } catch (e) { return null; }
  }
  function noRiders() {
    try { var d = JSON.parse(localStorage.getItem('reddirtrush.v1')); return !(d && Array.isArray(d.profiles) && d.profiles.length); } catch (e) { return true; }
  }
  // A private set-up link (?crew=...) has already named the riders on this device: then the Classmate player names nobody.
  function crewNamed() {
    try { var d = JSON.parse(localStorage.getItem('reddirtrush.v1')); return !!(d && d.crew && Array.isArray(d.crew.names) && d.crew.names.some(Boolean)); } catch (e) { return false; }
  }
  var cm = classmatePlayer(), filled = false;
  if (/[?&]crew=/.test(location.search) || crewNamed()) cm = null;
  // The character select reads this: on a first run the chosen character starts with the Classmate player's name (still editable).
  try { window.ClassmatePlayer = cm; } catch (e) {}
  function prefill() {
    if (filled || !cm) return;
    var f = document.getElementById('f-name'); if (!f) return;
    filled = true; // one go only, whatever happens next: the player may clear the name and type another
    if (!noRiders() || f.value) return;
    if (cm.name) { f.value = cm.name; try { f.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} }
    if (cm.year) { var chip = document.querySelector('[data-act="dYear"][data-v="' + cm.year + '"]'); if (chip && !chip.classList.contains('on')) chip.click(); }
  }
  if (cm && noRiders()) {
    try {
      var mo = new MutationObserver(function () { prefill(); if (filled) mo.disconnect(); });
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  // ---- 3. back to Classmate
  var going = false;
  addEventListener('pageshow', function () { going = false; });
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('.cmhome') : null;
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var via = false;
    try { via = sessionStorage.getItem('classmate.via') === '1' && document.referrer.replace(/(index\.html)?([?#].*)?$/, '') === new URL('../', location.href).href; } catch (x) {}
    if (!via || history.length < 2) return; // a plain link
    e.preventDefault();
    if (going) return; // a second tap while the first is still on its way
    going = true;
    // Go back; only if nothing at all has happened after a good while, go forward instead.
    var left = false, gone = function () { left = true; };
    addEventListener('pagehide', gone, { once: true });
    addEventListener('beforeunload', gone, { once: true });
    document.addEventListener('visibilitychange', gone, { once: true });
    history.back();
    setTimeout(function () { going = false; if (!left) location.replace(a.getAttribute('href') ? a.href : new URL('../', location.href).href); }, 1500);
  });
})();
