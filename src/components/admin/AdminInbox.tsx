import React, { useCallback, useEffect, useState } from 'react';
import { Search, MessageCircle, Bot, UserRound, ArrowLeft, ExternalLink, Loader2 } from 'lucide-react';
import { chatService, errorMessage } from '../../services/api';
import { InboxConversationDTO, InboxDTO, UserResponseDTO } from '../../dtos';
import { can } from '../../lib/permissions';
import WhatsAppChat from './WhatsAppChat';

/**
 * Every student's WhatsApp conversation in one place.
 *
 * The list on the left is newest first, with the students still waiting for an answer marked;
 * the chat on the right is the same one shown on the student's record, reply box included.
 * A counsellor sees only their own students, as everywhere else.
 *
 * Refreshes every 30 seconds while the tab is visible, so a new message shows up without
 * anybody pressing reload.
 */

interface Props {
  currentUser: UserResponseDTO | null;
  /** Opens the full student record (the lead drawer) over this screen. */
  onOpenLead?: (leadId: string) => void;
}

type Show = 'all' | 'waiting' | 'ai';
const REFRESH_MS = 30000;

const when = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const prefix = (c: InboxConversationDTO) =>
  c.lastKind === 'student' ? '' :
  c.lastKind === 'ai' ? 'AI: ' :
  c.lastKind === 'counsellor' ? 'You: ' : 'Auto: ';

const AdminInbox: React.FC<Props> = ({ currentUser, onOpenLead }) => {
  const [show, setShow] = useState<Show>('all');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [inbox, setInbox] = useState<InboxDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  // Typing settles for a moment before the server is asked.
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(t);
  }, [q]);

  const load = useCallback(() => chatService.inbox({ show, q: query || undefined })
    .then(data => { setInbox(data); setError(null); })
    .catch(err => setError(errorMessage(err, 'Could not load WhatsApp conversations.'))), [show, query]);

  useEffect(() => {
    const first = window.setTimeout(load, 0);
    const id = window.setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => { window.clearTimeout(first); window.clearInterval(id); };
  }, [load]);

  const active = inbox?.conversations.find(c => c.leadId === selected) ?? null;
  const canEdit = can(currentUser, 'LEAD_EDIT');

  const tab = (id: Show, label: string) => (
    <button
      type="button"
      onClick={() => setShow(id)}
      aria-pressed={show === id}
      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
        show === id ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden flex flex-col md:flex-row md:h-[calc(100vh-220px)] min-h-[520px]">
      {/* Conversation list */}
      <div className={`md:w-[360px] md:shrink-0 md:border-r border-gray-100 flex flex-col ${active ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-4 border-b border-gray-100 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <MessageCircle size={16} className="text-emerald-500" /> Conversations
            </p>
            {inbox && inbox.waiting > 0 && (
              <span className="text-[11px] font-bold bg-emerald-500 text-white rounded-full px-2 py-0.5">
                {inbox.waiting} waiting
              </span>
            )}
          </div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
            <label htmlFor="inbox-search" className="sr-only">Search by name or number</label>
            <input id="inbox-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or number"
              className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-200" />
          </div>
          <div className="flex gap-1">
            {tab('all', 'All')}
            {tab('waiting', 'Waiting for reply')}
            {tab('ai', 'AI answered')}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {error && !inbox ? (
            <div className="p-4 text-sm text-red-600">{error} <button onClick={() => void load()} className="underline font-semibold">Retry</button></div>
          ) : !inbox ? (
            <div className="p-6 flex justify-center"><Loader2 className="animate-spin text-gray-300" /></div>
          ) : inbox.conversations.length === 0 ? (
            <p className="p-6 text-sm text-gray-500 text-center">
              {query || show !== 'all'
                ? 'No conversations match.'
                : 'No WhatsApp conversations in the last 30 days. When a student messages the institute, they appear here.'}
            </p>
          ) : (
            <ul>
              {inbox.conversations.map(c => (
                <li key={c.leadId}>
                  <button
                    type="button"
                    onClick={() => setSelected(c.leadId)}
                    className={`w-full text-left px-4 py-3 border-b border-gray-50 flex gap-3 items-start transition-colors ${
                      selected === c.leadId ? 'bg-emerald-50' : 'hover:bg-gray-50'}`}
                  >
                    <span className="w-10 h-10 rounded-full bg-orange-50 text-primary font-bold flex items-center justify-center shrink-0">
                      {(c.name || '?').trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={`text-sm truncate ${c.waiting ? 'font-bold text-gray-900' : 'font-semibold text-gray-800'}`}>{c.name}</span>
                        <span className={`text-[11px] shrink-0 ${c.waiting ? 'text-emerald-600 font-bold' : 'text-gray-400'}`}>{when(c.lastAt)}</span>
                      </span>
                      <span className="flex items-center gap-1.5 mt-0.5">
                        {c.lastKind === 'ai' && <Bot size={12} className="text-sky-500 shrink-0" aria-hidden="true" />}
                        <span className={`text-xs truncate ${c.waiting ? 'text-gray-800' : 'text-gray-500'}`}>
                          {prefix(c)}{c.lastText}
                        </span>
                        {c.waiting && <span className="ml-auto w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" aria-label="Waiting for a reply" />}
                      </span>
                      <span className="flex gap-2 mt-1 text-[10px] text-gray-400">
                        {c.course && <span className="truncate">{c.course}</span>}
                        {c.owner && <span className="flex items-center gap-0.5 shrink-0"><UserRound size={10} />{c.owner}</span>}
                        {c.aiPaused && <span className="shrink-0">AI paused</span>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* The open conversation */}
      <div className={`flex-1 min-w-0 flex flex-col ${active ? 'flex' : 'hidden md:flex'}`}>
        {!active ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-gray-400">
            <MessageCircle size={40} className="mb-3 text-gray-200" />
            <p className="text-sm">Pick a conversation to read it and reply.</p>
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-gray-100 flex items-center gap-3">
              <button type="button" onClick={() => setSelected(null)} aria-label="Back to conversations"
                className="md:hidden p-2 -ml-2 rounded-lg hover:bg-gray-100">
                <ArrowLeft size={18} />
              </button>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-gray-900 truncate">{active.name}</p>
                <p className="text-xs text-gray-500 truncate">
                  {[active.phone, active.course, active.owner && `Counsellor: ${active.owner}`].filter(Boolean).join(' · ')}
                </p>
              </div>
              {onOpenLead && (
                <button type="button" onClick={() => onOpenLead(active.leadId)}
                  className="text-xs font-semibold text-gray-600 border border-gray-200 rounded-lg px-3 py-2 hover:bg-gray-50 flex items-center gap-1.5 shrink-0">
                  <ExternalLink size={13} /> Full record
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-4">
              <WhatsAppChat
                key={active.leadId}
                leadId={active.leadId}
                canEdit={canEdit && !active.optedOut}
                onChanged={() => void load()}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminInbox;
