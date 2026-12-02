// Velocity Apex — one race car: position, heading, speed, nitro and the
// arcade physics the player and the AI share (the AI only steers it
// differently, in ai.js).

import { PLAYER, TRACK_HALF_WIDTH } from './config.js';
import { clamp, wrapAngle } from './random.js';

export class Car {
  constructor(driver, track) {
    this.driver = driver;
    this.track = track;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.s = 0;
    this.index = 0;
    this.offTrack = false;
    this.drifting = false;
    this.nitro = 0;
    this.nitroTime = 0;
    this.lap = 1;
    this.nextGate = 0;
    this.lapStart = 0;
    this.lapTimes = [];
    this.finished = false;
    this.finishTime = 0;
    this.totalProgress = 0;
    this.wall = 0;
  }

  placeAt(s, lateral) {
    const p = this.track.pointAt(s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    this.x = p.x + nx * lateral;
    this.y = p.y + ny * lateral;
    this.angle = p.angle;
    this.s = ((s % this.track.length) + this.track.length) % this.track.length;
    this.index = p.index;
    this.speed = 0;
    this.totalProgress = this.s;
  }

  // Advance one physics step for the PLAYER car from keyboard input.
  // input: { up, down, left, right, nitro } booleans. dt in seconds.
  drivePlayer(input, dt, raceTime) {
    if (this.finished) {
      this.speed = Math.max(0, this.speed - 500 * dt);
    } else {
      const top = this.nitroTime > 0 ? PLAYER.nitroMaxSpeed : PLAYER.maxSpeed;
      if (input.up) this.speed += PLAYER.accel * dt;
      if (input.down) {
        if (this.speed > 20) this.speed -= PLAYER.brake * dt;
        else this.speed -= PLAYER.accel * 0.5 * dt;
      }
      if (!input.up && !input.down) this.speed -= this.speed * 0.35 * dt;
      this.speed -= this.speed * PLAYER.drag * dt * 0.4;
      if (this.offTrack) {
        this.speed -= this.speed * PLAYER.grassDrag * dt;
        if (this.speed > PLAYER.grassMaxSpeed) this.speed = Math.max(PLAYER.grassMaxSpeed, this.speed - 500 * dt);
      }
      if (this.speed > top) this.speed = Math.max(top, this.speed - 900 * dt);
      if (this.speed < -PLAYER.reverseMax) this.speed = -PLAYER.reverseMax;
      if (Math.abs(this.speed) < 4 && !input.up && !input.down) this.speed = 0;
    }

    const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const grip = clamp(Math.abs(this.speed) / PLAYER.maxSpeed, 0, 1);
    const dir = this.speed >= 0 ? 1 : -1;
    this.angle += steer * PLAYER.turnRate * (0.35 + 0.65 * grip) * dir * dt;
    this.drifting = steer !== 0 && Math.abs(this.speed) > PLAYER.driftSpeed && !this.offTrack;

    if (this.nitroTime > 0) this.nitroTime -= dt;
    // Nitro is fired by useNitro() on keydown, not held here.

    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;
    this.updateTrackPosition(raceTime);
  }

  useNitro() {
    if (this.nitro <= 0 || this.nitroTime > 0 || this.finished) return false;
    this.nitro -= 1;
    this.nitroTime = PLAYER.nitroSeconds;
    return true;
  }

  // Re-measure lap progress from the centreline. Progress freezes while
  // the car is off the asphalt, so cutting across the infield gains nothing.
  updateTrackPosition(raceTime) {
    const near = this.track.nearest(this.x, this.y, this.index);
    this.index = near.index;
    this.offTrack = near.dist > TRACK_HALF_WIDTH + 18;
    if (this.offTrack) return;
    const newS = (near.index / this.track.count) * this.track.length;
    let delta = newS - this.s;
    if (delta > this.track.length / 2) delta -= this.track.length;
    if (delta < -this.track.length / 2) delta += this.track.length;
    if (Math.abs(delta) > 420) return; // teleport guard: ignore the jump
    const wasS = this.s;
    this.s = ((newS % this.track.length) + this.track.length) % this.track.length;
    // Crossed the start/finish line forward.
    if (delta > 0 && wasS > this.track.length - 420 && this.s < 420) {
      this.crossLine(raceTime);
    }
    // Gates in order.
    if (this.nextGate < this.track.gates.length) {
      const gate = this.track.gates[this.nextGate];
      if (wasS < gate && this.s >= gate && this.s - wasS < 420) this.nextGate++;
    }
    this.totalProgress = (this.lap - 1) * this.track.length + this.s;
  }

  crossLine(raceTime) {
    // Lap 1 is timed from the green light, so the total always equals
    // the sum of the lap times. A crossing with a missed gate counts
    // nothing and leaves the clock alone.
    if (this.nextGate < this.track.gates.length) return;
    const lapTime = raceTime - this.lapStart;
    this.lapTimes.push(lapTime);
    this.lapStart = raceTime;
    this.nextGate = 0;
    this.lap++;
    if (this.lap > 3) {
      this.finished = true;
      this.finishTime = raceTime;
    }
  }

  get totalTime() {
    return this.lapTimes.reduce((a, b) => a + b, 0);
  }

  get bestLap() {
    return this.lapTimes.length ? Math.min(...this.lapTimes) : 0;
  }
}
