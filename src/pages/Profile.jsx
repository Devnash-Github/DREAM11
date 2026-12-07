import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FcGoogle } from 'react-icons/fc';
import { AiOutlineMail } from 'react-icons/ai';
import { BsPlayFill, BsShieldCheck } from 'react-icons/bs';
import { IoBookmarkOutline, IoLogOutOutline } from 'react-icons/io5';
import { MdOutlineAdminPanelSettings } from 'react-icons/md';
import { useApp } from '../context/AppContext';
import { api, apiError } from '../api/client';
import { getBackdropUrl } from '../utils/helpers';
import ContentRow from '../components/ui/ContentRow';
import UserAvatar from '../components/ui/UserAvatar';

const formatLeft = (item) => {
  const { progress_seconds: done = 0, duration_seconds: total } = item;
  const mins = (s) => Math.max(1, Math.round(s / 60));
  const fmt = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
  return total ? `${fmt(mins(Math.max(0, total - done)))} left` : `${fmt(mins(done))} watched`;
};

function ContinueCard({ item }) {
  const pct = item.duration_seconds ? Math.min(100, (item.progress_seconds / item.duration_seconds) * 100) : 8;
  return (
    <Link to={`/detail/${item.media_type}/${item.id}`} className="group block">
      <div className="relative aspect-video rounded-xl overflow-hidden bg-brand-card border border-brand-line">
        <img src={getBackdropUrl(item.backdrop_path || item.poster_path, 'sm')} alt="" loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        <BsPlayFill size={24} className="absolute bottom-3 left-3 text-white drop-shadow" />
        <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20"><div className="h-full bg-brand-red" style={{ width: `${pct}%` }} /></div>
      </div>
      <p className="text-white text-sm font-semibold mt-2.5 truncate">{item.title}</p>
      <p className="text-brand-dim text-xs">{formatLeft(item)}</p>
    </Link>
  );
}

