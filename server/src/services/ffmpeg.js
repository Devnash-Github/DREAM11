// Thin wrappers around the ffmpeg/ffprobe CLIs (args passed as an array, never through a shell).
// Every function degrades gracefully: without ffmpeg we still store clips, just without thumbnails.
import { execFile } from 'node:child_process';
import { env } from '../config/env.js';

function run(bin, args, timeout = 120_000) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) reject(err); else resolve(stdout);
    });
  });
}

/** {duration, videoCodec} or nulls if ffprobe is unavailable/fails. */
export async function probe(file) {
  try {
    const out = await run(env.media.ffprobePath, [
      '-v', 'error', '-print_format', 'json', '-show_entries', 'format=duration:stream=codec_type,codec_name', file,
    ], 30_000);
    const data = JSON.parse(out);
    const video = (data.streams || []).find((s) => s.codec_type === 'video');
    const duration = Number(data.format?.duration);
    return { duration: Number.isFinite(duration) ? Math.round(duration * 10) / 10 : null, videoCodec: video?.codec_name || null };
  } catch {
    // Some local installs bundle ffmpeg without ffprobe. ffmpeg itself prints input metadata on stderr.
    return new Promise((resolve) => {
      execFile(env.media.ffmpegPath, ['-hide_banner', '-i', file],
        { timeout: 30_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (_err, _out, stderr) => {
          const duration = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr || '');
          const codec = /Stream[^\r\n]*Video:\s*([a-z0-9_]+)/i.exec(stderr || '');
          const seconds = duration ? Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]) : null;
          resolve({ duration: Number.isFinite(seconds) ? Math.round(seconds * 10) / 10 : null, videoCodec: codec?.[1] || null });
        });
    });
  }
}

/** Lossless remux with the index at the front, so browsers can start playing/seeking before the whole file loads. */
export async function faststart(input, output) {
  try {
    await run(env.media.ffmpegPath, ['-v', 'error', '-y', '-i', input, '-map', '0', '-c', 'copy', '-movflags', '+faststart', output]);
    return true;
  } catch {
    return false;
  }
}

/** JPEG poster frame (~720px wide) taken at `at` seconds. */
export async function thumbnail(input, output, at = 1) {
  try {
    await run(env.media.ffmpegPath, [
      '-v', 'error', '-y', '-ss', String(Math.max(0, at)), '-i', input, '-frames:v', '1', '-vf', 'scale=720:-2', '-q:v', '4', output,
    ], 60_000);
    return true;
  } catch {
    return false;
  }
}
