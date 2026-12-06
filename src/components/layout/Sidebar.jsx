import { NavLink, Link } from 'react-router-dom';
import {
  IoHome, IoHomeOutline, IoCompass, IoCompassOutline, IoRadio, IoRadioOutline, IoFlash, IoFlashOutline,
  IoBookmark, IoBookmarkOutline, IoPersonCircle, IoPersonCircleOutline,
} from 'react-icons/io5';
import { MdSportsCricket, MdSportsSoccer, MdSportsHandball, MdOutlineAdminPanelSettings, MdKeyboardDoubleArrowLeft, MdKeyboardDoubleArrowRight } from 'react-icons/md';
import { IoVideocamOutline } from 'react-icons/io5';
import { useApp } from '../../context/AppContext';
import { LogoMark, Wordmark } from '../ui/Logo';
import UserAvatar from '../ui/UserAvatar';

const SECTIONS = [
  {
    title: 'Watch',
    items: [
      { label: 'Home', path: '/', Icon: IoHomeOutline, ActiveIcon: IoHome, end: true },
      { label: 'Explore', path: '/explore', Icon: IoCompassOutline, ActiveIcon: IoCompass },
      { label: 'Live', path: '/live', Icon: IoRadioOutline, ActiveIcon: IoRadio, live: true },
      { label: 'Highlights', path: '/highlights', Icon: IoFlashOutline, ActiveIcon: IoFlash },
      { label: 'Replays', path: '/recordings', Icon: IoVideocamOutline },
    ],
  },
  {
    title: 'Sports',
    items: [
      { label: 'Cricket', path: '/sports/cricket', Icon: MdSportsCricket },
      { label: 'Football', path: '/sports/football', Icon: MdSportsSoccer },
      { label: 'Other Sports', path: '/sports/other', Icon: MdSportsHandball },
    ],
  },
];

function Item({ item, collapsed, user }) {
  const { label, path, Icon, ActiveIcon = Icon, end } = item;
  return (
    <NavLink
      to={path}
      end={end}
      title={collapsed ? label : undefined}
      className={({ isActive }) => `group relative flex items-center gap-3.5 h-11 rounded-xl transition-colors duration-150 ${
        collapsed ? 'justify-center' : 'px-3.5'
      } ${isActive ? 'bg-gradient-to-r from-brand-red/20 to-brand-red/[0.04] text-white' : 'text-brand-muted hover:text-white hover:bg-white/[0.05]'}`}
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute left-0 top-2 bottom-2 w-[4px] bg-brand-red -skew-x-12 rounded-sm" aria-hidden="true" />}
          <span className={`relative ${isActive ? 'text-brand-red' : ''}`}>
            {item.avatar && user ? <UserAvatar user={user} size={24} ring={isActive} /> : isActive ? <ActiveIcon size={22} /> : <Icon size={22} />}
          </span>
          {!collapsed && <span className="text-sm font-semibold truncate">{label}</span>}
        </>
      )}
    </NavLink>
  );
}

/** Desktop navigation rail. `collapsed` is owned by the app shell so the content offset follows it. */
export default function Sidebar({ collapsed, onToggle }) {
  const { user } = useApp();
  const isAdmin = user?.role === 'admin';
  const you = [
    ...(user ? [{ label: 'My List', path: '/watchlist', Icon: IoBookmarkOutline, ActiveIcon: IoBookmark }] : []),
    {
      label: user ? 'Profile' : 'Log in', path: user ? '/profile' : '/login',
      Icon: IoPersonCircleOutline, ActiveIcon: IoPersonCircle, avatar: Boolean(user),
    },
    ...(isAdmin ? [{ label: 'Admin', path: '/admin', Icon: MdOutlineAdminPanelSettings }] : []),
  ];

  return (
    <aside
      className="hidden md:flex fixed inset-y-0 left-0 z-40 flex-col bg-brand-bg border-r border-brand-line transition-[width] duration-200 ease-out"
      style={{ width: collapsed ? 76 : 232 }}
      aria-label="Main navigation"
    >
      {/* faint red light at the top of the rail */}
      <div className="absolute inset-x-0 top-0 h-48 pointer-events-none" style={{ background: 'radial-gradient(90% 70% at 0% 0%, rgba(229,9,20,0.14), transparent 70%)' }} aria-hidden="true" />

      <div className={`relative h-16 flex items-center flex-shrink-0 ${collapsed ? 'justify-center' : 'px-5'}`}>
        <Link to="/" aria-label="DREAM11 home">
          {collapsed ? <LogoMark size={34} /> : <Wordmark className="text-[28px]" />}
        </Link>
      </div>

      <nav className="relative flex-1 overflow-y-auto no-scrollbar pb-4 px-3">
        {[...SECTIONS, { title: 'You', items: you }].map((section) => (
          <div key={section.title} className="mt-5 first:mt-2">
            {collapsed
              ? <div className="mx-auto mb-2 w-6 h-px bg-brand-line" aria-hidden="true" />
              : <p className="px-3.5 mb-1.5 font-display italic font-bold text-[13px] uppercase tracking-[0.12em] text-brand-dim">{section.title}</p>}
            <div className="flex flex-col gap-0.5">
              {section.items.map((item) => <Item key={item.label} item={item} collapsed={collapsed} user={user} />)}
            </div>
          </div>
        ))}
      </nav>

      {onToggle && (
        <button
          onClick={onToggle}
          className={`relative h-12 flex items-center gap-3 border-t border-brand-line text-brand-dim hover:text-white transition-colors ${collapsed ? 'justify-center' : 'px-6'}`}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
        >
          {collapsed ? <MdKeyboardDoubleArrowRight size={20} /> : <><MdKeyboardDoubleArrowLeft size={20} /><span className="text-xs font-medium">Collapse</span></>}
        </button>
      )}
    </aside>
  );
}
