import { Link } from 'react-router-dom';
import { SPORT_BY_KEY, sportLabel } from '../../constants/sports';

/**
 * Competition card built from real fixtures (name + match count). `featured` gets the crimson promo
 * treatment and a gold label; the rest stay charcoal so red keeps its meaning.
 */
export default function TournamentCard({ tournament, to, featured = false }) {
  const Icon = SPORT_BY_KEY[tournament.sport]?.Icon;
  return (
    <Link
      to={to}
      className={`group relative block h-[132px] rounded-2xl overflow-hidden p-4 transition-colors ${
        featured ? 'promo hover:border-brand-red' : 'card hover:border-brand-red/50'
      }`}
    >
      {featured && <div className="absolute inset-0 speed-lines opacity-60" aria-hidden="true" />}
      {Icon && <Icon aria-hidden="true" size={110} className={`absolute -right-5 -bottom-6 ${featured ? 'text-white/10' : 'text-white/[0.04]'}`} />}
      {!featured && <span className="absolute left-0 top-4 bottom-4 w-[4px] bg-brand-red -skew-x-12" aria-hidden="true" />}
      <div className="relative h-full flex flex-col justify-between">
        <span className="flex items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/70">{sportLabel(tournament.sport)}</span>
          {featured && <span className="badge bg-brand-gold text-black">Most matches</span>}
        </span>
        <span>
          <span className="block headline text-[22px] text-white line-clamp-2">{tournament.name}</span>
          <span className="block text-xs text-white/60 mt-1">{tournament.count} {tournament.count === 1 ? 'match' : 'matches'} in the next 48h window</span>
        </span>
      </div>
    </Link>
  );
}
