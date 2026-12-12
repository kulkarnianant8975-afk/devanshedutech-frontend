import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DemoRegistrationModal from '../components/InlineDemoRegistrationModal';
import { paidDemoRegistrationService } from '../services/paidDemos';

vi.mock('../services/paidDemos', () => ({ paidDemoRegistrationService: { terms: vi.fn(), start: vi.fn(), confirm: vi.fn() } }));
vi.mock('../services/api', () => ({ errorMessage: (error: { response?: { data?: { message?: string } } }, fallback: string) => error.response?.data?.message ?? fallback }));
interface TestWindow extends Window { Razorpay?: ReturnType<typeof vi.fn>; }
const checkout = { on: vi.fn(), open: vi.fn() };
const order = { keyId: 'rzp_test_example', amountPaise: 100000, currency: 'INR', orderId: 'order_example', registrationId: 'reg_example' };
let checkoutOptions: { handler: (result: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => Promise<void>; order_id: string; amount: number };
const mount = (onClose = vi.fn()) => render(<DemoRegistrationModal isOpen onClose={onClose} courseName="Python" />);
const fill = async () => {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Full name *'), 'Test Student');
  await user.type(screen.getByLabelText('Mobile number *'), '9876543210');
  await user.click(screen.getByRole('checkbox', { name: /I have read/i }));
  return user;
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(paidDemoRegistrationService.terms).mockResolvedValue({ available: true, feeRupees: 1000, days: 7 });
  vi.mocked(paidDemoRegistrationService.start).mockResolvedValue(order);
  (window as TestWindow).Razorpay = vi.fn(function(options) { checkoutOptions = options; return checkout; });
});
afterEach(() => { delete (window as TestWindow).Razorpay; });

describe('Recovered paid demo registration modal', () => {
  it('does not offer payment or load third-party checkout when unavailable', async () => {
    vi.mocked(paidDemoRegistrationService.terms).mockRejectedValue({ response: { status: 503, data: { message: 'The payment integration must be installed. If already paid, do not pay again.' } } });
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('payment integration must be installed');
    expect(screen.getByRole('link', { name: /contact the institute/i })).toHaveAttribute('href', '/contact');
    expect(screen.queryByRole('button', { name: /pay ₹/i })).not.toBeInTheDocument();
    expect(paidDemoRegistrationService.start).not.toHaveBeenCalled();
    expect(document.querySelector('script[src*="razorpay.com"]')).toBeNull();
  });

  it('validates identity and explicit terms before requesting an order', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: /pay ₹1000/i }));
    expect(await screen.findByText('Please enter your full name')).toBeInTheDocument();
    expect(screen.getByText('Please accept the refund terms to continue')).toBeInTheDocument();
    expect(paidDemoRegistrationService.start).not.toHaveBeenCalled();
  });

  it('does not open checkout when the backend refuses to create an order', async () => {
    vi.mocked(paidDemoRegistrationService.start).mockRejectedValue({ response: { status: 503, data: { message: 'Registration is not configured.' } } });
    mount();
    const user = await fill();
    await user.click(screen.getByRole('button', { name: /pay ₹1000/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Registration is not configured');
    expect((window as TestWindow).Razorpay).not.toHaveBeenCalled();
  });

  it('uses a server order and awaits server confirmation before showing registration success', async () => {
    let confirm: () => void = () => {};
    vi.mocked(paidDemoRegistrationService.confirm).mockImplementation(() => new Promise(resolve => { confirm = () => resolve({}); }));
    const onClose = vi.fn();
    mount(onClose);
    const user = await fill();
    await user.click(screen.getByRole('button', { name: /pay ₹1000/i }));
    await waitFor(() => expect(checkout.open).toHaveBeenCalled());
    expect(checkoutOptions.order_id).toBe('order_example');
    expect(checkoutOptions.amount).toBe(100000);
    const handler = checkoutOptions.handler({ razorpay_order_id: 'order_example', razorpay_payment_id: 'pay_example', razorpay_signature: 'signature_example' });
    expect(await screen.findByRole('button', { name: /confirming your payment/i })).toBeDisabled();
    expect(screen.queryByText('You’re registered!')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    confirm();
    await handler;
    expect(await screen.findByText('You’re registered!')).toBeInTheDocument();
    expect(paidDemoRegistrationService.confirm).toHaveBeenCalledWith('order_example', 'pay_example', 'signature_example');
  });

  it('tells the user not to pay again when confirmation fails', async () => {
    vi.mocked(paidDemoRegistrationService.confirm).mockRejectedValue(new Error('Network interrupted'));
    mount();
    const user = await fill();
    await user.click(screen.getByRole('button', { name: /pay ₹1000/i }));
    await waitFor(() => expect(checkout.open).toHaveBeenCalled());
    await checkoutOptions.handler({ razorpay_order_id: 'order_example', razorpay_payment_id: 'pay_example', razorpay_signature: 'signature_example' });
    expect(await screen.findByText('Payment confirmation pending')).toBeInTheDocument();
    expect(screen.getByText(/Do not pay again/)).toBeInTheDocument();
    expect(screen.getByText(/Payment id: pay_example/)).toBeInTheDocument();
    expect(screen.queryByText('You’re registered!')).not.toBeInTheDocument();
  });

  it('rejects a mismatched order amount before opening the payment provider', async () => {
    vi.mocked(paidDemoRegistrationService.start).mockResolvedValue({ ...order, amountPaise: 1 });
    mount();
    const user = await fill();
    await user.click(screen.getByRole('button', { name: /pay ₹1000/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not start the payment');
    expect((window as TestWindow).Razorpay).not.toHaveBeenCalled();
  });

  it('supports keyboard closing and keeps the course selected', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    mount(onClose);
    expect(await screen.findByLabelText('Course *')).toHaveValue('Python');
    expect(screen.getByLabelText('Course *')).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
