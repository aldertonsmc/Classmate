// Keyboard: Right/Up/W gas, Left/Down/S brake, A/D or Left/Right lean (rotation in the air), Space nitro, 1-4 or Shift+arrows tricks.
// Sends to its own input source ('kb'), so touch buttons and the keyboard never wipe each other.
export function attachKeyboard(game, target = window) {
  const k = new Set(); const TR = { Digit1: 'up', Digit2: 'down', Digit3: 'left', Digit4: 'right' }, AR = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const push = () => {
    const sh = k.has('ShiftLeft') || k.has('ShiftRight'); let trick = null;
    for (const c in TR) if (k.has(c)) trick = TR[c];
    if (sh) for (const c in AR) if (k.has(c)) trick = AR[c];
    const air = game.state && game.state.airborne;
    let gas = (k.has('ArrowUp') || k.has('KeyW') || (k.has('ArrowRight') && !air)) && !sh ? 1 : 0;
    const brake = (k.has('ArrowDown') || k.has('KeyS') || (k.has('ArrowLeft') && !air && !k.has('ArrowRight'))) && !sh ? 1 : 0;
    let lean = 0; if (k.has('KeyA')) lean -= 1; if (k.has('KeyD')) lean += 1;
    if (air && !sh) { if (k.has('ArrowLeft')) lean -= 1; if (k.has('ArrowRight')) { lean += 1; gas = 1; } }
    game.setInput({ gas, brake, lean: Math.max(-1, Math.min(1, lean)), trick, nitro: k.has('Space') || k.has('KeyN') }, 'kb');
  };
  const dn = e => { if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); if (e.repeat) return; k.add(e.code); push(); };
  const up = e => { k.delete(e.code); push(); };
  const blur = () => { k.clear(); push(); };
  target.addEventListener('keydown', dn); target.addEventListener('keyup', up); window.addEventListener('blur', blur);
  // arrow keys change meaning when the bike leaves the ground: re-read on the game's own take-off / landing event (no polling)
  const off = game.on ? game.on('air', push) : null;
  return () => { target.removeEventListener('keydown', dn); target.removeEventListener('keyup', up); window.removeEventListener('blur', blur); if (typeof off === 'function') off(); };
}
