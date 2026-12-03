// Velocity Apex — everything on screen: the dusk circuit (grass, stands,
// billboards, tyre walls, curbs, asphalt, start line), the four cars,
// the HUD (lap, speed, position, minimap, nitro) and the title,
// countdown, pause and results screens. All drawing is canvas 2D.

import { VIEW_W, VIEW_H, TOTAL_LAPS, TRACK_HALF_WIDTH, PALETTE, KMH } from './config.js';
import { formatTime, ordinal, clamp, mulberry32 } from './random.js';

export class Renderer {
  constructor(track) {
    this.track = track;
    const rand = mulberry32(77);
    this.grassPatches = [];
    for (let i = 0; i < 240; i++) {
      this.grassPatches.push({
        x: track.bounds.minX + rand() * (track.bounds.maxX - track.bounds.minX),
        y: track.bounds.minY + rand() * (track.bounds.maxY - track.bounds.minY),
        r: 30 + rand() * 90,
        dark: rand() > 0.5,
      });
    }
  }

  draw(ctx, view) {
    const { cam } = view;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    this.drawGrass(ctx, cam);
    this.drawDecor(ctx);
    this.drawTrack(ctx);
    this.drawSkids(ctx, view);
    this.drawPads(ctx, view);
    view.particles.draw(ctx);
    for (const car of view.cars) this.drawCar(ctx, car, car === view.player);
    ctx.restore();
    if (view.state === 'title') this.drawTitle(ctx, view);
    else {
      this.drawHud(ctx, view);
      if (view.state === 'countdown') this.drawCountdown(ctx, view);
      if (view.state === 'paused') this.drawPaused(ctx);
      if (view.state === 'finished') this.drawResults(ctx, view);
      if (view.boosting) this.drawSpeedLines(ctx);
    }
  }

