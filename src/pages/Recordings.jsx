import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getRecordings, mediaUrl } from '../api/highlights';
import { SPORTS, sportLabel } from '../constants/sports';
import SportArt from '../components/sports/SportArt';
import EmptyState from '../components/ui/EmptyState';
import { formatDuration } from '../utils/format';

export default function Recordings() {
  const [params, setParams] = useSearchParams();
  const sport = params.get('sport') || '';
  const [state, setState] = useState({ loading: true, items: [], error: false });
  useEffect(() => {
    let active = true;
    getRecordings(sport ? { sport } : {}).then((data) => { if (active) setState({ loading: false, items: data.items, error: false }); })
      .catch(() => { if (active) setState({ loading: false, items: [], error: true }); });
    return () => { active = false; };
  }, [sport]);
  return (
    <div className="page-x py-8 pb-14">
      <p className="eyebrow">DREAM11 library</p>
      <h1 className="page-title mt-2">Full match replays</h1>
      <p className="mt-2 text-brand-muted">Recorded sports events, published by our team.</p>
      <div className="flex gap-2 overflow-x-auto no-scrollbar py-6" aria-label="Filter recordings by sport">
        {[{ key: '', label: 'All Sports' }, ...SPORTS].map((item) => (
          <button key={item.key} onClick={() => setParams(item.key ? { sport: item.key } : {})}
            className={`chip whitespace-nowrap ${sport === item.key ? 'chip-on' : 'chip-off'}`}>{item.label}</button>
        ))}
      </div>
      {state.error && <EmptyState tone="error" title="Recordings unavailable">Please try again shortly.</EmptyState>}
      {state.loading && <p className="text-brand-muted">Loading recordings…</p>}
      {!state.loading && !state.error && !state.items.length && <EmptyState title="No recordings published yet">Check back after an administrator publishes a replay.</EmptyState>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {state.items.map((video) => (
          <Link key={video.id} to={`/recordings/${video.id}`} className="group card overflow-hidden hover:border-brand-red/50">
            <div className="relative aspect-video overflow-hidden bg-brand-bg">
              <SportArt sport={video.sport} image={mediaUrl(video.thumbnailUrl)} />
              <span className="absolute top-3 left-3 rounded bg-black/75 px-2 py-1 text-[11px] font-bold text-white">FULL MATCH REPLAY</span>
              {video.duration && <span className="absolute bottom-3 right-3 rounded bg-black/80 px-2 py-1 text-xs text-white">{formatDuration(video.duration)}</span>}
            </div>
            <div className="p-4">
              <p className="eyebrow">{sportLabel(video.sport)}{video.tournament ? ` · ${video.tournament}` : ''}</p>
              <h2 className="mt-2 text-lg font-bold text-white group-hover:text-brand-red">{video.title}</h2>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
