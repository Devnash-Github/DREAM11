import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { execFileSync } from 'node:child_process';
import express from 'express';
import request from 'supertest';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dream11-storage-test-'));
process.env.NODE_ENV = 'test';
process.env.MEDIA_ROOT = root;
process.env.MONGODB_URI = 'mongodb://localhost:27017/dream11_test';
process.env.REDIS_URL = 'redis://localhost:6379/1';
process.env.JWT_ACCESS_SECRET = 'test-secret';
process.env.TMDB_API_KEY = 'test-key';
const media = await import('../src/storage/media.js');
await media.ensureStorage();
const key = media.keyFor('clips', '650000000000000000000000', 'mp4');
const valid = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(200)]);
const app = express();
app.get('/media', (req, res, next) => media.sendKey(req, res, key).catch(next));
app.head('/media', (req, res, next) => media.sendKey(req, res, key).catch(next));
app.use((err, _req, res, _next) => res.status(err.status || 500).end());

test('local storage validates magic bytes, size, keys and HTTP ranges', async () => {
  try {
    assert.throws(() => media.resolveKey('../secret.mp4'));
    const bad = Object.assign(Readable.from(Buffer.from('not a video file')), { headers: {} });
    await assert.rejects(media.receiveUpload(bad, key, { mimeType: 'video/mp4', maxBytes: 1000 }), { status: 415 });
    const large = Object.assign(Readable.from(valid), { headers: {} });
    await assert.rejects(media.receiveUpload(large, key, { mimeType: 'video/mp4', maxBytes: 10 }), { status: 413 });
    const good = Object.assign(Readable.from(valid), { headers: {} });
    assert.equal((await media.receiveUpload(good, key, { mimeType: 'video/mp4', maxBytes: 1000 })).bytes, valid.length);
    for (const [start, end] of [[0, 9], [100, 109]]) {
      const range = await request(app).get('/media').set('Range', `bytes=${start}-${end}`);
      assert.equal(range.status, 206);
      assert.equal(range.headers['content-range'], `bytes ${start}-${end}/${valid.length}`);
      assert.equal(range.headers['content-length'], String(end - start + 1));
      assert.equal(range.headers['accept-ranges'], 'bytes');
      assert.equal(range.headers['vercel-cdn-cache-control'], 'no-store');
      assert.deepEqual(range.body, valid.subarray(start, end + 1));
    }
    assert.equal((await request(app).get('/media').set('Range', 'bytes=9999-')).status, 416);
    assert.equal((await request(app).head('/media')).headers['content-length'], String(valid.length));
    await media.removeKey(key);
    assert.equal(await media.statKey(key), null);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('migration dry run is stable and needs no database connection', () => {
  const command = ['src/scripts/migrateVideos.js'];
  const env = { ...process.env, MEDIA_STORAGE: 'tigris', MONGODB_URI: '',
    TIGRIS_BUCKET: '', TIGRIS_ACCESS_KEY_ID: '', TIGRIS_SECRET_ACCESS_KEY: '' };
  const first = execFileSync(process.execPath, command, { encoding: 'utf8', env });
  const second = execFileSync(process.execPath, command, { encoding: 'utf8', env });
  assert.equal(first, second);
  assert.match(first, /18 files: 14 highlights, 4 replays/);
});
