import { useCallback, useEffect, useRef, useState } from 'react';
import { getHighlights } from '../api/highlights';

/**
 * Paginated published highlights. Re-fetches from page 1 when filters change; `loadMore` appends.
 * filters: { sport, tournament, q }   limit: page size (max 24 server-side)
 */
export function useHighlights({ sport, tournament, q } = {}, limit = 12) {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const reqId = useRef(0);

  const fetchPage = useCallback(async (p) => {
    const id = ++reqId.current;
    setLoading(true);
    setError(false);
    try {
      const params = { page: p, limit };
      if (sport) params.sport = sport;
      if (tournament) params.tournament = tournament;
      if (q) params.q = q;
      const data = await getHighlights(params);
      if (id !== reqId.current) return; // a newer request (filter change) won
      setItems((prev) => (p === 1 ? data.items : [...prev, ...data.items.filter((n) => !prev.some((o) => o.id === n.id))]));
      setPage(p);
      setHasMore(data.hasMore);
      setTotal(data.total);
    } catch {
      if (id === reqId.current) setError(true);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [sport, tournament, q, limit]);

  useEffect(() => { fetchPage(1); }, [fetchPage]);

  const loadMore = useCallback(() => {
    if (!loading && hasMore) fetchPage(page + 1);
  }, [loading, hasMore, page, fetchPage]);

  return { items, total, hasMore, loading, error, loadMore, retry: () => fetchPage(page) };
}
