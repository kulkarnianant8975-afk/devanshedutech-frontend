import type { AxiosProgressEvent } from 'axios';

export interface UploadStatus {
  id: number; name: string; percent: number; state: 'uploading' | 'saving' | 'complete' | 'failed';
}
let statuses: UploadStatus[] = [];
let sequence = 0;
const listeners = new Set<() => void>();
export const subscribeUploads = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const getUploads = () => statuses;
const emit = () => listeners.forEach(listener => listener());
export function dismissUpload(id: number) {
  statuses = statuses.filter(status => status.id !== id);
  emit();
}
export async function trackUpload<T>(name: string, send: (progress: (event: AxiosProgressEvent) => void) => Promise<T>): Promise<T> {
  const id = ++sequence;
  const update = (changes: Partial<UploadStatus>) => {
    statuses = statuses.map(status => status.id === id ? { ...status, ...changes } : status);
    emit();
  };
  statuses = [...statuses, { id, name, percent: 0, state: 'uploading' }];
  emit();
  try {
    const result = await send(event => {
      const percent = event.total ? Math.min(100, Math.floor(event.loaded * 100 / event.total)) : 0;
      update({ percent, state: percent === 100 ? 'saving' : 'uploading' });
    });
    update({ percent: 100, state: 'complete' });
    return result;
  } catch (error) {
    update({ state: 'failed' });
    throw error;
  }
}
