import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminInbox from '../components/admin/AdminInbox';
import { chatService } from '../services/api';
import type { InboxDTO, UserResponseDTO } from '../dtos';
import { ToastProvider } from '../lib/toast';

vi.mock('../services/api', () => ({
  chatService: { inbox: vi.fn(), get: vi.fn(), send: vi.fn(), pauseAi: vi.fn() },
  errorMessage: (_e: unknown, fallback: string) => fallback,
}));

const now = new Date().toISOString();
const inbox: InboxDTO = {
  waiting: 1,
  conversations: [
    { leadId: 'rohit', name: 'Rohit Deshmukh', phone: '919876543210', course: 'Full Stack Java Development', owner: 'Dipali',
      lastKind: 'student', lastText: 'weekend batch?', lastAt: now, waiting: true, windowOpen: true, aiPaused: false, optedOut: false, messages: 3 },
    { leadId: 'sneha', name: 'Sneha Patil', phone: '918888877777', course: null, owner: null,
      lastKind: 'ai', lastText: 'Java is ₹24,999.', lastAt: now, waiting: false, windowOpen: true, aiPaused: false, optedOut: false, messages: 2 },
  ],
};
const staff = { id: 'u1', email: 'd@example.test', displayName: 'Dipali', role: 'COUNSELLOR', active: true,
  permissions: ['LEAD_VIEW_OWN', 'LEAD_EDIT'] } as unknown as UserResponseDTO;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(chatService.inbox).mockResolvedValue(inbox);
  vi.mocked(chatService.get).mockResolvedValue({
    messages: [{ id: 'm1', kind: 'student', text: 'weekend batch?', at: now }],
    windowOpen: true, windowClosesAt: now, aiOn: true, aiPaused: false, channel: 'WhatsApp Cloud API' });
});

describe('WhatsApp Chats inbox', () => {
  it('lists conversations and marks the ones waiting for a reply', async () => {
    render(<ToastProvider><AdminInbox currentUser={staff} /></ToastProvider>);
    expect(await screen.findByText('Rohit Deshmukh')).toBeInTheDocument();
    expect(screen.getByText('1 waiting')).toBeInTheDocument();
    expect(screen.getByLabelText('Waiting for a reply')).toBeInTheDocument();
    expect(screen.getByText('AI: Java is ₹24,999.')).toBeInTheDocument();
  });

  it('opens a conversation with its reply box, and the full record on request', async () => {
    const onOpenLead = vi.fn();
    render(<ToastProvider><AdminInbox currentUser={staff} onOpenLead={onOpenLead} /></ToastProvider>);
    await userEvent.click(await screen.findByText('Rohit Deshmukh'));
    await waitFor(() => expect(chatService.get).toHaveBeenCalledWith('rohit'));
    expect(await screen.findByLabelText('Message to the student')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Full record/ }));
    expect(onOpenLead).toHaveBeenCalledWith('rohit');
  });

  it('filters to the students still waiting', async () => {
    render(<ToastProvider><AdminInbox currentUser={staff} /></ToastProvider>);
    await screen.findByText('Rohit Deshmukh');
    await userEvent.click(screen.getByRole('button', { name: 'Waiting for reply' }));
    await waitFor(() => expect(chatService.inbox).toHaveBeenLastCalledWith({ show: 'waiting', q: undefined }));
  });
});
