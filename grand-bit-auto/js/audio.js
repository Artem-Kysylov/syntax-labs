// Grand Bit Auto VI :: procedural 8-bit Web Audio SFX engine + in-car radio
//
// Zero external .wav/.mp3 assets for SFX -- every sound in the first half of
// this file is synthesized at call time from oscillators (square/sawtooth/
// triangle) and a shared white-noise buffer, run through short gain/frequency
// envelopes for a crisp NES/GameBoy read. One AudioContext for the whole
// game, unlocked on the first real user gesture (click or keydown), with a
// single master gain node every sound (SFX AND radio music) routes through
// so the [M] mute toggle silences everything at once.
//
// The 3-station in-car radio (bottom of this file) is the one place real
// .mp3 assets come in -- converted 8-bit tracks under ./assets/music/,
// played back through <audio> elements piped into the same masterGain via a
// dedicated musicGain node so SFX stay crisp and clearly audible over it.

let ctx = null;
let masterGain = null;
let noiseBuffer = null;
let muted = false;

try {
  muted = window.localStorage.getItem('gba_sfx_muted') === '1';
} catch (e) {
  muted = false;
}

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  masterGain = ctx.createGain();
  masterGain.gain.value = muted ? 0 : 1;
  masterGain.connect(ctx.destination);
  return ctx;
}

function unlock() {
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume();
}

// First-gesture unlock -- most browsers refuse to start an AudioContext
// before any user interaction, so a plain `new AudioContext()` on module
// load would sit permanently suspended. These listeners stay attached (not
// `{ once: true }`) so a context that gets re-suspended (tab backgrounded,
// etc.) comes back on the very next click/keydown/tap too. touchstart is
// listed separately (rather than relying on the synthetic pointerdown it
// usually also fires) because iOS Safari's AudioContext.resume() only
// reliably takes effect when called synchronously inside a *real* touch
// gesture callback -- it can silently no-op from one dispatched a tick late.
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);
window.addEventListener('touchstart', unlock, { passive: true });

// Single shared 1s white-noise buffer, generated once and looped/sliced by
// every noise-based SFX below (pistol/smg bursts, explosion boom, fire
// crackle) instead of allocating a fresh buffer per shot.
function getNoiseBuffer(c) {
  if (noiseBuffer && noiseBuffer.sampleRate === c.sampleRate) return noiseBuffer;
  const length = c.sampleRate; // 1 second, loopable
  noiseBuffer = c.createBuffer(1, length, c.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

// ---------------------------------------------------------------------
// Mute
// ---------------------------------------------------------------------

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = !!value;
  const c = ensureContext();
  if (c) {
    const t0 = c.currentTime;
    masterGain.gain.cancelScheduledValues(t0);
    masterGain.gain.setValueAtTime(masterGain.gain.value, t0);
    masterGain.gain.linearRampToValueAtTime(muted ? 0 : 1, t0 + 0.08);
  }
  try {
    window.localStorage.setItem('gba_sfx_muted', muted ? '1' : '0');
  } catch (e) {
    // Private browsing / storage disabled -- mute state just won't persist.
  }
  return muted;
}

export function toggleMute() {
  return setMuted(!muted);
}

// ---------------------------------------------------------------------
// Low-level building blocks
// ---------------------------------------------------------------------

// A single oscillator voice with a start frequency, an optional exponential
// sweep to an end frequency, and an exponential-decay gain envelope.
function tone(c, { freq, freqEnd = null, type = 'square', duration = 0.1, gain = 0.2, delay = 0 }) {
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, freq), t0);
  if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + duration);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g).connect(masterGain);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
  return { osc, gain: g, t0 };
}

// A burst of the shared noise buffer through a filter, with its own gain
// envelope -- the basis of every gunshot/impact/explosion SFX below.
function noiseBurst(c, { duration = 0.08, filterType = 'lowpass', freq = 1200, freqEnd = null, q = 0.8, gain = 0.3, delay = 0 }) {
  const t0 = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = getNoiseBuffer(c);
  const filter = c.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, t0);
  if (freqEnd !== null) filter.frequency.exponentialRampToValueAtTime(freqEnd, t0 + duration);
  filter.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter).connect(g).connect(masterGain);
  src.start(t0);
  src.stop(t0 + duration + 0.02);
  return { src, gain: g, t0 };
}

