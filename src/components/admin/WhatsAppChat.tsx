import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Loader2, Bot, Clock, AlertTriangle, ExternalLink } from 'lucide-react';
import { chatService, errorMessage } from '../../services/api';
import { useToast } from '../../lib/toast';
import { ChatMessageDTO, ChatViewDTO } from '../../dtos';

/**
 * The student's WhatsApp conversation, as a chat, with a box to answer in.
 *
 * Everything here is the lead's own timeline read as a conversation: what the student wrote,
 * what the AI answered, what packs went automatically, and what counsellors typed. A reply sent
 * from here is recorded under the counsellor's name, which also quiets the AI for this student
 * for the hours set under Message Scripts — once a person is talking, the machine steps back.
 *
 * Refreshes every 20 seconds while the drawer is open and the tab is visible, which is enough
 * to see a student's answer arrive without hammering the server.
 */

interface Props {
  leadId: string;
  canEdit: boolean;
  /** Called after a send or an AI switch, so the drawer's timeline catches up. */
  onChanged?: () => void;
}

const REFRESH_MS = 20000;

const time = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return d.toLocaleString('en-IN', sameDay
    ? { hour: 'numeric', minute: '2-digit' }
    : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

const Bubble: React.FC<{ m: ChatMessageDTO }> = ({ m }) => {
  if (m.kind === 'note') {
    return (
      <div className="flex justify-center">
        <p className="max-w-[90%] text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-full px-3 py-1 text-center">
          <AlertTriangle size={11} className="inline mr-1 -mt-0.5" />
          {m.label}{m.text ? ` — ${m.text}` : ''}
        </p>
      </div>
    );
  }
  const mine = m.kind !== 'student';
  const style =
    m.kind === 'student' ? 'bg-white border border-gray-200 text-gray-800' :
    m.kind === 'ai' ? 'bg-sky-50 border border-sky-100 text-gray-800' :
    m.kind === 'counsellor' ? 'bg-emerald-50 border border-emerald-100 text-gray-800' :
    'bg-gray-50 border border-dashed border-gray-200 text-gray-600';
  const who =
    m.kind === 'student' ? 'Student' :
    m.kind === 'ai' ? 'AI reply' :
    m.kind === 'counsellor' ? (m.by || 'Counsellor') : 'Automatic';
  // Packs and menus are recorded by name rather than text; show the name as the message.
  const body = m.kind === 'automatic' || (m.kind === 'counsellor' && m.label)
    ? [m.label, m.text].filter(Boolean).join('\n')
    : m.text;
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${style} ${mine ? 'rounded-tr-md' : 'rounded-tl-md'}`}>
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5 flex items-center gap-1">
          {m.kind === 'ai' && <Bot size={11} className="text-sky-500" />}
          {who}
          {m.status === 'failed' && <span className="text-red-500 normal-case font-semibold">· not delivered</span>}
        </p>
        <p className="text-sm whitespace-pre-wrap break-words">{body}</p>
        <p className="text-[10px] text-gray-400 mt-1 text-right">{time(m.at)}</p>
      </div>
    </div>
  );
};

const WhatsAppChat: React.FC<Props> = ({ leadId, canEdit, onChanged }) => {
  const toast = useToast();
  const [chat, setChat] = useState<ChatViewDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [switching, setSwitching] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  /** Fetches the chat; state is only ever set in the promise's callbacks. */
  const load = useCallback(() => chatService.get(leadId)
    .then(c => { setChat(c); setLoadError(null); })
    .catch(err => setLoadError(errorMessage(err, 'Could not load the WhatsApp chat.'))), [leadId]);

  // The drawer mounts this with key={leadId}, so another student starts from a clean slate.
  useEffect(() => {
    const first = window.setTimeout(load, 0);
    const id = window.setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => { window.clearTimeout(first); window.clearInterval(id); };
  }, [load]);

  // Keep the newest message in view when one arrives, as a chat app does.
  useEffect(() => {
    const n = chat?.messages.length ?? 0;
    if (n !== lastCount.current && scroller.current) {
      scroller.current.scrollTop = scroller.current.scrollHeight;
    }
    lastCount.current = n;
  }, [chat?.messages.length]);

  const send = async () => {
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    try {
      const result = await chatService.send(leadId, message);
      setChat(result.chat);
      if (result.sent) {
        setText('');
        toast.success('Sent on WhatsApp.');
        onChanged?.();
      } else if (result.handoffUrl) {
        toast.info('Opening your own WhatsApp.', result.detail);
        window.open(result.handoffUrl, '_blank', 'noopener,noreferrer');
        setText('');
      } else {
        toast.error(result.detail || 'The message was not sent.');
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Could not send that message.'));
    } finally {
      setSending(false);
    }
  };

  const toggleAi = async () => {
    if (!chat) return;
    setSwitching(true);
    try {
      const next = await chatService.pauseAi(leadId, !chat.aiPaused);
      setChat(next);
      toast.success(next.aiPaused ? 'AI replies paused for this student.' : 'AI replies back on for this student.');
      onChanged?.();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not change the AI setting.'));
    } finally {
      setSwitching(false);
    }
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <section className="py-5 border-b border-gray-100" aria-label="WhatsApp chat">
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
          <MessageCircle size={13} className="text-emerald-500" /> WhatsApp chat
        </p>
        {chat && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 ${
              chat.windowOpen ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
              <Clock size={11} />
              {chat.windowOpen ? `Reply window open till ${time(chat.windowClosesAt)}` : 'Reply window closed'}
            </span>
            {chat.aiOn ? (
              <button
                type="button"
                onClick={toggleAi}
                disabled={!canEdit || switching}
                aria-pressed={!chat.aiPaused}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border flex items-center gap-1 transition-colors disabled:opacity-50 ${
                  chat.aiPaused ? 'border-gray-200 text-gray-500 hover:bg-gray-50' : 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'}`}
              >
                {switching ? <Loader2 size={11} className="animate-spin" /> : <Bot size={11} />}
                {chat.aiPaused ? 'AI paused — turn on' : 'AI replying — pause'}
              </button>
            ) : (
              <span className="text-[11px] text-gray-400">AI replies are off</span>
            )}
          </div>
        )}
      </div>

      {loadError && !chat ? (
        <div className="text-sm text-red-600 bg-red-50 rounded-xl p-3 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button onClick={() => void load()} className="font-semibold underline shrink-0">Retry</button>
        </div>
      ) : !chat ? (
        <div className="h-32 bg-gray-50 rounded-2xl animate-pulse" />
      ) : (
        <>
          <div ref={scroller} className="max-h-96 overflow-y-auto space-y-2 bg-[#f4f1ec] rounded-2xl p-3">
            {chat.messages.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6">
                No WhatsApp messages yet. When this student messages the institute, the chat appears here.
              </p>
            ) : chat.messages.map(m => <Bubble key={m.id} m={m} />)}
          </div>

          {canEdit && (
            <div className="mt-3">
              {!chat.windowOpen && (
                <p className="text-xs text-gray-500 mb-2">
                  The student has not written in the last 24 hours, so WhatsApp only allows an approved
                  template from the system. Sending here opens your own WhatsApp with the message ready —
                  or use a pack below.
                </p>
              )}
              <div className="flex items-end gap-2">
                <label htmlFor={`chat-${leadId}`} className="sr-only">Message to the student</label>
                <textarea
                  id={`chat-${leadId}`}
                  value={text}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={onKey}
                  rows={2}
                  maxLength={4000}
                  placeholder="Type a reply… (Enter to send, Shift+Enter for a new line)"
                  className="flex-1 resize-y min-h-[44px] max-h-40 px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-300"
                />
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={!text.trim() || sending}
                  className="h-11 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-1.5 hover:bg-emerald-700 disabled:opacity-40"
                >
                  {sending ? <Loader2 size={15} className="animate-spin" /> : chat.windowOpen ? <Send size={15} /> : <ExternalLink size={15} />}
                  {chat.windowOpen ? 'Send' : 'Open WhatsApp'}
                </button>
              </div>
              {chat.aiOn && !chat.aiPaused && (
                <p className="text-[11px] text-gray-400 mt-1.5">
                  Your reply pauses the AI for this student for a while, so it never talks over you.
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default WhatsAppChat;
