import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Clip, SourceVideo, SportsSave } from '../db/models.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errors.js';
import { publicClip, publicVideo } from '../services/highlights.js';

const router = Router();
router.use(requireAuth);
const kind = z.enum(['replay', 'highlight']);
const id = z.string().regex(/^[a-f0-9]{24}$/i);
const model = { replay: SourceVideo, highlight: Clip };

async function publicItem(type, sourceId) {
  const row = await model[type].findOne({ _id: sourceId, published: true }).lean();
  if (!row) return null;
  const data = type === 'replay' ? publicVideo(row) : publicClip(row);
  return { ...data, kind: type, url: type === 'replay' ? `/recordings/${data.id}` : `/highlights/${data.id}` };
}

router.get('/', asyncHandler(async (req, res) => {
  const saves = await SportsSave.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(200).lean();
  const items = await Promise.all(saves.map((save) => publicItem(save.kind, save.sourceId)));
  res.json({ items: items.filter(Boolean) });
}));

router.post('/', asyncHandler(async (req, res) => {
  const parsed = z.object({ kind, id }).parse(req.body);
  if (!await publicItem(parsed.kind, parsed.id)) throw new AppError(404, 'Content is unavailable');
  await SportsSave.updateOne({ userId: req.userId, kind: parsed.kind, sourceId: new mongoose.Types.ObjectId(parsed.id) },
    { $setOnInsert: { userId: req.userId, kind: parsed.kind, sourceId: new mongoose.Types.ObjectId(parsed.id) } }, { upsert: true });
  res.status(201).end();
}));

router.delete('/:kind/:id', asyncHandler(async (req, res) => {
  const type = kind.parse(req.params.kind);
  const sourceId = new mongoose.Types.ObjectId(id.parse(req.params.id));
  await SportsSave.deleteOne({ userId: req.userId, kind: type, sourceId });
  res.status(204).end();
}));

export default router;