  drawGrass(ctx, cam) {
    const w = VIEW_W / cam.zoom + 80;
    const h = VIEW_H / cam.zoom + 80;
    ctx.fillStyle = PALETTE.grassA;
    ctx.fillRect(cam.x - w / 2, cam.y - h / 2, w, h);
    for (const p of this.grassPatches) {
      if (Math.abs(p.x - cam.x) > w / 2 + 120 || Math.abs(p.y - cam.y) > h / 2 + 120) continue;
      ctx.fillStyle = p.dark ? PALETTE.grassB : 'rgba(255,255,255,0.03)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  trackPath(ctx) {
    const pts = this.track.points;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  drawTrack(ctx) {
    // Red/white curb band under the asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.trackPath(ctx);
    ctx.strokeStyle = PALETTE.curbRed;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 16;
    ctx.setLineDash([52, 52]);
    ctx.stroke();
    this.trackPath(ctx);
    ctx.strokeStyle = PALETTE.curbWhite;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 16;
    ctx.setLineDash([52, 52]);
    ctx.lineDashOffset = 52;
    ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt with a darker edge.
    this.trackPath(ctx);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 2;
    ctx.stroke();
    this.trackPath(ctx);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    ctx.stroke();
    // Centre dashes.
    this.trackPath(ctx);
    ctx.strokeStyle = PALETTE.lineWhite;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 3;
    ctx.setLineDash([30, 34]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // Checkpoint gates: faint cyan bars across the road.
    for (const gate of this.track.gates) {
      const p = this.track.pointAt(gate);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = 'rgba(80, 200, 255, 0.28)';
      ctx.fillRect(-3, -TRACK_HALF_WIDTH, 6, TRACK_HALF_WIDTH * 2);
      ctx.restore();
    }
    this.drawStartLine(ctx);
  }

  drawSkids(ctx, view) {
    // Faint tyre marks left by a drift (only the drift staging sets them).
    if (!view.skids || view.skids.length === 0) return;
    for (const s of view.skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = `rgba(8, 8, 8, ${s.alpha})`;
      ctx.fillRect(-24, -3.5, 48, 7);
      ctx.restore();
    }
  }

  drawStartLine(ctx) {
    const p = this.track.pointAt(0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const cell = 15.5;
    // 4 rows along the track (62) x 8 cols across the road (124): the
    // band spans the whole asphalt, so it reads as a finish line even
    // shrunk to a thumbnail.
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 8; col++) {
        const x = -cell * 2 + row * cell;
        const y = -TRACK_HALF_WIDTH + col * cell;
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f2ea';
        ctx.fillRect(x, y, cell, cell);
      }
    }
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText('FINISH', 0, -TRACK_HALF_WIDTH - 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('FINISH', 0, -TRACK_HALF_WIDTH - 16);
    ctx.restore();
  }

  drawPads(ctx, view) {
    for (const pad of this.track.pads) {
      const p = this.track.pointAt(pad);
      const armed = view.padsArmed ? view.padsArmed[this.track.pads.indexOf(pad)] : true;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = armed ? 0.95 : 0.3;
      ctx.fillStyle = '#19d3ff';
      ctx.shadowColor = '#19d3ff';
      ctx.shadowBlur = 18;
      for (const dx of [-14, 6]) {
        ctx.beginPath();
        ctx.moveTo(dx - 8, -TRACK_HALF_WIDTH + 8);
        ctx.lineTo(dx + 8, 0);
        ctx.lineTo(dx - 8, TRACK_HALF_WIDTH - 8);
        ctx.lineTo(dx + 2, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#062a33';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NITRO', 0, -TRACK_HALF_WIDTH - 10);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawDecor(ctx) {
    const d = this.track.decor;
    for (const t of d.trees) {
      ctx.fillStyle = '#0f3520';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e5c34';
      ctx.beginPath();
      ctx.arc(t.x - 3, t.y - 4, t.r * 0.66, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of d.stands) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = '#241a33';
      ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
      ctx.fillStyle = '#3a2b52';
      ctx.fillRect(-s.w / 2, -s.h / 2, s.w, 12);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = ['#ffd23d', '#ff5a3c', '#37b6ff', '#f2ede2'][i % 4];
        ctx.fillRect(-s.w / 2 + 8 + i * 7, -s.h / 2 + 22 + (i % 2) * 12, 4, 5);
      }
      ctx.restore();
    }
    for (const b of d.boards) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = '#101018';
      ctx.fillRect(-52, -20, 104, 40);
      ctx.fillStyle = b.color;
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.word, 0, 1);
      ctx.restore();
    }
    for (const t of d.tyres) {
      ctx.fillStyle = '#151515';
      for (const [dx, dy] of [[-11, 0], [11, 0], [0, -11]]) {
        ctx.beginPath();
        ctx.arc(t.x + dx, t.y + dy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3a3a3a';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  drawCar(ctx, car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: nose tapers to the front (+x).
    const c = car.driver.color;
    const dark = car.driver.dark;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(24, -8);
    ctx.lineTo(16, -12);
    ctx.lineTo(-20, -12);
    ctx.lineTo(-24, -8);
    ctx.lineTo(-24, 8);
    ctx.lineTo(-20, 12);
    ctx.lineTo(16, 12);
    ctx.lineTo(24, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Windshield + roof + rear wing.
    ctx.fillStyle = '#101826';
    ctx.fillRect(2, -9, 10, 18);
    ctx.fillStyle = dark;
    ctx.fillRect(-8, -9, 8, 18);
    ctx.fillStyle = '#0c0c0c';
    ctx.fillRect(-26, -13, 5, 26);
    // Headlights / taillights.
    ctx.fillStyle = '#fff6c8';
    ctx.fillRect(22, -9, 3, 4);
    ctx.fillRect(22, 5, 3, 4);
    ctx.fillStyle = car.braking ? '#ff2a1e' : '#8f1d16';
    ctx.fillRect(-26, -9, 3, 4);
    ctx.fillRect(-26, 5, 3, 4);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.driver.number), -4, 0);
    ctx.restore();
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffb300';
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.lineTo(-7, -56);
      ctx.lineTo(7, -56);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Big HUD numbers get a dark stroke so they stay readable when the
  // screenshot is shrunk to a contact-sheet cell.
  bigText(ctx, text, x, y) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.lineWidth = 1;
  }

  drawHud(ctx, view) {
    const player = view.player;
    const lap = Math.min(player.lap, TOTAL_LAPS);
    // Top-left: lap + clocks.
    this.panel(ctx, 16, 14, 300, 132);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 48px Arial, sans-serif';
    this.bigText(ctx, `LAP ${lap}/${TOTAL_LAPS}`, 30, 64);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 22px Arial, sans-serif';
    const lapTime = view.raceTime - player.lapStart;
    ctx.fillText(`LAP  ${formatTime(Math.max(0, lapTime))}`, 30, 100);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText(`TOTAL  ${formatTime(view.raceTime)}`, 30, 128);
    // Top-centre: position.
    this.panel(ctx, VIEW_W / 2 - 112, 14, 224, 96);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 56px Arial, sans-serif';
    this.bigText(ctx, ordinal(view.position), VIEW_W / 2, 72);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText(`OF ${view.cars.length}`, VIEW_W / 2, 96);
    if (player.lap === TOTAL_LAPS && view.state === 'racing') {
      ctx.fillStyle = '#ffd23d';
      ctx.font = 'bold 34px Arial, sans-serif';
      this.bigText(ctx, 'FINAL LAP', VIEW_W / 2, 152);
    }
    // Top-right: speed + nitro.
    this.panel(ctx, VIEW_W - 336, 14, 320, 132);
    ctx.textAlign = 'right';
    const kmh = Math.max(0, Math.round(Math.abs(player.speed) * KMH));
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 68px Arial, sans-serif';
    this.bigText(ctx, String(kmh), VIEW_W - 104, 80);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('km/h', VIEW_W - 36, 80);
    const barW = 288;
    const ratio = clamp(Math.abs(player.speed) / 730, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(VIEW_W - 320, 96, barW, 12);
    ctx.fillStyle = player.nitroTime > 0 ? '#19d3ff' : PALETTE.hudAccent;
    ctx.fillRect(VIEW_W - 320, 96, barW * ratio, 12);
    ctx.textAlign = 'left';
    ctx.fillStyle = player.nitro > 0 ? '#19d3ff' : PALETTE.hudDim;
    ctx.font = 'bold 18px Arial, sans-serif';
    let nitroLabel = 'NITRO ';
    nitroLabel += player.nitro > 0 ? '●'.repeat(player.nitro) + '○'.repeat(2 - player.nitro) : '○○ EMPTY';
    ctx.fillText(nitroLabel, VIEW_W - 320, 128);
    // Bottom-left: minimap.
    this.drawMinimap(ctx, view);
    // Flash message (lap times, nitro pickup...).
    if (view.flash && view.flashUntil > view.now) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 26px Arial, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const w = ctx.measureText(view.flash).width + 36;
      this.panel(ctx, VIEW_W / 2 - w / 2, 176, w, 40);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(view.flash, VIEW_W / 2, 204);
    }
    // Mute hint.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '13px Arial, sans-serif';
    ctx.fillText(view.muted ? 'MUTED (M)' : 'M mute · P pause · R restart', VIEW_W - 16, VIEW_H - 12);
  }

  drawMinimap(ctx, view) {
    const mw = 232;
    const mh = 132;
    const x0 = 16;
    const y0 = VIEW_H - mh - 16;
    this.panel(ctx, x0, y0, mw, mh);
    const b = this.track.bounds;
    const sx = (mw - 24) / (b.maxX - b.minX);
    const sy = (mh - 24) / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x0 + 12 + ((mw - 24) - (b.maxX - b.minX) * s) / 2;
    const oy = y0 + 12 + ((mh - 24) - (b.maxY - b.minY) * s) / 2;
    const toMap = (x, y) => [ox + (x - b.minX) * s, oy + (y - b.minY) * s];
    ctx.strokeStyle = '#8b93a1';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = this.track.points;
    const [fx, fy] = toMap(pts[0][0], pts[0][1]);
    ctx.moveTo(fx, fy);
    for (let i = 4; i < pts.length; i += 4) {
      const [px, py] = toMap(pts[i][0], pts[i][1]);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    // Start line tick.
    const [sx0, sy0] = toMap(pts[0][0], pts[0][1]);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx0 - 5, sy0);
    ctx.lineTo(sx0 + 5, sy0);
    ctx.stroke();
    for (const car of view.cars) {
      const [cx, cy] = toMap(car.x, car.y);
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(cx, cy, car === view.player ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();
      if (car === view.player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  drawCountdown(ctx, view) {
    const n = view.countdownNumber;
    ctx.textAlign = 'center';
    // Lights.
    const cx = VIEW_W / 2;
    for (let i = 0; i < 3; i++) {
      const lx = cx - 90 + i * 90;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.arc(lx, 96, 26, 0, Math.PI * 2);
      ctx.fill();
      const lit = 4 - n >= i + 1;
      ctx.fillStyle = lit ? '#ff2a1e' : '#3a1512';
      ctx.beginPath();
      ctx.arc(lx, 96, 19, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = 'rgba(255,42,30,0.35)';
        ctx.beginPath();
        ctx.arc(lx, 96, 26, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.font = 'bold 120px Arial, sans-serif';
    if (n > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(n), cx, 340);
    } else {
      ctx.fillStyle = '#7dff6a';
      ctx.fillText('GO!', cx, 340);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Hold UP / W to launch — SHIFT for nitro', cx, 620);
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(8,8,18,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px Arial, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, 340);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('Press P to resume', VIEW_W / 2, 384);
  }

  drawTitle(ctx, view) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // The circuit, faint, as a backdrop — shrunk and lowered so its
    // outline clears the subtitle and flavour lines above it.
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2 + 230);
    ctx.scale(0.26, 0.26);
    ctx.translate(-1310, -1005);
    this.trackPath(ctx);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 90;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,179,0,0.9)';
    ctx.lineWidth = 10;
    ctx.setLineDash([40, 44]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillText('VELOCITY APEX', VIEW_W / 2, 210);
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText('TOP-DOWN CIRCUIT RACING  ·  3 LAPS  ·  4 DRIVERS', VIEW_W / 2, 258);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('Out-brake the pack through the hairpin, thread the S-bends,', VIEW_W / 2, 320);
    ctx.fillText('and save your nitro for the long straight.', VIEW_W / 2, 348);
    const pulse = view.frozen ? 1 : 0.65 + 0.35 * Math.sin(view.now * 4);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText('Press ENTER to race', VIEW_W / 2, 452);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '17px Arial, sans-serif';
    ctx.fillText('WASD / arrows — drive    ·    SHIFT / SPACE — nitro    ·    P — pause    ·    M — mute', VIEW_W / 2, 520);
    if (view.bestTotal > 0) {
      ctx.fillStyle = '#ffd23d';
      ctx.font = 'bold 18px Arial, sans-serif';
      ctx.fillText(`BEST TOTAL  ${formatTime(view.bestTotal)}`, VIEW_W / 2, 560);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '14px Arial, sans-serif';
    ctx.fillText('An original game — no assets, no network, all art and sound generated in code.', VIEW_W / 2, 640);
  }

  drawResults(ctx, view) {
    const player = view.player;
    ctx.fillStyle = 'rgba(8,8,18,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const w = 620;
    const h = 500;
    const x = VIEW_W / 2 - w / 2;
    const y = 110;
    this.panel(ctx, x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillText('RACE COMPLETE', VIEW_W / 2, y + 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText(`${ordinal(view.position)}  /  ${view.cars.length}`, VIEW_W / 2, y + 134);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText(`TOTAL TIME   ${formatTime(player.finishTime)}`, VIEW_W / 2, y + 180);
    // Lap table.
    ctx.textAlign = 'left';
    ctx.font = 'bold 19px Arial, sans-serif';
    const rows = player.lapTimes;
    const best = player.bestLap;
    let ry = y + 216;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('LAP', x + 60, ry);
    ctx.fillText('TIME', x + 300, ry);
    ry += 34;
    rows.forEach((t, i) => {
      const isBest = t === best;
      ctx.fillStyle = isBest ? '#ffd23d' : '#ffffff';
      ctx.fillText(`LAP ${i + 1}`, x + 60, ry);
      ctx.fillText(formatTime(t), x + 300, ry);
      if (isBest) ctx.fillText('★ BEST', x + 470, ry);
      ry += 32;
    });
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.moveTo(x + 40, ry + 6);
    ctx.lineTo(x + w - 40, ry + 6);
    ctx.stroke();
    // The total is the sum of the laps — show the sum so it reads at a glance.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText(`${rows.map((t) => formatTime(t)).join(' + ')}  =  ${formatTime(player.finishTime)}`, VIEW_W / 2, ry + 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('Press R to race again', VIEW_W / 2, ry + 82);
    if (view.newBest) {
      ctx.fillStyle = '#7dff6a';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText('NEW BEST TOTAL!', VIEW_W / 2, ry + 114);
    }
  }

  drawSpeedLines(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const y = ((i * 137 + Math.floor(performance.now() / 16) * 53) % 720);
      const edge = i % 2 === 0;
      const x = edge ? 20 + (i % 3) * 14 : VIEW_W - 20 - (i % 3) * 14;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 46);
      ctx.stroke();
    }
    ctx.restore();
  }
}
