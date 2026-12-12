import { describe, it, expect } from 'vitest';
import { trackUpload, getUploads, dismissUpload } from '../lib/uploads';
import type { AxiosProgressEvent } from 'axios';

describe('upload notifications', () => {
  it('does not report success at 100 percent until the server confirms saving', async () => {
    let finish!: (value: string) => void;
    const pending = trackUpload('demo.mp4', progress => {
      progress({ loaded: 500, total: 500 } as AxiosProgressEvent);
      return new Promise<string>(resolve => { finish = resolve; });
    });
    const status = getUploads().at(-1)!;
    expect(status.state).toBe('saving');
    expect(status.percent).toBe(100);
    finish('saved');
    expect(await pending).toBe('saved');
    expect(getUploads().at(-1)?.state).toBe('complete');
    dismissUpload(status.id);
  });
  it('retains a failed status when transfer succeeds but server storage fails', async () => {
    await expect(trackUpload('photo.png', async progress => {
      progress({ loaded: 10, total: 10 } as AxiosProgressEvent);
      throw new Error('Disk full');
    })).rejects.toThrow('Disk full');
    const status = getUploads().at(-1)!;
    expect(status.state).toBe('failed');
    dismissUpload(status.id);
  });
});
