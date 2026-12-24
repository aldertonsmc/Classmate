// Keyboard. Gas never leans: Up/W gas, Down/S brake, Left/A lean back, Right/D lean forward (rotation in the air), Space nitro,
// tricks on I J K L (up, left, down, right) or Shift + an arrow. Keys 1-4 still work as tricks for old habits.
// Nitro gates: 1 2 3 choose a gate while one is offered.
// Sends to its own input source ('kb'), so touch buttons and the keyboard never wipe each other.
export const KEYMAP = {
  gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], leanBack: ['ArrowLeft', 'KeyA'], leanForward: ['ArrowRight', 'KeyD'], nitro: ['Space', 'KeyN'],
  trickUp: ['KeyI', 'Digit1'], trickDown: ['KeyK', 'Digit2'], trickLeft: ['KeyJ', 'Digit3'], trickRight: ['KeyL', 'Digit4'], trickShift: ['ShiftLeft', 'ShiftRight'],
};
// For help screens: [action, keys shown to the player]
export const KEY_HELP = [
  ['Gas', 'Up or W'], ['Brake', 'Down or S'], ['Lean back (backflip in the air)', 'Left or A'], ['Lean forward (frontflip in the air)', 'Right or D'], ['Nitro', 'Space'],
  ['Tricks in the air', 'I J K L, or Shift + arrows'],
];
export function attachKeyboard(game, target = window) {
  const k = new Set(), any = list => list.some(c => k.has(c));
  const TR = { up: KEYMAP.trickUp, down: KEYMAP.trickDown, left: KEYMAP.trickLeft, right: KEYMAP.trickRight }, AR = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const push = () => {
    const sh = any(KEYMAP.trickShift); let trick = null;
    for (const d in TR) if (any(TR[d])) trick = d;
    if (sh) for (const c in AR) if (k.has(c)) trick = AR[c];
    const arrow = c => k.has(c) && !sh;                       // with Shift held the arrows are tricks only
    const gas = arrow('ArrowUp') || k.has('KeyW') ? 1 : 0, brake = arrow('ArrowDown') || k.has('KeyS') ? 1 : 0;
    let lean = 0; if (arrow('ArrowLeft') || k.has('KeyA')) lean -= 1; if (arrow('ArrowRight') || k.has('KeyD')) lean += 1;
    game.setInput({ gas, brake, lean, trick, nitro: any(KEYMAP.nitro) }, 'kb');
  };
  const GATE = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };      // while a nitro gate choice is open, 1 2 3 pick a gate
  const dn = e => { if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); if (e.repeat) return; if (e.code in GATE && game.gateOpen) { game.pickGate(GATE[e.code]); return; } k.add(e.code); push(); };
  const up = e => { k.delete(e.code); push(); };
  const blur = () => { k.clear(); push(); };
  target.addEventListener('keydown', dn); target.addEventListener('keyup', up); window.addEventListener('blur', blur);
  return () => { target.removeEventListener('keydown', dn); target.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
}
