import { describe, expect, it } from 'vitest';
import { stageOf, standing } from '../components/admin/assessments/TestsPanel';
import type { StaffTest } from '../portal/staffApi';
import { holders } from '../components/admin/assessments/GiveToMore';

const test = (over: Partial<StaffTest>): StaffTest => ({
  id: 't', seriesId: 's', courseId: 'c', title: 'T', kind: 'TOPIC_QUIZ', policy: 'STANDARD', status: 'PUBLISHED', closed: false,
  durationSeconds: 600, maxAttempts: 1, weight: 1, required: true, freeAccess: false, version: 1, config: {} as StaffTest['config'],
  attempts: 0, inProgress: 0, awaitingReview: 0, locked: false, ...over,
});
const past = new Date(Date.now() - 3600_000).toISOString();
const later = new Date(Date.now() + 3600_000).toISOString();

describe('where a test stands on the Tests screen', () => {
  it('puts a test under the thing to do next', () => {
    expect(stageOf(test({ status: 'DRAFT' }))).toBe('DRAFT');
    expect(stageOf(test({ inProgress: 2, attempts: 3 }))).toBe('LIVE');
    expect(stageOf(test({ closed: true, attempts: 3 }))).toBe('TODO');
    expect(stageOf(test({ attempts: 3, awaitingReview: 1 }))).toBe('TODO');
    expect(stageOf(test({ closed: true, resultsReleasedAt: past }))).toBe('DONE');
    expect(stageOf(test({ opensAt: later }))).toBe('SOON');
    expect(stageOf(test({ opensAt: past, closesAt: later }))).toBe('OPEN');
    expect(stageOf(test({ policy: 'PRACTICE', attempts: 9 }))).toBe('PRACTICE');
    expect(stageOf(test({ policy: 'PRACTICE', closed: true }))).toBe('DONE');
  });

  it('a student writing now comes before everything else', () => {
    expect(stageOf(test({ inProgress: 1, attempts: 4, awaitingReview: 2 }))).toBe('LIVE');
    expect(stageOf(test({ policy: 'PRACTICE', inProgress: 1, attempts: 1 }))).toBe('LIVE');
  });

  it('says it in one plain sentence', () => {
    expect(standing(test({ status: 'DRAFT' }))).toBe('Saved, but students cannot see it yet.');
    expect(standing(test({ status: 'DRAFT', problems: ['Add at least one question.'] }))).toBe('Not ready: Add at least one question.');
    expect(standing(test({ closed: true, attempts: 3 }))).toBe('3 papers handed in · results not released yet');
    expect(standing(test({ inProgress: 1, attempts: 3 }))).toMatch(/^1 student is writing now · 2 papers handed in/);
    expect(standing(test({ closed: true, attempts: 1, resultsReleasedAt: past }))).toBe('1 paper handed in · results released');
    expect(standing(test({ policy: 'PRACTICE' }))).toBe('Nobody has started yet');
  });
});

describe('who already has a test, when it is given to more students', () => {
  const series = [
    { batchId: 'b50', tests: [{ title: 'SQL practice' }, { title: 'Unit exam' }] },
    { batchId: 'b57', tests: [{ title: 'Unit exam' }] },
    { batchId: null, tests: [{ title: 'Weekly quiz' }] },
  ];
  it('finds the batches that hold a test of the same name, whatever the capitals', () => {
    expect(holders(series, 'sql PRACTICE ')).toEqual(['b50']);
    expect(holders(series, 'Unit exam')).toEqual(['b50', 'b57']);
  });
  it('a test for the whole course is held by everyone', () => {
    expect(holders(series, 'Weekly quiz')).toEqual([null]);
  });
  it('a test nobody has is free to give to all', () => {
    expect(holders(series, 'Python test')).toEqual([]);
  });
});
