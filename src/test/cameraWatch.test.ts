import { describe, expect, it } from 'vitest';
import { Seen, judge } from '../portal/proctor/cameraWatch';

const alone: Seen = { faces: 1, persons: 1, phone: false, turned: false };
const typing: Seen = { faces: 0, persons: 1, phone: false, turned: false };   // head down at the keyboard
const phone: Seen = { ...alone, phone: true };
const two: Seen = { faces: 2, persons: 2, phone: false, turned: false };
const gone: Seen = { faces: 0, persons: 0, phone: false, turned: false };
const sideways: Seen = { ...alone, turned: true };
const times = (s: Seen, n: number) => Array.from({ length: n }, () => s);

describe('what the camera watch reports', () => {
  it('says nothing about a student working alone, however long', () => {
    expect(judge(times(alone, 8))).toBeNull();
  });
  it('says nothing about a student looking down at the keyboard', () => {
    expect(judge(times(typing, 8))).toBeNull();
    expect(judge([alone, typing, typing, alone, typing, typing, typing, typing])).toBeNull();
  });
  it('reports a phone seen twice in three looks, not a single flicker', () => {
    expect(judge([alone, alone, phone])).toBeNull();
    expect(judge([alone, phone, phone])).toBe('PHONE');
    expect(judge([phone, alone, phone])).toBe('PHONE');
  });
  it('reports a second person only when they stay', () => {
    expect(judge([alone, two, two])).toBeNull();
    expect(judge([two, two, two])).toBe('PEOPLE');
  });
  it('reports an empty seat after twelve seconds, not a glance away', () => {
    expect(judge(times(gone, 5))).toBeNull();
    expect(judge(times(gone, 6))).toBe('NO_FACE');
    expect(judge([...times(gone, 5), typing])).toBeNull();
  });
  it('reports looking to the side only after ten seconds of it', () => {
    expect(judge(times(sideways, 4))).toBeNull();
    expect(judge(times(sideways, 5))).toBe('LOOKING_AWAY');
  });
  it('puts a phone before everything else', () => {
    expect(judge([{ ...two, phone: true }, { ...two, phone: true }, { ...two, phone: true }])).toBe('PHONE');
  });
});
