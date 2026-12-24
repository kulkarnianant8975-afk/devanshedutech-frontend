import { describe, it, expect } from 'vitest';
import { safeNext } from '../portal/pages/Login';

describe('where a student goes after signing in', () => {
  it('returns to the portal page that was asked for', () => {
    expect(safeNext('/portal/test/abc')).toBe('/portal/test/abc');
    expect(safeNext('/portal/course/python/rankings')).toBe('/portal/course/python/rankings');
  });

  it('falls back to the dashboard when nothing, or the login page itself, was asked for', () => {
    expect(safeNext(null)).toBe('/portal');
    expect(safeNext('/portal/login?next=/portal')).toBe('/portal');
  });

  it('never follows a link out of the portal', () => {
    expect(safeNext('https://evil.example/portal')).toBe('/portal');
    expect(safeNext('//evil.example')).toBe('/portal');
    expect(safeNext('/admin')).toBe('/portal');
  });
});
