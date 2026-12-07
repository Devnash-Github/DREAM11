import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { migrateFile, sha256File, verifyObject } from '../src/scripts/videoMigrationCore.js';

async function fixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'video-migration-'));
  const file = path.join(dir, 'cricket1.mp4');
  await fs.writeFile(file, 'video content');
  const f = { kind: 'replay', sport: 'cricket', name: 'cricket1.mp4', file,
    importKey: 'replay/cricket1.mp4', stat: await fs.stat(file) };
  const objects = new Map();
  const rows = new Map();
  let failCreate = false;
  let failThumb = false;
  let failUploadAfterWrite = false;
  const Model = {
    findOne: async ({ importKey }) => rows.get(importKey) || null,
    exists: async ({ $or }) => [...rows.values()].some((row) => $or.some((q) =>
      row.storageKey === q.storageKey && q.storageKey || row.thumbKey === q.thumbKey && q.thumbKey)),
    create: async (fields) => {
      if (failCreate) throw new Error('registration failed');
      rows.set(fields.importKey, { ...fields });
    },
    updateOne: async ({ _id }, { $set }) => {
      const row = [...rows.values()].find((r) => r._id === _id);
      Object.assign(row, $set);
    },
  };
  const storage = {
    headObject: async (key) => {
      const o = objects.get(key);
      return o ? { ContentLength: o.data.length, Metadata: o.metadata } : null;
    },
    hashObject: async (key) => objects.get(key).hash,
    uploadFile: async (key, filePath, metadata) => {
      objects.set(key, { data: await fs.readFile(filePath), hash: await sha256File(filePath), metadata });
      if (failUploadAfterWrite) throw new Error('upload interrupted');
    },
    deleteObject: async (key) => { objects.delete(key); },
  };
  const deps = { Clip: Model, SourceVideo: Model, storage, keyFor: (kind, id, ext, suffix) =>
    `${kind}/${id}${suffix ? `-${suffix}` : ''}.${ext}`,
    tempFor: (id) => path.join(dir, `${id}.jpg`), newId: () => 'new-id',
    probe: async () => ({ duration: 12, videoCodec: 'h264' }),
    thumbnail: async (_file, temp) => {
      if (failThumb) return false;
      await fs.writeFile(temp, 'thumbnail content');
      return true;
    } };
  return { dir, f, objects, rows, Model, storage, deps,
    setFailCreate: (v) => { failCreate = v; },
    setFailThumb: (v) => { failThumb = v; },
    setFailUploadAfterWrite: (v) => { failUploadAfterWrite = v; } };
}

test('new records are unpublished and a rerun skips verified records', async () => {
  const t = await fixture();
  try {
    assert.deepEqual(await migrateFile(t.f, t.deps), { status: 'created', uploaded: 2 });
    const row = t.rows.get(t.f.importKey);
    assert.equal(row.published, false);
    assert.equal(row.publishedAt, undefined);
    row.published = true;
    row.publishedAt = new Date();
    assert.deepEqual(await migrateFile(t.f, t.deps), { status: 'skipped', uploaded: 0 });
    assert.equal(row.published, true);
    assert.ok(row.publishedAt);
  } finally { await fs.rm(t.dir, { recursive: true, force: true }); }
});

test('thumbnail and registration failures remove only newly uploaded unreferenced objects', async () => {
  for (const failure of ['thumb', 'create', 'upload']) {
    const t = await fixture();
    try {
      t.setFailThumb(failure === 'thumb');
      t.setFailCreate(failure === 'create');
      t.setFailUploadAfterWrite(failure === 'upload');
      await assert.rejects(migrateFile(t.f, t.deps));
      assert.equal(t.objects.size, 0, failure);
      assert.equal(t.rows.size, 0);
      t.setFailThumb(false); t.setFailCreate(false); t.setFailUploadAfterWrite(false);
      assert.equal((await migrateFile(t.f, t.deps)).status, 'created');
    } finally { await fs.rm(t.dir, { recursive: true, force: true }); }
  }
});

test('existing object mismatches fail without overwrite or deletion', async () => {
  const t = await fixture();
  try {
    const key = 'originals/new-id.mp4';
    t.objects.set(key, { data: Buffer.from('wrong'), hash: 'bad', metadata: {} });
    await assert.rejects(migrateFile(t.f, t.deps), /size/);
    assert.equal(t.objects.get(key).data.toString(), 'wrong');
    t.objects.set(key, { data: await fs.readFile(t.f.file), hash: 'bad', metadata: { sha256: 'bad' } });
    await assert.rejects(migrateFile(t.f, t.deps), /SHA-256/);
    assert.equal(t.objects.get(key).hash, 'bad');
  } finally { await fs.rm(t.dir, { recursive: true, force: true }); }
});

test('missing checksum metadata uses object content and a prior orphan can be resumed', async () => {
  const t = await fixture();
  try {
    const key = 'originals/new-id.mp4';
    t.objects.set(key, { data: await fs.readFile(t.f.file), hash: await sha256File(t.f.file), metadata: {} });
    assert.equal(await verifyObject(key, t.f.file, t.storage, await sha256File(t.f.file)), true);
    assert.deepEqual(await migrateFile(t.f, t.deps), { status: 'created', uploaded: 1 });
  } finally { await fs.rm(t.dir, { recursive: true, force: true }); }
});

test('cleanup keeps objects referenced by another existing record', async () => {
  const t = await fixture();
  try {
    t.rows.set('other-record', { importKey: 'other-record', storageKey: 'originals/new-id.mp4' });
    t.setFailCreate(true);
    await assert.rejects(migrateFile(t.f, t.deps), /registration failed/);
    assert.equal(t.objects.has('originals/new-id.mp4'), true);
    assert.equal(t.objects.has('thumbs/new-id-src.jpg'), false);
  } finally { await fs.rm(t.dir, { recursive: true, force: true }); }
});
