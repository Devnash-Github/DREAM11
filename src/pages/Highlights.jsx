import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { IoFlash, IoPlay, IoAlertCircle } from 'react-icons/io5';
import { getHighlight, getHighlightFacets } from '../api/highlights';
import { useHighlights } from '../hooks/useHighlights';
import { sportLabel } from '../constants/sports';
import HighlightCard from '../components/highlights/HighlightCard';
import ReelViewer from '../components/highlights/ReelViewer';
import EmptyState from '../components/ui/EmptyState';

export default function Highlights() {
  const { id: routeId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const sport = params.get('sport') || undefined;
  const tournament = params.get('tournament') || undefined;

  const [facets, setFacets] = useState({ sports: [], tournaments: [] });
  const { items, total, hasMore, loading, error, loadMore, retry } = useHighlights({ sport, tournament }, 18);
  const [extra, setExtra] = useState(null); // a deep-linked clip that isn't in the loaded page
  const [missingId, setMissingId] = useState(null);
  const sentinel = useRef(null);

  useEffect(() => { getHighlightFacets().then(setFacets).catch(() => {}); }, []);

  // Deep link (/highlights/:id): play that clip even if it isn't in the first page.
  const clips = useMemo(() => (extra && !items.some((c) => c.id === extra.id) ? [extra, ...items] : items), [extra, items]);
  useEffect(() => {
    if (!routeId || loading || clips.some((c) => c.id === routeId)) return;
    getHighlight(routeId).then(setExtra).catch(() => setMissingId(routeId));
  }, [routeId, loading, clips]);
  const missing = Boolean(routeId) && missingId === routeId;
  const openIndex = routeId ? clips.findIndex((c) => c.id === routeId) : -1;

  // Infinite scroll for the grid.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return undefined;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && loadMore(), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore]);

  const qs = params.toString() ? `?${params}` : '';
  const open = (clip) => navigate(`/highlights/${clip.id}${qs}`);
  const close = () => navigate(`/highlights${qs}`);
  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key === 'sport') next.delete('tournament');
    setParams(next, { replace: true });
  };

  const tournaments = facets.tournaments.filter((t) => !sport || t.sport === sport).slice(0, 12);

  return (
    <div className="pt-6 md:pt-8 pb-8">
      <header className="page-x flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-red mb-2">
            <IoFlash size={14} /> Highlights
          </p>
          <h1 className="page-title">Highlights</h1>
          <p className="text-sm text-brand-muted mt-1 max-w-xl">
            Watch the best moments across cricket, football, and hockey.
          </p>
        </div>
        {clips.length > 0 && (
          <button onClick={() => open(clips[0])} className="btn-primary self-start sm:self-auto">
            <IoPlay size={18} /> Play all{total ? ` (${total})` : ''}
          </button>
        )}
      </header>

      {facets.sports.length > 0 && (
        <div className="page-x flex gap-2 overflow-x-auto no-scrollbar pb-1 mb-3" role="group" aria-label="Filter by sport">
          <button className={`chip ${!sport ? 'chip-on' : 'chip-off'}`} onClick={() => setFilter('sport', null)} aria-pressed={!sport}>All Sports <span className="opacity-60 ml-1">{facets.sports.reduce((n, s) => n + s.count, 0)}</span></button>
          {facets.sports.map((s) => (
            <button key={s.sport} className={`chip ${sport === s.sport ? 'chip-on' : 'chip-off'}`} onClick={() => setFilter('sport', s.sport)} aria-pressed={sport === s.sport}>
              {sportLabel(s.sport)} <span className="opacity-60 ml-1">{s.count}</span>
            </button>
          ))}
        </div>
      )}
      {tournaments.length > 0 && (
        <div className="page-x flex gap-2 overflow-x-auto no-scrollbar pb-1 mb-6" role="group" aria-label="Filter by tournament">
          {tournaments.map((t) => (
            <button key={`${t.sport}-${t.name}`} onClick={() => setFilter('tournament', tournament === t.name ? null : t.name)} aria-pressed={tournament === t.name}
              className={`chip !h-8 !text-xs ${tournament === t.name ? 'chip-on' : 'chip-off'}`}>
              {t.name}
            </button>
          ))}
        </div>
      )}

      <div className="page-x">
        {error && !clips.length ? (
          <EmptyState icon={IoAlertCircle} tone="error" title="Couldn't load highlights" action={<button className="btn-secondary" onClick={retry}>Try again</button>}>
            Check your connection and try again.
          </EmptyState>
        ) : !loading && !clips.length ? (
          <EmptyState icon={IoFlash} title={sport || tournament ? 'No highlights for this filter yet' : 'No highlights published yet'}
            action={(sport || tournament) && <button className="btn-secondary" onClick={() => setParams({}, { replace: true })}>Show all highlights</button>}>
            Check back for more sports highlights.
          </EmptyState>
        ) : (
          <>
            {clips.length > 0 && !sport && !tournament && (
              <section className="mb-8" aria-label="Featured Highlights">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4">Featured Highlights</h2>
                <div className="max-w-5xl"><HighlightCard clip={clips[0]} onOpen={open} featured /></div>
              </section>
            )}
            <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4">All Highlights{total ? ` · ${total}` : ''}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
              {clips.map((clip) => <HighlightCard key={clip.id} clip={clip} onOpen={open} />)}
              {loading && Array.from({ length: clips.length ? 4 : 10 }).map((_, i) => (
                <div key={`s${i}`} className="aspect-[3/4] rounded-xl shimmer" aria-hidden="true" />
              ))}
            </div>
            <div ref={sentinel} className="h-4" />
            {error && clips.length > 0 && (
              <p className="text-center text-sm text-brand-muted mt-4">Couldn't load more. <button className="text-brand-red font-semibold" onClick={retry}>Retry</button></p>
            )}
          </>
        )}
        {missing && <p className="mt-6 text-center text-sm text-brand-muted">That highlight isn't available any more.</p>}
      </div>

      {openIndex >= 0 && (
        <ReelViewer
          key={`${sport}-${tournament}`}
          clips={clips}
          startIndex={openIndex}
          hasMore={hasMore}
          loadingMore={loading}
          onLoadMore={loadMore}
          onClose={close}
          onActiveChange={(clip) => { if (clip.id !== routeId) navigate(`/highlights/${clip.id}${qs}`, { replace: true }); }}
        />
      )}
    </div>
  );
}