// Generic one-shot tone, exported for the handful of existing "confirmation
// chime" call sites (Pay 'n' Spray, Pawn & Gun Shop) that just want a plain
// retro beep rather than one of the named SFX below.
export function playTone(freq, duration = 0.09, type = 'square', gainLevel = 0.18, delay = 0) {
  const c = ensureContext();
  if (!c) return;
  tone(c, { freq, type, duration, gain: gainLevel, delay });
}

// ---------------------------------------------------------------------
// One-shot SFX
// ---------------------------------------------------------------------

// Punchy filtered noise burst + a fast downward square sweep -- a crisp,
// single pistol crack.
export function playPistol() {
  const c = ensureContext();
  if (!c) return;
  noiseBurst(c, { duration: 0.07, filterType: 'bandpass', freq: 1900, q: 0.7, gain: 0.45 });
  tone(c, { freq: 950, freqEnd: 110, type: 'square', duration: 0.09, gain: 0.22 });
}

// Tighter/snappier than the pistol -- a short high-frequency noise pulse
// over a fast square sweep, with a random ±6% pitch wobble so a rapid SMG
// burst doesn't sound like the exact same sample repeating.
export function playSmg() {
  const c = ensureContext();
  if (!c) return;
  const variance = 1 + (Math.random() - 0.5) * 0.12; // +/-6%
  noiseBurst(c, { duration: 0.045, filterType: 'highpass', freq: 2200 * variance, q: 0.6, gain: 0.32 });
  tone(c, { freq: 1500 * variance, freqEnd: 300 * variance, type: 'square', duration: 0.05, gain: 0.16 });
}

// Not in the original spec list, but the game has a working Shotgun weapon
// (see js/game.js#spawnShotgunBlast) -- a deeper, broader boom than the
// Pistol so it reads as the heavier weapon.
export function playShotgun() {
  const c = ensureContext();
  if (!c) return;
  noiseBurst(c, { duration: 0.14, filterType: 'lowpass', freq: 2200, freqEnd: 400, q: 0.5, gain: 0.5 });
  tone(c, { freq: 500, freqEnd: 70, type: 'sawtooth', duration: 0.16, gain: 0.3 });
}

// Low-mid thud -- bullets/impacts landing on VCPD officers, pedestrians, or
// the player.
export function playHit() {
  const c = ensureContext();
  if (!c) return;
  tone(c, { freq: 220, freqEnd: 80, type: 'triangle', duration: 0.13, gain: 0.3 });
  noiseBurst(c, { duration: 0.09, filterType: 'lowpass', freq: 500, gain: 0.22 });
}

// Short, bright metallic ping -- a bullet striking a vehicle's sheet metal.
export function playArmorHit() {
  const c = ensureContext();
  if (!c) return;
  tone(c, { freq: 2400, freqEnd: 1500, type: 'square', duration: 0.07, gain: 0.18 });
  tone(c, { freq: 3300, type: 'triangle', duration: 0.05, gain: 0.1 });
}

// Crisp low thud + a short metallic ring -- two vehicles colliding hard
// (see game.js#resolveVehiclePair), distinct from the character-hit thud
// (playHit) and the bullet-vs-sheet-metal ping (playArmorHit).
export function playVehicleCollision() {
  const c = ensureContext();
  if (!c) return;
  noiseBurst(c, { duration: 0.12, filterType: 'lowpass', freq: 900, freqEnd: 150, q: 0.6, gain: 0.4 });
  tone(c, { freq: 180, freqEnd: 60, type: 'triangle', duration: 0.14, gain: 0.26 });
  tone(c, { freq: 1800, freqEnd: 1100, type: 'square', duration: 0.05, gain: 0.1, delay: 0.02 });
}

