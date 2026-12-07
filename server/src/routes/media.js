// Controlled media delivery. Files are looked up by database id (never by path from the URL).
//   clip / clip-thumb      public if the clip is published, otherwise only with a valid signature
//   source / source-thumb  original uploads: signature required (admin previews only)
import { Router } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { SourceVideo, Clip } from '../db/models.js';
import { AppError, asyncHandler } from '../middleware/errors.js';
import { resolveKey, sendKey, verifyMediaSignature } from '../storage/media.js';
import { headObject, presignGetObject } from '../storage/tigris.js';

const VIDEO_TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska' };

export function canDeliverClipDirectly(key, head) {
  const ext = key?.split('.').pop()?.toLowerCase();
  return Boolean(VIDEO_TYPES[ext] && head && Number.isSafeInteger(head.ContentLength) && head.ContentLength > 0
    && VIDEO_TYPES[ext] === head.ContentType?.split(';')[0]?.trim()?.toLowerCase()
    && (!head.ContentEncoding || head.ContentEncoding.toLowerCase() === 'identity')
    && !/^attachment\b/i.test(head.ContentDisposition || ''));
}

const KINDS = {
  clip: { model: Clip, field: 'storageKey', publicWhenPublished: true },
  'clip-thumb': { model: Clip, field: 'thumbKey', publicWhenPublished: true },
  source: { model: SourceVideo, field: 'storageKey', publicWhenPublished: true },
  'source-thumb': { model: SourceVideo, field: 'thumbKey', publicWhenPublished: true },
};

export function createMediaRouter({ storageMode = env.media.mode, head = headObject,
  sign = presignGetObject, stream = sendKey } = {}) {
  const router = Router();
  const serve = asyncHandler(async (req, res) => {
    const { kind, id } = req.params;
    const spec = KINDS[kind];
    if (!spec || !mongoose.isValidObjectId(id)) throw new AppError(404, 'Media not found');
    const doc = await spec.model.findById(id).select(`${spec.field} published`).lean();
    const key = doc?.[spec.field];
    if (!key) throw new AppError(404, 'Media not found');

    const signed = verifyMediaSignature(kind, id, req.query.exp, req.query.sig);
    const isPublic = spec.publicWhenPublished && doc.published === true;
    if (!isPublic && !signed) throw new AppError(404, 'Media not found'); // don't reveal that a private file exists

    if (kind === 'clip' && isPublic && !signed && storageMode === 'tigris' && req.method === 'GET') {
      resolveKey(key);
      const metadata = await head(key);
      if (canDeliverClipDirectly(key, metadata)) {
        const url = await sign(key);
        return res.status(307).set({
          Location: url,
          'Cache-Control': 'private, no-store',
          'Vercel-CDN-Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
        }).end();
      }
    }

    // Published media may be cached by browsers; private previews must not be stored by shared caches.
    await stream(req, res, key, { cache: isPublic ? 'public, max-age=300' : 'private, no-store' });
  });

  router.get('/:kind/:id', serve);
  router.head('/:kind/:id', serve);

  return router;
}

export default createMediaRouter();
