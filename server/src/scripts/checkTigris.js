// Explicit live check: creates one small temporary object and deletes it in finally.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

process.env.MEDIA_STORAGE = 'tigris';
const { testTigrisConnection, uploadFile, downloadFile, headObject, getObjectRange, deleteObject } = await import('../storage/tigris.js');
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dream11-tigris-check-'));
const key = `tmp/connection-check-${crypto.randomUUID()}.txt`;
const source = path.join(dir, 'source.txt');
const downloaded = path.join(dir, 'downloaded.txt');
const content = crypto.randomBytes(64);
try {
  await testTigrisConnection();
  await fs.writeFile(source, content);
  await uploadFile(key, source, 'text/plain');
  const head = await headObject(key);
  if (head?.ContentLength !== content.length) throw new Error('Uploaded object size did not match');
  await downloadFile(key, downloaded);
  if (!(await fs.readFile(downloaded)).equals(content)) throw new Error('Downloaded object did not match');
  const range = await getObjectRange(key, 0, 15);
  const chunks = [];
  for await (const chunk of range.Body) chunks.push(chunk);
  if (!Buffer.concat(chunks).equals(content.subarray(0, 16))) throw new Error('Range bytes did not match');
  console.log('Tigris upload, HEAD, download, and Range passed');
} finally {
  await deleteObject(key);
  await fs.rm(dir, { recursive: true, force: true });
}
if (await headObject(key)) throw new Error('Tigris delete did not remove the test object');
console.log('Tigris delete and missing-object check passed');
