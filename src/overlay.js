import { LM } from './analyze.js';

const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32],
];
const TRAIL_SECONDS = 3;

// Draw the skeleton for the sample nearest to `now`, a hip trail, and
// red markers on limbs that have an event around this moment.
export function drawOverlay(ctx, frames, events, fps, now) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  if (!frames.length) return;

  const index = Math.min(frames.length - 1, Math.max(0, Math.round(now * fps)));
  const lm = frames[index].lm;
  const unit = Math.max(width, height) / 300;

  // Hip trail: where the hips have been over the last few seconds.
  ctx.strokeStyle = 'rgba(255, 200, 0, 0.8)';
  ctx.lineWidth = unit;
  ctx.beginPath();
  let started = false;
  for (let i = Math.max(0, index - TRAIL_SECONDS * fps); i <= index; i++) {
    const f = frames[i].lm;
    if (!f) continue;
    const x = (f[LM.lHip].x + f[LM.rHip].x) / 2;
    const y = (f[LM.lHip].y + f[LM.rHip].y) / 2;
    if (started) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    started = true;
  }
  ctx.stroke();

  if (!lm) return;

  ctx.strokeStyle = 'rgba(0, 230, 255, 0.9)';
  ctx.lineWidth = unit * 1.2;
  ctx.beginPath();
  for (const [a, b] of BONES) {
    ctx.moveTo(lm[a].x, lm[a].y);
    ctx.lineTo(lm[b].x, lm[b].y);
  }
  ctx.stroke();

  const active = events.filter((e) => e.limb && now >= e.t - 0.2 && now <= e.end + 0.5);
  for (const e of active) {
    const p = lm[LM[e.limb]];
    ctx.fillStyle = 'rgba(255, 60, 60, 0.9)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, unit * 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
