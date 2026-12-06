import { Link } from 'react-router-dom';
import { IoPlay } from 'react-icons/io5';
import { SPORT_BY_KEY, sportLabel } from '../../constants/sports';
import { whenLabel } from '../../utils/format';

/** Status badge: only the provider's own "live" status earns the red LIVE badge. */
export function StatusBadge({ event }) {
  switch (event.status) {
    case 'live': return <span className="live-badge"><span className="live-dot" />Live</span>;
    case 'started': return <span className="badge bg-brand-gold/15 text-brand-gold">In progress</span>;
    case 'finished': return <span className="badge bg-white/[0.07] text-brand-muted">Full time</span>;
    case 'off': return <span className="badge bg-white/[0.05] text-brand-dim line-through decoration-brand-red/70">Postponed</span>;
    default: return <span className="badge border border-white/25 text-white">Upcoming</span>;
  }
}

const initials = (name = '') => name.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

/** Placeholder team crest (the fixtures provider gives no logos we can use). */
export function TeamMark({ name, size = 32 }) {
  return (
    <span
      aria-hidden="true"
      className="rounded-full flex items-center justify-center font-display font-extrabold italic flex-shrink-0 bg-brand-surface text-white ring-1 ring-brand-red/40"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initials(name)}
    </span>
  );
}

const FRAME = {
  live: 'border-brand-red/60 bg-[radial-gradient(120%_80%_at_100%_0%,rgba(229,9,20,0.18),transparent_60%),#1D1D1D] hover:border-brand-red',
  started: 'border-brand-gold/30 hover:border-brand-gold/60',
  upcoming: 'hover:border-brand-red/50',
  finished: 'hover:border-white/20',
  off: 'opacity-60 hover:opacity-80',
};

/** Match card for a real fixture/result. Same component on Home, Explore, Live, Match and Search. */
export default function FixtureCard({ event }) {
  const sport = SPORT_BY_KEY[event.sport];
  const SportIcon = sport?.Icon;
  const showScore = event.homeScore !== null && event.awayScore !== null && event.status !== 'upcoming';
  const teams = event.home && event.away ? [[event.home, event.homeScore], [event.away, event.awayScore]] : null;
  const active = event.status === 'live' || event.status === 'started';
  const finished = event.status === 'finished';
  const lead = showScore && event.homeScore !== event.awayScore ? (event.homeScore > event.awayScore ? 0 : 1) : null;

  return (
    <Link
      to={`/match/${event.id}`}
      state={{ event }}
      className={`group card h-full p-4 flex flex-col gap-3 transition-colors ${FRAME[event.status] || FRAME.upcoming}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 min-w-0 text-xs font-medium text-brand-muted">
          {SportIcon && <SportIcon size={15} className="flex-shrink-0 text-brand-red" />}
          <span className="truncate">{event.league || sportLabel(event.sport)}</span>
        </span>
        <StatusBadge event={event} />
      </div>

      <div className="flex-1 flex flex-col justify-center gap-2.5">
        {teams ? teams.map(([name, pts], i) => (
          <div key={name} className="flex items-center gap-2.5">
            <TeamMark name={name} />
            <span className={`flex-1 min-w-0 text-[15px] font-semibold truncate ${finished && lead !== null && lead !== i ? 'text-brand-muted' : 'text-white'}`}>{name}</span>
            {showScore && (
              <span className={`font-display font-extrabold italic text-2xl tabular-nums leading-none ${finished && lead !== null && lead !== i ? 'text-brand-dim' : 'text-white'}`}>{pts}</span>
            )}
          </div>
        )) : (
          <p className="text-[15px] font-semibold text-white line-clamp-2">{event.title}</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-3 border-t border-brand-line">
        <span className="text-xs text-brand-dim truncate">{whenLabel(event.startsAt)}{event.venue ? ` · ${event.venue}` : ''}</span>
        {active ? (
          <span className="inline-flex items-center gap-1 h-7 px-3 rounded-lg bg-brand-red text-white text-xs font-bold flex-shrink-0 group-hover:bg-[#FF1F2C]">
            <IoPlay size={12} /> Watch
          </span>
        ) : (
          <span className="text-xs font-semibold flex-shrink-0 text-brand-muted group-hover:text-white">Details ›</span>
        )}
      </div>
    </Link>
  );
}
