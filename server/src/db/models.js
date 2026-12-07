import mongoose from 'mongoose';
import { env } from '../config/env.js';

export const connectDb = () => mongoose.connect(env.mongoUri);

const opts = { timestamps: true, versionKey: false };
const userRef = { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true };

export const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true },
  avatarUrl: String,                    // external URL (Google) or S3 key starting with "avatars/"
  passwordHash: String,                 // absent for Google-only accounts
  googleId: { type: String, unique: true, sparse: true },
  // Additive: existing users have no role field and are treated as 'user'. Admins are granted only via
  // `npm run admin:grant` (server-side CLI), never through the API.
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
}, opts));

// Stored hashed; the TTL index deletes expired rows automatically.
export const RefreshToken = mongoose.model('RefreshToken', new mongoose.Schema({
  userId: userRef,
  tokenHash: { type: String, required: true, unique: true },
  usedAt: Date,                         // set when rotated; presenting it again signals theft
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { versionKey: false }));

// ── RAG catalog: one document per movie / series, with its embedding ─────────────────────────
const titleSchema = new mongoose.Schema({
  tmdbId: { type: Number, required: true },
  mediaType: { type: String, enum: ['movie', 'tv'], required: true },
  title: { type: String, required: true },
  year: Number,
  genres: [String],
  cast: [String],
  director: String,                     // director (movie) or creator (series)
  overview: String,
  tagline: String,
  rating: Number,
  voteCount: Number,
  language: String,
  runtime: Number,
  posterPath: String,
  backdropPath: String,
  text: { type: String, select: false },       // the exact text that was embedded
  textHash: String,                     // sha256(text + model + dims): unchanged hash => skip re-embedding
  embedding: { type: [Number], select: false },
  embeddedAt: Date,
}, opts);
titleSchema.index({ mediaType: 1, tmdbId: 1 }, { unique: true });
export const Title = mongoose.model('Title', titleSchema);

// Public sports metadata for SPORTY. Kept separate from the legacy TMDB title index.
const sportsDocumentSchema = new mongoose.Schema({
  sourceType: { type: String, enum: ['recording', 'highlight', 'fixture'], required: true },
  sourceId: { type: String, required: true },
  sport: { type: String, required: true },
  title: { type: String, required: true },
  tournament: String,
  teams: [String],
  description: String,
  relevantDate: Date,
  published: { type: Boolean, default: true },
  text: { type: String, select: false },
  textHash: String,
  embeddingModel: String,
  embeddingDims: Number,
  embedding: { type: [Number], select: false },
  embeddedAt: Date,
}, opts);
sportsDocumentSchema.index({ sourceType: 1, sourceId: 1 }, { unique: true });
sportsDocumentSchema.index({ published: 1, sport: 1, sourceType: 1 });
export const SportsDocument = mongoose.model('SportsDocument', sportsDocumentSchema);

// Small key/value store for background-job state (last sync time and result).
export const SyncState = mongoose.model('SyncState', new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: mongoose.Schema.Types.Mixed,
}, { versionKey: false, timestamps: true }));

// Snapshot of the TMDB item so the UI can render without re-fetching.
const mediaFields = {
  userId: userRef,
  tmdbId: { type: Number, required: true },
  mediaType: { type: String, enum: ['movie', 'tv'], required: true },
  title: { type: String, required: true },
  posterPath: String,
  backdropPath: String,
};

const watchlistSchema = new mongoose.Schema({ ...mediaFields, voteAverage: Number, releaseDate: String }, opts);
watchlistSchema.index({ userId: 1, mediaType: 1, tmdbId: 1 }, { unique: true });
export const WatchlistItem = mongoose.model('WatchlistItem', watchlistSchema);

// Sports saves use source IDs rather than TMDB numeric IDs. Keep the legacy list intact.
const sportsSaveSchema = new mongoose.Schema({
  userId: userRef,
  kind: { type: String, enum: ['replay', 'highlight'], required: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
}, opts);
sportsSaveSchema.index({ userId: 1, kind: 1, sourceId: 1 }, { unique: true });
export const SportsSave = mongoose.model('SportsSave', sportsSaveSchema);

const historySchema = new mongoose.Schema(
  { ...mediaFields, progressSeconds: { type: Number, default: 0 }, durationSeconds: Number }, opts);
historySchema.index({ userId: 1, mediaType: 1, tmdbId: 1 }, { unique: true });
historySchema.index({ userId: 1, updatedAt: -1 });
export const WatchHistory = mongoose.model('WatchHistory', historySchema);

// ── MomentLoop highlights: original uploads -> AI pipeline -> generated clips ─────────────────
// Files live on disk (see src/storage/media.js); documents hold only generated storage keys, never
// user-supplied paths. Statuses: awaiting_upload -> uploading -> queued -> processing -> completed | failed.
export const VIDEO_STATUSES = ['awaiting_upload', 'uploading', 'queued', 'processing', 'completed', 'failed'];

const sourceVideoSchema = new mongoose.Schema({
  title: { type: String, required: true },
  sport: { type: String, required: true },
  tournament: String,
  matchTitle: String,
  homeTeam: String,
  awayTeam: String,
  eventDate: Date,
  description: String,
  originalName: String,                 // shown to admins only; never used as a path
  mimeType: String,
  size: Number,
  storageKey: String,                   // e.g. "originals/<id>.mp4", set once the upload completes
  thumbKey: String,
  duration: Number,
  importKey: String,
  uploadedBy: { ...userRef, required() { return !this.importKey; } },
  status: { type: String, enum: VIDEO_STATUSES, default: 'awaiting_upload', index: true },
  processing: {
    queuedAt: Date,
    startedAt: Date,
    finishedAt: Date,
    attempts: { type: Number, default: 0 },
    taskId: String,                     // the pipeline's task id
    backend: String,                    // pipeline analysis backend used (e.g. "simulated")
    step: Number,                       // last progress the pipeline actually reported
    totalSteps: Number,
    message: String,
    eventsFound: Number,
    error: String,
  },
  clipCount: { type: Number, default: 0 },
  published: { type: Boolean, default: false, index: true },
  publishedAt: Date,
}, opts);
sourceVideoSchema.index({ status: 1, 'processing.queuedAt': 1 });
sourceVideoSchema.index({ importKey: 1 }, { unique: true, sparse: true });
export const SourceVideo = mongoose.model('SourceVideo', sourceVideoSchema);

const clipSchema = new mongoose.Schema({
  sourceVideo: { type: mongoose.Schema.Types.ObjectId, ref: 'SourceVideo', index: true,
    required() { return !this.importKey; } },
  importKey: { type: String }, // stable folder-relative key; absent for pipeline clips
  title: { type: String, required: true },
  description: String,
  sport: { type: String, required: true },
  tournament: String,
  matchTitle: String,
  storageKey: { type: String, required: true },   // "clips/<id>.mp4"
  thumbKey: String,                               // "thumbs/<id>.jpg"
  duration: Number,
  size: Number,
  videoCodec: String,
  // What the pipeline reported for this moment. Admin-only: with the "simulated" backend these are not real detections.
  pipeline: { filename: String, eventType: String, eventTime: Number, confidence: Number },
  published: { type: Boolean, default: false },
  publishedAt: Date,
}, opts);
clipSchema.index({ published: 1, publishedAt: -1 });
clipSchema.index({ published: 1, sport: 1, publishedAt: -1 });
clipSchema.index({ importKey: 1 }, { unique: true, sparse: true });
export const Clip = mongoose.model('Clip', clipSchema);
