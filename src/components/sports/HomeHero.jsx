import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoPlay, IoCompassOutline, IoFlash, IoBookmarkOutline, IoBookmark } from 'react-icons/io5';
import { mediaUrl } from '../../api/highlights';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { sportLabel } from '../../constants/sports';
import { StatusBadge, TeamMark } from './FixtureCard';
import SportArt from './SportArt';
import { whenLabel } from '../../utils/format';

/** Full-bleed cinematic frame: graded image or stage art, black-to-crimson overlays, content bottom-left. */
function Frame({ image, sport, children, aside }) {
  return (
    <section className="relative overflow-hidden border-b border-brand-line min-h-[540px] sm:min-h-[600px] lg:min-h-[640px] flex items-end">
      <SportArt sport={sport} image={image} />
      {/* cinematic grading: black from the left/bottom, crimson light from the right */}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, #080808 0%, rgba(8,8,8,0.92) 30%, rgba(8,8,8,0.35) 62%, rgba(69,0,0,0.25) 100%)' }} />
      <div className="absolute inset-0" style={{ background: 'linear-gradient(0deg, #080808 0%, rgba(8,8,8,0.55) 28%, transparent 60%)' }} />
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(45% 70% at 92% 30%, rgba(229,9,20,0.35), transparent 70%)' }} />
      <div className="relative w-full page-x pb-12 sm:pb-16 pt-24 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
        <div className="max-w-3xl animate-slide-up">{children}</div>
        {aside}
      </div>
    </section>
  );
}

const Actions = ({ primary, secondary }) => (
  <div className="flex flex-wrap gap-3 mt-8">
    {primary}
    {secondary || <Link to="/explore" className="btn-secondary h-12 px-6 text-base backdrop-blur"><IoCompassOutline size={18} /> Explore</Link>}
  </div>
);

