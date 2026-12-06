import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IoRadioOutline, IoCalendarOutline, IoFlash, IoChevronForward } from 'react-icons/io5';
import { useFixtures, isActive, isUpcoming } from '../hooks/useFixtures';
import { useHighlights } from '../hooks/useHighlights';
import { SPORTS } from '../constants/sports';
import { mediaUrl, getRecordings } from '../api/highlights';
import HomeHero from '../components/sports/HomeHero';
import FixtureCard from '../components/sports/FixtureCard';
import SportTile from '../components/sports/SportTile';
import SportArt from '../components/sports/SportArt';
import TournamentCard from '../components/sports/TournamentCard';
import HighlightCard from '../components/highlights/HighlightCard';
import Rail from '../components/ui/Rail';
import EmptyState from '../components/ui/EmptyState';
import GuestPrompt from '../components/ui/GuestPrompt';
import { CardSkeleton } from '../components/ui/LoadingSpinner';

const MAX_TOURNAMENTS = 10;

export default function Home() {
  const navigate = useNavigate();
  const fixtures = useFixtures();
  const highlights = useHighlights({}, 12);
  const [recordings, setRecordings] = useState([]);
  const [recordingsLoading, setRecordingsLoading] = useState(true);

  useEffect(() => {
    getRecordings({ limit: 12 })
      .then((r) => setRecordings(r.items))
      .catch(() => setRecordings([]))
      .finally(() => setRecordingsLoading(false));
  }, []);


  const live = useMemo(() => fixtures.events.filter(isActive), [fixtures.events]);
  const upcoming = useMemo(() => fixtures.events.filter(isUpcoming).slice(0, 16), [fixtures.events]);
  const tournaments = useMemo(() => {
    const by = new Map();
    fixtures.events.forEach((e) => {
      if (!e.league) return;
      const t = by.get(e.league) || { name: e.league, sport: e.sport, count: 0 };
      t.count += 1;
      by.set(e.league, t);
    });
    return [...by.values()].sort((a, b) => b.count - a.count).slice(0, MAX_TOURNAMENTS);
  }, [fixtures.events]);
  const fixtureCount = (key) => fixtures.events.filter((e) => e.sport === key && e.status !== 'finished').length;

  const playHighlight = (clip) => navigate(`/highlights/${clip.id}`);
  // A real frame for a sport: the thumbnail of its newest published highlight (null = use stage art).
  const sportImage = (key) => mediaUrl(recordings.find((c) => c.sport === key && c.thumbnailUrl)?.thumbnailUrl || highlights.items.find((c) => c.sport === key && c.thumbnailUrl)?.thumbnailUrl);

  return (
    <div className="pb-6">
      <HomeHero
        loading={fixtures.loading && highlights.loading && recordingsLoading}
        recordings={recordings}
        liveEvent={live.find((e) => e.status === 'live')}
        highlight={highlights.items[0]}
        upcomingEvent={upcoming[0]}
        sportImage={sportImage}
        onPlayHighlight={playHighlight}
      />

      {/* Sport shortcuts (mobile-first horizontal chips) */}
      <div className="page-x flex gap-2 overflow-x-auto no-scrollbar py-6 md:py-8" role="navigation" aria-label="Sports">
        {SPORTS.map(({ key, label, Icon }) => (
          <Link key={key} to={`/sports/${key}`} className="chip chip-off inline-flex items-center gap-2 !h-10 hover:!border-brand-red/60 group">
            <Icon size={17} className="text-brand-red" /> {label}
          </Link>
        ))}
      </div>

      {/* Live fixture scores; this app has no live broadcast rights. */}
      <Rail title="Live scores" subtitle={live.length ? 'In progress according to our fixtures provider' : undefined} action={{ to: '/live', label: 'See all' }} itemClass="w-[290px] sm:w-[320px]">
        {fixtures.loading ? [<CardSkeleton key="s" count={3} wide />]
          : live.length ? live.map((e) => <FixtureCard key={e.id} event={e} />)
            : [(
              <div key="empty" className="w-[min(560px,calc(100vw-2rem))]">
                <EmptyState compact icon={IoRadioOutline} title="No live matches right now">
                  {fixtures.partial ? 'Our fixtures provider is busy, so this list may be incomplete. Check back in a minute.' : 'When a match kicks off it shows up here.'}
                </EmptyState>
              </div>
            )]}
      </Rail>

      {recordings.length > 0 && <Rail title="Full match replays" action={{ to: '/recordings', label: 'See all' }} itemClass="w-[280px] sm:w-[320px]">
        {recordings.map((v) => <Link key={v.id} to={`/recordings/${v.id}`} className="group card overflow-hidden block">
          <div className="relative aspect-video overflow-hidden"><SportArt sport={v.sport} image={mediaUrl(v.thumbnailUrl)} /></div>
          <div className="p-3"><span className="text-[10px] font-bold text-brand-red uppercase">Full match replay</span><h3 className="mt-1 text-sm font-bold text-white line-clamp-2 group-hover:text-brand-red">{v.title}</h3></div>
        </Link>)}
      </Rail>}

      {/* Latest AI highlights */}
      <Rail title="Latest highlights" subtitle="AI-generated moments, newest first" action={{ to: '/highlights', label: 'See all' }} itemClass="w-[160px] sm:w-[190px]">
        {highlights.loading ? [<CardSkeleton key="s" count={6} tall />]
          : highlights.items.length ? highlights.items.map((c) => <HighlightCard key={c.id} clip={c} onOpen={playHighlight} />)
            : [(
              <div key="empty" className="w-[min(560px,calc(100vw-2rem))]">
                <EmptyState compact icon={IoFlash} title="No highlights published yet">New AI-generated moments appear here once they're published.</EmptyState>
              </div>
            )]}
      </Rail>

      {/* Crimson promo: the highlights feed (real feature, real count) */}
      <section className="page-x mb-10">
        <Link to="/highlights" className="group relative block overflow-hidden rounded-2xl promo px-6 py-8 sm:px-10 sm:py-10">
          <div className="absolute inset-0 speed-lines" aria-hidden="true" />
          <div className="absolute -right-10 top-1/2 -translate-y-1/2 w-72 h-72 rounded-full bg-brand-red/40 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
            <div>
              <p className="eyebrow !text-white/80 flex items-center gap-1.5"><IoFlash size={15} /> AI highlights</p>
              <h2 className="headline text-white text-[38px] sm:text-[52px] mt-2">Full match in.<br />Best moments out.</h2>
              <p className="text-sm text-white/75 mt-3 max-w-md">Our AI clipping pipeline cuts every uploaded match into short moments, reviewed and published by the team.</p>
            </div>
            <span className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-white text-black font-bold self-start sm:self-auto group-hover:bg-brand-red group-hover:text-white transition-colors">
              {highlights.total ? `Watch ${highlights.total} highlight${highlights.total === 1 ? '' : 's'}` : 'Open highlights'} <IoChevronForward size={16} />
            </span>
          </div>
        </Link>
      </section>

      {/* Upcoming */}
      <Rail title="Upcoming matches" action={{ to: '/explore', label: 'All fixtures' }} itemClass="w-[290px] sm:w-[320px]">
        {fixtures.loading ? [<CardSkeleton key="s" count={3} wide />]
          : upcoming.length ? upcoming.map((e) => <FixtureCard key={e.id} event={e} />)
            : [(
              <div key="empty" className="w-[min(560px,calc(100vw-2rem))]">
                <EmptyState compact icon={IoCalendarOutline} title="No upcoming fixtures in our data">We show today's and tomorrow's matches from our fixtures provider.</EmptyState>
              </div>
            )]}
      </Rail>


      {/* Popular sports */}
      <section className="page-x mb-10">
        <h2 className="section-title">Popular sports</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          {SPORTS.map((s) => {
            const n = s.fixtures ? fixtureCount(s.key) : 0;
            return <SportTile key={s.key} sport={s} to={`/sports/${s.key}`} image={sportImage(s.key)} meta={n ? `${n} upcoming or live` : undefined} />;
          })}
        </div>
      </section>

      {/* Tournaments with fixtures right now */}
      {tournaments.length > 0 && (
        <Rail title="Popular tournaments" subtitle="Competitions with fixtures in the next 48 hours" itemClass="w-[260px]">
          {tournaments.map((t, i) => (
            <TournamentCard key={t.name} tournament={t} featured={i === 0} to={`/sports/${t.sport}?league=${encodeURIComponent(t.name)}`} />
          ))}
        </Rail>
      )}


      <GuestPrompt />
    </div>
  );
}
