import { describe, expect, it } from 'vitest';
import { LM, analyze } from './analyze.js';

// Build a fake pose: torso length is exactly 100 px (shoulders y=0, hips y=100).
function pose({ hipX = 0, lFoot = [-30, 300], rFoot = [30, 300], lWrist = [-40, -80], rWrist = [40, -80], lElbow, rElbow } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  const set = (name, [x, y]) => { lm[LM[name]] = { x, y, visibility: 1 }; };
  set('lShoulder', [hipX - 20, 0]);
  set('rShoulder', [hipX + 20, 0]);
  set('lHip', [hipX - 20, 100]);
  set('rHip', [hipX + 20, 100]);
  set('lFoot', lFoot);
  set('rFoot', rFoot);
  // Default elbows sit halfway along the arm, so arms are straight.
  set('lElbow', lElbow ?? [(hipX - 20 + lWrist[0]) / 2, lWrist[1] / 2]);
  set('rElbow', rElbow ?? [(hipX + 20 + rWrist[0]) / 2, rWrist[1] / 2]);
  set('lWrist', lWrist);
  set('rWrist', rWrist);
  return lm;
}

// 10 fps clip: poseAt(t) returns the pose options for time t.
function clip(seconds, poseAt) {
  const frames = [];
  for (let i = 0; i <= seconds * 10; i++) frames.push({ t: i / 10, lm: pose(poseAt(i / 10)) });
  return frames;
}

describe('analyze', () => {
  it('reports nothing for a climber hanging still (short of a pause)', () => {
    const { events } = analyze(clip(1, () => ({})));
    expect(events).toEqual([]);
  });

  it('flags a fast downward foot drop as a slip', () => {
    const r = analyze(clip(2, (t) => ({ lFoot: [-30, t < 1 ? 300 : 330] })));
    expect(r.summary.slips).toBe(1);
    expect(r.events[0]).toMatchObject({ type: 'slip', limb: 'lFoot' });
    expect(r.events[0].size).toBeCloseTo(0.3);
  });

  it('does not flag a foot moving up to a new hold', () => {
    const r = analyze(clip(2, (t) => ({ lFoot: [-30, t < 1 ? 300 : 250] })));
    expect(r.summary.slips).toBe(0);
  });

  it('counts a small hand shuffle as a readjust but not a big reach', () => {
    const small = analyze(clip(2, (t) => ({ rWrist: [40, t < 1 ? -80 : -90] })));
    const reach = analyze(clip(2, (t) => ({ rWrist: [40, t < 1 ? -80 : -140] })));
    expect(small.summary.readjusts).toBe(1);
    expect(reach.summary.readjusts).toBe(0);
  });

  it('measures hip drift away from the feet', () => {
    const r = analyze(clip(1, () => ({ hipX: 60 })));
    expect(r.summary.maxDrift).toBeCloseTo(0.6);
    expect(r.events[0]).toMatchObject({ type: 'drift', side: 'right' });
  });

  it('flags a long full-body pause', () => {
    const r = analyze(clip(3, () => ({})));
    expect(r.summary.pauses).toBe(1);
  });

  it('flags a long bent-arm hold and reports bent share', () => {
    const r = analyze(clip(4, () => ({ lElbow: [-60, -20] })));
    expect(r.summary.bentArms).toBe(1);
    expect(r.events.find((e) => e.type === 'bentarm')).toMatchObject({ limb: 'lWrist' });
    expect(r.summary.bentShare.lWrist).toBe(1);
    expect(r.summary.bentShare.rWrist).toBe(0);
  });

  it('does not flag straight arms', () => {
    expect(analyze(clip(4, () => ({}))).summary.bentArms).toBe(0);
  });

  it('returns an error when no body is visible', () => {
    expect(analyze([{ t: 0, lm: null }]).error).toBeTruthy();
  });
});
