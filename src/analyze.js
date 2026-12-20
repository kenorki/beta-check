// Turns per-frame pose landmarks into climbing feedback.
// Pure functions only: no DOM, no MediaPipe, so it is easy to unit test.
//
// Input frames: [{ t: seconds, lm: [{ x, y, visibility }] | null }], x/y in video pixels.
// All distances are divided by torso length (shoulder-mid to hip-mid), so results
// do not depend on how far the camera was from the wall.

// BlazePose landmark indices (33-point model).
export const LM = {
  lShoulder: 11, rShoulder: 12,
  lWrist: 15, rWrist: 16,
  lHip: 23, rHip: 24,
  lFoot: 31, rFoot: 32,
};
export const LIMBS = ['lWrist', 'rWrist', 'lFoot', 'rFoot'];

// shortcut: thresholds are first guesses, tune them against real filmed attempts.
export const DEFAULTS = {
  minVisibility: 0.5, // ignore landmarks the model is unsure about
  stillSpeed: 0.6, // torso lengths per second; slower than this = limb is placed
  slipMinDrop: 0.15, // a foot that drops this far...
  slipMaxSeconds: 0.4, // ...this fast, between two placed states, is a slip
  readjustMinDist: 0.05, // a hand move this small is noise
  readjustMaxDist: 0.25, // a hand move up to this size is a readjust, bigger is a real move
  driftThreshold: 0.5, // hip this far sideways from the feet midpoint = drifting
  pauseSeconds: 2, // all four limbs still this long = pause / hesitation
};

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function point(lm, name, o) {
  const p = lm?.[LM[name]];
  return p && (p.visibility ?? 1) >= o.minVisibility ? p : null;
}

function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

// Torso length is assumed constant: the camera is on a tripod or held still.
function torsoLength(frames, o) {
  const lengths = [];
  for (const { lm } of frames) {
    const ls = point(lm, 'lShoulder', o), rs = point(lm, 'rShoulder', o);
    const lh = point(lm, 'lHip', o), rh = point(lm, 'rHip', o);
    if (ls && rs && lh && rh) lengths.push(dist(mid(ls, rs), mid(lh, rh)));
  }
  return median(lengths);
}

// For one limb, find the time ranges where it is placed (still) on a hold.
function stillPeriods(frames, name, torso, o) {
  const periods = [];
  let cur = null;
  for (let i = 1; i < frames.length; i++) {
    const a = point(frames[i - 1].lm, name, o);
    const b = point(frames[i].lm, name, o);
    if (!a || !b) { cur = null; continue; }
    const speed = dist(a, b) / torso / (frames[i].t - frames[i - 1].t);
    if (speed >= o.stillSpeed) { cur = null; continue; }
    if (!cur) {
      cur = { start: frames[i - 1].t, end: frames[i].t, startPos: a, endPos: b };
      periods.push(cur);
    } else {
      cur.end = frames[i].t;
      cur.endPos = b;
    }
  }
  return periods;
}

// Look at each move between two placed states of a limb.
function limbEvents(frames, name, torso, o) {
  const events = [];
  const periods = stillPeriods(frames, name, torso, o);
  const isFoot = name.endsWith('Foot');
  for (let i = 1; i < periods.length; i++) {
    const from = periods[i - 1], to = periods[i];
    const seconds = to.start - from.end;
    const d = dist(from.endPos, to.startPos) / torso;
    const drop = (to.startPos.y - from.endPos.y) / torso; // image y grows downward
    if (isFoot && drop >= o.slipMinDrop && seconds <= o.slipMaxSeconds) {
      events.push({ type: 'slip', limb: name, t: from.end, end: to.start, size: drop });
    } else if (!isFoot && d >= o.readjustMinDist && d <= o.readjustMaxDist) {
      events.push({ type: 'readjust', limb: name, t: from.end, end: to.start, size: d });
    }
  }
  return events;
}

// Sideways offset of the hips from the middle of the two feet, per frame.
function hipDrift(frames, torso, o) {
  const drift = [];
  for (const { t, lm } of frames) {
    const lh = point(lm, 'lHip', o), rh = point(lm, 'rHip', o);
    const lf = point(lm, 'lFoot', o), rf = point(lm, 'rFoot', o);
    if (!lh || !rh || !lf || !rf) continue;
    drift.push({ t, offset: (mid(lh, rh).x - mid(lf, rf).x) / torso });
  }
  return drift;
}

// Merge consecutive samples that pass a test into time ranges.
function runs(samples, test) {
  const out = [];
  let cur = null;
  for (const s of samples) {
    if (test(s)) {
      if (cur) cur.end = s.t;
      else out.push((cur = { t: s.t, end: s.t, samples: [] }));
      cur.samples.push(s);
    } else cur = null;
  }
  return out;
}

function pauses(frames, torso, o) {
  const allStill = [];
  for (let i = 1; i < frames.length; i++) {
    const dt = frames[i].t - frames[i - 1].t;
    const still = LIMBS.every((name) => {
      const a = point(frames[i - 1].lm, name, o), b = point(frames[i].lm, name, o);
      return a && b && dist(a, b) / torso / dt < o.stillSpeed;
    });
    allStill.push({ t: frames[i].t, still });
  }
  return runs(allStill, (s) => s.still)
    .filter((r) => r.end - r.t >= o.pauseSeconds)
    .map(({ t, end }) => ({ type: 'pause', t, end, size: end - t }));
}

export function analyze(frames, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const torso = torsoLength(frames, o);
  if (!torso) return { error: 'No climber found. Film the whole body in frame with the camera still.' };

  const drift = hipDrift(frames, torso, o);
  const driftEvents = runs(drift, (s) => Math.abs(s.offset) > o.driftThreshold).map((r) => {
    const peak = r.samples.reduce((m, s) => (Math.abs(s.offset) > Math.abs(m.offset) ? s : m));
    return { type: 'drift', t: r.t, end: r.end, size: Math.abs(peak.offset), side: peak.offset > 0 ? 'right' : 'left' };
  });

  const events = [
    ...LIMBS.flatMap((name) => limbEvents(frames, name, torso, o)),
    ...driftEvents,
    ...pauses(frames, torso, o),
  ].sort((a, b) => a.t - b.t);

  const count = (type) => events.filter((e) => e.type === type).length;
  return {
    torso,
    events,
    summary: {
      slips: count('slip'),
      readjusts: count('readjust'),
      pauses: count('pause'),
      maxDrift: drift.length ? Math.max(...drift.map((d) => Math.abs(d.offset))) : 0,
      driftShare: drift.length ? drift.filter((d) => Math.abs(d.offset) > o.driftThreshold).length / drift.length : 0,
    },
  };
}
