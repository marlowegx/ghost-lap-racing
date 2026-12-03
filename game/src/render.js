// The renderer: one canvas, one night city. Everything is drawn from the
// world state each frame — no pre-rendered images, no network. The camera
// follows the player with a lookahead; the cover shot zooms closer so the
// duel fills the frame. Cars are drawn as seen from above: body, roof,
// windshield, headlights with a light cone, red taillights. The ghost is
// the same shape in transparent cyan, so the two cars read as one driver
// racing himself.

import { CAR, PALETTE, ROAD_HALF, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = VIEW.width;
  let height = VIEW.height;
  let scale = 1;
  let camX = 0;
  let camY = 0;
  let zoom = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = Math.max(320, Math.round(rect.width));
    height = Math.max(240, Math.round(rect.height));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(width / VIEW.width, height / VIEW.height);
  }
  resize();
  window.addEventListener('resize', resize);

  function setCamera(focusX, focusY, wantZoom) {
    zoom = wantZoom;
    camX = focusX - (width / scale / zoom) / 2;
    camY = focusY - (height / scale / zoom) / 2;
  }

  function drawTrack(state) {
    const track = state.track;
    ctx.save();
    ctx.fillStyle = PALETTE.night;
    ctx.fillRect(camX - 40, camY - 40, width / scale / zoom + 80, height / scale / zoom + 80);

    // City blocks with lit windows.
    for (const block of track.blocks) {
      if (block.x > camX + width / scale / zoom + 60 || block.x + block.w < camX - 60) continue;
      if (block.y > camY + height / scale / zoom + 60 || block.y + block.h < camY - 60) continue;
      ctx.fillStyle = PALETTE.block;
      ctx.fillRect(block.x, block.y, block.w, block.h);
      for (const win of block.windows) {
        ctx.fillStyle = win.amber ? PALETTE.windowAmber : PALETTE.windowCyan;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(win.x, win.y, 7, 5);
      }
      ctx.globalAlpha = 1;
    }

    // Road: curb, asphalt, dashed centre line.
    const pts = track.samples;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = PALETTE.curb;
    ctx.lineWidth = ROAD_HALF * 2 + 14;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphaltInner;
    ctx.lineWidth = ROAD_HALF * 2 - 26;
    ctx.stroke();
    ctx.setLineDash([34, 44]);
    ctx.strokeStyle = PALETTE.centreDash;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Checkered start/finish band at s = 0: two rows of squares across the road.
    const st = track.start;
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.angle);
    for (let r = -5; r < 5; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f2f5f8' : '#10151f';
        ctx.fillRect(c * 12 - 12, r * 13, 12, 13);
      }
    }
    ctx.restore();

    // Hairpin chevrons: yellow arrows on the outside of the duel corner.
    const hp = track.pointAt(track.duelS);
    ctx.save();
    ctx.translate(hp.x, hp.y);
    ctx.rotate(hp.angle);
    ctx.fillStyle = PALETTE.chevron;
    ctx.globalAlpha = 0.9;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(46 + i * 26, -16);
      ctx.lineTo(62 + i * 26, 0);
      ctx.lineTo(46 + i * 26, 16);
      ctx.lineTo(46 + i * 26, 8);
      ctx.lineTo(56 + i * 26, 0);
      ctx.lineTo(46 + i * 26, -8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // Streetlights: amber glow on both edges.
    for (const lamp of track.lamps) {
      if (lamp.x < camX - 80 || lamp.x > camX + width / scale / zoom + 80) continue;
      if (lamp.y < camY - 80 || lamp.y > camY + height / scale / zoom + 80) continue;
      const g = ctx.createRadialGradient(lamp.x, lamp.y, 2, lamp.x, lamp.y, 46);
      g.addColorStop(0, 'rgba(255, 196, 77, 0.55)');
      g.addColorStop(1, 'rgba(255, 196, 77, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.windowAmber;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSkids(state) {
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const mark of state.skids) {
      ctx.globalAlpha = mark.life;
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCarShape(x, y, angle, colour, ghost) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (ghost) ctx.globalAlpha = 0.55;
    // Headlight cone (night): a soft wedge ahead of the car.
    const cone = ctx.createLinearGradient(CAR.length / 2, 0, CAR.length / 2 + 150, 0);
    cone.addColorStop(0, ghost ? 'rgba(89, 227, 255, 0.20)' : 'rgba(255, 233, 168, 0.28)');
    cone.addColorStop(1, 'rgba(255, 233, 168, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(CAR.length / 2, -8);
    ctx.lineTo(CAR.length / 2 + 150, -52);
    ctx.lineTo(CAR.length / 2 + 150, 52);
    ctx.lineTo(CAR.length / 2, 8);
    ctx.closePath();
    ctx.fill();
    // Body.
    ctx.fillStyle = colour;
    roundedRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    ctx.fill();
    ctx.strokeStyle = ghost ? 'rgba(238, 243, 248, 0.85)' : '#10151f';
    ctx.lineWidth = ghost ? 1.5 : 2;
    if (ghost) ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Roof + windshield.
    ctx.fillStyle = ghost ? 'rgba(7, 13, 24, 0.55)' : '#10151f';
    roundedRect(ctx, -6, -CAR.width / 2 + 4, 16, CAR.width - 8, 4);
    ctx.fill();
    ctx.fillStyle = ghost ? 'rgba(238, 243, 248, 0.35)' : '#9fc4e8';
    roundedRect(ctx, 8, -CAR.width / 2 + 4, 9, CAR.width - 8, 3);
    ctx.fill();
    // Headlights and taillights.
    ctx.fillStyle = ghost ? PALETTE.ghost : PALETTE.headlight;
    ctx.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 3, 3, 4);
    ctx.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 7, 3, 4);
    ctx.fillStyle = PALETTE.taillight;
    ctx.fillRect(-CAR.length / 2 - 1, -CAR.width / 2 + 3, 3, 4);
    ctx.fillRect(-CAR.length / 2 - 1, CAR.width / 2 - 7, 3, 4);
    ctx.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(state, screen) {
    ctx.clearRect(0, 0, width, height);
    // The camera follows the player; a staged shot may set its own focus
    // (the midpoint of the duel) and zoom (closer for the cover).
    const focus = state.cameraFocus || (screen === SCREEN_TITLE ? state.attract : state.car);
    const wantZoom = state.coverZoom || 1;
    setCamera(focus.x, focus.y, wantZoom);
    ctx.save();
    ctx.scale(scale * zoom, scale * zoom);
    ctx.translate(-camX, -camY);
    drawTrack(state);
    drawSkids(state);
    // Ghost first (under the player), then the player.
    if (state.ghostPose) drawCarShape(state.ghostPose.x, state.ghostPose.y, state.ghostPose.angle, PALETTE.ghost, true);
    drawCarShape(state.car.x, state.car.y, state.car.angle, PALETTE.player, false);
    drawParticles(state);
    ctx.restore();
    // Vignette: the night closes in at the frame edges.
    const vg = ctx.createRadialGradient(width / 2, height / 2, height * 0.42, width / 2, height / 2, height * 0.95);
    vg.addColorStop(0, 'rgba(7, 13, 24, 0)');
    vg.addColorStop(1, 'rgba(7, 13, 24, 0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, width, height);
  }

  return { draw, resize };
}
