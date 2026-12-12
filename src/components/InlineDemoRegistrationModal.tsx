import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { paidDemoRegistrationService, type PaidDemoTerms } from '../services/paidDemos';
import { errorMessage } from '../services/api';
import { getAttribution } from '../lib/attribution';

interface CheckoutResult { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string; }
interface CheckoutOptions {
  key: string; amount: number; currency: string; order_id: string; name: string;
  description?: string; prefill: { name?: string; email?: string; contact?: string };
  notes: { registration_id: string }; theme: { color: string };
  modal: { confirm_close: boolean; ondismiss: () => void }; handler: (result: CheckoutResult) => Promise<void>;
}
interface CheckoutInstance {
  on: (event: 'payment.failed', callback: () => void) => void;
  open: () => void;
}
interface CheckoutWindow extends Window { Razorpay?: new (options: CheckoutOptions) => CheckoutInstance; }
let checkoutScript: Promise<boolean> | null = null;
function loadCheckout(): Promise<boolean> {
  if ((window as CheckoutWindow).Razorpay) return Promise.resolve(true);
  if (!checkoutScript) checkoutScript = new Promise(resolve => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    const timeout = window.setTimeout(() => { checkoutScript = null; script.remove(); resolve(false); }, 15000);
    script.onload = () => {
      window.clearTimeout(timeout);
      const loaded = Boolean((window as CheckoutWindow).Razorpay);
      if (!loaded) { script.remove(); checkoutScript = null; }
      resolve(loaded);
    };
    script.onerror = () => { window.clearTimeout(timeout); checkoutScript = null; script.remove(); resolve(false); };
    document.body.appendChild(script);
  });
  return checkoutScript;
}

export const openDemoRegistration = (courseName?: string) =>
  window.dispatchEvent(new CustomEvent('open-demo-registration', { detail: { courseName } }));

