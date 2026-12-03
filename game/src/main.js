// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between title, countdown,
// play and finish; the ghost is the best lap so far, and beating it makes
// the next lap's ghost the lap just driven.
//
// ?seed=N fixes the city. ?shot=start|play|end|go (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady (plus window.__shotInfo with the measured numbers)
// for a screenshot.

import { BEST_KEY, GHOST_PACE, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createRace, simulateLap } from './race.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESET, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { drawHud } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = createTrack(random);
const race = createRace(track, random);
const renderer = createRenderer(canvas);
const audio = createAudio();

// The par ghost: one simulated cautious lap, the rival for lap 1.
const parGhost = simulateLap(track, GHOST_PACE);
race.reset(parGhost);

function readBest() {
  try {
    const value = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts one visit.
  }
}

race.state.storedBest = readBest();
if (race.state.storedBest !== null) race.state.bestLap = race.state.storedBest;

function runShot(name) {
  const scene = stageShot(name, race, track);
  window.__shotInfo = scene.info;
  status.textContent = `Shot ${name}: delta ${scene.info.delta}, lap ${scene.info.lap}.`;
  let painted = 0;
  function paint() {
    renderer.draw(race.state, scene.screen);
    const ctx = canvas.getContext('2d');
    drawHud(ctx, race.state, scene.screen, canvas.clientWidth, canvas.clientHeight);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let paused = false;
  let accumulator = 0;
  let last = performance.now();
  let lastLight = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    race.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastLight = 1;
    accumulator = 0;
    announce('Lights out soon. Beat your ghost.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.idle();
    audio.finish();
    const best = race.state.bestLap;
    if (best !== null && (race.state.storedBest === null || best < race.state.storedBest)) {
      race.state.storedBest = best;
      saveBest(best);
    }
    announce(`Finished. Best lap ${best !== null ? best.toFixed(2) : 'none'}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESET && screen !== SCREEN_TITLE) {
      audio.idle();
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startRace();
    } else if (actions & ACTION_PAUSE && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      paused = !paused;
      announce(paused ? 'Paused.' : 'Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (!paused && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
      while (accumulator >= STEP && !paused && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        const drive = screen === SCREEN_PLAY ? input.drive() : { throttle: 0, brake: 0, steer: 0 };
        const events = race.step(STEP, drive);
        accumulator -= STEP;
        if (events.light && events.light !== lastLight) {
          lastLight = events.light;
          if (events.light === 'GO') audio.goBeep();
          else audio.countBeep();
        }
        if (screen === SCREEN_COUNTDOWN && race.state.screen === SCREEN_PLAY) screen = SCREEN_PLAY;
        if (events.finished) endRace();
      }
    } else {
      accumulator = 0;
    }
    if (screen === SCREEN_PLAY) audio.engine(race.state.car.speed, race.state.car.drifting);
    else if (screen !== SCREEN_COUNTDOWN) audio.idle();
    race.state.paused = paused;
    renderer.draw(race.state, screen);
    const ctx = canvas.getContext('2d');
    drawHud(ctx, race.state, screen, canvas.clientWidth, canvas.clientHeight);
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Ghost Lap. Press Enter to race your ghost.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
