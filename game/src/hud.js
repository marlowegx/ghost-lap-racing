// The HUD: lap, speed, and the one number that matters — the delta
// against your ghost, drawn giant. The interface stays off the road: all
// panels hug the frame edges, and the delta sits in the empty dark band
// below the duel, never over the asphalt. Sentence case, one face, no
// decoration that does not carry information.

import { PALETTE, RACE_LAPS, VIEW } from './config.js';
import { formatDelta, formatTime } from './ghost.js';
import { speedKmh } from './car.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(11, 18, 32, 0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(147, 165, 187, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour, weight, align) {
  ctx.fillStyle = colour;
  ctx.font = `${weight || 600} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, state, screen, width, height) {
  const car = state.car;
  const scaleX = width / VIEW.width;
  const scaleY = height / VIEW.height;
  ctx.save();
  ctx.scale(scaleX, scaleY);

  if (screen === SCREEN_TITLE) {
    // Title over the attract-mode drive: the game, not a menu, is the hero.
    ctx.fillStyle = 'rgba(7, 13, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text(ctx, 'GHOST LAP', VIEW.width / 2, 250, 110, PALETTE.ink, 900, 'center');
    text(ctx, 'Beat yourself.', VIEW.width / 2, 306, 34, PALETTE.ghost, 600, 'center');
    text(ctx, 'Three laps against the ghost of your best lap. Your rival is you.',
      VIEW.width / 2, 352, 22, PALETTE.muted, 500, 'center');
    if (state.bestLap) {
      text(ctx, `Your best lap: ${formatTime(state.bestLap)}`, VIEW.width / 2, 396, 22, PALETTE.windowAmber, 600, 'center');
    }
    text(ctx, 'Arrows or WASD to drive · Enter to race · R to reset',
      VIEW.width / 2, 470, 20, PALETTE.ink, 500, 'center');
    ctx.restore();
    return;
  }

  // Lap counter, top-left.
  panel(ctx, 18, 16, 218, 96);
  text(ctx, `Lap ${Math.min(state.lap, RACE_LAPS)}/${RACE_LAPS}`, 36, 58, 34, PALETTE.ink, 800);
  text(ctx, `Lap ${formatTime(state.lapTime)}`, 36, 88, 18, PALETTE.muted, 500);
  text(ctx, `Best ${formatTime(state.bestLap)}`, 140, 88, 18, PALETTE.windowAmber, 600);

  // Speed, top-right: the number and its unit sit side by side, never
  // on top of each other.
  panel(ctx, VIEW.width - 218, 16, 200, 96);
  const speedText = String(speedKmh(car));
  text(ctx, speedText, VIEW.width - 92, 76, 56, PALETTE.ink, 800, 'right');
  text(ctx, 'km/h', VIEW.width - 82, 76, 20, PALETTE.muted, 500, 'left');

  // Lap progress bar, top-centre: yellow dot is you, cyan dot is the ghost.
  const barX = VIEW.width / 2 - 190;
  const barY = 34;
  const barW = 380;
  ctx.fillStyle = 'rgba(11, 18, 32, 0.82)';
  ctx.beginPath();
  ctx.roundRect(barX - 10, barY - 12, barW + 20, 30, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(147, 165, 187, 0.4)';
  ctx.fillRect(barX, barY, barW, 5);
  const progress = state.track ? (car.s / state.track.total) : 0;
  const px = barX + progress * barW;
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(px, barY + 2, 7, 0, Math.PI * 2);
  ctx.fill();
  let gx = -1;
  if (state.ghostPose) {
    gx = barX + ((state.ghostPose.s || 0) / state.track.total) * barW;
    ctx.fillStyle = PALETTE.ghost;
    ctx.beginPath();
    ctx.arc(gx, barY + 2, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // The two labels never share a line: yours below the bar, the ghost's
  // above it, so they cannot collide when the cars run together.
  text(ctx, 'you', px, barY + 32, 13, PALETTE.player, 700, 'center');
  if (state.ghostPose) text(ctx, 'ghost', gx, barY - 14, 13, PALETTE.ghost, 700, 'center');

  // The giant delta, bottom-centre: the memorable number.
  if ((screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) && state.delta !== null && state.delta !== undefined) {
    const ahead = state.delta <= 0;
    const colour = ahead ? PALETTE.deltaGood : PALETTE.deltaBad;
    panel(ctx, VIEW.width / 2 - 235, VIEW.height - 138, 470, 118);
    text(ctx, formatDelta(state.delta), VIEW.width / 2, VIEW.height - 62, 78, colour, 900, 'center');
    text(ctx, ahead ? 'vs GHOST — you are ahead' : 'vs GHOST — you are behind',
      VIEW.width / 2, VIEW.height - 32, 22, PALETTE.ghost, 700, 'center');
  }

  // Countdown lights, top-centre, big enough to feel like a start.
  if (screen === SCREEN_COUNTDOWN) {
    const lit = state.countdownLit; // 0..3, then 'GO'
    const cx = VIEW.width / 2;
    const cy = 190;
    for (let i = 0; i < 3; i += 1) {
      const on = lit === 'GO' || lit > i;
      ctx.beginPath();
      ctx.arc(cx - 110 + i * 110, cy, 44, 0, Math.PI * 2);
      ctx.fillStyle = on ? (lit === 'GO' ? '#2fe38c' : '#ff3b30') : 'rgba(147, 165, 187, 0.25)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(238, 243, 248, 0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (lit === 'GO') {
      text(ctx, 'GO!', cx, cy + 130, 110, PALETTE.deltaGood, 900, 'center');
    }
  }

  // Finish panel: the result, with the ghost comparison as the verdict.
  if (screen === SCREEN_OVER) {
    ctx.fillStyle = 'rgba(7, 13, 24, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(ctx, VIEW.width / 2 - 330, 150, 660, 380);
    text(ctx, 'FINISH', VIEW.width / 2, 220, 64, PALETTE.ink, 900, 'center');
    text(ctx, `Total ${formatTime(state.totalTime)}`, VIEW.width / 2, 272, 30, PALETTE.muted, 600, 'center');
    text(ctx, `Best lap ${formatTime(state.bestLap)}`, VIEW.width / 2, 312, 26, PALETTE.windowAmber, 700, 'center');
    if (state.ghostVerdict) {
      const good = state.ghostVerdict.beat;
      text(ctx, state.ghostVerdict.line, VIEW.width / 2, 372, 34,
        good ? PALETTE.deltaGood : PALETTE.deltaBad, 800, 'center');
    }
    text(ctx, 'Your ghost is now faster. Race it again.',
      VIEW.width / 2, 420, 22, PALETTE.muted, 500, 'center');
    text(ctx, 'Enter to race again', VIEW.width / 2, 486, 22, PALETTE.ink, 600, 'center');
  }

  // Pause overlay, drawn over the race without hiding it.
  if (state.paused) {
    ctx.fillStyle = 'rgba(7, 13, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text(ctx, 'Paused', VIEW.width / 2, VIEW.height / 2 - 10, 56, PALETTE.ink, 900, 'center');
    text(ctx, 'Press P to keep racing', VIEW.width / 2, VIEW.height / 2 + 34, 22, PALETTE.muted, 500, 'center');
  }

  ctx.restore();
}
