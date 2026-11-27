// Input: the keyboard and the mouse, read once a frame. Arrows fly the aircraft, Shift and
// Ctrl work the throttle, Enter or a click confirms, P pauses, M mutes, 1-3 pick a mission.
import { MISSIONS } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas, onMission) {
  const keys = new Set();
  let actions = 0;
  let clicked = false;

  function code(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(code(event));
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
      const index = Number(event.code.slice(-1)) - 1;
      if (index < MISSIONS.length) onMission(index);
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(code(event)));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', () => {
    clicked = true;
  });

  /** The stick this frame: pitch up positive, roll right positive, throttle -1..1. */
  function controls() {
    const pitch = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    const roll = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    const throttle =
      (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyW') ? 1 : 0) -
      (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyS') ? 1 : 0);
    return { pitch, roll, throttle };
  }

  function takeActions() {
    const taken = actions | (clicked ? ACTION_CONFIRM : 0);
    actions = 0;
    clicked = false;
    return taken;
  }

  return { controls, takeActions };
}
