// Import existing, already-edited MP4 clips without moving them or invoking the AI pipeline.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { Clip } from '../db/models.js';
import { keyFor, resolveKey } from '../storage/media.js';
import { probe, thumbnail } from './ffmpeg.js';

const SPORTS = ['cricket', 'football', 'hockey'];
const SAFE_MP4 = /^[a-zA-Z0-9_-]+\.mp4$/i;

export async function importFolderHighlights() {
  await Clip.init(); // ensure the unique importKey index exists before concurrent imports
  let found = 0;
  for (const sport of SPORTS) {
    const dir = path.join(env.media.highlightRoot, sport);
    const entries = await fsp.readdir(dir, { withFileTypes: true }).catch((err) => {
      if (err.code === 'ENOENT') return [];
      throw err;
    });
    for (const entry of entries.filter((e) => e.isFile() && SAFE_MP4.test(e.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
      const file = path.join(dir, entry.name);
      const stat = await fsp.stat(file);
      if (!stat.size) continue;
      const importKey = `${sport}/${entry.name}`;
      const number = path.parse(entry.name).name;
      const title = `${sport[0].toUpperCase()}${sport.slice(1)} Highlight ${number}`;
      const result = await Clip.updateOne({ importKey }, {
        $setOnInsert: {
          importKey, title, description: '', sport, tournament: '', matchTitle: '',
          storageKey: `library/${importKey}`, size: stat.size, published: true,
          publishedAt: stat.mtime,
        },
      }, { upsert: true });
      found += 1;
      if (!result.upsertedCount) continue; // preserve later admin edits and publishing choices

      const clip = await Clip.findOne({ importKey });
      const info = await probe(file);
      const thumbKey = keyFor('thumbs', clip._id, 'jpg');
      const hasThumb = await thumbnail(file, resolveKey(thumbKey), Math.min(2, (info.duration || 4) / 4));
      clip.set({ duration: info.duration ?? undefined, videoCodec: info.videoCodec ?? undefined,
        thumbKey: hasThumb ? thumbKey : undefined });
      await clip.save();
    }
  }
  return found;
}
