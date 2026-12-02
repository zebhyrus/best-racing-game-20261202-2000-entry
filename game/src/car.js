// A race car: where it is, how fast it is going, and how far through the
// race it has travelled. Race distance accumulates the centreline samples
// the car passes (negative while it still sits behind the start line), so
// the running order is one number and laps fall out of the start-line wraps.
import { CARS } from './config.js';
import { pointAhead, TRACK } from './track.js';

/** Place the four cars on the grid, two by two behind the start line. */
export function createCars() {
  const start = pointAhead(0, 0);
  const spacing = TRACK.length / TRACK.total;
  return CARS.map((spec, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const back = 70 + row * 62;
    const side = col === 0 ? -34 : 34;
    const x = start.x - Math.cos(start.heading) * back - Math.sin(start.heading) * side;
    const y = start.y - Math.sin(start.heading) * back + Math.cos(start.heading) * side;
    return {
      spec,
      x,
      y,
      angle: start.heading,
      vx: 0,
      vy: 0,
      slip: 0,
      trackIndex: TRACK.total - 1,
      prevIndex: TRACK.total - 1,
      raceDistance: -back / spacing,
      lap: 1,
      startCrossed: false,
      lapCrossed: false,
      finished: false,
      finishTime: null,
      lapStart: 0,
      lapTimes: [],
      bestLap: null,
      position: i + 1,
    };
  });
}

/** Speed in world units per second, for the HUD and the engine sound. */
export function carSpeed(car) {
  return Math.hypot(car.vx, car.vy);
}
