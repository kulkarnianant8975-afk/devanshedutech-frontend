import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Play, X, Quote, Loader2, MessageCircle, ArrowUpRight, Star, ExternalLink, Film } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api, { backendUrl } from '../services/api';
import { resolveImageUrl } from '../utils/imageUtils';
import { nativePoster, safeMediaUrl, videoSource } from '../lib/media';
import type { PublicReviewDTO as Review } from '../dtos';

const LEGACY_POSTERS: Record<string, string> = {
  MSReel4: '/images/reviews/MSReel4.jpg', MSReel5: '/images/reviews/MSReel5.jpg', MSReel6: '/images/reviews/MSReel6.jpg',
};

export function reviewPosters(review: Review): string[] {
  const legacy = Object.keys(LEGACY_POSTERS).find(key => review.name.includes(key));
  return [...new Set([
    review.imageUrl ? resolveImageUrl(review.imageUrl, 800) : undefined,
    videoSource(review.videoUrl, backendUrl)?.thumbnail,
    nativePoster(review.videoUrl, backendUrl),
    legacy ? LEGACY_POSTERS[legacy] : undefined,
  ].filter((url): url is string => !!url))];
}

function Cover({ review }: { review: Review }) {
  const sources = reviewPosters(review);
  return <CoverImage key={sources.join('|')} review={review} sources={sources} />;
}
function CoverImage({ review, sources }: { review: Review; sources: string[] }) {
  const [attempt, setAttempt] = useState(0);
  const source = sources[attempt];
  return <>
    <div aria-hidden="true" className="absolute inset-0 bg-[#ece8e2] overflow-hidden">
      <div className="absolute -right-8 -top-14 w-44 h-44 rounded-full border-[24px] border-white/40" />
      <div className="absolute -left-8 -bottom-12 w-40 h-40 rounded-full bg-orange-100/70" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#493d33]">
        <Quote size={30} strokeWidth={1.5} className="text-orange-500/70" />
        <span className="max-w-[80%] text-center text-sm font-semibold leading-snug">{review.name}</span>
        <span className="text-[10px] uppercase tracking-[.18em] text-[#8e7c6a]">A student story</span>
      </div>
    </div>
    {source && <img src={source} alt={`Cover of ${review.name}'s review`} loading="lazy" decoding="async"
      onError={() => setAttempt(previous => previous + 1)}
      className="absolute inset-0 w-full h-full object-cover object-[center_30%] transition-transform duration-700 group-hover:scale-[1.04]" />}
  </>;
}
function Avatar({ review }: { review: Review }) {
  const [failed, setFailed] = useState(false);
  return <span className="relative shrink-0 grid place-items-center w-9 h-9 rounded-full bg-orange-50 text-orange-700 text-sm font-bold overflow-hidden">
    {review.name.trim().charAt(0).toUpperCase()}
    {review.imageUrl && !failed && <img src={resolveImageUrl(review.imageUrl, 100)} alt="" loading="lazy" decoding="async"
      onError={() => setFailed(true)} className="absolute inset-0 w-full h-full object-cover" />}
  </span>;
}
function Rating({ value }: { value?: number | null }) {
  if (!value || !Number.isFinite(value)) return null;
  const rating = Math.max(0, Math.min(5, Math.round(value)));
  return <span aria-label={`${rating} out of 5`} className="flex gap-0.5 text-orange-400">
    {Array.from({ length: rating }, (_, i) => <Star key={i} size={11} fill="currentColor" strokeWidth={0} />)}
  </span>;
}

