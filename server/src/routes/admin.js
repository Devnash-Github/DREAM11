import { Router } from 'express';
import mongoose from 'mongoose';
import fsp from 'node:fs/promises';
import { z } from 'zod';
import { env } from '../config/env.js';
import { SourceVideo, Clip } from '../db/models.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { AppError, asyncHandler } from '../middleware/errors.js';
import { UPLOAD_TYPES, keyFor, receiveUpload, removeKey, resolveKey, putFile } from '../storage/media.js';
import { probe, thumbnail } from '../services/ffmpeg.js';
import { health as pipelineHealth } from '../services/pipeline.js';
import { MEDIA_SPORTS, adminClip, adminVideo } from '../services/highlights.js';
import { kick } from '../jobs/processor.js';

const router = Router();
router.use(requireAuth, requireAdmin); // every route below: signed in AND admin (checked in the DB)

const objectId = z.string().refine((s) => mongoose.isValidObjectId(s), 'Invalid id');
const text = (max) => z.string().trim().max(max);
const sport = z.enum(MEDIA_SPORTS);

const findVideo = async (id) => {
  const v = await SourceVideo.findById(objectId.parse(id));
  if (!v) throw new AppError(404, 'Video not found');
  return v;
};
const findClip = async (id) => {
  const c = await Clip.findById(objectId.parse(id));
  if (!c) throw new AppError(404, 'Clip not found');
  return c;
};

