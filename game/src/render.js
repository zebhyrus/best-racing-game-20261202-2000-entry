// Everything the player sees: the night harbour, the track, the cars with
// their headlights, the tyre marks, and the big HUD. The camera follows the
// player with a little look-ahead, so speed reads in the frame.
import { CAR, LAPS, PALETTE, ROAD_HALF_WIDTH, SPEED_KMH, VIEW } from './config.js';
import { TRACK, trackBounds, wrapIndex } from './track.js';
import { ordinal } from './ai.js';
import { carSpeed } from './car.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_FINISH = 'finish';

/** Harbour props, placed once per track so the backdrop never shifts. */
function buildHarbour(random) {
  const bounds = trackBounds();
  const containers = [];
  const lamps = [];
  const cranes = [];
  const colors = [PALETTE.containerA, PALETTE.containerB, PALETTE.containerC, PALETTE.containerD];
  for (let i = 0; i < 46; i += 1) {
    const x = bounds.minX - 260 + random() * (bounds.maxX - bounds.minX + 520);
    const y = bounds.minY - 260 + random() * (bounds.maxY - bounds.minY + 520);
    containers.push({ x, y, w: 110 + random() * 60, h: 34 + random() * 14, color: colors[i % 4], rot: random() * Math.PI });
  }
  for (let i = 0; i < TRACK.total; i += 42) {
    const p = TRACK.samples[i];
    const h = TRACK.headings[i];
    lamps.push({ x: p[0] - Math.sin(h) * (ROAD_HALF_WIDTH + 42), y: p[1] + Math.cos(h) * (ROAD_HALF_WIDTH + 42) });
  }
  for (let i = 0; i < 5; i += 1) {
    cranes.push({
      x: bounds.minX + 300 + i * 620,
      y: bounds.minY - 150 + (i % 2) * 90,
    });
  }
  return { containers, lamps, cranes, bounds };
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  const harbour = buildHarbour(random);
  const camera = { x: 0, y: 0, scale: 1 };

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
  }

  function frameTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  }

  /** Draw the whole scene for `screen`, over `state`. `snap` centres the camera on the player at once (screenshot staging paints only twice). */
  function draw(state, screen, best, snap = false) {
    resize();
    const w = canvas.width;
    const h = canvas.height;
    const player = state.cars[0];
    const scale = Math.min(w / VIEW.width, h / VIEW.height);
    camera.scale = scale;
    // Follow the player, leaning into its velocity so the road ahead shows.
    const lookX = player.x + player.vx * 0.28;
    const lookY = player.y + player.vy * 0.28;
    if (snap) {
      camera.x = lookX;
      camera.y = lookY;
    } else {
      camera.x += (lookX - camera.x) * 0.12;
      camera.y += (lookY - camera.y) * 0.12;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(scale, 0, 0, scale, w / 2 - camera.x * scale, h / 2 - camera.y * scale);

    drawWater();
    drawDocks();
    drawContainers();
    drawCranes();
    drawTrack(state);
    drawSkidMarks(state);
    drawSmoke(state);
    drawCars(state, screen);

    // HUD and screens live in screen space, over the world.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const uiScale = Math.min(w / VIEW.width, h / VIEW.height);
    ctx.save();
    ctx.scale(uiScale, uiScale);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_FINISH) drawFinish(state);
    else {
      drawHud(state, screen);
      if (screen === SCREEN_COUNTDOWN) drawCountdownLights(state);
    }
    drawMinimap(state);
    ctx.restore();
    drawVignette(w, h);
  }

  function drawWater() {
    const b = harbour.bounds;
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(b.minX - 500, b.minY - 500, b.maxX - b.minX + 1000, b.maxY - b.minY + 1000);
    // Moonlight ripples: short pale strokes scattered on the water.
    ctx.strokeStyle = 'rgba(140, 190, 230, 0.10)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 240; i += 1) {
      const x = b.minX - 400 + ((i * 173) % (b.maxX - b.minX + 800));
      const y = b.minY - 400 + ((i * 311) % (b.maxY - b.minY + 800));
      ctx.moveTo(x, y);
      ctx.lineTo(x + 26, y);
    }
    ctx.stroke();
  }

  function drawDocks() {
    // Concrete aprons hugging the track: big slabs the road runs through.
    ctx.fillStyle = PALETTE.dock;
    const b = harbour.bounds;
    ctx.fillRect(b.minX - 260, b.minY - 260, b.maxX - b.minX + 520, b.maxY - b.minY + 520);
    ctx.strokeStyle = PALETTE.dockLine;
    ctx.lineWidth = 3;
    for (let x = b.minX - 260; x < b.maxX + 260; x += 260) {
      ctx.beginPath();
      ctx.moveTo(x, b.minY - 260);
      ctx.lineTo(x, b.maxY + 260);
      ctx.stroke();
    }
    for (let y = b.minY - 260; y < b.maxY + 260; y += 260) {
      ctx.beginPath();
      ctx.moveTo(b.minX - 260, y);
      ctx.lineTo(b.maxX + 260, y);
      ctx.stroke();
    }
  }

  function drawContainers() {
    for (const c of harbour.containers) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      for (let x = -c.w / 2 + 12; x < c.w / 2; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, -c.h / 2);
        ctx.lineTo(x, c.h / 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawCranes() {
    for (const crane of harbour.cranes) {
      ctx.fillStyle = '#0e1620';
      ctx.fillRect(crane.x - 14, crane.y - 260, 28, 260);
      ctx.fillRect(crane.x - 14, crane.y - 260, 220, 22);
      ctx.fillStyle = PALETTE.lamp;
      ctx.beginPath();
      ctx.arc(crane.x + 200, crane.y - 238, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTrack(state) {
    const pts = TRACK.samples;
    const total = TRACK.total;
    // Asphalt: one wide stroke along the centreline, then a darker inner one.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = ROAD_HALF_WIDTH * 2;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphaltWear;
    ctx.lineWidth = ROAD_HALF_WIDTH * 2 - 26;
    ctx.stroke();
    // Edge lines: solid white, offset to each side of the road.
    for (const side of [-1, 1]) {
      ctx.strokeStyle = PALETTE.edgeWhite;
      ctx.lineWidth = 4;
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const h = TRACK.headings[i];
        const px = x + -Math.sin(h) * side * (ROAD_HALF_WIDTH - 5);
        const py = y + Math.cos(h) * side * (ROAD_HALF_WIDTH - 5);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.stroke();
    }
    // Dashed yellow centre line.
    ctx.strokeStyle = PALETTE.edgeYellow;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Red-white curbs on the sharpest corners, on the outside edge.
    for (let i = 0; i < total; i += 6) {
      const a = TRACK.headings[i];
      const b = TRACK.headings[wrapIndex(i + 12)];
      let diff = b - a;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) < 0.22) continue;
      const p = pts[i];
      const side = diff > 0 ? -1 : 1;
      const nx = -Math.sin(a) * side;
      const ny = Math.cos(a) * side;
      ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? PALETTE.curbRed : PALETTE.curbWhite;
      ctx.fillRect(p[0] + nx * ROAD_HALF_WIDTH - 7, p[1] + ny * ROAD_HALF_WIDTH - 7, 14, 14);
    }
    drawStartLine();
    drawLamps();
  }

  function drawStartLine() {
    const p = TRACK.samples[0];
    const h = TRACK.headings[0];
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    const rows = 2;
    const cols = 8;
    const cell = (ROAD_HALF_WIDTH * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f2f0e6' : '#141414';
        ctx.fillRect(-9 + r * 9, -ROAD_HALF_WIDTH + c * cell, 9, cell);
      }
    }
    ctx.restore();
  }

  function drawLamps() {
    for (const lamp of harbour.lamps) {
      ctx.fillStyle = PALETTE.lampGlow;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.lamp;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSkidMarks(state) {
    ctx.lineCap = 'round';
    for (const mark of state.skidMarks) {
      ctx.strokeStyle = `rgba(12, 12, 14, ${mark.alpha})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    }
  }

  function drawSmoke(state) {
    for (const puff of state.smoke) {
      const alpha = 0.28 * (1 - puff.age / 1.1);
      ctx.fillStyle = `rgba(200, 200, 205, ${alpha})`;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.size * (1 + puff.age), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCars(state, screen) {
    // Furthest first, so the leader paints over the pack where they overlap.
    const ordered = [...state.cars].sort((a, b) => a.raceDistance - b.raceDistance);
    for (const car of ordered) drawCar(car, screen);
  }

  function drawCar(car, screen) {
    const spec = car.spec;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Headlight cones first, under the body, so the road ahead glows.
    ctx.rotate(car.angle);
    const beam = ctx.createLinearGradient(CAR.length / 2, 0, CAR.length / 2 + 260, 0);
    beam.addColorStop(0, 'rgba(255, 240, 190, 0.20)');
    beam.addColorStop(1, 'rgba(255, 240, 190, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(CAR.length / 2 - 4, -8);
    ctx.lineTo(CAR.length / 2 + 260, -52);
    ctx.lineTo(CAR.length / 2 + 260, 52);
    ctx.lineTo(CAR.length / 2 - 4, 8);
    ctx.closePath();
    ctx.fill();
    // Body: a rounded rectangle with a nose, a roof and a spoiler.
    const w = CAR.width;
    const l = CAR.length;
    ctx.fillStyle = spec.color;
    roundRect(-l / 2, -w / 2, l, w, 8);
    ctx.fill();
    ctx.fillStyle = spec.roof;
    roundRect(-l / 2 + 9, -w / 2 + 5, l * 0.42, w - 10, 5);
    ctx.fill();
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(-l / 2 + 2, -2.5, l - 4, 5);
    // Spoiler at the tail, wider than the body.
    ctx.fillStyle = '#101216';
    ctx.fillRect(-l / 2 - 3, -w / 2 - 3, 6, w + 6);
    // Windshield and rear window.
    ctx.fillStyle = 'rgba(160, 210, 235, 0.85)';
    ctx.fillRect(l / 2 - 14, -w / 2 + 4, 5, w - 8);
    ctx.fillRect(-l / 2 + 12, -w / 2 + 4, 4, w - 8);
    // Wheels: four dark blocks that turn with the steering.
    ctx.fillStyle = '#0c0d0f';
    const wheelY = w / 2 - 2;
    ctx.fillRect(l / 2 - 12, -wheelY - 3, 10, 6);
    ctx.fillRect(l / 2 - 12, wheelY - 3, 10, 6);
    ctx.fillRect(-l / 2 + 3, -wheelY - 3, 10, 6);
    ctx.fillRect(-l / 2 + 3, wheelY - 3, 10, 6);
    // Brake lights flare when the car slows hard.
    if (car.braking) {
      ctx.fillStyle = 'rgba(255, 40, 30, 0.9)';
      ctx.fillRect(-l / 2 - 1, -w / 2 + 3, 4, 6);
      ctx.fillRect(-l / 2 - 1, w / 2 - 9, 4, 6);
    }
    // Player marker: a white ring so the eye finds its car at a glance.
    if (spec.player) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, l * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // Name tag above the car, always upright.
    ctx.save();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(spec.name, car.x, car.y - CAR.length * 0.62);
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHud(state, screen) {
    const player = state.cars[0];
    const speedKmh = Math.round(carSpeed(player) * SPEED_KMH);
    ctx.textBaseline = 'alphabetic';
    // Lap, top left, big enough to read at 768 px wide.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    roundRect(18, 14, 250, 96, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 34, 62);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    const best = player.bestLap === null ? '--:--.-' : frameTime(player.bestLap);
    ctx.fillText(`BEST ${best}`, 34, 94);
    // Position, top centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    roundRect(VIEW.width / 2 - 120, 14, 240, 96, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText(`${ordinal(player.position)} / ${state.cars.length}`, VIEW.width / 2, 62);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText(`RACE ${frameTime(state.time)}`, VIEW.width / 2, 94);
    // Speed, top right.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    roundRect(VIEW.width - 268, 14, 250, 96, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(String(speedKmh), VIEW.width - 96, 68);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText('km/h', VIEW.width - 34, 66);
    // Speed bar under the number.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(VIEW.width - 248, 88, 210, 8);
    ctx.fillStyle = speedKmh > 200 ? '#ff5a3c' : '#ffd23e';
    ctx.fillRect(VIEW.width - 248, 88, 210 * Math.min(1, speedKmh / 250), 8);
  }

  function drawCountdownLights(state) {
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2 - 90;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 12, 18, 0.6)';
    roundRect(cx - 150, cy - 66, 300, 132, 16);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      const lit = state.countdownLights >= 3 - i;
      ctx.fillStyle = lit ? '#ff3b30' : '#3a1512';
      ctx.beginPath();
      ctx.arc(cx - 84 + i * 84, cy, 30, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = 'rgba(255, 59, 48, 0.25)';
        ctx.beginPath();
        ctx.arc(cx - 84 + i * 84, cy, 42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText(state.countdownLights > 0 ? 'GET READY' : 'GO!', cx, cy + 92);
  }

  function drawTitle(state, best) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 12, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('TELUK SENJA  •  NIGHT HARBOUR RACE', VIEW.width / 2, 168);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillText('TELUK SENJA', VIEW.width / 2, 258);
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillText('SPRINT', VIEW.width / 2, 348);
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillStyle = '#cfe6ff';
    ctx.fillText('3 laps around the harbour  •  4 cars  •  drift the hairpin, mind the walls', VIEW.width / 2, 402);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px system-ui, sans-serif';
    ctx.fillText('Press SPACE or tap START to race', VIEW.width / 2, 470);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillStyle = '#9fb6c9';
    ctx.fillText('Arrows / WASD to steer  •  Up gas, Down brake  •  Space drifts  •  Touch buttons on screen', VIEW.width / 2, 512);
    if (best > 0) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(`Best lap: ${frameTime(best)}`, VIEW.width / 2, 556);
    }
  }

  function drawFinish(state) {
    const player = state.cars[0];
    const ordered = [...state.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText(player.position === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(player.position)}`, VIEW.width / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px system-ui, sans-serif';
    ctx.fillText('TELUK SENJA SPRINT  •  RESULTS', VIEW.width / 2, 200);
    ctx.textAlign = 'left';
    const x0 = VIEW.width / 2 - 300;
    let y = 258;
    ctx.font = '700 26px system-ui, sans-serif';
    ordered.forEach((car, i) => {
      const time = car.finishTime === null ? 'DNF' : frameTime(car.finishTime);
      const bestLap = car.bestLap === null ? '--:--.-' : frameTime(car.bestLap);
      ctx.fillStyle = car.spec.player ? '#ffd23e' : '#ffffff';
      ctx.fillText(`${ordinal(i + 1)}   ${car.spec.name}`, x0, y);
      ctx.textAlign = 'right';
      ctx.fillText(`${time}   •   best ${bestLap}`, x0 + 600, y);
      ctx.textAlign = 'left';
      y += 46;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cfe6ff';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('Press R or tap to race again', VIEW.width / 2, y + 40);
  }

  function drawMinimap(state) {
    const b = harbour.bounds;
    const mw = 210;
    const mh = 150;
    const mx = VIEW.width - mw - 18;
    const my = VIEW.height - mh - 18;
    const sx = mw / (b.maxX - b.minX + 320);
    const sy = mh / (b.maxY - b.minY + 320);
    const s = Math.min(sx, sy);
    const ox = mx + (mw - (b.maxX - b.minX + 320) * s) / 2;
    const oy = my + (mh - (b.maxY - b.minY + 320) * s) / 2;
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    roundRect(mx - 8, my - 8, mw + 16, mh + 16, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    TRACK.samples.forEach(([x, y], i) => {
      const px = ox + (x - b.minX + 160) * s;
      const py = oy + (y - b.minY + 160) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      const px = ox + (car.x - b.minX + 160) * s;
      const py = oy + (car.y - b.minY + 160) * s;
      ctx.fillStyle = car.spec.player ? '#ffffff' : car.spec.color;
      ctx.beginPath();
      ctx.arc(px, py, car.spec.player ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawVignette(w, h) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  return { draw, resize };
}
