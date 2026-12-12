import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WhatsAppChat from '../components/admin/WhatsAppChat';
import AiReplySettings from '../components/admin/AiReplySettings';
import { chatService, aiReplyService } from '../services/api';
import type { ChatViewDTO, AiReplyViewDTO } from '../dtos';
import { ToastProvider } from '../lib/toast';

vi.mock('../services/api', () => ({
  chatService: { get: vi.fn(), send: vi.fn(), pauseAi: vi.fn() },
  aiReplyService: { get: vi.fn(), save: vi.fn(), preview: vi.fn() },
  errorMessage: (error: { response?: { data?: { message?: string } } }, fallback: string) =>
    error?.response?.data?.message ?? fallback,
}));

const chat = (over: Partial<ChatViewDTO> = {}): ChatViewDTO => ({
  messages: [
    { id: '1', kind: 'student', text: 'java fee?', at: '2026-12-12T10:00:00' },
    { id: '2', kind: 'automatic', label: 'Course menu sent', text: 'They were asked to pick a course.', at: '2026-12-12T10:00:01' },
    { id: '3', kind: 'ai', text: 'Java is ₹24,999 for 6 months.', at: '2026-12-12T10:00:05' },
    { id: '4', kind: 'note', label: 'Needs a counsellor', text: 'discount', at: '2026-12-12T10:01:00' },
  ],
  windowOpen: true,
  windowClosesAt: '2026-12-13T10:00:00',
  aiOn: true,
  aiPaused: false,
  channel: 'WhatsApp Cloud API',
  ...over,
});

const mountChat = (canEdit = true) =>
  render(<ToastProvider><WhatsAppChat leadId="l1" canEdit={canEdit} /></ToastProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(chatService.get).mockResolvedValue(chat());
});

describe('WhatsApp chat in the lead drawer', () => {
  it('shows the conversation and who said each part', async () => {
    mountChat();
    expect(await screen.findByText('java fee?')).toBeInTheDocument();
    expect(screen.getByText('Java is ₹24,999 for 6 months.')).toBeInTheDocument();
    expect(screen.getByText('AI reply')).toBeInTheDocument();
    expect(screen.getByText(/Course menu sent/)).toBeInTheDocument();
    expect(screen.getByText(/Needs a counsellor/)).toBeInTheDocument();
    expect(screen.getByText(/Reply window open/)).toBeInTheDocument();
  });

  it('sends a typed reply and shows the updated chat', async () => {
    const after = chat();
    after.messages = [...after.messages, { id: '5', kind: 'counsellor', text: 'Call you at 5?', by: 'Dipali', at: '2026-12-12T10:02:00' }];
    vi.mocked(chatService.send).mockResolvedValue({ sent: true, detail: 'Sent.', chat: after });
    mountChat();
    const box = await screen.findByLabelText('Message to the student');
    await userEvent.type(box, 'Call you at 5?{Enter}');
    await waitFor(() => expect(chatService.send).toHaveBeenCalledWith('l1', 'Call you at 5?'));
    expect(await screen.findByText('Call you at 5?')).toBeInTheDocument();
    expect(box).toHaveValue('');
  });

  it('after 24 hours it opens the counsellor’s own WhatsApp instead', async () => {
    vi.mocked(chatService.get).mockResolvedValue(chat({ windowOpen: false }));
    vi.mocked(chatService.send).mockResolvedValue({
      sent: false, detail: 'Window closed', handoffUrl: 'https://wa.me/919876543210?text=Hi', chat: chat({ windowOpen: false }) });
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    mountChat();
    await userEvent.type(await screen.findByLabelText('Message to the student'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: /Open WhatsApp/ }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://wa.me/919876543210?text=Hi', '_blank', 'noopener,noreferrer'));
    open.mockRestore();
  });

  it('pauses the AI for this student', async () => {
    vi.mocked(chatService.pauseAi).mockResolvedValue(chat({ aiPaused: true }));
    mountChat();
    await userEvent.click(await screen.findByRole('button', { name: /AI replying — pause/ }));
    expect(chatService.pauseAi).toHaveBeenCalledWith('l1', true);
    expect(await screen.findByRole('button', { name: /AI paused — turn on/ })).toBeInTheDocument();
  });

  it('read-only users see the chat but no reply box or AI switch', async () => {
    mountChat(false);
    expect(await screen.findByText('java fee?')).toBeInTheDocument();
    expect(screen.queryByLabelText('Message to the student')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /AI replying/ })).toBeDisabled();
  });
});

const settingsView: AiReplyViewDTO = {
  settings: { enabled: true, answerFirstMessage: true, knowledge: 'Mantri Complex, Vasmat Road',
    instructions: 'Be warm', handoverTopics: 'discounts', quietHours: 12, maxPerDay: 25 },
  defaults: { enabled: true, answerFirstMessage: true, knowledge: 'Default knowledge',
    instructions: 'Be warm', handoverTopics: 'discounts', quietHours: 12, maxPerDay: 25 },
  catalogueWarnings: ['Data Science & ML: no fee is set, so the AI will say a counsellor will share it.'],
  geminiConfigured: true,
};

describe('WhatsApp AI settings', () => {
  it('is hidden for anyone who cannot manage settings', async () => {
    vi.mocked(aiReplyService.get).mockRejectedValue({ response: { status: 403 } });
    const { container } = render(<ToastProvider><AiReplySettings /></ToastProvider>);
    await waitFor(() => expect(container.querySelector('section')).toBeNull());
    expect(screen.queryByText('WhatsApp AI replies')).not.toBeInTheDocument();
  });

  it('warns about catalogue gaps and previews with unsaved text', async () => {
    vi.mocked(aiReplyService.get).mockResolvedValue(settingsView);
    vi.mocked(aiReplyService.preview).mockResolvedValue({ reply: 'We are on Vasmat Road.', handoff: false });
    render(<ToastProvider><AiReplySettings /></ToastProvider>);

    expect(await screen.findByText(/Data Science & ML: no fee is set/)).toBeInTheDocument();
    const knowledge = screen.getByLabelText('What the AI knows about the institute');
    await userEvent.type(knowledge, ' Hostel nearby.');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();

    const ask = screen.getByLabelText(/Try it/);
    await userEvent.clear(ask);
    await userEvent.type(ask, 'where are you?');
    await userEvent.click(screen.getByRole('button', { name: /Ask/ }));
    await waitFor(() => expect(aiReplyService.preview).toHaveBeenCalledWith('where are you?',
      expect.objectContaining({ knowledge: 'Mantri Complex, Vasmat Road Hostel nearby.' })));
    expect(await screen.findByText('We are on Vasmat Road.')).toBeInTheDocument();
  });

  it('saves the edited settings', async () => {
    vi.mocked(aiReplyService.get).mockResolvedValue(settingsView);
    vi.mocked(aiReplyService.save).mockImplementation(async s => ({ ...settingsView, settings: s }));
    render(<ToastProvider><AiReplySettings /></ToastProvider>);
    await userEvent.click(await screen.findByRole('switch', { name: 'AI replies on' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(aiReplyService.save).toHaveBeenCalledWith(expect.objectContaining({ enabled: false })));
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeDisabled();
  });
});
