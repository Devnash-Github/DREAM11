// Admin upload -> AI pipeline -> clips -> publish -> public feed, against a fake pipeline that speaks the
// real one's protocol (multipart /api/analyze/start, SSE progress, /api/clips/download/<file>).
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import request from 'supertest';
import { boot, creds } from './helpers.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-test-'));
const sample = path.join(tmp, 'sample.mp4');
let hasFfmpeg = true;
try {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=duration=6:size=320x240:rate=25',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', sample], { stdio: 'ignore' });
} catch {
  hasFfmpeg = false;
  // Minimal ISO-BMFF header so upload validation still passes; clip import then skips thumbnails.
  fs.writeFileSync(sample, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4096)]));
}

// ── Fake pipeline ───────────────────────────────────────────────────────────────────────────────
const fake = { mode: 'ok', uploads: [], fields: [] };
const pipelineServer = http.createServer((req, res) => {
  const json = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.url === '/api/health') return json(fake.mode === 'down' ? 500 : 200, { status: fake.mode === 'down' ? 'unhealthy' : 'healthy', backend: 'simulated' });
  if (req.url === '/api/config') return json(200, { llm_backend: 'simulated' });
  if (req.url === '/api/analyze/start' && req.method === 'POST') {
    let body = '';
    req.setEncoding('latin1');
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      fake.uploads.push(body.length);
      fake.fields.push(Object.fromEntries([...body.matchAll(/name="(\w+)"\r\n\r\n([^\r]*)/g)].map((m) => [m[1], m[2]])));
      fake.filename = /filename="([^"]+)"/.exec(body)?.[1];
      json(200, { task_id: '1700000000000', status: 'started' });
    });
    return;
  }
  if (req.url.startsWith('/api/analyze/progress/')) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const send = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
    send({ step: 1, total: 5, message: 'Video uploaded successfully', progress: 20 });
    send({ keepalive: true });
    send({ step: 4, total: 5, message: 'Analyzing 6s video with AI...', progress: 80 });
    if (fake.mode === 'error') send({ error: 'Video analysis error: model exploded at C:\\Users\\x\\secret\\path.mp4', step: 'failed' });
    else send({ complete: true, result: { success: true, events: [{ type: 'goal', timestamp: 2.5, confidence: 0.9 }, { type: 'shot', timestamp: 4.1 }], clips: ['clip_000_goal_2.mp4', 'clip_001_shot_4.mp4'] } });
    return res.end();
  }
  const dl = /^\/api\/clips\/download\/(.+)$/.exec(req.url);
  if (dl) {
    if (fake.mode === 'missing') return json(404, { error: 'Clip not found' });
    res.writeHead(200, { 'Content-Type': 'video/mp4' });
    return fs.createReadStream(sample).pipe(res);
  }
  json(404, { error: 'not found' });
});

let t;
let admin;
let viewer;
const auth = (token) => ({ Authorization: `Bearer ${token}` });

