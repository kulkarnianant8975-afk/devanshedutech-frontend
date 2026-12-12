import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import LeadDrawer from '../components/admin/LeadDrawer';
import { leadService, assetService } from '../services/api';
import { dateInDays } from '../lib/followUp';
import type { LeadDTO, LeadOptionsDTO, UserResponseDTO, AssetOpenDTO } from '../dtos';

vi.mock('../services/api', () => ({
  leadService: { detail: vi.fn(), patch: vi.fn(), recordOutcome: vi.fn(), optOut: vi.fn(),
                 pause: vi.fn(), resume: vi.fn(),
                 packs: vi.fn(), preparePack: vi.fn(), recordPackSent: vi.fn(), sendPack: vi.fn() },
  // The assistant hides itself when unavailable, which is what these tests want.
  // The send panel reads the media library; an empty one keeps these tests about the pack.
  assetService: { list: vi.fn().mockResolvedValue([]) },
  // The WhatsApp chat panel; an empty conversation keeps these tests about the drawer.
  chatService: { get: vi.fn().mockResolvedValue({ messages: [], windowOpen: false, aiOn: false, aiPaused: false, channel: 'Manual WhatsApp' }),
                 send: vi.fn(), pauseAi: vi.fn() },
  assistantService: { available: vi.fn().mockResolvedValue(false), suggestGrade: vi.fn(), summarise: vi.fn(), draft: vi.fn() },
  userService: { getAssignable: vi.fn() },
  demoService: { book: vi.fn() },
  errorMessage: (_e: unknown, fallback: string) => fallback,
}));

const counsellor: UserResponseDTO = {
  id: 'u1', email: 's@x.com', displayName: 'Sneha', photoURL: '',
  role: 'SALES_EXECUTIVE', permissions: ['LEAD_VIEW_OWN', 'LEAD_EDIT'],
};

const options: LeadOptionsDTO = {
  stages: [{ value: 'NEW', label: 'New' }, { value: 'CONTACTED', label: 'Contacted' }],
  grades: [{ value: 'HOT', label: 'Hot' }, { value: 'WARM', label: 'Warm' }, { value: 'COLD', label: 'Cold' }],
  sources: [], backgrounds: [],
  outcomes: [
    { value: 'CONNECTED', label: 'Connected', hint: 'Moves to Contacted. Next touch in 1 day(s).' },
    { value: 'NOT_INTERESTED', label: 'Not interested', hint: 'A note is required.' },
  ],
  lostReasons: [{ value: 'FEES', label: 'Fees — out of budget' }],
};

const lead: LeadDTO = {
  id: 'l1', fullName: 'Rohit Deshmukh', mobileNumber: '+91 98765 43210',
  status: 'New', createdAt: '2026-08-16T10:00:00', blankNextTouch: false,
  courseInterested: 'Data Analytics', cityName: 'Parbhani',
  stage: 'NEW', stageLabel: 'New', grade: 'WARM', gradeLabel: 'Warm',
  nextTouchOn: '2026-08-20', nextTouchNote: 'Call again in the evening',
};

const openDrawer = (over: Partial<LeadDTO> = {}, opens: AssetOpenDTO[] = []) => {
  vi.mocked(leadService.detail).mockResolvedValue({
    lead: { ...lead, ...over }, activities: [], ladder: [], opens,
  });
  return render(
    <LeadDrawer leadId="l1" currentUser={counsellor} options={options} staff={[]}
      onClose={() => {}} onUpdated={() => {}} />
  );
};

/**
 * Records the links the panel hands to the operating system.
 *
 * The hand-off no longer goes through window.open: a blank tab left sitting there once the app
 * takes over is worse than no tab, so it clicks an anchor carrying the whatsapp:// protocol
 * instead. jsdom has nothing to open, which is the point — what matters is the address.
 */
const captureAppLinks = (): string[] => {
  const seen: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    seen.push(this.getAttribute('href') ?? '');
  });
  return seen;
};

