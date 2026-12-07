import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

test('Vercel media rewrite bypasses CDN cache without changing the API proxy', async () => {
  const config = JSON.parse(await fs.readFile(new URL('../../vercel.json', import.meta.url), 'utf8'));
  assert.deepEqual(config.rewrites[0], {
    source: '/api/:path*',
    destination: 'https://dream11-backend-qpjk.onrender.com/api/:path*',
  });
  const mediaHeaders = config.headers.find((rule) => rule.source === '/api/media/:path*')?.headers;
  assert.ok(mediaHeaders);
  assert.equal(mediaHeaders.find((header) => header.key.toLowerCase() === 'x-vercel-enable-rewrite-caching')?.value, '0');
  assert.equal(config.headers.filter((rule) => rule.headers.some(
    (header) => header.key.toLowerCase() === 'x-vercel-enable-rewrite-caching',
  )).length, 1);
  const apiHeaders = config.headers.find((rule) => rule.source === '/api/(.*)')?.headers;
  assert.equal(apiHeaders.find((header) => header.key.toLowerCase() === 'cache-control')?.value, 'private, no-store');
});
