import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminPaidDemos from '../components/admin/AdminPaidDemos';
import { paidDemoService, type PaidDemoBoard, type PaidDemoRegistration } from '../services/paidDemos';
import type { UserResponseDTO } from '../dtos';
import { ToastProvider } from '../lib/toast';

vi.mock('../services/paidDemos', () => ({ paidDemoService: {
  board: vi.fn(), setStartDate: vi.fn(), markDay: vi.fn(), refund: vi.fn(), forfeit: vi.fn(),
} }));
vi.mock('../services/api', () => ({ errorMessage: (error: { response?: { data?: { message?: string } } }, fallback: string) => error.response?.data?.message ?? fallback }));
const entry: PaidDemoRegistration = {
  id: 'reg-1', leadId: 'lead-1', studentName: 'Test Student', course: 'Python', mobileNumber: '9876543210',
  amountRupees: 1000, days: 7, status: 'PAID', statusLabel: 'Paid', startDate: '2026-12-11',
  attendance: [null, null, null, null, null, null, null], presentDays: 0, absentDays: 0,
  refundEligible: false, forfeitable: false, createdAt: '2026-12-10T10:00:00', paidAt: '2026-12-10T10:01:00',
  razorpayOrderId: 'order_example', razorpayPaymentId: 'pay_example',
};
const board: PaidDemoBoard = { registrations: [entry], feeRupees: 1000, days: 7, live: false, paymentsAvailable: true };
const staff = (permissions: string[]): UserResponseDTO => ({ id: 'staff', email: 'staff@example.test', displayName: 'Staff', role: 'ADMIN', active: true, permissions } as UserResponseDTO);
const mount = (permissions = ['LEAD_EDIT'], onOpenLead?: (id: string) => void) => render(
  <ToastProvider><AdminPaidDemos currentUser={staff(permissions)} onOpenLead={onOpenLead} /></ToastProvider>
);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(paidDemoService.board).mockResolvedValue(board);
});

describe('Recovered Paid Demos screen', () => {
  it('shows unavailable integration honestly without a fake empty payment board', async () => {
    vi.mocked(paidDemoService.board).mockRejectedValue({ response: { status: 503, data: { message: 'Install and configure the payment integration. If you already paid, do not pay again.' } } });
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Install and configure the payment integration');
    expect(screen.getByRole('alert')).toHaveTextContent('do not pay again');
    expect(screen.queryByText('Nothing here.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /in progress/i })).not.toBeInTheDocument();
  });

  it('retries loading after the installation becomes available', async () => {
    vi.mocked(paidDemoService.board).mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Test Student')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('uses server status for unpaid and closed filter membership', async () => {
    vi.mocked(paidDemoService.board).mockResolvedValue({ ...board, registrations: [entry,
      { ...entry, id: 'unpaid', studentName: 'Unpaid Student', status: 'AWAITING_PAYMENT', statusLabel: 'Awaiting payment' },
      { ...entry, id: 'closed', studentName: 'Refunded Student', status: 'REFUNDED', statusLabel: 'Refunded' },
    ] });
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: /did not pay 1/i }));
    expect(screen.getByText('Unpaid Student')).toBeInTheDocument();
    expect(screen.queryByText('Test Student')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /closed 1/i }));
    expect(screen.getByText('Refunded Student')).toBeInTheDocument();
    expect(screen.queryByText('Unpaid Student')).not.toBeInTheDocument();
  });

  it('cycles attendance through attended, missed and unmarked using server responses', async () => {
    vi.mocked(paidDemoService.markDay)
      .mockResolvedValueOnce({ ...entry, attendance: [true, null, null, null, null, null, null], presentDays: 1 })
      .mockResolvedValueOnce({ ...entry, attendance: [false, null, null, null, null, null, null], absentDays: 1 })
      .mockResolvedValueOnce(entry);
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Day 1: not marked' }));
    await user.click(await screen.findByRole('button', { name: 'Day 1: attended' }));
    await user.click(await screen.findByRole('button', { name: 'Day 1: missed' }));
    await waitFor(() => expect(paidDemoService.markDay).toHaveBeenLastCalledWith('reg-1', 1, null));
    expect(vi.mocked(paidDemoService.markDay).mock.calls).toEqual([['reg-1', 1, true], ['reg-1', 1, false], ['reg-1', 1, null]]);
  });

  it('keeps attendance read-only without lead-edit permission', async () => {
    mount(['LEAD_VIEW_OWN']);
    expect(await screen.findByRole('button', { name: 'Day 1: not marked' })).toBeDisabled();
    expect(screen.getByLabelText('Start date for Test Student')).toBeDisabled();
    expect(paidDemoService.markDay).not.toHaveBeenCalled();
  });

  it('does not substitute settings authority for financial authority', async () => {
    vi.mocked(paidDemoService.board).mockResolvedValue({ ...board, registrations: [{ ...entry, refundEligible: true }] });
    mount(['LEAD_EDIT', 'SETTINGS_MANAGE']);
    await screen.findByText('Test Student');
    expect(screen.queryByRole('button', { name: /refund ₹/i })).not.toBeInTheDocument();
  });

  it('requires confirmation before a money-moving request and does not send when cancelled', async () => {
    vi.mocked(paidDemoService.board).mockResolvedValue({ ...board, live: true, registrations: [{ ...entry, refundEligible: true }] });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const user = userEvent.setup();
    mount(['PAYMENT_REFUND']);
    await user.click(await screen.findByRole('button', { name: /refund ₹1000/i }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('This sends real money'));
    expect(paidDemoService.refund).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('disables financial actions when the integration is unavailable', async () => {
    vi.mocked(paidDemoService.board).mockResolvedValue({ ...board, paymentsAvailable: false, registrations: [{ ...entry, refundEligible: true }] });
    mount(['PAYMENT_REFUND']);
    expect(await screen.findByRole('button', { name: /refund ₹1000/i })).toBeDisabled();
    expect(screen.getByText(/Automatic payment tracking is not connected/i)).toBeInTheDocument();
  });

  it('opens the corresponding lead through the admin shell', async () => {
    const open = vi.fn();
    const user = userEvent.setup();
    mount(['LEAD_VIEW_OWN'], open);
    await user.click(await screen.findByRole('button', { name: 'Test Student' }));
    expect(open).toHaveBeenCalledWith('lead-1');
  });
});
