import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Clip, SourceVideo } from '../db/models.js';
import { AppError, asyncHandler } from '../middleware/errors.js';
import { publicClip, publicVideo, MEDIA_SPORTS } from '../services/highlights.js';

const router = Router();
const listQuery = z.object({
  sport: z.enum(MEDIA_SPORTS).optional(),
  q: z.string().trim().min(1).max(80).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(24).default(12),
});

router.get('/', asyncHandler(async (req, res) => {
  const { sport, q, page, limit } = listQuery.parse(req.query);
  const filter = { published: true, storageKey: { $exists: true } };
  if (sport) filter.sport = sport;
  if (q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: re }, { tournament: re }, { matchTitle: re }, { description: re }];
  }
  const [items, total] = await Promise.all([
    SourceVideo.find(filter).sort({ publishedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    SourceVideo.countDocuments(filter),
  ]);
  res.set('Cache-Control', 'no-store').json({ items: items.map(publicVideo), page, limit, total, hasMore: page * limit < total });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = req.params.id;
  const video = mongoose.isValidObjectId(id)
    ? await SourceVideo.findOne({ _id: id, published: true, storageKey: { $exists: true } }).lean() : null;
  if (!video) throw new AppError(404, 'Recording not found');
  const clips = await Clip.find({ sourceVideo: video._id, published: true }).sort({ publishedAt: -1 }).limit(24).lean();
  res.set('Cache-Control', 'no-store').json({ video: publicVideo(video), highlights: clips.map(publicClip) });
}));

export default router;
