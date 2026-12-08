// Grand Bit Auto VI :: mobile touchscreen controls
//
// Virtual analog stick + context-aware action buttons + top utility buttons
// (mute/pause), wired entirely through the same InputManager.held/justPressed
// Sets the keyboard path already writes to (see js/input.js) -- so every
// downstream consumer (js/game.js, js/characters.js, js/audio.js...) needs
// zero awareness that a given press came from a touch button rather than a
// physical key. This mirrors the sibling "Trapped in Vim" game's proven touch
// setup (../game/js/input.js#bindTouchButton, ../game/js/ui.js#wireUiButton)
// adapted for Grand Bit Auto's WASD+mouse scheme: a smooth analog stick for
// 360-degree on-foot movement/facing and vehicle steering (merged into
// js/game.js#updatePlaying's existing dirHeld() vector) instead of Vim's
// discrete H/J/K/L keycaps.
//
// Entirely inert on non-touch devices: isTouchDevice() is checked once at
// module load, and every export below no-ops (or returns a zero vector) when
// it's false, so desktop play is completely unaffected.

import { SceneState } from './constants.js';
import { toggleMute, isMuted } from './audio.js';

const TOUCH_DEVICE = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

export function isTouchDevice() {
  return TOUCH_DEVICE;
}

// ---------------------------------------------------------------------
// Virtual analog stick -- left thumb. Tracked by Touch.identifier so a
// second finger landing elsewhere (the action buttons, the far side of the
// screen) never gets mistaken for stick input, and the stick's own finger
// keeps driving it even if it slides outside the ring's visual bounds
// (touchmove/touchend for a given identifier are always delivered back to
// the element that saw its touchstart, per the DOM spec's implicit touch
// capture -- no window-level listeners needed here).
// ---------------------------------------------------------------------

const STICK_DEADZONE = 0.14;

let stickX = 0;
let stickY = 0;
let stickTouchId = null;

// Raw analog deflection, each axis in [-1, 1]. js/game.js#updatePlaying adds
// this directly into the vector it already gets from InputManager#dirHeld()
// (keyboard), so keyboard and touch simply combine rather than fight.
export function getTouchStick() {
  return { x: stickX, y: stickY };
}

function resetStick(nub, zone) {
  stickTouchId = null;
  stickX = 0;
  stickY = 0;
  if (nub) nub.style.transform = 'translate(0, 0)';
  if (zone) zone.classList.remove('is-active');
}

function setUpStick(zone, nub) {
  if (!zone || !nub) return;
  const center = { x: 0, y: 0 };
  let maxLen = 1;

  const pointFromTouch = (touch) => {
    let dx = touch.clientX - center.x;
    let dy = touch.clientY - center.y;
    const len = Math.hypot(dx, dy);
    if (len > maxLen) {
      dx = (dx / len) * maxLen;
      dy = (dy / len) * maxLen;
    }
    nub.style.transform = `translate(${dx}px, ${dy}px)`;

    const nx = dx / maxLen;
    const ny = dy / maxLen;
    const mag = Math.hypot(nx, ny);
    if (mag < STICK_DEADZONE) {
      stickX = 0;
      stickY = 0;
    } else {
      stickX = nx;
      stickY = ny;
    }
  };

  zone.addEventListener(
    'touchstart',
    (e) => {
      if (stickTouchId !== null) return;
      e.preventDefault();
      const touch = e.changedTouches[0];
      stickTouchId = touch.identifier;
      const rect = zone.getBoundingClientRect();
      center.x = rect.left + rect.width / 2;
      center.y = rect.top + rect.height / 2;
      maxLen = rect.width / 2;
      zone.classList.add('is-active');
      pointFromTouch(touch);
    },
    { passive: false }
  );

  zone.addEventListener(
    'touchmove',
    (e) => {
      if (stickTouchId === null) return;
      for (const touch of e.changedTouches) {
        if (touch.identifier === stickTouchId) {
          e.preventDefault();
          pointFromTouch(touch);
          break;
        }
      }
    },
    { passive: false }
  );

  const onEnd = (e) => {
    if (stickTouchId === null) return;
    for (const touch of e.changedTouches) {
      if (touch.identifier === stickTouchId) {
        e.preventDefault();
        resetStick(nub, zone);
        break;
      }
    }
  };
  zone.addEventListener('touchend', onEnd, { passive: false });
  zone.addEventListener('touchcancel', onEnd, { passive: false });
}

// ---------------------------------------------------------------------
// Virtual action buttons -- right thumb. Each one simply holds/releases a
// key code through InputManager's own held/justPressed Sets, exactly as a
// physical keydown/keyup would -- so js/game.js's existing isDown()/
// wasPressed() checks (SMG auto-fire, throttle, [E] enter/exit, [R] radio,
// [Tab] weapon cycle) all keep working unmodified.
// ---------------------------------------------------------------------

function bindHoldButton(input, el, code) {
  if (!el) return;
  const press = (e) => {
    e.preventDefault();
    if (!input.held.has(code)) input.justPressed.add(code);
    input.held.add(code);
    el.classList.add('is-pressed');
  };
  const release = (e) => {
    e.preventDefault();
    input.held.delete(code);
    el.classList.remove('is-pressed');
  };
  el.addEventListener('touchstart', press, { passive: false });
  el.addEventListener('touchend', release, { passive: false });
  el.addEventListener('touchcancel', release, { passive: false });
}

function releaseCodes(input, codes) {
  for (const code of codes) input.held.delete(code);
}

