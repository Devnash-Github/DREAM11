import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AiOutlineEye, AiOutlineEyeInvisible, AiOutlineMail, AiOutlineLock, AiOutlineUser } from 'react-icons/ai';
import { FcGoogle } from 'react-icons/fc';
import AuthLayout, { GoogleButton, Divider } from '../components/ui/AuthLayout';
import { useApp } from '../context/AppContext';
import { API_URL, apiError } from '../api/client';

export default function Signup() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { user, signup } = useApp();
  const navigate = useNavigate();
  const requested = useLocation().state?.from;
  const from = typeof requested === 'string' && /^\/(?![/\\])/.test(requested) ? requested : '/';

  useEffect(() => { if (user) navigate(from, { replace: true }); }, [user, navigate, from]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name || !email || !password) {
      setError('Please fill in all fields.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await signup(name, email, password);
      navigate(from);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  const field = (Icon, props, label) => (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <Icon size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-dim" />
      <input {...props} className={`input pl-10 h-12 ${props.className || ''}`} />
    </label>
  );

  return (
    <AuthLayout
      title="Create your account"
      subtitle="It's free. Save sports films and series to My List and pick up where you left off."
      footer={<>Already have an account? <Link to="/login" state={{ from }} className="text-brand-red font-semibold hover:text-[#FF1F2C]">Log in</Link></>}
    >
      <GoogleButton href={`${API_URL}/auth/google`} icon={<FcGoogle size={18} />} />
      <Divider label="or sign up with email" />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {field(AiOutlineUser, { type: 'text', value: name, onChange: (e) => setName(e.target.value), placeholder: 'Full name', autoComplete: 'name' }, 'Full name')}
        {field(AiOutlineMail, { type: 'email', value: email, onChange: (e) => setEmail(e.target.value), placeholder: 'Email address', autoComplete: 'email' }, 'Email address')}
        <label className="relative block">
          <span className="sr-only">Password</span>
          <AiOutlineLock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-dim" />
          <input type={showPass ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="Create password (min. 8 characters)" className="input pl-10 pr-11 h-12" autoComplete="new-password" />
          <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-dim hover:text-white p-1"
            aria-label={showPass ? 'Hide password' : 'Show password'}>
            {showPass ? <AiOutlineEyeInvisible size={18} /> : <AiOutlineEye size={18} />}
          </button>
        </label>

        {error && <p role="alert" className="text-red-300 text-sm bg-red-500/10 border border-red-500/20 px-3 py-2.5 rounded-xl">{error}</p>}

        <button type="submit" disabled={loading} className="btn-primary w-full !h-12 text-base">
          {loading ? <><span className="w-4 h-4 border-2 border-brand-on/30 border-t-brand-on rounded-full animate-spin" /> Creating account…</> : 'Create account'}
        </button>

        <p className="text-center text-brand-dim text-xs">
          By signing up you agree to our <Link to="/terms" className="text-brand-muted hover:text-white underline underline-offset-2">Terms of Use</Link> and{' '}
          <Link to="/privacy" className="text-brand-muted hover:text-white underline underline-offset-2">Privacy Policy</Link>.
        </p>
      </form>
    </AuthLayout>
  );
}
