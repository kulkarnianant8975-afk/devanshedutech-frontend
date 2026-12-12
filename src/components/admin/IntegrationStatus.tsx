import { useEffect, useState } from 'react';
import api, { errorMessage } from '../../services/api';

type Status = { whatsapp: Record<string, boolean>; geminiConfigured: boolean; welcomeEnabled: boolean; webhookUrl: string; queue: Record<string, number>; detail: string };
export default function IntegrationStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const load = () => api.get<Status>('/settings/integrations').then(response => {
      if (active) { setStatus(response.data); setError(''); }
    }).catch(reason => { if (active) setError(errorMessage(reason)); });
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  return <section className="rounded-2xl border border-gray-200 bg-white p-5 mb-5">
    <h2 className="font-bold text-gray-900">WhatsApp and Gemini setup</h2>
    {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    {!status ? <p className="mt-2 text-sm text-gray-500">Checking configuration…</p> : <>
      <ul className="mt-3 space-y-1 text-sm">
        {Object.entries(status.whatsapp).map(([key, ready]) => <li key={key}>{ready ? '✓' : '○'} {key}: {ready ? 'configured' : 'missing'}</li>)}
        <li>{status.geminiConfigured ? '✓' : '○'} Gemini API key: {status.geminiConfigured ? 'configured' : 'missing'}</li>
      </ul>
      <p className="mt-3 text-sm">Automatic welcome messages: {status.welcomeEnabled ? 'enabled for new leads who opt in' : 'disabled'}.</p>
      <p className="mt-2 text-sm">Queued: {status.queue.queued} · Accepted by Meta: {status.queue.accepted} · Failed: {status.queue.failed} · Sending or needs review: {status.queue.needsReview}</p>
      {status.webhookUrl && <p className="mt-2 break-all text-xs text-gray-600">Webhook: {status.webhookUrl}</p>}
      <p className="mt-3 text-xs text-gray-500">{status.detail}</p>
      <p className="mt-2 text-xs text-gray-500">Add or replace keys in the server environment and restart the backend. Keys stay on the server.</p>
    </>}
  </section>;
}
