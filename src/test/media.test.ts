import { describe, it, expect } from 'vitest';
import { driveImageUrl, nativePoster, safeMediaUrl, videoSource } from '../lib/media';

const id = '1AbCdefGhIjKlmNOPqrstUVxyz_123456';
describe('provider media links', () => {
  it.each([`https://drive.google.com/file/d/${id}/view?usp=sharing`, `https://drive.google.com/open?id=${id}`, `https://drive.google.com/uc?export=download&id=${id}`])('uses the Drive preview player for %s', url => {
    const result = videoSource(url);
    expect(result?.kind).toBe('drive');
    expect(result?.src).toBe(`https://drive.google.com/file/d/${id}/preview`);
    expect(result?.thumbnail).toContain(`/thumbnail?id=${id}`);
  });
  it('retains Drive resource keys for link-shared files', () => {
    const result = videoSource(`https://drive.google.com/file/d/${id}/view?resourcekey=0-abc`);
    expect(result?.src).toContain('resourcekey=0-abc');
    expect(result?.thumbnail).toContain('resourcekey=0-abc');
  });
  it('converts a Drive photo share page to an image URL', () => {
    expect(driveImageUrl(`https://drive.google.com/file/d/${id}/view`, 600)).toBe(`https://drive.google.com/thumbnail?id=${id}&sz=w600`);
  });
  it('keeps folders as an external link instead of a broken video request', () => {
    expect(videoSource(`https://drive.google.com/drive/folders/${id}`)?.kind).toBe('external');
  });
  it('uses an embedded YouTube player without passing a watch page to video.src', () => {
    expect(videoSource('https://youtu.be/dQw4w9WgXcQ')?.src).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });
  it('does not treat lookalike domains as providers', () => {
    expect(videoSource(`https://drive.google.com.evil.test/file/d/${id}/view`)?.kind).toBe('file');
  });
  it.each(['javascript:alert(1)', 'data:text/html,hello', '//evil.test/a', 'https://user:pass@example.com/v'])('rejects unsafe media URLs: %s', url => expect(safeMediaUrl(url)).toBeUndefined());
  it('resolves native files and cached poster URLs with a separate API origin', () => {
    const path='/api/assets/aaaabbbb-1111-2222-3333-444455556666/download';
    expect(videoSource(path,'https://api.example.com')?.src).toBe('https://api.example.com'+path);
    expect(nativePoster(path,'https://api.example.com')).toBe('https://api.example.com/api/public/assets/aaaabbbb-1111-2222-3333-444455556666/poster');
  });
});