// ── Dashboard status ────────────────────────────────────────────────────────────────────────────
router.get('/status', asyncHandler(async (req, res) => {
  const [pipeline, counts] = await Promise.all([
    pipelineHealth(),
    SourceVideo.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  const clips = await Clip.aggregate([{ $group: { _id: '$published', n: { $sum: 1 } } }]);
  res.json({
    pipeline: { reachable: pipeline.ok, backend: pipeline.backend },
    videos: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    clips: { published: clips.find((c) => c._id === true)?.n || 0, draft: clips.find((c) => c._id === false)?.n || 0 },
    upload: { maxBytes: env.media.maxUploadBytes, types: Object.keys(UPLOAD_TYPES) },
  });
}));

// ── Source videos ───────────────────────────────────────────────────────────────────────────────
router.get('/videos', asyncHandler(async (req, res) => {
  const videos = await SourceVideo.find().sort({ createdAt: -1 }).limit(200).lean();
  res.json(videos.map(adminVideo));
}));

router.get('/videos/:id', asyncHandler(async (req, res) => {
  const video = await findVideo(req.params.id);
  const clips = await Clip.find({ sourceVideo: video._id }).sort({ 'pipeline.eventTime': 1, createdAt: 1 }).lean();
  res.json({ video: adminVideo(video), clips: clips.map(adminClip) });
}));

const metaSchema = z.object({
  title: text(140).min(1),
  sport,
  tournament: text(120).optional().default(''),
  matchTitle: text(140).optional().default(''),
  homeTeam: text(100).optional().default(''),
  awayTeam: text(100).optional().default(''),
  eventDate: z.iso.date().optional(),
  description: text(2000).optional().default(''),
});

// Step 1 of an upload: create the record (validates metadata + declared file) and get the upload URL.
router.post('/videos', rateLimit('admin-upload', 30, 3600, (req) => req.userId), asyncHandler(async (req, res) => {
  const body = metaSchema.extend({
    fileName: text(255).min(1),
    fileSize: z.number().int().positive(),
    mimeType: z.enum(Object.keys(UPLOAD_TYPES)),
  }).parse(req.body);
  if (body.fileSize > env.media.maxUploadBytes) {
    throw new AppError(413, `File is too large (max ${Math.round(env.media.maxUploadBytes / 1024 / 1024)} MB)`);
  }
  const video = await SourceVideo.create({
    title: body.title, sport: body.sport, tournament: body.tournament, matchTitle: body.matchTitle,
    homeTeam: body.homeTeam, awayTeam: body.awayTeam, eventDate: body.eventDate || undefined,
    description: body.description, originalName: body.fileName, mimeType: body.mimeType, size: body.fileSize,
    uploadedBy: req.userId, status: 'awaiting_upload',
  });
  res.status(201).json({ video: adminVideo(video), uploadUrl: `/api/admin/videos/${video._id}/file` });
}));

// Step 2: stream the raw file body to disk (Content-Type must match what was declared in step 1).
router.put('/videos/:id/file', asyncHandler(async (req, res) => {
  const id = objectId.parse(req.params.id);
  // Atomic claim: blocks duplicate/concurrent uploads for the same record.
  const video = await SourceVideo.findOneAndUpdate({ _id: id, status: 'awaiting_upload' }, { $set: { status: 'uploading' } }, { new: true });
  if (!video) {
    const exists = await SourceVideo.exists({ _id: id });
    throw new AppError(exists ? 409 : 404, exists ? 'This video has already been uploaded' : 'Video not found');
  }
  const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const key = keyFor('originals', video._id, UPLOAD_TYPES[video.mimeType].ext);
  let localPath;
  let thumbPath;
  const thumbKey = keyFor('thumbs', video._id, 'jpg', 'src');
  try {
    if (contentType !== video.mimeType) throw new AppError(415, 'Content-Type does not match the declared video type');
    const received = await receiveUpload(req, key, { mimeType: video.mimeType, maxBytes: env.media.maxUploadBytes });
    const { bytes } = received;
    localPath = received.localPath;
    const info = await probe(localPath);
    thumbPath = env.media.mode === 'tigris' ? resolveKey(keyFor('tmp', video._id, 'jpg', 'src')) : resolveKey(thumbKey);
    const hasThumb = await thumbnail(localPath, thumbPath, Math.min(5, (info.duration || 2) / 4));
    if (env.media.mode === 'tigris') {
      await putFile(key, localPath);
      if (hasThumb) await putFile(thumbKey, thumbPath);
    }
    video.set({
      storageKey: key, size: bytes, duration: info.duration ?? undefined, thumbKey: hasThumb ? thumbKey : undefined,
      status: 'queued', 'processing.queuedAt': new Date(), 'processing.message': 'Waiting for the AI pipeline',
    });
    await video.save();
  } catch (err) {
    await Promise.all([removeKey(key), removeKey(thumbKey)]).catch(() => {});
    await SourceVideo.updateOne({ _id: video._id }, { $set: { status: 'awaiting_upload' } });
    req.resume(); // drain whatever the client is still sending so the error response can be delivered
    throw err;
  } finally {
    if (env.media.mode === 'tigris') await Promise.all([localPath, thumbPath].filter(Boolean).map((p) => fsp.rm(p, { force: true }).catch(() => {})));
  }
  kick();
  res.json({ video: adminVideo(video) });
}));

router.patch('/videos/:id', asyncHandler(async (req, res) => {
  const video = await findVideo(req.params.id);
  const body = metaSchema.extend({ published: z.boolean() }).partial().strict().parse(req.body);
  if (body.published === true && !video.storageKey) throw new AppError(409, 'Upload the original video before publishing');
  if (body.published === true && !video.published) body.publishedAt = new Date();
  if (body.published === false) body.publishedAt = null;
  video.set(body);
  await video.save();
  res.json({ video: adminVideo(video) });
}));

// Re-run a failed job. Completed videos can't be re-run (that would duplicate their clips).
router.post('/videos/:id/retry', asyncHandler(async (req, res) => {
  const id = objectId.parse(req.params.id);
  const video = await SourceVideo.findOneAndUpdate(
    { _id: id, status: 'failed', storageKey: { $exists: true } },
    { $set: { status: 'queued', 'processing.queuedAt': new Date(), 'processing.error': null, 'processing.message': 'Waiting for the AI pipeline' } },
    { new: true },
  );
  if (!video) throw new AppError(409, 'Only failed videos can be retried');
  kick();
  res.json({ video: adminVideo(video) });
}));

// Deleting an original is explicit and never silently takes its clips with it.
router.delete('/videos/:id', asyncHandler(async (req, res) => {
  const video = await findVideo(req.params.id);
  if (['uploading', 'queued', 'processing'].includes(video.status)) {
    throw new AppError(409, 'Wait for this video to finish processing before deleting it');
  }
  const clips = await Clip.find({ sourceVideo: video._id }).lean();
  if (clips.length && req.query.withClips !== 'true') {
    throw new AppError(409, `This video has ${clips.length} clip(s). Delete them too, or delete the clips first.`);
  }
  await Promise.all(clips.flatMap((c) => [removeKey(c.storageKey), removeKey(c.thumbKey)]));
  await Clip.deleteMany({ sourceVideo: video._id });
  await Promise.all([removeKey(video.storageKey), removeKey(video.thumbKey)]);
  await video.deleteOne();
  res.status(204).end();
}));

// ── Clips ───────────────────────────────────────────────────────────────────────────────────────
router.get('/clips', asyncHandler(async (req, res) => {
  const { status } = z.object({ status: z.enum(['all', 'published', 'draft']).default('all') }).parse(req.query);
  const filter = status === 'all' ? {} : { published: status === 'published' };
  const clips = await Clip.find(filter).sort({ createdAt: -1 }).limit(300).lean();
  res.json(clips.map(adminClip));
}));

router.patch('/clips/:id', asyncHandler(async (req, res) => {
  const clip = await findClip(req.params.id);
  const body = z.object({
    title: text(140).min(1),
    description: text(2000),
    sport,
    tournament: text(120),
    matchTitle: text(140),
    published: z.boolean(),
  }).partial().strict().parse(req.body);
  if (body.published === true && /^(?:AI highlight|Iconic moment #?\d+|Moment #?\d+)$|[—-] Moment \d+$/i.test((body.title || clip.title).trim())) {
    throw new AppError(400, 'Review the clip and give it a specific title before publishing');
  }
  if (body.published === true && !clip.published) body.publishedAt = new Date();
  if (body.published === false) body.publishedAt = null;
  clip.set(body);
  await clip.save();
  res.json(adminClip(clip));
}));

// Removes only this clip's own files; the original video and other clips are untouched.
router.delete('/clips/:id', asyncHandler(async (req, res) => {
  const clip = await findClip(req.params.id);
  if (clip.importKey) throw new AppError(409, 'Folder highlights remain linked to their original files; unpublish this clip instead');
  await Promise.all([removeKey(clip.storageKey), removeKey(clip.thumbKey)]);
  await clip.deleteOne();
  await SourceVideo.updateOne({ _id: clip.sourceVideo, clipCount: { $gt: 0 } }, { $inc: { clipCount: -1 } });
  res.status(204).end();
}));

export default router;
