// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh race for a fixed number of steps, steered by
// the autopilot, so the frame is what a short game really looks like and the
// same seed always gives the same frame. ?shot=play&at=SECONDS picks how far
// into the race the mid-race frame is taken.
import { STEP } from './config.js';
import { stepWorld } from './world.js';
import { playerAutopilot } from './ai.js';
import { SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_FINISH } from './render.js';

const START_SECONDS = 1.7;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 220;
const SAMPLE = STEP;

/** Run the countdown lights and the race forward `seconds` of autopilot. */
function raceForward(state, seconds) {
  for (let t = 0; t < seconds; t += SAMPLE) {
    const drive = state.racing ? playerAutopilot(state.cars[0], state.random) : { throttle: 0, steer: 0, drift: false };
    stepWorld(state, drive, SAMPLE);
    // The end scene waits for the whole field, not just the player.
    if (state.cars.every((car) => car.finished)) break;
  }
}

/**
 * Set `state` to the named scene (start, play or end) and return the screen
 * to draw over it and the best lap to show. `at` overrides the play time.
 */
export function stageShot(name, state, at) {
  if (name !== 'play' && name !== 'end') {
    for (let t = 0; t < START_SECONDS; t += SAMPLE) {
      stepWorld(state, { throttle: 0, steer: 0, drift: false }, SAMPLE);
    }
    return { screen: SCREEN_COUNTDOWN, best: 0 };
  }
  const seconds = name === 'end' ? END_LIMIT_SECONDS : (at ?? PLAY_SECONDS);
  raceForward(state, seconds);
  if (state.cars[0].finished) return { screen: SCREEN_FINISH, best: state.cars[0].bestLap ?? 0 };
  return { screen: SCREEN_PLAY, best: state.cars[0].bestLap ?? 0 };
}
