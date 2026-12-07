import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';

export async function sha256File(file) {
  const hash = crypto.createHash('sha256');
  const handle = await fs.open(file, 'r');
  try {
    for await (const chunk of handle.createReadStream()) hash.update(chunk);
  } finally { await handle.close(); }
  return hash.digest('hex');
}

// A HEAD response alone says nothing about whether the object is the right file.
export async function verifyObject(key, file, storage, expectedHash) {
  const head = await storage.headObject(key);
  if (!head) return false;
  const size = (await fs.stat(file)).size;
  if (head.ContentLength !== size) throw new Error(`Object mismatch ${key}: size ${head.ContentLength} != ${size}`);
  const actual = head.Metadata?.sha256
    || (head.ChecksumSHA256 && head.ChecksumType !== 'COMPOSITE'
      && Buffer.from(head.ChecksumSHA256, 'base64').toString('hex'))
    || await storage.hashObject(key);
  if (actual.toLowerCase() !== expectedHash) throw new Error(`Object mismatch ${key}: SHA-256 differs`);
  return true;
}

export async function migrateFile(f, deps) {
  const { Clip, SourceVideo, storage, probe, thumbnail, keyFor, tempFor, newId } = deps;
  const Model = f.kind === 'highlight' ? Clip : SourceVideo;
  const doc = await Model.findOne({ importKey: f.importKey });
  const id = doc?._id || newId();
  const ext = path.extname(f.name).slice(1).toLowerCase();
  const storageKey = doc?.storageKey || (f.kind === 'highlight' ? `library/${f.importKey}` : keyFor('originals', id, ext));
  const thumbKey = doc?.thumbKey || keyFor('thumbs', id, 'jpg', f.kind === 'replay' ? 'src' : undefined);
  const token = crypto.randomUUID();
  const attempted = new Set();
  let uploaded = 0;
  let temp;
  try {
    const sourceHash = await sha256File(f.file);
    const ensure = async (key, file, hash) => {
      if (await verifyObject(key, file, storage, hash)) return;
      attempted.add(key);
      await storage.uploadFile(key, file, { sha256: hash, 'migration-token': token });
      uploaded++;
      if (!(await verifyObject(key, file, storage, hash))) throw new Error(`Upload missing after completion: ${key}`);
    };
    await ensure(storageKey, f.file, sourceHash);
    const info = await probe(f.file);
    temp = tempFor(id);
    const made = await thumbnail(f.file, temp, Math.min(2, (info.duration || 4) / 4));
    if (!made) throw new Error('Thumbnail generation failed');
    const thumbHash = await sha256File(temp);
    await ensure(thumbKey, temp, thumbHash);

    const title = f.kind === 'highlight'
      ? `${f.sport[0].toUpperCase()}${f.sport.slice(1)} Highlight ${path.parse(f.name).name}`
      : path.parse(f.name).name.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    if (doc) {
      const changes = {};
      if (doc.storageKey !== storageKey) changes.storageKey = storageKey;
      if (doc.thumbKey !== thumbKey) changes.thumbKey = thumbKey;
      if (doc.size !== f.stat.size) changes.size = f.stat.size;
      if (Object.keys(changes).length) {
        await Model.updateOne({ _id: id }, { $set: changes });
        return { status: 'updated', uploaded };
      }
      return { status: 'skipped', uploaded };
    }
    const fields = { _id: id, importKey: f.importKey, title, sport: f.sport, storageKey,
      size: f.stat.size, duration: info.duration ?? undefined, videoCodec: info.videoCodec ?? undefined,
      thumbKey, published: false };
    if (f.kind === 'replay') Object.assign(fields, { originalName: f.name,
      mimeType: { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska' }[ext],
      status: 'completed', description: '' });
    await Model.create(fields);
    return { status: 'created', uploaded };
  } catch (err) {
    // Only remove objects carrying this attempt's token, and only if no record references them.
    const cleanupErrors = [];
    for (const key of attempted) {
      try {
        const head = await storage.headObject(key);
        if (head?.Metadata?.['migration-token'] !== token) continue;
        const query = { $or: [{ storageKey: key }, { thumbKey: key }] };
        if (await SourceVideo.exists(query) || await Clip.exists(query)) continue;
        await storage.deleteObject(key);
      } catch (cleanupErr) { cleanupErrors.push(`${key}: ${cleanupErr.message}`); }
    }
    if (cleanupErrors.length) err.message += `; cleanup failed: ${cleanupErrors.join(', ')}`;
    err.uploaded = uploaded;
    throw err;
  } finally {
    if (temp) await fs.rm(temp, { force: true }).catch(() => {});
  }
}