describe('Lead workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The drawer now offers message packs; without these the panel throws and the whole
    // drawer fails to settle.
    vi.mocked(leadService.packs).mockResolvedValue([
      { key: 'guidance', name: 'Post-call guidance pack', situation: 'SOP section 4' },
    ]);
    vi.mocked(leadService.preparePack).mockResolvedValue({
      packKey: 'guidance', packName: 'Post-call guidance pack', situation: 'SOP section 4',
      message: 'Great speaking with you, Rohit!',
      assets: [{ key: 'syllabus', name: 'Data Analytics — syllabus', type: 'PDF',
                 url: '/x.pdf', sizeLabel: 'PDF', tracked: true }],
      replyWindowMinutesLeft: 145, freeReplyOpen: true,
      whatsappUrl: 'https://wa.me/919876543210?text=hi', note: '1 attachment plus the message.',
      sendsAutomatically: false, channel: 'Manual WhatsApp',
    });
  });

  it('shows the student and their next touch', async () => {
    openDrawer();
    expect(await screen.findByText('Rohit Deshmukh')).toBeInTheDocument();
    expect(screen.getByText(/call again in the evening/i)).toBeInTheDocument();
  });

  it('warns loudly when an active lead has no next step', async () => {
    openDrawer({ nextTouchOn: undefined, nextTouchNote: undefined, blankNextTouch: true });
    expect(await screen.findByText(/not set — this lead is at risk/i)).toBeInTheDocument();
  });

  it('spells out what each outcome will do before it is chosen', async () => {
    openDrawer();
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText(/moves to contacted\. next touch in 1 day/i)).toBeInTheDocument();
  });

  it('will not submit "not interested" until a reason is given', async () => {
    const user = userEvent.setup();
    openDrawer();
    await user.click(await screen.findByText('Not interested'));

    // Re-queried at each step rather than held in a variable: a re-render can replace the
    // button node, and asserting on a detached one passes or fails depending on timing.
    const submit = () => screen.getByRole('button', { name: /record it/i });
    expect(submit()).toBeDisabled();

    await user.type(screen.getByLabelText(/what was said/i), 'Chose another institute');
    expect(submit()).toBeDisabled();          // still needs the lost reason

    await user.selectOptions(screen.getByLabelText(/why was it lost/i), 'FEES');
    expect(submit()).toBeEnabled();
  });

  it('does not steal focus from someone already typing', async () => {
    // The drawer moves focus to its close button shortly after opening, for keyboard users. The
    // delay is long enough that a counsellor can start typing first, and stealing focus
    // mid-sentence silently threw away what they had written.
    const user = userEvent.setup();
    openDrawer();
    await user.click(await screen.findByText('Not interested'));

    const note = screen.getByLabelText(/what was said/i);
    note.focus();
    await new Promise(resolve => setTimeout(resolve, 200));

    expect(document.activeElement).toBe(note);
  });

  it('is read-only once a student has opted out', async () => {
    openDrawer({ optedOut: true });
    expect(await screen.findByText(/opted out/i)).toBeInTheDocument();
    expect(screen.queryByText(/record the contact/i)).not.toBeInTheDocument();
  });
});

