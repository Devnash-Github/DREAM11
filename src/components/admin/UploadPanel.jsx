import { useEffect, useRef, useState } from 'react';
import { IoCloudUploadOutline, IoClose, IoCheckmarkCircle } from 'react-icons/io5';
import { uploadVideo } from '../../api/highlights';
import { apiError } from '../../api/client';
import { SPORTS } from '../../constants/sports';
import { formatBytes } from '../../utils/format';

// Browsers often report an empty type for .mkv (and sometimes .mov), so fall back to the extension.
const EXT_TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska' };
const detectType = (file) => file.type || EXT_TYPES[file.name.split('.').pop()?.toLowerCase()] || '';

const EMPTY = { title: '', sport: 'cricket', tournament: '', matchTitle: '', homeTeam: '', awayTeam: '', eventDate: '', description: '' };

/** Admin upload: drag & drop / picker, local preview, metadata, validation, real byte progress. */
export default function UploadPanel({ limits, onUploaded }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [meta, setMeta] = useState(EMPTY);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(null); // null = idle, 0..1 while uploading
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const abortRef = useRef(null);
  const inputRef = useRef(null);
  const allowed = limits?.types || Object.values(EXT_TYPES);
  const maxBytes = limits?.maxBytes || 2 * 1024 ** 3;
  const uploading = progress !== null;

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const pick = (f) => {
    setError('');
    setDone(null);
    if (!f) return;
    const type = detectType(f);
    if (!allowed.includes(type)) { setError('Unsupported file. Upload an MP4, MOV, WebM or MKV video.'); return; }
    if (f.size > maxBytes) { setError(`That file is ${formatBytes(f.size)}; the limit is ${formatBytes(maxBytes)}.`); return; }
    if (f.size === 0) { setError('That file is empty.'); return; }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    if (!meta.title) setMeta((m) => ({ ...m, title: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 140) }));
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setMeta(EMPTY);
    setProgress(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file || uploading) return;
    if (!meta.title.trim()) { setError('Give the video a title.'); return; }
    setError('');
    setProgress(0);
    abortRef.current = new AbortController();
    try {
      const video = await uploadVideo(file, { ...meta, ...(meta.eventDate ? {} : { eventDate: undefined }) }, { mimeType: detectType(file), onProgress: setProgress, signal: abortRef.current.signal });
      setDone(video);
      reset();
      onUploaded?.(video);
    } catch (err) {
      setProgress(null);
      setError(err?.code === 'ERR_CANCELED' ? 'Upload cancelled.' : apiError(err, 'Upload failed. Please try again.'));
    }
  };

  const set = (k) => (e) => setMeta((m) => ({ ...m, [k]: e.target.value }));

  return (
    <form onSubmit={submit} className="card p-5 sm:p-6" aria-labelledby="upload-title">
      <h2 id="upload-title" className="section-title !mb-1">Upload a match video</h2>
      <p className="text-sm text-brand-muted mt-0.5 mb-5">The AI pipeline cuts it into clips. Nothing is public until you publish a clip.</p>

      {!file ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          className={`rounded-2xl border-2 border-dashed px-6 py-10 text-center cursor-pointer transition-colors ${
            dragging ? 'border-brand-red bg-brand-red/5' : 'border-brand-line hover:border-white/25'
          }`}
        >
          <IoCloudUploadOutline size={36} className="mx-auto text-brand-red mb-3" />
          <p className="text-white font-semibold">Drag a video here, or click to choose</p>
          <p className="text-xs text-brand-dim mt-1">MP4, MOV, WebM or MKV · up to {formatBytes(maxBytes)} · H.264 MP4 plays best in browsers</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-[220px_1fr] gap-4 items-start">
          <video src={preview} controls muted preload="metadata" className="w-full aspect-video rounded-xl bg-black" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{file.name}</p>
            <p className="text-xs text-brand-dim">{formatBytes(file.size)} · {detectType(file)}</p>
            {!uploading && <button type="button" onClick={reset} className="btn-ghost !px-0 mt-1"><IoClose size={16} /> Choose a different file</button>}
          </div>
        </div>
      )}
      <input ref={inputRef} type="file" accept={[...allowed, '.mkv', '.mov'].join(',')} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />

      <div className="grid sm:grid-cols-2 gap-4 mt-5">
        <label className="sm:col-span-2 block">
          <span className="block text-xs font-medium text-brand-muted mb-1.5">Video title *</span>
          <input value={meta.title} onChange={set('title')} maxLength={140} required className="input" placeholder="e.g. Final — Team A vs Team B, full match" />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-brand-muted mb-1.5">Sport *</span>
          <select value={meta.sport} onChange={set('sport')} className="input">
            {SPORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-brand-muted mb-1.5">Tournament</span>
          <input value={meta.tournament} onChange={set('tournament')} maxLength={120} className="input" placeholder="e.g. Premier League" />
        </label>
        <label className="sm:col-span-2 block">
          <span className="block text-xs font-medium text-brand-muted mb-1.5">Match</span>
          <input value={meta.matchTitle} onChange={set('matchTitle')} maxLength={140} className="input" placeholder="e.g. Team A vs Team B" />
        </label>
        <label className="sm:col-span-2 block">
          <span className="block text-xs font-medium text-brand-muted mb-1.5">Description</span>
          <textarea value={meta.description} onChange={set('description')} maxLength={2000} rows={3} className="input resize-y" placeholder="Optional. Clips inherit this description." />
        </label>
        <label className="block"><span className="block text-xs font-medium text-brand-muted mb-1.5">Home team (optional)</span><input value={meta.homeTeam} onChange={set('homeTeam')} maxLength={100} className="input" /></label>
        <label className="block"><span className="block text-xs font-medium text-brand-muted mb-1.5">Away team (optional)</span><input value={meta.awayTeam} onChange={set('awayTeam')} maxLength={100} className="input" /></label>
        <label className="block"><span className="block text-xs font-medium text-brand-muted mb-1.5">Event date (optional)</span><input type="date" value={meta.eventDate} onChange={set('eventDate')} className="input" /></label>
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-red-300 bg-red-500/10 border border-red-500/20 px-3 py-2.5 rounded-xl">{error}</p>}
      {done && (
        <p role="status" className="mt-4 text-sm text-white bg-white/[0.06] border border-white/15 px-3 py-2.5 rounded-xl flex items-center gap-2">
          <IoCheckmarkCircle size={18} className="text-brand-gold flex-shrink-0" /> “{done.title}” uploaded and queued for processing.
        </p>
      )}

      {uploading && (
        <div className="mt-5" aria-live="polite">
          <div className="flex justify-between text-xs text-brand-muted mb-1.5">
            <span>{progress < 1 ? 'Uploading…' : 'Finishing up (checking the file)…'}</span>
            <span className="tabular-nums">{Math.round(progress * 100)}%</span>
          </div>
          <div className="h-2 rounded-full bg-brand-bg overflow-hidden" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-brand-red transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      )}

      <div className="mt-5 flex gap-3">
        <button type="submit" disabled={!file || uploading} className="btn-primary"><IoCloudUploadOutline size={18} /> {uploading ? 'Uploading…' : 'Upload & process'}</button>
        {uploading && progress < 1 && <button type="button" className="btn-secondary" onClick={() => abortRef.current?.abort()}>Cancel</button>}
      </div>
    </form>
  );
}
