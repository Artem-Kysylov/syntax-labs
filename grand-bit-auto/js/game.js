// Grand Bit Auto VI :: top-level game orchestrator and scene state machine

import {
  CANVAS_WIDTH, CANVAS_HEIGHT, SceneState, PALETTE, CITY_WIDTH, CITY_HEIGHT, WATER_EDGE_X, INTERACT_RANGE,
  TRAFFIC_HIJACK_MAX_SPEED, TRAFFIC_RECYCLE_DIST, HONK_RADIUS, PED_SCARE_RADIUS, PED_SCARE_SPEED, PED_BUMP_SPEED,
  WANTED_MAX_STARS, WANTED_CLEAR_TIME, WANTED_STAR_COOLDOWN, CRIME_WITNESS_RADIUS,
  COP_DETECT_RADIUS, COP_ARREST_HOLD_TIME, CRUISER_DETECT_RADIUS, CRUISER_RAM_COOLDOWN,
  CRUISER_SIREN_MIN_STARS, SIREN_AUDIBLE_RANGE, CRUISER_ENGAGE_DIST, CRUISER_REBOARD_DIST,
  CRUISER_CREW_MIN, CRUISER_CREW_MAX, CRUISER_DOOR_OFFSET,
  VEHICLE_COLLISION_BOUNCE, VEHICLE_COLLISION_DAMP, VEHICLE_COLLISION_DAMAGE_THRESHOLD,
  VEHICLE_COLLISION_DAMAGE_SCALE, VEHICLE_COLLISION_FX_COOLDOWN,
  VEHICLE_COLLISION_SEPARATION_SLOP, VEHICLE_COLLISION_CLOSING_SPEED_MIN,
  BUSTED_OVERLAY_TIME, WASTED_OVERLAY_TIME, RAM_DAMAGE_SPEED_THRESHOLD, RAM_DAMAGE_SCALE,
  WEAPONS, BULLET_SPEED_DEFAULT, BULLET_LIFETIME, BULLET_RADIUS, IMPACT_SPARK_LIFETIME, AIM_OVERRIDE_HOLD_TIME,
  SHOOT_WITNESS_RADIUS, COP_HIT_MIN_STARS, COP_DOWN_MIN_STARS, SMG_BURST_COUNT, SMG_BURST_PAUSE, DRIVE_BY_RANGE,
  PED_RADIUS, SHOTGUN_PELLET_LIFETIME, BULLET_HIT_RADIUS, COP_BULLET_HIT_RADIUS, VEHICLE_BULLET_HIT_PAD,
  RESPRAY_DURATION, RESPRAY_STOP_SPEED, RAM_VEHICLE_DAMAGE, TOAST_DURATION, GATOR_RADIUS, RESPRAY_COLORS,
  CRASH_SPEED_THRESHOLD,
  ROADBLOCK_MIN_WANTED_STARS, ROADBLOCK_TRIGGER_MIN_SPEED, ROADBLOCK_LOOKAHEAD_MIN, ROADBLOCK_LOOKAHEAD_MAX,
  ROADBLOCK_COOLDOWN, ROADBLOCK_DESPAWN_DIST, ROADBLOCK_CRUISER_COUNT,
  ROADBLOCK_BARRICADE_COUNT_MIN, ROADBLOCK_BARRICADE_COUNT_MAX, ROADBLOCK_OFFICER_COUNT_MIN, ROADBLOCK_OFFICER_COUNT_MAX,
  ROADBLOCK_OFFICER_COVER_OFFSET, ROADBLOCK_CRUISER_LATERAL_OFFSET, ROADBLOCK_CRUISER_STAGGER_ANGLE,
  ROADBLOCK_BARRICADE_LATERAL_OFFSET, ROADBLOCK_RAM_PLAYER_SPEED_LOSS, ROADBLOCK_RAM_PLAYER_DAMAGE_SCALE,
  ROADBLOCK_RAM_CRUISER_DAMAGE_SCALE, ROADBLOCK_SPARK_COUNT, VEHICLE_TYPES,
  PICKUP_RADIUS, PICKUP_SMG_AMMO_AMOUNT,
  VEHICLE_EXPLOSION_RADIUS, VEHICLE_EXPLOSION_DAMAGE, VEHICLE_EXPLOSION_FX_TIME,
  VEHICLE_EXPLOSION_SHAKE_MAG, VEHICLE_EXPLOSION_SHAKE_TIME, VEHICLE_EXPLOSION_DEBRIS_COUNT,
  VEHICLE_WRECK_DESPAWN_MARGIN,
  BLOOD_COLORS, BLOOD_BURST_MIN, BLOOD_BURST_MAX, BLOOD_PARTICLE_LIFE_MIN, BLOOD_PARTICLE_LIFE_MAX,
  BLOOD_PARTICLE_DRAG, BLOOD_SPLATTER_MAX, BLOOD_SPLATTER_LIFETIME, BLOOD_SPLATTER_FADE_TIME,
  COP_VEHICLE_HIT_COOLDOWN, PED_DEFEATED_FADE_TIME,
  RADIO_BANNER_DURATION,
} from './constants.js';
import { InputManager } from './input.js';
import { Camera } from './camera.js';
import { CityMap } from './map.js';
import {
  createCharacters, computeCompanionTarget, createPedestrians, createBailoutPedestrian, Pedestrian, CHAR_RADIUS,
  createVCPDCops, recallCopAsReinforcement, CopState, RoadblockCop, VCPDCop,
  createAlligators, Alligator, GatorState,
} from './characters.js';
import {
  createVehicles, createBoats, createTraffic, respawnTrafficCar, separateTrafficCars, Vehicle,
  createPoliceCruisers, recallCruiserAsReinforcement, CruiserState, resprayVehicle,
  RoadblockCruiser, RoadblockBarricade, isPoliceCruiser,
} from './vehicles.js';
import { KeyClonerGame } from './minigame.js';
import { MissionManager, drawMissionMinimapBlip } from './missions.js';
import { drawTitleScreen, drawCharSelect, drawHUD, drawPauseOverlay, SFX_TOGGLE_RECT } from './ui.js';
import { dist, clamp, randChoice, randRange, drawGlow, segmentCircleHit, segmentVehicleOBBHit, obbMTV } from './utils.js';
import {
  playTone, playPistol, playSmg, playShotgun, playHit, playArmorHit, playExplosion, playDoor,
  startHorn, stopHorn, playWanted, playPickup, playClick, updateSiren, setFireActive, toggleMute,
  playVehicleCollision, cycleRadioStation, enterVehicleRadio, exitVehicleRadio, updatePlaneHum,
} from './audio.js';
import { triggerLiveStream, resetLiveStream, updateLiveStream, drawLiveStream } from './livestream.js';
import {
  resetEasterEggs, updateEasterEggs, drawCalHampton, drawPlaneFlyover, getCalSolidRect, getPlanePosition,
} from './easter_eggs.js';
import { isTouchDevice, getTouchStick, updateTouchHUD } from './touch.js';

// How close a vehicle exploding counts as "near" the player/VCPD for the
// LIVE stream widget's cruiser-explosion trigger (js/livestream.js) --
// a civilian car blowing up far across the map shouldn't pop the overlay.
const LIVESTREAM_EXPLOSION_RADIUS = 450;

// How close the player (on foot or in a vehicle) needs to be to a burning
// vehicle for its crackle loop to be audible -- see Game#isNearBurningVehicle.
const FIRE_AUDIO_RADIUS = 260;

// How close Brian's crop-duster flyover (js/easter_eggs.js) needs to be for
// its distant prop hum to be audible -- see Game#computePlaneProximity.
const PLANE_AUDIO_RANGE = 560;

export class Game {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.input = new InputManager(canvas);
    this.camera = new Camera();
    this.map = new CityMap();

    this.state = SceneState.TITLE;
    this.selectedChar = 0;
    this.characters = [];
    this.vehicles = [];
    this.boats = [];
    this.traffic = [];
    this.pedestrians = [];
    this.cops = [];
    this.cruisers = [];
    this.alligators = [];
    this.missions = new MissionManager();
    this.activeIndex = 0;
    this.prompt = '';
    this.minigame = null;
    this.minigameVehicle = null;

    // VCPD Wanted System -- 0-5 stars. clearTimer counts up (while wanted
    // and undetected) toward WANTED_CLEAR_TIME; once it gets there the
    // level wipes. endState (null | 'BUSTED' | 'WASTED') freezes gameplay
    // behind a brief retro banner before the respawn.
    this.wantedStars = 0;
    this.wantedClearTimer = 0;
    this.lastStarGainTime = -999;
    this.endState = null;
    this.endStateTimer = 0;

    // 4-Star VCPD Roadblocks -- at most one live at a time (see
    // #updateRoadblocks); roadblockCooldown counts down after one clears/
    // despawns before another can be thrown up.
    this.roadblock = null;
    this.roadblockCooldown = 0;

    // Phase 3B -- shooting. bullets/effects are plain pooled objects (no
    // class needed, just a few numeric fields each); mouseWorld is the
    // live cursor position in world space, recomputed every frame the
    // player is on foot, for both the crosshair and mouse-aimed shots.
    this.bullets = [];
    this.effects = [];
    this.mouseWorld = { x: 0, y: 0 };

    // Phase 3C -- Pay 'n' Spray (resprayVehicle/resprayTimer freeze normal
    // driving for the sequence), Pawn & Gun Shop, and a small HUD toast
    // system both services use to confirm what just happened.
    this.resprayVehicle = null;
    this.resprayTimer = 0;
    this.toast = null;
    this.toastTimer = 0;

    // In-car radio HUD banner -- station name shown briefly whenever [R]
    // switches stations or a vehicle is boarded with the radio active (see
    // #showRadioBanner/#updateRadioBanner and js/ui.js#drawRadioBanner).
    this.radioBannerText = null;
    this.radioBannerTimer = 0;

    // Small ground pickups -- currently just the SMG ammo clip a downed
    // VCPD officer drops (see #applyCopHit).
    this.pickups = [];

    // Retro 8-bit blood -- ground-layer splatter decals left behind by a
    // knocked-down/defeated cop or pedestrian (drawn beneath every
    // character/vehicle, see #drawBloodSplatters); capped at
    // BLOOD_SPLATTER_MAX, oldest recycled first. The brief particle burst
    // on every hit lives in the ordinary `effects` pool instead.
    this.bloodSplatters = [];

    this.time = 0;
    this.lastTs = 0;
    this.loop = this.loop.bind(this);

    // Procedural SFX -- whether the sustained car-horn loop is currently
    // playing (see #setHorn), so repeated per-frame calls while [H] stays
    // held don't keep restarting its oscillators.
    this._hornOn = false;

