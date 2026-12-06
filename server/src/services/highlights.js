// Response shapes for source videos and clips. Public shapes carry no storage keys, filesystem paths,
// uploader ids, pipeline details or unpublished data.
import { signedMediaPath } from '../storage/media.js';

export const MEDIA_SPORTS = ['cricket', 'football', 'basketball', 'tennis', 'badminton', 'hockey', 'kabaddi', 'athletics', 'other'];

// Codecs every mainstream browser can decode in an MP4/WebM container.
const PLAYABLE = new Set(['h264', 'vp8', 'vp9', 'av1']);

const iso = (d) => (d ? new Date(d).toISOString() : null);

export function publicClip(c) {
  const id = String(c._id);
  return {
    id,
    title: c.title,
    description: c.description || '',
    sport: c.sport,
    tournament: c.tournament || null,
    matchTitle: c.matchTitle || null,
    duration: c.duration ?? null,
    publishedAt: iso(c.publishedAt),
    videoUrl: `/api/media/clip/${id}`,
    thumbnailUrl: c.thumbKey ? `/api/media/clip-thumb/${id}` : null,
  };
}

export function adminClip(c) {
  const id = String(c._id);
  return {
    id,
    sourceVideo: c.sourceVideo ? String(c.sourceVideo) : null,
    imported: Boolean(c.importKey),
    title: c.title,
    description: c.description || '',
    sport: c.sport,
    tournament: c.tournament || '',
    matchTitle: c.matchTitle || '',
    duration: c.duration ?? null,
    size: c.size ?? null,
    videoCodec: c.videoCodec || null,
    playable: c.videoCodec ? PLAYABLE.has(c.videoCodec) : null,
    pipeline: {
      eventType: c.pipeline?.eventType || null,
      eventTime: c.pipeline?.eventTime ?? null,
      confidence: c.pipeline?.confidence ?? null,
    },
    published: Boolean(c.published),
    publishedAt: iso(c.publishedAt),
    createdAt: iso(c.createdAt),
    videoUrl: signedMediaPath('clip', id),
    thumbnailUrl: c.thumbKey ? signedMediaPath('clip-thumb', id) : null,
  };
}

export function adminVideo(v) {
  const id = String(v._id);
  const p = v.processing || {};
  return {
    id,
    title: v.title,
    sport: v.sport,
    tournament: v.tournament || '',
    matchTitle: v.matchTitle || '',
    homeTeam: v.homeTeam || '',
    awayTeam: v.awayTeam || '',
    eventDate: iso(v.eventDate),
    description: v.description || '',
    originalName: v.originalName || '',
    mimeType: v.mimeType || null,
    size: v.size ?? null,
    duration: v.duration ?? null,
    status: v.status,
    clipCount: v.clipCount || 0,
    published: Boolean(v.published),
    publishedAt: iso(v.publishedAt),
    processing: {
      queuedAt: iso(p.queuedAt),
      startedAt: iso(p.startedAt),
      finishedAt: iso(p.finishedAt),
      attempts: p.attempts || 0,
      backend: p.backend || null,
      step: p.step ?? null,
      totalSteps: p.totalSteps ?? null,
      message: p.message || null,
      eventsFound: p.eventsFound ?? null,
      error: p.error || null,
    },
    createdAt: iso(v.createdAt),
    previewUrl: v.storageKey ? signedMediaPath('source', id) : null,
    thumbnailUrl: v.thumbKey ? signedMediaPath('source-thumb', id) : null,
  };
}

export function publicVideo(v) {
  const id = String(v._id);
  return {
    id,
    title: v.title,
    sport: v.sport,
    tournament: v.tournament || null,
    matchTitle: v.matchTitle || null,
    teams: [v.homeTeam, v.awayTeam].filter(Boolean),
    eventDate: iso(v.eventDate),
    description: v.description || '',
    duration: v.duration ?? null,
    uploadedAt: iso(v.createdAt),
    publishedAt: iso(v.publishedAt),
    availability: 'FULL MATCH REPLAY',
    videoUrl: `/api/media/source/${id}`,
    thumbnailUrl: v.thumbKey ? `/api/media/source-thumb/${id}` : null,
  };
}
