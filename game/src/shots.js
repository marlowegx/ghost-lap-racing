// The screenshot scenes behind ?shot=start|play|end|go. Each one plays the
// real race forward from a fresh start for a fixed number of steps, driven
// by the autopilot, so the frame is what a real race looks like and the
// same seed always gives the same frame. Nothing here is posed: the cover
// delta is the measured gap between the ghost's lap and the lap being
// driven, read out of the race state at the frozen step.

import { GHOST_PACE, PLAYER_PACE, STEP } from './config.js';
import { autopilotDrive } from './car.js';
import { ghostAt } from './ghost.js';
import { simulateLap } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** Drive the countdown to its end (the car waits at the grid). */
function runCountdown(race) {
  const idle = { throttle: 0, brake: 0, steer: 0 };
  for (let i = 0; i < 60 * 10; i += 1) {
    race.step(STEP, idle);
    if (race.state.screen === SCREEN_PLAY) return;
  }
}

/**
 * Drive laps with the autopilot until `stopAt(state)` is true.
 * Laps 1-2 use the ghost pace (they become the ghost); lap 3 uses the
 * committed player pace, so the cover shows a real, faster lap.
 */
function driveUntil(race, track, stopAt) {
  for (let i = 0; i < 60 * 240; i += 1) {
    const lap = race.state.lap;
    const pace = lap >= 3 ? PLAYER_PACE : GHOST_PACE;
    race.step(STEP, autopilotDrive(race.state.car, track, pace));
    if (race.state.screen === SCREEN_OVER) return true;
    if (stopAt(race.state)) return true;
  }
  return false;
}

function infoOf(race) {
  const s = race.state;
  return {
    delta: s.delta,
    lap: s.lap,
    lapTime: s.lapTime,
    ghostLapTime: s.ghostRecording ? s.ghostRecording.lapTime : null,
    totalTime: s.totalTime,
    bestLap: s.bestLap,
    verdict: s.ghostVerdict ? s.ghostVerdict.line : null,
    screen: s.screen,
  };
}

/**
 * Set `race` to the named scene and return the screen to draw over it plus
 * the measured info for the shot (delta, lap times, verdict).
 */
export function stageShot(name, race, track) {
  const parGhost = simulateLap(track, GHOST_PACE);
  race.reset(parGhost);

  if (name === 'go') {
    race.startCountdown();
    const idle = { throttle: 0, brake: 0, steer: 0 };
    for (let i = 0; i < 60 * 10; i += 1) {
      race.step(STEP, idle);
      if (race.state.countdownLit === 'GO') break;
    }
    // The ghost waits at the line, as the live game shows it at GO.
    race.state.ghostPose = ghostAt(parGhost, 0);
    const g = track.pointAt(track.total - 60);
    race.state.cameraFocus = { x: g.x, y: g.y };
    race.state.coverZoom = 1.15;
    return { screen: SCREEN_COUNTDOWN, info: infoOf(race) };
  }

  if (name === 'end') {
    race.startCountdown();
    runCountdown(race);
    driveUntil(race, track, () => race.state.screen === SCREEN_OVER);
    const st = track.start;
    race.state.cameraFocus = { x: st.x, y: st.y };
    race.state.coverZoom = 1.0;
    return { screen: SCREEN_OVER, info: infoOf(race) };
  }

  if (name === 'play') {
    race.startCountdown();
    runCountdown(race);
    driveUntil(race, track, (s) => s.lap === 3 && s.raceClock && s.car.s >= track.total * 0.35);
    race.state.coverZoom = 1.0;
    return { screen: SCREEN_PLAY, info: infoOf(race) };
  }

  // Default: 'start' — the cover. Freeze in lap 3 at the duel corner,
  // camera pulled in close on the midpoint of the player and the ghost.
  race.startCountdown();
  runCountdown(race);
  driveUntil(race, track, (s) => s.lap === 3 && s.raceClock && s.car.s >= track.duelS);
  const s = race.state;
  if (s.ghostPose) {
    s.cameraFocus = {
      x: (s.car.x + s.ghostPose.x) / 2,
      y: (s.car.y + s.ghostPose.y) / 2,
    };
  }
  s.coverZoom = 1.6;
  return { screen: SCREEN_PLAY, info: infoOf(race) };
}
