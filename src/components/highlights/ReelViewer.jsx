import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  IoClose, IoPlay, IoPause, IoVolumeMute, IoVolumeHigh, IoExpand, IoContract, IoChevronUp, IoChevronDown, IoFlash, IoBookmarkOutline, IoBookmark,
} from 'react-icons/io5';
import { mediaUrl } from '../../api/highlights';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { sportLabel } from '../../constants/sports';
import { formatDuration } from '../../utils/format';

/**
 * Full-screen vertical highlights player (reels-style).
 * Only the active slide gets a <video> element, so exactly one clip downloads/plays at a time;
 * the others show their poster. Snap-scrolling (touch/wheel), arrow keys and the side buttons all
 * move between clips; nearing the end asks the parent for the next page.
 */
export default function ReelViewer({ clips, startIndex = 0, hasMore, loadingMore, onLoadMore, onClose, onActiveChange }) {
  const rootRef = useRef(null);
  const scrollerRef = useRef(null);
  const slideRefs = useRef([]);
  const videoRef = useRef(null);
  const [active, setActive] = useState(startIndex);
  const [muted, setMuted] = useState(true); // browsers only allow autoplay when muted; one tap unmutes
  const [volume, setVolume] = useState(1);
  const [paused, setPaused] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState({ current: 0, total: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [savedIds, setSavedIds] = useState([]);
  const { user, requireAuth } = useApp();
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    api.get('/sports-list').then(({ data }) => { if (active) setSavedIds(data.items.filter((item) => item.kind === 'highlight').map((item) => item.id)); })
      .catch(() => {});
    return () => { active = false; };
  }, [user]);
  const toggleSave = (clip) => requireAuth(async () => {
    const saved = savedIds.includes(clip.id);
    try {
      if (saved) await api.delete(`/sports-list/highlight/${clip.id}`);
      else await api.post('/sports-list', { kind: 'highlight', id: clip.id });
      setSavedIds((ids) => saved ? ids.filter((id) => id !== clip.id) : [...ids, clip.id]);
    } catch { /* Keep the previous save state on failure. */ }
  });

  // Jump to the clip that was opened, before the first paint (mount only: later URL updates come from scrolling).
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = startIndex * el.clientHeight;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Lock page scroll underneath.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Latest props for the observer callback (which outlives renders).
  const latest = useRef({});
  useEffect(() => { latest.current = { clips, hasMore, loadingMore, onLoadMore, onActiveChange }; });
  const activeRef = useRef(startIndex);

  // The slide that is mostly on screen is the active one; switching resets playback state.
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting || e.intersectionRatio < 0.6) return;
        const i = Number(e.target.dataset.index);
        if (i === activeRef.current) return;
        activeRef.current = i;
        setActive(i);
        setPaused(false); setBuffering(true); setFailed(false); setTime({ current: 0, total: 0 });
        const l = latest.current;
        if (l.clips[i]) l.onActiveChange?.(l.clips[i]);
        if (l.hasMore && !l.loadingMore && i >= l.clips.length - 3) l.onLoadMore?.();
      });
    }, { root: scrollerRef.current, threshold: [0.6] });
    slideRefs.current.slice(0, clips.length).forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [clips.length]);

  const go = useCallback((dir) => {
    const el = scrollerRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(clips.length - 1, active + dir));
    el.scrollTo({ top: next * el.clientHeight, behavior: 'smooth' });
  }, [active, clips.length]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {}); else v.pause();
  }, []);

  useEffect(() => { if (videoRef.current) videoRef.current.volume = volume; }, [volume, active]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea')) return;
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1); }
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'm') setMuted((m) => !m);
      else if (e.key === 'f') toggleFullscreen();
      else if (e.key === 'Escape' && !document.fullscreenElement) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, togglePlay, toggleFullscreen, onClose]);

  const current = clips[active];
  const sideBtn = 'w-11 h-11 rounded-full bg-black/50 border border-white/10 hover:bg-brand-red hover:border-brand-red backdrop-blur flex items-center justify-center text-white transition-colors disabled:opacity-30 disabled:hover:bg-black/50';

  return (
    <div ref={rootRef} className="fixed inset-0 z-[200] bg-black animate-fade-in" role="dialog" aria-modal="true" aria-label="Highlights player">
      <div ref={scrollerRef} className="h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar overscroll-contain">
        {clips.map((clip, i) => {
          const isActive = i === active;
          const poster = mediaUrl(clip.thumbnailUrl);
          return (
            <section
              key={clip.id}
              ref={(el) => { slideRefs.current[i] = el; }}
              data-index={i}
              className="relative h-[100dvh] snap-start snap-always flex items-center justify-center overflow-hidden"
              aria-label={clip.title}
            >
              {/* Blurred poster fills the letterbox around landscape clips */}
              {poster && <img src={poster} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-40" />}

              <div className="relative h-full w-full md:w-auto md:aspect-[9/16] md:max-w-[min(100vw,560px)] md:h-[calc(100dvh-2rem)] md:rounded-2xl md:overflow-hidden bg-black/60 flex items-center justify-center">
                {isActive && !failed ? (
                  <video
                    ref={videoRef}
                    key={clip.id}
                    src={mediaUrl(clip.videoUrl)}
                    poster={poster || undefined}
                    className="w-full h-full object-contain"
                    autoPlay
                    loop
                    playsInline
                    muted={muted}
                    preload="auto"
                    onClick={togglePlay}
                    onPlay={() => setPaused(false)}
                    onPause={() => setPaused(true)}
                    onWaiting={() => setBuffering(true)}
                    onPlaying={() => setBuffering(false)}
                    onCanPlay={() => setBuffering(false)}
                    onError={() => { setFailed(true); setBuffering(false); }}
                    onLoadedMetadata={(e) => setTime({ current: 0, total: e.currentTarget.duration || 0 })}
                    onTimeUpdate={(e) => setTime({ current: e.currentTarget.currentTime, total: e.currentTarget.duration || 0 })}
                  />
                ) : poster ? (
                  <img src={poster} alt="" className="w-full h-full object-contain" loading="lazy" />
                ) : (
                  <IoFlash size={48} className="text-brand-red/40" />
                )}

                {isActive && failed && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-8 bg-black/70">
                    <p className="text-white font-semibold">This clip can't be played right now</p>
                    <p className="text-sm text-brand-muted mt-1">Swipe for the next highlight.</p>
                  </div>
                )}
                {isActive && buffering && !failed && (
                  <span className="absolute w-10 h-10 rounded-full border-2 border-white/20 border-t-brand-red animate-spin pointer-events-none" aria-label="Loading" />
                )}
                {isActive && paused && !buffering && !failed && (
                  <button onClick={togglePlay} className="absolute w-16 h-16 rounded-full bg-brand-red shadow-red-glow flex items-center justify-center text-white" aria-label="Play">
                    <IoPlay size={30} className="ml-1" />
                  </button>
                )}

                {/* Info + progress */}
                <div className="absolute inset-x-0 bottom-0 pt-24 pb-[max(1rem,env(safe-area-inset-bottom))] px-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent pointer-events-none">
                  <div className="pr-14 md:pr-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-brand-red">
                      {sportLabel(clip.sport)}{clip.tournament ? ` · ${clip.tournament}` : ''}
                    </p>
                    <h2 className="headline text-white text-[28px] mt-1.5 line-clamp-2">{clip.title}</h2>
                    {(clip.matchTitle || clip.duration) && (
                      <p className="text-sm text-white/75 mt-0.5">
                        {clip.matchTitle}{clip.matchTitle && clip.duration ? ' · ' : ''}{formatDuration(clip.duration)}
                      </p>
                    )}
                    {clip.description && <p className="text-sm text-white/60 mt-1.5 line-clamp-2">{clip.description}</p>}
                  </div>
                  {isActive && time.total > 0 && (
                    <input
                      type="range"
                      min={0}
                      max={time.total}
                      step={0.1}
                      value={time.current}
                      onChange={(e) => { if (videoRef.current) videoRef.current.currentTime = Number(e.target.value); }}
                      className="pointer-events-auto mt-3 w-full h-1 accent-[#E50914] cursor-pointer"
                      aria-label="Seek"
                    />
                  )}
                </div>
              </div>
            </section>
          );
        })}
        {hasMore && (
          <div className="h-24 flex items-center justify-center text-brand-muted text-sm snap-start">
            {loadingMore ? 'Loading more highlights…' : ''}
          </div>
        )}
      </div>

      {/* Top bar */}
      <div className="absolute top-0 inset-x-0 flex items-center justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] bg-gradient-to-b from-black/60 to-transparent pointer-events-none">
        <span className="pointer-events-auto font-display italic font-bold text-sm text-white bg-black/50 border border-white/10 px-3 py-1 rounded-full tabular-nums">
          {active + 1} / {clips.length}{hasMore ? '+' : ''}
        </span>
        <button onClick={onClose} className={`${sideBtn} pointer-events-auto`} aria-label="Close player"><IoClose size={24} /></button>
      </div>

      {/* Side controls */}
      <div className="absolute right-3 bottom-28 md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:right-6 flex flex-col gap-3">
        {current && <button onClick={() => toggleSave(current)} className={sideBtn} aria-label={savedIds.includes(current.id) ? 'Remove from My List' : 'Add to My List'}>
          {savedIds.includes(current.id) ? <IoBookmark size={20} /> : <IoBookmarkOutline size={20} />}
        </button>}
        <button onClick={() => go(-1)} disabled={active === 0} className={`${sideBtn} hidden md:flex`} aria-label="Previous highlight"><IoChevronUp size={22} /></button>
        <button onClick={() => go(1)} disabled={active >= clips.length - 1} className={`${sideBtn} hidden md:flex`} aria-label="Next highlight"><IoChevronDown size={22} /></button>
        <button onClick={togglePlay} className={sideBtn} aria-label={paused ? 'Play' : 'Pause'}>{paused ? <IoPlay size={20} /> : <IoPause size={20} />}</button>
        <button onClick={() => setMuted((m) => !m)} className={sideBtn} aria-label={muted ? 'Unmute' : 'Mute'} aria-pressed={!muted}>
          {muted ? <IoVolumeMute size={20} /> : <IoVolumeHigh size={20} />}
        </button>
        <input type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume}
          onChange={(e) => { const next = Number(e.target.value); setVolume(next); setMuted(next === 0); }}
          className="w-11 accent-[#E50914] cursor-pointer" aria-label="Volume" />
        <button onClick={toggleFullscreen} className={sideBtn} aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
          {isFullscreen ? <IoContract size={19} /> : <IoExpand size={19} />}
        </button>
      </div>

      {current && <span className="sr-only" aria-live="polite">Now playing: {current.title}</span>}
    </div>
  );
}