    // Mobile touch PAUSE button (see js/touch.js) -- freezes #update entirely
    // while true; #render keeps drawing the frozen world underneath a
    // "PAUSED" overlay. touchNearVehicle mirrors the on-foot [E] ENTER
    // prompt (#updatePlaying) purely so the touch HUD can highlight its own
    // ENTER button without recomputing findNearbyRideable a second time.
    this.paused = false;
    this.touchNearVehicle = false;
  }

  start() {
    requestAnimationFrame(this.loop);
  }

  loop(ts) {
    if (!this.lastTs) this.lastTs = ts;
    const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
    this.lastTs = ts;
    this.time += dt;

    this.update(dt);
    this.render();
    updateTouchHUD(this);
    this.input.endFrame();

    requestAnimationFrame(this.loop);
  }

  togglePause() {
    if (this.state !== SceneState.PLAYING || this.endState) return;
    this.paused = !this.paused;
    if (this.paused) this.setHorn(false);
  }

  update(dt) {
    if (this.paused) return;
    this.updateSfx(dt);
    updateLiveStream(dt);

    switch (this.state) {
      case SceneState.TITLE:
        if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
          playClick();
          this.state = SceneState.CHAR_SELECT;
        }
        break;
      case SceneState.CHAR_SELECT:
        this.updateCharSelect();
        break;
      case SceneState.PLAYING:
        this.updatePlaying(dt);
        break;
      case SceneState.KEY_CLONER:
        this.updateKeyCloner(dt);
        break;
      default:
        break;
    }
  }

  // Mute hotkey/HUD-icon handling plus the two continuous SFX loops (the
  // siren while wanted, the crackle while something's burning) -- runs every
  // frame regardless of scene state, so both cleanly stop the instant
  // PLAYING is left (Key Cloner, a fresh BUSTED/WASTED respawn, the title).
  updateSfx(dt) {
    if (this.input.wasPressed('KeyM')) toggleMute();

    if (this.state === SceneState.PLAYING && this.input.mouseJustPressed) {
      const { x, y, w, h } = SFX_TOGGLE_RECT;
      const mx = this.input.mouseX;
      const my = this.input.mouseY;
      if (mx >= x && mx <= x + w && my >= y && my <= y + h) {
        toggleMute();
        this.input.mouseJustPressed = false;
      }
    }

    const inWorld = this.state === SceneState.PLAYING && !this.endState;
    updateSiren(dt, inWorld ? this.computeSirenProximity() : 0);
    setFireActive(inWorld && this.isNearBurningVehicle());
    updatePlaneHum(dt, inWorld ? this.computePlaneProximity() : 0);

    if (this.state !== SceneState.PLAYING) this.setHorn(false);
  }

  // Distance from the player (on foot or driving) to Brian's crop-duster
  // flyover, if one is currently live -- 0 (silent, no flyover or too far)
  // .. 1 (right underneath it), same shape as #computeSirenProximity. Feeds
  // audio.js#updatePlaneHum every frame.
  computePlaneProximity() {
    const planePos = getPlanePosition();
    if (!planePos) return 0;
    const playerPos = this.playerTrackPoint();
    const d = dist(playerPos.x, playerPos.y, planePos.x, planePos.y);
    if (d >= PLANE_AUDIO_RANGE) return 0;
    return 1 - d / PLANE_AUDIO_RANGE;
  }

  // Nearest live (non-exploded), actively engaging (not idly on PATROL) and
  // lit-up (2+ stars) VCPD cruiser's distance, expressed as a 0 (silent, at
  // or past SIREN_AUDIBLE_RANGE) .. 1 (right on top of it) proximity -- see
  // audio.js#updateSiren, which rides this every frame for both the siren's
  // gain and (implicitly, by going silent) whether it's heard at all.
  // Roadblock cruisers count too (always "lit" once spawned, no PATROL
  // state of their own to gate on) since they're the same VCPD units, just
  // already parked across the road.
  computeSirenProximity() {
    const playerPos = this.playerTrackPoint();
    const candidates = this.roadblock ? [...this.cruisers, ...this.roadblock.cruisers] : this.cruisers;
    let proximity = 0;
    for (const cruiser of candidates) {
      if (cruiser.exploded) continue;
      if (cruiser.cruiserState !== undefined) {
        if (cruiser.cruiserState === CruiserState.PATROL || cruiser.cruiserState === CruiserState.DISABLED) continue;
        if ((cruiser.starLevel || 0) < CRUISER_SIREN_MIN_STARS) continue;
      }
      const d = dist(playerPos.x, playerPos.y, cruiser.x, cruiser.y);
      if (d >= SIREN_AUDIBLE_RANGE) continue;
      const p = 1 - d / SIREN_AUDIBLE_RANGE;
      if (p > proximity) proximity = p;
    }
    return proximity;
  }

  // True if the active character's own vehicle, or any other damageable
  // vehicle within FIRE_AUDIO_RADIUS, is in the "burning" state (hp <= 35%,
  // just before it explodes -- see Vehicle#updateDamageState).
  isNearBurningVehicle() {
    const pos = this.playerTrackPoint();
    const candidates = [...this.collectDamageableVehicles(), ...this.cruisers];
    for (const v of candidates) {
      if (!v.burning || v.exploded) continue;
      if (dist(pos.x, pos.y, v.x, v.y) <= FIRE_AUDIO_RADIUS) return true;
    }
    return false;
  }

  // Starts/stops the sustained horn loop exactly once on each rising/falling
  // edge -- safe to call every frame with the same `on` value.
  setHorn(on) {
    if (on === this._hornOn) return;
    this._hornOn = on;
    if (on) startHorn();
    else stopHorn();
  }

  updateCharSelect() {
    const prev = this.selectedChar;
    if (this.input.wasPressed('ArrowLeft') || this.input.wasPressed('KeyA')) this.selectedChar = 0;
    if (this.input.wasPressed('ArrowRight') || this.input.wasPressed('KeyD')) this.selectedChar = 1;
    if (this.selectedChar !== prev) playClick();
    if (this.input.wasPressed('Enter')) {
      playClick(960);
      this.initWorld();
      this.state = SceneState.PLAYING;
    }
  }

  initWorld() {
    const spawnX = CITY_WIDTH / 2;
    const spawnY = CITY_HEIGHT / 2;
    this.characters = createCharacters(spawnX, spawnY);
    this.activeIndex = this.selectedChar;
    this.vehicles = createVehicles();
    this.boats = createBoats();
    this.traffic = createTraffic();
    this.pedestrians = createPedestrians(this.map);
    this.cops = createVCPDCops(this.map);
    this.cruisers = createPoliceCruisers();
    this.alligators = createAlligators(this.map);
    this.missions = new MissionManager();
    this.roadblock = null;
    this.roadblockCooldown = 0;
    this.bullets = [];
    this.effects = [];
    this.pickups = [];
    this.bloodSplatters = [];
    this.resprayVehicle = null;
    this.resprayTimer = 0;
    this.toast = null;
    this.toastTimer = 0;
    this.radioBannerText = null;
    this.radioBannerTimer = 0;
    resetLiveStream();
    resetEasterEggs();
  }

  get active() {
    return this.characters[this.activeIndex];
  }

  get companion() {
    return this.characters[1 - this.activeIndex];
  }

  updatePlaying(dt) {
    if (this.endState) {
      this.setHorn(false);
      this.endStateTimer -= dt;
      if (this.endStateTimer <= 0) this.resolveEndState();
      return;
    }

    let hornActive = false;
    const rects = this.map.getBuildingRects().concat(getCalSolidRect());
    const piers = this.map.getPierRects();
    const vehicleObstacles = this.collectVehicleObstacles();
    const active = this.active;
    const companion = this.companion;

    active.updateCombat(dt);
    companion.updateCombat(dt);
    this.updateWeaponSwitching(active);
    this.updateToast(dt);
    this.updateRadioBanner(dt);

    if (this.input.wasPressed('KeyQ')) this.switchControl();

    this.touchNearVehicle = false;

    if (active.inVehicle) {
      const vehicle = active.inVehicle;
      const onWater = vehicle.domain === 'water';
      const respraying = this.resprayVehicle === vehicle;
      const dir = respraying ? { x: 0, y: 0 } : this.input.dirHeld();
      // Virtual stick (js/touch.js) only steers while driving -- GAS/BRAKE
      // are their own touch buttons, so the stick's vertical deflection is
      // deliberately left out of throttle here.
      if (!respraying) dir.x += getTouchStick().x;
      const throttle = -dir.y;
      const steer = dir.x;

      this.updateFleets(dt, vehicle, throttle, steer, rects, piers, vehicleObstacles);

      if (active.inVehicle !== vehicle) {
        // It blew up this frame -- #triggerVehicleExplosion already force-
        // ejected active (and the companion) onto foot beside the wreck, so
        // don't drag them back into its driver seat below.
        this.camera.update(dt, active.x, active.y);
        this.prompt = '';
      } else {
        const driverPos = vehicle.getSeatWorldPos('driver');
        active.x = driverPos.x;
        active.y = driverPos.y;
        if (companion.inVehicle === vehicle) {
          const passPos = vehicle.getSeatWorldPos('passenger');
          companion.x = passPos.x;
          companion.y = passPos.y;
        } else if (companion.vehicleTarget === vehicle) {
          // Companion is still walking up to the car/boat. If we drive off
          // before they arrive, snap them in rather than leaving them behind.
          if (Math.abs(vehicle.speed) > 8) {
            companion.finalizeBoarding();
          } else {
            companion.updateBoardingApproach(dt, rects, piers, vehicleObstacles);
          }
        }

        this.camera.update(dt, vehicle.x, vehicle.y);

        if (respraying) {
          this.updateResprayEffect(dt);
          this.prompt = 'RESPRAYING...';
        } else {
          const inPayNSpray = !onWater && this.isInZone(vehicle, this.map.getPayNSprayZone());
          const ePressed = this.input.wasPressed('KeyE');
          const stoppedInBay = inPayNSpray && Math.abs(vehicle.speed) < RESPRAY_STOP_SPEED;

          if (inPayNSpray && (ePressed || stoppedInBay)) {
            this.startRespray(vehicle);
            this.prompt = '';
          } else {
            this.prompt = inPayNSpray ? "[E] RESPRAY AT PAY 'N' SPRAY" : `[E] EXIT ${vehicle.def.name.toUpperCase()}`;

            if (this.wantedStars > 0 && companion.inVehicle === vehicle) {
              this.updateCompanionDriveBy(companion);
            }

            if (this.input.wasPressed('KeyH')) this.triggerHorn(vehicle);
            hornActive = this.input.isDown('KeyH');

            if (this.input.wasPressed('KeyR')) {
              const { label } = cycleRadioStation();
              this.showRadioBanner(label);
            }

            if (ePressed && !inPayNSpray) {
              if (onWater) this.exitBoat(vehicle);
              else this.exitVehicle(vehicle);
            }
          }
        }
      }
    } else {
      const dir = this.input.dirHeld();
      // Virtual stick drives full 360-degree on-foot movement/facing (see
      // js/touch.js#getTouchStick) -- combined with keyboard rather than
      // overriding it, so both sources just work if somehow both are live.
      const touchStick = getTouchStick();
      dir.x += touchStick.x;
      dir.y += touchStick.y;
      active.updateOnFoot(dt, dir.x, dir.y, this.input.sprintHeld(), rects, piers, vehicleObstacles);

      if (!companion.inVehicle) {
        companion.updateCompanion(dt, computeCompanionTarget(active), rects, piers, vehicleObstacles);
      }

      this.updateFleets(dt, null, 0, 0, rects, piers, vehicleObstacles);

      this.camera.update(dt, active.x, active.y);
      this.updatePlayerAim(active);
      this.updatePlayerFire(active);

      const nearVehicle = this.findNearbyRideable(active);
      this.touchNearVehicle = !!nearVehicle;
      const inGunShop = this.isInZone(active, this.map.getPawnShopZone());
      if (nearVehicle) {
        const verb = nearVehicle.isTraffic && !nearVehicle.bailedOut ? 'CARJACK' : (nearVehicle.locked ? 'HOTWIRE' : 'ENTER');
        this.prompt = `[E] ${verb} ${nearVehicle.def.name.toUpperCase()}`;
        if (this.input.wasPressed('KeyE')) {
          if (nearVehicle.isTraffic && !nearVehicle.bailedOut) this.hijackTrafficCar(nearVehicle);
          if (nearVehicle.locked) {
            this.input.reset();
            this.minigame = new KeyClonerGame(nearVehicle.def.name, active);
            this.minigame.attach();
            this.minigameVehicle = nearVehicle;
            this.state = SceneState.KEY_CLONER;
          } else {
            this.boardVehicle(nearVehicle);
          }
        }
      } else if (inGunShop) {
        this.prompt = '[E] GEAR UP AT PAWN & GUN SHOP';
        if (this.input.wasPressed('KeyE')) this.gearUp();
      } else {
        this.prompt = '';
      }
    }

    this.setHorn(hornActive);
    this.missions.update(dt, this);
    updateEasterEggs(dt, this.playerTrackPoint());
  }

  // True if the point (x, y) sits inside the given {x,y,w,h} zone rect --
  // used for both the Pay 'n' Spray bay and the Pawn & Gun Shop entrance.
  isInZone(point, zone) {
    if (!zone) return false;
    return point.x >= zone.x && point.x <= zone.x + zone.w && point.y >= zone.y && point.y <= zone.y + zone.h;
  }

  // Advances every car and every boat each frame: the one the player is
  // driving (if any) gets real throttle/steer against its own domain's
  // obstacles, everything else just idles/decays. Traffic cars, police
  // cruisers, VCPD foot patrols, and pedestrians get their own AI update on
  // top of that.
  updateFleets(dt, activeVehicle, throttle, steer, rects, piers, vehicleObstacles = []) {
    for (const v of this.vehicles) {
      if (v === activeVehicle) v.update(dt, throttle, steer, rects);
      else v.update(dt, 0, 0, rects);
    }
    for (const b of this.boats) {
      if (b === activeVehicle) b.update(dt, throttle, steer, piers);
      // A mission-spawned pursuer (see js/missions.js#Mission2.spawnPatrolBoats)
      // carries its own chase-steering hook instead of idling like an
      // ordinary parked boat.
      else if (typeof b.driveAI === 'function') b.driveAI(dt, piers);
      else b.update(dt, 0, 0, piers);
    }

    const obstacles = this.collectTrafficObstacles();
    const trafficPeers = [...this.traffic, ...this.cruisers];
    for (const car of this.traffic) {
      if (car === activeVehicle) {
        car.update(dt, throttle, steer, rects);
      } else if (car.bailedOut) {
        car.update(dt, 0, 0, rects);
      } else {
        car.driveAI(dt, obstacles, trafficPeers, rects);
      }
      this.maybeRecycleTraffic(car, activeVehicle);
    }

    this.updateVehicleDamageStates(dt);
    this.cleanupWrecks();

    this.updateCruisers(dt, obstacles, trafficPeers, rects);
    // Solid vehicle-vs-vehicle collisions -- replaces the old same-pool-only
    // separateTrafficCars push for traffic/cruisers with one combined,
    // cross-pool OBB-vs-OBB pass (see #updateVehicleCollisions) that also
    // covers the player's own car, parked story vehicles, and boats.
    this.updateVehicleCollisions();
    this.updateCops(dt, rects, piers, vehicleObstacles);
    this.updatePedestrians(dt, rects, piers, vehicleObstacles);
    this.checkCopVehicleThreats();
    this.updateAlligators(dt, rects);
    this.updateRoadblocks(dt, activeVehicle, rects);
    this.updatePickups(dt);
    this.updateBloodSplatters(dt);
    this.updateCopCombatFire();
    this.updateBullets(dt, rects);
    this.updateEffects(dt);
    this.updateWanted(dt);
    this.checkBustedAndRam(activeVehicle);
  }

  // Bask/patrol AI engages the instant any human (player, companion, or a
  // VCPD officer actually pursuing -- not one just idly on patrol nearby)
  // wanders inside GATOR_AGGRO_RADIUS; see Alligator#update.
  updateAlligators(dt, rects) {
    const humans = [this.active, this.companion];
    for (const cop of this.cops) {
      if (cop.copState !== CopState.PATROL && cop.copState !== CopState.DOWNED) humans.push(cop);
    }
    for (const gator of this.alligators) {
      gator.update(dt, humans, rects);
      // LIVE stream trigger #3b: an alligator actually lunging for the
      // player/companion, not just basking nearby -- see
      // js/characters.js#Alligator.isChasing and js/livestream.js.
      if (gator.isChasing(this.active) || gator.isChasing(this.companion)) triggerLiveStream('chaos');
    }
  }

  // Every vehicle an on-foot character (player, companion, cop, pedestrian)
  // should collide with as a solid, rotated body -- see
  // utils.js#resolveCircleVsVehicles. Excludes nothing itself; whichever
  // vehicle a specific character is seated in or actively boarding/exiting
  // is skipped by that caller instead (its own `exclude` argument).
  collectVehicleObstacles() {
    const all = [...this.vehicles, ...this.boats, ...this.traffic, ...this.cruisers];
    if (this.roadblock) all.push(...this.roadblock.cruisers);
    return all;
  }

  // Vehicles that carry their own hp/burning/explosion state (see
  // Vehicle#updateDamageState in vehicles.js) -- story cars, civilian
  // traffic, boats, and (while one's up) live roadblock cruisers. The
  // patrol PoliceCruiser pool (this.cruisers) still smokes/burns/explodes
  // on the same thresholds/timing (see PoliceCruiser#updateDamageState,
  // ticked separately in #updateCruisers), but isn't included here --
  // going down disables it for a recall-as-reinforcement instead of
  // leaving a lingering wreck, so it needs its own bounded-pool handling.
  collectDamageableVehicles() {
    const all = [...this.vehicles, ...this.traffic, ...this.boats];
    if (this.roadblock) all.push(...this.roadblock.cruisers);
    return all;
  }

  // Flat list of everything a traffic car should brake for: other traffic
  // (moving, stopped, or angled mid-turn), the story vehicles (including
  // the player's own, and any other parked car), the patrol VCPD cruiser
  // pool, VCPD foot patrols, every pedestrian, and either character on
  // foot. Used for the forward-braking cone in TrafficCar#driveAI, so
  // leaving any live vehicle pool out of this list is what lets traffic
  // sail straight through it instead of braking -- this used to omit
  // `this.cruisers` (only a live Roadblock's own cruisers were included),
  // so ordinary patrol cars went completely unnoticed by civilian traffic.
  collectTrafficObstacles() {
    const obstacles = [...this.vehicles, ...this.traffic, ...this.cruisers, ...this.cops, ...this.pedestrians];
    if (this.roadblock) obstacles.push(...this.roadblock.cruisers, ...this.roadblock.barricades);
    for (const c of this.characters) {
      if (!c.inVehicle) obstacles.push({ x: c.x, y: c.y, radius: CHAR_RADIUS });
    }
    return obstacles;
  }

  // Live point every VCPD unit chases/detects against: the active
  // character's feet, or their vehicle's position while they're driving.
  playerTrackPoint() {
    return this.active.inVehicle
      ? { x: this.active.inVehicle.x, y: this.active.inVehicle.y }
      : { x: this.active.x, y: this.active.y };
  }

  // Cruisers are AI-only in Phase 3A (not in the hijack/board search list),
  // so there's no "player is driving this one" case to special-case here.
  updateCruisers(dt, obstacles, trafficPeers, rects) {
    const playerPos = this.playerTrackPoint();
    const detect = CRUISER_DETECT_RADIUS[this.wantedStars] || 0;
    for (const cruiser of this.cruisers) {
      // Progressive smoke/burn-down tick -- same "just detonated" signal
      // as #updateVehicleDamageStates gives an ordinary vehicle, just
      // sourced from the cruiser's own disable-not-wreck takeDamage.
      if (cruiser.updateDamageState(dt)) {
        this.triggerVehicleExplosion(cruiser);
        // Pulls any already-dismounted crew out of the cops pool right now,
        // before the cruiser's own disabledTimer eventually recalls it
        // elsewhere as a fresh reinforcement -- otherwise those officers
        // would linger on indefinitely, no longer tied to any cruiser.
        this.reboardCruiserCrew(cruiser);
      }
      cruiser.updateCruiser(dt, obstacles, trafficPeers, rects, playerPos, detect, this.wantedStars);
      this.updateCruiserCrew(cruiser, playerPos);
    }
  }

  // Dismounts 1-2 officers once a cruiser has braked to a stop at
  // engagement range (see PoliceCruiser#updateCruiser), and reboards them
  // (removing them from the cops pool and freeing the cruiser to patrol/
  // pursue again) once the player's run far enough off or the Wanted Level
  // itself has cleared.
  updateCruiserCrew(cruiser, playerPos) {
    if (cruiser.crewDeployed) {
      const d = dist(cruiser.x, cruiser.y, playerPos.x, playerPos.y);
      if (d > CRUISER_REBOARD_DIST || this.wantedStars <= 0) this.reboardCruiserCrew(cruiser);
      return;
    }
    if (cruiser.cruiserState === CruiserState.PARKED && cruiser.dismounted && Math.abs(cruiser.speed) < 8) {
      this.deployCruiserCrew(cruiser);
    }
  }

  // Spawns 1 (routine stop) or 2 (2+ stars -- driver + partner) VCPDCop
  // instances onto walkable street offsets beside the cruiser's left/right
  // doors, already committed to an active on-foot chase of the player --
  // pushed into the same bounded `this.cops` pool a 4-Star Roadblock's own
  // officers use (see #spawnRoadblock), so they fight exactly like any
  // other foot cop (weapon tier, combat AI, takeDamage/downed/revive) with
  // no extra plumbing needed.
  deployCruiserCrew(cruiser) {
    const count = this.wantedStars >= CRUISER_SIREN_MIN_STARS ? CRUISER_CREW_MAX : CRUISER_CREW_MIN;
    const sides = count >= 2 ? [-1, 1] : [Math.random() < 0.5 ? -1 : 1];
    const playerPos = this.playerTrackPoint();
    const rightX = -Math.sin(cruiser.angle);
    const rightY = Math.cos(cruiser.angle);
    const lateral = cruiser.def.width / 2 + CRUISER_DOOR_OFFSET;

    const officers = [];
    for (const side of sides) {
      const ox = cruiser.x + rightX * lateral * side;
      const oy = cruiser.y + rightY * lateral * side;
      const officer = new VCPDCop(ox, oy, { type: 'box', minX: 0, maxX: CITY_WIDTH, minY: 0, maxY: CITY_HEIGHT });
      officer.isCruiserCrew = true;
      officer.homeCruiser = cruiser;
      officer.copState = CopState.CHASE;
      const dx = playerPos.x - ox;
      const dy = playerPos.y - oy;
      const len = Math.hypot(dx, dy) || 1;
      officer.facing = { x: dx / len, y: dy / len };
      officers.push(officer);
      this.cops.push(officer);
    }

    cruiser.deployedOfficers = officers;
    cruiser.crewDeployed = true;
    playDoor();
  }

  // Pulls this cruiser's deployed officers back out of the cops pool (a
  // simple, arcade-appropriate "hopped back in" abstraction -- no walk-back
  // animation) and frees the cruiser itself to resume patrol/pursuit.
  reboardCruiserCrew(cruiser) {
    if (!cruiser.crewDeployed) return;
    for (const officer of cruiser.deployedOfficers) {
      const idx = this.cops.indexOf(officer);
      if (idx !== -1) this.cops.splice(idx, 1);
    }
    cruiser.deployedOfficers = [];
    cruiser.crewDeployed = false;
    cruiser.dismounted = false;
    if (cruiser.cruiserState !== CruiserState.DISABLED) {
      cruiser.cruiserState = CruiserState.PATROL;
      cruiser.syncToPath(true);
    }
  }

  updateCops(dt, rects, piers, vehicles = []) {
    const playerPos = this.playerTrackPoint();
    const playerOnFoot = !this.active.inVehicle;
    const detect = COP_DETECT_RADIUS[this.wantedStars] || 0;
    for (const cop of this.cops) {
      // A cruiser's dismounted crew stays committed to the chase out to
      // CRUISER_REBOARD_DIST (well past any star level's own COP_DETECT_
      // RADIUS) instead of reverting to PATROL the moment the player drifts
      // past the ordinary foot-cop detection range -- Game#updateCruiserCrew
      // is what actually reboards them once they're truly out of it.
      const copDetect = cop.isCruiserCrew ? CRUISER_REBOARD_DIST : detect;
      cop.updatePatrolOrChase(dt, rects, piers, playerPos, copDetect, playerOnFoot, this.wantedStars, vehicles);
    }
  }

  // ---------------------------------------------------------------------
  // Solid vehicle-vs-vehicle collisions
  // ---------------------------------------------------------------------

  // Every pair of land vehicles (the player's own car, parked story
  // vehicles, civilian traffic, and VCPD cruisers) and, separately, every
  // pair of boats, gets a full OBB-vs-OBB SAT test each physics step (see
  // #resolveVehiclePair) so nobody can drive through another vehicle's
  // body. Run after every vehicle pool's own per-frame movement (including
  // cruiser pursuit/patrol), same slot the old separateTrafficCars calls
  // used to occupy.
  updateVehicleCollisions() {
    const land = [...this.vehicles, ...this.traffic, ...this.cruisers];
    for (let i = 0; i < land.length; i++) {
      for (let j = i + 1; j < land.length; j++) this.resolveVehiclePair(land[i], land[j]);
    }
    for (let i = 0; i < this.boats.length; i++) {
      for (let j = i + 1; j < this.boats.length; j++) this.resolveVehiclePair(this.boats[i], this.boats[j]);
    }
  }

  // One pair's full collision response: a cheap radius broad-phase, then
  // (if that passes) the real OBB-vs-OBB SAT test. On overlap: push both
  // bodies apart along the minimum-penetration axis (split by relative
  // mass -- a van barely budges a sedan it clips), a quick momentum-transfer
  // bounce kick along that same axis, and a flat speed scrub for both so a
  // collision actually costs momentum instead of either car sailing through
  // unaffected. A genuinely high-speed hit additionally damages both bodies,
  // sparks at the contact point, and a collision thud -- gated by its own
  // per-vehicle cooldown so two cars staying pressed together doesn't spam
  // the hit every single frame.
  resolveVehiclePair(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const maxReach = a.radius + b.radius;
    if (dx * dx + dy * dy > maxReach * maxReach) return;

    const hit = obbMTV(
      { x: a.x, y: a.y, angle: a.angle, hw: a.def.length / 2, hh: a.def.width / 2 },
      { x: b.x, y: b.y, angle: b.angle, hw: b.def.length / 2, hh: b.def.width / 2 },
    );
    if (!hit) return;

    const massA = a.def.length * a.def.width;
    const massB = b.def.length * b.def.width;
    const shareA = massB / (massA + massB);
    const shareB = massA / (massA + massB);

    // A little extra slop beyond the exact MTV depth so two OBBs that were
    // only just touching don't land back inside each other's hitbox next
    // frame and immediately re-trigger a fresh collision response.
    const pushDepth = hit.depth + VEHICLE_COLLISION_SEPARATION_SLOP;
    a.x -= hit.nx * pushDepth * shareA;
    a.y -= hit.ny * pushDepth * shareA;
    b.x += hit.nx * pushDepth * shareB;
    b.y += hit.ny * pushDepth * shareB;

    // Only a vehicle actively driving INTO the other counts as a real hit --
    // two cars separating, or just grazing past each other parallel to the
    // contact normal, still get pushed apart above but shouldn't bounce,
    // lose speed, spark, or take damage every frame they happen to overlap.
    const closingSpeed = (a.vx - b.vx) * hit.nx + (a.vy - b.vy) * hit.ny;
    if (closingSpeed <= VEHICLE_COLLISION_CLOSING_SPEED_MIN) return;

    const bounce = Math.min(closingSpeed, 260) * VEHICLE_COLLISION_BOUNCE;
    a.vx -= hit.nx * bounce * shareA;
    a.vy -= hit.ny * bounce * shareA;
    b.vx += hit.nx * bounce * shareB;
    b.vy += hit.ny * bounce * shareB;

    const damp = 1 - Math.min(0.6, closingSpeed * VEHICLE_COLLISION_DAMP);
    a.speed *= damp;
    b.speed *= damp;

    if (closingSpeed <= VEHICLE_COLLISION_DAMAGE_THRESHOLD) return;
    const now = this.time;
    if (now - (a._lastCollisionTime ?? -999) < VEHICLE_COLLISION_FX_COOLDOWN
      || now - (b._lastCollisionTime ?? -999) < VEHICLE_COLLISION_FX_COOLDOWN) return;
    a._lastCollisionTime = now;
    b._lastCollisionTime = now;

    const dmg = (closingSpeed - VEHICLE_COLLISION_DAMAGE_THRESHOLD) * VEHICLE_COLLISION_DAMAGE_SCALE;
    a.takeDamage(dmg * shareB);
    b.takeDamage(dmg * shareA);

    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    this.spawnImpactSpark(cx, cy, '#ffe9a8');
    this.spawnImpactSpark(cx, cy, '#ff9a3c');
    playVehicleCollision();
  }

  // ---------------------------------------------------------------------
  // 4-Star VCPD Roadblocks
  // ---------------------------------------------------------------------

  // Spawns (at most) one roadblock ahead of a fast-moving land vehicle once
  // the Wanted Level hits 4 stars, advances/despawns the active one, and
  // resolves ramming physics against whatever the player is driving.
  updateRoadblocks(dt, activeVehicle, rects) {
    if (this.roadblockCooldown > 0) this.roadblockCooldown -= dt;

    if (this.roadblock) {
      this.updateActiveRoadblock(dt, activeVehicle, rects);
      return;
    }

    if (this.roadblockCooldown > 0) return;
    if (this.wantedStars < ROADBLOCK_MIN_WANTED_STARS) return;
    if (!activeVehicle || activeVehicle.domain === 'water') return;
    if (Math.abs(activeVehicle.speed) < ROADBLOCK_TRIGGER_MIN_SPEED) return;

    this.spawnRoadblock(activeVehicle);
  }

  spawnRoadblock(vehicle) {
    const spot = this.map.findRoadblockSpawn(vehicle, ROADBLOCK_LOOKAHEAD_MIN, ROADBLOCK_LOOKAHEAD_MAX);
    if (!spot) return;
    const { x: cx, y: cy, dirX, dirY } = spot;

    // Road-direction axis (the heading the roadblock blocks across) and its
    // perpendicular (the axis cruisers/barricades are spread along, side to
    // side across the lanes).
    const perpX = -dirY;
    const perpY = dirX;

    const policeCruiserDef = VEHICLE_TYPES.find((t) => t.id === 'policeCruiser');
    const cruisers = [];
    for (let i = 0; i < ROADBLOCK_CRUISER_COUNT; i++) {
      const side = i === 0 ? -1 : 1;
      const lateral = side * ROADBLOCK_CRUISER_LATERAL_OFFSET;
      const x = cx + perpX * lateral;
      const y = cy + perpY * lateral;
      const angle = Math.atan2(perpY, perpX) + side * ROADBLOCK_CRUISER_STAGGER_ANGLE;
      cruisers.push(new RoadblockCruiser(policeCruiserDef, x, y, angle));
    }

    const barricadeCount = Math.floor(randRange(ROADBLOCK_BARRICADE_COUNT_MIN, ROADBLOCK_BARRICADE_COUNT_MAX + 1));
    const barricadeSides = [-1, 1, 0];
    const barricades = [];
    for (let i = 0; i < barricadeCount; i++) {
      const side = barricadeSides[i];
      const lateral = side * (ROADBLOCK_CRUISER_LATERAL_OFFSET * 2 + ROADBLOCK_BARRICADE_LATERAL_OFFSET);
      const x = cx + perpX * lateral;
      const y = cy + perpY * lateral;
      barricades.push(new RoadblockBarricade(x, y, Math.atan2(perpY, perpX)));
    }

    const officerCount = Math.floor(randRange(ROADBLOCK_OFFICER_COUNT_MIN, ROADBLOCK_OFFICER_COUNT_MAX + 1));
    const officers = [];
    for (let i = 0; i < officerCount; i++) {
      const cruiser = cruisers[i % cruisers.length];
      const jitter = (i - (officerCount - 1) / 2) * 16;
      const ax = cruiser.x + dirX * ROADBLOCK_OFFICER_COVER_OFFSET + perpX * jitter;
      const ay = cruiser.y + dirY * ROADBLOCK_OFFICER_COVER_OFFSET + perpY * jitter;
      const officer = new RoadblockCop(ax, ay, ax, ay);
      officer.facing = { x: -dirX || 0.01, y: -dirY };
      officers.push(officer);
      this.cops.push(officer);
    }

    this.roadblock = { x: cx, y: cy, cruisers, barricades, officers };
    this.showToast('4-STAR ROADBLOCK AHEAD!');
  }

  updateActiveRoadblock(dt, activeVehicle, rects) {
    const rb = this.roadblock;
    for (const cruiser of rb.cruisers) cruiser.update(dt, rects);
    for (const barricade of rb.barricades) barricade.update(dt);
    separateTrafficCars(rb.cruisers);

    this.resolveRoadblockRamming(activeVehicle, rb);

    const playerPos = this.playerTrackPoint();
    const farAway = dist(playerPos.x, playerPos.y, rb.x, rb.y) > ROADBLOCK_DESPAWN_DIST;
    const starsDropped = this.wantedStars < ROADBLOCK_MIN_WANTED_STARS;
    if (farAway || starsDropped) this.despawnRoadblock();
  }

  // Ramming physics: a roadblock cruiser/barricade is a dynamic body (see
  // RoadblockCruiser/RoadblockBarricade in vehicles.js), so a hard hit
  // shoves + spins it aside with bright sparks and only minor player-
  // vehicle damage, instead of the dead stop a static building wall gives.
  resolveRoadblockRamming(activeVehicle, rb) {
    if (!activeVehicle || activeVehicle.domain === 'water') return;
    for (const body of [...rb.cruisers, ...rb.barricades]) {
      const d = dist(activeVehicle.x, activeVehicle.y, body.x, body.y);
      const minDist = activeVehicle.radius + body.radius;
      if (d >= minDist) continue;

      const nx = d > 0.0001 ? (body.x - activeVehicle.x) / d : 1;
      const ny = d > 0.0001 ? (body.y - activeVehicle.y) / d : 0;
      const overlap = minDist - d;
      activeVehicle.x -= nx * overlap * 0.3;
      activeVehicle.y -= ny * overlap * 0.3;
      body.x += nx * overlap * 0.7;
      body.y += ny * overlap * 0.7;

      const impactSpeed = Math.abs(activeVehicle.speed);
      body.applyRamImpulse(nx, ny, impactSpeed);

      const keep = 1 - ROADBLOCK_RAM_PLAYER_SPEED_LOSS;
      activeVehicle.speed *= keep;
      activeVehicle.vx *= keep;
      activeVehicle.vy *= keep;

      if (impactSpeed > CRASH_SPEED_THRESHOLD) {
        activeVehicle.takeDamage(impactSpeed * ROADBLOCK_RAM_PLAYER_DAMAGE_SCALE);
        if (typeof body.takeDamage === 'function') {
          body.takeDamage(impactSpeed * ROADBLOCK_RAM_CRUISER_DAMAGE_SCALE);
        }
      }

      for (let i = 0; i < ROADBLOCK_SPARK_COUNT; i++) {
        this.spawnImpactSpark(
          activeVehicle.x + nx * activeVehicle.radius + (Math.random() - 0.5) * 6,
          activeVehicle.y + ny * activeVehicle.radius + (Math.random() - 0.5) * 6,
          '#fff6c8'
        );
      }
    }
  }

  despawnRoadblock() {
    if (!this.roadblock) return;
    for (const officer of this.roadblock.officers) {
      const idx = this.cops.indexOf(officer);
      if (idx !== -1) this.cops.splice(idx, 1);
    }
    this.roadblock = null;
    this.roadblockCooldown = ROADBLOCK_COOLDOWN;
  }

  // ---------------------------------------------------------------------
  // Vehicle damage, burning warning & 8-bit explosions
  // ---------------------------------------------------------------------

  // Ticks every damageable vehicle's burning/exploding state (see
  // Vehicle#updateDamageState) once per frame, after this frame's own
  // movement -- the instant one crosses from "burning" to "exploded" this
  // returns true, so the fireball/blast damage/camera shake fire exactly
  // once, not every frame the wreck sits there afterward.
  updateVehicleDamageStates(dt) {
    for (const v of this.collectDamageableVehicles()) {
      if (v.updateDamageState(dt)) this.triggerVehicleExplosion(v);
    }
  }

  // Full 8-bit explosion: multi-ring fireball flash + flying pixel debris,
  // a subtle camera shake, a Wanted Star if anyone was around to witness
  // it, and area blast damage -- to nearby cops/pedestrians, to the player
  // (whether still inside or just standing close by), and to any other
  // nearby vehicle (which can itself chain-react into a fresh explosion the
  // very next time #updateVehicleDamageStates ticks it).
  triggerVehicleExplosion(v) {
    this.ejectVehicleOccupants(v);
    this.spawnExplosionFX(v.x, v.y);
    this.camera.shake(VEHICLE_EXPLOSION_SHAKE_MAG, VEHICLE_EXPLOSION_SHAKE_TIME);
    playExplosion();
    this.maybeTriggerExplosionLiveStream(v);

    const radius = VEHICLE_EXPLOSION_RADIUS;
    const falloff = (d) => VEHICLE_EXPLOSION_DAMAGE * (1 - clamp(d / radius, 0, 1));

    for (const cop of this.cops) {
      if (cop.copState === CopState.DOWNED) continue;
      const d = dist(cop.x, cop.y, v.x, v.y);
      if (d > radius) continue;
      const justDowned = cop.takeDamage(falloff(d));
      this.spawnBloodBurst(cop.x, cop.y);
      if (justDowned) this.spawnBloodSplatter(cop.x, cop.y);
    }
    for (const ped of this.pedestrians) {
      const d = dist(ped.x, ped.y, v.x, v.y);
      if (d > radius) continue;
      const wasAlive = ped.hp > 0;
      ped.takeDamage(falloff(d) * 0.5);
      ped.panic(v.x, v.y, true);
      this.spawnBloodBurst(ped.x, ped.y);
      if (wasAlive && ped.hp <= 0) {
        this.spawnBloodSplatter(ped.x, ped.y);
        ped.ttl = PED_DEFEATED_FADE_TIME;
      }
    }
    for (const other of this.collectDamageableVehicles()) {
      if (other === v || other.exploded) continue;
      const d = dist(other.x, other.y, v.x, v.y);
      if (d <= radius) other.takeDamage(falloff(d));
    }
    for (const c of this.characters) {
      // #ejectVehicleOccupants already bailed anyone out of v and onto foot
      // just beside it, so this is always a plain distance check now --
      // close enough to still eat most of the blast.
      const d = dist(c.x, c.y, v.x, v.y);
      if (d > radius) continue;
      c.takeDamage(falloff(d));
      if (c === this.active && c.hp <= 0) this.triggerWasted();
    }

    if (this.hasWitnessNear(v.x, v.y, SHOOT_WITNESS_RADIUS)) this.addWantedStars(1);
  }

  // LIVE stream trigger #1: a VCPD cruiser going up always counts, and so
  // does any other vehicle detonating close enough to the player or a cop to
  // plausibly be caught on someone's phone -- see js/livestream.js and
  // js/vehicles.js#isPoliceCruiser.
  maybeTriggerExplosionLiveStream(v) {
    if (isPoliceCruiser(v)) {
      triggerLiveStream('cruiser');
      return;
    }
    const playerPos = this.playerTrackPoint();
    if (dist(playerPos.x, playerPos.y, v.x, v.y) <= LIVESTREAM_EXPLOSION_RADIUS) {
      triggerLiveStream('cruiser');
      return;
    }
    for (const cop of this.cops) {
      if (dist(cop.x, cop.y, v.x, v.y) <= LIVESTREAM_EXPLOSION_RADIUS) {
        triggerLiveStream('cruiser');
        return;
      }
    }
  }

  // Force-ejects whoever's still seated in v (the player, the companion, or
  // any other NPC driver/passenger) the exact frame it blows, cancels
  // anyone mid-walk toward boarding it, and closes out the Key Cloner
  // hacking mini-game if it was open for this vehicle -- a charred wreck
  // can't keep driving, hold anyone inside, or finish being boarded/hacked.
  // Runs before the blast-damage pass above, so whoever bails still eats
  // the explosion from right beside the wreck instead of escaping it for free.
  ejectVehicleOccupants(v) {
    if (this.active.inVehicle === v) exitVehicleRadio();
    const onWater = v.domain === 'water';
    const landing = onWater ? this.findNearestShorePoint(v.x, v.y) : null;
    const side = onWater ? 0 : -Math.sin(v.angle);
    const sideY = onWater ? 0 : Math.cos(v.angle);

    for (const seat of ['driver', 'passenger']) {
      const occupant = v[seat];
      if (!occupant) continue;
      const sign = seat === 'driver' ? -1 : 1;
      if (onWater) {
        const offX = landing.onPier ? 14 : 0;
        const offY = landing.onPier ? 0 : 14;
        occupant.x = landing.x + offX * sign;
        occupant.y = landing.y + offY * sign;
      } else {
        const seatPos = v.getSeatWorldPos(seat);
        occupant.x = seatPos.x + side * 20 * sign;
        occupant.y = seatPos.y + sideY * 20 * sign;
      }
      occupant.inVehicle = null;
      occupant.seat = null;
      v[seat] = null;
    }

    for (const c of this.characters) {
      if (c.vehicleTarget === v) c.cancelBoardingApproach();
    }

    if (this.minigameVehicle === v && this.state === SceneState.KEY_CLONER) {
      this.minigame.detach();
      this.minigame = null;
      this.minigameVehicle = null;
      this.state = SceneState.PLAYING;
    }
  }

  spawnExplosionFX(x, y) {
    this.effects.push({ type: 'explosion', x, y, life: VEHICLE_EXPLOSION_FX_TIME, maxLife: VEHICLE_EXPLOSION_FX_TIME });
    for (let i = 0; i < VEHICLE_EXPLOSION_DEBRIS_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = randRange(60, 220);
      const life = randRange(0.5, 0.9);
      this.effects.push({
        type: 'debris', x, y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        rot: Math.random() * Math.PI * 2, spin: randRange(-8, 8),
        life, maxLife: life,
        color: randChoice(['#2a2a33', '#6b7078', '#ff8a1e', '#3d3d46']),
      });
    }
  }

  // True once (x, y) sits more than VEHICLE_WRECK_DESPAWN_MARGIN past the
  // camera's own viewport on every side -- used to only clean up a wreck
  // once the player genuinely can't see it happen.
  isOffScreen(x, y, margin = VEHICLE_WRECK_DESPAWN_MARGIN) {
    const halfW = CANVAS_WIDTH / 2 + margin;
    const halfH = CANVAS_HEIGHT / 2 + margin;
    return x < this.camera.x - halfW || x > this.camera.x + halfW
      || y < this.camera.y - halfH || y > this.camera.y + halfH;
  }

  // A charred, off-screen wreck "safely despawns": a fixed story vehicle
  // resets back to its original spawn point/heading (there's no recycling
  // pool for just 8 fixed cars), a civilian traffic car recycles exactly
  // like any other far-off car. Either way, only once nobody's still
  // driving it.
  cleanupWrecks() {
    for (const v of this.vehicles) {
      if (v.exploded && !v.driver && this.isOffScreen(v.x, v.y)) this.respawnStoryVehicle(v);
    }
    for (const car of this.traffic) {
      if (car.exploded && !car.driver && this.isOffScreen(car.x, car.y)) {
        respawnTrafficCar(car, this.active.inVehicle || this.active);
      }
    }
  }

  respawnStoryVehicle(v) {
    if (!v.spawn) return;
    v.x = v.spawn.x;
    v.y = v.spawn.y;
    v.angle = v.spawn.angle;
    v.speed = 0;
    v.vx = 0;
    v.vy = 0;
    v.angularVelocity = 0;
    v.hp = v.maxHp;
    v.smoking = false;
    v.burning = false;
    v.burnTimer = 0;
    v.exploded = false;
    v.wreckTimer = 0;
  }

  // ---------------------------------------------------------------------
  // Ground pickups -- currently just the SMG ammo clip a downed VCPD
  // officer drops (see #applyCopHit).
  // ---------------------------------------------------------------------

  spawnAmmoPickup(x, y) {
    this.pickups.push({ type: 'smgAmmo', x, y, amount: PICKUP_SMG_AMMO_AMOUNT, bobPhase: Math.random() * Math.PI * 2 });
  }

  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.bobPhase += dt * 3;
      for (const c of this.characters) {
        if (c.inVehicle) continue;
        if (dist(c.x, c.y, p.x, p.y) > PICKUP_RADIUS + CHAR_RADIUS) continue;
        c.ammo.smg = (c.ammo.smg ?? 0) + p.amount;
        this.pickups.splice(i, 1);
        playPickup();
        if (c === this.active) this.showToast(`+${p.amount} SMG AMMO`);
        break;
      }
    }
  }

  drawPickups(ctx) {
    for (const p of this.pickups) {
      const bob = Math.sin(p.bobPhase) * 3;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      drawGlow(ctx, 0, 0, 24, 'rgba(255,204,0,0.35)');
      ctx.fillStyle = '#2a2a33';
      ctx.fillRect(-7, -5, 14, 10);
      ctx.fillStyle = '#ffcc00';
      ctx.fillRect(-7, -5, 14, 3);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-7, -5, 14, 10);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------
  // Retro 8-bit blood VFX -- a brief particle burst (this.effects, like any
  // other timed fx) on every hit, plus a persistent ground-layer splatter
  // decal (this.bloodSplatters, drawn beneath every character/vehicle) on
  // a knockdown or defeat. Shared by VCPD officers and pedestrians alike.
  // ---------------------------------------------------------------------

  // 6-10 crisp 2x2/3x3px dark-red/crimson squares that scatter briefly and
  // settle -- see the 'blood' branch of #updateEffects/#drawEffects for
  // the actual scatter-then-settle motion and rendering.
  spawnBloodBurst(x, y) {
    const count = Math.floor(randRange(BLOOD_BURST_MIN, BLOOD_BURST_MAX + 1));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = randRange(30, 110);
      const life = randRange(BLOOD_PARTICLE_LIFE_MIN, BLOOD_PARTICLE_LIFE_MAX);
      this.effects.push({
        type: 'blood',
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: Math.random() < 0.5 ? 2 : 3,
        color: randChoice(BLOOD_COLORS),
        life, maxLife: life,
      });
    }
  }

  // A compact pixel blood puddle on the ground layer -- capped at
  // BLOOD_SPLATTER_MAX, oldest recycled first, so a long fight's splatters
  // never grow unbounded. The pixel pattern itself is seeded once here
  // (not regenerated per frame) to keep #drawBloodSplatters cheap.
  spawnBloodSplatter(x, y) {
    if (this.bloodSplatters.length >= BLOOD_SPLATTER_MAX) this.bloodSplatters.shift();
    const pixels = [];
    const count = 7 + ((Math.random() * 5) | 0);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 7;
      pixels.push({
        dx: Math.cos(a) * r,
        dy: Math.sin(a) * r * 0.6, // squashed slightly for a top-down puddle read
        size: Math.random() < 0.6 ? 2 : 3,
        color: randChoice(BLOOD_COLORS),
      });
    }
    this.bloodSplatters.push({ x, y, pixels, life: BLOOD_SPLATTER_LIFETIME, maxLife: BLOOD_SPLATTER_LIFETIME });
  }

  updateBloodSplatters(dt) {
    for (let i = this.bloodSplatters.length - 1; i >= 0; i--) {
      const s = this.bloodSplatters[i];
      s.life -= dt;
      if (s.life <= 0) this.bloodSplatters.splice(i, 1);
    }
  }

  // Ground layer -- called right after the map, before pickups/entities,
  // so every splatter sits cleanly beneath sprites and vehicle hulls.
  drawBloodSplatters(ctx) {
    for (const s of this.bloodSplatters) {
      const alpha = s.life > BLOOD_SPLATTER_FADE_TIME ? 1 : clamp(s.life / BLOOD_SPLATTER_FADE_TIME, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const p of s.pixels) {
        ctx.fillStyle = p.color;
        ctx.fillRect(s.x + p.dx - p.size / 2, s.y + p.dy - p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }
  }

  // Bullet-vs-pedestrian feedback: a brief knockback + sprite flash and a
  // blood burst on every hit, same as a cop (#applyCopHit); the instant
  // this shot brings them down (hp crosses to <= 0), leave a ground
  // splatter and age them out of the world shortly after -- pedestrians
  // have no VCPDCop-style knocked/downed sprite state to fall back on.
  applyPedestrianHit(ped, b) {
    const dirLen = Math.hypot(b.vx, b.vy) || 1;
    const wasAlive = ped.hp > 0;
    ped.takeDamage(b.damage);
    ped.applyHitFeedback(b.vx / dirLen, b.vy / dirLen);
    playHit();
    this.spawnImpactSpark(b.x, b.y, '#ff5050');
    this.spawnBloodBurst(b.x, b.y);
    if (wasAlive && ped.hp <= 0) {
      this.spawnBloodSplatter(ped.x, ped.y);
      ped.panic(b.x, b.y, true);
      ped.ttl = PED_DEFEATED_FADE_TIME;
    }
  }

  // A fast-moving vehicle knocking down a VCPD officer: same blood-VFX
  // treatment as the (pre-existing) pedestrian hit-and-run check in
  // #checkPedestrianThreats, plus the usual cop-hit Wanted Level floor
  // when it's the player's own vehicle doing the hitting. Purely cosmetic/
  // crime-escalation feedback -- doesn't touch the officer's hp or AI
  // state, unlike a bullet.
  checkCopVehicleThreats() {
    const threats = this.collectVehicleThreats();
    const playerVehicle = this.active.inVehicle;
    for (const cop of this.cops) {
      if (cop.copState === CopState.DOWNED) continue;
      if (this.time - (cop._lastVehicleHitTime ?? -999) < COP_VEHICLE_HIT_COOLDOWN) continue;
      for (const v of threats) {
        const d = dist(cop.x, cop.y, v.x, v.y);
        if (d >= PED_RADIUS + v.radius || Math.abs(v.speed) <= PED_BUMP_SPEED) continue;
        cop._lastVehicleHitTime = this.time;
        const nx = d > 0.0001 ? (cop.x - v.x) / d : 1;
        const ny = d > 0.0001 ? (cop.y - v.y) / d : 0;
        cop.applyHitFeedback(nx, ny);
        playHit();
        this.spawnBloodBurst(cop.x, cop.y);
        this.spawnBloodSplatter(cop.x, cop.y);
        if (v === playerVehicle) this.ensureMinWantedStars(COP_HIT_MIN_STARS);
        break;
      }
    }
  }

  // ---------------------------------------------------------------------
  // Phase 3B -- weapons, aiming, shooting, bullets, companion drive-by
  // ---------------------------------------------------------------------

  updateWeaponSwitching(active) {
    const before = active.weapon;
    if (this.input.wasPressed('Digit1')) active.setWeapon('unarmed');
    if (this.input.wasPressed('Digit2')) active.setWeapon('pistol');
    if (this.input.wasPressed('Digit3')) active.setWeapon('smg');
    if (this.input.wasPressed('Digit4')) active.setWeapon('shotgun');
    if (this.input.wasPressed('Tab')) active.cycleWeapon();
    if (active.weapon !== before) playClick(540);
  }

  // Tracks the mouse cursor in world space every frame (for the crosshair),
  // but only overrides the active character's sprite/aim facing toward it
  // while Left Click is actively held (refreshing aimOverrideTimer every
  // such frame) or for the brief AIM_OVERRIDE_HOLD_TIME grace window right
  // after -- otherwise aimFacing stays null and pickSpriteFrame/movement
  // both fall back to `facing`, which updateOnFoot keeps pointed the way
  // the character is actually walking/sprinting. Without this gate, simply
  // having a weapon equipped would lock the sprite facing the cursor
  // permanently, including while walking in a totally different direction
  // -- the "moonwalking" bug. Keyboard-triggered shots always fire along
  // movement-facing regardless, see updatePlayerFire.
  updatePlayerAim(active) {
    this.mouseWorld = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
    if (active.weapon === 'unarmed') {
      active.aimFacing = null;
      return;
    }
    if (this.input.mouseDown) active.aimOverrideTimer = AIM_OVERRIDE_HOLD_TIME;
    if (active.aimOverrideTimer > 0) {
      const dx = this.mouseWorld.x - active.x;
      const dy = this.mouseWorld.y - active.y;
      const len = Math.hypot(dx, dy) || 1;
      active.aimFacing = { x: dx / len, y: dy / len };
    } else {
      active.aimFacing = null;
    }
  }

  // Left Click (mouse-aimed) or Space/F (fires along the character's
  // current facing direction instead) -- `auto` weapons (the SMG) keep
  // firing for as long as the trigger stays down, others are one shot per
  // press. Firing near a cop/pedestrian draws a Wanted star.
  updatePlayerFire(active) {
    if (active.weapon === 'unarmed') return;
    const w = active.weaponDef;
    const mouseTriggered = w.auto ? this.input.mouseDown : this.input.mouseJustPressed;
    const keyTriggered = w.auto
      ? (this.input.isDown('Space') || this.input.isDown('KeyF'))
      : (this.input.wasPressed('Space') || this.input.wasPressed('KeyF'));
    if (!mouseTriggered && !keyTriggered) return;
    if (!active.canFire()) return;

    const angle = mouseTriggered
      ? Math.atan2(this.mouseWorld.y - active.y, this.mouseWorld.x - active.x)
      : Math.atan2(active.facing.y, active.facing.x);

    if (active.weapon === 'shotgun') this.spawnShotgunBlast(active, angle);
    else this.spawnBullet(active, angle, active.weapon, false);
    active.consumeShot();
    this.spawnMuzzleFlash(active, angle);
    if (this.hasWitnessNear(active.x, active.y, SHOOT_WITNESS_RADIUS)) this.addWantedStars(1);
  }

  // One trigger pull, `pellets` short-range bullets fanned across
  // `spreadCone` radians -- a single shell's worth of ammo (consumeShot
  // still only burns one round), each pellet its own hit-check.
  spawnShotgunBlast(shooter, angle) {
    const w = WEAPONS.shotgun;
    const muzzleDist = 14;
    playShotgun();
    for (let i = 0; i < w.pellets; i++) {
      const t = w.pellets === 1 ? 0 : i / (w.pellets - 1) - 0.5;
      const pelletAngle = angle + t * w.spreadCone + (Math.random() - 0.5) * 0.05;
      this.bullets.push({
        x: shooter.x + Math.cos(angle) * muzzleDist,
        y: shooter.y + Math.sin(angle) * muzzleDist,
        vx: Math.cos(pelletAngle) * w.bulletSpeed,
        vy: Math.sin(pelletAngle) * w.bulletSpeed,
        life: SHOTGUN_PELLET_LIFETIME,
        damage: w.damage * (shooter.combatMultiplier || 1),
        isEnemy: false,
        weaponId: 'shotgun',
        sourceVehicle: shooter.inVehicle || null,
      });
    }
  }

  // Passenger-seat drive-by: while wanted and seated on the passenger side
  // of whatever the player's driving (land or water), the AI companion
  // auto-aims at the nearest pursuing cop/cruiser within range and fires --
  // using whatever weapon they've got equipped, defaulting to the Pistol
  // if they're currently unarmed so the drive-by always has teeth.
  updateCompanionDriveBy(companion) {
    if (companion.weapon === 'unarmed') companion.setWeapon('pistol');

    const range = DRIVE_BY_RANGE;
    let bestDist = range;
    let target = null;
    for (const cop of this.cops) {
      if (cop.copState === CopState.DOWNED) continue;
      const d = dist(companion.x, companion.y, cop.x, cop.y);
      if (d < bestDist) { bestDist = d; target = cop; }
    }
    for (const cruiser of this.cruisers) {
      if (cruiser.cruiserState !== CruiserState.PURSUIT && cruiser.cruiserState !== CruiserState.PARKED) continue;
      const d = dist(companion.x, companion.y, cruiser.x, cruiser.y);
      if (d < bestDist) { bestDist = d; target = cruiser; }
    }
    if (!target) return;

    const angle = Math.atan2(target.y - companion.y, target.x - companion.x);
    const len = Math.hypot(target.x - companion.x, target.y - companion.y) || 1;
    companion.aimFacing = { x: (target.x - companion.x) / len, y: (target.y - companion.y) / len };
    companion.facing = companion.aimFacing;

    if (companion.canFire()) {
      this.spawnBullet(companion, angle, companion.weapon, false);
      companion.consumeShot();
      this.spawnMuzzleFlash(companion, angle);
      // LIVE stream trigger #3a: a drive-by shootout in progress -- see
      // js/livestream.js.
      triggerLiveStream('chaos');
    }
  }

  // VCPD return fire: Pistol-armed officers (2-3 stars) take single
  // well-spaced shots; SMG-armed officers (4-5 stars) dump rapid
  // SMG_BURST_COUNT-round bursts, then pause, via the cop's own
  // burstRemaining counter.
  updateCopCombatFire() {
    const playerPos = this.playerTrackPoint();
    for (const cop of this.cops) {
      if (cop.copState !== CopState.COMBAT) continue;
      const angle = Math.atan2(playerPos.y - cop.y, playerPos.x - cop.x);

      if (cop.weapon === 'smg') {
        if (cop.fireCooldown > 0) continue;
        if (cop.burstRemaining <= 0) cop.burstRemaining = SMG_BURST_COUNT;
        this.spawnBullet(cop, angle, 'smg', true);
        cop.consumeShot();
        this.spawnMuzzleFlash(cop, angle);
        cop.burstRemaining -= 1;
        if (cop.burstRemaining <= 0) cop.fireCooldown += SMG_BURST_PAUSE;
      } else if (cop.weapon === 'pistol' && cop.canFire()) {
        this.spawnBullet(cop, angle, 'pistol', true);
        cop.consumeShot();
        this.spawnMuzzleFlash(cop, angle);
      }
    }
  }

  spawnBullet(shooter, angle, weaponId, isEnemy) {
    const w = WEAPONS[weaponId];
    if (weaponId === 'smg') playSmg();
    else if (weaponId === 'pistol') playPistol();
    const a = angle + (Math.random() - 0.5) * (w.spread || 0);
    const speed = w.bulletSpeed || BULLET_SPEED_DEFAULT;
    const muzzleDist = 14;
    this.bullets.push({
      x: shooter.x + Math.cos(angle) * muzzleDist,
      y: shooter.y + Math.sin(angle) * muzzleDist,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: BULLET_LIFETIME,
      damage: w.damage * (shooter.combatMultiplier || 1),
      isEnemy: !!isEnemy,
      weaponId,
      // The one vehicle this shot should never hit -- whatever the shooter
      // is currently riding in (only ever set for the companion's drive-by
      // fire; the player can't fire while driving). Lets a swept vehicle-
      // hit check below skip it without the shot grazing its own ride.
      sourceVehicle: shooter.inVehicle || null,
    });
  }

  spawnMuzzleFlash(shooter, angle) {
    this.effects.push({
      type: 'flash',
      x: shooter.x + Math.cos(angle) * 14,
      y: shooter.y + Math.sin(angle) * 14,
      angle,
      life: 0.06,
      maxLife: 0.06,
    });
  }

  spawnImpactSpark(x, y, color) {
    this.effects.push({ type: 'spark', x, y, color, angle: Math.random() * Math.PI * 2, life: IMPACT_SPARK_LIFETIME, maxLife: IMPACT_SPARK_LIFETIME });
  }

  // Bright yellow/orange metallic shower for a bullet landing on sheet
  // metal -- two overlapping radiating-line sparks in slightly different
  // tones read as a fuller "hit" than one flat-colored burst.
  spawnVehicleHitSparks(x, y) {
    playArmorHit();
    this.spawnImpactSpark(x, y, '#ffcc00');
    this.spawnImpactSpark(x, y, '#ff8a1e');
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.type === 'debris') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const drag = Math.max(0, 1 - dt * 2);
        e.vx *= drag;
        e.vy *= drag;
        e.rot += e.spin * dt;
      } else if (e.type === 'blood') {
        // Scatters briefly, then settles -- a much snappier drag than
        // debris so the burst doesn't fly far before coming to rest.
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const drag = Math.max(0, 1 - dt * BLOOD_PARTICLE_DRAG);
        e.vx *= drag;
        e.vy *= drag;
      }
      if (e.life <= 0) this.effects.splice(i, 1);
    }
  }

  // Advances every live bullet and resolves the first thing each one hits
  // this frame (a building, then whichever side it's not on) -- a swept
  // segment test from its pre-move to post-move position against every
  // character/vehicle candidate, so a fast round (SMG, Pistol) can never
  // tunnel clean through a small hitbox between two frames' point-samples.
  updateBullets(dt, rects) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const prevX = b.x;
      const prevY = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      let hit = false;
      for (const r of rects) {
        if (b.x >= r.x && b.x <= r.x + r.w && b.y >= r.y && b.y <= r.y + r.h) {
          this.spawnImpactSpark(b.x, b.y, '#cfcfe0');
          hit = true;
          break;
        }
      }
      if (!hit) hit = this.resolveBulletHit(b, prevX, prevY);

      if (hit || b.life <= 0) this.bullets.splice(i, 1);
    }
  }

  resolveBulletHit(b, prevX, prevY) {
    if (b.isEnemy) {
      for (const c of this.characters) {
        if (segmentCircleHit(prevX, prevY, b.x, b.y, c.x, c.y, BULLET_HIT_RADIUS)) {
          const dirLen = Math.hypot(b.vx, b.vy) || 1;
          c.takeDamage(b.damage);
          c.applyHitFeedback(b.vx / dirLen, b.vy / dirLen);
          playHit();
          this.spawnImpactSpark(b.x, b.y, '#ff5050');
          if (c.hp <= 0 && c === this.active) this.triggerWasted();
          return true;
        }
      }
      return false;
    }

    for (const cop of this.cops) {
      if (cop.copState === CopState.DOWNED) continue;
      // Cops are checked before any vehicle below, and with their own wider
      // COP_BULLET_HIT_RADIUS, so a shot aimed at an exposed officer next
      // to a parked cruiser lands on them instead of grazing past into the
      // car's own (later-checked, larger) hitbox.
      if (segmentCircleHit(prevX, prevY, b.x, b.y, cop.x, cop.y, COP_BULLET_HIT_RADIUS)) {
        this.applyCopHit(cop, b);
        return true;
      }
    }
    for (const ped of this.pedestrians) {
      if (ped.hp <= 0) continue;
      if (segmentCircleHit(prevX, prevY, b.x, b.y, ped.x, ped.y, BULLET_HIT_RADIUS)) {
        this.applyPedestrianHit(ped, b);
        return true;
      }
    }
    for (const v of this.collectDamageableVehicles()) {
      if (v.exploded || v === b.sourceVehicle) continue;
      // Swept segment-vs-OBB, not a single post-move point check -- a fast
      // round aimed square at a parked or moving car's body no longer
      // clears its rotated hitbox between two frames without registering.
      if (segmentVehicleOBBHit(prevX, prevY, b.x, b.y, v, VEHICLE_BULLET_HIT_PAD)) {
        this.spawnVehicleHitSparks(b.x, b.y);
        // Ordinary vehicles don't explode the instant hp crosses 0 here --
        // #updateVehicleDamageStates picks that up next tick, same as any
        // other source of damage (a crash, a ram, blast splash).
        v.takeDamage(b.damage);
        return true;
      }
    }
    for (const cruiser of this.cruisers) {
      if (cruiser.exploded || cruiser === b.sourceVehicle) continue;
      if (segmentVehicleOBBHit(prevX, prevY, b.x, b.y, cruiser, VEHICLE_BULLET_HIT_PAD)) {
        this.spawnVehicleHitSparks(b.x, b.y);
        // A pursuit cruiser's own takeDamage (see vehicles.js) returns true
        // the instant it's shot down -- same "just detonated" signal as an
        // ordinary vehicle's takeDamage/updateDamageState pairing above.
        if (cruiser.takeDamage(b.damage)) this.triggerVehicleExplosion(cruiser);
        return true;
      }
    }
    for (const gator of this.alligators) {
      if (gator.state === GatorState.DOWNED) continue;
      if (segmentCircleHit(prevX, prevY, b.x, b.y, gator.x, gator.y, GATOR_RADIUS + BULLET_RADIUS)) {
        gator.takeDamage(b.damage);
        this.spawnImpactSpark(b.x, b.y, '#2bff8f');
        return true;
      }
    }
    return false;
  }

  // Bullet-vs-VCPD-officer feedback: a brief knockback + sprite flash on
  // every hit, the usual Wanted Level floor/spark, and (the instant this
  // shot brings them down) an SMG ammo pickup dropped on the spot.
  applyCopHit(cop, b) {
    const dirLen = Math.hypot(b.vx, b.vy) || 1;
    const justDowned = cop.takeDamage(b.damage);
    cop.applyHitFeedback(b.vx / dirLen, b.vy / dirLen);
    playHit();
    this.spawnImpactSpark(b.x, b.y, '#ffcc00');
    this.spawnBloodBurst(b.x, b.y);
    this.ensureMinWantedStars(justDowned ? COP_DOWN_MIN_STARS : COP_HIT_MIN_STARS);
    if (justDowned) {
      this.spawnAmmoPickup(cop.x, cop.y);
      this.spawnBloodSplatter(cop.x, cop.y);
    }
  }

  // Floors the Wanted Level at `n` immediately (no debounce, no cap check
  // beyond WANTED_MAX_STARS) -- used when shooting/downing a cop forces an
  // escalation regardless of the normal addWantedStars cooldown.
  ensureMinWantedStars(n) {
    if (this.endState) return;
    const floor = clamp(n, 0, WANTED_MAX_STARS);
    if (this.wantedStars < floor) {
      const prev = this.wantedStars;
      this.wantedStars = floor;
      this.wantedClearTimer = 0;
      playWanted();
      this.spawnReinforcements();
      this.maybeTriggerWantedLiveStream(prev);
    }
  }

  // LIVE stream trigger #2: crossing up into a 3+ star manhunt -- see
  // js/livestream.js.
  maybeTriggerWantedLiveStream(prevStars) {
    if (prevStars < 3 && this.wantedStars >= 3) triggerLiveStream('wanted3');
  }

  // ---------------------------------------------------------------------
  // Phase 3C -- Pay 'n' Spray, Pawn & Gun Shop, HUD toasts
  // ---------------------------------------------------------------------

  startRespray(vehicle) {
    this.resprayVehicle = vehicle;
    this.resprayTimer = RESPRAY_DURATION;
    this.spawnSprayCloud(vehicle.x, vehicle.y);
    playTone(520, 0.1, 'square', 0.16);
    playTone(760, 0.12, 'square', 0.16, 0.12);
  }

  // Ticks the 1.5s sequence: a steady drizzle of spray-cloud particles the
  // whole time, then a fresh coat of paint, full durability, a cleared
  // Wanted Level, a garage-shutter flash, and a confirmation chime/toast.
  updateResprayEffect(dt) {
    this.resprayTimer -= dt;
    if (Math.random() < dt * 16) {
      this.spawnSprayCloud(
        this.resprayVehicle.x + (Math.random() - 0.5) * 24,
        this.resprayVehicle.y + (Math.random() - 0.5) * 14
      );
    }
    if (this.resprayTimer <= 0) this.finishRespray();
  }

  finishRespray() {
    const vehicle = this.resprayVehicle;
    resprayVehicle(vehicle);
    this.wantedStars = 0;
    this.wantedClearTimer = 0;
    this.spawnShutterFlash(vehicle.x, vehicle.y);
    playTone(880, 0.2, 'square', 0.2);
    this.showToast('VEHICLE RESPRAYED!');
    this.resprayVehicle = null;
    this.resprayTimer = 0;
  }

  gearUp() {
    for (const c of this.characters) {
      c.ammo.smg = WEAPONS.smg.startAmmo;
      c.ammo.shotgun = WEAPONS.shotgun.startAmmo;
      c.armor = c.maxArmor;
      c.shotgunUnlocked = true;
    }
    playTone(440, 0.08, 'square', 0.18);
    playTone(660, 0.1, 'square', 0.18, 0.09);
    playTone(880, 0.16, 'square', 0.2, 0.18);
    this.showToast('GEARED UP! SHOTGUN UNLOCKED [4]');
  }

  showToast(text) {
    this.toast = text;
    this.toastTimer = TOAST_DURATION;
  }

  updateToast(dt) {
    if (this.toastTimer <= 0) return;
    this.toastTimer -= dt;
    if (this.toastTimer <= 0) this.toast = null;
  }

  showRadioBanner(label) {
    this.radioBannerText = label;
    this.radioBannerTimer = RADIO_BANNER_DURATION;
  }

  updateRadioBanner(dt) {
    if (this.radioBannerTimer <= 0) return;
    this.radioBannerTimer -= dt;
    if (this.radioBannerTimer <= 0) this.radioBannerText = null;
  }

  spawnSprayCloud(x, y) {
    this.effects.push({
      type: 'spray',
      x: x + (Math.random() - 0.5) * 16,
      y: y + (Math.random() - 0.5) * 10,
      color: randChoice(RESPRAY_COLORS).color,
      life: 0.5,
      maxLife: 0.5,
    });
  }

  spawnShutterFlash(x, y) {
    this.effects.push({ type: 'shutter', x, y, life: 0.3, maxLife: 0.3 });
  }

  updatePedestrians(dt, rects, piers, vehicles = []) {
    const threats = this.collectVehicleThreats();
    const playerVehicle = this.active.inVehicle;
    for (let i = this.pedestrians.length - 1; i >= 0; i--) {
      const ped = this.pedestrians[i];
      if (ped.ttl !== null) {
        ped.ttl -= dt;
        if (ped.ttl <= 0) {
          this.pedestrians.splice(i, 1);
          continue;
        }
      }
      if (ped.panicTimer <= 0) this.checkPedestrianThreats(ped, threats, playerVehicle);
      ped.update(dt, rects, piers, vehicles);
    }
  }

  // Moving cars (story + traffic + cruisers) a pedestrian might need to flee from.
  collectVehicleThreats() {
    return [...this.vehicles, ...this.traffic, ...this.cruisers].filter((v) => Math.abs(v.speed) > 1);
  }

  checkPedestrianThreats(ped, threats, playerVehicle) {
    for (const v of threats) {
      const d = dist(ped.x, ped.y, v.x, v.y);
      const speed = Math.abs(v.speed);
      if (d < CHAR_RADIUS + v.radius && speed > PED_BUMP_SPEED) {
        ped.panic(v.x, v.y, true);
        this.spawnBloodBurst(ped.x, ped.y);
        this.spawnBloodSplatter(ped.x, ped.y);
        // Only the player's own hit-and-run counts as a crime -- AI traffic
        // clipping a pedestrian is just city-sim noise.
        if (v === playerVehicle) this.addWantedStars(1);
        return;
      }
      if (d < PED_SCARE_RADIUS && speed > PED_SCARE_SPEED) {
        ped.panic(v.x, v.y, false);
        return;
      }
    }
  }

  // ---------------------------------------------------------------------
  // VCPD Wanted System
  // ---------------------------------------------------------------------

  // True if a cop or pedestrian is close enough to a crime to witness it --
  // hijacking a civvie car or blowing the Key Cloner only draws a star if
  // someone was actually standing there to see it. radius defaults to
  // CRIME_WITNESS_RADIUS; firing a weapon uses its own SHOOT_WITNESS_RADIUS.
  hasWitnessNear(x, y, radius = CRIME_WITNESS_RADIUS) {
    for (const cop of this.cops) {
      if (dist(cop.x, cop.y, x, y) <= radius) return true;
    }
    for (const ped of this.pedestrians) {
      if (dist(ped.x, ped.y, x, y) <= radius) return true;
    }
    return false;
  }

  addWantedStars(n) {
    if (this.endState || this.wantedStars >= WANTED_MAX_STARS) return;
    const now = this.time;
    if (now - this.lastStarGainTime < WANTED_STAR_COOLDOWN) return;
    this.lastStarGainTime = now;
    const prev = this.wantedStars;
    this.wantedStars = clamp(this.wantedStars + n, 0, WANTED_MAX_STARS);
    this.wantedClearTimer = 0;
    if (this.wantedStars > prev) {
      playWanted();
      this.spawnReinforcements();
      this.maybeTriggerWantedLiveStream(prev);
    }
  }

  // Calls in backup: recalls the farthest currently-patrolling cop and
  // cruiser to just outside the action, near the player -- reads as
  // reinforcements arriving off-screen as the Wanted Level rises, without
  // growing the (bounded) VCPD pool.
  spawnReinforcements() {
    const playerPos = this.playerTrackPoint();
    const idleCop = this.cops
      .filter((c) => c.copState === CopState.PATROL)
      .sort((a, b) => dist(b.x, b.y, playerPos.x, playerPos.y) - dist(a.x, a.y, playerPos.x, playerPos.y))[0];
    if (idleCop) recallCopAsReinforcement(idleCop, playerPos);

    const idleCruiser = this.cruisers
      .filter((c) => c.cruiserState === CruiserState.PATROL)
      .sort((a, b) => dist(b.x, b.y, playerPos.x, playerPos.y) - dist(a.x, a.y, playerPos.x, playerPos.y))[0];
    if (idleCruiser) recallCruiserAsReinforcement(idleCruiser, playerPos);
  }

  // Ticks the escape/cooldown clock: while wanted, any cop or cruiser
  // within its (star-scaled) detection radius of the player keeps the
  // clock reset. Once nobody's detected the player for WANTED_CLEAR_TIME
  // seconds straight (the HUD stars flash for this whole stretch), the
  // Wanted Level wipes back to 0.
  updateWanted(dt) {
    if (this.wantedStars <= 0 || this.endState) {
      this.wantedClearTimer = 0;
      return;
    }
    const playerPos = this.playerTrackPoint();
    const copDetect = COP_DETECT_RADIUS[this.wantedStars] || 0;
    const cruiserDetect = CRUISER_DETECT_RADIUS[this.wantedStars] || 0;
    const seen = this.cops.some((c) => dist(c.x, c.y, playerPos.x, playerPos.y) <= copDetect)
      || this.cruisers.some((c) => dist(c.x, c.y, playerPos.x, playerPos.y) <= cruiserDetect);

    if (seen) {
      this.wantedClearTimer = 0;
    } else {
      this.wantedClearTimer += dt;
      if (this.wantedClearTimer >= WANTED_CLEAR_TIME) {
        this.wantedStars = 0;
        this.wantedClearTimer = 0;
      }
    }
  }

  // Resolves arrests (a cop that's held melee range for COP_ARREST_HOLD_TIME
  // busts the player) and cruiser rams: a pursuing cruiser that touches the
  // player's car shoves/scrubs its speed and always adds a star; one that
  // touches the player on foot at speed instead knocks them back and does
  // real HP damage, which can run HP to 0 (WASTED).
  checkBustedAndRam(activeVehicle) {
    if (this.endState) return;

    for (const cop of this.cops) {
      if (cop.copState === CopState.ARREST && cop.arrestTimer >= COP_ARREST_HOLD_TIME) {
        this.triggerBusted();
        return;
      }
    }

    const active = this.active;
    for (const cruiser of this.cruisers) {
      if (cruiser.cruiserState !== CruiserState.PURSUIT || cruiser.ramCooldown > 0) continue;

      if (activeVehicle) {
        const d = dist(cruiser.x, cruiser.y, activeVehicle.x, activeVehicle.y);
        const minDist = cruiser.radius + activeVehicle.radius;
        if (d < minDist) {
          const nx = d > 0.0001 ? (activeVehicle.x - cruiser.x) / d : 1;
          const ny = d > 0.0001 ? (activeVehicle.y - cruiser.y) / d : 0;
          const overlap = minDist - d;
          activeVehicle.x += nx * overlap;
          activeVehicle.y += ny * overlap;
          activeVehicle.speed *= 0.5;
          activeVehicle.takeDamage(RAM_VEHICLE_DAMAGE);
          playHit();
          cruiser.ramCooldown = CRUISER_RAM_COOLDOWN;
          this.addWantedStars(1);
        }
      } else {
        const d = dist(cruiser.x, cruiser.y, active.x, active.y);
        const minDist = cruiser.radius + CHAR_RADIUS;
        if (d < minDist && Math.abs(cruiser.speed) > RAM_DAMAGE_SPEED_THRESHOLD) {
          const nx = d > 0.0001 ? (active.x - cruiser.x) / d : 1;
          const ny = d > 0.0001 ? (active.y - cruiser.y) / d : 0;
          active.x += nx * (minDist - d);
          active.y += ny * (minDist - d);
          active.takeDamage((Math.abs(cruiser.speed) - RAM_DAMAGE_SPEED_THRESHOLD) * RAM_DAMAGE_SCALE);
          playHit();
          cruiser.ramCooldown = CRUISER_RAM_COOLDOWN;
        }
      }
    }

    if (active.hp <= 0) this.triggerWasted();
  }

  triggerBusted() {
    if (this.endState) return;
    this.endState = 'BUSTED';
    this.endStateTimer = BUSTED_OVERLAY_TIME;
  }

  triggerWasted() {
    if (this.endState) return;
    this.endState = 'WASTED';
    this.endStateTimer = WASTED_OVERLAY_TIME;
  }

  // Clears the Wanted Level, restores both characters to full HP, frees
  // them from any vehicle, and drops them at the VCPD Police Station (if
  // busted) or Vice General Hospital (if wasted) -- just inside the
  // landmark building, which the very next on-foot update's building
  // collision resolves out to just outside its footprint.
  resolveEndState() {
    const wasBusted = this.endState === 'BUSTED';
    this.endState = null;
    this.wantedStars = 0;
    this.wantedClearTimer = 0;
    exitVehicleRadio();

    const landmarkId = wasBusted ? 'police' : 'hospital';
    const building = this.map.buildings.find((b) => b.landmark && b.landmark.id === landmarkId);
    const spawnX = building ? building.x + building.w / 2 : CITY_WIDTH / 2;
    const spawnY = building ? building.y + building.h / 2 : CITY_HEIGHT / 2;

    for (const fleet of [this.vehicles, this.boats, this.traffic, this.cruisers]) {
      for (const v of fleet) {
        if (this.characters.includes(v.driver)) v.driver = null;
        if (this.characters.includes(v.passenger)) v.passenger = null;
      }
    }

    this.characters.forEach((c, i) => {
      c.hp = c.maxHP;
      c.armor = 0;
      c.inVehicle = null;
      c.seat = null;
      c.vehicleTarget = null;
      c.boardSeat = null;
      c.x = spawnX + (i === 0 ? -20 : 20);
      c.y = spawnY;
    });

    this.camera.update(1, spawnX, spawnY);
  }

  // [H] startles everything nearby: pedestrians bolt, traffic brakes hard.
  triggerHorn(vehicle) {
    for (const ped of this.pedestrians) {
      if (dist(ped.x, ped.y, vehicle.x, vehicle.y) < HONK_RADIUS) ped.panic(vehicle.x, vehicle.y, false);
    }
    for (const car of this.traffic) {
      if (car === vehicle) continue;
      if (dist(car.x, car.y, vehicle.x, vehicle.y) < HONK_RADIUS) car.startle();
    }
  }

  // [E] on a stopped/slow civilian car: halt it, bail its driver out on
  // foot in a panic, and hand the (now empty) vehicle over to the normal
  // hotwire/board flow. Carjacking in front of a cop or pedestrian draws a
  // star -- an empty street is a clean getaway.
  hijackTrafficCar(car) {
    const witnessed = this.hasWitnessNear(car.x, car.y);
    car.bailedOut = true;
    car.speed = 0;
    car.vx = 0;
    car.vy = 0;
    car.braking = false;
    const angle = Math.atan2(car.y - this.active.y, car.x - this.active.x) + (Math.random() - 0.5) * 1.2;
    this.pedestrians.push(createBailoutPedestrian(car.x, car.y, angle));
    if (witnessed) this.addWantedStars(1);
  }

  // Abandoned or never-hijacked traffic cars that drift far from the
  // player get respawned on a fresh patrol elsewhere, so density stays
  // steady without any visible pop-in near the camera.
  maybeRecycleTraffic(car, activeVehicle) {
    if (car === activeVehicle || car.driver) return;
    const player = this.active.inVehicle ? this.active.inVehicle : this.active;
    if (dist(car.x, car.y, player.x, player.y) > TRAFFIC_RECYCLE_DIST) {
      respawnTrafficCar(car, player);
    }
  }

  updateKeyCloner(dt) {
    this.minigame.update(dt);
    if (this.minigame.finished) {
      this.minigame.detach();
      if (this.minigame.success) {
        this.minigameVehicle.locked = false;
        this.boardVehicle(this.minigameVehicle);
      } else if (this.hasWitnessNear(this.minigameVehicle.x, this.minigameVehicle.y)) {
        this.addWantedStars(1);
      }
      this.minigame = null;
      this.minigameVehicle = null;
      this.state = SceneState.PLAYING;
    }
  }

  findNearbyRideable(character) {
    let best = null;
    let bestDist = INTERACT_RANGE;
    for (const v of [...this.vehicles, ...this.boats, ...this.traffic]) {
      if (v.driver) continue;
      // A charred wreck can't be entered, hijacked, or hotwired.
      if (v.exploded || v.hp <= 0) continue;
      // A traffic car still speeding along can't be hijacked mid-chase --
      // only once it's stopped or crawling (or already bailed out).
      if (v.isTraffic && !v.bailedOut && Math.abs(v.speed) > TRAFFIC_HIJACK_MAX_SPEED) continue;
      const d = dist(character.x, character.y, v.x, v.y);
      if (d < bestDist) {
        best = v;
        bestDist = d;
      }
    }
    return best;
  }

  // Nearest point that's actually walkable -- either along the shoreline
  // itself, or inside one of the piers -- for safely putting a boat's crew
  // ashore. Never returns a point out on open water.
  findNearestShorePoint(x, y) {
    const shoreX = WATER_EDGE_X - 14;
    const shoreY = clamp(y, 20, CITY_HEIGHT - 20);
    let best = { x: shoreX, y: shoreY, d: Math.hypot(x - shoreX, y - shoreY), onPier: false };
    for (const pier of this.map.getPierRects()) {
      const cx = clamp(x, pier.x + 10, pier.x + pier.w - 10);
      const cy = clamp(y, pier.y + 10, pier.y + pier.h - 10);
      const d = Math.hypot(x - cx, y - cy);
      if (d < best.d) best = { x: cx, y: cy, d, onPier: true };
    }
    return best;
  }

  boardVehicle(vehicle) {
    playDoor();
    const active = this.active;
    const companion = this.companion;
    active.inVehicle = vehicle;
    active.seat = 'driver';
    vehicle.driver = active;
    companion.beginBoardingApproach(vehicle, 'passenger');
    // A boat's seats sit on the hull, just off the pier in open water --
    // nowhere a land unit can walk to. Step straight aboard instead of
    // walking a route that doesn't exist.
    if (vehicle.domain === 'water') companion.finalizeBoarding();

    const { label } = enterVehicleRadio();
    this.showRadioBanner(label);
  }

  exitVehicle(vehicle) {
    playDoor();
    const active = this.active;
    const companion = this.companion;
    const driverPos = vehicle.getSeatWorldPos('driver');
    const passPos = vehicle.getSeatWorldPos('passenger');
    const side = -Math.sin(vehicle.angle);
    const sideY = Math.cos(vehicle.angle);

    active.x = driverPos.x - side * 20;
    active.y = driverPos.y - sideY * 20;
    active.inVehicle = null;
    active.seat = null;

    if (companion.inVehicle === vehicle) {
      companion.x = passPos.x + side * 20;
      companion.y = passPos.y + sideY * 20;
      companion.inVehicle = null;
      companion.seat = null;
    } else if (companion.vehicleTarget === vehicle) {
      companion.cancelBoardingApproach();
    }

    vehicle.driver = null;
    vehicle.passenger = null;
    exitVehicleRadio();
  }

  // Boats disembark onto the nearest pier or shoreline point instead of a
  // fixed offset from the hull, so stepping out never strands anyone on
  // open water.
  exitBoat(boat) {
    playDoor();
    const active = this.active;
    const companion = this.companion;
    const landing = this.findNearestShorePoint(boat.x, boat.y);
    const offX = landing.onPier ? 14 : 0;
    const offY = landing.onPier ? 0 : 14;

    active.x = landing.x - offX;
    active.y = landing.y - offY;
    active.inVehicle = null;
    active.seat = null;

    if (companion.inVehicle === boat) {
      companion.x = landing.x + offX;
      companion.y = landing.y + offY;
      companion.inVehicle = null;
      companion.seat = null;
    } else if (companion.vehicleTarget === boat) {
      companion.cancelBoardingApproach();
    }

    boat.driver = null;
    boat.passenger = null;
    exitVehicleRadio();
  }

  switchControl() {
    const vehicle = this.active.inVehicle;
    if (vehicle) {
      const active = this.active;
      const companion = this.companion;
      vehicle.driver = companion;
      vehicle.passenger = active;
      active.seat = 'passenger';
      companion.seat = 'driver';
    }
    this.activeIndex = 1 - this.activeIndex;
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    switch (this.state) {
      case SceneState.TITLE:
        drawTitleScreen(ctx, this.time, isTouchDevice());
        break;
      case SceneState.CHAR_SELECT:
        drawCharSelect(ctx, this.selectedChar, this.time, isTouchDevice());
        break;
      case SceneState.PLAYING:
        this.renderWorld();
        drawHUD(ctx, this);
        if (this.paused) drawPauseOverlay(ctx);
        break;
      case SceneState.KEY_CLONER:
        this.renderWorld();
        this.minigame.draw(ctx);
        break;
      default:
        break;
    }
  }

  renderWorld() {
    const ctx = this.ctx;
    ctx.save();
    this.camera.applyTransform(ctx);
    this.map.draw(ctx, this.time);
    drawCalHampton(ctx, this.time);
    this.drawBloodSplatters(ctx);
    this.drawPickups(ctx);
    this.missions.drawWorld(ctx);

    const entities = [
      ...this.vehicles,
      ...this.boats,
      ...this.traffic,
      ...this.cruisers,
      ...this.pedestrians,
      ...this.cops,
      ...this.alligators,
      ...this.characters.filter((c) => !c.inVehicle),
    ];
    if (this.roadblock) entities.push(...this.roadblock.cruisers, ...this.roadblock.barricades);
    entities.sort((a, b) => a.y - b.y);

    for (const e of entities) {
      if (e instanceof Vehicle || e instanceof RoadblockBarricade) {
        e.draw(ctx);
      } else if (e instanceof Pedestrian || e instanceof Alligator) {
        e.draw(ctx);
      } else {
        e.draw(ctx, e === this.active);
        e.drawNameTag(ctx, e.name, e === this.active ? '#00eaff' : '#ff9ad6');
      }
    }

    this.drawEffects(ctx);
    this.drawBullets(ctx);
    drawPlaneFlyover(ctx, this.time);

    ctx.restore();

    ctx.save();
    ctx.fillStyle = PALETTE.ambientOverlay;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    const vignette = ctx.createRadialGradient(
      CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, CANVAS_HEIGHT * 0.25,
      CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, CANVAS_HEIGHT * 0.85
    );
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, PALETTE.vignette);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.restore();

    const activePos = this.active.inVehicle
      ? { x: this.active.inVehicle.x, y: this.active.inVehicle.y }
      : { x: this.active.x, y: this.active.y };
    this.map.drawMinimap(ctx, activePos, [...this.vehicles, ...this.traffic, ...this.cruisers], this.boats, 76);
    drawMissionMinimapBlip(ctx, this.missions, 76);

    drawLiveStream(ctx);

    if (!this.active.inVehicle && this.active.weapon !== 'unarmed') {
      this.drawCrosshair(ctx);
    }
  }

  // Bright tracer line + hot core dot per live bullet -- pistol rounds read
  // warm yellow-white, SMG rounds a hotter orange, shotgun pellets a hot red-orange.
  drawBullets(ctx) {
    for (const b of this.bullets) {
      const color = b.isEnemy ? '#ff6b4a'
        : b.weaponId === 'smg' ? '#ffb13d'
        : b.weaponId === 'shotgun' ? '#ff7a3d'
        : '#fff6c8';
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(b.x - 1, b.y - 1, 2, 2);
      ctx.restore();
    }
  }

  // Timed particle effects -- a small 8-bit muzzle-flash burst at the gun, a
  // handful of radiating spark pixels where a bullet just landed, a puffing
  // spray-paint cloud, or the Pay 'n' Spray garage's shutter flash.
  drawEffects(ctx) {
    for (const e of this.effects) {
      const t = clamp(e.life / e.maxLife, 0, 1);
      ctx.save();
      if (e.type === 'flash') {
        ctx.globalAlpha = t;
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);
        ctx.fillStyle = '#fff6c8';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(2, -5);
        ctx.lineTo(2, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffcc55';
        ctx.fillRect(-1, -2, 4, 4);
      } else if (e.type === 'spray') {
        // A blocky little puff of color that grows and fades -- retro
        // "spray-paint cloud" read with just a few filled rects.
        ctx.globalAlpha = t * 0.8;
        ctx.fillStyle = e.color;
        const s = 4 + (1 - t) * 10;
        ctx.fillRect(e.x - s / 2, e.y - s / 2, s, s);
        ctx.globalAlpha = t * 0.5;
        ctx.fillRect(e.x - s * 0.8, e.y - s * 0.3, s * 0.5, s * 0.5);
        ctx.fillRect(e.x + s * 0.3, e.y - s * 0.6, s * 0.5, s * 0.5);
      } else if (e.type === 'shutter') {
        // A bright garage-shutter flash washing out from the bay.
        ctx.globalAlpha = t * 0.9;
        const r = 10 + (1 - t) * 70;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'explosion') {
        // Multi-ring 8-bit fireball: a smoky dark outer ring, an orange
        // mid ring, and a white-hot core, all expanding and fading
        // together -- drawn outermost-first so the brighter rings land
        // on top.
        const age = 1 - t;
        ctx.globalAlpha = t * 0.6;
        ctx.fillStyle = '#2a2a33';
        ctx.beginPath();
        ctx.arc(e.x, e.y, 14 + age * 70, 0, Math.PI * 2);
        ctx.fill();
        const rings = [
          { color: '#ff3b1a', scale: 1.15 },
          { color: '#ffae00', scale: 0.85 },
          { color: '#fff6c8', scale: 0.5 },
        ];
        ctx.globalAlpha = t;
        for (const ring of rings) {
          ctx.fillStyle = ring.color;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 10 + age * 50 * ring.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (e.type === 'debris') {
        // A small tumbling pixel chunk of wreckage flying outward.
        ctx.globalAlpha = t;
        ctx.translate(e.x, e.y);
        ctx.rotate(e.rot);
        ctx.fillStyle = e.color;
        ctx.fillRect(-3, -3, 6, 6);
      } else if (e.type === 'blood') {
        // A crisp, un-rotated dark-red/crimson square -- a classic 8-bit
        // hit-particle read, not a tumbling chunk like debris.
        ctx.globalAlpha = t;
        ctx.fillStyle = e.color;
        ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2, e.size, e.size);
      } else {
        ctx.globalAlpha = t;
        ctx.strokeStyle = e.color || '#ffcc00';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) {
          const a = e.angle + (i / 4) * Math.PI * 2;
          const len = 3 + (1 - t) * 5;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + Math.cos(a) * len, e.y + Math.sin(a) * len);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // Crisp 8-bit crosshair at the mouse cursor, in screen space (drawn after
  // the camera transform is already restored) so it tracks the cursor
  // pixel-for-pixel regardless of where the camera's looking.
  drawCrosshair(ctx) {
    const screenX = this.input.mouseX;
    const screenY = this.input.mouseY;
    ctx.save();
    ctx.strokeStyle = '#ff2b2b';
    ctx.lineWidth = 2;
    const r = 8;
    const gap = 3;
    ctx.beginPath();
    ctx.moveTo(screenX - r, screenY); ctx.lineTo(screenX - gap, screenY);
    ctx.moveTo(screenX + gap, screenY); ctx.lineTo(screenX + r, screenY);
    ctx.moveTo(screenX, screenY - r); ctx.lineTo(screenX, screenY - gap);
    ctx.moveTo(screenX, screenY + gap); ctx.lineTo(screenX, screenY + r);
    ctx.stroke();
    ctx.fillStyle = '#ff2b2b';
    ctx.fillRect(screenX - 1, screenY - 1, 2, 2);
    ctx.restore();
  }
}
