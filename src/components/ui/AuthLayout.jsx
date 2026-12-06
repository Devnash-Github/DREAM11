import { Link } from 'react-router-dom';
import { IoFlash, IoRadioOutline, IoBookmarkOutline } from 'react-icons/io5';
import { Wordmark } from './Logo';
import SportArt from '../sports/SportArt';

const POINTS = [
  [IoFlash, 'AI-cut highlights from full matches'],
  [IoRadioOutline, 'Live scores and fixtures across sports'],
  [IoBookmarkOutline, 'My List and watch progress on every device'],
];

/** Split auth screen: cinematic brand panel (desktop) + form on a red-lit black stage. */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-brand-bg grid lg:grid-cols-[1.1fr_1fr]">
      <aside className="hidden lg:flex relative overflow-hidden flex-col justify-between p-12 border-r border-brand-line">
        <SportArt sport="cricket" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(8,8,8,0.85) 0%, rgba(8,8,8,0.55) 60%, rgba(69,0,0,0.35) 100%)' }} />
        <Link to="/" className="relative" aria-label="DREAM11 home"><Wordmark className="text-4xl" /></Link>
        <div className="relative">
          <p className="eyebrow mb-3">Live sports · AI highlights</p>
          <h2 className="headline text-white text-6xl xl:text-7xl max-w-lg">Every match.<br /><span className="text-brand-red">Every moment.</span></h2>
          <ul className="mt-10 space-y-4">
            {POINTS.map(([Icon, text]) => (
              <li key={text} className="flex items-center gap-3 text-white/85">
                <span className="w-9 h-9 rounded-lg bg-brand-red text-white flex items-center justify-center -skew-x-6"><Icon size={17} className="skew-x-6" /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-brand-dim">© {new Date().getFullYear()} DREAM11 prototype · not affiliated with Dream Sports</p>
      </aside>

      <main className="relative flex items-center justify-center px-4 py-10 sm:px-8 stage">
        <div className="relative w-full max-w-md animate-fade-in">
          <Link to="/" className="lg:hidden flex justify-center mb-10" aria-label="DREAM11 home"><Wordmark className="text-4xl" /></Link>
          <h1 className="headline text-4xl text-white">{title}</h1>
          {subtitle && <p className="text-sm text-brand-muted mt-2 mb-7">{subtitle}</p>}
          {children}
          {footer && <div className="mt-7 text-center text-sm text-brand-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}

export function GoogleButton({ href, icon }) {
  return (
    <a href={href} className="btn-secondary w-full !h-12 mb-5">
      {icon} Continue with Google
    </a>
  );
}

export function Divider({ label }) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <div className="flex-1 h-px bg-brand-line" />
      <span className="text-brand-dim text-xs">{label}</span>
      <div className="flex-1 h-px bg-brand-line" />
    </div>
  );
}