describe('Send pack', () => {
  beforeEach(() => {
    vi.mocked(leadService.packs).mockResolvedValue([
      { key: 'guidance', name: 'Post-call guidance pack', situation: 'SOP section 4, step 5' },
      { key: 'dnp', name: 'Missed-call recovery', situation: 'SOP section 6.1' },
    ]);
  });

  const prepared = (over = {}) => ({
    packKey: 'guidance', packName: 'Post-call guidance pack', situation: 'SOP section 4, step 5',
    message: 'Great speaking with you, Rohit!',
    assets: [
      { key: 'syllabus', name: 'Data Analytics — syllabus', type: 'PDF', url: '/x.pdf', sizeLabel: 'PDF', tracked: true },
      { key: 'demo_link', name: 'Book your free demo', type: 'LINK', url: '/contact', sizeLabel: 'tracked', tracked: true },
    ],
    replyWindowMinutesLeft: 145, freeReplyOpen: true,
    whatsappUrl: 'https://wa.me/919876543210?text=hi',
    note: '2 attachments plus the message.',
    sendsAutomatically: false, channel: 'Manual WhatsApp', ...over,
  });

  it('shows how long the free reply window has left', async () => {
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared());
    openDrawer();
    expect(await screen.findByText(/free reply open/i)).toBeInTheDocument();
    expect(screen.getByText(/2h 25m left/)).toBeInTheDocument();
  });

  it('explains the restriction rather than just refusing, once the window has closed', async () => {
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared({
      freeReplyOpen: false, replyWindowMinutesLeft: null,
      note: 'This student has not messaged in over 24 hours, so WhatsApp only allows an approved template until they reply.',
    }));
    openDrawer();
    expect(await screen.findByText(/window closed · template only/i)).toBeInTheDocument();
    // The pack panel's own explanation (the chat above it has its own note about the window).
    expect(screen.getByText(/has not messaged in over 24 hours/)).toBeInTheDocument();
  });

  it('lets the counsellor edit the message and drop an attachment', async () => {
    const user = userEvent.setup();
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared());
    openDrawer();

    const box = await screen.findByLabelText(/message to rohit deshmukh/i);
    expect(box).toHaveValue('Great speaking with you, Rohit!');
    await user.clear(box);
    await user.type(box, 'My own wording');
    expect(box).toHaveValue('My own wording');

    // Both attachments are on by default; turning one off is a toggle, not a delete.
    const attachment = screen.getByRole('button', { name: /book your free demo/i });
    expect(attachment).toHaveAttribute('aria-pressed', 'true');
    await user.click(attachment);
    expect(attachment).toHaveAttribute('aria-pressed', 'false');
  });

  it('sends the whole pack in one action when a provider is connected', async () => {
    const user = userEvent.setup();
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared({
      sendsAutomatically: true, channel: 'AiSensy',
    }));
    vi.mocked(leadService.sendPack).mockResolvedValue({
      sent: true, status: 'sent', detail: 'Sent through AiSensy.',
      handoffUrl: null, channel: 'AiSensy',
    });
    openDrawer();

    // The control is a button underneath the gesture, so it can be operated by keyboard.
    const swipe = await screen.findByRole('button', { name: /swipe to send/i });
    await user.type(swipe, '{Enter}');

    expect(leadService.sendPack).toHaveBeenCalledWith(
      'l1', 'guidance', 'Great speaking with you, Rohit!', ['syllabus', 'demo_link']);
    // Nothing else to confirm: the provider accepted it, so the server already recorded it.
    expect(leadService.recordPackSent).not.toHaveBeenCalled();
  });

  it('falls back to a hand-off and only records once the counsellor confirms', async () => {
    const user = userEvent.setup();
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared());
    vi.mocked(leadService.sendPack).mockResolvedValue({
      sent: false, status: 'manual', detail: 'Opens in your WhatsApp.',
      handoffUrl: 'https://wa.me/919876543210?text=hi', channel: 'Manual WhatsApp',
    });
    vi.mocked(leadService.recordPackSent).mockResolvedValue({} as never);
    vi.stubGlobal('open', vi.fn());
    openDrawer();

    await user.type(await screen.findByRole('button', { name: /swipe to send/i }), '{Enter}');
    // Nothing may be written to the timeline yet — the message might never be sent.
    expect(leadService.recordPackSent).not.toHaveBeenCalled();

    await user.click(await screen.findByRole('button', { name: /i sent it/i }));
    expect(leadService.recordPackSent).toHaveBeenCalledWith('l1', 'guidance', ['syllabus', 'demo_link']);
  });

  it('opens WhatsApp with the brochure and the video in the message', async () => {
    // The whole point of the hand-off. A deep link cannot carry a file, and the files are on
    // the server — so "attach the brochure" would mean downloading it to a phone first,
    // mid-conversation. As links they simply arrive.
    const user = userEvent.setup();
    vi.mocked(leadService.preparePack).mockResolvedValue({
      ...prepared(),
      assets: [
        { key: 'syllabus', name: 'Data Analytics — syllabus', type: 'PDF',
          url: 'https://www.devanshedutech.com/api/public/a/tok1', sizeLabel: 'PDF', tracked: true },
        { key: 'review', name: 'Student review', type: 'VIDEO',
          url: 'https://www.devanshedutech.com/api/public/a/tok2', sizeLabel: '18 MB', tracked: true },
      ],
    });
    vi.mocked(leadService.sendPack).mockResolvedValue({
      sent: false, status: 'manual', detail: 'Opens in your WhatsApp.',
      handoffUrl: 'https://wa.me/919876543210?text=hi', channel: 'Manual WhatsApp',
    });
    const opened = captureAppLinks();
    openDrawer();

    await user.type(await screen.findByRole('button', { name: /swipe to send/i }), '{Enter}');

    const url = decodeURIComponent(opened[0]);
    // The app's own protocol, not wa.me. On a desk the browser route means WhatsApp Web — a
    // second login, a QR code when it lapses, and a different set of chats from the phone.
    expect(url.startsWith('whatsapp://send?phone=919876543210')).toBe(true);
    expect(url).toContain('Great speaking with you, Rohit!');
    expect(url).toContain('Data Analytics — syllabus');
    expect(url).toContain('/api/public/a/tok1');
    expect(url).toContain('Student review');
    expect(url).toContain('/api/public/a/tok2');
  });

  it('does not repeat a link the message already carries', async () => {
    // Link-type assets are appended by the server when the pack is prepared. The same URL twice
    // in one message reads to the student as a mistake.
    const user = userEvent.setup();
    vi.mocked(leadService.preparePack).mockResolvedValue({
      ...prepared(),
      message: 'Have a look:\n\nhttps://www.devanshedutech.com/api/public/a/tok1',
      assets: [{ key: 'syllabus', name: 'Data Analytics — syllabus', type: 'LINK',
                 url: 'https://www.devanshedutech.com/api/public/a/tok1', sizeLabel: '', tracked: true }],
    });
    vi.mocked(leadService.sendPack).mockResolvedValue({
      sent: false, status: 'manual', detail: 'Opens in your WhatsApp.',
      handoffUrl: 'https://wa.me/919876543210?text=hi', channel: 'Manual WhatsApp',
    });
    const opened = captureAppLinks();
    openDrawer();

    await user.type(await screen.findByRole('button', { name: /swipe to send/i }), '{Enter}');

    const url = decodeURIComponent(opened[0]);
    const first = url.indexOf('/api/public/a/tok1');
    expect(first).toBeGreaterThan(-1);
    expect(url.indexOf('/api/public/a/tok1', first + 1)).toBe(-1);
  });

  it('asks for the next follow-up as soon as the send is recorded', async () => {
    // The drawer has a date field further down and nobody scrolled back to it, so leads were
    // being left with no future date — the one state the SOP does not allow, because nothing
    // will ever bring that lead back up.
    const user = userEvent.setup();
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared());
    vi.mocked(leadService.sendPack).mockResolvedValue({
      sent: false, status: 'manual', detail: 'Opens in your WhatsApp.',
      handoffUrl: 'https://wa.me/919876543210?text=hi', channel: 'Manual WhatsApp',
    });
    vi.mocked(leadService.recordPackSent).mockResolvedValue({} as never);
    vi.mocked(leadService.patch).mockResolvedValue({} as never);
    captureAppLinks();
    openDrawer();

    await user.type(await screen.findByRole('button', { name: /swipe to send/i }), '{Enter}');
    await user.click(await screen.findByRole('button', { name: /i sent it/i }));

    // Scoped: the same three choices also sit on the Next touch card at the top of the drawer,
    // which is deliberate — this one is the offer made at the end of a send.
    const panel = await screen.findByRole('group', { name: /book the next follow-up/i });
    await user.click(within(panel).getByRole('button', { name: /in 3 days/i }));

    const [, changes] = vi.mocked(leadService.patch).mock.calls.at(-1)!;
    // dateInDays, not a hand-rolled toISOString. The helper exists precisely because toISOString
    // converts to UTC first, and IST runs 5:30 ahead — so between midnight and half five in the
    // morning the two disagree by a day. This assertion had the very bug the helper was written
    // to fix, and it passed all day and failed at 00:17 IST.
    expect(changes.nextTouchOn).toBe(dateInDays(3));

    expect(await screen.findByText(/Next follow-up booked/i)).toBeInTheDocument();
  });

  it('still offers the next follow-up when nothing could be sent', async () => {
    // The complaint that produced this: the prompt only appeared after a successful send, so a
    // failed one left the counsellor with no way to book anything. That is backwards — a failed
    // send is exactly when a lead is most likely to be left with no future date, because the
    // counsellor is busy dealing with the failure.
    const user = userEvent.setup();
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared());
    vi.mocked(leadService.sendPack).mockResolvedValue({
      sent: false, status: 'failed', detail: 'The WhatsApp access token has expired.',
      handoffUrl: null, channel: 'Meta Cloud API',
    } as never);
    vi.mocked(leadService.patch).mockResolvedValue({} as never);
    captureAppLinks();
    openDrawer();

    // Open the pack, then watch the send fail outright.
    await user.type(await screen.findByRole('button', { name: /swipe to send/i }), '{Enter}');

    // The question is still asked, and answering it still works.
    const panel = await screen.findByRole('group', { name: /book the next follow-up/i });
    await user.click(within(panel).getByRole('button', { name: /tomorrow/i }));

    const [, changes] = vi.mocked(leadService.patch).mock.calls.at(-1)!;
    expect(changes.nextTouchOn).toBe(dateInDays(1));
  });

  it('says what is in the Media Library and lets it be attached', async () => {
    // The complaint behind this: the picker was a faint grey "Add something else" link, and
    // counsellors went looking for a way to attach the brochure and concluded there wasn't one.
    const user = userEvent.setup();
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared());
    vi.mocked(assetService.list).mockResolvedValue([
      { id: 'x1', key: 'brochure', name: 'Institute brochure', type: 'PDF',
        url: 'https://example.test/b', sizeLabel: '2 MB', tracked: true, active: true },
      { id: 'x2', key: 'review', name: 'Student Review', type: 'VIDEO',
        url: 'https://example.test/v', sizeLabel: '12 MB', tracked: true, active: true },
    ] as never);
    openDrawer();

    // The control names itself and says how much is behind it.
    const opener = await screen.findByRole('button', { name: /media library — 2 available/i });
    await user.click(opener);

    // Grouped, because a flat list is hard to scan with a student waiting.
    expect(await screen.findByText('Documents')).toBeInTheDocument();
    expect(screen.getByText('Videos')).toBeInTheDocument();
    expect(screen.getByText('Student Review')).toBeInTheDocument();
  });

  it('says so when the Media Library cannot be loaded', async () => {
    // It used to fail silently, so an expired session looked exactly like an empty library.
    vi.mocked(leadService.preparePack).mockResolvedValue(prepared());
    vi.mocked(assetService.list).mockRejectedValue(new Error('401'));
    openDrawer();

    expect(await screen.findByRole('button', { name: /could not be loaded/i })).toBeInTheDocument();
  });

  it('shows what the student opened, and calls out repeat opens', async () => {
    openDrawer({}, [
      { assetKey: 'fees', assetName: 'Fee sheet', opens: 3 },
      { assetKey: 'syllabus', assetName: 'Syllabus', opens: 1 },
    ]);

    expect(await screen.findByText('Fee sheet')).toBeInTheDocument();
    expect(screen.getByText('opened 3 times')).toBeInTheDocument();
    expect(screen.getByText('opened once')).toBeInTheDocument();
    // Going back to the fee sheet repeatedly is the signal worth acting on.
    expect(screen.getByText(/Worth a call/i)).toBeInTheDocument();
  });

  it('draws nothing about opens when nothing tracked has been sent', async () => {
    // An empty panel reads as "they ignored it", when the truth is usually that nothing
    // trackable has gone out yet.
    openDrawer();
    await screen.findByText(lead.fullName);
    expect(screen.queryByText(/What they opened/i)).not.toBeInTheDocument();
  });
});
