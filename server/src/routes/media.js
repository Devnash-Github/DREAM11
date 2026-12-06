// Controlled media delivery. Files are looked up by database id (never by path from the URL).
//   clip / clip-thumb      public if the clip is published, otherwise only with a valid signature
//   source / source-thumb  original uploads: signature required (admin previews only)
import { Router } from 'express';
import mongoose from 'mongoose';
import { SourceVideo, Clip } from '../db/models.js';
import { AppError, asyncHandler } from '../middleware/errors.js';
import { sendKey, verifyMediaSignature } from '../storage/media.js';

const router = Router();

const KINDS = {
  clip: { model: Clip, field: 'storageKey', publicWhenPublished: true },
  'clip-thumb': { model: Clip, field: 'thumbKey', publicWhenPublished: true },
  source: { model: SourceVideo, field: 'storageKey', publicWhenPublished: true },
  'source-thumb': { model: SourceVideo, field: 'thumbKey', publicWhenPublished: true },
};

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

  // Published media may be cached by browsers; private previews must not be stored by shared caches.
  await sendKey(req, res, key, { cache: isPublic ? 'public, max-age=300' : 'private, no-store' });
});

router.get('/:kind/:id', serve);
router.head('/:kind/:id', serve);

export default router;