interface Props { isOpen: boolean; onClose: () => void; courseName?: string; }
const emptyForm = { fullName: '', mobile: '', email: '', education: '', city: '', course: '' };
/** Reconstructed from the shipped index-DppcCSFs.js form. The server owns all payment decisions. */
export default function DemoRegistrationModal({ isOpen, onClose, courseName }: Props) {
  const [terms, setTerms] = useState<PaidDemoTerms | null>(null);
  const [termsLoading, setTermsLoading] = useState(false);
  const [form, setForm] = useState({ ...emptyForm, course: courseName ?? '' });
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<'form' | 'paying' | 'confirming' | 'done' | 'pending'>('form');
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const busy = state === 'paying' || state === 'confirming';

  useEffect(() => {
    if (courseName) setForm(current => ({ ...current, course: courseName }));
  }, [courseName]);
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setTermsLoading(true);
    setTerms(null);
    setError(null);
    void paidDemoRegistrationService.terms().then(result => {
      if (active) setTerms(result);
    }).catch(failure => {
      if (active) setError(errorMessage(failure, 'Paid demo registration is unavailable. Please contact the institute before paying.'));
    }).finally(() => { if (active) setTermsLoading(false); });
    return () => { active = false; };
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dialog.current?.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.click();
      if (event.key !== 'Tab') return;
      const controls = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href], [tabindex="0"]');
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', keyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', keyDown);
      previousFocus?.focus();
    };
  }, [isOpen]);

  const close = () => {
    if (busy) return;
    if (state === 'done' || state === 'pending') {
      setForm({ ...emptyForm, course: courseName ?? '' }); setAccepted(false); setState('form'); setPaymentId(null);
    }
    onClose();
  };
  const fee = terms?.feeRupees ?? 1000;
  const days = terms?.days ?? 7;
  const available = Boolean(terms?.available);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !available) return;
    const invalid: Record<string, string> = {};
    if (form.fullName.trim().length < 2) invalid.fullName = 'Please enter your full name';
    if (!/^(?:91)?[6-9]\d{9}$/.test(form.mobile.replace(/\D/g, '').replace(/^0/, ''))) invalid.mobile = 'Enter a valid 10-digit mobile number';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) invalid.email = 'Enter a valid email address';
    if (!form.course.trim()) invalid.course = 'Please choose the course';
    if (!accepted) invalid.accepted = 'Please accept the refund terms to continue';
    setErrors(invalid);
    if (Object.keys(invalid).length) return;
    setState('paying'); setError(null);
    try {
      // Ask our server first. No third-party script is loaded if registration is unavailable.
      const order = await paidDemoRegistrationService.start({
        fullName: form.fullName.trim(), mobileNumber: form.mobile.trim(), email: form.email.trim().toLowerCase() || undefined,
        education: form.education.trim() || undefined, cityName: form.city.trim() || undefined,
        course: form.course.trim(), acceptedTerms: true,
        sourceDetail: `${days}-day paid demo — ${form.course.trim()}`, ...getAttribution(),
      });
      if (!order.orderId || !order.keyId || !order.registrationId || !Number.isInteger(order.amountPaise)
          || order.amountPaise !== Math.round(fee * 100) || order.currency !== 'INR') {
        throw new Error('Invalid payment order');
      }
      if (!await loadCheckout() || !(window as CheckoutWindow).Razorpay) {
        setState('form'); setError('The payment page could not load. Check your connection and try again.'); return;
      }
      const Checkout = (window as CheckoutWindow).Razorpay!;
      const checkout = new Checkout({
        key: order.keyId, amount: order.amountPaise, currency: order.currency, order_id: order.orderId,
        name: 'Devansh Edutech', description: order.description,
        prefill: { name: order.prefillName, email: order.prefillEmail, contact: order.prefillContact },
        notes: { registration_id: order.registrationId }, theme: { color: '#FF6A00' },
        modal: { confirm_close: true, ondismiss: () => {
          setState(current => current === 'paying' ? 'form' : current);
          setError(current => current ?? 'Checkout closed. If money left your account, contact the institute before trying again.');
        } },
        handler: async result => {
          setState('confirming'); setPaymentId(result.razorpay_payment_id);
          if (result.razorpay_order_id !== order.orderId) {
            setState('pending'); return;
          }
          try {
            await paidDemoRegistrationService.confirm(result.razorpay_order_id, result.razorpay_payment_id, result.razorpay_signature);
            setError(null); setState('done');
          } catch {
            // A network failure cannot establish whether money was captured. Never ask to repay.
            setState('pending');
          }
        },
      });
      checkout.on('payment.failed', () => {
        setState('form'); setError('Payment was not confirmed. If money left your account, contact the institute before trying again.');
      });
      checkout.open();
    } catch (failure) {
      setState('form'); setError(errorMessage(failure, 'We could not start the payment. Contact the institute if this continues.'));
    }
  };
  if (!isOpen) return null;
  const inputClass = 'w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';
  return <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
    <div className="absolute inset-0 bg-secondary/80 backdrop-blur-sm" onClick={close} />
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="demo-reg-title" tabIndex={-1}
      className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-[32px] bg-white shadow-2xl">
      <header className="relative shrink-0 bg-primary p-8 text-white">
        <button onClick={close} disabled={busy} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 hover:bg-white/20 disabled:opacity-40"><X size={24} /></button>
        <h2 id="demo-reg-title" className="pr-7 text-2xl font-bold">Book your {days}-day demo</h2>
        <p className="mt-1 text-orange-100">₹{fee} registration · refundable when you attend all {days} days</p>
      </header>
      <div className="overflow-y-auto p-6 sm:p-8">
        {termsLoading ? <p role="status" className="flex items-center gap-2 text-gray-500"><Loader2 size={18} className="animate-spin" />Checking registration availability…</p>
          : state === 'done' ? <div className="py-8 text-center">
            <CheckCircle2 size={48} className="mx-auto mb-4 text-green-600" />
            <h3 className="text-2xl font-bold">You’re registered!</h3>
            <p className="mt-2 text-gray-500">Your registration is confirmed. A counsellor will call to arrange your demo start date for {form.course}.</p>
            {paymentId && <p className="mt-4 break-all text-xs text-gray-500">Payment id: {paymentId}</p>}
          </div> : state === 'pending' ? <div className="py-8 text-center">
            <AlertCircle size={44} className="mx-auto mb-4 text-amber-600" />
            <h3 className="text-2xl font-bold">Payment confirmation pending</h3>
            <p className="mt-2 text-gray-500">We could not confirm the payment with the server. Do not pay again. Contact the institute with the reference below.</p>
            {paymentId && <p className="mt-4 break-all text-xs text-gray-500">Payment id: {paymentId}</p>}
            <a href="/contact" className="mt-4 inline-block font-semibold text-primary underline">Contact the institute</a>
          </div> : !available ? <div role="alert" className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <h3 className="font-bold">Paid demo registration is unavailable</h3>
            <p className="text-sm">{error ?? 'Online paid registration is not enabled. Contact the institute to arrange your demo.'}</p>
            <a href="/contact" className="inline-block text-sm font-bold underline">Contact the institute</a>
          </div> : <form onSubmit={event => void submit(event)} noValidate className="space-y-4">
            <fieldset disabled={busy} className="space-y-4">
              {(['fullName', 'mobile', 'email', 'education', 'city', 'course'] as const).map(field => {
                const labels = { fullName: 'Full name *', mobile: 'Mobile number *', email: 'Email', education: 'Education', city: 'City', course: 'Course *' };
                return <div key={field}>
                  <label htmlFor={`dr-${field}`} className="mb-1 block text-sm font-bold text-gray-700">{labels[field]}</label>
                  <input id={`dr-${field}`} value={form[field]} type={field === 'mobile' ? 'tel' : field === 'email' ? 'email' : 'text'}
                    autoComplete={field === 'fullName' ? 'name' : field === 'email' ? 'email' : field === 'mobile' ? 'tel' : field === 'city' ? 'address-level2' : undefined}
                    disabled={busy || (field === 'course' && Boolean(courseName))}
                    onChange={event => setForm(current => ({ ...current, [field]: event.target.value }))}
                    aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? `dr-${field}-error` : undefined} className={inputClass} />
                  {errors[field] && <p id={`dr-${field}-error`} className="mt-1 text-xs text-red-600">{errors[field]}</p>}
                </div>;
              })}
              <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4">
                <p className="mb-2 text-sm font-bold">How the ₹{fee} works</p>
                <ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-gray-700">
                  <li>Attend all {days} days of the demo and the full ₹{fee} is refunded.</li>
                  <li>If you miss any day, the ₹{fee} is not refundable.</li>
                  <li>Refunds return to the account you paid from, usually within 5–7 working days.</li>
                </ul>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} className="mt-0.5 accent-orange-500" />I have read and agree to these terms.</label>
                {errors.accepted && <p className="mt-1 text-xs text-red-600">{errors.accepted}</p>}
              </div>
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
              <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-lg font-bold text-white disabled:opacity-60">
                {busy && <Loader2 size={20} className="animate-spin" />}{state === 'confirming' ? 'Confirming your payment…' : busy ? 'Opening payment…' : `Pay ₹${fee} & register`}
              </button>
              <p className="text-center text-[11px] text-gray-400">Secure payment by Razorpay — UPI, cards, net banking and wallets.</p>
            </fieldset>
          </form>}
      </div>
    </div>
  </div>;
}
