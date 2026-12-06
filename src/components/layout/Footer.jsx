import { Link } from 'react-router-dom';
import { Wordmark } from '../ui/Logo';

const COLUMNS = [
  { title: 'Watch', links: [['Live', '/live'], ['Highlights', '/highlights'], ['Explore sports', '/explore'], ['Search', '/search']] },
  { title: 'Company', links: [['About', '/about'], ['Help', '/help'], ['Contact', '/contact']] },
  { title: 'Legal', links: [['Privacy Policy', '/privacy'], ['Terms of Use', '/terms']] },
];

// No social links: this prototype has no social accounts of its own, and it must not point at Dream11's.
export default function Footer() {
  return (
    <footer className="relative mt-16 border-t border-brand-line bg-brand-bg overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(50% 120% at 100% 100%, rgba(133,0,0,0.25), transparent 70%)' }} aria-hidden="true" />
      <div className="relative page-x py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-xs">
          <Link to="/" aria-label="DREAM11 home"><Wordmark className="text-4xl" /></Link>
          <p className="mt-4 text-sm text-brand-muted leading-relaxed">
            Fixtures, live match info and AI-generated highlights for the sports you follow.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h3 className="font-display italic font-bold uppercase tracking-[0.1em] text-sm text-white mb-3">{col.title}</h3>
            <ul className="space-y-2">
              {col.links.map(([label, to]) => (
                <li key={to}><Link to={to} className="text-sm text-brand-muted hover:text-brand-red transition-colors">{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="relative page-x py-5 border-t border-brand-line flex flex-col lg:flex-row gap-2 lg:items-center lg:justify-between text-xs text-brand-dim">
        <p>© {new Date().getFullYear()} DREAM11 prototype. Independent project — not affiliated with, endorsed by or connected to Dream Sports or the official Dream11 app.</p>
        <p>Fixture data: TheSportsDB · Film &amp; TV data: TMDB</p>
      </div>
    </footer>
  );
}
