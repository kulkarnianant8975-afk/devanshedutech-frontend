import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, ExternalLink, FileUp, Link2, Paperclip, X } from 'lucide-react';
import { WorkDetail, portalApi, toPortalError } from '../api';
import { Button, Card, Chip, ErrorNote, Spinner, formatWhen, fromNow } from '../ui';
import { WORK_STATE, marksText } from './WorkList';

const size = (bytes?: number | null) => (bytes == null ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);
const field = 'w-full rounded-xl border border-gray-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary';

/** One daily test or assignment: what to do, the form to hand it in, and what the teacher said. */
const WorkPage: React.FC = () => {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'work', id], queryFn: () => portalApi.workOne(id), staleTime: 5_000 });
  const [w, setW] = useState<WorkDetail | null>(null);
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [keepFile, setKeepFile] = useState(true);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!data) return;
    setW(data);
    setText(data.submission?.text ?? '');
    setLink(data.submission?.link ?? '');
    setFile(null);
    setKeepFile(true);
    setEditing(!data.submission || data.submission.status === 'REDO');
  }, [data]);

  if (isLoading) return <Spinner />;
  if (error || !w) return <div className="space-y-3"><ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote><Link to="/portal/work" className="font-semibold text-primary underline">Back to my work</Link></div>;

  const s = w.submission;
  const state = WORK_STATE[w.state];
  const hasOldFile = !!s?.fileName && keepFile && !file;
  const something = text.trim().length > 0 || link.trim().length > 0 || !!file || hasOldFile;
  const tooBig = !!file && file.size > w.maxFileMb * 1024 * 1024;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!something || tooBig) return;
    setBusy(true); setProblem(''); setProgress(0);
    try {
      const saved = await portalApi.workSubmit(id, { text: w.allowText ? text : undefined, link: w.allowLink ? link.trim() : undefined, file, keepFile: hasOldFile }, setProgress);
      setW(saved);
      setFile(null);
      setEditing(false);
      setDone(true);
      queryClient.invalidateQueries({ queryKey: ['portal', 'work'] });
    } catch (err) {
      setProblem(toPortalError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="text-sm text-gray-500"><Link to="/portal/work" className="underline">My work</Link> / {w.kind === 'DAILY' ? 'Daily test' : 'Assignment'}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold text-secondary">{w.title}</h1>
          <Chip tone={state.tone}>{state.label}</Chip>
        </div>
        <p className="mt-1 text-sm text-gray-600">
          {w.course} · due <strong>{formatWhen(w.dueAt)}</strong>{w.state === 'TODO' ? ` (${fromNow(w.dueAt)})` : ''}
          {w.maxMarks > 0 ? ` · ${marksText(w.maxMarks)} marks` : ' · checked, not marked'}
          {w.acceptLate ? '' : ' · late work is not taken'}
        </p>
      </div>

      <Card className="p-5">
        <h2 className="font-bold text-secondary">What to do</h2>
        <p className="mt-2 whitespace-pre-wrap text-secondary">{w.instructions}</p>
        {(w.link || w.attachmentName) && (
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            {w.link && <a href={w.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-gray-200 px-4 font-semibold text-secondary hover:border-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><ExternalLink size={15} aria-hidden="true" /> Open the link from your teacher</a>}
            {w.attachmentName && <a href={portalApi.workAttachmentUrl(w.id)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-gray-200 px-4 font-semibold text-secondary hover:border-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Download size={15} aria-hidden="true" /> {w.attachmentName} <span className="font-normal text-gray-500">{size(w.attachmentSize)}</span></a>}
          </div>
        )}
      </Card>

      {s?.status === 'CHECKED' && (
        <Card className="border-emerald-200 bg-emerald-50 p-5">
          <h2 className="flex items-center gap-2 font-bold text-emerald-900"><CheckCircle2 size={18} aria-hidden="true" /> Checked by your teacher{s.checkedAt ? ` on ${formatWhen(s.checkedAt)}` : ''}</h2>
          {w.maxMarks > 0 && <p className="mt-1 text-3xl font-bold text-secondary">{marksText(s.marks)} <span className="text-lg text-gray-500">/ {marksText(w.maxMarks)}</span></p>}
          {s.feedback && <p className="mt-2 whitespace-pre-wrap text-sm text-emerald-950"><span className="font-semibold">Teacher: </span>{s.feedback}</p>}
        </Card>
      )}
      {s?.status === 'REDO' && (
        <Card className="border-amber-200 bg-amber-50 p-5" >
          <h2 className="font-bold text-amber-900">Your teacher has asked you to do this again</h2>
          {s.feedback && <p className="mt-1 whitespace-pre-wrap text-sm text-amber-950"><span className="font-semibold">Teacher: </span>{s.feedback}</p>}
        </Card>
      )}
      {done && s?.status === 'SUBMITTED' && (
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900" role="status">
          Handed in at {formatWhen(s.submittedAt)}{s.late ? ' (after the due time, so it is marked late)' : ''}. You can change it until your teacher checks it.
        </p>
      )}

      {s && !editing && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-secondary">What you handed in</h2>
            <p className="text-xs text-gray-500">{formatWhen(s.submittedAt)}{s.late ? ' · late' : ''}{s.times > 1 ? ` · version ${s.times}` : ''}</p>
          </div>
          {s.text && <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-gray-50 p-3 font-sans text-sm text-secondary">{s.text}</pre>}
          {s.link && <p className="mt-3 text-sm"><Link2 size={14} className="mr-1 inline text-gray-400" aria-hidden="true" /><a href={s.link} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-primary underline">{s.link}</a></p>}
          {s.fileName && <p className="mt-3 text-sm"><Paperclip size={14} className="mr-1 inline text-gray-400" aria-hidden="true" /><a href={portalApi.workFileUrl(w.id)} className="font-semibold text-primary underline">{s.fileName}</a> <span className="text-gray-500">{size(s.fileSize)}</span></p>}
          {w.canSubmit && <Button tone="ghost" className="mt-4" onClick={() => { setEditing(true); setDone(false); }}>Change what I handed in</Button>}
        </Card>
      )}

      {editing && w.canSubmit && (
        <Card className="p-5">
          <form onSubmit={submit} noValidate>
            <h2 className="font-bold text-secondary">{s ? 'Hand it in again' : 'Hand it in'}</h2>
            <p className="text-sm text-gray-600">Use {[w.allowText && 'the answer box', w.allowLink && 'a link', w.allowFile && 'a file'].filter(Boolean).join(', or ')}. One is enough; you may use more.</p>
            <div className="mt-4 space-y-4">
              {w.allowText && (
                <div>
                  <label htmlFor="wk-text" className="mb-1 block text-sm font-medium text-secondary">Your answer</label>
                  <textarea id="wk-text" value={text} onChange={e => setText(e.target.value)} rows={8} maxLength={20000} className={field} placeholder="Type or paste your answer here." />
                </div>
              )}
              {w.allowLink && (
                <div>
                  <label htmlFor="wk-link" className="mb-1 block text-sm font-medium text-secondary">Link to your work</label>
                  <input id="wk-link" type="url" value={link} onChange={e => setLink(e.target.value)} className={field} placeholder="https://github.com/… or a Google Drive link" />
                  <p className="mt-1 text-xs text-gray-500">For a Drive link, set sharing to &ldquo;Anyone with the link&rdquo; so your teacher can open it.</p>
                </div>
              )}
              {w.allowFile && (
                <div>
                  <p className="mb-1 text-sm font-medium text-secondary">File</p>
                  {s?.fileName && keepFile && !file && (
                    <p className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-gray-50 p-3 text-sm">
                      <Paperclip size={14} className="text-gray-400" aria-hidden="true" /> {s.fileName} <span className="text-gray-500">{size(s.fileSize)}</span>
                      <button type="button" onClick={() => setKeepFile(false)} className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-red-700 underline"><X size={14} aria-hidden="true" /> Remove</button>
                    </p>
                  )}
                  <input ref={picker} id="wk-file" type="file" className="sr-only" onChange={e => setFile(e.target.files?.[0] ?? null)}
                    accept=".pdf,.zip,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.py,.java,.c,.cpp,.h,.js,.ts,.sql,.ipynb,.json" />
                  <label htmlFor="wk-file" className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-gray-300 bg-white px-5 text-sm font-semibold text-secondary hover:border-primary focus-within:ring-2 focus-within:ring-primary">
                    <FileUp size={16} aria-hidden="true" /> {file ? 'Choose a different file' : s?.fileName && keepFile ? 'Replace the file' : 'Choose a file'}
                  </label>
                  {file && <p className="mt-2 flex flex-wrap items-center gap-2 text-sm"><Paperclip size={14} className="text-gray-400" aria-hidden="true" /> {file.name} <span className="text-gray-500">{size(file.size)}</span>
                    <button type="button" onClick={() => { setFile(null); if (picker.current) picker.current.value = ''; }} className="font-semibold text-red-700 underline">Remove</button></p>}
                  {tooBig && <p className="mt-1 text-sm text-red-700" role="alert">This file is larger than {w.maxFileMb} MB. Compress it, or put it on Drive and paste the link instead.</p>}
                  <p className="mt-1 text-xs text-gray-500">PDF, ZIP, pictures, Word, Excel, PowerPoint or code files, up to {w.maxFileMb} MB.</p>
                </div>
              )}
            </div>
            {problem && <p className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
            {busy && file && <p className="mt-3 text-sm text-gray-600" role="status">Uploading… {progress}%</p>}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              {w.state === 'OVERDUE' && <p className="mr-auto text-sm text-red-700">The due time has passed. It will be marked as late.</p>}
              {s && <Button type="button" tone="ghost" onClick={() => { setEditing(false); setText(s.text ?? ''); setLink(s.link ?? ''); setFile(null); setKeepFile(true); }}>Cancel</Button>}
              <Button type="submit" busy={busy} disabled={!something || tooBig}>{s ? 'Hand in again' : 'Hand in'}</Button>
            </div>
          </form>
        </Card>
      )}

      {!w.canSubmit && !s && (
        <Card className="p-5 text-sm text-gray-700">
          {w.closed ? 'Your teacher has closed this, so nothing more can be handed in.' : 'The due time has passed and late work is not being taken for this one. Speak to your teacher if you had a good reason.'}
        </Card>
      )}
    </div>
  );
};

export default WorkPage;
