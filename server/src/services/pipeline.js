// Client for the separate AI clipping service (sport-video-AI-analysis, Flask). Uses only endpoints that
// service already exposes; nothing here assumes it shares a filesystem with us:
//   GET  /api/health                     liveness
//   GET  /api/config                     its configured llm_backend (what its own UI submits)
//   POST /api/analyze/start              multipart: video, instructions, backend, sport -> {task_id}
//   GET  /api/analyze/progress/<task_id> SSE: {step,total,message} ... then {complete,result} or {error}
//   GET  /api/clips/download/<filename>  the generated clip
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline as pipe } from 'node:stream/promises';
import { env } from '../config/env.js';

const base = () => env.pipeline.url;

export class PipelineError extends Error {}

// The pipeline's presets are floorball / hockey / soccer; they tune clip padding and the analysis prompt.
const SPORT_MAP = { football: 'soccer', hockey: 'hockey' };
export const pipelineSport = (sport) => SPORT_MAP[sport] || 'soccer';

// Plain-language instructions per sport (the pipeline passes these to its analysis backend).
const INSTRUCTIONS = {
  cricket: 'Find the key moments: wickets, boundaries, sixes, catches and run-outs.',
  football: 'Find all goals, shots, saves and penalties.',
  hockey: 'Find all goals, shots, saves and penalties.',
  tennis: 'Find the key points: aces, winners and long rallies.',
  badminton: 'Find the key points: smashes, winners and long rallies.',
  basketball: 'Find the key plays: dunks, three-pointers and blocks.',
  kabaddi: 'Find the key moments: successful raids, tackles and super raids.',
};
export const instructionsFor = (sport) => INSTRUCTIONS[sport] || 'Find the key moments: goals, shots and decisive plays.';

async function call(pathname, init = {}, timeoutMs = 15_000) {
  let res;
  try {
    res = await fetch(`${base()}${pathname}`, { ...init, signal: init.signal || AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new PipelineError(err.name === 'TimeoutError' ? 'The AI pipeline did not respond in time' : 'The AI pipeline is not reachable');
  }
  return res;
}

export async function health() {
  const res = await call('/api/health', {}, 5000).catch(() => null);
  if (!res?.ok) return { ok: false };
  const body = await res.json().catch(() => ({}));
  return { ok: body.status === 'healthy', backend: body.backend || null };
}

export async function configuredBackend() {
  if (env.pipeline.backend) return env.pipeline.backend;
  const res = await call('/api/config');
  const body = res.ok ? await res.json().catch(() => ({})) : {};
  return body.llm_backend || 'simulated';
}

/** Uploads the video and starts analysis + clipping; returns the pipeline's task id. */
export async function startJob(filePath, { uploadName, mimeType, sport, backend, duration }) {
  const form = new FormData();
  form.append('video', await fs.openAsBlob(filePath, { type: mimeType }), uploadName);
  form.append('instructions', instructionsFor(sport));
  form.append('backend', backend);
  form.append('sport', pipelineSport(sport));
  // Always send the range explicitly. Without time_to the pipeline's server-side path calls
  // extract_frames(end_time=0.0), i.e. `ffmpeg -t 0`, extracts no frames and fails with
  // "No frames extracted". (Its browser "local" mode extracts frames client-side, so it never hits this.)
  // If ffprobe couldn't read the duration, a generous upper bound is harmless: ffmpeg stops at the end.
  form.append('time_from', '0');
  form.append('time_to', String(Number.isFinite(duration) && duration > 0 ? Math.ceil(duration) : 24 * 3600));
  // Upload of a large file can take a while even on localhost; the analysis itself runs in the background.
  const res = await call('/api/analyze/start', { method: 'POST', body: form }, 30 * 60_000);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.task_id) throw new PipelineError(body.error || `The AI pipeline rejected the video (HTTP ${res.status})`);
  return String(body.task_id);
}

/**
 * Follows the SSE progress stream until the pipeline reports completion or an error.
 * onProgress gets {step, total, message}. Resolves with the pipeline's result object.
 */
export async function waitForResult(taskId, { onProgress, timeoutMs, idleTimeoutMs }) {
  const overall = AbortSignal.timeout(timeoutMs);
  const idle = new AbortController();
  let idleTimer;
  const bump = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => idle.abort(), idleTimeoutMs); };
  bump();

  try {
    const res = await fetch(`${base()}/api/analyze/progress/${encodeURIComponent(taskId)}`, {
      headers: { Accept: 'text/event-stream' },
      signal: AbortSignal.any([overall, idle.signal]),
    });
    if (!res.ok || !res.body) throw new PipelineError(`Could not follow pipeline progress (HTTP ${res.status})`);

    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of res.body) {
      bump();
      buffer += decoder.decode(chunk, { stream: true });
      let sep;
      while ((sep = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        const data = frame.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
        if (!data) continue;
        let msg;
        try { msg = JSON.parse(data); } catch { continue; }
        if (msg.keepalive) continue;
        if (msg.error) throw new PipelineError(String(msg.error));
        if (msg.complete) return msg.result || {};
        if (Number.isFinite(msg.step) || msg.message) onProgress?.({ step: msg.step, total: msg.total, message: msg.message });
      }
    }
    throw new PipelineError('The AI pipeline closed the progress stream before finishing (was it restarted?)');
  } catch (err) {
    if (err instanceof PipelineError) throw err;
    if (overall.aborted) throw new PipelineError('Processing timed out');
    if (idle.signal.aborted) throw new PipelineError('The AI pipeline stopped responding');
    throw new PipelineError('Lost connection to the AI pipeline');
  } finally {
    clearTimeout(idleTimer);
  }
}

// The pipeline names clips clip_<eventIndex>_<type>_<seconds>.mp4; anything else is refused.
const CLIP_NAME = /^clip_(\d{3,})_([A-Za-z0-9_-]{1,40})_(\d+)\.mp4$/;
export const parseClipName = (name) => {
  const m = CLIP_NAME.exec(name || '');
  return m ? { index: Number(m[1]), eventType: m[2], seconds: Number(m[3]) } : null;
};

/** Downloads one generated clip to `dest`. Returns false if the pipeline no longer has it. */
export async function downloadClip(filename, dest) {
  if (!parseClipName(filename)) throw new PipelineError('Unexpected clip filename from pipeline');
  const res = await call(`/api/clips/download/${encodeURIComponent(filename)}`, {}, 10 * 60_000);
  if (res.status === 404) return false;
  if (!res.ok || !res.body) throw new PipelineError(`Clip download failed (HTTP ${res.status})`);
  await pipe(Readable.fromWeb(res.body), fs.createWriteStream(dest));
  return true;
}
