// The race: countdown, three laps against your ghost, and the finish.
// One state machine, shared by the live game and the staged screenshots,
// so a shot frame is a real moment of a real race, not a posed picture.
// The ghost is your best lap so far; beat it and the next lap's ghost is
// the lap you just drove. The first lap's ghost is a par lap: the
// autopilot's cautious lap, simulated once at boot.
//
// Clocks: the lap clock starts at the start line, not at the grid, and the
// ghost recording starts there too — so the delta compares like with like.

import { COUNTDOWN, GHOST_PACE, RACE_LAPS, STEP } from './config.js';
import { autopilotDrive, createCar, stepCar } from './car.js';
import { createRecording, deltaAt, formatDelta, formatTime, ghostAt, recordStep } from './ghost.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const LAP_FRACTION = 0.92; // how much of the circuit must be covered first
const LINE_FRACTION = 0.08; // ...before a line crossing counts as a lap

/** One full lap with the autopilot, recorded from the start line. */
export function simulateLap(track, pace) {
  const start = track.pointAt(track.total - 60);
  const car = createCar(track, start.x, start.y, start.angle);
  car.maxS = track.total - 60;
  const recording = createRecording();
  let lapTime = 0;
  let recordingLap = false;
  const limit = 60 * 180; // 180 s safety cap
  for (let step = 0; step < limit; step += 1) {
    stepCar(car, track, autopilotDrive(car, track, pace), STEP);
    const crossed = car.maxS > track.total * LAP_FRACTION && car.s < track.total * LINE_FRACTION;
    if (!recordingLap) {
      if (crossed) {
        recordingLap = true;
        car.maxS = 0;
        lapTime = 0;
      }
      continue;
    }
    if (crossed) break;
    lapTime += STEP;
    recordStep(recording, car, lapTime);
  }
  return recording;
}

