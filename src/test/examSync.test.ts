import { describe, it, expect } from 'vitest';
import {
  Answers, applySaved, change, counts, formatClock, fromServer, hasPending, paletteState, pending,
  remainingMs, saveState, serverOffset, visit,
} from '../portal/examSync';

const pick = (id: string) => ({ selected: [id] });

describe('exam autosave state', () => {
  it('numbers every change so an old save can never be taken for a new one', () => {
    let a: Answers = {};
    a = change(a, 'q1', { response: pick('a') });
    a = change(a, 'q1', { response: pick('b') });
    expect(a.q1.revision).toBe(2);
    expect(pending(a)).toEqual([{ questionId: 'q1', revision: 2, response: pick('b'), flagged: false, visited: true }]);
  });

  it('keeps typing done while a save was in flight', () => {
    let a = change({}, 'q1', { response: { text: 'first' } });
    const sent = pending(a);
    a = change(a, 'q1', { response: { text: 'first and more' } });
    const { answers } = applySaved(a, [{ questionId: 'q1', accepted: true, revision: sent[0].revision, flagged: false }]);
    expect(answers.q1.response).toEqual({ text: 'first and more' });
    expect(hasPending(answers)).toBe(true);
    expect(pending(answers)[0].revision).toBe(2);
  });

  it('takes the server copy when the server holds something newer, and says which question', () => {
    const a = change(fromServer({ q1: { revision: 3, response: pick('a'), flagged: false, visited: true } }), 'q1', { response: pick('b') });
    const applied = applySaved(a, [{ questionId: 'q1', accepted: false, revision: 5, response: pick('c'), flagged: true }]);
    expect(applied.replaced).toEqual(['q1']);
    expect(applied.answers.q1).toMatchObject({ revision: 5, confirmed: 5, response: pick('c'), flagged: true });
    expect(hasPending(applied.answers)).toBe(false);
  });

  it('a save whose reply was lost is simply sent again', () => {
    const a = change({}, 'q1', { response: pick('a') });
    expect(pending(a)).toHaveLength(1);
    // No reply arrived, so nothing is confirmed and the same item is still pending.
    expect(pending(a)[0].revision).toBe(1);
    const { answers } = applySaved(a, [{ questionId: 'q1', accepted: true, revision: 1, flagged: false }]);
    expect(pending(answers)).toHaveLength(0);
  });

  it('reports saved, unsaved, saving and offline honestly', () => {
    const clean = fromServer({ q1: { revision: 1, response: pick('a'), flagged: false, visited: true } });
    expect(saveState(clean, false, true)).toBe('saved');
    const dirty = change(clean, 'q1', { response: pick('b') });
    expect(saveState(dirty, false, true)).toBe('unsaved');
    expect(saveState(dirty, true, true)).toBe('saving');
    expect(saveState(dirty, true, false)).toBe('offline');
    // Offline with nothing to send is still "saved": the server has everything.
    expect(saveState(clean, false, false)).toBe('saved');
  });

  it('opening a question marks it seen once, and clearing an answer leaves it unanswered', () => {
    let a = visit({}, 'q1');
    expect(paletteState(a.q1)).toBe('unanswered');
    expect(visit(a, 'q1')).toBe(a);
    a = change(a, 'q1', { response: pick('a') });
    expect(paletteState(a.q1)).toBe('answered');
    a = change(a, 'q1', { response: null });
    expect(paletteState(a.q1)).toBe('unanswered');
    expect(paletteState(undefined)).toBe('unseen');
  });

  it('counts answered, unanswered, unseen and flagged for the submit check', () => {
    let a = change({}, 'q1', { response: pick('a') });
    a = change(a, 'q2', { flagged: true });
    expect(counts(['q1', 'q2', 'q3'], a)).toEqual({ answered: 1, unanswered: 1, unseen: 1, flagged: 1, total: 3 });
  });
});

describe('exam clock', () => {
  it('uses the server clock, so a wrong device clock does not change the time left', () => {
    const serverNow = '2027-01-10T10:00:00Z';
    const deadline = '2027-01-10T10:30:00Z';
    // This device is an hour fast.
    const deviceNow = new Date('2027-01-10T11:00:00Z').getTime();
    const offset = serverOffset(serverNow, deviceNow);
    expect(remainingMs(deadline, offset, deviceNow)).toBe(30 * 60 * 1000);
    expect(remainingMs(deadline, offset, deviceNow + 60_000)).toBe(29 * 60 * 1000);
  });

  it('formats the time left and never shows a negative', () => {
    expect(formatClock(30 * 60 * 1000)).toBe('30:00');
    expect(formatClock(3661 * 1000)).toBe('1:01:01');
    expect(formatClock(999)).toBe('00:01');
    expect(formatClock(-5000)).toBe('00:00');
  });
});
