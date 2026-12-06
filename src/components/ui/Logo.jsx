// DREAM11 prototype brand. Original geometric artwork (not the official Dream11 logo):
// a slanted red badge with two white italic strokes ("11") and speed streaks.

export function LogoMark({ size = 32, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={`flex-shrink-0 ${className}`} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0B0B0B" />
      <path d="M9 5h17l-3 22H6z" fill="#E50914" />
      <path d="M13.2 9.5h3l-1.9 13h-3z M19.2 9.5h3l-1.9 13h-3z" fill="#fff" />
      <path d="M2.5 12.5h4.4M1.5 17h4.6M2.5 21.5h3.6" stroke="#E50914" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** "DREAM" + red slanted "11" block. Scales with font-size (pass a text-* class). */
export function Wordmark({ className = 'text-2xl' }) {
  return (
    <span className={`inline-flex items-center font-display font-black italic uppercase leading-none tracking-[0.01em] whitespace-nowrap ${className}`} aria-label="DREAM11">
      <span className="text-white" aria-hidden="true">Dream</span>
      <span aria-hidden="true" className="ml-[0.12em] inline-block bg-brand-red text-white px-[0.22em] py-[0.06em] -skew-x-12">
        <span className="inline-block skew-x-12">11</span>
      </span>
    </span>
  );
}

export default function Logo({ size = 32, textClass = 'text-2xl', className = '', showMark = false }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {showMark && <LogoMark size={size} />}
      <Wordmark className={textClass} />
    </span>
  );
}
