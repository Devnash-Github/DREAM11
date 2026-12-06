import { useEffect, useState } from 'react';
import { api } from '../api/client';

// One shared request for all pages (Home, Live, Explore, Match): the backend already caches per day,
// and the provider is rate-limited, so the browser shouldn't ask more than once a minute either.
const TTL = 60_000;
let cache = { at: 0, promise: null };

function loadFixtures() {
  if (cache.promise && Date.now() - cache.at < TTL) return cache.promise;
  cache = {
    at: Date.now(),
    promise: api.get('/sports/fixtures').then((r) => r.data).catch((err) => {
      cache = { at: 0, promise: null }; // don't cache failures
      throw err;
    }),
  };
  return cache.promise;
}

/** Real fixtures/results from the backend: { events, partial, loading, error }. */
export function useFixtures() {
  const [state, setState] = useState({ events: [], partial: false, loading: true, error: false });
  useEffect(() => {
    let alive = true;
    loadFixtures()
      .then((d) => alive && setState({ events: d.events || [], partial: Boolean(d.partial), loading: false, error: false }))
      .catch(() => alive && setState({ events: [], partial: true, loading: false, error: true }));
    return () => { alive = false; };
  }, []);
  return state;
}

export const isLive = (e) => e.status === 'live';
export const isUpcoming = (e) => e.status === 'upcoming';
export const isActive = (e) => e.status === 'live' || e.status === 'started';
export const isFinished = (e) => e.status === 'finished';
