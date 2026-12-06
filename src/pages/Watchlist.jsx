import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoBookmarkOutline } from 'react-icons/io5';
import { api } from '../api/client';
import { mediaUrl } from '../api/highlights';
import { useApp } from '../context/AppContext';
import { sportLabel } from '../constants/sports';
import SportArt from '../components/sports/SportArt';
import EmptyState from '../components/ui/EmptyState';

export default function Watchlist() {
  const { user } = useApp();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(Boolean(user));
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    api.get('/sports-list').then(({ data }) => { if (active) setItems(data.items); })
      .catch(() => { if (active) setItems([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user]);

  return <div className="page-x pt-6 md:pt-8 pb-14">
    <h1 className="page-title">My List</h1>
    <p className="text-brand-muted text-sm mt-1 mb-7">Your saved sports replays and highlights.</p>
    {!user ? <EmptyState icon={IoBookmarkOutline} title="Sign in to save sports" action={<Link to="/login" className="btn-primary">Sign in</Link>} />
      : loading ? <div className="h-48 shimmer rounded-xl" />
        : items.length ? <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {items.map((item) => <Link key={`${item.kind}-${item.id}`} to={item.url} className="group block">
            <div className="relative aspect-video rounded-xl overflow-hidden bg-brand-card"><SportArt sport={item.sport} image={mediaUrl(item.thumbnailUrl)} /></div>
            <p className="text-xs uppercase font-bold text-brand-red mt-3">{item.kind === 'replay' ? 'Full match replay' : 'Highlight'} · {sportLabel(item.sport)}</p>
            <h2 className="font-semibold text-white mt-1 group-hover:text-brand-red line-clamp-2">{item.title}</h2>
            {item.tournament && <p className="text-xs text-brand-muted mt-1 truncate">{item.tournament}</p>}
          </Link>)}
        </div> : <EmptyState icon={IoBookmarkOutline} title="Your list is empty" action={<Link to="/recordings" className="btn-primary">Browse replays</Link>}>
          Save a recording while watching it to find it here later.
        </EmptyState>}
  </div>;
}
