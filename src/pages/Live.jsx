import { useMemo, useState } from 'react';
import { IoRadioOutline, IoCalendarOutline } from 'react-icons/io5';
import { useFixtures, isActive, isUpcoming } from '../hooks/useFixtures';
import { SPORTS, sportLabel } from '../constants/sports';
import FixtureCard from '../components/sports/FixtureCard';
import EmptyState from '../components/ui/EmptyState';

const SOON_MS = 6 * 3600_000;

function Grid({ events }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-4">
      {events.map((e) => <FixtureCard key={e.id} event={e} />)}
    </div>
  );
}

export default function Live() {
  const { events, loading, partial, error } = useFixtures();
  const [sport, setSport] = useState(null);
  const [now] = useState(() => Date.now()); // fixed per visit; fixtures data is refreshed per page load anyway

  const filtered = useMemo(() => events.filter((e) => !sport || e.sport === sport), [events, sport]);
  const live = filtered.filter(isActive);
  const soon = filtered.filter((e) => isUpcoming(e) && Date.parse(e.startsAt) - now < SOON_MS);
  const sportsWithData = SPORTS.filter((s) => events.some((e) => e.sport === s.key));

  return (
    <div className="page-x pt-6 md:pt-8 pb-6">
      <header className="mb-5">
        <h1 className="page-title flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-brand-live animate-pulse" aria-hidden="true" /> Live
        </h1>
        <p className="text-sm text-brand-muted mt-1">Matches in progress and starting soon, from our fixtures provider.</p>
      </header>

      {sportsWithData.length > 1 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 mb-6" role="group" aria-label="Filter by sport">
          <button className={`chip ${!sport ? 'chip-on' : 'chip-off'}`} aria-pressed={!sport} onClick={() => setSport(null)}>All</button>
          {sportsWithData.map((s) => (
            <button key={s.key} className={`chip ${sport === s.key ? 'chip-on' : 'chip-off'}`} aria-pressed={sport === s.key} onClick={() => setSport(s.key)}>{s.label}</button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[170px] rounded-2xl shimmer" />)}
        </div>
      ) : (
        <>
          <section className="mb-10">
            <h2 className="section-title">In progress</h2>
            {live.length ? <Grid events={live} /> : (
              <EmptyState icon={IoRadioOutline} title={`No ${sport ? `${sportLabel(sport).toLowerCase()} ` : ''}matches in progress`}>
                {error || partial
                  ? 'Our fixtures provider is busy, so this may be incomplete. Check back in a minute.'
                  : 'Nothing is being played right now in our data. Upcoming matches are listed below.'}
              </EmptyState>
            )}
          </section>
          <section>
            <h2 className="section-title">Starting in the next 6 hours</h2>
            {soon.length ? <Grid events={soon} /> : (
              <EmptyState compact icon={IoCalendarOutline} title="Nothing scheduled in the next 6 hours" />
            )}
          </section>
        </>
      )}
    </div>
  );
}
