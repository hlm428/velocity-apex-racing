// Velocity Apex — AI drivers: follow the racing line, brake for corners,
// ease off when far ahead and push when far behind so the field stays
// close for the whole race. AI cars never leave the asphalt.

import { AI_BASE_SPEED, AI_CORNER_SLOW } from './config.js';

export class AiDriver {
  constructor(car) {
    this.car = car;
    // Each driver takes a slightly different line through the corners.
    this.lineAmp = 18 + car.driver.number % 17;
    this.lineFreq = 0.0016 + (car.driver.number % 5) * 0.00021;
    this.phase = car.driver.number * 1.7;
    this.boosting = false;
    this.boostTime = 0;
  }

  step(dt, playerProgress) {
    const car = this.car;
    const track = car.track;
    if (car.finished) {
      car.speed = Math.max(0, car.speed - 420 * dt);
      car.s = (car.s + car.speed * dt) % track.length;
      const p = track.pointAt(car.s);
      car.x = p.x;
      car.y = p.y;
      car.angle = p.angle;
      car.totalProgress = (car.lap - 1) * track.length + car.s;
      return;
    }
    const ahead = track.curvatureAt(car.s + 170);
    let target = AI_BASE_SPEED * car.driver.skill * (1 - Math.min(0.5, ahead * AI_CORNER_SLOW));
    // Rubber band: keep the pack together.
    const gap = car.totalProgress - playerProgress;
    if (gap > 520) target *= 0.93;
    else if (gap < -520) target *= 1.07;
    // Straight-line burst when trailing on a straight.
    const onStraight = ahead < 0.06;
    if (onStraight && gap < -260 && this.boostTime <= 0) {
      this.boostTime = 1.6;
    }
    if (this.boostTime > 0) {
      this.boostTime -= dt;
      target *= 1.14;
      this.boosting = true;
    } else {
      this.boosting = false;
    }
    car.speed += (target - car.speed) * Math.min(1, dt * 1.6);
    const prevS = car.s;
    const rawS = car.s + car.speed * dt;
    const crossedLine = rawS >= track.length;
    car.s = rawS % track.length;

    const lateral = Math.sin(car.s * this.lineFreq + this.phase) * this.lineAmp;
    const p = track.pointAt(car.s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    car.x = p.x + nx * lateral;
    car.y = p.y + ny * lateral;
    // Heading follows the line, with a little lean into the corner.
    const p2 = track.pointAt(car.s + 26);
    car.angle = Math.atan2(p2.y - car.y, p2.x - car.x);
    car.index = p.index;
    car.offTrack = false;
    car.drifting = false;

    // Lap bookkeeping, same gates as the player.
    if (car.nextGate < track.gates.length) {
      const gate = track.gates[car.nextGate];
      if (prevS < gate && car.s >= gate && car.s - prevS < 420) car.nextGate++;
    }
    if (crossedLine) {
      if (car.nextGate >= track.gates.length) {
        car.lap++;
        car.nextGate = 0;
        if (car.lap > 3) {
          car.finished = true;
          car.finishTime = 0;
        }
      } else {
        car.nextGate = 0; // crossed early: lap does not count, gates reset
      }
    }
    car.totalProgress = Math.max(0, (car.lap - 1) * track.length + car.s);
  }
}
