/**
 * Current public hosted offer supplied by the institute; payment confirmation stays server-side.
 * The fee shown here must be the amount the Razorpay page charges (₹999 since 2026-12-29, same link as the earlier ₹199).
 */
export const demoOffer = {
  url: 'https://rzp.io/rzp/ZcTb7FkI',
  pageId: 'pl_U92uXJuJ2ZBhgT',
  feeRupees: 999,
  days: 7,
  refundRequiresFullAttendance: true,
  courses: ['AI Engineering', 'Data Science & Machine Learning', 'Data Analytics with Generative AI', 'AI & Machine Learning', 'Python', 'Ai launchpad'],
} as const;
