import { NavLink } from 'react-router-dom';
import {
  IoHome, IoHomeOutline, IoCompass, IoCompassOutline, IoRadio, IoRadioOutline, IoFlash, IoFlashOutline,
  IoPersonCircle, IoPersonCircleOutline,
} from 'react-icons/io5';
import { useApp } from '../../context/AppContext';
import UserAvatar from '../ui/UserAvatar';

/** Bottom tab bar for phones: five thumb-reachable destinations, red active bar on top. */
export default function MobileNav() {
  const { user } = useApp();
  const items = [
    { label: 'Home', path: '/', Icon: IoHomeOutline, ActiveIcon: IoHome, end: true },
    { label: 'Explore', path: '/explore', Icon: IoCompassOutline, ActiveIcon: IoCompass },
    { label: 'Highlights', path: '/highlights', Icon: IoFlashOutline, ActiveIcon: IoFlash },
    { label: 'Live', path: '/live', Icon: IoRadioOutline, ActiveIcon: IoRadio },
    { label: user ? 'You' : 'Log in', path: user ? '/profile' : '/login', Icon: IoPersonCircleOutline, ActiveIcon: IoPersonCircle, avatar: true },
  ];

  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-brand-bg/95 backdrop-blur-md border-t border-brand-line grid grid-cols-5 pb-[max(0.4rem,env(safe-area-inset-bottom))]"
      aria-label="Main navigation"
    >
      {items.map(({ label, path, Icon, ActiveIcon, end, avatar }) => (
        <NavLink
          key={path}
          to={path}
          end={end}
          className={({ isActive }) => `relative flex flex-col items-center justify-center gap-0.5 min-h-[54px] pt-1.5 ${isActive ? 'text-white' : 'text-brand-dim'}`}
        >
          {({ isActive }) => (
            <>
              {isActive && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-brand-red -skew-x-12" aria-hidden="true" />}
              <span className={isActive ? 'text-brand-red' : ''}>
                {avatar && user ? <UserAvatar user={user} size={24} ring={isActive} /> : isActive ? <ActiveIcon size={23} /> : <Icon size={23} />}
              </span>
              <span className="text-[10.5px] font-semibold">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
