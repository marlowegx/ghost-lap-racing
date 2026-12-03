// Keyboard input: arrows or WASD to drive, Enter/Space to confirm,
// P to pause, R to reset to the grid. One-shot actions are drained with
// takeActions so a held key does not restart the race twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;

export function createInput() {
  const keys = new Set();
  let actions = 0;

  function down(event) {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === 'enter' || key === ' ') actions |= ACTION_CONFIRM;
    if (key === 'p') actions |= ACTION_PAUSE;
    if (key === 'r') actions |= ACTION_RESET;
  }
  function up(event) {
    keys.delete(event.key.toLowerCase());
  }
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  return {
    /** { throttle, brake, steer } in [-1, 1], from the keys held now. */
    drive() {
      const upKey = keys.has('arrowup') || keys.has('w');
      const downKey = keys.has('arrowdown') || keys.has('s');
      const left = keys.has('arrowleft') || keys.has('a');
      const right = keys.has('arrowright') || keys.has('d');
      return {
        throttle: upKey ? 1 : downKey ? -1 : 0,
        brake: 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
      };
    },
    /** One-shot actions since the last call, then cleared. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
