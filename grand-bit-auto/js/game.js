// Grand Bit Auto VI :: top-level game orchestrator and scene state machine

import { CANVAS_WIDTH, CANVAS_HEIGHT, SceneState, PALETTE, CITY_WIDTH, CITY_HEIGHT, INTERACT_RANGE } from './constants.js';
import { InputManager } from './input.js';
import { Camera } from './camera.js';
import { CityMap } from './map.js';
import { createCharacters, computeCompanionTarget } from './characters.js';
import { createVehicles } from './vehicles.js';
import { KeyClonerGame } from './minigame.js';
import { drawTitleScreen, drawCharSelect, drawHUD } from './ui.js';
import { dist } from './utils.js';

export class Game {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.input = new InputManager();
    this.camera = new Camera();
    this.map = new CityMap();

    this.state = SceneState.TITLE;
    this.selectedChar = 0;
    this.characters = [];
    this.vehicles = [];
    this.activeIndex = 0;
    this.prompt = '';
    this.minigame = null;
    this.minigameVehicle = null;

    this.time = 0;
    this.lastTs = 0;
    this.loop = this.loop.bind(this);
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
    this.input.endFrame();

    requestAnimationFrame(this.loop);
  }

  update(dt) {
    switch (this.state) {
      case SceneState.TITLE:
        if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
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

  updateCharSelect() {
    if (this.input.wasPressed('ArrowLeft') || this.input.wasPressed('KeyA')) this.selectedChar = 0;
    if (this.input.wasPressed('ArrowRight') || this.input.wasPressed('KeyD')) this.selectedChar = 1;
    if (this.input.wasPressed('Enter')) {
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
  }

  get active() {
    return this.characters[this.activeIndex];
  }

  get companion() {
    return this.characters[1 - this.activeIndex];
  }

  updatePlaying(dt) {
    const rects = this.map.getBuildingRects();
    const active = this.active;
    const companion = this.companion;

    if (this.input.wasPressed('KeyQ')) this.switchControl();

    if (active.inVehicle) {
      const vehicle = active.inVehicle;
      const dir = this.input.dirHeld();
      const throttle = -dir.y;
      const steer = dir.x;

      for (const v of this.vehicles) {
        if (v === vehicle) v.update(dt, throttle, steer, rects);
        else v.update(dt, 0, 0, rects);
      }

      const driverPos = vehicle.getSeatWorldPos('driver');
      active.x = driverPos.x;
      active.y = driverPos.y;
      if (companion.inVehicle === vehicle) {
        const passPos = vehicle.getSeatWorldPos('passenger');
        companion.x = passPos.x;
        companion.y = passPos.y;
      } else if (companion.vehicleTarget === vehicle) {
        // Companion is still walking up to the car. If we drive off before
        // they arrive, snap them in rather than leaving them behind.
        if (Math.abs(vehicle.speed) > 8) {
          companion.finalizeBoarding();
        } else {
          companion.updateBoardingApproach(dt, rects);
        }
      }

      this.camera.update(dt, vehicle.x, vehicle.y);
      this.prompt = `[E] EXIT ${vehicle.def.name.toUpperCase()}`;

      if (this.input.wasPressed('KeyE')) {
        this.exitVehicle(vehicle);
      }
    } else {
      const dir = this.input.dirHeld();
      active.updateOnFoot(dt, dir.x, dir.y, this.input.sprintHeld(), rects);

      if (!companion.inVehicle) {
        companion.updateCompanion(dt, computeCompanionTarget(active), rects);
      }

      for (const v of this.vehicles) v.update(dt, 0, 0, rects);

      this.camera.update(dt, active.x, active.y);

      const nearVehicle = this.findNearbyVehicle(active);
      if (nearVehicle) {
        this.prompt = nearVehicle.locked
          ? `[E] HOTWIRE ${nearVehicle.def.name.toUpperCase()}`
          : `[E] ENTER ${nearVehicle.def.name.toUpperCase()}`;
        if (this.input.wasPressed('KeyE')) {
          if (nearVehicle.locked) {
            this.input.reset();
            this.minigame = new KeyClonerGame(nearVehicle.def.name);
            this.minigame.attach();
            this.minigameVehicle = nearVehicle;
            this.state = SceneState.KEY_CLONER;
          } else {
            this.boardVehicle(nearVehicle);
          }
        }
      } else {
        this.prompt = '';
      }
    }
  }

  updateKeyCloner(dt) {
    this.minigame.update(dt);
    if (this.minigame.finished) {
      this.minigame.detach();
      if (this.minigame.success) {
        this.minigameVehicle.locked = false;
        this.boardVehicle(this.minigameVehicle);
      }
      this.minigame = null;
      this.minigameVehicle = null;
      this.state = SceneState.PLAYING;
    }
  }

  findNearbyVehicle(character) {
    let best = null;
    let bestDist = INTERACT_RANGE;
    for (const v of this.vehicles) {
      if (v.driver) continue;
      const d = dist(character.x, character.y, v.x, v.y);
      if (d < bestDist) {
        best = v;
        bestDist = d;
      }
    }
    return best;
  }

  boardVehicle(vehicle) {
    const active = this.active;
    const companion = this.companion;
    active.inVehicle = vehicle;
    active.seat = 'driver';
    vehicle.driver = active;
    companion.beginBoardingApproach(vehicle, 'passenger');
  }

  exitVehicle(vehicle) {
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
        drawTitleScreen(ctx, this.time);
        break;
      case SceneState.CHAR_SELECT:
        drawCharSelect(ctx, this.selectedChar, this.time);
        break;
      case SceneState.PLAYING:
        this.renderWorld();
        drawHUD(ctx, this);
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

    const entities = [
      ...this.vehicles,
      ...this.characters.filter((c) => !c.inVehicle),
    ];
    entities.sort((a, b) => a.y - b.y);

    for (const e of entities) {
      if (e.def) {
        e.draw(ctx);
      } else {
        e.draw(ctx, e === this.active);
        e.drawNameTag(ctx, e.name, e === this.active ? '#00eaff' : '#ff9ad6');
      }
    }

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
    this.map.drawMinimap(ctx, activePos, this.vehicles);
  }
}
