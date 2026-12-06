// Public highlights feed: ONLY published clips, in the public shape (no paths, no pipeline/admin data).
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Clip } from '../db/models.js';
import { AppError, asyncHandler } from '../middleware/errors.js';
import { MEDIA_SPORTS, publicClip } from '../services/highlights.js';

const router = Router();

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/highlights?sport=cricket&tournament=IPL&q=final&page=1&limit=12   (newest first)
router.get('/', asyncHandler(async (req, res) => {
  const { sport, tournament, q, page, limit } = z.object({
    sport: z.enum(MEDIA_SPORTS).optional(),
    tournament: z.string().trim().min(1).max(120).optional(),
    q: z.string().trim().min(1).max(80).optional(),
    page: z.coerce.number().int().min(1).max(500).default(1),
    limit: z.coerce.number().int().min(1).max(24).default(12),
  }).parse(req.query);

  const filter = { published: true };
  if (sport) filter.sport = sport;
  if (tournament) filter.tournament = tournament;
  if (q) {
    const re = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: re }, { tournament: re }, { matchTitle: re }, { description: re }];
  }
  const [items, total] = await Promise.all([
    Clip.find(filter).sort({ publishedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Clip.countDocuments(filter),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ items: items.map(publicClip), page, limit, total, hasMore: page * limit < total });
}));

// Sports and tournaments that actually have published clips (drives the filter chips).
router.get('/facets', asyncHandler(async (req, res) => {
  const [sports, tournaments] = await Promise.all([
    Clip.aggregate([{ $match: { published: true } }, { $group: { _id: '$sport', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Clip.aggregate([
      { $match: { published: true, tournament: { $nin: [null, ''] } } },
      { $group: { _id: { tournament: '$tournament', sport: '$sport' }, count: { $sum: 1 } } },
      { $sort: { count: -1 } }, { $limit: 30 },
    ]),
  ]);
  res.json({
    sports: sports.map((s) => ({ sport: s._id, count: s.count })),
    tournaments: tournaments.map((t) => ({ name: t._id.tournament, sport: t._id.sport, count: t.count })),
  });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = req.params.id;
  const clip = mongoose.isValidObjectId(id) ? await Clip.findOne({ _id: id, published: true }).lean() : null;
  if (!clip) throw new AppError(404, 'Highlight not found'); // unpublished clips are indistinguishable from missing ones
  res.json(publicClip(clip));
}));

export default router;
