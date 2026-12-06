import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getRecording, mediaUrl } from '../api/highlights';
import { sportLabel } from '../constants/sports';
import HighlightCard from '../components/highlights/HighlightCard';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/LoadingSpinner';
import { formatDuration } from '../utils/format';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';

export default function Replay() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const { user, requireAuth } = useApp();

  useEffect(() => {
    let active = true;
    getRecording(id).then((result) => { if (active) { setData(result); setError(false); } })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    api.get('/sports-list').then(({ data: result }) => { if (active) setSaved(result.items.some((item) => item.kind === 'replay' && item.id === id)); })
      .catch(() => {});
    return () => { active = false; };
  }, [id, user]);

  const toggleSave = () => requireAuth(async () => {
    setSaveError('');
    try {
      if (saved) await api.delete(`/sports-list/replay/${id}`);
      else await api.post('/sports-list', { kind: 'replay', id });
      setSaved(!saved);
    } catch { setSaveError('Could not update My List. Please try again.'); }
  });

  if (error) return <div className="page-x py-12"><EmptyState title="Recording unavailable">This replay may be unpublished or no longer available.</EmptyState></div>;
  if (!data) return <PageLoader />;
  const { video, highlights } = data;

  return (
    <div className="pb-14">
      <div className="page-x pt-6">
        <Link to="/recordings" className="text-sm text-brand-muted hover:text-white">← All recordings</Link>
        <div className="mt-4 overflow-hidden rounded-2xl border border-brand-line bg-black">
          <video key={video.id} controls playsInline preload="metadata" poster={mediaUrl(video.thumbnailUrl) || undefined}
            src={mediaUrl(video.videoUrl)} className="block w-full aspect-video bg-black" aria-label={video.title} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-wider">
          <span className="rounded bg-brand-red px-2 py-1 text-white">Full match replay</span>
          <span className="text-brand-muted">{sportLabel(video.sport)}</span>
          {video.tournament && <span className="text-brand-muted">{video.tournament}</span>}
          {video.duration && <span className="text-brand-muted">{formatDuration(video.duration)}</span>}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><h1 className="page-title">{video.title}</h1>
          <button type="button" className="btn-secondary" onClick={toggleSave}>{saved ? 'Remove from My List' : 'Add to My List'}</button></div>
        {saveError && <p role="alert" className="mt-2 text-sm text-brand-red">{saveError}</p>}
        {video.description && <p className="mt-3 max-w-3xl text-brand-muted">{video.description}</p>}
        <p className="mt-3 text-xs text-brand-dim">Recorded event · Published {new Date(video.publishedAt).toLocaleDateString()}</p>
      </div>
      {highlights.length > 0 && (
        <section className="page-x mt-10">
          <h2 className="section-title">Highlights from this recording</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {highlights.map((clip) => <HighlightCard key={clip.id} clip={clip} onOpen={() => window.location.assign(`/highlights/${clip.id}`)} />)}
          </div>
        </section>
      )}
    </div>
  );
}