before(async () => {
  await new Promise((r) => pipelineServer.listen(0, '127.0.0.1', r));
  process.env.AI_PIPELINE_URL = `http://127.0.0.1:${pipelineServer.address().port}`;
  process.env.MEDIA_ROOT = path.join(tmp, 'storage');
  t = await boot();
  const { ensureStorage } = await import('../src/storage/media.js');
  await ensureStorage();
  const a = await request(t.app).post('/api/auth/signup').send(creds(100));
  await t.models.User.updateOne({ email: 'user100@example.com' }, { role: 'admin' });
  admin = a.body.accessToken;
  viewer = (await request(t.app).post('/api/auth/signup').send(creds(101))).body.accessToken;
});
after(async () => {
  await t.close();
  pipelineServer.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const meta = { title: 'Final: A vs B', sport: 'football', tournament: 'Test Cup', matchTitle: 'A vs B', description: 'Full match' };
const declare = (extra = {}) => request(t.app).post('/api/admin/videos').set(auth(admin))
  .send({ ...meta, fileName: 'match.mp4', fileSize: fs.statSync(sample).size, mimeType: 'video/mp4', ...extra });
const upload = (id, body = fs.readFileSync(sample), type = 'video/mp4') =>
  request(t.app).put(`/api/admin/videos/${id}/file`).set(auth(admin)).set('Content-Type', type).send(body);

async function waitFor(id, statuses = ['completed', 'failed']) {
  for (let i = 0; i < 100; i++) {
    const res = await request(t.app).get(`/api/admin/videos/${id}`).set(auth(admin));
    if (statuses.includes(res.body.video.status)) return res.body;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('job did not finish');
}

describe('admin authorization', () => {
  it('rejects guests (401) and regular users (403) on every admin route', async () => {
    assert.equal((await request(t.app).get('/api/admin/videos')).status, 401);
    for (const [method, url] of [['get', '/api/admin/videos'], ['post', '/api/admin/videos'], ['get', '/api/admin/status'], ['put', '/api/admin/videos/650000000000000000000000/file']]) {
      const res = await request(t.app)[method](url).set(auth(viewer)).send({});
      assert.equal(res.status, 403, `${method} ${url}`);
    }
  });

  it('exposes the role to the UI but not as something a user can set', async () => {
    const me = await request(t.app).get('/api/me').set(auth(admin));
    assert.equal(me.body.role, 'admin');
    const patch = await request(t.app).patch('/api/me').set(auth(viewer)).send({ name: 'x', role: 'admin' });
    assert.equal(patch.status, 200);
    assert.equal((await request(t.app).get('/api/me').set(auth(viewer))).body.role, 'user');
  });
});

describe('upload validation', () => {
  it('rejects unsupported types, oversize declarations, mismatched content and double uploads', async () => {
    assert.equal((await declare({ mimeType: 'application/x-msdownload' })).status, 400);
    assert.equal((await declare({ fileSize: 1e13 })).status, 413);

    const { body } = await declare();
    const fakeVideo = await upload(body.video.id, Buffer.from('MZ this is not a video at all, definitely not'));
    assert.equal(fakeVideo.status, 415);
    const wrongType = await upload(body.video.id, fs.readFileSync(sample), 'video/webm');
    assert.equal(wrongType.status, 415);
    // A failed attempt leaves the record re-uploadable and no file behind.
    const v = await t.models.SourceVideo.findById(body.video.id).lean();
    assert.equal(v.status, 'awaiting_upload');
    assert.equal(v.storageKey, undefined);
  });
});

describe('processing pipeline', () => {
  let videoId;
  let clips;

  it('stores the original, runs the pipeline, imports clips as unpublished drafts', { timeout: 30_000 }, async () => {
    fake.mode = 'ok';
    const { body } = await declare();
    videoId = body.video.id;
    const up = await upload(videoId);
    assert.equal(up.status, 200, JSON.stringify(up.body));
    assert.equal(up.body.video.status, 'queued');
    assert.equal((await upload(videoId)).status, 409); // duplicate upload refused

    const done = await waitFor(videoId);
    assert.equal(done.video.status, 'completed', done.video.processing.error);
    assert.equal(done.video.processing.backend, 'simulated');
    assert.equal(done.clips.length, 2);
    assert.ok(done.clips.every((c) => c.published === false));
    assert.equal(done.clips[0].pipeline.eventType, 'goal');
    assert.equal(done.clips[0].pipeline.eventTime, 2.5);
    clips = done.clips;

    // The pipeline got our generated filename (not the user's), the mapped sport and the backend.
    assert.equal(fake.filename, `${videoId}.mp4`);
    assert.equal(fake.fields.at(-1).sport, 'soccer');
    assert.equal(fake.fields.at(-1).backend, 'simulated');
    // The explicit range the pipeline needs for server-side frame extraction.
    assert.equal(fake.fields.at(-1).time_from, '0');
    assert.ok(Number(fake.fields.at(-1).time_to) > 0);

    // Original retained after processing; admin responses never contain filesystem paths.
    const v = await t.models.SourceVideo.findById(videoId).lean();
    assert.ok(fs.existsSync(path.join(process.env.MEDIA_ROOT, v.storageKey)));
    assert.doesNotMatch(JSON.stringify(done), /storage[\\/]|originals\/|clips\/[a-f0-9]/);
    if (hasFfmpeg) assert.ok(done.clips[0].duration > 0 && done.clips[0].thumbnailUrl);
  });

  it('keeps unpublished clips private', async () => {
    const list = await request(t.app).get('/api/highlights');
    assert.equal(list.body.total, 0);
    assert.equal((await request(t.app).get(`/api/highlights/${clips[0].id}`)).status, 404);
    assert.equal((await request(t.app).get(`/api/media/clip/${clips[0].id}`)).status, 404);
    assert.equal((await request(t.app).get(`/api/media/source/${videoId}`)).status, 404);
    // A tampered signature is refused; the admin's signed preview URL works.
    const bad = clips[0].videoUrl.replace(/sig=[^&]+/, 'sig=AAAA');
    assert.equal((await request(t.app).get(bad)).status, 404);
    assert.equal((await request(t.app).get(clips[0].videoUrl)).status, 200);
  });

  it('publishes a full replay only by admin action and serves seeking ranges', async () => {
    assert.equal((await request(t.app).get('/api/recordings')).body.total, 0);
    assert.equal((await request(t.app).get(`/api/recordings/${videoId}`)).status, 404);
    const denied = await request(t.app).patch(`/api/admin/videos/${videoId}`).set(auth(viewer)).send({ published: true });
    assert.equal(denied.status, 403);

    const published = await request(t.app).patch(`/api/admin/videos/${videoId}`).set(auth(admin)).send({ published: true });
    assert.equal(published.status, 200);
    assert.equal(published.body.video.published, true);
    const feed = await request(t.app).get('/api/recordings?sport=football');
    assert.equal(feed.body.total, 1);
    assert.equal(feed.body.items[0].availability, 'FULL MATCH REPLAY');
    assert.doesNotMatch(JSON.stringify(feed.body), /storageKey|uploadedBy|originalName/);
    const detail = await request(t.app).get(`/api/recordings/${videoId}`);
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.body.highlights, []);
    const range = await request(t.app).get(detail.body.video.videoUrl).set('Range', 'bytes=0-99');
    assert.equal(range.status, 206);
    assert.match(range.headers['content-range'], /^bytes 0-99\/\d+$/);

    await request(t.app).patch(`/api/admin/videos/${videoId}`).set(auth(admin)).send({ published: false });
    assert.equal((await request(t.app).get(`/api/recordings/${videoId}`)).status, 404);
    assert.equal((await request(t.app).get(`/api/media/source/${videoId}`)).status, 404);
  });

  it('publishes, serves byte ranges, and filters the public feed', async () => {
    const generic = await request(t.app).patch(`/api/admin/clips/${clips[0].id}`).set(auth(admin)).send({ published: true });
    assert.equal(generic.status, 400); // a default "Moment n" title needs human review
    assert.equal((await request(t.app).patch(`/api/admin/clips/${clips[0].id}`).set(auth(admin))
      .send({ published: true, title: 'Iconic moment #1' })).status, 400);
    const pub = await request(t.app).patch(`/api/admin/clips/${clips[0].id}`).set(auth(admin))
      .send({ published: true, title: 'Stunning opener', tournament: 'Test Cup' });
    assert.equal(pub.status, 200);
    assert.ok(pub.body.publishedAt);
    assert.equal((await request(t.app).patch(`/api/admin/clips/${clips[0].id}`).set(auth(viewer)).send({ published: false })).status, 403);

    const feed = await request(t.app).get('/api/highlights?sport=football&limit=5');
    assert.equal(feed.body.total, 1);
    const item = feed.body.items[0];
    assert.equal(item.title, 'Stunning opener');
    assert.deepEqual(Object.keys(item).sort(), ['description', 'duration', 'id', 'matchTitle', 'publishedAt', 'sport', 'thumbnailUrl', 'title', 'tournament', 'videoUrl'].sort());
    assert.equal((await request(t.app).get('/api/highlights?sport=cricket')).body.total, 0);
    assert.equal((await request(t.app).get('/api/highlights?q=opener')).body.total, 1);
    assert.equal((await request(t.app).get('/api/highlights?q=.*')).body.total, 0); // regex is escaped

    const range = await request(t.app).get(item.videoUrl).set('Range', 'bytes=0-99');
    assert.equal(range.status, 206);
    assert.equal(range.headers['content-type'], 'video/mp4');
    assert.match(range.headers['content-range'], /^bytes 0-99\/\d+$/);
    assert.equal(range.headers['content-length'], '100');
    assert.equal((await request(t.app).get(item.videoUrl).set('Range', 'bytes=999999999-')).status, 416);

    const facets = await request(t.app).get('/api/highlights/facets');
    assert.deepEqual(facets.body.sports, [{ sport: 'football', count: 1 }]);

    // Unpublishing removes it from the public surface again.
    await request(t.app).patch(`/api/admin/clips/${clips[0].id}`).set(auth(admin)).send({ published: false });
    assert.equal((await request(t.app).get(item.videoUrl)).status, 404);
  });

  it('saves only public sports content to the caller\'s list', async () => {
    assert.equal((await request(t.app).post('/api/sports-list').send({ kind: 'replay', id: videoId })).status, 401);
    assert.equal((await request(t.app).post('/api/sports-list').set(auth(viewer)).send({ kind: 'replay', id: videoId })).status, 404);
    await request(t.app).patch(`/api/admin/videos/${videoId}`).set(auth(admin)).send({ published: true });
    assert.equal((await request(t.app).post('/api/sports-list').set(auth(viewer)).send({ kind: 'replay', id: videoId })).status, 201);
    const own = await request(t.app).get('/api/sports-list').set(auth(viewer));
    assert.equal(own.body.items[0].id, videoId);
    assert.equal((await request(t.app).get('/api/sports-list').set(auth(admin))).body.items.length, 0);
    const { executeSportsTool } = await import('../src/chat/sportsTools.js');
    const viewerId = (await t.models.User.findOne({ email: 'user101@example.com' }))._id;
    const adminId = (await t.models.User.findOne({ email: 'user100@example.com' }))._id;
    assert.equal((await executeSportsTool('get_my_list', { userId: adminId }, { userId: viewerId })).content[0].id, videoId);
    assert.equal((await executeSportsTool('get_my_list', {}, { userId: adminId })).content.length, 0);
    await request(t.app).patch(`/api/admin/videos/${videoId}`).set(auth(admin)).send({ published: false });
    assert.equal((await request(t.app).get('/api/sports-list').set(auth(viewer))).body.items.length, 0);
  });

  it('deletes a clip without touching the original or sibling clips', async () => {
    assert.equal((await request(t.app).delete(`/api/admin/clips/${clips[1].id}`).set(auth(admin))).status, 204);
    const after = await request(t.app).get(`/api/admin/videos/${videoId}`).set(auth(admin));
    assert.equal(after.body.clips.length, 1);
    assert.equal(after.body.video.clipCount, 1);
    assert.equal((await request(t.app).get(after.body.video.previewUrl)).status, 200);

    // Deleting the original requires explicitly taking its clips with it.
    assert.equal((await request(t.app).delete(`/api/admin/videos/${videoId}`).set(auth(admin))).status, 409);
    assert.equal((await request(t.app).delete(`/api/admin/videos/${videoId}?withClips=true`).set(auth(admin))).status, 204);
    assert.equal(await t.models.Clip.countDocuments({ sourceVideo: videoId }), 0);
  });
});

describe('failures', () => {
  it('marks pipeline errors as failed (without leaking paths) and allows a retry', { timeout: 30_000 }, async () => {
    fake.mode = 'error';
    const { body } = await declare();
    await upload(body.video.id);
    const failed = await waitFor(body.video.id);
    assert.equal(failed.video.status, 'failed');
    assert.match(failed.video.processing.error, /model exploded/);
    assert.doesNotMatch(failed.video.processing.error, /Users/);
    assert.equal(failed.clips.length, 0);

    fake.mode = 'ok';
    const retry = await request(t.app).post(`/api/admin/videos/${body.video.id}/retry`).set(auth(admin));
    assert.equal(retry.status, 200);
    const done = await waitFor(body.video.id);
    assert.equal(done.video.status, 'completed');
    assert.equal(done.video.processing.attempts, 2);
    assert.equal((await request(t.app).post(`/api/admin/videos/${body.video.id}/retry`).set(auth(admin))).status, 409);
  });

  it('fails cleanly when the pipeline is down or its clips are missing', { timeout: 30_000 }, async () => {
    fake.mode = 'down';
    const a = (await declare()).body.video.id;
    await upload(a);
    assert.match((await waitFor(a)).video.processing.error, /not reachable/);

    fake.mode = 'missing';
    const b = (await declare()).body.video.id;
    await upload(b);
    const res = await waitFor(b);
    assert.equal(res.video.status, 'failed');
    assert.match(res.video.processing.error, /none could be retrieved/);
  });

  it('marks jobs interrupted by a restart as failed', async () => {
    const v = await t.models.SourceVideo.create({ title: 'x', sport: 'cricket', uploadedBy: (await t.models.User.findOne())._id, status: 'processing' });
    const { recoverJobs } = await import('../src/jobs/processor.js');
    await recoverJobs();
    const after = await t.models.SourceVideo.findById(v._id).lean();
    assert.equal(after.status, 'failed');
    assert.match(after.processing.error, /Interrupted/);
  });
});
