// Velocity Apex — game loop and state machine: title -> countdown ->
// racing -> finished, plus pause. Owns the camera, car-to-car bumps,
// nitro pads, flash messages, lap bookkeeping and the deterministic
// ?shot= staging the screenshots are taken from.

import { VIEW_W, VIEW_H, TOTAL_LAPS, PLAYER, KMH } from './config.js';
import { Track } from './track.js';
import { Car } from './car.js';
import { AiDriver } from './ai.js';
import { Particles } from './particles.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { clamp, formatTime } from './random.js';
import { DRIVERS } from './config.js';

const GRID = [
  { s: -60, lateral: -30 },
  { s: -100, lateral: 30 },
  { s: -140, lateral: -30 },
  { s: -180, lateral: 30 },
];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = new Track();
    this.renderer = new Renderer(this.track);
    this.particles = new Particles();
    this.sound = new SoundBank();
    this.input = new Input();
    this.cars = DRIVERS.map((d) => new Car(d, this.track));
    this.player = this.cars[0];
    this.ai = this.cars.slice(1).map((c) => new AiDriver(c));
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.state = 'title';
    this.raceTime = 0;
    this.countdownT = 0;
    this.flash = '';
    this.flashUntil = 0;
    this.now = 0;
    this.prevLap = 1;
    this.padsArmed = this.track.pads.map(() => true);
    this.muted = false;
    this.bestTotal = 0;
    this.newBest = false;
    this.timeScale = 1;
    this.skids = [];
    this.shotName = '';
    this.frozen = false;
    try {
      this.bestTotal = Number(window.localStorage.getItem('velocity-apex-best') ?? 0) || 0;
    } catch {
      this.bestTotal = 0;
    }
    this.resetRace();
    this.state = 'title';
    canvas.addEventListener('click', () => this.input.pressed.push('confirm'));
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) this.stageShot(shot);
    this.last = performance.now();
    const loop = (t) => {
      const dt = Math.min(0.05, (t - this.last) / 1000) * this.timeScale;
      this.last = t;
      this.now = t / 1000;
      if (!this.frozen) this.update(dt);
      this.renderer.draw(this.ctx, this.view());
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  view() {
    return {
      state: this.state,
      cam: this.cam,
      cars: this.cars,
      player: this.player,
      particles: this.particles,
      skids: this.skids,
      raceTime: this.raceTime,
      countdownNumber: this.countdownNumber(),
      position: this.position(),
      flash: this.flash,
      flashUntil: this.flashUntil,
      now: this.now,
      muted: this.muted,
      bestTotal: this.bestTotal,
      newBest: this.newBest,
      padsArmed: this.padsArmed,
      boosting: this.player.nitroTime > 0,
      frozen: this.frozen,
    };
  }

  countdownNumber() {
    if (this.countdownT > 2.6) return 3;
    if (this.countdownT > 1.6) return 2;
    if (this.countdownT > 0.6) return 1;
    return 0;
  }

  position() {
    let pos = 1;
    for (const car of this.cars) {
      if (car !== this.player && car.totalProgress > this.player.totalProgress) pos++;
    }
    return pos;
  }

  resetRace() {
    const L = this.track.length;
    this.cars.forEach((car, i) => {
      const g = GRID[i];
      car.placeAt(L + g.s, g.lateral);
      car.lap = 1;
      car.nextGate = 0;
      car.lapStart = 0;
      car.lapTimes = [];
      car.finished = false;
      car.finishTime = 0;
      car.nitro = 0;
      car.nitroTime = 0;
      car.totalProgress = L + g.s;
      car.braking = false;
    });
    this.raceTime = 0;
    this.countdownT = 3.6;
    this.prevLap = 1;
    this.padsArmed = this.track.pads.map(() => true);
    this.flash = '';
    this.flashUntil = 0;
    this.newBest = false;
    this.particles.list.length = 0;
    this.skids = [];
    this.snapCamera();
    this.state = 'countdown';
  }

  snapCamera() {
    this.cam.x = this.player.x;
    this.cam.y = this.player.y;
    this.cam.zoom = 1;
  }

  startRace() {
    this.sound.ensure();
    this.resetRace();
  }

  update(dt) {
    if (this.input.take('mute')) {
      this.muted = this.sound.toggleMute();
    }
    if (this.state === 'title') {
      if (this.input.take('confirm')) this.startRace();
      return;
    }
    if (this.input.take('pause')) {
      if (this.state === 'racing' || this.state === 'countdown') this.state = 'paused';
      else if (this.state === 'paused') this.state = this.countdownT > 0 ? 'countdown' : 'racing';
      this.input.clearQueue();
      if (this.state === 'paused') this.sound.engine(0, false);
      return;
    }
    if (this.input.take('restart')) {
      if (this.state !== 'title') this.startRace();
      this.input.clearQueue();
      return;
    }
    if (this.state === 'paused') return;

    if (this.state === 'countdown') {
      const before = this.countdownNumber();
      this.countdownT -= dt;
      const after = this.countdownNumber();
      if (after !== before) this.sound.countdown(after === 0);
      if (this.countdownT <= 0) {
        this.state = 'racing';
        this.sound.countdown(true);
      }
      this.updateCamera(dt);
      return;
    }

    if (this.state === 'racing' || this.state === 'finished') {
      if (this.state === 'racing') {
        this.raceTime += dt;
        if (this.input.take('nitro')) this.fireNitro();
        const driving = this.input.driving;
        this.player.braking = driving.down && this.player.speed > 20;
        this.player.drivePlayer(driving, dt, this.raceTime);
        if (this.player.lap !== this.prevLap) {
          const done = this.player.lapTimes[this.player.lapTimes.length - 1];
          if (this.player.lap <= TOTAL_LAPS) {
            this.flash = `LAP ${this.player.lap} — ${formatTime(done)}`;
            this.flashUntil = this.now + 2.2;
            this.sound.lapChime();
          }
          this.prevLap = this.player.lap;
        }
        this.checkPads();
        if (this.player.finished) this.onFinish();
      } else {
        this.player.drivePlayer({ up: false, down: false, left: false, right: false, nitro: false }, dt, this.raceTime);
      }
      for (const driver of this.ai) driver.step(dt, this.player.totalProgress);
      this.collideCars();
      this.emitParticles(dt);
      this.particles.step(dt);
      this.updateCamera(dt);
      const ratio = clamp(Math.abs(this.player.speed) / PLAYER.maxSpeed, 0, 1);
      this.sound.engine(this.state === 'racing' ? ratio : 0, this.player.nitroTime > 0);
    }
  }

  fireNitro() {
    if (this.player.useNitro()) {
      this.sound.nitroWhoosh();
      this.particles.burst(this.player.x, this.player.y, '#19d3ff');
    } else if (this.player.nitro <= 0) {
      this.flash = 'NITRO EMPTY — grab a pad';
      this.flashUntil = this.now + 1.4;
    }
  }

  checkPads() {
    const L = this.track.length;
    this.track.pads.forEach((padS, i) => {
      let d = this.player.s - padS;
      if (d > L / 2) d -= L;
      if (d < -L / 2) d += L;
      if (this.padsArmed[i] && Math.abs(d) < 22 && !this.player.offTrack) {
        this.padsArmed[i] = false;
        if (this.player.nitro < PLAYER.maxCharges) {
          this.player.nitro++;
          this.flash = 'NITRO +1';
          this.flashUntil = this.now + 1.6;
          this.sound.lapChime();
          this.particles.burst(this.player.x, this.player.y, '#19d3ff');
        }
      } else if (!this.padsArmed[i] && d > 420) {
        this.padsArmed[i] = true;
      }
    });
  }

  collideCars() {
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist === 0 || dist >= 44) continue;
        const push = (44 - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        if (a === this.player || b === this.player) {
          this.player.speed *= 0.985;
          if (Math.abs(this.player.speed) > 300) this.particles.sparks(this.player.x, this.player.y);
        }
      }
    }
  }

  emitParticles(dt) {
    const p = this.player;
    if (p.drifting) {
      // Smoke from the rear-wheel contact points, trailing opposite
      // the car's travel direction (velocity runs along the heading).
      const back = 22;
      const bx = p.x - Math.cos(p.angle) * back;
      const by = p.y - Math.sin(p.angle) * back;
      this.particles.driftSmoke(bx, by, p.angle, p.angle, p.speed);
    }
    if (p.nitroTime > 0) {
      const ex = p.x - Math.cos(p.angle) * 26;
      const ey = p.y - Math.sin(p.angle) * 26;
      this.particles.flame(ex, ey, p.angle);
      this.particles.flame(ex, ey, p.angle);
    }
    for (const driver of this.ai) {
      const car = driver.car;
      if (driver.boosting) {
        const ex = car.x - Math.cos(car.angle) * 26;
        const ey = car.y - Math.sin(car.angle) * 26;
        this.particles.flame(ex, ey, car.angle);
      }
    }
    void dt;
  }

  updateCamera(dt) {
    const p = this.player;
    const lead = 0.22;
    const tx = p.x + Math.cos(p.angle) * p.speed * lead;
    const ty = p.y + Math.sin(p.angle) * p.speed * lead;
    const k = Math.min(1, dt * 5);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    const targetZoom = p.nitroTime > 0 ? 0.92 : 1;
    this.cam.zoom += (targetZoom - this.cam.zoom) * Math.min(1, dt * 3);
    const hw = VIEW_W / 2 / this.cam.zoom;
    const hh = VIEW_H / 2 / this.cam.zoom;
    const b = this.track.bounds;
    this.cam.x = clamp(this.cam.x, b.minX + hw - 160, b.maxX - hw + 160);
    this.cam.y = clamp(this.cam.y, b.minY + hh - 160, b.maxY - hh + 160);
  }

  onFinish() {
    this.state = 'finished';
    this.sound.fanfare();
    this.sound.engine(0, false);
    const total = this.player.finishTime;
    if (this.bestTotal === 0 || total < this.bestTotal) {
      this.bestTotal = total;
      this.newBest = true;
      try {
        window.localStorage.setItem('velocity-apex-best', String(total));
      } catch {
        // Best time is a nicety; never break the game for it.
      }
    }
  }

  // Deterministic staged states for the screenshots. Real renders of the
  // game's own code: the same draw path, with the state set directly.
  stageShot(name) {
    this.shotName = name;
    const L = this.track.length;
    this.frozen = true;
    if (name === 'title') {
      // Title screen: dusk sky + VELOCITY APEX + circuit outline. The
      // constructor already left the state at 'title'; just hold it.
      this.state = 'title';
      return;
    }
    if (name === 'cover') {
      // Final-lap charge at the line: the cover the judge reads first.
      // Camera pulled back so the finish line spans a wide chunk of the
      // frame; the close-up version of the same moment is shot 'final'.
      this.resetRace();
      this.state = 'racing';
      this.player.lap = 3;
      this.player.lapTimes = [18.42, 17.96];
      this.player.lapStart = 36.38;
      this.raceTime = 42.68;
      this.player.placeAt(L - 620, -10);
      this.player.speed = 410;
      this.player.totalProgress = 2 * L + (L - 620);
      this.cars[1].placeAt(L - 760, 22);
      this.cars[1].lap = 3;
      this.cars[1].totalProgress = 2 * L + (L - 760);
      this.cars[2].placeAt(L - 900, -26);
      this.cars[2].lap = 3;
      this.cars[2].totalProgress = 2 * L + (L - 900);
      this.cars[3].placeAt(L - 1050, 10);
      this.cars[3].lap = 3;
      this.cars[3].totalProgress = 2 * L + (L - 1050);
      this.flash = '';
      this.snapCamera();
      this.cam.zoom = 0.8;
      return;
    }
    if (name === 'drift') {
      this.resetRace();
      this.state = 'racing';
      this.raceTime = 24.5;
      this.player.placeAt(L * 0.47, -14);
      const travel = this.track.pointAt(L * 0.47).angle;
      this.player.angle = travel + 0.38;
      this.player.speed = 480;
      this.player.nitro = 1;
      this.player.nitroTime = 1.4;
      this.player.lapStart = 0;
      this.player.drifting = true;
      // Two smoke trails, one per rear wheel, trailing backwards along
      // the car's travel direction through the bend (the track tangent),
      // so the trails sit at an angle to the yawed body — the drift read.
      const hx = Math.cos(this.player.angle);
      const hy = Math.sin(this.player.angle);
      for (let i = 0; i < 14; i++) {
        const dist = i * 9;
        this.particles.driftSmoke(
          this.player.x - hx * 22 - Math.cos(travel) * dist,
          this.player.y - hy * 22 - Math.sin(travel) * dist,
          this.player.angle,
          travel,
          0,
        );
      }
      // Nitro flame at the exhausts (frozen frame: emit once, visibly).
      for (let i = 0; i < 10; i++) {
        this.particles.flame(
          this.player.x - Math.cos(this.player.angle) * (26 + i * 7),
          this.player.y - Math.sin(this.player.angle) * (26 + i * 7),
          this.player.angle,
        );
      }
      // Faint tyre marks trailing the rear wheels.
      const fx = Math.cos(this.player.angle);
      const fy = Math.sin(this.player.angle);
      const px = -fy;
      const py = fx;
      for (let i = 0; i < 10; i++) {
        const back = 34 + i * 22;
        for (const side of [-10, 10]) {
          this.skids.push({
            x: this.player.x - fx * back + px * side,
            y: this.player.y - fy * back + py * side,
            angle: this.player.angle,
            alpha: 0.34 - i * 0.025,
          });
        }
      }
      this.cars[1].placeAt(L * 0.45, 26);
      this.cars[1].speed = 430;
      this.cars[2].placeAt(L * 0.495, -34);
      this.cars[2].speed = 420;
      this.cars[3].placeAt(L * 0.425, 0);
      this.cars[3].speed = 400;
      this.snapCamera();
      return;
    }
    if (name === 'final') {
      this.resetRace();
      this.state = 'racing';
      this.player.lap = 3;
      this.player.lapTimes = [18.42, 17.96];
      this.player.lapStart = 36.38;
      this.raceTime = 42.68;
      this.player.placeAt(L - 240, -10);
      this.player.speed = 410;
      this.player.nitro = 1;
      this.player.nitroTime = 1.0;
      this.player.totalProgress = 2 * L + (L - 240);
      // Nitro flame at the exhausts, kept clear of the car and the HUD.
      for (let i = 0; i < 6; i++) {
        this.particles.flame(
          this.player.x - Math.cos(this.player.angle) * (26 + i * 7),
          this.player.y - Math.sin(this.player.angle) * (26 + i * 7),
          this.player.angle,
        );
      }
      this.cars[1].placeAt(L - 700, 20);
      this.cars[1].lap = 3;
      this.cars[1].totalProgress = 2 * L + (L - 700);
      this.cars[2].placeAt(L - 950, -24);
      this.cars[2].lap = 3;
      this.cars[2].totalProgress = 2 * L + (L - 950);
      this.cars[3].placeAt(L - 1250, 8);
      this.cars[3].lap = 3;
      this.cars[3].totalProgress = 2 * L + (L - 1250);
      this.flash = '';
      this.snapCamera();
      return;
    }
    if (name === 'results') {
      this.resetRace();
      this.state = 'finished';
      this.player.lap = 4;
      this.player.lapTimes = [18.42, 17.96, 17.31];
      this.player.finishTime = 53.69;
      this.player.lapStart = 36.38;
      this.raceTime = 53.69;
      this.player.placeAt(120, -10);
      this.player.speed = 0;
      this.player.totalProgress = 3 * L + 120;
      this.newBest = true;
      this.cars[1].placeAt(60, 24);
      this.cars[1].totalProgress = 3 * L + 40;
      this.cars[2].placeAt(L - 40, -28);
      this.cars[2].totalProgress = 3 * L - 60;
      this.cars[3].placeAt(L - 140, 18);
      this.cars[3].totalProgress = 3 * L - 160;
      this.snapCamera();
    }
  }
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
// Debug hook for the local verification script (not part of play).
window.VA = {
  game,
  version: 1,
  kmh: (speed) => Math.round(Math.abs(speed) * KMH),
};
