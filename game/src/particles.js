// Velocity Apex — particles: tyre smoke, nitro flame, sparks and the
// speed streaks that sell velocity. One list, capped so the frame rate
// never pays for a long drift.

export class Particles {
  constructor() {
    this.list = [];
    this.cap = 420;
  }

  smoke(x, y, vx, vy) {
    if (this.list.length >= this.cap) return;
    this.list.push({
      type: 'smoke',
      x, y,
      vx: vx + (Math.random() - 0.5) * 36,
      vy: vy + (Math.random() - 0.5) * 36,
      life: 0,
      max: 0.7 + Math.random() * 0.5,
      size: 9 + Math.random() * 8,
    });
  }

  // Tyre smoke from the two rear-wheel contact points. (x, y) is the
  // rear-axle centre, `angle` the car heading, `travel` the direction
  // the car is actually moving (its drift trajectory). One puff per
  // wheel per call, both trailing backwards along `travel`, so the two
  // trails read as coming off the rear tyres, not the exhaust.
  driftSmoke(x, y, angle, travel, speed) {
    const fx = Math.cos(angle);
    const fy = Math.sin(angle);
    const px = -fy;
    const py = fx;
    const vx = -Math.cos(travel) * speed * 0.25;
    const vy = -Math.sin(travel) * speed * 0.25;
    for (const side of [-10, 10]) {
      this.smoke(
        x + px * side + (Math.random() - 0.5) * 6,
        y + py * side + (Math.random() - 0.5) * 6,
        vx,
        vy,
      );
    }
  }

  flame(x, y, angle) {
    if (this.list.length >= this.cap) return;
    const spread = (Math.random() - 0.5) * 0.7;
    const sp = 260 + Math.random() * 160;
    this.list.push({
      type: 'flame',
      x, y,
      vx: Math.cos(angle + Math.PI + spread) * sp,
      vy: Math.sin(angle + Math.PI + spread) * sp,
      life: 0,
      max: 0.22 + Math.random() * 0.14,
      size: 7 + Math.random() * 7,
    });
  }

  sparks(x, y) {
    for (let i = 0; i < 6; i++) {
      if (this.list.length >= this.cap) return;
      const a = Math.random() * Math.PI * 2;
      const sp = 180 + Math.random() * 260;
      this.list.push({
        type: 'spark',
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        max: 0.3 + Math.random() * 0.25,
        size: 2 + Math.random() * 2,
      });
    }
  }

  burst(x, y, color) {
    for (let i = 0; i < 14; i++) {
      if (this.list.length >= this.cap) return;
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 120 + Math.random() * 220;
      this.list.push({
        type: 'spark',
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        max: 0.45 + Math.random() * 0.3,
        size: 2.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  step(dt) {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      if (p.life >= p.max) {
        list.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.type === 'smoke') {
        p.vx *= 1 - 1.6 * dt;
        p.vy *= 1 - 1.6 * dt;
        p.size += 26 * dt;
      } else if (p.type === 'flame') {
        p.size *= 1 - 2.4 * dt;
      } else {
        p.vx *= 1 - 2.2 * dt;
        p.vy *= 1 - 2.2 * dt;
      }
    }
  }

  draw(ctx) {
    for (const p of this.list) {
      const t = p.life / p.max;
      if (p.type === 'smoke') {
        ctx.globalAlpha = 0.42 * (1 - t);
        ctx.fillStyle = '#cfd4da';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'flame') {
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = t < 0.5 ? '#ffd23d' : '#ff5a1f';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.size), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = p.color ?? '#ffe9a8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (1 - t)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
