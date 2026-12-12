import { demoOffer } from '../../config/demoOffer';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, IndianRupee, RotateCcw, XCircle } from 'lucide-react';
import { paidDemoService, type PaidDemoBoard, type PaidDemoRegistration } from '../../services/paidDemos';
import { errorMessage } from '../../services/api';
import { can } from '../../lib/permissions';
import { useToast } from '../../lib/toast';
import type { UserResponseDTO } from '../../dtos';
import SectionIntro from './SectionIntro';

/** Reconstructed editable source from the live Admin-Ix0lMeHj.js screen, not original source. */
const FILTERS = [
  { id: 'active', label: 'In progress', test: (entry: PaidDemoRegistration) => entry.status === 'PAID' || entry.status === 'REFUND_PENDING' },
  { id: 'refund', label: 'Ready to refund', test: (entry: PaidDemoRegistration) => entry.refundEligible },
  { id: 'unpaid', label: 'Did not pay', test: (entry: PaidDemoRegistration) => entry.status === 'AWAITING_PAYMENT' },
  { id: 'closed', label: 'Closed', test: (entry: PaidDemoRegistration) => entry.status === 'REFUNDED' || entry.status === 'FORFEITED' },
  { id: 'all', label: 'All', test: () => true },
] as const;
const STATUS_TONE = {
  AWAITING_PAYMENT: 'bg-gray-100 text-gray-600', PAID: 'bg-sky-100 text-sky-800',
  REFUND_PENDING: 'bg-amber-100 text-amber-800', REFUNDED: 'bg-emerald-100 text-emerald-800',
  FORFEITED: 'bg-red-100 text-red-700',
};
const shortDate = (value?: string | null) => value
  ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
const dayLabel = (start: string, offset: number) => {
  const day = new Date(`${start}T00:00:00`);
  day.setDate(day.getDate() + offset);
  return shortDate(day.toISOString());
};
const nextAttendance = (value: boolean | null): boolean | null => value === null ? true : value ? false : null;

