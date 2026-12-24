// Glad 2 Win: the live bike behind the title, menu and garage. A thin layer over game.showcase / game.setShowcase
// (round 2 interface). When the game does not have them yet, show() returns false and the screens fall back to still art.
export function createShowcase() {
  let on = false, last = '', pending = null;
  return {
    get on() { return on; }, get pending() { return pending; },   // the promise of the latest model load (null when the game loads at once)
    supported(game) { return !!(game && typeof game.showcase === 'function'); },
    show(game, o) {
      if (!this.supported(game)) return false;
      const key = JSON.stringify(o);
      try {
        let r = null;
        if (on && typeof game.setShowcase === 'function') { if (key !== last) r = game.setShowcase(o); }
        else { game.resume?.(); r = game.showcase(o); }
        if (r && r.then) { const mine = pending = r.then(() => { try { game.renderOnce?.(); } catch (e) {} }, e => console.warn('showcase', e)); mine.then(() => { if (pending === mine) pending = null; }); }
        on = true; last = key; game.renderOnce?.();
      } catch (e) { console.warn('showcase failed', e); on = false; return false; }
      return true;
    },
    off() { on = false; last = ''; },   // call when a race takes the scene over
  };
}
