import { env } from './config/env.js';
import { connectDb } from './db/models.js';
import { redis } from './cache/redis.js';
import mongoose from 'mongoose';
import { app } from './app.js';
import { bootstrapRag } from './rag/bootstrap.js';
import { startSportsSync } from './rag/sports.js';
import { ensureStorage } from './storage/media.js';
import { recoverJobs } from './jobs/processor.js';
import { importFolderHighlights } from './services/folderHighlights.js';

await connectDb();
await ensureStorage();
if (env.media.mode === 'local') {
  await importFolderHighlights().then((count) => console.log(`[highlights] found ${count} folder clips`))
    .catch((err) => console.error('[highlights] folder import failed:', err.message));
}
const server = app.listen(env.port, () => console.log(`API listening on :${env.port}`));
// Large admin video uploads can take longer than Node's default 5-minute request timeout.
server.requestTimeout = env.media.uploadTimeoutMs;

recoverJobs().catch((err) => console.error('[jobs] recovery failed:', err.message));

bootstrapRag().catch((err) => console.error('[rag] bootstrap failed:', err.message)); // background; never blocks startup
const sportsSyncTimer = setInterval(() => {
  startSportsSync().catch((err) => console.error('[rag] scheduled sports sync failed:', err.message));
}, 24 * 60 * 60 * 1000);
sportsSyncTimer.unref();

// Finish in-flight requests, then close connections (deploys send SIGTERM).
async function shutdown(signal) {
  clearInterval(sportsSyncTimer);
  console.log(`${signal} received, shutting down`);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  server.close(async () => {
    await mongoose.disconnect();
    redis.disconnect();
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
