import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const baseEnv = {
  ...process.env,
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/config_test',
  REDIS_URL: 'redis://127.0.0.1:1/0',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  TMDB_API_KEY: 'test-key',
  MEDIA_STORAGE: 'tigris',
  TIGRIS_ENDPOINT: 'https://t3.storage.dev',
  TIGRIS_REGION: 'auto',
  TIGRIS_BUCKET: 'test-videos',
  TIGRIS_ACCESS_KEY_ID: 'test-tigris-key',
  TIGRIS_SECRET_ACCESS_KEY: 'test-tigris-secret',
};

function run(code, overrides = {}) {
  const env = { ...baseEnv, ...overrides };
  if (!('AWS_REGION' in overrides)) delete env.AWS_REGION;
  if (!('S3_BUCKET' in overrides)) delete env.S3_BUCKET;
  return execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: process.cwd(), env, encoding: 'utf8', timeout: 10_000,
  });
}

test('Tigris configuration loads app imports when optional AWS S3 settings are absent', () => {
  const output = run(`
    import assert from 'node:assert/strict';
    import { env } from './src/config/env.js';
    import { s3Enabled } from './src/services/s3.js';
    import { tigrisEnabled } from './src/storage/tigris.js';
    await import('./src/app.js');
    const { redis } = await import('./src/cache/redis.js');
    redis.disconnect();
    assert.equal(env.media.mode, 'tigris');
    assert.equal(tigrisEnabled, true);
    assert.equal(env.aws.bucket, '');
    assert.equal(s3Enabled, false);
    console.log('startup imports ok');
  `);
  assert.match(output, /startup imports ok/);
});

test('configured AWS S3 avatar presigning still works while Tigris handles media', () => {
  const output = run(`
    import assert from 'node:assert/strict';
    import { env } from './src/config/env.js';
    import { s3Enabled, presignUpload, presignDownload } from './src/services/s3.js';
    assert.equal(env.media.mode, 'tigris');
    assert.equal(env.aws.region, 'us-east-1');
    assert.equal(s3Enabled, true);
    const upload = await presignUpload('avatars/test.jpg', 'image/jpeg');
    const download = await presignDownload('avatars/test.jpg');
    assert.match(upload, /avatars\\/test\\.jpg/);
    assert.match(download, /avatars\\/test\\.jpg/);
    console.log('avatar presigning ok');
  `, { AWS_REGION: 'us-east-1', S3_BUCKET: 'test-avatars',
    AWS_ACCESS_KEY_ID: 'test-aws-key', AWS_SECRET_ACCESS_KEY: 'test-aws-secret' });
  assert.match(output, /avatar presigning ok/);
});
