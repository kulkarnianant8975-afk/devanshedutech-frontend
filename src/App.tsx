import DemoRegistrationModal from './components/DemoRegistrationModal';
import React, { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUp } from 'lucide-react';

// Components (always needed, load eagerly)
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Logo from './components/Logo';
import EnrollmentModal from './components/EnrollmentModal';

// Retry wrapper: if a lazy chunk fails to load (stale cache after deploy),
// do a single full-page reload to pick up the new asset manifest.
const lazyWithRetry = (importFn: () => Promise<any>) =>
  lazy(() =>
    importFn().catch(() => {
      // Only reload once — use sessionStorage flag to prevent infinite loop
      const reloaded = sessionStorage.getItem('chunk_reload');
      if (!reloaded) {
        sessionStorage.setItem('chunk_reload', '1');
        window.location.reload();
      }
      return importFn(); // fallback attempt (will likely fail but satisfies types)
    })
  );

// Clear the reload flag on successful boot
sessionStorage.removeItem('chunk_reload');

// Heavy components: lazy-loaded so they don't block initial paint
const WhatsAppButton = lazyWithRetry(() => import('./components/WhatsAppButton'));
const AIChatbot      = lazyWithRetry(() => import('./components/AIChatbot'));

// Pages: ALL lazy-loaded (biggest win — none of these are needed until navigation)
const Home       = lazyWithRetry(() => import('./pages/Home'));
const About      = lazyWithRetry(() => import('./pages/About'));
const AllCourses = lazyWithRetry(() => import('./pages/AllCourses'));
const StudentReviews = lazyWithRetry(() => import('./pages/StudentReviews'));
const CourseLanding = lazyWithRetry(() => import('./pages/CourseLanding'));
const Contact    = lazyWithRetry(() => import('./pages/Contact'));
const Admin      = lazyWithRetry(() => import('./pages/Admin'));
const Portal     = lazyWithRetry(() => import('./pages/Portal'));

import { useAnalytics } from './lib/useAnalytics';
import { usePersistedState } from './lib/usePersistedState';

// Scroll to top component
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const AppContent = () => {
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoCourse, setDemoCourse] = useState<string | undefined>();
  
  // Edge Case: Use Persisted State to prevent user progress loss on refresh/crash
  const [isEnrollModalOpen, setIsEnrollModalOpen] = usePersistedState('isEnrollModalOpen', false);
  const [selectedCourse, setSelectedCourse] = usePersistedState<string | undefined>('selectedCourse', undefined);
  
  const location = useLocation();
  const { trackEvent } = useAnalytics();
  // The staff panel and the student portal each bring their own shell: no marketing header,
  // footer, chat bubble or enrolment pop-up over a counsellor's work or a student's exam.
  // Compared in small letters: someone who types /Admin must not get the public header on top of the panel.
  const path = location.pathname.toLowerCase();
  const isAdmin = path.startsWith('/admin') || path.startsWith('/portal');

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 400);
    };
    window.addEventListener('scroll', handleScroll);
    
    // Listen for global enroll event
    const handleEnrollEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const course = detail?.courseName;
      setSelectedCourse(course);
      setIsEnrollModalOpen(true);
      // Track Analytics
      trackEvent('enrollment_modal_opened', { course });
    };
    window.addEventListener('open-enrollment', handleEnrollEvent);
    const handleDemoEvent = (event: Event) => {
      const course = (event as CustomEvent<{ courseName?: string }>).detail?.courseName;
      setDemoCourse(course);
      setDemoOpen(true);
      trackEvent('demo_registration_opened', { course });
    };
    window.addEventListener('open-demo-registration', handleDemoEvent);
    
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('open-enrollment', handleEnrollEvent);
      window.removeEventListener('open-demo-registration', handleDemoEvent);
    };
  }, [trackEvent, setSelectedCourse, setIsEnrollModalOpen]);

  return (
    <div className={`flex flex-col ${!isAdmin ? 'min-h-screen' : ''}`}>
      <ScrollToTop />
      {!isAdmin && <Navbar />}
      <main className={!isAdmin ? "flex-grow" : ""}>
        <AnimatePresence mode="wait">
          <Suspense fallback={
            <div className="flex items-center justify-center min-h-[60vh]">
              <motion.div
                animate={{ scale: [1, 1.1, 1], opacity: [0.7, 1, 0.7] }}
                transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
              >
                <Logo />
              </motion.div>
            </div>
          }>
            <Routes>
              <Route path="/"        element={<Home />} />
              <Route path="/about"   element={<About />} />
              <Route path="/courses" element={<AllCourses />} />
              <Route path="/reviews" element={<StudentReviews />} />
              {/* One page per course, so an advertisement has somewhere specific to land. */}
              <Route path="/courses/:slug" element={<CourseLanding />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/admin"   element={<Admin />} />
              <Route path="/portal/*" element={<Portal />} />
            </Routes>
          </Suspense>
        </AnimatePresence>
      </main>
      {!isAdmin && <Footer />}

      {!isAdmin && (
        <>
          <DemoRegistrationModal isOpen={demoOpen} onClose={() => setDemoOpen(false)} courseName={demoCourse} />
          <EnrollmentModal 
            isOpen={isEnrollModalOpen} 
            onClose={() => setIsEnrollModalOpen(false)} 
            courseName={selectedCourse}
          />
          <Suspense fallback={null}>
            <WhatsAppButton />
            <AIChatbot />
          </Suspense>
          <AnimatePresence>
            {showBackToTop && (
              <motion.button
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.5 }}
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="fixed bottom-6 right-6 z-50 bg-primary text-white p-4 rounded-full shadow-2xl hover:bg-orange-600 transition-colors"
              >
                <ArrowUp size={24} />
              </motion.button>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
};

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // Cache data for 5 minutes
      gcTime: 1000 * 60 * 30, // Keep in garbage collection for 30 mins
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <Router>
      <AppContent />
    </Router>
  </QueryClientProvider>
);

export default App;