interface Props {
  currentUser?: UserResponseDTO | null;
  /** The admin shell owns lead navigation so this screen keeps one source of drawer state. */
  onOpenLead?: (leadId: string) => void;
}
export default function AdminPaidDemos({ currentUser, onOpenLead }: Props) {
  const toast = useToast();
  const [board, setBoard] = useState<PaidDemoBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('active');
  const [busyId, setBusyId] = useState<string | null>(null);
  const mayEdit = can(currentUser, 'LEAD_EDIT');
  // Recovered permission is deliberately not replaced with SETTINGS_MANAGE. An integration
  // must explicitly grant financial authority before a money-moving control is offered.
  const mayRefund = currentUser?.permissions?.some(permission => String(permission) === 'PAYMENT_REFUND') ?? false;
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await paidDemoService.board();
      if (!Array.isArray(result.registrations)) throw new Error('Invalid registration response');
      setBoard(result);
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error, 'Could not load the demo registrations. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const registrations = useMemo(() => board?.registrations ?? [], [board]);
  const visible = registrations.filter(FILTERS.find(item => item.id === filter)!.test);

  const act = async (entry: PaidDemoRegistration, send: () => Promise<PaidDemoRegistration>, message?: string) => {
    if (busyId || loadError) return;
    setBusyId(entry.id);
    try {
      const updated = await send();
      setBoard(current => current && { ...current, registrations: current.registrations.map(item => item.id === updated.id ? updated : item) });
      if (message) toast.success(message);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save that. Please try again.'));
      await load();
    } finally {
      setBusyId(null);
    }
  };
  const refund = (entry: PaidDemoRegistration) => {
    if (!board?.paymentsAvailable || !mayRefund) return;
    if (!window.confirm(`Refund ₹${entry.amountRupees} to ${entry.studentName} through Razorpay?\n\n${board.live ? 'This sends real money back to their account.' : 'Test mode: no real money moves.'}`)) return;
    void act(entry, () => paidDemoService.refund(entry.id), `Refund of ₹${entry.amountRupees} started for ${entry.studentName}.`);
  };
  const forfeit = (entry: PaidDemoRegistration) => {
    if (!board?.paymentsAvailable || !mayRefund) return;
    const note = window.prompt(`Keep ${entry.studentName}'s ₹${entry.amountRupees}? They missed ${entry.absentDays} of ${entry.days} days.\n\nAdd a note for the record (optional):`, '');
    if (note !== null) void act(entry, () => paidDemoService.forfeit(entry.id, note || undefined), `${entry.studentName}'s fee is recorded as kept.`);
  };

  if (loading && !board) return <p role="status" className="py-12 text-center text-gray-500">Loading paid demo registrations…</p>;
  return <div className="space-y-4">
    <SectionIntro screen="AdminDemoRegistrations"
      purpose={`Students who paid ₹${board?.feeRupees ?? demoOffer.feeRupees} for the ${board?.days ?? demoOffer.days}-day demo.`}
      steps={['Call each new payment the same day and agree a start date, then set it here.',
        'Tap a day to mark it: once for attended, twice for missed, three times to clear.',
        `All ${board?.days ?? demoOffer.days} days attended → an administrator refunds. A missed day → the fee is kept.`]} />
    {loadError && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50 p-4 text-red-700">
      <AlertCircle size={20} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">Paid Demos is unavailable</p>
        <p className="mt-1 text-sm">{loadError}</p>
        <p className="mt-2 text-xs">The current ₹{demoOffer.feeRupees} Razorpay page can accept registrations. Automatic payment tracking in this CRM is not connected yet.</p>
        <a href={demoOffer.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold underline">Open the current registration page</a>
      </div>
      <button onClick={() => void load()} disabled={loading} className="shrink-0 text-sm font-semibold underline disabled:opacity-50">{loading ? 'Checking…' : 'Retry'}</button>
    </div>}
    {board && !board.paymentsAvailable && <div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
      <AlertTriangle size={20} className="mt-0.5 shrink-0" />
      <p className="text-sm">Automatic payment tracking is not connected. Registrations can still be collected through the hosted Razorpay page; verify their payment references in Razorpay before recording attendance or refunds.</p>
    </div>}
    {board && <>
      <div className="flex flex-wrap items-center gap-2" aria-label="Registration filters">
        {FILTERS.map(item => <button key={item.id} onClick={() => setFilter(item.id)}
          aria-pressed={filter === item.id}
          className={`rounded-xl border px-3.5 py-2 text-sm font-bold ${filter === item.id ? 'border-secondary bg-secondary text-white' : 'border-gray-200 bg-white text-gray-600'}`}>
          {item.label} <span className="tabular-nums opacity-70">{registrations.filter(item.test).length}</span>
        </button>)}
        {board.live && <span className="ml-auto rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold uppercase text-emerald-800">Live payments</span>}
      </div>
      {visible.length === 0 && <p className="rounded-2xl border border-gray-100 bg-white py-12 text-center text-sm text-gray-400">Nothing here.</p>}
      <div className="space-y-3">{visible.map(entry => {
        const busy = busyId !== null || Boolean(loadError) || loading;
        const paid = entry.status === 'PAID';
        return <article key={entry.id} className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1">
              {onOpenLead ? <button onClick={() => onOpenLead(entry.leadId)} className="text-left font-bold text-gray-900 hover:text-primary">{entry.studentName}</button> : <p className="font-bold text-gray-900">{entry.studentName}</p>}
              <p className="text-xs text-gray-500">{entry.course} · {entry.mobileNumber}{entry.paidAt ? ` · paid ${shortDate(entry.paidAt)}` : ` · started ${shortDate(entry.createdAt)}`}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-bold tabular-nums"><IndianRupee size={14} />{entry.amountRupees}</span>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_TONE[entry.status]}`}>{entry.statusLabel}</span>
          </div>
          {entry.status !== 'AWAITING_PAYMENT' && <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="text-xs font-bold text-gray-500">Starts <input type="date" value={entry.startDate ?? ''}
              aria-label={`Start date for ${entry.studentName}`} disabled={!paid || !mayEdit || busy}
              onChange={event => { if (event.target.value) void act(entry, () => paidDemoService.setStartDate(entry.id, event.target.value), `Start date set for ${entry.studentName}.`); }}
              className="ml-1 rounded-lg border border-gray-200 px-2 py-1.5 text-sm text-gray-900 disabled:bg-gray-50" /></label>
            <div role="group" aria-label={`Attendance for ${entry.studentName}`} className="flex flex-wrap gap-1.5">
              {entry.attendance.map((value, index) => <button key={index} disabled={!paid || !mayEdit || !entry.startDate || busy}
                onClick={() => void act(entry, () => paidDemoService.markDay(entry.id, index + 1, nextAttendance(value)))}
                aria-label={`Day ${index + 1}: ${value === true ? 'attended' : value === false ? 'missed' : 'not marked'}`}
                className={`w-12 rounded-lg border py-1 text-center disabled:opacity-60 ${value === true ? 'border-emerald-600 bg-emerald-600 text-white' : value === false ? 'border-red-500 bg-red-500 text-white' : 'border-gray-200 bg-white text-gray-500'}`}>
                <span className="block text-[11px] font-bold">D{index + 1}</span>
                <span className="block text-[9px] opacity-80">{entry.startDate ? dayLabel(entry.startDate, index) : '—'}</span>
              </button>)}
            </div>
            <span className="text-xs tabular-nums text-gray-500">{entry.presentDays}/{entry.days} attended</span>
          </div>}
          {entry.lastError && <p className="mt-3 flex items-start gap-1.5 text-xs text-red-600"><AlertCircle size={13} />{entry.lastError}</p>}
          {entry.closeNote && <p className="mt-2 text-xs text-gray-500">Note: {entry.closeNote}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {entry.refundEligible && <span className="flex items-center gap-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={13} />Attended every day — refund due</span>}
            {entry.forfeitable && <span className="flex items-center gap-1 text-xs font-bold text-red-600"><XCircle size={13} />Missed {entry.absentDays} {entry.absentDays === 1 ? 'day' : 'days'} — not refundable</span>}
            <div className="ml-auto flex gap-2">
              {mayRefund && entry.refundEligible && <button onClick={() => refund(entry)} disabled={busy || !board.paymentsAvailable}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><RotateCcw size={14} />Refund ₹{entry.amountRupees}</button>}
              {mayRefund && entry.forfeitable && <button onClick={() => forfeit(entry)} disabled={busy || !board.paymentsAvailable}
                className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 disabled:opacity-50">Keep the fee</button>}
            </div>
          </div>
          <p className="mt-2 break-all font-mono text-[10px] text-gray-400">{[entry.razorpayOrderId, entry.razorpayPaymentId, entry.razorpayRefundId].filter(Boolean).join(' · ')}</p>
        </article>;
      })}</div>
    </>}
  </div>;
}
