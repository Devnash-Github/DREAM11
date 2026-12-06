import { CATEGORY_ART, SPORT_BY_KEY, sportTint } from '../../constants/sports';
import { useState } from 'react';

/**
 * Cinematic backdrop for a sport. With `image` (a real frame, e.g. a published highlight's thumbnail)
 * it grades the photo black-to-crimson; without one it draws original artwork: a black stage, a red
 * light source, speed lines and the sport's glyph lit from behind. Fills its positioned parent.
 */
export default function SportArt({ sport, image, intensity = 1, glyph = true, className = '' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const source = image || CATEGORY_ART[sport];
  const showImage = Boolean(source && failedUrl !== source);
  const Icon = SPORT_BY_KEY[sport]?.Icon;
  const light = sportTint(sport);
  return (
    <div className={`absolute inset-0 overflow-hidden bg-brand-bg ${className}`} aria-hidden="true">
      {showImage ? (
        <>
          <img src={source} alt="" onError={() => setFailedUrl(source)} className="absolute inset-0 w-full h-full object-cover" loading="eager" decoding="async" />
          {/* colour grade: crush blacks, push reds */}
          <div className="absolute inset-0 mix-blend-multiply" style={{ background: 'linear-gradient(135deg, #2a0000 0%, #7a0008 45%, #1a0000 100%)', opacity: 0.55 * intensity }} />
        </>
      ) : (
        <>
          <div className="absolute inset-0" style={{
            background: `radial-gradient(60% 75% at 72% 40%, ${light}${intensity > 0.7 ? '66' : '40'} 0%, #45000055 40%, transparent 70%), linear-gradient(160deg, #141414 0%, #080808 70%)`,
          }} />
          <div className="absolute inset-0 speed-lines opacity-70" />
          {glyph && Icon && (
            <Icon
              className="absolute right-[-6%] top-1/2 -translate-y-1/2 h-[118%] w-auto text-white/[0.07]"
              style={{ filter: `drop-shadow(0 0 28px ${light}aa)` }}
            />
          )}
          {/* diagonal slash of light */}
          <div className="absolute -inset-y-10 right-[28%] w-24 -skew-x-[18deg] opacity-40" style={{ background: `linear-gradient(180deg, transparent, ${light}55, transparent)` }} />
        </>
      )}
    </div>
  );
}
