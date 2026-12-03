// The ghost: a recording of one lap, replayed exactly, and the delta that
// is the whole game. A lap recording stores, per fixed step, where the car
// was and how far along the track it had got; the replay interpolates that
// by lap time, and the delta answers "how much sooner did I reach this
// point than my ghost did?" — a real measured number, never invented.

import { STEP } from './config.js';

/** An empty recording, filled by recordStep once a lap. */
export function createRecording() {
  return { steps: [], lapTime: 0, samples: 0 };
}

export function recordStep(recording, car, lapTime) {
  recording.steps.push({ x: car.x, y: car.y, angle: car.angle, s: car.s, t: lapTime });
  recording.samples += 1;
  recording.lapTime = lapTime;
}

/** Ghost pose at lap time `t` (interpolated between recorded steps). */
export function ghostAt(recording, t) {
  const steps = recording.steps;
  if (steps.length === 0) return null;
  if (t <= steps[0].t) return steps[0];
  const last = steps[steps.length - 1];
  if (t >= last.t) return last;
  let lo = 0;
  let hi = steps.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (steps[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = steps[lo];
  const b = steps[hi];
  const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angle: a.angle + (b.angle - a.angle) * f,
    s: a.s + (b.s - a.s) * f,
    t,
  };
}

/**
 * How long the ghost took to reach arc length `s`. The steps are
 * monotonic in s inside one lap, so a scan finds it. Returns null when
 * the ghost never got that far (it always has, after its first lap).
 */
export function ghostTimeAtS(recording, s) {
  const steps = recording.steps;
  for (let i = 0; i < steps.length; i += 1) {
    if (steps[i].s >= s) {
      if (i === 0) return steps[0].t;
      const a = steps[i - 1];
      const b = steps[i];
      const f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
      return a.t + (b.t - a.t) * f;
    }
  }
  return steps.length > 0 ? steps[steps.length - 1].t : null;
}

/**
 * Delta at the player's current progress: player lap time minus ghost
 * time at the same arc length. Negative means ahead of yourself.
 * Returns null until both have meaningful progress.
 */
export function deltaAt(recording, playerS, playerLapTime) {
  if (!recording || recording.samples < 30 || playerS < 60) return null;
  const ghostT = ghostTimeAtS(recording, playerS);
  if (ghostT === null) return null;
  return playerLapTime - ghostT;
}

/** Format a delta the way the HUD shows it: "-0.42s" / "+1.08s". */
export function formatDelta(delta) {
  if (delta === null || delta === undefined) return '--.--s';
  const sign = delta <= 0 ? '-' : '+';
  return `${sign}${Math.abs(delta).toFixed(2)}s`;
}

/** Format a lap/total time as "0:12.34". */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export { STEP };
