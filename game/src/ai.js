// The autopilot: one racing line every car can follow, driven by the player
// in the screenshot scenes and by the three rivals in every race. It looks
// ahead along the centreline, steers toward that point, and brakes early for
// corners it can see coming, so the field stays close for a whole race.
//
// Rubber-banding keeps the pack together: a rival far behind the player
// gets a little extra pace, one far ahead gives a little back. The gap is
// capped, so no rival ever teleports or drives impossibly fast.
import { CAR } from './config.js';
import { angleDiff } from './physics.js';
import { curvatureAhead, pointAhead } from './track.js';
import { carSpeed } from './car.js';

/** Drive input { throttle, steer, drift } for `car` chasing the racing line. */
export function autopilotDrive(car, playerDistance, random) {
  const speed = carSpeed(car);
  const lookahead = Math.round(10 + speed * 0.055);
  const target = pointAhead(car.trackIndex, lookahead);
  const wanted = Math.atan2(target.y - car.y, target.x - car.x);
  const turn = angleDiff(wanted, car.angle);
  const steer = Math.max(-1, Math.min(1, turn * 2.4));

  // Brake early for the corner ahead: the sharper it is, the slower the entry.
  const corner = curvatureAhead(car.trackIndex, lookahead + 26);
  let targetSpeed = CAR.maxSpeed * car.spec.skill;
  if (corner > 0.25) targetSpeed = Math.min(targetSpeed, 430 - (corner - 0.25) * 420);
  if (corner > 0.6) targetSpeed = Math.min(targetSpeed, 300);

  // Rubber-banding: stay near the player, never run away with the race.
  const gap = playerDistance - car.raceDistance;
  if (gap > 60) targetSpeed *= 1.1;
  else if (gap < -60) targetSpeed *= 0.92;

  // A touch of human wobble so no two rivals trace the same line.
  const throttle = speed < targetSpeed ? 1 : 0.25;
  return {
    throttle,
    steer: Math.max(-1, Math.min(1, steer + (random() - 0.5) * 0.04)),
    drift: Math.abs(turn) > 0.55 && speed > 300,
  };
}

/** The player's own drive in the screenshot scenes: the autopilot races for them. */
export function playerAutopilot(car, random) {
  return autopilotDrive(car, car.raceDistance, random);
}

/** Where the pack stands: sort cars by race distance, best first. */
export function rankCars(cars) {
  return [...cars].sort((a, b) => b.raceDistance - a.raceDistance);
}

/** Name a place for the HUD: 1st, 2nd, 3rd, 4th. */
export function ordinal(place) {
  return ['1st', '2nd', '3rd', '4th'][place - 1] ?? `${place}th`;
}
