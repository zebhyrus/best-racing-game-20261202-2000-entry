// Arcade car physics: one fixed step of a car that steers, accelerates,
// brakes and drifts. The car keeps a velocity vector separate from its
// heading, so a hard turn at speed slides the tail out instead of gripping
// like a train on rails; the slide is what leaves tyre marks and smoke.
//
// Walls are solid: a car that reaches the road edge is pushed back onto the
// asphalt and loses speed, it never passes through the barrier.
import { CAR, ROAD_HALF_WIDTH, WALL_SLACK } from './config.js';
import { nearestOnTrack, TRACK } from './track.js';

/**
 * Advance `car` one fixed step. `drive` is { throttle: -1..1, steer: -1..1,
 * drift: boolean } where throttle 1 is full gas and -1 full brake/reverse.
 * Returns events: { slipped, scraped, offRoad } for sound and marks.
 */
export function stepCar(car, drive, dt) {
  const events = { slipped: false, scraped: false, offRoad: false };
  const speed = Math.hypot(car.vx, car.vy);
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;

  // --- steering: sharper when slow, calmer flat-out, dead below a crawl ---
  const steerAuthority = Math.min(1, Math.abs(forwardSpeed) / 140);
  const speedCalm = 1 - 0.45 * Math.min(1, Math.abs(forwardSpeed) / CAR.maxSpeed);
  const turn = drive.steer * CAR.turnRate * steerAuthority * speedCalm;
  car.angle += turn * dt * Math.sign(forwardSpeed || 1);

  // --- longitudinal: gas, brake, reverse, drag ---
  let accel = 0;
  if (drive.throttle > 0) accel = CAR.accel * drive.throttle;
  else if (drive.throttle < 0) {
    accel = forwardSpeed > 12 ? -CAR.brake : -CAR.accel * 0.55;
  }
  const near = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  const offRoad = near.dist > ROAD_HALF_WIDTH;
  if (offRoad) {
    events.offRoad = true;
    // Gravel and dockside: heavy drag and a low speed cap.
    if (forwardSpeed > CAR.offTrackMax) accel -= CAR.offTrackDrag * forwardSpeed;
  }
  const drag = CAR.drag * forwardSpeed * Math.abs(forwardSpeed) / CAR.maxSpeed;
  let newForward = forwardSpeed + (accel - drag) * dt;
  newForward = Math.max(-CAR.maxReverse, Math.min(CAR.maxSpeed, newForward));
  if (offRoad && newForward > CAR.offTrackMax) newForward = CAR.offTrackMax;

  // --- lateral: the velocity eases toward the heading; drifting loosens it ---
  const drifting = drive.drift && Math.abs(forwardSpeed) > 240 && Math.abs(drive.steer) > 0.35;
  const grip = drifting ? CAR.driftGrip : CAR.grip;
  const blend = 1 - Math.exp(-grip * dt);
  const rightX = -forwardY;
  const rightY = forwardX;
  const lateralSpeed = car.vx * rightX + car.vy * rightY;
  const newLateral = lateralSpeed * (1 - blend);
  car.vx = forwardX * newForward + rightX * newLateral;
  car.vy = forwardY * newForward + rightY * newLateral;

  // A visible slide is a sideways speed the tyres cannot hold.
  const slip = Math.abs(newLateral);
  if (slip > 90 && Math.abs(newForward) > 200) events.slipped = true;
  car.slip = slip;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // --- the barrier: clamp the car onto the road edge and bleed its speed ---
  const after = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = after.index;
  const limit = ROAD_HALF_WIDTH + WALL_SLACK;
  if (after.dist > limit) {
    const p = TRACK.samples[after.index];
    const h = TRACK.headings[after.index];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const side = after.signed >= 0 ? 1 : -1;
    car.x = p[0] + nx * side * limit;
    car.y = p[1] + ny * side * limit;
    // Kill the velocity component pushing into the wall, keep the rest.
    const intoWall = car.vx * nx * side + car.vy * ny * side;
    if (intoWall > 0) {
      car.vx -= nx * side * intoWall * (1 + CAR.wallBounce);
      car.vy -= ny * side * intoWall * (1 + CAR.wallBounce);
    }
    events.scraped = true;
  }
  return events;
}

/** Push two overlapping cars apart and trade a little speed, bumper to bumper. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  const minDist = CAR.length * 0.82;
  if (dist >= minDist) return;
  const push = (minDist - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // The slower car is shoved along, the faster one is checked.
  const aAlong = a.vx * nx + a.vy * ny;
  const bAlong = b.vx * nx + b.vy * ny;
  const swap = (aAlong + bAlong) / 2;
  a.vx += nx * (swap - aAlong) * 0.4;
  a.vy += ny * (swap - aAlong) * 0.4;
  b.vx += nx * (swap - bAlong) * 0.4;
  b.vy += ny * (swap - bAlong) * 0.4;
}

/** Wrap an angle to (-PI, PI]. */
export function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
