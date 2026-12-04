// Grand Bit Auto VI :: keyboard input manager

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ShiftLeft', 'ShiftRight',
  'KeyE', 'KeyQ', 'KeyH', 'KeyF', 'Enter', 'Space', 'Escape', 'Tab',
  'Digit1', 'Digit2', 'Digit3',
]);

export const Dir = Object.freeze({ UP: 'UP', DOWN: 'DOWN', LEFT: 'LEFT', RIGHT: 'RIGHT' });

const DIR_KEYS = {
  ArrowUp: Dir.UP, KeyW: Dir.UP,
  ArrowDown: Dir.DOWN, KeyS: Dir.DOWN,
  ArrowLeft: Dir.LEFT, KeyA: Dir.LEFT,
  ArrowRight: Dir.RIGHT, KeyD: Dir.RIGHT,
};

export class InputManager {
  constructor(canvas) {
    this.held = new Set();
    this.justPressed = new Set();

    // Mouse aiming -- tracked in the canvas's own logical pixel space
    // (CANVAS_WIDTH x CANVAS_HEIGHT), not raw client/viewport coordinates,
    // so it lines up with Camera#screenToWorld regardless of how large the
    // canvas is actually displayed (main.js scales it to fit the window).
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.mouseJustPressed = false;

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
      this.mouseDown = false;
    });

    if (canvas) {
      const toCanvasPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
      };
      canvas.addEventListener('mousemove', (e) => {
        const pos = toCanvasPos(e);
        this.mouseX = pos.x;
        this.mouseY = pos.y;
      });
      canvas.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const pos = toCanvasPos(e);
        this.mouseX = pos.x;
        this.mouseY = pos.y;
        if (!this.mouseDown) this.mouseJustPressed = true;
        this.mouseDown = true;
      });
      window.addEventListener('mouseup', (e) => {
        if (e.button !== 0) return;
        this.mouseDown = false;
      });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }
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
    this.mouseJustPressed = false;
  }

  // Drops all held/just-pressed key state. Used when entering a context (like
  // the Key Cloner minigame) that reuses WASD for discrete per-step presses --
  // without this, a WASD key still held from walking up to the vehicle never
  // re-fires as a fresh press, so whichever row needs that key looks dead.
  reset() {
    this.held.clear();
    this.justPressed.clear();
    this.mouseDown = false;
    this.mouseJustPressed = false;
  }
}
