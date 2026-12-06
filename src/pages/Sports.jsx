import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { IoCalendarOutline, IoCompass, IoFlash } from 'react-icons/io5';
import { useFixtures, isActive, isUpcoming, isFinished } from '../hooks/useFixtures';
import { useHighlights } from '../hooks/useHighlights';
import { SPORTS, SPORT_BY_KEY, PRIMARY_SPORTS, OTHER_SPORTS, sportLabel } from '../constants/sports';
import FixtureCard from '../components/sports/FixtureCard';
import SportArt from '../components/sports/SportArt';
import { mediaUrl, getRecordings } from '../api/highlights';
import HighlightCard from '../components/highlights/HighlightCard';
import Rail from '../components/ui/Rail';
import EmptyState from '../components/ui/EmptyState';
import NotFound from './NotFound';
import { CardSkeleton } from '../components/ui/LoadingSpinner';

const FILTERS = ['cricket', 'football', 'tennis', 'basketball', 'badminton', 'hockey', 'kabaddi'];
const MAX_TOURNAMENTS = 12;

const matchesSport = (sport) => (e) => (
  !sport ? true : sport === 'other' ? !PRIMARY_SPORTS.includes(e.sport) : e.sport === sport
);

/** /explore (all sports) and /sports/:sport (one sport; "other" = everything except cricket & football). */
export default function Sports() {
  const { sport } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const league = params.get('league');
  const fixtures = useFixtures();
  const highlights = useHighlights({ sport: sport || undefined }, 12);
  const [recordings, setRecordings] = useState([]);

  useEffect(() => {
    let stale = false;
    getRecordings(sport && sport !== 'other' ? { sport } : {})
      .then((r) => { if (!stale) setRecordings(sport === 'other' ? r.items.filter((v) => !PRIMARY_SPORTS.includes(v.sport)) : r.items); })
      .catch(() => { if (!stale) setRecordings([]); });
    return () => { stale = true; };
  }, [sport]);

  const sportEvents = useMemo(() => fixtures.events.filter(matchesSport(sport)), [fixtures.events, sport]);
  const tournaments = useMemo(() => {
    const by = new Map();
    sportEvents.forEach((e) => {
      if (!e.league) return;
      const t = by.get(e.league) || { name: e.league, sport: e.sport, count: 0 };
      t.count += 1;
      by.set(e.league, t);
    });
    return [...by.values()].sort((a, b) => b.count - a.count).slice(0, MAX_TOURNAMENTS);
  }, [sportEvents]);

  if (sport && !SPORT_BY_KEY[sport]) return <NotFound />;

  const shown = sportEvents.filter((e) => !league || e.league === league);
  const live = shown.filter(isActive);
  const upcoming = shown.filter(isUpcoming);
  const results = shown.filter(isFinished);
  const info = sport ? SPORT_BY_KEY[sport] : null;
  const HeaderIcon = info?.Icon || IoCompass;
  const headerImage = mediaUrl(highlights.items.find((c) => c.thumbnailUrl)?.thumbnailUrl);
  const pickLeague = (name) => {
    const next = new URLSearchParams(params);
    if (name) next.set('league', name); else next.delete('league');
    setParams(next, { replace: true });
  };
  const noFixtureSource = sport && !info.fixtures && sport !== 'other';

  const fixtureRail = (title, list, icon, emptyTitle) => (
    <Rail title={title} itemClass="w-[290px] sm:w-[320px]">
      {fixtures.loading ? [<CardSkeleton key="s" count={3} wide />]
        : list.length ? list.map((e) => <FixtureCard key={e.id} event={e} />)
          : [(
            <div key="empty" className="w-[min(560px,calc(100vw-2rem))]">
              <EmptyState compact icon={icon} title={emptyTitle}>
                {noFixtureSource ? `Our fixtures provider doesn't cover ${info.label} yet.`
                  : fixtures.partial ? 'Our fixtures provider is busy, so this may be incomplete. Check back in a minute.'
                    : 'Nothing in our data for yesterday, today or tomorrow.'}
              </EmptyState>
            </div>
          )]}
    </Rail>
  );

  return (
    <div className="pb-6">
      {/* Cinematic sport banner: real highlight frame when one exists, otherwise stage art */}
      <header className="relative overflow-hidden border-b border-brand-line mb-6">
        <SportArt sport={sport && sport !== 'other' ? sport : 'football'} image={headerImage} />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, #080808 0%, rgba(8,8,8,0.85) 40%, rgba(8,8,8,0.2) 100%)' }} />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-bg to-transparent" />
        <div className="relative page-x pt-14 pb-8 sm:pt-20 sm:pb-10 flex items-end gap-4">
          <span className="hidden sm:flex w-14 h-14 rounded-2xl bg-brand-red text-white items-center justify-center flex-shrink-0 shadow-red-glow -skew-x-6"><HeaderIcon size={30} className="skew-x-6" /></span>
          <div className="min-w-0">
            <p className="eyebrow mb-1">{sport ? 'Sport' : 'All sports'}</p>
            <h1 className="headline text-white text-5xl sm:text-7xl">{info ? info.label : 'Explore sports'}</h1>
            <p className="text-sm text-brand-muted mt-2">
              {sport === 'other' ? 'Tennis, badminton, hockey, kabaddi, basketball and more' : 'Live matches, fixtures, results and highlights'}
            </p>
          </div>
        </div>
      </header>

      {/* Sport filter */}
      <div className="page-x flex gap-2 overflow-x-auto no-scrollbar pb-1 mb-6" role="group" aria-label="Filter by sport">
        <button className={`chip ${!sport ? 'chip-on' : 'chip-off'}`} aria-pressed={!sport} onClick={() => navigate('/explore')}>All</button>
        {FILTERS.map((key) => (
          <button key={key} className={`chip ${sport === key ? 'chip-on' : 'chip-off'}`} aria-pressed={sport === key} onClick={() => navigate(`/sports/${key}`)}>
            {sportLabel(key)}
          </button>
        ))}
        <button className={`chip ${sport === 'other' ? 'chip-on' : 'chip-off'}`} aria-pressed={sport === 'other'} onClick={() => navigate('/sports/other')}>Other</button>
      </div>

      {/* Sport categories (only on the all-sports and "other" views) */}
      {(!sport || sport === 'other') && (
        <section className="page-x mb-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {(sport === 'other' ? [...OTHER_SPORTS, SPORT_BY_KEY.other] : SPORTS).filter((s) => s.key !== sport).map((s) => (
              <Link key={s.key} to={`/sports/${s.key}`} className="card flex items-center gap-3 px-4 h-16 hover:border-brand-red/60 hover:bg-brand-red/[0.06] transition-colors">
                <s.Icon size={22} className="text-brand-red" />
                <span className="text-sm font-semibold text-white truncate">{s.label}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Tournaments with real fixtures right now; click filters the match lists */}
      {tournaments.length > 0 && (
        <section className="page-x mb-8">
          <h2 className="section-title">Tournaments</h2>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {tournaments.map((t) => (
              <button key={t.name} onClick={() => pickLeague(league === t.name ? null : t.name)} aria-pressed={league === t.name}
                className={`chip ${league === t.name ? 'chip-on' : 'chip-off'}`}>
                {t.name} <span className="opacity-60 ml-1">{t.count}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {league && (
        <p className="page-x -mt-4 mb-6 text-sm text-brand-muted">
          Showing <span className="text-white font-semibold">{league}</span> ·{' '}
          <button className="text-brand-red font-semibold" onClick={() => pickLeague(null)}>Clear</button>
        </p>
      )}

      {(live.length > 0 || fixtures.loading) && fixtureRail('Live now', live, IoCalendarOutline, 'No live matches')}
      {fixtureRail('Upcoming fixtures', upcoming, IoCalendarOutline, 'No upcoming fixtures')}
      {results.length > 0 && fixtureRail('Recent results', results, IoCalendarOutline, 'No recent results')}

      <Rail title="Highlights" subtitle="AI-generated moments" action={{ to: sport && sport !== 'other' ? `/highlights?sport=${sport}` : '/highlights', label: 'See all' }} itemClass="w-[160px] sm:w-[190px]">
        {highlights.loading ? [<CardSkeleton key="s" count={6} tall />]
          : highlights.items.length ? highlights.items.map((c) => <HighlightCard key={c.id} clip={c} onOpen={(clip) => navigate(`/highlights/${clip.id}`)} />)
            : [(
              <div key="empty" className="w-[min(560px,calc(100vw-2rem))]">
                <EmptyState compact icon={IoFlash} title={`No ${info ? `${info.label.toLowerCase()} ` : ''}highlights yet`}>Published AI highlights appear here.</EmptyState>
              </div>
            )]}
      </Rail>

      {recordings.length > 0 && <Rail title="Full match replays" action={{ to: sport ? `/recordings?sport=${sport}` : '/recordings', label: 'See all' }} itemClass="w-[280px] sm:w-[320px]">
        {recordings.map((v) => <Link key={v.id} to={`/recordings/${v.id}`} className="group card overflow-hidden block">
          <div className="relative aspect-video overflow-hidden"><SportArt sport={v.sport} image={mediaUrl(v.thumbnailUrl)} /></div>
          <div className="p-3"><span className="text-[10px] font-bold text-brand-red uppercase">Full match replay</span><h3 className="mt-1 text-sm font-bold text-white line-clamp-2 group-hover:text-brand-red">{v.title}</h3></div>
        </Link>)}
      </Rail>}
    </div>
  );
}
