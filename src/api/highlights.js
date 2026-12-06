// Highlights (public) and admin clip-management API. All calls go through the shared axios client,
// so auth headers and the refresh-on-401 interceptor apply to the admin calls automatically.
import { api, API_URL } from './client';

// Media URLs from the API are origin-relative ("/api/media/..."). In dev Vite proxies /api; in production
// VITE_API_URL points at the API origin, so prefix that origin.
const API_ORIGIN = API_URL.replace(/\/api\/?$/, '');
export const mediaUrl = (path) => (path ? `${API_ORIGIN}${path}` : null);

// ── Public ──────────────────────────────────────────────────────────────────────────────────────
export const getHighlights = (params = {}, config = {}) => api.get('/highlights', { params, ...config }).then((r) => r.data);
export const getHighlight = (id) => api.get(`/highlights/${id}`).then((r) => r.data);
export const getHighlightFacets = () => api.get('/highlights/facets').then((r) => r.data);
export const getRecordings = (params = {}) => api.get('/recordings', { params }).then((r) => r.data);
export const getRecording = (id) => api.get(`/recordings/${id}`).then((r) => r.data);

// ── Admin ───────────────────────────────────────────────────────────────────────────────────────
export const adminStatus = () => api.get('/admin/status').then((r) => r.data);
export const adminVideos = () => api.get('/admin/videos').then((r) => r.data);
export const adminVideo = (id) => api.get(`/admin/videos/${id}`).then((r) => r.data);
export const adminClips = (status = 'all') => api.get('/admin/clips', { params: { status } }).then((r) => r.data);
export const updateVideo = (id, body) => api.patch(`/admin/videos/${id}`, body).then((r) => r.data.video);
export const retryVideo = (id) => api.post(`/admin/videos/${id}/retry`).then((r) => r.data.video);
export const deleteVideo = (id, withClips = false) => api.delete(`/admin/videos/${id}`, { params: withClips ? { withClips: 'true' } : {} });
export const updateClip = (id, body) => api.patch(`/admin/clips/${id}`, body).then((r) => r.data);
export const deleteClip = (id) => api.delete(`/admin/clips/${id}`);

/**
 * Two-step upload: create the record (metadata + declared file), then stream the raw file.
 * Returns the video record; `onProgress(0..1)` reports real bytes sent.
 */
export async function uploadVideo(file, meta, { mimeType = file.type, onProgress, signal } = {}) {
  const { data } = await api.post('/admin/videos', {
    ...meta, fileName: file.name, fileSize: file.size, mimeType,
  });
  // The upload URL is "/api/admin/videos/<id>/file"; the axios baseURL already ends in /api.
  const path = data.uploadUrl.replace(/^\/api/, '');
  const res = await api.put(path, file, {
    headers: { 'Content-Type': mimeType },
    onUploadProgress: (e) => e.total && onProgress?.(e.loaded / e.total),
    signal,
    timeout: 0,
  });
  return res.data.video;
}
