import React, { useEffect, useRef } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';

/** Small pieces shared by the portal's pages, in the site's own look: Poppins, white cards, orange actions. */

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

export const Card: React.FC<React.PropsWithChildren<{ className?: string }>> = ({ className, children }) => (
  <div className={cx('bg-white rounded-2xl border border-gray-100 shadow-sm', className)}>{children}</div>
);

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'dark' | 'ghost' | 'danger'; busy?: boolean };

export const Button: React.FC<ButtonProps> = ({ tone = 'primary', busy, className, children, disabled, ...rest }) => (
  <button
    {...rest}
    disabled={disabled || busy}
    className={cx(
      'inline-flex items-center justify-center gap-2 rounded-xl px-5 min-h-11 text-sm font-semibold transition-colors',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary',
      'disabled:opacity-50 disabled:cursor-not-allowed',
      tone === 'primary' && 'bg-primary text-white hover:bg-orange-600',
      tone === 'dark' && 'bg-secondary text-white hover:bg-black',
      tone === 'ghost' && 'bg-white text-secondary border border-gray-200 hover:border-gray-400',
      tone === 'danger' && 'bg-red-600 text-white hover:bg-red-700',
      className)}
  >
    {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
    {children}
  </button>
);

const CHIP: Record<string, string> = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  amber: 'bg-amber-50 text-amber-800 border-amber-100',
  red: 'bg-red-50 text-red-700 border-red-100',
  blue: 'bg-sky-50 text-sky-700 border-sky-100',
  gray: 'bg-gray-100 text-gray-600 border-gray-200',
  orange: 'bg-orange-50 text-orange-700 border-orange-100',
  purple: 'bg-violet-50 text-violet-700 border-violet-100',
};

export const Chip: React.FC<React.PropsWithChildren<{ tone?: keyof typeof CHIP; className?: string }>> = ({ tone = 'gray', className, children }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', CHIP[tone], className)}>
    {children}
  </span>
);

export const Spinner: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <div className="flex items-center justify-center gap-3 py-16 text-gray-500" role="status">
    <Loader2 className="animate-spin" size={20} aria-hidden="true" /> {label}
  </div>
);

export const ErrorNote: React.FC<React.PropsWithChildren<{ onRetry?: () => void }>> = ({ children, onRetry }) => (
  <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-800">
    <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
    <div className="flex-1">{children}</div>
    {onRetry && <button onClick={onRetry} className="font-semibold underline">Try again</button>}
  </div>
);

export const Empty: React.FC<React.PropsWithChildren<{ title: string }>> = ({ title, children }) => (
  <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
    <p className="font-semibold text-secondary">{title}</p>
    {children && <p className="mt-1 text-sm text-gray-500">{children}</p>}
  </div>
);

// ---------------------------------------------------------------- words and dates

/** Dates are stored in UTC and shown in the student's own time zone, with the zone named. */
export const formatWhen = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

export const timeZoneName = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ');
  } catch { return 'your local time'; }
};

export const formatDuration = (seconds: number): string => {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
};

export const fromNow = (iso: string, now = Date.now()): string => {
  const ms = new Date(iso).getTime() - now;
  const abs = Math.abs(ms), min = Math.round(abs / 60000);
  const text = min < 1 ? 'a moment' : min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} day${Math.round(min / 1440) === 1 ? '' : 's'}`;
  return ms >= 0 ? `in ${text}` : `${text} ago`;
};

export const KIND_LABEL: Record<string, string> = {
  DAILY_PRACTICE: 'Daily practice', TOPIC_QUIZ: 'Topic quiz', CODING_CHALLENGE: 'Coding challenge', SQL_LAB: 'SQL lab',
  DATA_SCIENCE_PROJECT: 'Data science project', SECTIONAL: 'Sectional test', MOCK: 'Mock exam', FINAL: 'Final exam',
};

export const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: 'Single choice', MULTIPLE_CHOICE: 'Multiple choice', NUMERIC: 'Numerical answer', SHORT_ANSWER: 'Short answer',
  OUTPUT_PREDICTION: 'Predict the output', DEBUGGING: 'Debugging', CASE_STUDY: 'Case study', MANUAL: 'Written answer',
  CODING: 'Coding', SQL: 'SQL lab', DATA_SCIENCE: 'Data science',
};

export const LANGUAGE_LABEL: Record<string, string> = { python: 'Python', javascript: 'JavaScript', java: 'Java', c: 'C', cpp: 'C++' };

export const METRIC_LABEL: Record<string, string> = {
  accuracy: 'Accuracy', f1: 'F1 score', roc_auc: 'ROC-AUC', mae: 'Mean absolute error', rmse: 'Root mean squared error', r2: 'R²',
};

export const OUTCOME_LABEL: Record<string, string> = {
  PASSED: 'Passed', WRONG: 'Wrong answer', RUNTIME_ERROR: 'Crashed', TIMEOUT: 'Too slow', MEMORY: 'Out of memory',
  OUTPUT_LIMIT: 'Printed too much', NOT_RUN: 'Not run', OK: 'Finished', COMPILE_ERROR: 'Did not compile',
};

export const STATE: Record<string, { label: string; tone: keyof typeof CHIP }> = {
  UPCOMING: { label: 'Upcoming', tone: 'blue' },
  AVAILABLE: { label: 'Available', tone: 'green' },
  IN_PROGRESS: { label: 'In progress', tone: 'orange' },
  ATTEMPTED: { label: 'Attempted', tone: 'gray' },
  MISSED: { label: 'Missed', tone: 'red' },
  EXEMPT: { label: 'Excused', tone: 'purple' },
  LOCKED: { label: 'Locked', tone: 'gray' },
};

export const GRADING_LABEL: Record<string, string> = {
  SUBMITTED: 'Submitted', QUEUED: 'Queued for grading', GRADING: 'Being graded',
  AWAITING_REVIEW: 'Waiting for your instructor to mark some answers', GRADED: 'Graded',
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keeps the keyboard inside a dialog while it is open: focus moves in, Tab cycles within it,
 * Escape closes it when that is allowed, and focus returns to where it was afterwards.
 */
export const useDialogFocus = <T extends HTMLElement>(open: boolean, onEscape?: () => void) => {
  const ref = useRef<T>(null);
  const escape = useRef(onEscape);
  useEffect(() => { escape.current = onEscape; }, [onEscape]);
  useEffect(() => {
    const box = ref.current;
    if (!open || !box) return;
    const before = document.activeElement as HTMLElement | null;
    const items = () => Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null);
    if (!box.contains(document.activeElement)) (box.querySelector<HTMLElement>('[autofocus]') ?? items()[0] ?? box).focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escape.current) { e.preventDefault(); escape.current(); return; }
      if (e.key !== 'Tab') return;
      const list = items();
      if (list.length === 0) { e.preventDefault(); return; }
      const first = list[0], last = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !box.contains(active)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (before && document.contains(before)) before.focus();
    };
  }, [open]);
  return ref;
};
