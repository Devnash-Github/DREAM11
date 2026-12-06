import { LogoMark } from './Logo';

/** Full-page loading state */
export function PageLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-brand-bg" role="status" aria-label="Loading">
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <LogoMark size={44} />
          <span className="absolute -inset-2 rounded-2xl border-2 border-brand-red/20 border-t-brand-red animate-spin" />
        </div>
        <span className="text-brand-dim text-xs font-medium tracking-wide">Loading</span>
      </div>
    </div>
  );
}

/** Card skeleton for content rows */
export function CardSkeleton({ count = 6, wide = false, tall = false }) {
  const size = tall ? 'w-40 sm:w-48 aspect-[3/4]' : wide ? 'w-64 sm:w-72 aspect-video' : 'w-36 sm:w-44 md:w-52 aspect-[2/3]';
  return (
    <div className="flex gap-3 overflow-hidden" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`flex-shrink-0 shimmer rounded-xl ${size}`} />
      ))}
    </div>
  );
}

/** Hero skeleton */
export function HeroSkeleton() {
  return (
    <div className="relative w-full h-[420px] sm:h-[480px] rounded-2xl shimmer" aria-hidden="true">
      <div className="absolute bottom-10 left-8 space-y-3">
        <div className="w-40 h-5 rounded bg-white/5" />
        <div className="w-80 max-w-[70vw] h-9 rounded bg-white/5" />
        <div className="w-64 max-w-[60vw] h-4 rounded bg-white/5" />
        <div className="flex gap-3 pt-3">
          <div className="w-36 h-11 rounded-xl bg-white/5" />
          <div className="w-32 h-11 rounded-xl bg-white/5" />
        </div>
      </div>
    </div>
  );
}

/** Row with title skeleton */
export function RowSkeleton() {
  return (
    <div className="page-x mb-10">
      <div className="w-40 h-6 shimmer rounded mb-4" />
      <CardSkeleton />
    </div>
  );
}
