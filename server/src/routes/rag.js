import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errors.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { searchSports } from '../rag/sports.js';
import { MEDIA_SPORTS } from '../services/highlights.js';

const router = Router();
router.use(requireAuth);

const query = z.object({
  q: z.string().trim().min(2).max(200),
  type: z.enum(['recording', 'highlight', 'fixture']).optional(),
  sport: z.enum(MEDIA_SPORTS).optional(),
  tournament: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

// Sports semantic search with local cosine and lexical fallbacks.
router.get('/search', rateLimit('rag-search', 30, 60, (req) => req.userId), asyncHandler(async (req, res) => {
  const { q, type, sport, tournament, limit } = query.parse(req.query);
  res.json({ results: await searchSports(q, { type, sport, tournament, limit }) });
}));

export default router;
