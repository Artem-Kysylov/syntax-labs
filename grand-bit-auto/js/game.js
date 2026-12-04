// Grand Bit Auto VI :: top-level game orchestrator and scene state machine

import {
  CANVAS_WIDTH, CANVAS_HEIGHT, SceneState, PALETTE, CITY_WIDTH, CITY_HEIGHT, WATER_EDGE_X, INTERACT_RANGE,
  TRAFFIC_HIJACK_MAX_SPEED, TRAFFIC_RECYCLE_DIST, HONK_RADIUS, PED_SCARE_RADIUS, PED_SCARE_SPEED, PED_BUMP_SPEED,
} from './constants.js';
import { InputManager } from './input.js';
import { Camera } from './camera.js';
import { CityMap } from './map.js';
import { createCharacters, computeCompanionTarget, createPedestrians, createBailoutPedestrian, Pedestrian, CHAR_RADIUS } from './characters.js';
import { createVehicles, createBoats, createTraffic, respawnTrafficCar, separateTrafficCars, playHorn, Vehicle } from './vehicles.js';
import { KeyClonerGame } from './minigame.js';
import { drawTitleScreen, drawCharSelect, drawHUD } from './ui.js';
import { dist, clamp } from './utils.js';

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
    this.boats = [];
    this.traffic = [];
    this.pedestrians = [];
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
    this.boats = createBoats();
    this.traffic = createTraffic();
    this.pedestrians = createPedestrians(this.map);
  }

  get active() {
    return this.characters[this.activeIndex];
  }

  get companion() {
    return this.characters[1 - this.activeIndex];
  }

  updatePlaying(dt) {
    const rects = this.map.getBuildingRects();
    const piers = this.map.getPierRects();
    const active = this.active;
    const companion = this.companion;

    if (this.input.wasPressed('KeyQ')) this.switchControl();

    if (active.inVehicle) {
      const vehicle = active.inVehicle;
      const onWater = vehicle.domain === 'water';
      const dir = this.input.dirHeld();
      const throttle = -dir.y;
      const steer = dir.x;

      this.updateFleets(dt, vehicle, throttle, steer, rects, piers);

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
          companion.updateBoardingApproach(dt, rects, piers);
        }
      }

      this.camera.update(dt, vehicle.x, vehicle.y);
      this.prompt = `[E] EXIT ${vehicle.def.name.toUpperCase()}`;

      if (this.input.wasPressed('KeyH')) {
        playHorn();
        this.triggerHorn(vehicle);
      }

      if (this.input.wasPressed('KeyE')) {
        if (onWater) this.exitBoat(vehicle);
        else this.exitVehicle(vehicle);
      }
    } else {
      const dir = this.input.dirHeld();
      active.updateOnFoot(dt, dir.x, dir.y, this.input.sprintHeld(), rects, piers);

      if (!companion.inVehicle) {
        companion.updateCompanion(dt, computeCompanionTarget(active), rects, piers);
      }

      this.updateFleets(dt, null, 0, 0, rects, piers);

      this.camera.update(dt, active.x, active.y);

      const nearVehicle = this.findNearbyRideable(active);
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
      } else {
        this.prompt = '';
      }
    }
  }

  // Advances every car and every boat each frame: the one the player is
  // driving (if any) gets real throttle/steer against its own domain's
  // obstacles, everything else just idles/decays. Traffic cars and
  // pedestrians get their own AI update on top of that.
  updateFleets(dt, activeVehicle, throttle, steer, rects, piers) {
    for (const v of this.vehicles) {
      if (v === activeVehicle) v.update(dt, throttle, steer, rects);
      else v.update(dt, 0, 0, rects);
    }
    for (const b of this.boats) {
      if (b === activeVehicle) b.update(dt, throttle, steer, piers);
      else b.update(dt, 0, 0, piers);
    }

    const obstacles = this.collectTrafficObstacles();
    for (const car of this.traffic) {
      if (car === activeVehicle) {
        car.update(dt, throttle, steer, rects);
      } else if (car.bailedOut) {
        car.update(dt, 0, 0, rects);
      } else {
        car.driveAI(dt, obstacles, this.traffic, rects);
      }
      this.maybeRecycleTraffic(car, activeVehicle);
    }
    separateTrafficCars(this.traffic);

    this.updatePedestrians(dt, rects, piers);
  }

  // Flat list of everything a traffic car should brake for: other traffic,
  // the story vehicles, every pedestrian, and either character on foot.
  collectTrafficObstacles() {
    const obstacles = [...this.vehicles, ...this.traffic, ...this.pedestrians];
    for (const c of this.characters) {
      if (!c.inVehicle) obstacles.push({ x: c.x, y: c.y, radius: CHAR_RADIUS });
    }
    return obstacles;
  }

  updatePedestrians(dt, rects, piers) {
    const threats = this.collectVehicleThreats();
    for (let i = this.pedestrians.length - 1; i >= 0; i--) {
      const ped = this.pedestrians[i];
      if (ped.ttl !== null) {
        ped.ttl -= dt;
        if (ped.ttl <= 0) {
          this.pedestrians.splice(i, 1);
          continue;
        }
      }
      if (ped.panicTimer <= 0) this.checkPedestrianThreats(ped, threats);
      ped.update(dt, rects, piers);
    }
  }

  // Moving cars (story + traffic) a pedestrian might need to flee from.
  collectVehicleThreats() {
    return [...this.vehicles, ...this.traffic].filter((v) => Math.abs(v.speed) > 1);
  }

  checkPedestrianThreats(ped, threats) {
    for (const v of threats) {
      const d = dist(ped.x, ped.y, v.x, v.y);
      const speed = Math.abs(v.speed);
      if (d < CHAR_RADIUS + v.radius && speed > PED_BUMP_SPEED) {
        ped.panic(v.x, v.y, true);
        return;
      }
      if (d < PED_SCARE_RADIUS && speed > PED_SCARE_SPEED) {
        ped.panic(v.x, v.y, false);
        return;
      }
    }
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
  // hotwire/board flow.
  hijackTrafficCar(car) {
    car.bailedOut = true;
    car.speed = 0;
    car.vx = 0;
    car.vy = 0;
    car.braking = false;
    const angle = Math.atan2(car.y - this.active.y, car.x - this.active.x) + (Math.random() - 0.5) * 1.2;
    this.pedestrians.push(createBailoutPedestrian(car.x, car.y, angle));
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

  // Boats disembark onto the nearest pier or shoreline point instead of a
  // fixed offset from the hull, so stepping out never strands anyone on
  // open water.
  exitBoat(boat) {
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
      ...this.boats,
      ...this.traffic,
      ...this.pedestrians,
      ...this.characters.filter((c) => !c.inVehicle),
    ];
    entities.sort((a, b) => a.y - b.y);

    for (const e of entities) {
      if (e instanceof Vehicle) {
        e.draw(ctx);
      } else if (e instanceof Pedestrian) {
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
    this.map.drawMinimap(ctx, activePos, [...this.vehicles, ...this.traffic], this.boats);
  }
}
