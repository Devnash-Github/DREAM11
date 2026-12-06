import { useState } from 'react';
import { IoEyeOutline, IoEyeOffOutline, IoTrashOutline, IoAlertCircle } from 'react-icons/io5';
import { mediaUrl, updateClip, deleteClip } from '../../api/highlights';
import { apiError } from '../../api/client';
import { SPORTS } from '../../constants/sports';
import { formatDuration } from '../../utils/format';

const fields = (c) => ({ title: c.title, description: c.description, sport: c.sport, tournament: c.tournament, matchTitle: c.matchTitle });

/** One generated clip: private preview, metadata editing, publish/unpublish, delete. */
export default function ClipEditor({ clip, onChange, onDeleted }) {
  const [form, setForm] = useState(() => fields(clip));
  const [busy, setBusy] = useState(null); // 'save' | 'publish' | 'delete'
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(fields(clip));

  const run = async (kind, fn) => {
    setBusy(kind);
    setError('');
    try { await fn(); } catch (err) { setError(apiError(err)); } finally { setBusy(null); }
  };
  const save = () => run('save', async () => onChange(await updateClip(clip.id, { ...form, title: form.title.trim() })));
  const togglePublish = () => run('publish', async () => {
    // Publishing also saves unsaved edits, so what goes public is what the admin sees.
    onChange(await updateClip(clip.id, { ...(dirty ? { ...form, title: form.title.trim() } : {}), published: !clip.published }));
  });
  const remove = () => run('delete', async () => { await deleteClip(clip.id); onDeleted(clip.id); });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <article className={`card overflow-hidden flex flex-col ${clip.published ? 'border-brand-red/40' : ''}`}>
      <div className="relative bg-black">
        <video src={mediaUrl(clip.videoUrl)} poster={mediaUrl(clip.thumbnailUrl) || undefined} controls preload="none" playsInline className="w-full aspect-video" />
        <span className={`absolute top-2 left-2 text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded ${clip.published ? 'bg-brand-red text-brand-on' : 'bg-black/70 text-white'}`}>
          {clip.published ? 'Published' : 'Draft'}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        <p className="text-[11px] text-brand-dim">
          {clip.imported ? 'Folder highlight' : 'Pipeline label:'} <span className="text-brand-muted">{clip.imported ? 'Original file linked' : clip.pipeline.eventType || 'n/a'}</span>
          {clip.pipeline.eventTime !== null && <> at <span className="text-brand-muted tabular-nums">{formatDuration(clip.pipeline.eventTime)}</span></>}
          {clip.duration && <> · {formatDuration(clip.duration)} long</>}
        </p>
        {clip.playable === false && (
          <p className="text-xs text-brand-gold flex gap-1.5"><IoAlertCircle size={15} className="flex-shrink-0 mt-px" />Codec “{clip.videoCodec}” may not play in all browsers.</p>
        )}

        <label className="block">
          <span className="sr-only">Title</span>
          <input value={form.title} onChange={set('title')} maxLength={140} className="input !py-2 font-semibold" placeholder="Clip title" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <select value={form.sport} onChange={set('sport')} className="input !py-2" aria-label="Sport">
            {SPORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <input value={form.tournament} onChange={set('tournament')} maxLength={120} className="input !py-2" placeholder="Tournament" aria-label="Tournament" />
        </div>
        <input value={form.matchTitle} onChange={set('matchTitle')} maxLength={140} className="input !py-2" placeholder="Match" aria-label="Match" />
        <textarea value={form.description} onChange={set('description')} maxLength={2000} rows={2} className="input !py-2 resize-y" placeholder="Description" aria-label="Description" />

        {error && <p role="alert" className="text-xs text-red-300">{error}</p>}

        <div className="mt-auto pt-1 flex flex-wrap gap-2">
          <button onClick={togglePublish} disabled={busy !== null || !form.title.trim()} className={clip.published ? 'btn-secondary !h-9' : 'btn-primary !h-9'}>
            {clip.published ? <><IoEyeOffOutline size={16} /> Unpublish</> : <><IoEyeOutline size={16} /> {dirty ? 'Save & publish' : 'Publish'}</>}
          </button>
          {dirty && <button onClick={save} disabled={busy !== null || !form.title.trim()} className="btn-secondary !h-9">{busy === 'save' ? 'Saving…' : 'Save'}</button>}
          {clip.imported ? null : !confirmDelete ? (
            <button onClick={() => setConfirmDelete(true)} className="btn-ghost !h-9 ml-auto text-red-400 hover:text-red-300" aria-label="Delete clip"><IoTrashOutline size={16} /></button>
          ) : (
            <span className="ml-auto flex gap-1.5">
              <button onClick={remove} disabled={busy !== null} className="btn !h-9 px-3 bg-brand-red2 hover:bg-brand-red text-white">{busy === 'delete' ? 'Deleting…' : 'Delete clip'}</button>
              <button onClick={() => setConfirmDelete(false)} className="btn-ghost !h-9">Keep</button>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