function ReviewCard({ review, index, onPlay }: { review: Review; index: number; onPlay: () => void }) {
  const reduced = useReducedMotion();
  const playable = !!videoSource(review.videoUrl, backendUrl);
  const [expanded, setExpanded] = useState(false);
  return <motion.article layout={!reduced}
    initial={reduced ? false : { opacity: 0, y: 20, scale: .98 }}
    whileInView={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, scale: reduced ? 1 : .98 }} viewport={{ once: true, amount: .1 }}
    transition={{ duration: .4, delay: Math.min(index, 5) * .055, layout: { duration: .3 } }}
    whileHover={reduced ? undefined : { y: -5 }}
    className="group min-w-0 rounded-[20px] bg-white border border-[#e9e4dd] shadow-[0_3px_15px_-9px_#33271b30] hover:shadow-[0_16px_35px_-18px_#33271b55] transition-shadow">
    {playable ? <>
      <button type="button" onClick={onPlay} aria-label={`Play the review from ${review.name}`}
        className="relative block w-full aspect-[4/3] rounded-t-[19px] overflow-hidden bg-stone-100 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-500">
        <Cover review={review} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/5" />
        <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/35 backdrop-blur-md px-2 py-1 text-[9px] sm:text-[10px] font-medium text-white">
          <Film size={11} /> Student story
        </span>
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid place-items-center w-11 h-11 rounded-full bg-white/95 text-orange-600 shadow-lg ring-8 ring-white/15 transition-transform duration-300 group-hover:scale-110 group-hover:ring-white/25">
            <Play size={18} fill="currentColor" className="ml-0.5" />
          </span>
        </span>
        <span className="absolute bottom-3 right-3 flex items-center gap-1 text-[10px] font-medium text-white">Watch story <ArrowUpRight size={12} /></span>
      </button>
      <div className="p-3.5 sm:p-4">
        <div className="mb-1.5"><Rating value={review.rating} /></div>
        <h2 className="text-sm font-bold leading-snug text-[#25211e]">{review.name}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{review.course || 'Devansh Edu-Tech student'}</p>
        {review.text && <p className="mt-2 text-xs leading-relaxed text-stone-600 line-clamp-2">“{review.text}”</p>}
      </div>
    </> : <figure className="m-0 p-4 sm:p-5 flex flex-col min-h-[250px] sm:min-h-[276px]">
      <div className="flex items-center justify-between mb-4"><Quote size={24} className="text-orange-300" /><Rating value={review.rating} /></div>
      <blockquote className="flex-1"><p className={`text-[13px] sm:text-sm leading-relaxed text-stone-600 ${expanded ? '' : 'line-clamp-6'}`}>“{review.text}”</p></blockquote>
      {review.text && review.text.length > 220 && <button className="text-left mt-2 text-xs font-semibold text-orange-600" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>{expanded ? 'Read less' : 'Read full review'}</button>}
      <figcaption className="flex items-center gap-2.5 border-t border-stone-100 pt-4 mt-4"><Avatar review={review} /><div className="min-w-0">
        <h2 className="font-bold text-xs sm:text-sm text-[#25211e]">{review.name}</h2>
        {review.course && <p className="text-[10px] sm:text-[11px] text-stone-500 mt-0.5">{review.course}</p>}
      </div></figcaption>
    </figure>}
  </motion.article>;
}

