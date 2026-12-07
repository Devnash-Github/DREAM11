import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const required = ['MONGODB_URI', 'REDIS_URL', 'JWT_ACCESS_SECRET', 'TMDB_API_KEY'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing env vars: ${missing.join(', ')} (see server/.env.example)`);
  process.exit(1);
}

const e = process.env;
const storageMode = e.MEDIA_STORAGE || (e.NODE_ENV === 'production' ? 'tigris' : 'local');
if (!['local', 'tigris'].includes(storageMode)) throw new Error('MEDIA_STORAGE must be local or tigris');
if (storageMode === 'tigris') {
  const missingTigris = ['TIGRIS_ENDPOINT', 'TIGRIS_REGION', 'TIGRIS_BUCKET', 'TIGRIS_ACCESS_KEY_ID', 'TIGRIS_SECRET_ACCESS_KEY'].filter((k) => !e[k]);
  if (missingTigris.length) throw new Error(`Missing env vars: ${missingTigris.join(', ')}`);
}
if (e.NODE_ENV !== 'test' && (e.JWT_ACCESS_SECRET.length < 32 || /change-?me/i.test(e.JWT_ACCESS_SECRET))) {
  console.error('JWT_ACCESS_SECRET is too weak: use 32+ random chars (openssl rand -hex 32)');
  process.exit(1);
}
export const env = {
  port: Number(e.PORT) || 4000,
  isProd: e.NODE_ENV === 'production',
  frontendUrl: (e.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, ''),
  logLevel: e.LOG_LEVEL || 'info',
  // Number of reverse proxies in front of the API (0 = none). Trusting X-Forwarded-For when
  // there is no proxy would let anyone spoof their IP and dodge the rate limiter.
  trustProxy: Number(e.TRUST_PROXY) || 0,
  apiUrl: (e.API_URL || 'http://localhost:4000').replace(/\/+$/, ''), // no trailing slash: it is joined with /api/...
  mongoUri: e.MONGODB_URI,
  redisUrl: e.REDIS_URL,
  jwtSecret: e.JWT_ACCESS_SECRET,
  accessTtl: Number(e.ACCESS_TTL_SECONDS) || 900,
  refreshTtlDays: Number(e.REFRESH_TTL_DAYS) || 30,
  google: { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET },
  // Optional AWS S3 bucket for avatar uploads. Video media uses env.media.mode separately.
  aws: { region: e.AWS_REGION || undefined, bucket: e.S3_BUCKET || '' },
  tmdb: { key: e.TMDB_API_KEY, baseUrl: e.TMDB_BASE_URL || 'https://api.themoviedb.org/3' },
  // RAG chatbot. All optional: without GEMINI_API_KEY the chatbot features report "not configured".
  gemini: {
    apiKey: e.GEMINI_API_KEY || '',
    embedModel: e.GEMINI_EMBED_MODEL || 'gemini-embedding-2',
    // Current public Gemini Flash-Lite model; deployments can select another supported model in .env.
    chatModel: e.GEMINI_CHAT_MODEL || 'gemini-3.1-flash-lite',
    chatFallbackModels: (e.GEMINI_CHAT_FALLBACK_MODELS ?? 'gemini-3.5-flash-lite').split(',').map((m) => m.trim()).filter(Boolean),
    embedDims: Number(e.GEMINI_EMBED_DIMS) || 768,
  },
  chat: {
    // Look things up on the server before calling the model (one model call per question instead of two).
    preRetrieval: (e.CHAT_PRE_RETRIEVAL ?? '1') !== '0',
  },
  sync: {
    token: e.SYNC_TOKEN || '',                          // shared secret for the cron-triggered catalog sync
    embedBudget: Number(e.SYNC_EMBED_BUDGET) || 200,    // max embeddings per run (stays inside the free quota)
  },
  tigris: {
    endpoint: e.TIGRIS_ENDPOINT || 'https://t3.storage.dev',
    region: e.TIGRIS_REGION || 'auto',
    bucket: e.TIGRIS_BUCKET || '',
    accessKeyId: e.TIGRIS_ACCESS_KEY_ID || '',
    secretAccessKey: e.TIGRIS_SECRET_ACCESS_KEY || '',
    enabled: Boolean(
      e.TIGRIS_BUCKET &&
      e.TIGRIS_ACCESS_KEY_ID &&
      e.TIGRIS_SECRET_ACCESS_KEY
    ),
  },
  // MomentLoop media storage (original uploads, generated clips, thumbnails). Local disk for now;
  // everything goes through src/storage/media.js so a cloud store can replace it later.
  media: {
    mode: e.NODE_ENV === 'test' ? 'local' : storageMode,
    root: path.resolve(e.MEDIA_ROOT || path.join(serverDir, 'storage')),
    highlightRoot: path.resolve(e.HIGHLIGHT_ROOT || path.join(serverDir, '..', '..', 'highlight')),
    maxUploadBytes: (Number(e.MAX_UPLOAD_MB) || 2048) * 1024 * 1024,
    uploadTimeoutMs: (Number(e.UPLOAD_TIMEOUT_MINUTES) || 120) * 60_000,
    ffmpegPath: e.FFMPEG_PATH || 'ffmpeg',
    ffprobePath: e.FFPROBE_PATH || 'ffprobe',
  },
  // The separate AI clipping service (sport-video-AI-analysis). Called server-side only.
  pipeline: {
    url: (e.AI_PIPELINE_URL || 'http://127.0.0.1:5000').replace(/\/+$/, ''),
    backend: e.AI_PIPELINE_BACKEND || '',           // empty = use the pipeline's own configured llm_backend
    timeoutMs: (Number(e.AI_PIPELINE_TIMEOUT_MINUTES) || 60) * 60_000,
    idleTimeoutMs: (Number(e.AI_PIPELINE_IDLE_SECONDS) || 180) * 1000, // pipeline sends a keepalive every 30 s
  },
};