// Debounced tap wiring for the top utility buttons (mute/pause) -- fires
// `action` exactly once per physical tap, mirroring the sibling Vim game's
// ui.js#wireUiButton (iOS Safari's synthetic 'click' after a
// preventDefault()-ed touchstart is unreliable, so touchend is the only
// event these rely on).
function wireTapButton(el, action) {
  if (!el) return;
  el.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
    },
    { passive: false }
  );
  let lastFiredAt = 0;
  el.addEventListener(
    'touchend',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (now - lastFiredAt < 350) return;
      lastFiredAt = now;
      action();
    },
    { passive: false }
  );
}

// ---------------------------------------------------------------------
// Bootstrap -- called once from main.js after the Game is constructed.
// No-ops entirely on a non-touch device, leaving #touch-controls hidden and
// desktop input/rendering untouched.
// ---------------------------------------------------------------------

let els = null;

export function setUpTouchControls(game) {
  if (!TOUCH_DEVICE) return;

  document.documentElement.classList.add('touch-active');

  // Belt-and-suspenders against rubber-band/bounce scrolling and pinch-zoom,
  // on top of the touch-action: none already set in style.css.
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  const controls = document.getElementById('touch-controls');
  if (!controls) return;
  controls.hidden = false;

  els = {
    stickZone: document.getElementById('touch-stick-zone'),
    stickNub: document.getElementById('touch-stick-nub'),
    onFoot: document.getElementById('touch-actions-onfoot'),
    vehicle: document.getElementById('touch-actions-vehicle'),
    fire: document.getElementById('touch-btn-fire'),
    weapon: document.getElementById('touch-btn-weapon'),
    enter: document.getElementById('touch-btn-enter'),
    gas: document.getElementById('touch-btn-gas'),
    brake: document.getElementById('touch-btn-brake'),
    exit: document.getElementById('touch-btn-exit'),
    radio: document.getElementById('touch-btn-radio'),
    mute: document.getElementById('touch-btn-mute'),
    pause: document.getElementById('touch-btn-pause'),
  };

  setUpStick(els.stickZone, els.stickNub);

  bindHoldButton(game.input, els.fire, 'KeyF');
  bindHoldButton(game.input, els.weapon, 'Tab');
  bindHoldButton(game.input, els.enter, 'KeyE');
  bindHoldButton(game.input, els.gas, 'ArrowUp');
  bindHoldButton(game.input, els.brake, 'ArrowDown');
  bindHoldButton(game.input, els.exit, 'KeyE');
  bindHoldButton(game.input, els.radio, 'KeyR');

  wireTapButton(els.mute, () => {
    toggleMute();
  });
  wireTapButton(els.pause, () => {
    game.togglePause();
  });

  // Tapping the bare canvas stands in for [Enter]/[Space] on the Title and
  // Character Select screens -- there's otherwise no touch affordance to
  // advance past them. Character Select additionally picks whichever driver
  // (Jason on the left half, Lucia on the right -- see js/ui.js#drawCharSelect's
  // side-by-side panel layout) the tap landed on before confirming.
  game.canvas.addEventListener(
    'touchend',
    (e) => {
      if (game.state === SceneState.TITLE) {
        e.preventDefault();
        game.input.justPressed.add('Enter');
      } else if (game.state === SceneState.CHAR_SELECT) {
        e.preventDefault();
        const rect = game.canvas.getBoundingClientRect();
        const touch = e.changedTouches[0];
        const relX = (touch.clientX - rect.left) / rect.width;
        game.selectedChar = relX < 0.5 ? 0 : 1;
        game.input.justPressed.add('Enter');
      }
    },
    { passive: false }
  );

  updateTouchHUD(game);
}

// ---------------------------------------------------------------------
// Per-frame sync -- called every tick from Game#loop. Swaps which action
// buttons are visible (on foot vs. driving), highlights [E] ENTER while a
// rideable vehicle is in range, reflects mute/pause state, and clears any
// virtual input a hidden control might otherwise leave stuck held.
// ---------------------------------------------------------------------

export function updateTouchHUD(game) {
  if (!TOUCH_DEVICE || !els) return;

  const playing = game.state === SceneState.PLAYING && !game.endState && !game.paused;
  const inVehicle = !!(game.active && game.active.inVehicle);

  const showStick = playing;
  const showOnFoot = playing && !inVehicle;
  const showVehicle = playing && inVehicle;

  // Each `hidden === show*` check is true exactly on the frame a group is
  // about to flip -- guarding the cleanup with `!show*` narrows that to the
  // visible -> hidden transition specifically, so a finger still on a
  // button when its group disappears (e.g. driving off a cliff mid-GAS,
  // getting busted mid-FIRE) can't leave that key stuck held.
  if (els.stickZone.hidden === showStick && !showStick) {
    resetStick(els.stickNub, els.stickZone);
  }
  els.stickZone.hidden = !showStick;

  if (els.onFoot.hidden === showOnFoot && !showOnFoot) {
    releaseCodes(game.input, ['KeyF', 'Tab', 'KeyE']);
  }
  els.onFoot.hidden = !showOnFoot;

  if (els.vehicle.hidden === showVehicle && !showVehicle) {
    releaseCodes(game.input, ['ArrowUp', 'ArrowDown', 'KeyE', 'KeyR']);
  }
  els.vehicle.hidden = !showVehicle;

  if (els.enter) els.enter.classList.toggle('is-near', showOnFoot && !!game.touchNearVehicle);

  if (els.mute) els.mute.textContent = isMuted() ? '\u{1F507}' : '\u{1F50A}';

  if (els.pause) {
    const showPause = game.state === SceneState.PLAYING && !game.endState;
    els.pause.hidden = !showPause;
    els.pause.classList.toggle('is-active', !!game.paused);
    els.pause.textContent = game.paused ? '▶' : '⏸';
  }
}
