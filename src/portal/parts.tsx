import React from 'react';
import { CheckCircle2, ChevronDown, CircleDashed, CircleSlash, Clock3, XCircle } from 'lucide-react';
import { cx } from './ui';

/**
 * The pieces a marked paper is laid out with, for the student's result and the teacher's view
 * alike: a card per part of the paper, a part that opens and closes, and one line per question
 * that opens to show the whole of it.
 */
export type Outcome = 'CORRECT' | 'PARTIAL' | 'WRONG' | 'SKIPPED' | 'PENDING';

export const OUTCOME: Record<Outcome, { label: string; tone: 'green' | 'amber' | 'red' | 'gray'; text: string; Icon: typeof CheckCircle2 }> = {
  CORRECT: { label: 'Correct', tone: 'green', text: 'text-emerald-600', Icon: CheckCircle2 },
  PARTIAL: { label: 'Partly right', tone: 'amber', text: 'text-amber-500', Icon: CircleDashed },
  WRONG: { label: 'Wrong', tone: 'red', text: 'text-red-500', Icon: XCircle },
  SKIPPED: { label: 'Not answered', tone: 'gray', text: 'text-gray-400', Icon: CircleSlash },
  PENDING: { label: 'Being marked', tone: 'amber', text: 'text-amber-500', Icon: Clock3 },
};

export interface PartTotal {
  title: string; awarded: number; max: number; questions: number; countBest?: number | null;
  counts: Record<Outcome, number>;
}

const tidy = (n: number) => String(Math.round(n * 100) / 100);

/** One card per part of the paper: its marks, a bar, and how the answers went. */
export const PartCards: React.FC<{ parts: PartTotal[]; onPick?: (index: number) => void }> = ({ parts, onPick }) => (
  <div className={cx('grid grid-cols-1 gap-3', parts.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : parts.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
    {parts.map((p, i) => {
      const share = p.max > 0 ? Math.max(0, Math.min(100, (p.awarded / p.max) * 100)) : 0;
      return (
        <button key={i} type="button" onClick={() => onPick?.(i)}
          className="min-w-0 rounded-2xl border border-gray-100 bg-white p-4 text-left shadow-sm hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <p className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-secondary" title={p.title}>{p.title}</p>
          <p className="mt-1 text-2xl font-bold text-secondary">{tidy(p.awarded)}<span className="text-sm font-semibold text-gray-400"> / {tidy(p.max)}</span></p>
          <div className="mt-2 h-1.5 rounded-full bg-gray-100"><div className={cx('h-1.5 rounded-full', share >= 60 ? 'bg-emerald-500' : share >= 40 ? 'bg-amber-400' : 'bg-red-400')} style={{ width: `${share}%` }} /></div>
          <p className="mt-2 text-xs text-gray-600">
            <span className="text-emerald-700">{p.counts.CORRECT} right</span>
            {p.counts.PARTIAL > 0 && <> · <span className="text-amber-600">{p.counts.PARTIAL} partly</span></>}
            {' · '}<span className="text-red-600">{p.counts.WRONG} wrong</span>
            {p.counts.SKIPPED > 0 && <> · {p.counts.SKIPPED} not answered</>}
            {p.counts.PENDING > 0 && <> · <span className="text-amber-600">{p.counts.PENDING} to mark</span></>}
          </p>
          {p.countBest ? <p className="mt-1 text-xs text-sky-800">Best {p.countBest} of {p.questions} count</p> : null}
        </button>
      );
    })}
  </div>
);

/** A part of the paper that opens and closes. */
export const PartSection: React.FC<React.PropsWithChildren<{ id: string; total: PartTotal; open: boolean; onToggle: () => void; note?: React.ReactNode }>> = ({ id, total, open, onToggle, note, children }) => (
  <section id={id} className="scroll-mt-24 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
    <button type="button" onClick={onToggle} aria-expanded={open}
      className="flex w-full flex-wrap items-center justify-between gap-3 bg-gray-50 px-5 py-3 text-left hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
      <span className="min-w-0">
        <span className="block text-base font-bold text-secondary">{total.title}</span>
        <span className="block text-xs text-gray-600">{total.questions} question{total.questions === 1 ? '' : 's'}{total.countBest ? ` · best ${total.countBest} count` : ''}{note ? <> · {note}</> : null}</span>
      </span>
      <span className="flex items-center gap-3">
        <span className="text-base font-bold text-secondary">{tidy(total.awarded)} / {tidy(total.max)}</span>
        <ChevronDown size={18} className={cx('text-gray-500 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </span>
    </button>
    {open && <div className="divide-y divide-gray-100">{children}</div>}
  </section>
);

/** One question on one line. Opens to show the whole question and its answer. */
export const QuestionLine: React.FC<React.PropsWithChildren<{
  n: number; outcome: Outcome; text: string; kind: string; answer?: React.ReactNode; marks: string; open: boolean; onToggle: () => void; badge?: React.ReactNode;
}>> = ({ n, outcome, text, kind, answer, marks, open, onToggle, badge, children }) => {
  const o = OUTCOME[outcome];
  return (
    <div className={cx(open && 'bg-orange-50/40')}>
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-gray-50 sm:gap-3 sm:px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
        <o.Icon size={18} className={cx('shrink-0', o.text)} aria-label={o.label} />
        <span className="w-9 shrink-0 text-sm font-semibold text-gray-500">Q{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-secondary">{text}</span>
          <span className="block truncate text-xs text-gray-500">{kind}{answer ? <> · {answer}</> : null}</span>
        </span>
        {badge}
        <span className="shrink-0 text-right text-sm font-bold text-secondary sm:w-16">{marks}</span>
        <ChevronDown size={16} className={cx('shrink-0 text-gray-400 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && <div className="min-w-0 px-3 pb-5 pt-1 sm:px-5">{children}</div>}
    </div>
  );
};

/** Which answers to show. */
export const AnswerFilter: React.FC<{ value: string; onChange: (v: string) => void; options: { id: string; label: string; count: number }[] }> = ({ value, onChange, options }) => (
  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Which answers to show">
    {options.filter(o => o.id === 'ALL' || o.count > 0).map(o => (
      <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
        className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          value === o.id ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400')}>
        {o.label} ({o.count})
      </button>
    ))}
  </div>
);

/** Adds a part's questions up, honouring "best N count". */
export const totalOf = (title: string, rows: { outcome: Outcome; awarded: number; marks: number }[], countBest?: number | null): PartTotal => {
  const counts: Record<Outcome, number> = { CORRECT: 0, PARTIAL: 0, WRONG: 0, SKIPPED: 0, PENDING: 0 };
  rows.forEach(r => { counts[r.outcome] += 1; });
  let awarded = rows.reduce((n, r) => n + r.awarded, 0), max = rows.reduce((n, r) => n + r.marks, 0);
  if (countBest && countBest < rows.length) {
    awarded = rows.map(r => r.awarded).sort((a, b) => b - a).slice(0, countBest).reduce((n, v) => n + v, 0);
    max = (max / rows.length) * countBest;
  }
  return { title, awarded, max, questions: rows.length, countBest: countBest && countBest < rows.length ? countBest : null, counts };
};

/** The first line of a question, short enough for one row. */
export const firstLine = (prompt: string, title?: string | null): string => {
  const line = (title && title.trim()) || prompt.trim().split('\n').find(l => l.trim()) || '';
  return line.length > 110 ? `${line.slice(0, 107)}…` : line;
};