// Deep low-passed noise boom layered with a pitch-dropping bass rumble --
// a vehicle going up in an 8-bit fireball.
export function playExplosion() {
  const c = ensureContext();
  if (!c) return;
  noiseBurst(c, { duration: 0.55, filterType: 'lowpass', freq: 1400, freqEnd: 70, q: 0.5, gain: 0.55 });
  tone(c, { freq: 110, freqEnd: 32, type: 'sawtooth', duration: 0.5, gain: 0.38 });
  tone(c, { freq: 70, freqEnd: 26, type: 'square', duration: 0.38, gain: 0.22, delay: 0.03 });
}

// Quick mechanical double-click -- entering/exiting a vehicle with [E].
export function playDoor() {
  const c = ensureContext();
  if (!c) return;
  tone(c, { freq: 1300, type: 'square', duration: 0.03, gain: 0.2 });
  tone(c, { freq: 900, type: 'square', duration: 0.045, gain: 0.2, delay: 0.07 });
}

// Rising 3-note alert chime -- the player's Wanted Level just went up.
export function playWanted() {
  const c = ensureContext();
  if (!c) return;
  [440, 587, 740].forEach((freq, i) => {
    tone(c, { freq, type: 'square', duration: 0.13, gain: 0.22, delay: i * 0.09 });
  });
}

// Bright two-tone chime -- ammo/cash pickups and a successful Key Cloner hack.
export function playPickup() {
  const c = ensureContext();
  if (!c) return;
  tone(c, { freq: 880, type: 'square', duration: 0.09, gain: 0.2 });
  tone(c, { freq: 1320, type: 'square', duration: 0.13, gain: 0.2, delay: 0.07 });
}

// Soft double-blip -- a background UI pop, quieter/rounder than playClick.
// Used for the LIVE stream widget popping up so it registers without
// competing with gunfire/explosion SFX.
export function playNotify() {
  const c = ensureContext();
  if (!c) return;
  tone(c, { freq: 1046, type: 'triangle', duration: 0.07, gain: 0.14 });
  tone(c, { freq: 1568, type: 'triangle', duration: 0.09, gain: 0.12, delay: 0.06 });
}

// Crisp UI blip -- title-screen character selection, weapon switching, and
// each solved Key Cloner step. `freq` lets callers give a sequence of these
// a sense of rising progress (see the Key Cloner's per-row beep).
export function playClick(freq = 720) {
  const c = ensureContext();
  if (!c) return;
  tone(c, { freq, type: 'square', duration: 0.05, gain: 0.18 });
}

// Low harsh square buzz -- a failed Key Cloner hack.
export function playError() {
  const c = ensureContext();
  if (!c) return;
  tone(c, { freq: 140, freqEnd: 85, type: 'square', duration: 0.26, gain: 0.26 });
  tone(c, { freq: 128, freqEnd: 80, type: 'square', duration: 0.26, gain: 0.16 });
}

// Bright ascending 5-note arpeggio into a held high triangle -- a mission
// successfully completed (see js/missions.js#MissionManager.completeMission).
export function playMissionPassed() {
  const c = ensureContext();
  if (!c) return;
  const notes = [523, 659, 784, 1046, 1318];
  notes.forEach((freq, i) => {
    tone(c, { freq, type: 'square', duration: 0.16, gain: 0.22, delay: i * 0.09 });
  });
  tone(c, { freq: 1568, type: 'triangle', duration: 0.4, gain: 0.18, delay: notes.length * 0.09 });
}

// Somber descending sawtooth sting -- a mission failed (busted, wasted, or
// the target vehicle destroyed -- see js/missions.js#MissionManager.failMission).
export function playMissionFailed() {
  const c = ensureContext();
  if (!c) return;
  const notes = [440, 349, 294, 220];
  notes.forEach((freq, i) => {
    tone(c, { freq, type: 'sawtooth', duration: 0.22, gain: 0.24, delay: i * 0.14 });
  });
}

