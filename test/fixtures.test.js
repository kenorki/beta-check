// Regression tests on real filmed attempts, exported with the dev-only
// "Export landmarks" button. The filename's first word is the expected result.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/analyze.js';

const dir = new URL('./fixtures/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe('labelled clips', () => {
  if (!files.length) it.skip('no labelled clips yet', () => {});

  for (const file of files) {
    it(file, () => {
      const { events, error } = analyze(JSON.parse(readFileSync(new URL(file, dir), 'utf8')));
      expect(error).toBeUndefined();
      const label = file.split('-')[0];
      const types = events.map((e) => e.type);
      if (label === 'clean') {
        expect(types.filter((t) => t === 'slip' || t === 'readjust')).toEqual([]);
      } else {
        expect(types).toContain(label);
      }
    });
  }
});
