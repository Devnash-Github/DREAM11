/** Consistent empty / error state: icon, title, one line of explanation, optional action. */
export default function EmptyState({ icon: Icon, title, children, action, compact = false, tone = 'default' }) {
  return (
    <div className={`card flex flex-col items-center text-center ${compact ? 'px-5 py-8' : 'px-6 py-14'}`} role={tone === 'error' ? 'alert' : undefined}>
      {Icon && (
        <span className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${tone === 'error' ? 'bg-red-500/10 text-red-400' : 'bg-brand-red/10 text-brand-red'}`}>
          <Icon size={24} />
        </span>
      )}
      <p className="text-white font-semibold">{title}</p>
      {children && <p className="text-sm text-brand-muted mt-1.5 max-w-md">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
