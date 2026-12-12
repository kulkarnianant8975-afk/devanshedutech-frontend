import { useSyncExternalStore } from 'react';
import { dismissUpload, getUploads, subscribeUploads } from '../../lib/uploads';

export default function UploadNotifications() {
  const uploads = useSyncExternalStore(subscribeUploads, getUploads);
  if (!uploads.length) return null;
  return <aside aria-label="File uploads" className="fixed bottom-4 left-4 z-[100] w-80 max-w-[calc(100vw-2rem)] space-y-2">
    {uploads.map(upload => <div key={upload.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold">{upload.name}</span>
        {(upload.state === 'complete' || upload.state === 'failed') && <button onClick={() => dismissUpload(upload.id)} aria-label={`Dismiss ${upload.name}`} className="px-2">×</button>}
      </div>
      <p role="status" aria-live="polite" className="mt-1 text-xs text-gray-600">
        {upload.state === 'uploading' ? `Uploading — ${upload.percent}%` : upload.state === 'saving' ? 'Upload transferred. Saving on the server…' : upload.state === 'complete' ? 'Uploaded and saved successfully.' : 'Upload failed. Check the error and try again.'}
      </p>
      <progress aria-label={`Upload progress for ${upload.name}`} max={100} value={upload.percent} className="mt-2 h-2 w-full accent-orange-500" />
    </div>)}
  </aside>;
}
