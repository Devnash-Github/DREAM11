/** The signed-in user's picture: their Google photo, or a green monogram with their initial. */
export default function UserAvatar({ user, size = 28, ring = false, className = '' }) {
  const box = { width: size, height: size };
  const ringClass = ring ? 'ring-2 ring-brand-red ring-offset-2 ring-offset-brand-bg' : '';
  if (user?.avatar) {
    return <img src={user.avatar} alt="" referrerPolicy="no-referrer" style={box} className={`rounded-full object-cover flex-shrink-0 ${ringClass} ${className}`} />;
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...box, fontSize: Math.round(size * 0.44) }}
      className={`rounded-full inline-flex items-center justify-center font-bold bg-brand-red text-brand-on flex-shrink-0 select-none ${ringClass} ${className}`}
    >
      {user?.name?.[0]?.toUpperCase() || '?'}
    </span>
  );
}
