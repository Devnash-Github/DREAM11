import { Link } from 'react-router-dom';
import { LogoMark } from '../components/ui/Logo';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="text-center max-w-md animate-fade-in">
        <div className="flex justify-center mb-6"><LogoMark size={56} /></div>
        <p className="text-6xl font-extrabold gradient-text mb-3">404</p>
        <h1 className="headline text-3xl sm:text-4xl text-white mb-2">This page went out of bounds</h1>
        <p className="text-brand-muted text-sm mb-8">The page you're looking for doesn't exist or has moved.</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/" className="btn-primary">Go home</Link>
          <Link to="/highlights" className="btn-secondary">Watch highlights</Link>
        </div>
      </div>
    </div>
  );
}