export function createRace(track, random) {
  const state = {
    track,
    screen: SCREEN_TITLE,
    car: null,
    attract: null,
    ghostRecording: null,   // best lap so far (the ghost you chase)
    ghostPose: null,
    currentRecording: null, // the lap being driven now
    lap: 1,
    lapTime: 0,
    totalTime: 0,
    bestLap: null,          // best lap this session (seconds)
    storedBest: null,       // best lap from localStorage (seconds)
    delta: null,
    raceClock: false,       // true once the line is crossed in lap 1
    countdownT: 0,
    countdownLit: 0,
    ghostVerdict: null,
    parLapTime: 0,
    skids: [],
    particles: [],
    cameraFocus: null,
    coverZoom: 1,
    lapTimes: [],
  };

  function gridSpot() {
    const p = track.pointAt(track.total - 60);
    return { x: p.x, y: p.y, angle: p.angle };
  }

  function placeAtGrid() {
    const g = gridSpot();
    state.car = createCar(track, g.x, g.y, g.angle);
    state.car.s = track.total - 60;
    // maxS starts at the grid's arc length: the line is 60 units ahead,
    // so the first crossing counts as the start of lap 1 (not lap 2).
    state.car.maxS = track.total - 60;
    state.attract = createCar(track, g.x, g.y, g.angle);
    state.skids = [];
    state.particles = [];
    state.lap = 1;
    state.lapTime = 0;
    state.totalTime = 0;
    state.lapTimes = [];
    state.delta = null;
    state.ghostPose = null;
    state.currentRecording = createRecording();
    state.cameraFocus = null;
    state.coverZoom = 1;
    state.ghostVerdict = null;
    state.raceClock = false;
  }

  /** Build the par ghost once (a simulated cautious lap) and reset. */
  function reset(parGhost) {
    state.ghostRecording = parGhost;
    state.parLapTime = parGhost ? parGhost.lapTime : 0;
    placeAtGrid();
    state.screen = SCREEN_TITLE;
  }

  function startCountdown() {
    placeAtGrid();
    state.screen = SCREEN_COUNTDOWN;
    state.countdownT = 0;
    state.countdownLit = 1;
  }

  function finishLap() {
    const t = state.lapTime;
    state.lapTimes.push(t);
    if (state.bestLap === null || t < state.bestLap) state.bestLap = t;
    // A faster lap becomes the ghost for the next lap.
    if (state.ghostRecording === null || t < state.ghostRecording.lapTime) {
      state.ghostRecording = state.currentRecording;
    }
    state.currentRecording = createRecording();
    state.lapTime = 0;
    state.car.maxS = 0;
    state.lap += 1;
    return t;
  }

  function finishRace() {
    state.totalTime = state.lapTimes.reduce((a, b) => a + b, 0);
    const beat = state.bestLap !== null && state.bestLap < state.parLapTime;
    const gap = state.parLapTime - (state.bestLap || 0);
    state.ghostVerdict = {
      beat,
      line: beat
        ? `You beat your ghost by ${gap.toFixed(2)}s`
        : `Your ghost still leads by ${Math.abs(gap).toFixed(2)}s`,
    };
    state.screen = SCREEN_OVER;
  }

  /** One fixed step of the race. `drive` is the player's input (or the
   *  autopilot's, in a staged shot). Returns events for the caller. */
  function step(dt, drive) {
    const events = { lapComplete: false, finished: false, light: 0 };
    if (state.screen === SCREEN_TITLE) {
      // Attract mode: the cautious pace drives itself around the city.
      const auto = autopilotDrive(state.attract, track, GHOST_PACE);
      stepCar(state.attract, track, auto, dt);
      return events;
    }
    if (state.screen === SCREEN_COUNTDOWN) {
      const before = state.countdownLit;
      state.countdownT += dt;
      const t = state.countdownT;
      state.countdownLit = t < COUNTDOWN.lightSeconds ? 1
        : t < COUNTDOWN.lightSeconds * 2 ? 2
        : t < COUNTDOWN.lightSeconds * 3 ? 3 : 'GO';
      if (state.countdownLit !== before) events.light = state.countdownLit;
      // The ghost waits at the line while the lights run, as it does live.
      state.ghostPose = state.ghostRecording ? ghostAt(state.ghostRecording, 0) : null;
      if (t >= COUNTDOWN.lightSeconds * 3 + COUNTDOWN.goSeconds) {
        state.screen = SCREEN_PLAY;
        state.lapTime = 0;
      }
      return events;
    }
    if (state.screen !== SCREEN_PLAY) return events;

    const car = state.car;
    const prevX = car.x;
    const prevY = car.y;
    stepCar(car, track, drive, dt);
    const crossed = car.maxS > track.total * LAP_FRACTION && car.s < track.total * LINE_FRACTION;

    if (!state.raceClock) {
      // Still on the run-up: the clock starts at the line.
      if (crossed) {
        state.raceClock = true;
        state.lapTime = 0;
        car.maxS = 0;
      }
      return events;
    }

    state.lapTime += dt;
    recordStep(state.currentRecording, car, state.lapTime);

    // Skid marks + dust while drifting or off the road.
    if (car.drifting) {
      state.skids.push({ x1: prevX, y1: prevY, x2: car.x, y2: car.y, life: 0.8 });
      if (state.skids.length > 220) state.skids.shift();
    }
    if (car.offroad && car.speed > 120 && random.next() < 0.5) {
      state.particles.push({
        x: car.x + random.range(-14, 14),
        y: car.y + random.range(-14, 14),
        size: random.range(2, 5),
        life: 0.7,
        colour: '#8a97ad',
      });
    }
    for (const p of state.particles) p.life -= dt * 1.4;
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const m of state.skids) m.life -= dt * 0.06;

    // Ghost pose + delta at the player's progress.
    state.ghostPose = state.ghostRecording ? ghostAt(state.ghostRecording, state.lapTime) : null;
    state.delta = deltaAt(state.ghostRecording, car.s, state.lapTime);

    if (crossed) {
      finishLap();
      events.lapComplete = true;
      if (state.lap > RACE_LAPS) {
        finishRace();
        events.finished = true;
      }
    }
    return events;
  }

  return {
    state,
    reset,
    startCountdown,
    step,
    formatDelta,
    formatTime,
  };
}
