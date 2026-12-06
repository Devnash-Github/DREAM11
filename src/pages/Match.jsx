import { useMemo } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { IoArrowBack, IoPlay, IoTvOutline, IoCalendarOutline, IoLocationOutline, IoTrophyOutline, IoFlash } from 'react-icons/io5';
import { useFixtures } from '../hooks/useFixtures';
import { useHighlights } from '../hooks/useHighlights';
import { SPORT_BY_KEY, sportLabel } from '../constants/sports';
import SportArt from '../components/sports/SportArt';
import FixtureCard, { StatusBadge, TeamMark } from '../components/sports/FixtureCard';
import { whenLabel } from '../utils/format';
import HighlightCard from '../components/highlights/HighlightCard';
import Rail from '../components/ui/Rail';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/LoadingSpinner';

const STATUS_TEXT = { live: 'Live', started: 'In progress', upcoming: 'Upcoming', finished: 'Full time', off: 'Postponed / cancelled' };

/**
 * Match viewing page. The app has no licensed stream sources yet, so the player area says so plainly
 * instead of pretending; everything else (status, teams, score, details) is the provider's real data.
 */
export default function Match() {
  const { id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const fixtures = useFixtures();
  // Prefer the fresh copy from the fixtures list; fall back to what the card passed along.
  const event = fixtures.events.find((e) => e.id === id) || (state?.event?.id === id ? state.event : null);
  const related = useHighlights({ sport: event?.sport }, 10);
  const more = useMemo(() => (event ? fixtures.events.filter((e) => e.id !== event.id && (e.league === event.league || e.sport === event.sport)).slice(0, 12) : []), [fixtures.events, event]);

  if (!event && fixtures.loading) return <PageLoader />;
  if (!event) {
    return (
      <div className="page-x pt-10">
        <EmptyState icon={IoCalendarOutline} title="Match not found" action={<Link to="/live" className="btn-primary">Go to Live</Link>}>
          We only keep fixtures from yesterday to tomorrow. This match may be outside that window.
        </EmptyState>
      </div>
    );
  }

  const SportIcon = SPORT_BY_KEY[event.sport]?.Icon;
  const showScore = event.homeScore !== null && event.awayScore !== null && event.status !== 'upcoming';
  const live = event.status === 'live';

  return (
    <div className="pt-5 md:pt-6 pb-6">
      <div className="page-x mb-4">
        <button onClick={() => navigate(-1)} className="btn-ghost !px-2 -ml-2"><IoArrowBack size={18} /> Back</button>
      </div>

      <div className="page-x grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6 mb-10">
        {/* Player area */}
        <div>
          <div className="relative aspect-video rounded-2xl overflow-hidden border border-brand-line bg-black">
            <SportArt sport={event.sport} intensity={0.6} />
            <div className="absolute inset-0 bg-black/55" />
            <div className="absolute top-4 left-4 flex items-center gap-2"><StatusBadge event={event} /></div>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <span className="w-16 h-16 rounded-full border-2 border-white/15 flex items-center justify-center text-brand-muted mb-4"><IoTvOutline size={28} /></span>
              <p className="headline text-white text-2xl sm:text-3xl">Stream not available</p>
              <p className="text-sm text-brand-muted mt-2 max-w-sm">
                {live
                  ? "This match is live, but this app doesn't have a stream for it. Follow the score here and catch the highlights later."
                  : "This app doesn't have a stream for this match. Highlights appear once they're published."}
              </p>
            </div>
            {/* Player chrome, shown disabled so it's clear nothing is playing */}
            <div className="absolute inset-x-0 bottom-0 px-4 pb-3 pt-8 bg-gradient-to-t from-black/90 to-transparent opacity-60" aria-hidden="true">
              <div className="h-1 rounded-full bg-white/15 mb-3"><div className="h-full w-0 bg-brand-red rounded-full" /></div>
              <div className="flex items-center gap-3 text-white/50">
                <span className="w-8 h-8 rounded-full bg-brand-red/40 flex items-center justify-center"><IoPlay size={14} /></span>
                <span className="text-xs font-semibold">Unavailable</span>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <p className="eyebrow flex items-center gap-1.5">
              {SportIcon && <SportIcon size={15} className="text-brand-red" />}
              {sportLabel(event.sport)}{event.league ? ` · ${event.league}` : ''}
            </p>
            <h1 className="page-title mt-1.5">{event.title}</h1>
          </div>
        </div>

        {/* Scoreboard + details */}
        <aside className="flex flex-col gap-4">
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand-dim">Scoreboard</span>
              <StatusBadge event={event} />
            </div>
            {event.home && event.away ? [[event.home, event.homeScore], [event.away, event.awayScore]].map(([name, pts]) => (
              <div key={name} className="flex items-center gap-3 py-2">
                <TeamMark name={name} sport={event.sport} size={38} />
                <span className="flex-1 min-w-0 font-semibold text-white truncate">{name}</span>
                <span className="text-2xl font-extrabold tabular-nums text-white">{showScore ? pts : '–'}</span>
              </div>
            )) : <p className="text-white font-semibold">{event.title}</p>}
            {!showScore && <p className="text-xs text-brand-dim mt-2">Scores appear here when our provider publishes them.</p>}
          </div>

          <div className="card p-5 space-y-3 text-sm">
            <p className="flex items-center gap-3 text-brand-muted"><IoCalendarOutline size={18} className="text-brand-dim flex-shrink-0" />{whenLabel(event.startsAt)}</p>
            {event.league && <p className="flex items-center gap-3 text-brand-muted"><IoTrophyOutline size={18} className="text-brand-dim flex-shrink-0" />{event.league}</p>}
            {event.venue && <p className="flex items-center gap-3 text-brand-muted"><IoLocationOutline size={18} className="text-brand-dim flex-shrink-0" />{event.venue}</p>}
            <p className="flex items-center gap-3 text-brand-muted"><span className="w-[18px] flex justify-center"><span className={`w-2 h-2 rounded-full ${live ? 'bg-brand-live' : 'bg-brand-dim'}`} /></span>{STATUS_TEXT[event.status] || event.status}</p>
          </div>
        </aside>
      </div>

      <Rail title={`${sportLabel(event.sport)} highlights`} action={{ to: `/highlights?sport=${event.sport}`, label: 'See all' }} itemClass="w-[160px] sm:w-[190px]">
        {related.items.length ? related.items.map((c) => <HighlightCard key={c.id} clip={c} onOpen={(clip) => navigate(`/highlights/${clip.id}`)} />)
          : [(
            <div key="e" className="w-[min(560px,calc(100vw-2rem))]">
              <EmptyState compact icon={IoFlash} title={related.loading ? 'Loading highlights…' : 'No highlights for this sport yet'} />
            </div>
          )]}
      </Rail>

      {more.length > 0 && (
        <Rail title={event.league ? `More from ${event.league}` : `More ${sportLabel(event.sport)}`} itemClass="w-[290px] sm:w-[320px]">
          {more.map((e) => <FixtureCard key={e.id} event={e} />)}
        </Rail>
      )}
    </div>
  );
}
