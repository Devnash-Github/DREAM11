import { Suspense, lazy, useEffect, useState, useSyncExternalStore } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import Sidebar from './components/layout/Sidebar';
import TopBar from './components/layout/TopBar';
import MobileNav from './components/layout/MobileNav';
import Footer from './components/layout/Footer';
import ChatWidget from './components/chat/ChatWidget';
import GuestChatButton from './components/chat/GuestChatButton';
import AuthPrompt from './components/ui/AuthPrompt';
import { PageLoader } from './components/ui/LoadingSpinner';

const Home       = lazy(() => import('./pages/Home'));
const Sports     = lazy(() => import('./pages/Sports'));
const Live       = lazy(() => import('./pages/Live'));
const Match      = lazy(() => import('./pages/Match'));
const Highlights = lazy(() => import('./pages/Highlights'));
const Recordings = lazy(() => import('./pages/Recordings'));
const Replay = lazy(() => import('./pages/Replay'));
const Admin      = lazy(() => import('./pages/Admin'));
const Info       = lazy(() => import('./pages/Info'));
const Movies     = lazy(() => import('./pages/Movies'));
const TVShows    = lazy(() => import('./pages/TVShows'));
const Detail     = lazy(() => import('./pages/Detail'));
const Search     = lazy(() => import('./pages/Search'));
const Login      = lazy(() => import('./pages/Login'));
const Signup     = lazy(() => import('./pages/Signup'));
const NotFound   = lazy(() => import('./pages/NotFound'));
const Watchlist  = lazy(() => import('./pages/Watchlist'));
const Profile    = lazy(() => import('./pages/Profile'));
const AuthCallback = lazy(() => import('./pages/AuthCallback'));

const SIDEBAR_KEY = 'ml_sidebar_collapsed';

// Tablets (768–1023px) always get the compact rail so content keeps its width.
const NARROW = '(max-width: 1023px)';
const subscribeNarrow = (cb) => {
  const mq = window.matchMedia(NARROW);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const useNarrow = () => useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);

// New page => start at the top. Only the path matters, so tab/filter changes (?tab=) don't jump.
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

// Waits for the session restore, then sends guests to /login.
function RequireAuth({ children }) {
  const { user, authLoading } = useApp();
  const { pathname } = useLocation();
  if (authLoading) return <PageLoader />;
  return user ? children : <Navigate to="/login" replace state={{ from: pathname }} />;
}

// UI gate only — every admin API call is authorised again on the server.
function RequireAdmin({ children }) {
  const { user, authLoading } = useApp();
  if (authLoading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: '/admin' }} />;
  return user.role === 'admin' ? children : <NotFound />;
}

function AppShell() {
  const { user } = useApp();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === '1'; } catch { return false; }
  });
  const narrow = useNarrow();
  const railCollapsed = collapsed || narrow;
  const toggle = () => setCollapsed((c) => {
    try { localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1'); } catch { /* private mode */ }
    return !c;
  });

  return (
    <div className="min-h-screen bg-brand-bg" style={{ '--sb': railCollapsed ? '76px' : '232px' }}>
      <Sidebar collapsed={railCollapsed} onToggle={narrow ? undefined : toggle} />
      <div className="md:pl-[var(--sb)] pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0 flex flex-col min-h-screen transition-[padding] duration-200">
        <TopBar />
        <main className="flex-1 min-w-0 bg-[radial-gradient(55%_420px_at_100%_0%,rgba(229,9,20,0.10),transparent_70%)]">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/"                element={<Home />} />
              <Route path="/explore"         element={<Sports />} />
              <Route path="/sports"          element={<Navigate to="/explore" replace />} />
              <Route path="/sports/:sport"   element={<Sports />} />
              <Route path="/live"            element={<Live />} />
              <Route path="/match/:id"       element={<Match />} />
              <Route path="/highlights"      element={<Highlights />} />
              <Route path="/highlights/:id"  element={<Highlights />} />
              <Route path="/recordings"      element={<Recordings />} />
              <Route path="/recordings/:id"  element={<Replay />} />
              <Route path="/search"          element={<Search />} />
              <Route path="/watchlist"       element={<RequireAuth><Watchlist /></RequireAuth>} />
              <Route path="/profile"         element={<RequireAuth><Profile /></RequireAuth>} />
              <Route path="/admin"           element={<RequireAdmin><Admin /></RequireAdmin>} />
              <Route path="/movies"          element={<Movies />} />
              <Route path="/tv-shows"        element={<TVShows />} />
              <Route path="/detail/:type/:id" element={<Detail />} />
              {['about', 'help', 'contact', 'privacy', 'terms'].map((p) => (
                <Route key={p} path={`/${p}`} element={<Info page={p} />} />
              ))}
              <Route path="*"                element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>
      <MobileNav />

      {/* Signed-in users only; keyed so a new session never sees the previous chat */}
      {user ? <ChatWidget key={user.id ?? user.email} /> : <GuestChatButton />}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AppProvider>
        <Routes>
          <Route path="/login"  element={<Suspense fallback={<PageLoader />}><Login /></Suspense>} />
          <Route path="/signup" element={<Suspense fallback={<PageLoader />}><Signup /></Suspense>} />
          <Route path="/auth/callback" element={<Suspense fallback={<PageLoader />}><AuthCallback /></Suspense>} />
          <Route path="/*"      element={<AppShell />} />
        </Routes>
        <AuthPrompt />
      </AppProvider>
    </BrowserRouter>
  );
}
