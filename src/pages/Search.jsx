import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { IoSearchOutline } from 'react-icons/io5';
import { getRecordings, mediaUrl } from '../api/highlights';
import { useFixtures } from '../hooks/useFixtures';
import { useHighlights } from '../hooks/useHighlights';
import { SPORTS } from '../constants/sports';
import SportArt from '../components/sports/SportArt';
import FixtureCard from '../components/sports/FixtureCard';
import HighlightCard from '../components/highlights/HighlightCard';
import EmptyState from '../components/ui/EmptyState';

const includes = (hay, needle) => String(hay || '').toLowerCase().includes(needle);

export default function Search() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const query = (params.get('q') || '').trim();
  const [input, setInput] = useState(query);
  const [replays, setReplays] = useState({ query: '', items: [] });
  const fixtures = useFixtures();
  const highlights = useHighlights(query ? { q: query } : {}, 24);
  const needle = query.toLowerCase();
  const sports = useMemo(() => query ? SPORTS.filter((s) => includes(s.label, needle)) : SPORTS, [query, needle]);
  const matches = useMemo(() => query ? fixtures.events.filter((e) => [e.title, e.home, e.away, e.league].some((v) => includes(v, needle))) : [], [fixtures.events, query, needle]);

  useEffect(() => { setInput(query); }, [query]);
  useEffect(() => {
    if (!query) return undefined;
    let active = true;
    getRecordings({ q: query, limit: 24 }).then((r) => { if (active) setReplays({ query, items: r.items }); })
      .catch(() => { if (active) setReplays({ query, items: [] }); });
    return () => { active = false; };
  }, [query]);

  const submit = (event) => { event.preventDefault(); const q = input.trim(); setParams(q ? { q } : {}); };
  const replayItems = replays.query === query ? replays.items : [];
  const empty = query && replays.query === query && !fixtures.loading && !highlights.loading
    && !sports.length && !matches.length && !highlights.items.length && !replayItems.length;

  return <div className="page-x pt-6 md:pt-8 pb-14">
    <h1 className="page-title mb-5">Search sports</h1>
    <form onSubmit={submit} role="search" className="mb-8 max-w-2xl">
      <label className="relative block"><span className="sr-only">Search sports content</span>
        <IoSearchOutline size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-dim" />
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search matches, replays, highlights and sports" className="input !rounded-full pl-12 pr-28 h-12" />
        <button type="submit" className="btn-primary !h-9 !px-4 !rounded-full absolute right-1.5 top-1/2 -translate-y-1/2">Search</button>
      </label>
    </form>
    {!query && <section><h2 className="section-title">Browse by sport</h2><div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {sports.map((s) => <Link key={s.key} to={`/sports/${s.key}`} className="card flex items-center gap-3 px-4 h-16 hover:border-brand-red/40"><s.Icon size={22} className="text-brand-red" /><span className="text-sm font-semibold text-white">{s.label}</span></Link>)}
    </div></section>}
    {query && <>
      {sports.length > 0 && <section className="mb-9"><h2 className="section-title">Sports</h2><div className="flex flex-wrap gap-2">{sports.map((s) => <Link key={s.key} to={`/sports/${s.key}`} className="chip chip-off">{s.label}</Link>)}</div></section>}
      {replayItems.length > 0 && <section className="mb-9"><h2 className="section-title">Full match replays</h2><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{replayItems.map((v) => <Link key={v.id} to={`/recordings/${v.id}`} className="card group overflow-hidden"><div className="relative aspect-video"><SportArt sport={v.sport} image={mediaUrl(v.thumbnailUrl)} /></div><div className="p-3"><p className="text-[11px] text-brand-red font-bold uppercase">Recorded event</p><h3 className="mt-1 text-white font-semibold group-hover:text-brand-red">{v.title}</h3></div></Link>)}</div></section>}
      {highlights.items.length > 0 && <section className="mb-9"><h2 className="section-title">Highlights</h2><div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">{highlights.items.map((c) => <HighlightCard key={c.id} clip={c} onOpen={() => navigate(`/highlights/${c.id}`)} />)}</div></section>}
      {matches.length > 0 && <section className="mb-9"><h2 className="section-title">Match information</h2><div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{matches.map((e) => <FixtureCard key={e.id} event={e} />)}</div></section>}
      {empty && <EmptyState title="No sports content found">Try a sport, team or tournament name.</EmptyState>}
    </>}
  </div>;
}
