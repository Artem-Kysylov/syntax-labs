// Grand Bit Auto VI :: keyboard input manager

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ShiftLeft', 'ShiftRight',
  'KeyE', 'KeyQ', 'KeyH', 'Enter', 'Space', 'Escape',
]);

export const Dir = Object.freeze({ UP: 'UP', DOWN: 'DOWN', LEFT: 'LEFT', RIGHT: 'RIGHT' });

const DIR_KEYS = {
  ArrowUp: Dir.UP, KeyW: Dir.UP,
  ArrowDown: Dir.DOWN, KeyS: Dir.DOWN,
  ArrowLeft: Dir.LEFT, KeyA: Dir.LEFT,
  ArrowRight: Dir.RIGHT, KeyD: Dir.RIGHT,
};

export class InputManager {
  constructor() {
    this.held = new Set();
    this.justPressed = new Set();

    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!this.held.has(e.code)) this.justPressed.add(e.code);
      this.held.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.held.clear();
      this.justPressed.clear();
    });
  }

  isDown(code) {
    return this.held.has(code);
  }

  wasPressed(code) {
    return this.justPressed.has(code);
  }

  anyDirPressed() {
    for (const code of this.justPressed) {
      if (DIR_KEYS[code]) return DIR_KEYS[code];
    }
    return null;
  }

  dirHeld() {
    let x = 0;
    let y = 0;
    if (this.isDown('ArrowUp') || this.isDown('KeyW')) y -= 1;
    if (this.isDown('ArrowDown') || this.isDown('KeyS')) y += 1;
    if (this.isDown('ArrowLeft') || this.isDown('KeyA')) x -= 1;
    if (this.isDown('ArrowRight') || this.isDown('KeyD')) x += 1;
    return { x, y };
  }

  sprintHeld() {
    return this.isDown('ShiftLeft') || this.isDown('ShiftRight');
  }

  endFrame() {
    this.justPressed.clear();
  }

  // Drops all held/just-pressed key state. Used when entering a context (like
  // the Key Cloner minigame) that reuses WASD for discrete per-step presses --
  // without this, a WASD key still held from walking up to the vehicle never
  // re-fires as a fresh press, so whichever row needs that key looks dead.
  reset() {
    this.held.clear();
    this.justPressed.clear();
  }
}
