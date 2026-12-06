import { useState } from 'react';
import { IoPlay, IoFlash } from 'react-icons/io5';
import { mediaUrl } from '../../api/highlights';
import { sportLabel } from '../../constants/sports';
import { formatDuration } from '../../utils/format';
import SportArt from '../sports/SportArt';

export default function HighlightCard({ clip, onOpen, featured = false }) {
  const [frameReady, setFrameReady] = useState(false);
  const [measuredDuration, setMeasuredDuration] = useState(null);
  const thumb = mediaUrl(clip.thumbnailUrl);
  const duration = formatDuration(clip.duration || measuredDuration);
  return (
    <button type="button" onClick={() => onOpen(clip)} className="group block w-full text-left"
      aria-label={`Play highlight: ${clip.title}`}>
      <div className={`relative ${featured ? 'aspect-video min-h-[260px] sm:min-h-[360px]' : 'aspect-[3/4]'} rounded-xl overflow-hidden border border-brand-line group-hover:border-brand-red/70 transition-colors bg-brand-card`}>
        <SportArt sport={clip.sport} image={thumb} intensity={0.8} />
        {!thumb && <video src={`${mediaUrl(clip.videoUrl)}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true"
          onLoadedMetadata={(e) => { setMeasuredDuration(e.currentTarget.duration); e.currentTarget.currentTime = Math.min(0.1, e.currentTarget.duration || 0); }}
          onLoadedData={() => setFrameReady(true)}
          className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity ${frameReady ? 'opacity-100' : 'opacity-0'}`} />}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-brand-red/35 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        <span className="absolute top-2.5 left-2.5 badge bg-brand-red text-white"><IoFlash size={11} /> {sportLabel(clip.sport)}</span>
        {duration && <span className="absolute top-2.5 right-2.5 text-[11px] font-bold tabular-nums bg-black/70 text-white px-1.5 py-0.5 rounded">{duration}</span>}
        <span className={`absolute inset-0 m-auto w-12 h-12 rounded-full bg-brand-red text-white flex items-center justify-center shadow-red-glow scale-90 group-hover:scale-100 transition-all ${featured ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
          <IoPlay size={22} className="ml-0.5" />
        </span>
        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
          <p className="text-[10.5px] font-bold text-white/75 uppercase tracking-[0.08em] truncate">
            {sportLabel(clip.sport)}{clip.tournament ? ` · ${clip.tournament}` : ''}
          </p>
          <p className={`font-display italic font-extrabold uppercase ${featured ? 'text-3xl sm:text-5xl' : 'text-[19px]'} leading-[1.02] text-white line-clamp-2 mt-1`}>{clip.title}</p>
          {featured && clip.description && <p className="text-sm text-white/75 mt-2 line-clamp-2 max-w-xl">{clip.description}</p>}
        </div>
      </div>
    </button>
  );
}
