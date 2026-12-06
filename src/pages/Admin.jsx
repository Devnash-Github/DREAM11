import { useCallback, useEffect, useState } from 'react';
import { IoRefresh, IoTrashOutline, IoAlertCircle, IoFilmOutline, IoChevronForward, IoArrowBack, IoCloudUploadOutline, IoFlash, IoEyeOutline, IoServerOutline } from 'react-icons/io5';
import { MdOutlineAdminPanelSettings } from 'react-icons/md';
import { adminStatus, adminVideos, adminVideo, adminClips, retryVideo, deleteVideo, updateVideo, mediaUrl } from '../api/highlights';
import { apiError } from '../api/client';
import { sportLabel } from '../constants/sports';
import UploadPanel from '../components/admin/UploadPanel';
import ClipEditor from '../components/admin/ClipEditor';
import EmptyState from '../components/ui/EmptyState';
import { formatBytes, formatDuration } from '../utils/format';

const ACTIVE = ['uploading', 'queued', 'processing'];
const STATUS = {
  awaiting_upload: ['Awaiting upload', 'text-brand-muted bg-white/[0.06]'],
  uploading: ['Uploading', 'text-brand-gold bg-brand-gold/10'],
  queued: ['Queued', 'text-brand-gold bg-brand-gold/10'],
  processing: ['Processing', 'text-brand-gold bg-brand-gold/10'],
  completed: ['Completed', 'text-white bg-white/[0.1]'],
  failed: ['Failed', 'text-white bg-brand-red2'],
};

function StatusPill({ status }) {
  const [label, cls] = STATUS[status] || [status, 'text-brand-muted bg-white/[0.06]'];
  return <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded ${cls}`}>
    {ACTIVE.includes(status) && <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />}{label}
  </span>;
}

function Stat({ label, value, tone, icon: Icon, promo = false }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl px-4 py-4 ${promo ? 'promo' : 'card'}`}>
      {Icon && <Icon aria-hidden="true" size={64} className="absolute -right-2 -bottom-3 text-white/[0.06]" />}
      <p className="relative text-[11px] font-bold uppercase tracking-[0.1em] text-white/60">{label}</p>
      <p className={`relative font-display italic font-extrabold text-3xl leading-none mt-2 ${tone || 'text-white'}`}>{value}</p>
    </div>
  );
}

/** Generated clips across all videos, filtered by publication state. */
function ClipsPanel({ filter, onChanged }) {
  const [clips, setClips] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    adminClips(filter).then((c) => alive && setClips(c)).catch((e) => alive && setError(apiError(e)));
    return () => { alive = false; };
  }, [filter]);
  if (error) return <EmptyState tone="error" icon={IoAlertCircle} title="Couldn't load clips">{error}</EmptyState>;
  if (!clips) return <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <div key={i} className="h-96 rounded-2xl shimmer" />)}</div>;
  // Drop clips that no longer match the filter after a publish/unpublish.
  const update = (c) => { setClips((list) => list.map((x) => (x.id === c.id ? c : x)).filter((x) => filter === 'all' || x.published === (filter === 'published'))); onChanged(); };
  const remove = (id) => { setClips((list) => list.filter((x) => x.id !== id)); onChanged(); };
  if (!clips.length) {
    return <EmptyState icon={IoFlash} title={filter === 'published' ? 'No published clips' : filter === 'draft' ? 'No unpublished clips' : 'No clips yet'}>Clips appear here after the AI pipeline processes an upload.</EmptyState>;
  }
  return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {clips.map((c) => <ClipEditor key={c.id} clip={c} onChange={update} onDeleted={remove} />)}
    </div>
  );
}

const TABS = [
  { key: 'overview', label: 'Overview & upload' },
  { key: 'videos', label: 'Videos & jobs' },
  { key: 'clips', label: 'Clips' },
];
const CLIP_FILTERS = [['all', 'All'], ['published', 'Published'], ['draft', 'Unpublished']];

/** Progress exactly as the pipeline reported it (step n of m + its message); never an estimate. */
function JobProgress({ p }) {
  const pct = p.totalSteps ? Math.round((p.step / p.totalSteps) * 100) : null;
  return (
    <div className="mt-2">
      <p className="text-xs text-brand-muted">{p.step && p.totalSteps ? `Step ${p.step} of ${p.totalSteps}: ` : ''}{p.message || 'Working…'}</p>
      {pct !== null && <div className="mt-1.5 h-1.5 rounded-full bg-brand-bg overflow-hidden"><div className="h-full bg-brand-gold transition-[width]" style={{ width: `${pct}%` }} /></div>}
    </div>
  );
}

