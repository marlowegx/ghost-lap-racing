// The car: arcade physics with a drift that reads without sound.
// Position and heading live in world units; velocity splits into a forward
// speed and a lateral slide that grip bleeds away. Steering hard at speed
// slides the tail out, drops skid marks and costs a little speed — so a
// corner taken early and clean is faster than one taken late and sliding.

import { CAR, ROAD_HALF, STEP } from './config.js';

export function createCar(track, x, y, angle) {
  return {
    x,
    y,
    angle,
    speed: 0,
    latVel: 0,
    steer: 0,
    drifting: false,
    offroad: false,
    hint: -1,
    /** Arc length along the centreline; the lap logic watches it wrap. */
    s: 0,
    maxS: 0,
  };
}

/** Advance one fixed step. `drive` is { throttle, brake, steer } in [-1, 1]. */
export function stepCar(car, track, drive, dt) {
  const near = track.nearest(car.x, car.y, car.hint);
  car.hint = near.index;
  car.s = near.s;
  if (near.s > car.maxS && near.s - car.maxS < track.total / 2) car.maxS = near.s;
  car.offroad = near.dist > ROAD_HALF - 6;

  // Down is brake-then-reverse: while rolling forward it scrubs speed at
  // the brake rate; once nearly stopped it reverses. Up accelerates.
  // The autopilot brakes with drive.brake; the keyboard brakes with Down
  // (throttle -1): both land here.
  if (drive.throttle > 0) car.speed += drive.throttle * CAR.accel * dt;
  const braking = drive.brake > 0 || drive.throttle < 0;
  if (braking) {
    // Strong brake while rolling forward; reverse only once stopped and
    // only while Down is held — an autopilot brake never drives backwards.
    if (car.speed > 0) car.speed -= CAR.brake * dt;
    else if (drive.throttle < 0) car.speed -= CAR.reverseAccel * dt;
  }
  const drag = car.offroad ? CAR.offroadDrag : CAR.drag;
  car.speed -= car.speed * drag * dt;
  const cap = car.offroad ? Math.min(CAR.maxSpeed, CAR.offroadMax) : CAR.maxSpeed;
  if (car.speed > cap) car.speed = cap;
  if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;
  if (Math.abs(car.speed) < 4 && drive.throttle === 0) car.speed = 0;

  // Steering: less bite standing still, less at top speed; drifting turns
  // the nose further while the tail steps out.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  const topEase = 1 - Math.min(0.2, (Math.abs(car.speed) / CAR.maxSpeed) * 0.2);
  car.steer = drive.steer;
  const wantDrift = Math.abs(drive.steer) > 0.85 && car.speed > CAR.driftSpeed;
  car.drifting = wantDrift;
  const turn = drive.steer * CAR.steerRate * speedFactor * topEase * (wantDrift ? 1.35 : 1);
  car.angle += turn * dt * (car.speed < 0 ? -1 : 1);

  // Lateral slide: normal steering only turns the nose — grip keeps the
  // car on its line. Only a hard-steering car at speed steps its tail
  // out, and that slide is what the skid marks record.
  const sideX = Math.cos(car.angle + Math.PI / 2);
  const sideY = Math.sin(car.angle + Math.PI / 2);
  if (wantDrift) {
    car.latVel += drive.steer * car.speed * 0.9 * dt;
    car.latVel -= car.latVel * CAR.driftGrip * dt;
  } else {
    car.latVel -= car.latVel * CAR.grip * dt;
  }
  if (wantDrift) car.speed -= car.speed * 0.12 * dt;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  car.x += (fx * car.speed + sideX * car.latVel) * dt;
  car.y += (fy * car.speed + sideY * car.latVel) * dt;
}

/**
 * Autopilot: steer toward a lookahead point on the racing line and brake
 * for curvature ahead. `pace` picks how committed it is. Returns a drive
 * object in the same shape the keyboard produces, so shots and the live
 * game share one physics path.
 */
export function autopilotDrive(car, track, pace) {
  // Pure pursuit on the centreline: a short lookahead keeps the car on
  // its line through the sweepers (a long one cuts corners and runs wide),
  // and a firm steering gain converges it back after each bend.
  const look = 60 + Math.abs(car.speed) * 0.12;
  const target = track.pointAt(car.s + look);
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 3.5));
  // The committed pace attacks the duel corner: later braking, harder
  // steering, a real slide through the hairpin that leaves skid marks.
  const inZone = pace.aggressive && Math.abs(car.s - track.duelS) < 200;
  const effSteer = inZone ? Math.max(-1, Math.min(1, steer * 1.5)) : steer;
  // Target speed from the sharpest bend in the next stretch. Curvature
  // here is ~15 / turn-radius, so a hairpin reads ~0.075 and a gentle
  // bend ~0.015: only real corners cost speed, straights stay flat out.
  // The corner speed is also capped by what the car can actually turn:
  // yaw rate * radius, so the car holds the road instead of running wide.
  let worst = 0;
  for (let d = 40; d < 260; d += 40) {
    worst = Math.max(worst, track.pointAt(car.s + d).curve);
  }
  const cornerSpeed = 640 - Math.min(1, worst / 0.08) * 380;
  const yawCap = worst > 0.004 ? (3.0 * 15) / worst : CAR.maxSpeed;
  // Hold the target speed: brake above it, full throttle below it, coast
  // inside the band. The ghost's lower factor is the whole pace gap —
  // it tops out lower on every straight and carries less speed through
  // every corner, so the gap is a real measured difference, not a wobble.
  // In the duel zone the committed pace carries extra speed into the
  // hairpin and steers hard enough to slide: the skid marks are earned.
  const zoneBoost = inZone ? 1.12 : 1.0;
  const targetSpeed = Math.min(CAR.maxSpeed, cornerSpeed * pace.speedFactor * zoneBoost, yawCap);
  if (car.speed > targetSpeed + 15) return { throttle: 0, brake: 1, steer: effSteer };
  if (car.speed < targetSpeed - 15) return { throttle: 1, brake: 0, steer: effSteer };
  return { throttle: 0, brake: 0, steer: effSteer };
}

/** Speed in km/h for the HUD (world units * 0.5, tuned to feel right). */
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.5);
}

export { STEP };
