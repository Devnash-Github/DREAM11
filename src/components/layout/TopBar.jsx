import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { IoSearchOutline, IoBookmarkOutline, IoPersonOutline, IoLogOutOutline } from 'react-icons/io5';
import { MdOutlineAdminPanelSettings } from 'react-icons/md';
import { useApp } from '../../context/AppContext';
import { Wordmark } from '../ui/Logo';
import UserAvatar from '../ui/UserAvatar';

function AccountMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const row = 'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-brand-muted hover:text-white hover:bg-white/[0.06] transition-colors';
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center rounded-full" aria-haspopup="menu" aria-expanded={open} aria-label="Account menu">
        <UserAvatar user={user} size={34} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-60 card p-1.5 shadow-2xl shadow-black/50 animate-fade-in">
          <div className="px-3 py-2.5 border-b border-brand-line mb-1">
            <p className="text-sm font-semibold text-white truncate">{user.name}</p>
            <p className="text-xs text-brand-dim truncate">{user.email}</p>
          </div>
          <Link role="menuitem" to="/profile" className={row} onClick={() => setOpen(false)}><IoPersonOutline size={17} /> Profile</Link>
          <Link role="menuitem" to="/watchlist" className={row} onClick={() => setOpen(false)}><IoBookmarkOutline size={17} /> My List</Link>
          {user.role === 'admin' && (
            <Link role="menuitem" to="/admin" className={row} onClick={() => setOpen(false)}><MdOutlineAdminPanelSettings size={17} /> Admin dashboard</Link>
          )}
          <button role="menuitem" onClick={onLogout} className={`${row} w-full`}><IoLogOutOutline size={17} /> Log out</button>
        </div>
      )}
    </div>
  );
}

/** Sticky top bar: search + shortcuts + account. On phones it is a compact logo/search/avatar header. */
export default function TopBar() {
  const { user, authLoading, logout } = useApp();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [q, setQ] = useState(() => (pathname === '/search' ? new URLSearchParams(search).get('q') || '' : ''));

  const submit = (e) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/search?q=${encodeURIComponent(term)}` : '/search');
  };

  // Shortcuts get a slanted red underline when active.
  const shortcut = ({ isActive }) => `relative inline-flex items-center gap-2 h-10 px-3 font-display italic font-bold uppercase tracking-[0.06em] text-[15px] transition-colors ${
    isActive ? 'text-white after:absolute after:left-3 after:right-3 after:-bottom-[3px] after:h-[3px] after:bg-brand-red after:-skew-x-12' : 'text-brand-muted hover:text-white'
  }`;

  return (
    <header className="sticky top-0 z-30 h-14 md:h-16 bg-brand-bg/85 backdrop-blur-md border-b border-brand-line">
      <div className="h-full page-x flex items-center gap-3 md:gap-5">
        <Link to="/" className="md:hidden flex items-center" aria-label="DREAM11 home">
          <Wordmark className="text-[24px]" />
        </Link>

        <form onSubmit={submit} className="hidden md:block flex-1 max-w-md" role="search">
          <label className="relative block">
            <span className="sr-only">Search DREAM11</span>
            <IoSearchOutline size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-dim" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search sports, teams, tournaments, highlights"
              className="w-full h-10 pl-10 pr-4 rounded-full bg-brand-surface border border-brand-line text-sm text-white placeholder-brand-dim outline-none focus:border-brand-red transition-colors"
            />
          </label>
        </form>

        <nav className="hidden lg:flex items-center gap-1" aria-label="Shortcuts">
          <NavLink to="/live" className={shortcut}><span className="w-2 h-2 rounded-full bg-brand-live animate-pulse" aria-hidden="true" />Live</NavLink>
          <NavLink to="/highlights" className={shortcut}>Highlights</NavLink>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link to="/search" className="md:hidden w-10 h-10 flex items-center justify-center rounded-full text-brand-muted hover:text-white" aria-label="Search">
            <IoSearchOutline size={22} />
          </Link>
          {authLoading ? (
            <span className="w-[34px] h-[34px] rounded-full shimmer" aria-hidden="true" />
          ) : user ? (
            <AccountMenu user={user} onLogout={async () => { await logout(); navigate('/'); }} />
          ) : (
            <>
              <Link to="/login" className="hidden sm:inline-flex btn-ghost">Log in</Link>
              <Link to="/signup" className="btn-primary !h-9 !px-4">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
