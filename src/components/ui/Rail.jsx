import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoChevronBack, IoChevronForward } from 'react-icons/io5';

/**
 * Titled horizontal row with native scroll-snap (touch-friendly, no JS carousel) and arrow buttons
 * on pointer devices. Children are the cards; give each a fixed width via `itemClass`.
 */
export default function Rail({ title, subtitle, action, children, itemClass = 'w-72', className = '' }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, children]);

  const page = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });

  return (
    <section className={`mb-10 ${className}`}>
      {(title || action) && (
        <div className="page-x flex items-end justify-between gap-4 mb-3">
          <div className="min-w-0">
            {title && <h2 className="section-title !mb-0">{title}</h2>}
            {subtitle && <p className="text-sm text-brand-dim mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {action?.to && <Link to={action.to} className="text-sm font-semibold text-brand-red hover:text-[#FF1F2C]">{action.label}</Link>}
            <div className="hidden md:flex gap-1.5">
              {[[-1, IoChevronBack, edges.start, 'Scroll left'], [1, IoChevronForward, edges.end, 'Scroll right']].map(([dir, Icon, off, label]) => (
                <button key={dir} onClick={() => page(dir)} disabled={off} aria-label={label}
                  className="w-8 h-8 rounded-full border border-brand-line text-brand-muted hover:text-white hover:border-white/25 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center transition-colors">
                  <Icon size={16} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div
        ref={ref}
        onScroll={measure}
        className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 sm:scroll-px-6 lg:scroll-px-10 page-x pb-1"
      >
        {Array.isArray(children)
          ? children.map((child, i) => <div key={child?.key ?? i} className={`snap-start flex-shrink-0 ${itemClass}`}>{child}</div>)
          : <div className={`snap-start flex-shrink-0 ${itemClass}`}>{children}</div>}
      </div>
    </section>
  );
}
