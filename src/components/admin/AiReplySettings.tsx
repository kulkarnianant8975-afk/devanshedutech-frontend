import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Loader2, Save, Sparkles, AlertTriangle, RotateCcw, ShieldCheck, UserRound } from 'lucide-react';
import { aiReplyService, errorMessage } from '../../services/api';
import { useToast } from '../../lib/toast';
import { AiPreviewDTO, AiReplySettingsDTO, AiReplyViewDTO } from '../../dtos';

/**
 * What the WhatsApp AI knows, how it talks, and when it hands a student to a person.
 *
 * The institute edits the knowledge and the tone here. The rules that protect it — only the
 * catalogue's own fees, no promises of jobs or admission, hand over when unsure — are fixed on
 * the server and listed below so nobody wonders whether they still apply after an edit.
 *
 * "Try it" answers with what is typed on this screen, saved or not, and sends nothing to anyone.
 * Admins only: anyone else gets nothing rendered rather than an error.
 */

const FIXED_RULES = [
  'States only the fees and durations from Manage Courses — never guesses one, and a missing fee is never "free".',
  'Never promises admission, a job, a placement figure or a salary.',
  'Replies in the student’s language (English, Hindi or Marathi), short and WhatsApp-friendly.',
  'Hands over to a counsellor when unsure, and puts the student on today’s list.',
  'Stays silent for a student a counsellor is talking to, or who opted out or was paused.',
];