export default function Profile() {
  const { user, updateName, logout, deleteAccount, watchlist } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [history, setHistory] = useState([]);
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linking, setLinking] = useState(false);

  useEffect(() => {
    api.get('/history').then((res) => setHistory(res.data)).catch(() => {});
  }, []);

  const dirty = name.trim() && name.trim() !== user.name;
  const first = user.name?.split(' ')[0];
  const since = user.createdAt && new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const isAdmin = user.role === 'admin';

  const save = async (e) => {
    e.preventDefault();
    if (!dirty) return;
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      await updateName(name.trim());
      setMessage({ type: 'ok', text: 'Name updated.' });
    } catch (err) {
      setMessage({ type: 'err', text: apiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (e) => {
    e.preventDefault();
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteAccount(user.hasPassword ? password : undefined);
      navigate('/');
    } catch (err) {
      setDeleteError(apiError(err));
      setDeleting(false);
    }
  };

  const canDelete = confirmText === 'DELETE' && (!user.hasPassword || password.length > 0);

  return (
    <div className="pt-6 md:pt-8 pb-6">
      {/* Header */}
      <section className="page-x mb-10">
        <div className="relative overflow-hidden rounded-2xl border border-brand-line stage p-5 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="absolute inset-0 speed-lines opacity-60" aria-hidden="true" />
          <UserAvatar user={user} size={88} className="relative ring-4 ring-brand-red/40" />
          <div className="relative flex-1 min-w-0">
            <p className="eyebrow mb-1">Your profile</p>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="headline text-4xl sm:text-5xl text-white truncate">{user.name}</h1>
              {isAdmin && <span className="badge bg-brand-gold text-black">Admin</span>}
            </div>
            <p className="text-brand-muted truncate">{user.email}</p>
            {since && <p className="text-brand-dim text-xs mt-1">Member since {since}</p>}
          </div>
          <div className="relative flex flex-wrap gap-2">
            <Link to="/watchlist" className="btn-primary"><IoBookmarkOutline size={17} /> My List</Link>
            {isAdmin && <Link to="/admin" className="btn-secondary"><MdOutlineAdminPanelSettings size={18} /> Admin</Link>}
          </div>
        </div>
      </section>

      {history.length > 0 && (
        <section className="page-x mb-10">
          <h2 className="section-title">Continue watching, {first}</h2>
          <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {history.slice(0, 8).map((item) => <ContinueCard key={`${item.media_type}-${item.id}`} item={item} />)}
          </div>
        </section>
      )}

      <ContentRow title="My List" items={watchlist} seeAllLink="/watchlist" />

      {/* Settings */}
      <section className="page-x max-w-3xl" aria-labelledby="settings">
        <h2 id="settings" className="section-title">Account settings</h2>

        <div className="card p-5 sm:p-6 mb-4">
          <div className="flex items-center gap-3 mb-5 text-sm text-brand-muted">
            {user.hasPassword ? <AiOutlineMail size={20} /> : <FcGoogle size={20} />}
            {user.hasGoogle && user.hasPassword ? 'Google and password are linked' : `Signed in with ${user.hasPassword ? 'email and password' : 'Google'}`}
          </div>
          <form onSubmit={save}>
            <label className="block text-brand-muted text-xs font-medium mb-2" htmlFor="name">Display name</label>
            <div className="flex gap-3">
              <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="input" />
              <button type="submit" disabled={saving || !dirty} className="btn-primary flex-shrink-0">{saving ? 'Saving…' : 'Save'}</button>
            </div>
            {message.text && <p className={`text-xs mt-2 ${message.type === 'ok' ? 'text-white' : 'text-[#ff6b6b]'}`} role="status">{message.text}</p>}
          </form>
          {params.get('google') === 'linked' && <p role="status" className="text-sm text-white mt-3">Google account linked successfully.</p>}
          {user.hasPassword && !user.hasGoogle && (
            <form className="mt-5 pt-5 border-t border-brand-line space-y-3" onSubmit={async (e) => {
              e.preventDefault(); setLinkError(''); setLinking(true);
              try {
                const { data } = await api.post('/auth/google/link', { password: linkPassword });
                window.location.assign(data.authorizationUrl);
              } catch (err) { setLinkError(apiError(err)); setLinking(false); }
            }}>
              <p className="text-sm text-brand-muted">Link Google to sign in either way. Confirm your password first.</p>
              <input type="password" value={linkPassword} onChange={(e) => setLinkPassword(e.target.value)}
                autoComplete="current-password" placeholder="Current password" className="input max-w-sm" required />
              {linkError && <p role="alert" className="text-red-400 text-xs">{linkError}</p>}
              <button type="submit" disabled={linking} className="btn-secondary"><FcGoogle size={18} /> {linking ? 'Connecting…' : 'Link Google'}</button>
            </form>
          )}
          <div className="flex items-start gap-3 mt-5 pt-5 border-t border-brand-line text-xs text-brand-muted">
            <BsShieldCheck className="text-brand-red mt-0.5 flex-shrink-0" size={15} />
            <p>
              {user.hasPassword
                ? 'Your password is stored as a salted hash; we never see or log it.'
                : 'You sign in with Google, so there is no password to manage on this site.'}
              {' '}Sessions use a short-lived token plus a secure refresh cookie.
            </p>
          </div>
        </div>

        <div className="card p-5 sm:p-6">
          <button onClick={async () => { await logout(); navigate('/'); }} className="btn-secondary"><IoLogOutOutline size={17} /> Log out</button>

          <div className="mt-6 pt-6 border-t border-red-500/20">
            <h3 className="text-sm font-bold text-red-400 mb-1">Delete account</h3>
            <p className="text-brand-muted text-xs mb-4">Permanently removes your account, My List and watch history. This cannot be undone.</p>
            {!confirmOpen ? (
              <button onClick={() => setConfirmOpen(true)} className="btn-danger">Delete my account</button>
            ) : (
              <form onSubmit={handleDelete} className="space-y-3 max-w-sm">
                {user.hasPassword && (
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                    placeholder="Confirm your password" autoComplete="current-password" className="input" />
                )}
                <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="Type DELETE to confirm" className="input" />
                {deleteError && <p className="text-red-400 text-xs" role="alert">{deleteError}</p>}
                <div className="flex gap-3">
                  <button type="submit" disabled={!canDelete || deleting} className="btn bg-brand-red2 hover:bg-brand-red text-white h-11 px-5">
                    {deleting ? 'Deleting…' : 'Permanently delete'}
                  </button>
                  <button type="button" className="btn-secondary"
                    onClick={() => { setConfirmOpen(false); setConfirmText(''); setPassword(''); setDeleteError(''); }}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
