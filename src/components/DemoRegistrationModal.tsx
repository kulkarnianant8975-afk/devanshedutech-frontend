import { useEffect, useRef } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { demoOffer } from '../config/demoOffer';
export { openDemoRegistration } from './InlineDemoRegistrationModal';

/** Hosted checkout collects the registration. A visit or redirect is never proof of payment. */
export default function DemoRegistrationModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void; courseName?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const items = panel.current?.querySelectorAll<HTMLElement>('a[href], button');
      if (!items?.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keyDown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keyDown); previous?.focus(); };
  }, [isOpen, onClose]);
  if (!isOpen) return null;
  return <div role="dialog" aria-modal="true" aria-labelledby="hosted-demo-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
    <div ref={panel} onClick={event => event.stopPropagation()} className="relative w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-2xl">
      <button aria-label="Close" onClick={onClose} className="absolute right-4 top-4 p-2 rounded-full hover:bg-gray-100"><X size={19} /></button>
      <p className="text-xs font-bold uppercase tracking-widest text-orange-600 mb-3">Explore before you enroll</p>
      <h2 id="hosted-demo-title" className="text-2xl font-bold text-gray-900 pr-5">{demoOffer.days} days. New possibilities.</h2>
      <p className="mt-3 text-gray-600 text-sm leading-relaxed">Register for the current demo offer for ₹{demoOffer.feeRupees}. Choose your course and enter your details on Razorpay.</p>
      <p className="mt-3 text-xs text-gray-500">Full refund only after attending all seven days. Review the available programs and schedule on the payment page before paying.</p>
      <a href={demoOffer.url} target="_blank" rel="noopener noreferrer" className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-primary py-3 px-4 font-bold text-white hover:bg-orange-600">Continue to Razorpay · ₹{demoOffer.feeRupees}<ArrowUpRight size={17} /></a>
      <p className="mt-4 text-xs leading-relaxed text-gray-500">Already paid? Contact the institute with your payment reference. Please do not pay again.</p>
      <a href="/contact" className="mt-2 inline-block text-xs font-semibold text-orange-600 underline">Contact the institute</a>
    </div>
  </div>;
}
