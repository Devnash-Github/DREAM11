// Background worker: sends queued source videos to the AI pipeline and imports the clips it generates.
//
// Jobs run ONE AT A TIME on purpose: the pipeline writes every job's clips into one shared folder with
// names like clip_000_goal_12.mp4, so two concurrent jobs could overwrite each other's output before we
// download it. Claiming a job is an atomic findOneAndUpdate, so a second API instance can't take the same
// job twice (but run a single worker per pipeline for the reason above).
import fsp from 'node:fs/promises';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { SourceVideo, Clip } from '../db/models.js';
import { resolveKey, keyFor, removeKey, downloadKey, putFile } from '../storage/media.js';
import { probe, faststart, thumbnail } from '../services/ffmpeg.js';
import * as pipeline from '../services/pipeline.js';

const log = (...a) => { if (env.logLevel !== 'silent') console.log('[jobs]', ...a); };

// Error text is shown to admins; strip absolute paths that may come back from either service.
const clean = (msg) => String(msg || 'Processing failed')
  .replace(/[A-Za-z]:\\[^\s'"]+/g, '<path>')
  .replace(/(^|[\s'"(])\/(?:[\w.-]+\/)+[\w.-]*/g, '$1<path>')
  .slice(0, 500);

let draining = null;

/** Starts the worker if it isn't already running. Safe to call any number of times. */
export function kick() {
  if (!draining) draining = drain().finally(() => { draining = null; });
  return draining;
}

async function drain() {
  for (;;) {
    if (mongoose.connection.readyState !== 1) return;
    const video = await SourceVideo.findOneAndUpdate(
      { status: 'queued' },
      {
        $set: {
          status: 'processing', 'processing.startedAt': new Date(), 'processing.finishedAt': null,
          'processing.error': null, 'processing.step': 0, 'processing.totalSteps': null,
          'processing.message': 'Sending video to the AI pipeline', 'processing.taskId': null,
        },
        $inc: { 'processing.attempts': 1 },
      },
      { sort: { 'processing.queuedAt': 1 }, new: true },
    );
    if (!video) return;
    await runJob(video);
  }
}

/** On boot: anything still "processing" was interrupted by a restart (the pipeline keeps no resumable state). */
export async function recoverJobs() {
  const interrupted = await SourceVideo.updateMany(
    { status: 'processing' },
    { $set: { status: 'failed', 'processing.finishedAt': new Date(), 'processing.error': 'Interrupted: the server restarted while this video was processing. Retry to process it again.' } },
  );
  // An upload cut off by a restart left no file behind (it was written to .part); let the admin re-upload.
  const uploads = await SourceVideo.updateMany({ status: 'uploading' }, { $set: { status: 'awaiting_upload' } });
  if (interrupted.modifiedCount || uploads.modifiedCount) {
    log(`recovered: ${interrupted.modifiedCount} interrupted job(s), ${uploads.modifiedCount} interrupted upload(s)`);
  }
  return kick(); // resume anything still queued (resolves when the queue is empty)
}

async function update(id, set) {
  await SourceVideo.updateOne({ _id: id }, { $set: set });
}

async function runJob(video) {
  const id = video._id;
  const createdClipIds = [];
  let temporarySource;
  log(`processing ${id}`);
  try {
    const source = env.media.mode === 'tigris' ? resolveKey(keyFor('tmp', id, video.storageKey.split('.').pop(), 'src')) : resolveKey(video.storageKey);
    if (env.media.mode === 'tigris') {
      temporarySource = source;
      await downloadKey(video.storageKey, source);
    }
    await fsp.access(source).catch(() => { throw new pipeline.PipelineError('The original video file is missing from storage'); });

    const { ok } = await pipeline.health();
    if (!ok) throw new pipeline.PipelineError('The AI pipeline is not reachable. Start it and retry.');
    const backend = await pipeline.configuredBackend();
    await update(id, { 'processing.backend': backend, 'processing.message': 'Uploading video to the AI pipeline' });

    const ext = video.storageKey.split('.').pop();
    const taskId = await pipeline.startJob(source, {
      uploadName: `${id}.${ext}`, // our generated name; the pipeline joins it into a path, so never send the user's filename
      mimeType: video.mimeType,
      sport: video.sport,
      backend,
      duration: video.duration,
    });
    await update(id, { 'processing.taskId': taskId, 'processing.message': 'Queued in the AI pipeline' });

    // Persist real progress from the pipeline, at most every 2 s (plus every step change).
    let lastWrite = 0;
    let lastStep = -1;
    const result = await pipeline.waitForResult(taskId, {
      timeoutMs: env.pipeline.timeoutMs,
      idleTimeoutMs: env.pipeline.idleTimeoutMs,
      onProgress: ({ step, total, message }) => {
        const now = Date.now();
        if (step === lastStep && now - lastWrite < 2000) return;
        lastStep = step; lastWrite = now;
        update(id, { 'processing.step': step ?? null, 'processing.totalSteps': total ?? null, 'processing.message': clean(message) }).catch(() => {});
      },
    });

    const events = Array.isArray(result.events) ? result.events : [];
    const files = Array.isArray(result.clips) ? result.clips : [];
    await update(id, { 'processing.eventsFound': events.length, 'processing.message': `Importing ${files.length} clip(s)` });

    let imported = 0;
    let missing = 0;
    for (const filename of files) {
      const meta = pipeline.parseClipName(filename);
      if (!meta) { missing++; continue; }
      const clipId = new mongoose.Types.ObjectId();
      const tmp = resolveKey(keyFor('tmp', clipId, 'mp4'));
      const clipKey = keyFor('clips', clipId, 'mp4');
      const thumbKey = keyFor('thumbs', clipId, 'jpg');
      try {
        if (!(await pipeline.downloadClip(filename, tmp))) { missing++; continue; }
        // Remux with faststart (lossless); if ffmpeg is unavailable keep the file as delivered.
        const localClip = env.media.mode === 'tigris' ? resolveKey(keyFor('tmp', clipId, 'mp4', 'clip')) : resolveKey(clipKey);
        const localThumb = env.media.mode === 'tigris' ? resolveKey(keyFor('tmp', clipId, 'jpg', 'thumb')) : resolveKey(thumbKey);
        try {
          if (!(await faststart(tmp, localClip))) await fsp.rename(tmp, localClip);
          const info = await probe(localClip);
          const hasThumb = await thumbnail(localClip, localThumb, Math.min(1, (info.duration || 2) / 2));
          const stat = await fsp.stat(localClip);
          if (env.media.mode === 'tigris') {
            await putFile(clipKey, localClip);
            if (hasThumb) await putFile(thumbKey, localThumb);
          }
        const event = events[meta.index] || {};
        const n = imported + 1;
        await Clip.create({
          _id: clipId,
          sourceVideo: id,
          title: `${video.title} — Moment ${n}`,
          description: video.description || undefined,
          sport: video.sport,
          tournament: video.tournament || undefined,
          matchTitle: video.matchTitle || undefined,
          storageKey: clipKey,
          thumbKey: hasThumb ? thumbKey : undefined,
          duration: info.duration ?? undefined,
          videoCodec: info.videoCodec ?? undefined,
          size: stat.size,
          pipeline: {
            filename,
            eventType: meta.eventType,
            eventTime: Number.isFinite(event.timestamp) ? event.timestamp : meta.seconds,
            confidence: Number.isFinite(event.confidence) ? event.confidence : undefined,
          },
          published: false,
        });
        createdClipIds.push(clipId);
        imported++;
        } finally {
          if (env.media.mode === 'tigris') await Promise.all([localClip, localThumb].map((p) => fsp.rm(p, { force: true }).catch(() => {})));
        }
      } catch (err) {
        await Promise.all([removeKey(clipKey), removeKey(thumbKey)]).catch(() => {});
        throw err;
      } finally {
        await fsp.rm(tmp, { force: true }).catch(() => {});
      }
    }

    if (files.length > 0 && imported === 0) {
      throw new pipeline.PipelineError(`The pipeline reported ${files.length} clip(s) but none could be retrieved`);
    }
    const message = files.length === 0
      ? (events.length ? 'The pipeline found moments but produced no clip files' : 'The pipeline found no moments in this video')
      : `Imported ${imported} clip(s)${missing ? `, ${missing} missing` : ''}`;
    await update(id, {
      status: 'completed', clipCount: imported, 'processing.finishedAt': new Date(), 'processing.message': message,
      'processing.step': 5, 'processing.totalSteps': 5,
    });
    log(`completed ${id}: ${message}`);
  } catch (err) {
    // Never leave a half-imported set behind: a retry starts from a clean slate.
    if (createdClipIds.length) {
      const clips = await Clip.find({ _id: { $in: createdClipIds } }).lean();
      await Promise.all(clips.flatMap((c) => [removeKey(c.storageKey), removeKey(c.thumbKey)])).catch(() => {});
      await Clip.deleteMany({ _id: { $in: createdClipIds } });
    }
    const message = err instanceof pipeline.PipelineError ? err.message : 'Unexpected error while processing';
    if (!(err instanceof pipeline.PipelineError)) console.error('[jobs]', err);
    await update(id, { status: 'failed', 'processing.finishedAt': new Date(), 'processing.error': clean(message) }).catch(() => {});
    log(`failed ${id}: ${message}`);
  } finally {
    if (temporarySource) await fsp.rm(temporarySource, { force: true }).catch(() => {});
  }
}