// ---------------------------------------------------------------------
// Sustained loops -- horn (held), siren (wanted >= 1), fire (burning)
// ---------------------------------------------------------------------

let hornNodes = null;

// Classic two-tone 8-bit car horn -- two sawtooth voices a fourth apart,
// sustained for as long as [H] is held (see js/game.js#setHorn).
export function startHorn() {
  const c = ensureContext();
  if (!c || hornNodes) return;
  const t0 = c.currentTime;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
  gain.connect(masterGain);
  const oscA = c.createOscillator();
  oscA.type = 'sawtooth';
  oscA.frequency.value = 300;
  const oscB = c.createOscillator();
  oscB.type = 'sawtooth';
  oscB.frequency.value = 226;
  oscA.connect(gain);
  oscB.connect(gain);
  oscA.start(t0);
  oscB.start(t0);
  hornNodes = { oscA, oscB, gain };
}

export function stopHorn() {
  if (!hornNodes || !ctx) return;
  const t0 = ctx.currentTime;
  const { oscA, oscB, gain } = hornNodes;
  gain.gain.cancelScheduledValues(t0);
  gain.gain.setValueAtTime(gain.gain.value, t0);
  gain.gain.linearRampToValueAtTime(0.0001, t0 + 0.05);
  oscA.stop(t0 + 0.07);
  oscB.stop(t0 + 0.07);
  hornNodes = null;
}

let sirenNodes = null;
// How long the "active sweep" phase of a pursuit burst lasts before a quiet
// pause, and how long that pause itself lasts -- see updateSiren below.
const SIREN_BURST_ON = 2.5;
const SIREN_BURST_OFF = 1.5;
const SIREN_BURST_PERIOD = SIREN_BURST_ON + SIREN_BURST_OFF;
const SIREN_BURST_FADE = 0.15;
const SIREN_PEAK_GAIN = 0.16;
// Keeps the burst cycle's own clock -- frozen (reset to 0) whenever nothing
// is in audible range, so the very next time a cruiser comes back into
// range the siren always starts fresh at the top of an active sweep
// instead of possibly resuming mid-pause.
let sirenCycleTime = 0;

// Classic VCPD "wee-woo" siren -- a square oscillator swept between two
// pitches by a slow triangle LFO. Call every frame with a `proximity` in
// [0, 1] (0 = no live, lit-up cruiser in audible range; 1 = right next to
// one) -- see Game#computeSirenProximity. Gain rides smoothly with distance
// AND with a repeating ~2.5s-on/~1.5s-off pursuit-burst envelope, instead of
// either a hard on/off toggle or one continuous, ear-fatiguing loop.
export function updateSiren(dt, proximity) {
  const c = ensureContext();
  if (!c) return;

  if (proximity <= 0) {
    sirenCycleTime = 0;
    if (sirenNodes) {
      const t0 = c.currentTime;
      sirenNodes.gain.gain.setTargetAtTime(0.0001, t0, 0.08);
    }
    return;
  }

  if (!sirenNodes) {
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(700, t0);
    const lfo = c.createOscillator();
    lfo.type = 'triangle';
    lfo.frequency.value = 0.85;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 220; // swings osc.frequency roughly 480-920Hz
    lfo.connect(lfoGain).connect(osc.frequency);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t0);
    osc.connect(gain).connect(masterGain);
    osc.start(t0);
    lfo.start(t0);
    sirenNodes = { osc, lfo, gain };
  }

  sirenCycleTime += dt;
  const phase = sirenCycleTime % SIREN_BURST_PERIOD;
  let envelope = 0;
  if (phase < SIREN_BURST_ON) {
    envelope = phase < SIREN_BURST_FADE
      ? phase / SIREN_BURST_FADE
      : Math.min(1, (SIREN_BURST_ON - phase) / SIREN_BURST_FADE);
  }

  const proximityClamped = proximity < 0 ? 0 : proximity > 1 ? 1 : proximity;
  const targetGain = Math.max(0.0001, proximityClamped * envelope * SIREN_PEAK_GAIN);
  sirenNodes.gain.gain.setTargetAtTime(targetGain, c.currentTime, 0.08);
}

