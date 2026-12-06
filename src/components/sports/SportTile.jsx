import { Link } from 'react-router-dom';
import { IoChevronForward } from 'react-icons/io5';
import SportArt from './SportArt';

/**
 * Sport category card. Uses a real frame from a published highlight of that sport when one exists,
 * otherwise original stage-lit artwork. No league or team branding.
 */
export default function SportTile({ sport, to, meta, image }) {
  return (
    <Link
      to={to}
      className="group relative block aspect-[4/5] sm:aspect-[3/4] rounded-2xl overflow-hidden border border-brand-line hover:border-brand-red/60 transition-colors"
    >
      <SportArt sport={sport.key} image={image} className="transition-transform duration-500 group-hover:scale-[1.04]" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
      <span className="absolute left-0 right-0 bottom-0 p-4">
        <span className="block headline text-[28px] sm:text-[32px] text-white">{sport.label}</span>
        <span className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-xs text-brand-muted truncate">{meta || 'Fixtures & highlights'}</span>
          <span className="w-7 h-7 rounded-full bg-brand-red text-white flex items-center justify-center flex-shrink-0 transition-transform group-hover:translate-x-0.5"><IoChevronForward size={15} /></span>
        </span>
      </span>
    </Link>
  );
}
