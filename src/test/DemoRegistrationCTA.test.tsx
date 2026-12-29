import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DemoRegistrationCTA from '../components/DemoRegistrationCTA';
import DemoRegistrationModal from '../components/DemoRegistrationModal';

describe('current hosted demo offer', () => {
 it('shows the fee the current Razorpay page charges (₹999) and links to it, not to the unavailable custom checkout', () => {
  render(<DemoRegistrationCTA courseName="Python" />);
  const link = screen.getByRole('link', {name:/7-day demo · ₹999/});
  expect(link).toHaveAttribute('href','https://rzp.io/rzp/ZcTb7FkI');
  expect(link).toHaveAttribute('rel','noopener noreferrer');
 });
 it('leaves the program choice and refund terms on the actual payment page', () => {
  render(<DemoRegistrationCTA courseName="Full Stack Java" detailed />);
  expect(screen.getByText(/The full fee is refundable only after attending all seven days/)).toBeInTheDocument();
  expect(screen.queryByText(/demo of Full Stack Java/)).not.toBeInTheDocument();
  expect(screen.getByText(/only after attending all seven days/)).toBeInTheDocument();
 });
 it('does not show a fake payment confirmation or load inline checkout in the hosted modal', () => {
  render(<DemoRegistrationModal isOpen onClose={() => {}} />);
  expect(screen.getByRole('link', {name:/Continue to Razorpay · ₹999/})).toHaveAttribute('href','https://rzp.io/rzp/ZcTb7FkI');
  expect(screen.getByText(/Already paid/)).toBeInTheDocument();
  expect(screen.queryByText(/You’re registered/)).not.toBeInTheDocument();
  expect(document.querySelector('script[src*="checkout.razorpay.com"]')).toBeNull();
 });
});
