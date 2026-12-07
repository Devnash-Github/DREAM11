// Storage abstraction. Every file is addressed by a generated, validated storage key.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errors.js';
import { headObject, uploadFile, downloadFile, getObjectRange, deleteObject, isMissing } from './tigris.js';

const DIRS = ['originals', 'clips', 'thumbs', 'tmp'];
const KEY_RE = /^(originals|clips|thumbs|tmp)\/[a-f0-9]{24}(?:-[a-z0-9]{1,16})?\.(mp4|mov|webm|mkv|jpg|part)$/;
const LIBRARY_KEY_RE = /^library\/(cricket|football|hockey)\/([a-zA-Z0-9_-]+\.(?:mp4|mov|webm|mkv))$/;

export async function ensureStorage() {
  await Promise.all(DIRS.map((d) => fsp.mkdir(path.join(env.media.root, d), { recursive: true })));
  // Startup runs before the HTTP listener, so these files belong to interrupted uploads/jobs.
  const dirs = env.media.mode === 'tigris' ? ['tmp', 'originals'] : ['originals'];
  for (const dir of dirs) {
    for (const entry of await fsp.readdir(path.join(env.media.root, dir), { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const name = entry.name;
      if (dir === 'tmp' || (/^[a-f0-9]{24}\.(mp4|mov|webm|mkv)\.part$/.test(name))) {
        await fsp.rm(path.join(env.media.root, dir, name), { force: true });
      }
    }
  }
}

/** Storage key -> absolute path. Throws on anything that isn't a key we could have generated. */
export function resolveKey(key) {
  const library = typeof key === 'string' && LIBRARY_KEY_RE.exec(key);
  if (library) return path.join(env.media.highlightRoot, library[1], library[2]);
  if (typeof key !== 'string' || !KEY_RE.test(key)) throw new Error(`Invalid storage key`);
  const abs = path.resolve(env.media.root, key);
  if (!abs.startsWith(path.resolve(env.media.root) + path.sep)) throw new Error('Invalid storage key');
  return abs;
}

export const keyFor = (dir, id, ext, suffix) => `${dir}/${String(id)}${suffix ? `-${suffix}` : ''}.${ext}`;

export async function removeKey(key) {
  if (!key) return;
  if (LIBRARY_KEY_RE.test(key)) throw new Error('Imported highlight originals cannot be deleted here');
  resolveKey(key);
  if (env.media.mode === 'tigris') return deleteObject(key);
  await fsp.rm(resolveKey(key), { force: true });
}

export async function statKey(key) {
  resolveKey(key);
  if (env.media.mode === 'tigris') {
    const h = await headObject(key);
    return h ? { size: h.ContentLength, mtime: h.LastModified, isFile: () => true } : null;
  }
  try { return await fsp.stat(resolveKey(key)); } catch { return null; }
}

const MIME = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', jpg: 'image/jpeg' };
export async function putFile(key, file) {
  resolveKey(key);
  if (env.media.mode === 'tigris') await uploadFile(key, file, MIME[key.split('.').pop()] || 'application/octet-stream');
  else if (path.resolve(file) !== resolveKey(key)) await fsp.copyFile(file, resolveKey(key));
}
export async function downloadKey(key, file) {
  resolveKey(key);
  if (env.media.mode === 'tigris') return downloadFile(key, file);
  return fsp.copyFile(resolveKey(key), file);
}

// ── Uploads ─────────────────────────────────────────────────────────────────────────────────────
// Accepted containers, checked against the file's magic bytes (not just the declared Content-Type).
export const UPLOAD_TYPES = {
  'video/mp4': { ext: 'mp4', family: 'isobmff' },
  'video/quicktime': { ext: 'mov', family: 'isobmff' },
  'video/webm': { ext: 'webm', family: 'ebml' },
  'video/x-matroska': { ext: 'mkv', family: 'ebml' },
};

function sniffFamily(head) {
  if (head.length >= 12 && head.toString('latin1', 4, 8) === 'ftyp') return 'isobmff';
  if (head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3) return 'ebml';
  return null;
}

/**
 * Streams a request body to `key`, enforcing the size limit and the declared container type.
 * Writes to a .part file first and renames on success, so a half-written upload is never served.
 */
export async function receiveUpload(req, key, { mimeType, maxBytes }) {
  resolveKey(key);
  const type = UPLOAD_TYPES[mimeType];
  if (!type) throw new AppError(415, 'Unsupported video type');
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > maxBytes) throw new AppError(413, 'File is too large');

  const finalPath = env.media.mode === 'tigris' ? resolveKey(keyFor('tmp', key.split('/')[1].split('.')[0], key.split('.').pop())) : resolveKey(key);
  const partPath = `${finalPath}.part`;
  let bytes = 0;
  let head = Buffer.alloc(0);
  const guard = new Transform({
    transform(chunk, _enc, cb) {
      bytes += chunk.length;
      if (bytes > maxBytes) return cb(new AppError(413, 'File is too large'));
      if (head.length < 16) {
        head = Buffer.concat([head, chunk]).subarray(0, 16);
        if (head.length >= 12 && sniffFamily(head) !== type.family) {
          return cb(new AppError(415, 'File content does not match a supported video format'));
        }
      }
      cb(null, chunk);
    },
  });

  try {
    await pipeline(req, guard, fs.createWriteStream(partPath, { flags: 'wx' }));
    if (bytes === 0) throw new AppError(400, 'Empty upload');
    if (sniffFamily(head) !== type.family) throw new AppError(415, 'File content does not match a supported video format');
    await fsp.rename(partPath, finalPath);
    return { bytes, localPath: finalPath };
  } catch (err) {
    await fsp.rm(partPath, { force: true }).catch(() => {});
    if (err instanceof AppError) throw err;
    if (err.code === 'ERR_STREAM_PREMATURE_CLOSE' || err.code === 'ECONNRESET') throw new AppError(400, 'Upload was interrupted');
    throw err;
  }
}

// ── Serving (HTTP byte ranges) ──────────────────────────────────────────────────────────────────
/** Sends a stored file with Range support (seeking) and conservative caching. */
export async function sendKey(req, res, key, { cache = 'private, max-age=300' } = {}) {
  const abs = resolveKey(key);
  if (env.media.mode === 'local' && LIBRARY_KEY_RE.test(key)) {
    const realRoot = await fsp.realpath(env.media.highlightRoot).catch(() => null);
    const realFile = await fsp.realpath(abs).catch(() => null);
    if (!realRoot || !realFile || !realFile.startsWith(realRoot + path.sep)) throw new AppError(404, 'Media not found');
  }
  const st = await statKey(key);
  if (!st?.isFile()) throw new AppError(404, 'Media not found');
  const ext = key.split('.').pop();
  res.set({
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': cache,
    'Vercel-CDN-Cache-Control': 'no-store',
    'Last-Modified': st.mtime.toUTCString(),
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'cross-origin', // <video>/<img> on the frontend origin may load it
  });

  const range = req.headers.range;
  let start = 0;
  let end = st.size - 1;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (m[1] === '' && m[2] === '')) {
      res.set('Content-Range', `bytes */${st.size}`);
      return res.status(416).end();
    }
    if (m[1] === '') { start = Math.max(0, st.size - Number(m[2])); } // suffix range: last N bytes
    else { start = Number(m[1]); end = m[2] === '' ? end : Math.min(Number(m[2]), end); }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= st.size || (m[1] === '' && Number(m[2]) === 0)) {
      res.set('Content-Range', `bytes */${st.size}`);
      return res.status(416).end();
    }
    res.status(206).set('Content-Range', `bytes ${start}-${end}/${st.size}`);
  }
  res.set('Content-Length', String(end - start + 1));
  if (req.method === 'HEAD') return res.end();
  if (env.media.mode === 'tigris') {
    let object;
    try { object = await getObjectRange(key, start, end); }
    catch (err) { if (isMissing(err)) throw new AppError(404, 'Media not found'); throw err; }
    object.Body.on('error', () => res.destroy());
    res.on('close', () => object.Body.destroy());
    return object.Body.pipe(res);
  }
  const stream = fs.createReadStream(abs, { start, end });
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

// ── Signed URLs for private media (admin previews) ──────────────────────────────────────────────
// <video src> can't send an Authorization header, so private files get short-lived HMAC-signed URLs,
// like S3 presigned URLs. Expiry is rounded up to the hour so a URL stays stable while an admin page
// polls (a changing src would restart playback).
const signingKey = () => crypto.createHash('sha256').update(`momentloop-media:${env.jwtSecret}`).digest();
const HOUR = 3600;

const mac = (kind, id, exp) => crypto.createHmac('sha256', signingKey()).update(`${kind}:${id}:${exp}`).digest('base64url');

export function signedMediaPath(kind, id, ttlSeconds = 2 * HOUR) {
  const exp = Math.ceil((Date.now() / 1000 + ttlSeconds) / HOUR) * HOUR;
  return `/api/media/${kind}/${id}?exp=${exp}&sig=${mac(kind, id, exp)}`;
}

export function verifyMediaSignature(kind, id, exp, sig) {
  const n = Number(exp);
  if (!Number.isInteger(n) || n < Date.now() / 1000 || typeof sig !== 'string') return false;
  const expected = Buffer.from(mac(kind, id, n));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}
