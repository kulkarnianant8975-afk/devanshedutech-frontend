import api, { publicApi } from './api';

/** Recovered from the deployed Paid Demos screen; payment values remain server-authoritative. */
export type PaidDemoStatus = 'AWAITING_PAYMENT' | 'PAID' | 'REFUND_PENDING' | 'REFUNDED' | 'FORFEITED';
export interface PaidDemoRegistration {
  id: string;
  leadId: string;
  studentName: string;
  course: string;
  mobileNumber: string;
  amountRupees: number;
  days: number;
  status: PaidDemoStatus;
  statusLabel: string;
  startDate: string | null;
  attendance: (boolean | null)[];
  presentDays: number;
  absentDays: number;
  refundEligible: boolean;
  forfeitable: boolean;
  createdAt: string;
  paidAt?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpayRefundId?: string | null;
  lastError?: string | null;
  closeNote?: string | null;
}
export interface PaidDemoBoard {
  registrations: PaidDemoRegistration[];
  feeRupees: number;
  days: number;
  live: boolean;
  paymentsAvailable: boolean;
}

export const paidDemoService = {
  board: (status?: PaidDemoStatus) => api.get<PaidDemoBoard>('/demo-registrations', {
    params: status ? { status } : {},
  }).then(response => response.data),
  setStartDate: (id: string, startDate: string) =>
    api.post<PaidDemoRegistration>(`/demo-registrations/${encodeURIComponent(id)}/start-date`, { startDate })
      .then(response => response.data),
  markDay: (id: string, day: number, attended: boolean | null) =>
    api.post<PaidDemoRegistration>(`/demo-registrations/${encodeURIComponent(id)}/attendance`, { day, attended })
      .then(response => response.data),
  refund: (id: string, note?: string) =>
    api.post<PaidDemoRegistration>(`/demo-registrations/${encodeURIComponent(id)}/refund`, { note })
      .then(response => response.data),
  forfeit: (id: string, note?: string) =>
    api.post<PaidDemoRegistration>(`/demo-registrations/${encodeURIComponent(id)}/forfeit`, { note })
      .then(response => response.data),
};

export interface PaidDemoTerms { available: boolean; feeRupees: number; days: number; }
export interface PaidDemoStart {
  fullName: string; mobileNumber: string; course: string; acceptedTerms: true;
  email?: string; education?: string; cityName?: string; sourceDetail?: string;
  utmSource?: string; utmMedium?: string; utmCampaign?: string; referrerUrl?: string;
}
export interface PaidDemoOrder {
  keyId: string; amountPaise: number; currency: string; orderId: string; registrationId: string;
  description?: string; prefillName?: string; prefillEmail?: string; prefillContact?: string;
}
export const paidDemoRegistrationService = {
  terms: () => publicApi.get<PaidDemoTerms>('/public/demo-registrations/terms').then(response => response.data),
  start: (request: PaidDemoStart) => publicApi.post<PaidDemoOrder>('/public/demo-registrations', request).then(response => response.data),
  confirm: (razorpayOrderId: string, razorpayPaymentId: string, razorpaySignature: string) =>
    publicApi.post('/public/demo-registrations/confirm', { razorpayOrderId, razorpayPaymentId, razorpaySignature }).then(response => response.data),
};
