import { Link } from 'react-router-dom';

// Plain, accurate copy. Nothing here invents contact details, partnerships or legal commitments.
const PAGES = {
  about: {
    title: 'About DREAM11',
    body: [
      'DREAM11 is the working title of an independent sports streaming and highlights prototype. It brings together fixtures and results across cricket, football and other sports with short highlights cut from full matches by an AI clipping pipeline.',
      'Highlights are reviewed and published by the admins of this installation before they appear publicly. Fixture data comes from TheSportsDB; film and series information comes from TMDB.',
      'This prototype is not affiliated with, endorsed by or connected to Dream Sports or the official Dream11 app, nor with any league, team or broadcaster. Its logo and artwork are original. It does not offer fantasy games, betting or prediction contests.',
    ],
  },
  help: {
    title: 'Help',
    body: [
      'Highlights: open Highlights from the sidebar or bottom bar, tap any clip, then swipe or use the arrow keys to move between moments. Clips start muted; tap the speaker to turn sound on.',
      'Live: the Live page lists matches our fixtures provider reports as in progress. This app does not currently have licensed streams, so match pages show the score and details instead of video.',
      'Account: sign up with email or Google to save titles to My List and continue watching across devices. You can change your name or delete your account from Profile.',
    ],
  },
  contact: {
    title: 'Contact',
    body: [
      'This prototype is running as a local deployment and has no public support address configured yet.',
      'If you run this installation, add your support contact here before sharing it with others.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'What we store: your name, email address and (for email sign-up) a salted password hash; your My List and continue-watching progress. Google sign-in shares your name, email and profile picture with us.',
      'Sessions use a short-lived access token kept in memory and a refresh token in an httpOnly cookie. Refresh tokens are stored hashed.',
      'Deleting your account from Profile removes your account, My List and watch history.',
      'This summary describes how the software works. The operator of this installation is responsible for publishing a complete privacy policy.',
    ],
  },
  terms: {
    title: 'Terms of Use',
    body: [
      'This prototype is provided as is. Fixture, score and title information comes from third-party providers and may be incomplete or delayed.',
      'Highlights are published by the operator of this installation, who is responsible for having the rights to the videos they upload.',
      'The operator of this installation is responsible for publishing complete terms of use.',
    ],
  },
};

export default function Info({ page }) {
  const { title, body } = PAGES[page] || PAGES.about;
  return (
    <div className="page-x pt-8 md:pt-12 pb-6">
      <article className="max-w-2xl">
        <h1 className="page-title mb-6">{title}</h1>
        <div className="space-y-4 text-[15px] leading-relaxed text-brand-muted">
          {body.map((p) => <p key={p}>{p}</p>)}
        </div>
        <div className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {Object.entries(PAGES).filter(([k]) => k !== page).map(([k, v]) => (
            <Link key={k} to={`/${k}`} className="text-brand-red font-semibold hover:text-[#FF1F2C]">{v.title}</Link>
          ))}
        </div>
      </article>
    </div>
  );
}