let fireNodes = null;

// Soft crackling fire loop -- looped filtered noise with a gentle flutter
// LFO riding the gain, for as long as the player's own vehicle (or one
// nearby) sits in the "burning" state just before it explodes.
export function setFireActive(active) {
  const c = ensureContext();
  if (!c) return;
  if (active) {
    if (fireNodes) return;
    const t0 = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = getNoiseBuffer(c);
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.5;
    const lfo = c.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 6.5;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 0.035;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(0.09, t0 + 0.4);
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(masterGain);
    src.start(t0);
    lfo.start(t0);
    fireNodes = { src, filter, lfo, gain };
  } else {
    if (!fireNodes) return;
    const t0 = c.currentTime;
    const { src, lfo, gain } = fireNodes;
    gain.gain.cancelScheduledValues(t0);
    gain.gain.setValueAtTime(gain.gain.value, t0);
    gain.gain.linearRampToValueAtTime(0.0001, t0 + 0.3);
    src.stop(t0 + 0.32);
    lfo.stop(t0 + 0.32);
    fireNodes = null;
  }
}

let planeNodes = null;
// Subtle -- this is a distant background prop drone, not a foreground SFX.
const PLANE_PEAK_GAIN = 0.07;

// Distant 8-bit single-prop hum for Brian's crop-duster flyover Easter egg
// (see js/easter_eggs.js). Same persistent-nodes/gain-ride shape as
// updateSiren above: call every frame with a `proximity` in [0, 1] (0 = no
// live flyover in audible range; 1 = right underneath it) -- see
// Game#computePlaneProximity. Routed through masterGain like everything
// else, so it's silenced by the [M] mute toggle for free.
export function updatePlaneHum(dt, proximity) {
  const c = ensureContext();
  if (!c) return;

  if (proximity <= 0) {
    if (planeNodes) {
      const t0 = c.currentTime;
      planeNodes.gain.gain.setTargetAtTime(0.0001, t0, 0.25);
    }
    return;
  }

  if (!planeNodes) {
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t0);
    const lfo = c.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 11; // prop-blade flutter
    const lfoGain = c.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain).connect(osc.frequency);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t0);
    osc.connect(gain).connect(masterGain);
    osc.start(t0);
    lfo.start(t0);
    planeNodes = { osc, lfo, gain };
  }

  const p = proximity < 0 ? 0 : proximity > 1 ? 1 : proximity;
  planeNodes.gain.gain.setTargetAtTime(p * PLANE_PEAK_GAIN, c.currentTime, 0.3);
}

// ---------------------------------------------------------------------
// In-car radio -- 3 stations of converted 8-bit tracks, plus RADIO OFF
// ---------------------------------------------------------------------

// Cycle order (see js/game.js#cycleRadioStation, bound to [R]): each station
// in turn, then RADIO_STATIONS.length itself stands for "RADIO OFF" so the
// cycle wraps back to station 0 after it.
const RADIO_STATIONS = [
  {
    name: 'VICE POP 98.4 FM',
    tracks: ['./assets/music/pop_01.mp3', './assets/music/pop_02.mp3', './assets/music/pop_03.mp3'],
  },
  {
    name: 'LEONIDA ROCK 106.7',
    tracks: ['./assets/music/rock_01.mp3', './assets/music/rock_02.mp3', './assets/music/rock_03.mp3'],
  },
  {
    name: 'OCEAN DRIVE 88.2',
    tracks: ['./assets/music/rap_01.mp3', './assets/music/rap_02.mp3', './assets/music/rap_03.mp3'],
  },
];
export const RADIO_OFF = RADIO_STATIONS.length;

// Music sits well under the SFX gain levels above so gunfire/collisions/
// sirens always read as the foreground sound.
const MUSIC_VOLUME = 0.3;

