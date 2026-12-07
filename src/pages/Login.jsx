import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { AiOutlineEye, AiOutlineEyeInvisible, AiOutlineMail, AiOutlineLock } from 'react-icons/ai';
import { FcGoogle } from 'react-icons/fc';
import AuthLayout, { GoogleButton, Divider } from '../components/ui/AuthLayout';
import { useApp } from '../context/AppContext';
import { API_URL, apiError } from '../api/client';

const GOOGLE_ERRORS = {
  google_denied: 'Google sign-in was cancelled.',
  invalid_state: 'Sign-in expired. Please try again.',
  email_unverified: 'Your Google email is not verified.',
  google_failed: 'Google sign-in failed. Please try again.',
  google_conflict: 'An account with this email already exists. Log in with your password, then link Google in Profile.',
  session: 'Could not start your session. Please sign in again.',
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [params] = useSearchParams();
  const [error, setError] = useState(GOOGLE_ERRORS[params.get('error')] || '');
  const { user, login } = useApp();
  const navigate = useNavigate();
  const requested = useLocation().state?.from;
  const from = typeof requested === 'string' && /^\/(?![/\\])/.test(requested) ? requested : '/';

  useEffect(() => { if (user) navigate(from, { replace: true }); }, [user, navigate, from]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
      navigate(from);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to continue watching."
      footer={<>New here? <Link to="/signup" state={{ from }} className="text-brand-red font-semibold hover:text-[#FF1F2C]">Create an account</Link></>}
    >
      <GoogleButton href={`${API_URL}/auth/google`} icon={<FcGoogle size={18} />} />
      <Divider label="or continue with email" />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <label className="relative block">
          <span className="sr-only">Email address</span>
          <AiOutlineMail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-dim" />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address"
            className="input pl-10 h-12" autoComplete="email" />
        </label>

        <label className="relative block">
          <span className="sr-only">Password</span>
          <AiOutlineLock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-dim" />
          <input type={showPass ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password"
            className="input pl-10 pr-11 h-12" autoComplete="current-password" />
          <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-dim hover:text-white p-1"
            aria-label={showPass ? 'Hide password' : 'Show password'}>
            {showPass ? <AiOutlineEyeInvisible size={18} /> : <AiOutlineEye size={18} />}
          </button>
        </label>

        {error && <p role="alert" className="text-red-300 text-sm bg-red-500/10 border border-red-500/20 px-3 py-2.5 rounded-xl">{error}</p>}

        <button type="submit" disabled={loading} className="btn-primary w-full !h-12 text-base">
          {loading ? <><span className="w-4 h-4 border-2 border-brand-on/30 border-t-brand-on rounded-full animate-spin" /> Logging in…</> : 'Log in'}
        </button>
      </form>
    </AuthLayout>
  );
}