function VideoRow({ video, onOpen, onRetry, onDelete }) {
  const [confirm, setConfirm] = useState(false);
  const p = video.processing;
  return (
    <li className="card p-3 sm:p-4 flex gap-4">
      <button onClick={() => onOpen(video.id)} className="w-28 sm:w-40 aspect-video rounded-lg overflow-hidden bg-brand-bg flex-shrink-0 flex items-center justify-center" aria-label={`Open ${video.title}`}>
        {video.thumbnailUrl ? <img src={mediaUrl(video.thumbnailUrl)} alt="" className="w-full h-full object-cover" loading="lazy" /> : <IoFilmOutline size={28} className="text-brand-dim" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={video.status} />
          <span className="text-xs text-brand-dim">{sportLabel(video.sport)}{video.tournament ? ` · ${video.tournament}` : ''}</span>
        </div>
        <button onClick={() => onOpen(video.id)} className="block text-left text-[15px] font-semibold text-white mt-1 hover:text-brand-red truncate max-w-full">{video.title}</button>
        <p className="text-xs text-brand-dim mt-0.5">
          {[video.originalName, formatBytes(video.size), video.duration && formatDuration(video.duration), new Date(video.createdAt).toLocaleString()].filter(Boolean).join(' · ')}
        </p>
        {ACTIVE.includes(video.status) && <JobProgress p={p} />}
        {video.status === 'completed' && <p className="text-xs text-brand-muted mt-2">{p.message}{p.backend ? ` · backend: ${p.backend}` : ''}</p>}
        {video.status === 'failed' && <p className="text-xs text-[#ff8a8a] mt-2 flex gap-1.5"><IoAlertCircle size={15} className="flex-shrink-0 mt-px" />{p.error}</p>}
        {video.status === 'awaiting_upload' && <p className="text-xs text-brand-muted mt-2">The file never finished uploading. Delete this entry and upload again.</p>}

        <div className="flex flex-wrap items-center gap-2 mt-3">
          {video.status === 'completed' && (
            <button onClick={() => onOpen(video.id)} className="btn-secondary !h-8 !px-3 !text-xs">Review {video.clipCount} clip{video.clipCount === 1 ? '' : 's'} <IoChevronForward size={14} /></button>
          )}
          {video.status === 'failed' && <button onClick={() => onRetry(video.id)} className="btn-primary !h-8 !px-3 !text-xs"><IoRefresh size={14} /> Retry</button>}
          {!ACTIVE.includes(video.status) && (!confirm ? (
            <button onClick={() => setConfirm(true)} className="btn-ghost !h-8 !text-xs text-red-400 hover:text-red-300"><IoTrashOutline size={14} /> Delete original</button>
          ) : (
            <span className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-brand-muted">{video.clipCount ? `Also deletes its ${video.clipCount} clip(s), published ones included.` : 'Delete the original file permanently?'}</span>
              <button onClick={() => onDelete(video.id, video.clipCount > 0)} className="btn !h-8 px-3 bg-brand-red2 hover:bg-brand-red text-white text-xs">Delete</button>
              <button onClick={() => setConfirm(false)} className="btn-ghost !h-8 !text-xs">Cancel</button>
            </span>
          ))}
        </div>
      </div>
    </li>
  );
}

function VideoDetail({ id, onBack, refreshList }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const load = useCallback(() => adminVideo(id).then(setData).catch((e) => setError(apiError(e))), [id]);
  useEffect(() => { load(); }, [load]);
  // Keep following the job while it runs.
  useEffect(() => {
    if (!data || !ACTIVE.includes(data.video.status)) return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [data, load]);

  if (error) return <EmptyState tone="error" icon={IoAlertCircle} title="Couldn't load this video">{error}</EmptyState>;
  if (!data) return <div className="h-64 rounded-2xl shimmer" />;
  const { video, clips } = data;
  const published = clips.filter((c) => c.published).length;
  const updateClip = (c) => { setData((d) => ({ ...d, clips: d.clips.map((x) => (x.id === c.id ? c : x)) })); refreshList(); };
  const removeClip = (cid) => { setData((d) => ({ ...d, clips: d.clips.filter((x) => x.id !== cid) })); refreshList(); };
  const togglePublished = async () => {
    setPublishing(true);
    setError('');
    try {
      const updated = await updateVideo(video.id, { published: !video.published });
      setData((d) => ({ ...d, video: updated }));
      refreshList();
    } catch (e) { setError(apiError(e)); }
    finally { setPublishing(false); }
  };

  return (
    <div>
      <button onClick={onBack} className="btn-ghost !px-2 -ml-2 mb-4"><IoArrowBack size={18} /> All videos</button>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-5 mb-8">
        {video.previewUrl
          ? <video src={mediaUrl(video.previewUrl)} poster={mediaUrl(video.thumbnailUrl) || undefined} controls preload="metadata" className="w-full aspect-video rounded-2xl bg-black" />
          : <div className="aspect-video rounded-2xl bg-brand-bg2 flex items-center justify-center text-brand-dim">No file uploaded</div>}
        <div className="card p-5">
          <StatusPill status={video.status} />
          {video.previewUrl && <button type="button" disabled={publishing} onClick={togglePublished} className={video.published ? 'btn-secondary mt-3' : 'btn-primary mt-3'}>
            {publishing ? 'Saving…' : video.published ? 'Unpublish replay' : 'Publish full replay'}
          </button>}
          {video.published && <a href={`/recordings/${video.id}`} className="block mt-2 text-sm text-brand-gold hover:underline">View public replay</a>}
          <h2 className="text-lg font-bold text-white mt-2">{video.title}</h2>
          <p className="text-sm text-brand-muted">{sportLabel(video.sport)}{video.tournament ? ` · ${video.tournament}` : ''}{video.matchTitle ? ` · ${video.matchTitle}` : ''}</p>
          <dl className="mt-4 space-y-1.5 text-xs">
            {[
              ['Original', video.originalName], ['Size', formatBytes(video.size)], ['Duration', formatDuration(video.duration)],
              ['Analysis backend', video.processing.backend], ['Moments found', video.processing.eventsFound], ['Attempts', video.processing.attempts],
            ].filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-brand-dim">{k}</dt><dd className="text-brand-muted text-right truncate">{v}</dd></div>
            ))}
          </dl>
          {ACTIVE.includes(video.status) && <JobProgress p={video.processing} />}
          {video.status === 'failed' && <p className="text-xs text-[#ff8a8a] mt-3">{video.processing.error}</p>}
          <p className="text-[11px] text-brand-dim mt-4">The original is kept until you delete it.</p>
        </div>
      </div>

      {video.processing.backend === 'simulated' && clips.length > 0 && (
        <p className="mb-5 text-sm text-brand-gold bg-brand-gold/10 border border-brand-gold/20 rounded-xl px-4 py-3 flex gap-2">
          <IoAlertCircle size={18} className="flex-shrink-0 mt-px" />
          These clips came from the pipeline's <b className="mx-1">simulated</b> backend, which picks moments at evenly spaced times rather than detecting them, and its labels (“goal”, “shot”) are placeholders. Watch each clip and retitle it before publishing.
        </p>
      )}

      <div className="flex items-end justify-between mb-4">
        <h3 className="section-title !mb-0">Generated clips</h3>
        <span className="text-sm text-brand-muted">{published} of {clips.length} published</span>
      </div>
      {clips.length ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {clips.map((c) => <ClipEditor key={c.id} clip={c} onChange={updateClip} onDeleted={removeClip} />)}
        </div>
      ) : (
        <EmptyState compact icon={IoFilmOutline} title={ACTIVE.includes(video.status) ? 'Clips appear here when processing finishes' : 'No clips for this video'}>
          {video.status === 'completed' ? video.processing.message : null}
        </EmptyState>
      )}
    </div>
  );
}