let musicGain = null;
// One real <audio> element per track, created and wired into musicGain the
// first time it's ever played, then kept forever -- createMediaElementSource
// can only be called once per element, so each src is cached rather than
// re-fetched/re-wired on every station switch.
const trackElCache = new Map();

let radioStationIndex = 0; // RADIO_STATIONS index, or RADIO_OFF
let currentAudioEl = null;
let currentPlayingStation = -1; // which station currentAudioEl belongs to

function ensureMusicGain(c) {
  if (musicGain) return musicGain;
  musicGain = c.createGain();
  musicGain.gain.value = MUSIC_VOLUME;
  musicGain.connect(masterGain);
  return musicGain;
}

function getTrackElement(c, src) {
  let el = trackElCache.get(src);
  if (el) return el;
  el = new Audio(src);
  el.preload = 'auto';
  const source = c.createMediaElementSource(el);
  source.connect(ensureMusicGain(c));
  trackElCache.set(src, el);
  return el;
}

function stopCurrentTrack() {
  if (currentAudioEl) {
    currentAudioEl.onended = null;
    currentAudioEl.pause();
  }
  currentAudioEl = null;
  currentPlayingStation = -1;
}

function playStationTrack(stationIndex, trackIndex) {
  const c = ensureContext();
  if (!c) return;
  const station = RADIO_STATIONS[stationIndex];
  stopCurrentTrack();
  const el = getTrackElement(c, station.tracks[trackIndex]);
  el.currentTime = 0;
  el.onended = () => {
    playStationTrack(stationIndex, (trackIndex + 1) % station.tracks.length);
  };
  currentAudioEl = el;
  currentPlayingStation = stationIndex;
  el.play().catch(() => {});
}

// Starts a station playing -- a brand-new station (or the very first time
// any station plays) picks a randomized track to open on; switching back to
// a station that's mid-track and merely paused (the player got back in the
// car) just resumes it right where it left off.
function startStationPlayback(stationIndex) {
  if (stationIndex === RADIO_OFF) {
    stopCurrentTrack();
    return;
  }
  if (currentPlayingStation === stationIndex && currentAudioEl) {
    currentAudioEl.play().catch(() => {});
    return;
  }
  const trackIndex = Math.floor(Math.random() * RADIO_STATIONS[stationIndex].tracks.length);
  playStationTrack(stationIndex, trackIndex);
}

// Short retro tuning click/static -- a quick bandpassed noise sweep plus a
// falling square blip -- played on every [R] station switch.
function playRadioTune() {
  const c = ensureContext();
  if (!c) return;
  noiseBurst(c, { duration: 0.1, filterType: 'bandpass', freq: 3200, freqEnd: 1100, q: 2.2, gain: 0.22 });
  tone(c, { freq: 1900, freqEnd: 500, type: 'square', duration: 0.06, gain: 0.09, delay: 0.015 });
}

export function getRadioStationLabel(index) {
  return index === RADIO_OFF ? 'RADIO OFF' : RADIO_STATIONS[index].name;
}

// [R] while driving -- advances to the next station (wrapping through
// RADIO_OFF), plays the tuning click, and starts the new station playing.
// Returns the new { index, label } for the HUD banner.
export function cycleRadioStation() {
  radioStationIndex = (radioStationIndex + 1) % (RADIO_STATIONS.length + 1);
  playRadioTune();
  startStationPlayback(radioStationIndex);
  return { index: radioStationIndex, label: getRadioStationLabel(radioStationIndex) };
}

// Boarding any vehicle -- resumes whatever station was last selected.
// radioStationIndex starts at 0 (VICE POP 98.4 FM), so a brand new game's
// first ride opens on that station. Returns { index, label } for the HUD
// banner.
export function enterVehicleRadio() {
  startStationPlayback(radioStationIndex);
  return { index: radioStationIndex, label: getRadioStationLabel(radioStationIndex) };
}

// Exiting a vehicle -- cleanly pauses playback (not a hard stop) so getting
// back in resumes mid-track rather than restarting the station.
export function exitVehicleRadio() {
  if (currentAudioEl) currentAudioEl.pause();
}
