// Dry run needs no database or Tigris credentials. --apply requires MEDIA_STORAGE=tigris.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const apply = process.argv.includes('--apply');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const highlightRoot = process.env.HIGHLIGHT_ROOT || path.join(root, 'highlight');
const replayRoot = process.env.REPLAY_ROOT || path.join(root, 'test-videos');
const sports = ['cricket', 'football', 'hockey'];
const validContainer = (name, header) => {
  const ext = path.extname(name).toLowerCase();
  const isBmff = header.toString('latin1', 4, 8) === 'ftyp';
  const isEbml = header.readUInt32BE(0) === 0x1a45dfa3;
  return ['.mp4', '.mov'].includes(ext) ? isBmff : isEbml;
};
const files = [];
for (const sport of sports) {
  const dir = path.join(highlightRoot, sport);
  for (const name of (await fs.readdir(dir)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    if (!/^[a-zA-Z0-9_-]+\.(mp4|mov|webm|mkv)$/i.test(name)) continue;
    const file = path.join(dir, name);
    const stat = await fs.stat(file);
    const handle = await fs.open(file, 'r');
    const header = Buffer.alloc(12);
    try { await handle.read(header, 0, 12, 0); } finally { await handle.close(); }
    if (stat.isFile() && stat.size && validContainer(name, header)) files.push({ kind: 'highlight', sport, name, file, stat, importKey: `${sport}/${name}` });
  }
}
for (const name of (await fs.readdir(replayRoot)).sort()) {
  if (!/^[a-zA-Z0-9_-]+\.(mp4|mov|webm|mkv)$/i.test(name)) continue;
  const file = path.join(replayRoot, name);
  const stat = await fs.stat(file);
  const handle = await fs.open(file, 'r');
  const header = Buffer.alloc(12);
  try { await handle.read(header, 0, 12, 0); } finally { await handle.close(); }
  if (stat.isFile() && stat.size && validContainer(name, header)) {
    const stem = path.parse(name).name;
    const sport = sports.find((s) => stem.startsWith(s)) || (stem.startsWith('athletics') ? 'athletics' : 'other');
    files.push({ kind: 'replay', sport, name, file, stat, importKey: `replay/${name}` });
  }
}
for (const f of files) console.log(`${apply ? 'MIGRATE' : 'DRY RUN'} ${f.kind} ${f.importKey} ${f.stat.size} bytes`);
console.log(`${files.length} files: ${files.filter((f) => f.kind === 'highlight').length} highlights, ${files.filter((f) => f.kind === 'replay').length} replays`);
if (!apply) process.exit(0);

const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
if (spawnSync(ffmpeg, ['-version'], { stdio: 'ignore', windowsHide: true }).status !== 0) {
  throw new Error('FFmpeg is required for migration thumbnails; set FFMPEG_PATH or install FFmpeg before --apply');
}
const { env } = await import('../config/env.js');
if (env.media.mode !== 'tigris') throw new Error('Set MEDIA_STORAGE=tigris for --apply');
const mongoose = (await import('mongoose')).default;
const { connectDb, Clip, SourceVideo } = await import('../db/models.js');
const { keyFor, resolveKey } = await import('../storage/media.js');
const { probe, thumbnail } = await import('../services/ffmpeg.js');
const storage = await import('../storage/tigris.js');
const { migrateFile } = await import('./videoMigrationCore.js');
const { testTigrisConnection } = storage;
await testTigrisConnection();
await connectDb();
await Promise.all([Clip.init(), SourceVideo.init(), fs.mkdir(path.join(env.media.root, 'tmp'), { recursive: true })]);
const summary = { created: 0, updated: 0, skipped: 0, uploaded: 0, failed: 0 };
try {
  for (const f of files) {
    try {
      const result = await migrateFile(f, { Clip, SourceVideo, storage, probe, thumbnail, keyFor,
        tempFor: (id) => resolveKey(keyFor('tmp', id, 'jpg', 'import')),
        newId: () => new mongoose.Types.ObjectId() });
      summary[result.status]++;
      summary.uploaded += result.uploaded;
      console.log(`${result.status.toUpperCase()} ${f.importKey} (${result.uploaded} uploaded)`);
    } catch (err) {
      summary.failed++;
      summary.uploaded += err.uploaded || 0;
      console.error(`FAILED ${f.importKey}: ${err.message}`);
    }
  }
} finally { await mongoose.disconnect(); }
console.log(`Finished: ${summary.created} created, ${summary.updated} updated, ${summary.skipped} skipped, ${summary.uploaded} uploaded, ${summary.failed} failed. Re-run to retry failures.`);
if (summary.failed) process.exitCode = 1;
