// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// countdown, play and finish.
//
// ?seed=N fixes the race. ?shot=start|play|end (with &seed=N and &at=N for
// play) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, CAR, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, resetWorld, stepWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_FINISH } from './render.js';
import { stageShot } from './shots.js';
import { carSpeed } from './car.js';
import { TRACK, nearestOnTrack, pointAhead } from './track.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const atParam = Number.parseFloat(params.get('at') ?? '');
const at = Number.isFinite(atParam) && atParam > 0 ? atParam : undefined;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createWorld(seed);

// Debug handle for playtesting: the live race state plus the track lookup,
// so a test can check lap counting, positions and wall distance from outside.
window.__debugRace = { state, TRACK, nearestOnTrack, pointAhead };
const renderer = createRenderer(canvas, createRandom(seed ^ 0x9e3779b9));
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  // Screenshots are of the game alone: the touch buttons stay for players, not for the judge.
  const touch = document.getElementById('touch');
  if (touch) touch.style.display = 'none';
  const scene = stageShot(name, state, at);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, scene.best, true);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const startButton = document.getElementById('btn-start');
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastLights = 3;
  let playerFinished = false;
  let finishTimer = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    resetWorld(state, Math.floor(Math.random() * 4294967296));
    accumulator = 0;
    lastLights = 3;
    playerFinished = false;
    finishTimer = 0;
    screen = SCREEN_COUNTDOWN;
    announce('Get ready. Three lights, then go.');
  }

  function finishRace() {
    screen = SCREEN_FINISH;
    const player = state.cars[0];
    if (player.bestLap !== null && (best === 0 || player.bestLap < best)) {
      best = player.bestLap;
      saveBest(best);
    }
    audio.finishFanfare();
    audio.mute();
    announce(`Finished ${player.position === 1 ? 'first' : `in place ${player.position}`} of 4.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_FINISH || screen === SCREEN_COUNTDOWN)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_FINISH) startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_TITLE;
      audio.mute();
      announce('Paused. Press Space to race again.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const drive = input.drive();
    const player = state.cars[0];
    player.braking = input.braking();
    const events = stepWorld(state, drive, STEP);
    if (state.countdownLights !== lastLights) {
      audio.countdownBeep(state.countdownLights);
      lastLights = state.countdownLights;
    }
    if (screen === SCREEN_COUNTDOWN && state.racing) {
      screen = SCREEN_PLAY;
      announce('Go! Three laps.');
    }
    if (events & EVENT_LAP) {
      const player = state.cars[0];
      announce(`Lap ${player.lap} of ${LAPS}. Best ${player.bestLap === null ? '' : player.bestLap.toFixed(1)}`);
    }
    // The player crossing the line does not end the race at once: the rest
    // of the field gets up to 12 seconds to cross it too, so the results
    // show real times instead of DNFs for cars half a second behind.
    if (events & EVENT_FINISH) {
      playerFinished = true;
      finishTimer = 0;
      announce('Finished! Waiting for the rest of the field.');
    }
    if (playerFinished) {
      finishTimer += STEP;
      if (state.cars.every((car) => car.finished) || finishTimer > 12) finishRace();
    }
    audio.update(carSpeed(player), CAR.maxSpeed, player.slip > 90);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // The START button is for the title and results screens only: during a
    // race it would sit on the road in the middle of the screen.
    if (startButton) {
      startButton.style.display = (screen === SCREEN_TITLE || screen === SCREEN_FINISH) ? 'flex' : 'none';
    }
    renderer.draw(state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting cars drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_TITLE;
      audio.mute();
    }
  });

  announce('Teluk Senja Sprint. Press Space or tap START to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
