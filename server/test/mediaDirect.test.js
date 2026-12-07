import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import request from 'supertest';
import { S3Client } from '@aws-sdk/client-s3';
import { boot } from './helpers.js';

test('Tigris GET URL is valid for ten minutes and allows arbitrary byte ranges', async () => {
  const { presignGetObject } = await import('../src/storage/tigris.js');
  const client = new S3Client({
    endpoint: 'https://storage.example.test', region: 'auto',
    credentials: { accessKeyId: 'test-access-key', secretAccessKey: 'test-secret-key' },
  });
  try {
    const url = new URL(await presignGetObject('clips/650000000000000000000000.mp4', {
      client, bucketName: 'test-bucket',
    }));
    assert.equal(url.searchParams.get('X-Amz-Expires'), '600');
    assert.equal(url.searchParams.get('X-Amz-SignedHeaders'), 'host');
    assert.equal(url.pathname, '/clips/650000000000000000000000.mp4');
  } finally { client.destroy(); }
});

test('only published Tigris clips redirect; private media and incompatible objects stream', async () => {
  const t = await boot();
  try {
    const { default: mongoose } = await import('mongoose');
    const { createMediaRouter } = await import('../src/routes/media.js');
    const { signedMediaPath } = await import('../src/storage/media.js');
    const makeClip = async (published) => {
      const id = new mongoose.Types.ObjectId();
      await t.models.Clip.create({ _id: id, importKey: `football/${id}.mp4`,
        title: 'Test clip', sport: 'football', storageKey: `clips/${id}.mp4`, published });
      return String(id);
    };
    const publicId = await makeClip(true);
    const privateId = await makeClip(false);
    const replayId = new mongoose.Types.ObjectId();
    await t.models.SourceVideo.create({ _id: replayId, importKey: `football/${replayId}.mp4`,
      title: 'Test replay', sport: 'football', storageKey: `originals/${replayId}.mp4`, published: true });

    let metadata = { ContentType: 'video/mp4', ContentLength: 1000 };
    const signedKeys = [];
    const streamedKeys = [];
    let signedBase = 'https://storage.example.test';
    const app = express();
    app.use('/api/media', createMediaRouter({ storageMode: 'tigris',
      head: async () => metadata,
      sign: async (key) => { signedKeys.push(key); return `${signedBase}/${key}?signed=test`; },
      stream: async (req, res, key, options) => {
        streamedKeys.push({ key, cache: options.cache });
        res.status(200).set('X-Test-Stream', 'yes').end();
      },
    }));
    app.use((err, _req, res, _next) => res.status(err.status || 500).end());

    const publicPath = `/api/media/clip/${publicId}`;
    const redirect = await request(app).get(publicPath).set('Range', 'bytes=100-199');
    assert.equal(redirect.status, 307);
    assert.equal(redirect.headers.location, `https://storage.example.test/clips/${publicId}.mp4?signed=test`);
    assert.equal(redirect.headers['cache-control'], 'private, no-store');
    assert.equal(redirect.headers['vercel-cdn-cache-control'], 'no-store');
    assert.equal(redirect.headers['referrer-policy'], 'no-referrer');
    assert.deepEqual(signedKeys, [`clips/${publicId}.mp4`]);
    assert.equal(streamedKeys.length, 0);

    assert.equal((await request(app).get(`/api/media/clip/${privateId}`)).status, 404);
    assert.equal((await request(app).get(signedMediaPath('clip', privateId))).headers['x-test-stream'], 'yes');
    assert.equal((await request(app).get(signedMediaPath('clip', publicId))).headers['x-test-stream'], 'yes');
    assert.equal((await request(app).get(`/api/media/source/${replayId}`)).headers['x-test-stream'], 'yes');
    assert.equal((await request(app).head(publicPath)).headers['x-test-stream'], 'yes');
    assert.equal(signedKeys.length, 1);
    assert.equal(streamedKeys[0].cache, 'private, no-store');

    metadata = { ContentType: 'application/octet-stream', ContentLength: 1000 };
    assert.equal((await request(app).get(publicPath)).headers['x-test-stream'], 'yes');
    assert.equal(signedKeys.length, 1);
    assert.equal(streamedKeys.at(-1).cache, 'public, max-age=300');
    metadata = { ContentType: 'video/mp4', ContentLength: 1000, ContentDisposition: 'attachment' };
    assert.equal((await request(app).get(publicPath)).headers['x-test-stream'], 'yes');
    metadata = { ContentLength: 1000 };
    assert.equal((await request(app).get(publicPath)).headers['x-test-stream'], 'yes');

    metadata = { ContentType: 'video/mp4', ContentLength: 1000 };
    const bytes = Buffer.alloc(1000).map((_, i) => i % 256);
    const storage = http.createServer((req, res) => {
      const match = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
      if (!match) return res.writeHead(416).end();
      const start = Number(match[1]);
      const end = Number(match[2]);
      res.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${start}-${end}/${bytes.length}`,
        'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes' });
      res.end(bytes.subarray(start, end + 1));
    });
    await new Promise((resolve) => storage.listen(0, '127.0.0.1', resolve));
    try {
      signedBase = `http://127.0.0.1:${storage.address().port}`;
      for (const [start, end] of [[0, 99], [800, 999]]) {
        const response = await request(app).get(publicPath).set('Range', `bytes=${start}-${end}`).redirects(1);
        assert.equal(response.status, 206);
        assert.equal(response.headers['content-range'], `bytes ${start}-${end}/${bytes.length}`);
        assert.equal(response.headers['content-length'], String(end - start + 1));
        assert.deepEqual(response.body, bytes.subarray(start, end + 1));
      }
    } finally { await new Promise((resolve) => storage.close(resolve)); }
  } finally { await t.close(); }
});
