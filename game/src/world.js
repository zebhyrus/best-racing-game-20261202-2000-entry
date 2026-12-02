// The race itself: the four cars, the clock, the laps and the marks they
// leave on the road. One fixed step advances every car, counts the laps as
// cars wrap past the start line, and keeps the tyre marks and drift smoke
// the renderer draws. Nothing here touches the screen or the keyboard.
import { CAR, COUNTDOWN_STEP, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createCars, carSpeed } from './car.js';
import { stepCar, collideCars } from './physics.js';
import { autopilotDrive } from './ai.js';
import { TRACK } from './track.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;

const MAX_SKID_MARKS = 700;
const MAX_SMOKE = 160;

/** A fresh race: cars on the grid, lights about to count down. */
export function createWorld(seed) {
  const random = createRandom(seed);
  const state = {
    cars: createCars(),
    random,
    time: 0,
    countdown: 0,
    countdownLights: 3,
    racing: false,
    finished: false,
    skidMarks: [],
    smoke: [],
    events: 0,
  };
  return state;
}

/** Back to the grid for a new race with the same seed. */
export function resetWorld(state, seed) {
  const fresh = createWorld(seed);
  Object.assign(state, fresh);
}

/** The player car: the sunset-orange car, first in the list. */
export function playerCar(state) {
  return state.cars[0];
}

/**
 * Advance the race one fixed step. `drive` is the player's input; the three
 * rivals drive themselves. Before the lights go green the cars hold still.
 * Returns event flags for the lap just completed or the race just finished.
 */
export function stepWorld(state, drive, dt = STEP) {
  let events = 0;
  state.time += dt;

  if (!state.racing) {
    state.countdown += dt;
    const lit = 3 - Math.floor(state.countdown / COUNTDOWN_STEP);
    state.countdownLights = Math.max(0, lit);
    if (state.countdown >= COUNTDOWN_STEP * 3) {
      state.racing = true;
      state.countdownLights = 0;
      for (const car of state.cars) car.lapStart = state.time;
    }
    return events;
  }

  const player = playerCar(state);
  for (let i = 0; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    if (car.finished) continue;
    const input = i === 0 ? drive : autopilotDrive(car, player.raceDistance, state.random);
    const prevIndex = car.trackIndex;
    const fx = stepCar(car, input, dt);
    updateRaceDistance(car, prevIndex);
    if (fx.slipped) leaveSkidMark(state, car);
    if (fx.slipped && state.smoke.length < MAX_SMOKE) {
      state.smoke.push({ x: car.x, y: car.y, age: 0, size: 14 + state.random() * 10 });
    }
    if (fx.scraped && state.smoke.length < MAX_SMOKE) {
      state.smoke.push({ x: car.x, y: car.y, age: 0, size: 10 + state.random() * 6 });
    }
    if (car.lap > LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = state.time;
      if (i === 0) events |= EVENT_FINISH;
    }
  }

  // Bumper-to-bumper contact between every pair.
  for (let a = 0; a < state.cars.length; a += 1) {
    for (let b = a + 1; b < state.cars.length; b += 1) {
      collideCars(state.cars[a], state.cars[b]);
    }
  }

  // Lap times and the running order. Finished cars keep the order they
  // crossed the line in (their distance stops growing when they stop); the
  // rest are ordered by how far through the race they have travelled.
  for (const car of state.cars) {
    if (car.lapCrossed) {
      const lapTime = state.time - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = state.time;
      car.lapCrossed = false;
      if (car === player) events |= EVENT_LAP;
    }
  }
  const ordered = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceDistance - a.raceDistance;
  });
  ordered.forEach((car, i) => {
    car.position = i + 1;
  });
  if (player.finished) state.finished = true;

  // Age the smoke out; tyre marks stay until the cap trims the oldest.
  for (const puff of state.smoke) puff.age += dt;
  state.smoke = state.smoke.filter((puff) => puff.age < 1.1);
  return events;
}

/**
 * Fold the centreline samples a car passed into its race distance, and
 * count the lap when the start line wraps from the end of the loop to the
 * start of it. A car that reverses over the line loses the lap again.
 */
function updateRaceDistance(car, prevIndex) {
  let delta = car.trackIndex - prevIndex;
  const total = TRACK.total;
  if (delta > total / 2) delta -= total;
  if (delta < -total / 2) delta += total;
  car.raceDistance += delta;
  if (prevIndex > total * 0.8 && car.trackIndex < total * 0.2) {
    // The grid sits behind the line: the first crossing starts lap 1, it
    // does not finish one. Every crossing after that completes a lap.
    if (!car.startCrossed) car.startCrossed = true;
    else {
      car.lap += 1;
      car.lapCrossed = true;
    }
  } else if (prevIndex < total * 0.2 && car.trackIndex > total * 0.8) {
    if (car.startCrossed && car.lap > 1) car.lap -= 1;
  }
  car.prevIndex = car.trackIndex;
}

/** Two dark arcs behind a sliding car's rear wheels. */
function leaveSkidMark(state, car) {
  const rearX = car.x - Math.cos(car.angle) * (CAR.length / 2);
  const rearY = car.y - Math.sin(car.angle) * (CAR.length / 2);
  const sideX = -Math.sin(car.angle);
  const sideY = Math.cos(car.angle);
  for (const side of [-1, 1]) {
    const x = rearX + sideX * side * (CAR.width / 2 - 4);
    const y = rearY + sideY * side * (CAR.width / 2 - 4);
    const last = state.skidMarks[state.skidMarks.length - 1];
    if (last && last.side === side && Math.hypot(x - last.x2, y - last.y2) < 4) {
      last.x2 = x;
      last.y2 = y;
      continue;
    }
    state.skidMarks.push({ x1: x, y1: y, x2: x, y2: y, side, alpha: 0.85 });
  }
  while (state.skidMarks.length > MAX_SKID_MARKS) state.skidMarks.shift();
}