export default function Admin() {
  const [status, setStatus] = useState(null);
  const [videos, setVideos] = useState(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [tab, setTab] = useState('overview');
  const [clipFilter, setClipFilter] = useState('all');

  const load = useCallback(async () => {
    try {
      const [s, v] = await Promise.all([adminStatus(), adminVideos()]);
      setStatus(s);
      setVideos(v);
      setError('');
    } catch (e) {
      setError(apiError(e, 'Could not load the admin dashboard.'));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Poll only while something is in flight.
  const busy = videos?.some((v) => ACTIVE.includes(v.status));
  useEffect(() => {
    if (!busy) return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [busy, load]);

  const act = async (fn) => {
    try { await fn(); } catch (e) { setError(apiError(e)); }
    load();
  };

  const videoList = !videos ? (
    <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-2xl shimmer" />)}</div>
  ) : videos.length === 0 ? (
    <EmptyState compact icon={IoFilmOutline} title="No videos yet">Upload a full match and the AI pipeline will cut it into clips for you to review.</EmptyState>
  ) : (
    <ul className="space-y-3">
      {videos.map((v) => (
        <VideoRow key={v.id} video={v} onOpen={setOpenId}
          onRetry={(id) => act(() => retryVideo(id))}
          onDelete={(id, withClips) => act(() => deleteVideo(id, withClips))} />
      ))}
    </ul>
  );
  const jobs = videos?.filter((v) => ACTIVE.includes(v.status) || v.status === 'failed') || [];

  return (
    <div className="pb-6">
      <header className="relative overflow-hidden border-b border-brand-line mb-6 stage">
        <div className="absolute inset-0 speed-lines opacity-60" aria-hidden="true" />
        <div className="relative page-x pt-10 pb-6 flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-0">
            <p className="eyebrow flex items-center gap-1.5"><MdOutlineAdminPanelSettings size={16} /> Admin</p>
            <h1 className="page-title mt-1">Control room</h1>
            <p className="text-sm text-brand-muted mt-1">Upload match videos, review AI-generated clips, publish highlights.</p>
          </div>
          <button onClick={load} className="btn-secondary !h-10"><IoRefresh size={16} /> Refresh</button>
        </div>
        {!openId && (
          <nav className="relative page-x flex gap-6 overflow-x-auto no-scrollbar" role="tablist" aria-label="Admin sections">
            {TABS.map((t) => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                className={`relative pb-3 font-display italic font-bold uppercase tracking-[0.06em] text-[17px] whitespace-nowrap transition-colors ${tab === t.key ? 'text-white' : 'text-brand-dim hover:text-white'}`}>
                {t.label}
                {t.key === 'videos' && jobs.length > 0 && <span className="ml-2 align-middle badge bg-brand-gold text-black not-italic">{jobs.length}</span>}
                {tab === t.key && <span className="absolute left-0 right-0 bottom-0 h-[3px] bg-brand-red -skew-x-12" />}
              </button>
            ))}
          </nav>
        )}
      </header>

      <div className="page-x">
        {error && <p role="alert" className="mb-5 text-sm text-white bg-brand-red2/30 border border-brand-red/40 px-4 py-3 rounded-xl flex gap-2"><IoAlertCircle size={18} className="flex-shrink-0" />{error}</p>}
        {status && !status.pipeline.reachable && (
          <p className="mb-6 text-sm text-brand-gold bg-brand-gold/10 border border-brand-gold/20 rounded-xl px-4 py-3">
            The AI pipeline isn't reachable. Uploads are kept and wait in the queue; start the pipeline (see README) and retry any failed jobs.
          </p>
        )}

        {openId ? (
          <VideoDetail id={openId} onBack={() => { setOpenId(null); load(); }} refreshList={load} />
        ) : tab === 'overview' ? (
          <>
            {status && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
                <Stat icon={IoServerOutline} label="AI pipeline" value={status.pipeline.reachable ? 'Online' : 'Offline'} tone={status.pipeline.reachable ? 'text-white' : 'text-brand-red'} />
                <Stat icon={IoCloudUploadOutline} label="Processing / queued" value={(status.videos.queued || 0) + (status.videos.processing || 0)} />
                <Stat icon={IoEyeOutline} label="Published clips" value={status.clips.published} promo />
                <Stat icon={IoFlash} label="Unpublished clips" value={status.clips.draft} />
              </div>
            )}
            <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-6 items-start">
              <UploadPanel limits={status?.upload} onUploaded={load} />
              <section aria-labelledby="recent-title">
                <div className="flex items-end justify-between mb-3">
                  <h2 id="recent-title" className="section-title !mb-0">Recent uploads</h2>
                  {videos?.length > 3 && <button onClick={() => setTab('videos')} className="text-sm font-semibold text-brand-red hover:text-[#FF1F2C]">All videos ›</button>}
                </div>
                {videos ? (
                  videos.length ? (
                    <ul className="space-y-3">
                      {videos.slice(0, 3).map((v) => (
                        <VideoRow key={v.id} video={v} onOpen={setOpenId}
                          onRetry={(id) => act(() => retryVideo(id))}
                          onDelete={(id, withClips) => act(() => deleteVideo(id, withClips))} />
                      ))}
                    </ul>
                  ) : videoList
                ) : videoList}
              </section>
            </div>
          </>
        ) : tab === 'videos' ? (
          <section aria-label="Videos and processing jobs">
            {jobs.length > 0 && (
              <div className="mb-8">
                <h2 className="section-title">Processing jobs</h2>
                <ul className="space-y-3">
                  {jobs.map((v) => (
                    <VideoRow key={v.id} video={v} onOpen={setOpenId}
                      onRetry={(id) => act(() => retryVideo(id))}
                      onDelete={(id, withClips) => act(() => deleteVideo(id, withClips))} />
                  ))}
                </ul>
              </div>
            )}
            <h2 className="section-title">Original videos</h2>
            {videoList}
          </section>
        ) : (
          <section aria-label="Generated clips">
            <div className="flex gap-2 mb-5" role="group" aria-label="Filter clips">
              {CLIP_FILTERS.map(([key, label]) => (
                <button key={key} onClick={() => setClipFilter(key)} aria-pressed={clipFilter === key} className={`chip ${clipFilter === key ? 'chip-on' : 'chip-off'}`}>{label}</button>
              ))}
            </div>
            <ClipsPanel key={clipFilter} filter={clipFilter} onChanged={load} />
          </section>
        )}
      </div>
    </div>
  );
}