/** Featured slot on the home page, filled only with real data (live match > latest highlight > next fixture). */
export default function HomeHero({ loading, recordings = [], liveEvent, highlight, upcomingEvent, sportImage = () => null, onPlayHighlight }) {
  const [selected, setSelected] = useState(0);
  const [savedIds, setSavedIds] = useState([]);
  const { user, requireAuth } = useApp();
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    api.get('/sports-list').then(({ data }) => { if (active) setSavedIds(data.items.filter((item) => item.kind === 'replay').map((item) => item.id)); })
      .catch(() => {});
    return () => { active = false; };
  }, [user]);
  const toggleSave = (video) => requireAuth(async () => {
    const saved = savedIds.includes(video.id);
    try {
      if (saved) await api.delete(`/sports-list/replay/${video.id}`);
      else await api.post('/sports-list', { kind: 'replay', id: video.id });
      setSavedIds((ids) => saved ? ids.filter((id) => id !== video.id) : [...ids, video.id]);
    } catch { /* Keep the current state if the request fails. */ }
  });
  if (loading) {
    return <section className="relative min-h-[540px] sm:min-h-[600px] stage border-b border-brand-line"><div className="absolute inset-0 shimmer opacity-30" /></section>;
  }

  if (recordings.length) {
    const video = recordings[Math.min(selected, recordings.length - 1)];
    return <Frame sport={video.sport} image={mediaUrl(video.thumbnailUrl)} aside={recordings.length > 1 && (
      <div className="flex gap-2 overflow-x-auto max-w-full lg:max-w-[420px] pb-1" aria-label="Featured recordings">
        {recordings.slice(0, 5).map((item, index) => <button key={item.id} type="button" onClick={() => setSelected(index)}
          aria-label={`Feature ${item.title}`} aria-pressed={index === selected}
          className={`relative flex-none w-24 sm:w-28 aspect-video overflow-hidden rounded-lg border-2 ${index === selected ? 'border-brand-red' : 'border-white/30'}`}>
          <SportArt sport={item.sport} image={mediaUrl(item.thumbnailUrl)} />
        </button>)}
      </div>
    )}>
      <p className="eyebrow mb-3">Featured replay · {sportLabel(video.sport)}{video.tournament ? ` · ${video.tournament}` : ''}</p>
      <h1 className="headline text-white text-[44px] sm:text-[68px] lg:text-[80px] line-clamp-3">{video.title}</h1>
      {video.description && <p className="mt-4 text-base text-brand-muted max-w-lg line-clamp-2">{video.description}</p>}
      <Actions primary={<Link to={`/recordings/${video.id}`} className="btn-primary h-12 px-7 text-base"><IoPlay size={18} /> Watch replay</Link>}
        secondary={<button type="button" onClick={() => toggleSave(video)} className="btn-secondary h-12 px-6 text-base backdrop-blur">
          {savedIds.includes(video.id) ? <IoBookmark size={18} /> : <IoBookmarkOutline size={18} />}
          {savedIds.includes(video.id) ? 'Saved to My List' : 'Add to My List'}
        </button>} />
    </Frame>;
  }

  const event = liveEvent || (!highlight ? upcomingEvent : null);
  if (event) {
    const teams = event.home && event.away ? [event.home, event.away] : null;
    const showScore = event.homeScore !== null && event.awayScore !== null && event.status !== 'upcoming';
    return (
      <Frame
        sport={event.sport}
        image={sportImage(event.sport)}
        aside={teams && (
          <div className="hidden lg:block w-[340px] rounded-2xl bg-black/55 backdrop-blur-md border border-white/10 p-5">
            <div className="flex items-center justify-between mb-3"><span className="eyebrow !text-xs !text-brand-muted">Scoreboard</span><StatusBadge event={event} /></div>
            {teams.map((name, i) => (
              <div key={name} className="flex items-center gap-3 py-2">
                <TeamMark name={name} size={36} />
                <span className="flex-1 min-w-0 font-semibold text-white truncate">{name}</span>
                <span className="font-display italic font-extrabold text-3xl tabular-nums text-white">{showScore ? (i ? event.awayScore : event.homeScore) : '–'}</span>
              </div>
            ))}
          </div>
        )}
      >
        <div className="flex flex-wrap items-center gap-2.5 mb-4">
          <StatusBadge event={event} />
          <span className="eyebrow">{sportLabel(event.sport)}{event.league ? ` · ${event.league}` : ''}</span>
        </div>
        {teams ? (
          <h1 className="headline text-white text-[44px] sm:text-[68px] lg:text-[84px]">
            {teams[0]} <span className="text-brand-red">vs</span><br />{teams[1]}
          </h1>
        ) : (
          <h1 className="headline text-white text-[44px] sm:text-[68px]">{event.title}</h1>
        )}
        {teams && showScore && (
          <p className="lg:hidden mt-4 font-display italic font-extrabold text-4xl text-white tabular-nums">{event.homeScore} <span className="text-brand-dim">–</span> {event.awayScore}</p>
        )}
        <p className="mt-4 text-sm sm:text-base text-brand-muted">{whenLabel(event.startsAt)}{event.venue ? ` · ${event.venue}` : ''}</p>
        <Actions primary={(
          <Link to={`/match/${event.id}`} state={{ event }} className="btn-primary h-12 px-7 text-base">
            <IoPlay size={18} /> Match details
          </Link>
        )} />
      </Frame>
    );
  }

  if (highlight) {
    return (
      <Frame sport={highlight.sport} image={mediaUrl(highlight.thumbnailUrl)}>
        <p className="eyebrow mb-3 flex items-center gap-1.5"><IoFlash size={15} /> Featured highlight</p>
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-brand-muted mb-2">{sportLabel(highlight.sport)}{highlight.tournament ? ` · ${highlight.tournament}` : ''}</p>
        <h1 className="headline text-white text-[44px] sm:text-[68px] lg:text-[80px] line-clamp-3">{highlight.title}</h1>
        {highlight.matchTitle && <p className="mt-4 text-base text-white/80">{highlight.matchTitle}</p>}
        <Actions primary={(
          <button onClick={() => onPlayHighlight(highlight)} className="btn-primary h-12 px-7 text-base"><IoPlay size={18} /> Watch now</button>
        )} />
      </Frame>
    );
  }

  return (
    <Frame sport="cricket">
      <p className="eyebrow mb-3">Live sports · AI highlights</p>
      <h1 className="headline text-white text-[48px] sm:text-[76px] lg:text-[92px]">Every match.<br /><span className="text-brand-red">Every moment.</span></h1>
      <p className="mt-5 text-base text-brand-muted max-w-lg">Follow fixtures across cricket, football and more, and catch AI-cut highlights as soon as they're published.</p>
      <Actions primary={<Link to="/highlights" className="btn-primary h-12 px-7 text-base"><IoFlash size={18} /> Browse highlights</Link>} />
    </Frame>
  );
}
