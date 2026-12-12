import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import StudentReviews from '../pages/StudentReviews';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { get: vi.fn() }, backendUrl: '' }));

/**
 * framer-motion is stubbed here for the same reason as in the toast suite: its exit animation
 * never completes under jsdom, so AnimatePresence keeps a closed lightbox in the document
 * forever and "did Escape close it" could not be answered. The animation works in a browser;
 * what these tests are about is which video exists.
 */
vi.mock('framer-motion', async () => {
  const React = await import('react');
  const strip = (props: Record<string, unknown>) => {
    const {
      initial, animate, exit, layout, transition, whileHover, whileInView, viewport,
      ...rest
    } = props;
    void initial; void animate; void exit; void layout; void transition;
    void whileHover; void whileInView; void viewport;
    return rest;
  };
  const tags = new Map<string, React.ComponentType<any>>();
  return {
    useReducedMotion: () => false,
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
    motion: new Proxy({}, {
      get: (_t, tag: string) => {
        if (!tags.has(tag)) tags.set(tag, ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) => React.createElement(tag, strip(props), children));
        return tags.get(tag);
      },
    }),
  };
});

/**
 * The public testimonials page.
 *
 * <p>The rule worth protecting is that no video is fetched until somebody asks for one. Three
 * reels are over three hundred megabytes, and a page that pulled them on arrival would be slower
 * than the rest of the site put together — on the exact page a prospective student is most
 * likely to open first.</p>
 */

const reviews = [
  { id: 'r1', name: 'Priya — MSReel4', videoUrl: '/api/assets/a1/download' },
  { id: 'r2', name: 'Sneha Kulkarni', videoUrl: '/api/assets/a2/download' },
];

/** A review that is words rather than film — which most of them are. */
const written = [
  { id: 'r3', name: 'Rohit Jadhav', course: 'Data Analytics', rating: 5,
    text: 'The evening batch fitted around my job and the placement help was real.' },
];

const page = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, throwOnError: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter><StudentReviews /></MemoryRouter>
    </QueryClientProvider>,
  );
};

beforeEach(() => vi.mocked(api.get).mockResolvedValue({ data: reviews } as never));

describe('Student Reviews', () => {
  it('shows one card per published review', async () => {
    page();
    expect(await screen.findByRole('button', { name: /play the review from Priya/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play the review from Sneha/i })).toBeInTheDocument();
  });

  it('loads no video until a card is opened', async () => {
    page();
    await screen.findByRole('button', { name: /play the review from Priya/i });

    // Not one <video> on the page. The cards are still frames and nothing else.
    expect(document.querySelectorAll('video')).toHaveLength(0);
  });

  it('plays the chosen review, and only that one', async () => {
    const user = userEvent.setup();
    page();
    await user.click(await screen.findByRole('button', { name: /play the review from Priya/i }));

    const videos = document.querySelectorAll('video');
    expect(videos).toHaveLength(1);
    expect(videos[0].getAttribute('src')).toBe('/api/assets/a1/download');
  });

  it('closes on Escape rather than trapping the visitor', async () => {
    const user = userEvent.setup();
    page();
    await user.click(await screen.findByRole('button', { name: /play the review from Priya/i }));
    expect(document.querySelectorAll('video')).toHaveLength(1);

    await user.keyboard('{Escape}');
    expect(document.querySelectorAll('video')).toHaveLength(0);
  });

  it('shows a written review as words, not as a play button', async () => {
    // Most reviews are a paragraph a student sent on WhatsApp. Rendering one as a play button
    // that does nothing would be a lie about what the card does.
    vi.mocked(api.get).mockResolvedValue({ data: written } as never);
    page();

    expect(await screen.findByText(/evening batch fitted around my job/i)).toBeInTheDocument();
    expect(screen.getByText('Rohit Jadhav')).toBeInTheDocument();
    expect(screen.getByText('Data Analytics')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /play the review/i })).not.toBeInTheDocument();
  });

  it('loads no video for a written review either', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: written } as never);
    page();
    await screen.findByText(/evening batch fitted/i);

    expect(document.querySelectorAll('video')).toHaveLength(0);
  });

  it('invites a visit rather than showing an empty page when nothing is published', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [] } as never);
    page();

    expect(await screen.findByText(/on their way/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /book a campus visit/i })).toBeInTheDocument();
  });

  it('uses the Google Drive iframe instead of trying to play an HTML sharing page', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [{ id: 'drive', name: 'Drive student', videoUrl: 'https://drive.google.com/file/d/1AbCdefGhIjKlmNOPqrstUVxyz_123456/view' }] } as never);
    const user = userEvent.setup(); page();
    await user.click(await screen.findByRole('button', { name: /play the review from Drive student/i }));
    expect(screen.getByTitle('Video review from Drive student')).toHaveAttribute('src', 'https://drive.google.com/file/d/1AbCdefGhIjKlmNOPqrstUVxyz_123456/preview');
    expect(document.querySelectorAll('video')).toHaveLength(0);
    expect(screen.getByRole('link', { name: /open in google drive/i })).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('falls back gracefully when a cover image cannot load', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [{ id: 'cover', name: 'Cover student', imageUrl: 'https://example.com/missing.jpg', videoUrl: '/video.mp4' }] } as never);
    page();
    const image = await screen.findByRole('img', { name: /cover of Cover student/i });
    fireEvent.error(image);
    expect(screen.queryByRole('img', { name: /cover of Cover student/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play the review from Cover student/i })).toBeInTheDocument();
  });

  it('restores keyboard focus to the video card when the player closes', async () => {
    const user = userEvent.setup(); page();
    const trigger = await screen.findByRole('button', { name: /play the review from Priya/i });
    await user.click(trigger);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
  });
});