const Toggle: React.FC<{ id: string; checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }> =
  ({ id, checked, onChange, label, hint }) => (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-sm font-semibold text-gray-800">{label}</label>
        <p className="text-xs text-gray-500 mt-0.5">{hint}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full shrink-0 transition-colors ${checked ? 'bg-emerald-500' : 'bg-gray-300'}`}
      >
        <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );

const AiReplySettings: React.FC = () => {
  const toast = useToast();
  const [view, setView] = useState<AiReplyViewDTO | null>(null);
  const [draft, setDraft] = useState<AiReplySettingsDTO | null>(null);
  const [hidden, setHidden] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [question, setQuestion] = useState('What is the fee for the Java course?');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<AiPreviewDTO | null>(null);

  useEffect(() => {
    let live = true;
    aiReplyService.get()
      .then(v => { if (live) { setView(v); setDraft(v.settings); } })
      .catch(err => {
        if (!live) return;
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 403 || status === 401) setHidden(true);
        else setLoadError(errorMessage(err, 'Could not load the AI settings.'));
      });
    return () => { live = false; };
  }, []);

  const dirty = useMemo(() =>
    !!view && !!draft && JSON.stringify(view.settings) !== JSON.stringify(draft), [view, draft]);

  if (hidden) return null;
  if (loadError) {
    return <div className="bg-red-50 text-red-700 text-sm p-4 rounded-2xl" role="alert">{loadError}</div>;
  }
  if (!view || !draft) return <div className="h-40 bg-white rounded-[28px] animate-pulse" />;

  const set = <K extends keyof AiReplySettingsDTO>(k: K, v: AiReplySettingsDTO[K]) =>
    setDraft(d => (d ? { ...d, [k]: v } : d));

  const save = async () => {
    setSaving(true);
    try {
      const next = await aiReplyService.save(draft);
      setView(next);
      setDraft(next.settings);
      toast.success('AI settings saved. The next WhatsApp reply uses them.');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the AI settings.'));
    } finally {
      setSaving(false);
    }
  };

  const ask = async () => {
    if (!question.trim()) return;
    setAsking(true);
    setAnswer(null);
    try {
      setAnswer(await aiReplyService.preview(question.trim(), draft));
    } catch (err) {
      toast.error(errorMessage(err, 'The AI could not answer just now.'));
    } finally {
      setAsking(false);
    }
  };

  const field = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-200 focus:border-sky-300';

  return (
    <section className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6 space-y-6" aria-labelledby="ai-settings-title">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0"><Bot size={20} /></span>
          <div>
            <h3 id="ai-settings-title" className="text-lg font-bold text-gray-900">WhatsApp AI replies</h3>
            <p className="text-sm text-gray-500">Gemini answers what students type on WhatsApp, using what you write here and the course list.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-orange-600 disabled:opacity-40"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {dirty ? 'Save changes' : 'Saved'}
        </button>
      </div>

      {!view.geminiConfigured && (
        <p className="text-sm bg-amber-50 text-amber-800 rounded-xl p-3">
          No Gemini key is set on the server, so the AI cannot reply until one is added.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="bg-gray-50 rounded-2xl p-4">
          <Toggle id="ai-enabled" checked={draft.enabled} onChange={v => set('enabled', v)}
            label="AI replies on"
            hint="Off: students get only the menu and packs; counsellors answer everything else." />
        </div>
        <div className="bg-gray-50 rounded-2xl p-4">
          <Toggle id="ai-first" checked={draft.answerFirstMessage} onChange={v => set('answerFirstMessage', v)}
            label="Also answer a first message that asks something"
            hint="“Hi” always gets the menu. “Java fees?” gets the menu and an answer." />
        </div>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-3 mb-1.5">
          <label htmlFor="ai-knowledge" className="text-sm font-semibold text-gray-800">What the AI knows about the institute</label>
          <button type="button" onClick={() => set('knowledge', view.defaults.knowledge)}
            className="text-xs text-gray-500 hover:text-gray-800 inline-flex items-center gap-1">
            <RotateCcw size={12} /> Suggested text
          </button>
        </div>
        <p className="text-xs text-gray-500 mb-2">
          Address, timings, contacts, demo classes, instalments, hostel, online classes — anything a student asks.
          Fees and durations come from Manage Courses, so keep them out of here.
        </p>
        <textarea id="ai-knowledge" rows={10} maxLength={8000} value={draft.knowledge}
          onChange={e => set('knowledge', e.target.value)} className={`${field} font-mono text-[13px] leading-relaxed`} />
        <p className="text-[11px] text-gray-400 text-right">{draft.knowledge.length} / 8000</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="ai-instructions" className="text-sm font-semibold text-gray-800">How it should talk</label>
          <textarea id="ai-instructions" rows={7} maxLength={4000} value={draft.instructions}
            onChange={e => set('instructions', e.target.value)} className={`${field} mt-1.5`} />
        </div>
        <div>
          <label htmlFor="ai-handover" className="text-sm font-semibold text-gray-800">Hand over to a counsellor for</label>
          <textarea id="ai-handover" rows={7} maxLength={1000} value={draft.handoverTopics}
            onChange={e => set('handoverTopics', e.target.value)} className={`${field} mt-1.5`} />
          <p className="text-[11px] text-gray-500 mt-1">The AI says a counsellor will call, and the student goes on today’s list.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ai-quiet" className="text-sm font-semibold text-gray-800">Stay quiet after a counsellor writes (hours)</label>
          <input id="ai-quiet" type="number" min={0} max={72} value={draft.quietHours}
            onChange={e => set('quietHours', Number(e.target.value))} className={`${field} mt-1.5`} />
        </div>
        <div>
          <label htmlFor="ai-max" className="text-sm font-semibold text-gray-800">Most AI replies per student per day</label>
          <input id="ai-max" type="number" min={1} max={200} value={draft.maxPerDay}
            onChange={e => set('maxPerDay', Number(e.target.value))} className={`${field} mt-1.5`} />
        </div>
      </div>

      {view.catalogueWarnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4">
          <p className="text-sm font-semibold text-amber-900 flex items-center gap-2 mb-2">
            <AlertTriangle size={16} /> Fix these in Manage Courses — the AI answers from them
          </p>
          <ul className="text-sm text-amber-900 list-disc pl-5 space-y-1">
            {view.catalogueWarnings.map(w => <li key={w}>{w}</li>)}
          </ul>
        </div>
      )}

      <div className="bg-gray-50 rounded-2xl p-4">
        <p className="text-sm font-semibold text-gray-800 flex items-center gap-2 mb-2">
          <ShieldCheck size={16} className="text-emerald-600" /> Always applied — these cannot be edited
        </p>
        <ul className="text-xs text-gray-600 list-disc pl-5 space-y-1">
          {FIXED_RULES.map(r => <li key={r}>{r}</li>)}
        </ul>
      </div>

      <div className="border-t border-gray-100 pt-5">
        <label htmlFor="ai-try" className="text-sm font-semibold text-gray-800 flex items-center gap-2">
          <Sparkles size={16} className="text-sky-500" /> Try it — what would the AI reply?
        </label>
        <p className="text-xs text-gray-500 mb-2">Uses the text on this screen, even before you save. Nothing is sent to anyone.</p>
        <div className="flex gap-2">
          <input id="ai-try" value={question} onChange={e => setQuestion(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') void ask(); }}
            placeholder="e.g. Python course kitne mahine ka hai?" className={field} />
          <button type="button" onClick={() => void ask()} disabled={asking || !question.trim()}
            className="px-4 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0">
            {asking ? <Loader2 size={15} className="animate-spin" /> : <Bot size={15} />} Ask
          </button>
        </div>
        {answer && (
          <div className="mt-3 bg-[#f4f1ec] rounded-2xl p-3 space-y-2">
            <div className="flex justify-end">
              <div className="max-w-[85%] bg-sky-50 border border-sky-100 rounded-2xl rounded-tr-md px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">AI reply</p>
                <p className="text-sm text-gray-800 whitespace-pre-wrap">{answer.reply}</p>
              </div>
            </div>
            {answer.handoff && (
              <p className="text-xs text-amber-800 flex items-center gap-1.5">
                <UserRound size={13} /> Hand-over: the student would go on today’s list for a counsellor.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default AiReplySettings;