const StudentReviews: React.FC = () => {
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState<Review | null>(null);
  const [filter, setFilter] = useState<'all' | 'video' | 'written'>('all');
  const { data: reviews = [], isLoading, isError, refetch } = useQuery<Review[]>({
    queryKey: ['student-reviews'], queryFn: async () => (await api.get('/public/reviews')).data ?? [], staleTime: 60000,
  });
  const videoCount = reviews.filter(review => !!videoSource(review.videoUrl, backendUrl)).length;
  const activeFilter = videoCount > 0 && videoCount < reviews.length ? filter : 'all';
  const visible = reviews.filter(review => activeFilter === 'all' || (activeFilter === 'video' ? !!videoSource(review.videoUrl, backendUrl) : !videoSource(review.videoUrl, backendUrl)));
  return <div className="pt-20 min-h-screen bg-[#faf8f5]">
    <section className="relative overflow-hidden bg-[#17201e] text-white py-12 md:py-16">
      <div aria-hidden="true" className="absolute right-[-70px] top-[-120px] w-[380px] h-[380px] rounded-full border-[70px] border-white/[.025]" />
      <div className="max-w-[1120px] mx-auto px-5 sm:px-8 relative">
        <motion.div initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55 }}>
          <p className="flex items-center gap-2 text-[10px] sm:text-xs font-semibold uppercase tracking-[.22em] text-orange-300 mb-4"><span className="h-px w-6 bg-orange-400" /> Student stories</p>
          <h1 className="text-[36px] sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.08]">Their words.<br /><span className="text-orange-400">Your next chapter.</span></h1>
          <div className="mt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <p className="text-sm sm:text-base text-white/60 leading-relaxed max-w-lg">A closer look at learning at Devansh. Hear from our students, in their own words and on their own terms.</p>
            {!isLoading && reviews.length > 0 && <span className="self-start sm:self-auto inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-2 text-xs text-white/75"><Quote size={13} className="text-orange-300" /> {reviews.length} student {reviews.length === 1 ? 'story' : 'stories'}</span>}
          </div>
        </motion.div>
      </div>
    </section>
    <section className="max-w-[1120px] mx-auto px-4 sm:px-8 py-9 md:py-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div><h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#25211e]">A little insight. A lot of possibility.</h2><p className="mt-1.5 text-xs sm:text-sm text-stone-500">Watch a moment. Read a story. Find what speaks to you.</p></div>
        {videoCount > 0 && videoCount < reviews.length && <div role="group" aria-label="Filter reviews" className="inline-flex self-start shrink-0 gap-1 p-1 rounded-full bg-[#eeeae4]">
          {(['all', 'video', 'written'] as const).map(item => <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)} className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors ${filter === item ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-800'}`}>{item === 'all' ? 'All stories' : item === 'video' ? 'Watch' : 'Read'}</button>)}
        </div>}
      </div>
      {isLoading && <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4" aria-label="Loading reviews">{[0,1,2,3].map(i => <div key={i} className="aspect-[4/5] rounded-[20px] bg-stone-200/50 motion-safe:animate-pulse" />)}</div>}
      {isError && <div className="text-center py-16"><p className="text-stone-500 text-sm">The reviews could not be loaded just now.</p><button onClick={() => void refetch()} className="mt-3 text-orange-600 font-semibold text-sm underline">Try again</button></div>}
      {!isLoading && !isError && reviews.length === 0 && <div className="text-center py-16 max-w-sm mx-auto"><Quote size={32} className="text-orange-200 mx-auto mb-3" /><p className="text-sm text-stone-500">Student stories are on their way. In the meantime, come and meet the students in person.</p><Link to="/contact" className="inline-block mt-4 text-sm text-orange-600 font-semibold underline">Book a campus visit</Link></div>}
      {!isLoading && !isError && <motion.div layout={!reduced} className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 items-start gap-3.5 sm:gap-5">
        <AnimatePresence mode="popLayout">{visible.map((review,index) => <ReviewCard key={review.id} review={review} index={index} onPlay={() => setPlaying(review)} />)}</AnimatePresence>
      </motion.div>}
    </section>
    <section className="max-w-[1056px] mx-4 sm:mx-8 lg:mx-auto mb-12 rounded-3xl bg-[#eee9e1] p-6 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
      <div><p className="text-xs font-medium text-stone-500 mb-2">Your story starts with a conversation.</p><h2 className="text-xl sm:text-2xl font-bold text-[#29251f]">Come see what feels possible.</h2></div>
      <Link to="/contact" className="self-start sm:self-auto inline-flex items-center gap-2 rounded-full bg-[#17201e] px-5 py-3 text-xs font-semibold text-white hover:bg-orange-600 transition-colors"><MessageCircle size={15} /> Visit our campus <ArrowUpRight size={14} /></Link>
    </section>
    <AnimatePresence>{playing && <ReviewPlayer key={playing.id} review={playing} onClose={() => setPlaying(null)} />}</AnimatePresence>
  </div>;
};

function ReviewPlayer({ review, onClose }: { review: Review; onClose: () => void }) {
  const reduced = useReducedMotion();
  const source = videoSource(review.videoUrl, backendUrl);
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    close.current?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const focusable = dialog.current?.querySelectorAll<HTMLElement>('button,a[href],video[controls],iframe');
      if (!focusable?.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keyboard);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keyboard); previous?.focus(); };
  }, [onClose]);
  if (!source) return null;
  const embedded = source.kind === 'drive' || source.kind === 'youtube';
  return <motion.div role="dialog" aria-modal="true" aria-label={`Review from ${review.name}`}
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
    className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-[#101715]/95 backdrop-blur-md">
    <motion.div ref={dialog} initial={reduced ? false : { y: 16, scale: .96 }} animate={{ y: 0, scale: 1 }} exit={{ y: reduced ? 0 : 12, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }} onClick={event => event.stopPropagation()}
      className="relative w-full max-w-3xl max-h-[94dvh] overflow-auto rounded-2xl bg-[#1c2522] shadow-2xl">
      <header className="flex items-center gap-3 px-4 py-3"><div className="flex-1 min-w-0"><p className="font-semibold text-sm text-white truncate">{review.name}</p><p className="text-[11px] text-white/45 mt-0.5">{review.course || 'Student story'}</p></div><button ref={close} onClick={onClose} aria-label="Close" className="grid place-items-center w-9 h-9 rounded-full bg-white/10 text-white hover:bg-white/20"><X size={18} /></button></header>
      <div className="relative bg-black min-h-40">
        {!ready && !failed && source.kind !== 'external' && <div className="absolute inset-0 pointer-events-none grid place-items-center" role="status"><Loader2 size={28} className="animate-spin text-white/60" /><span className="sr-only">Loading video</span></div>}
        {embedded ? <iframe title={`Video review from ${review.name}`} src={source.src} allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" onLoad={() => setReady(true)} className="relative block w-full aspect-video max-h-[70dvh] border-0" />
          : source.kind === 'external' ? <div className="p-10 text-center text-white/70 text-sm">Open this link to watch the student’s video.</div>
          : <video src={source.src} poster={reviewPosters(review)[0]} controls autoPlay playsInline preload="metadata" onLoadedData={() => setReady(true)} onError={() => { setFailed(true); setReady(true); }} className="relative block w-full max-h-[70dvh] object-contain" />}
        {failed && <p role="alert" className="p-4 text-center text-sm text-white/70">This video could not play here. You can open the original below.</p>}
      </div>
      <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3"><p className="text-[11px] text-white/45">{source.kind === 'drive' ? 'Google Drive video · Press play to watch.' : source.kind === 'youtube' ? 'YouTube video' : 'Use the player controls for sound and fullscreen.'}</p><a href={safeMediaUrl(source.openUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-orange-300 hover:text-orange-200 shrink-0">{source.kind === 'drive' ? 'Open in Google Drive' : 'Open original video'} <ExternalLink size={12} /></a></footer>
    </motion.div>
  </motion.div>;
}

export default StudentReviews;
