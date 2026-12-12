import { ArrowUpRight } from 'lucide-react';
import { demoOffer } from '../config/demoOffer';

/** Public hosted offer works independently of the unfinished custom payment API. */
export default function DemoRegistrationCTA({ detailed = false }: { courseName: string; detailed?: boolean }) {
  const link = <a href={demoOffer.url} target="_blank" rel="noopener noreferrer" className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-3 px-3 text-sm font-semibold transition-colors ${detailed ? 'bg-primary text-white hover:bg-orange-600' : 'border-2 border-primary text-primary hover:bg-orange-50'}`}>Explore {demoOffer.days}-day demo · ₹{demoOffer.feeRupees}<ArrowUpRight size={15} /></a>;
  if (!detailed) return <div className="px-6 pb-4">{link}</div>;
  return <section className="rounded-2xl border-2 border-primary bg-orange-50 p-6 mb-4">
    <h2 className="font-bold text-gray-900">Explore before you enroll</h2>
    <p className="text-sm text-gray-600 mt-2 mb-4">Our current {demoOffer.days}-day demo offer is ₹{demoOffer.feeRupees}. The full fee is refundable only after attending all seven days. Choose your program and check the schedule on Razorpay.</p>
    {link}
  </section>;
}
