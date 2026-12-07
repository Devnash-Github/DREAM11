# DREAM11 (independent prototype)

## Current sports OTT implementation (December 2026)

The current public experience is sports discovery, published full replays, published highlights, fixture information, and the SPORTY assistant. Existing movie/series routes and TMDB code remain in the repository for compatibility, but are no longer promoted in the public sports navigation. This is an independent local prototype using original DREAM11 artwork, not an official Dream11 product.

### Start locally

Start MongoDB and Redis, then the **separate** `../sport-video-AI-analysis` Flask service on port 5000. Its `config.yaml` currently selects `llm_backend: simulated`, so generated clip labels are not verified event detections. The pipeline needs `ffmpeg` on `PATH`; the Express server needs `FFMPEG_PATH` and optionally `FFPROBE_PATH` when those tools are installed outside `PATH`.

If `ffmpeg` is not installed system-wide, this workspace's Python virtual environment contains a bundled binary. In a PowerShell session, copy it to a temporary `ffmpeg.exe` before starting the pipeline and API:

```powershell
$bundled = Get-ChildItem '..\sport-video-AI-analysis\.venv\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-*.exe' | Select-Object -First 1
$ffmpegDir = Join-Path $env:TEMP 'dream11-ffmpeg-bin'
New-Item -ItemType Directory -Force $ffmpegDir | Out-Null
Copy-Item -LiteralPath $bundled.FullName -Destination (Join-Path $ffmpegDir 'ffmpeg.exe')
$env:PATH = "$ffmpegDir;$env:PATH" # set this in the pipeline terminal
$env:FFMPEG_PATH = Join-Path $ffmpegDir 'ffmpeg.exe' # set this in the API terminal
```

The pipeline also probes video duration with `ffprobe`; install it separately for accurate pipeline-side duration reporting. The API can measure MP4 duration with `ffmpeg` when `ffprobe` is unavailable.

From two more PowerShell terminals:

```powershell
cd C:\Users\Lenovo\Desktop\Dream11\jiohotstar-clone\server
npm run dev

cd C:\Users\Lenovo\Desktop\Dream11\jiohotstar-clone
npm run dev
```

Use `http://localhost:5173` for the app. `server/.env` stays local; `server/.env.example` lists configuration placeholders. The Gemini key and sync token belong only in the backend environment. Sign up normally, then grant the admin role with `npm run admin:grant -- your@email.example` from `server/`.

### Replays and clips

An admin uploads a recording through `/admin`, which retains the original, creates a processing job and imports generated clips as private drafts. An admin explicitly publishes the original replay before it appears under `/recordings`; publishing a replay does not publish its clips. Each clip needs a reviewed, factual title and an explicit publish action. Public media routes support HTTP byte ranges for seeking, and unpublished originals and clips are protected. The supplied cricket, football, hockey and athletics MP4s were uploaded through these APIs locally, processed, and published as full replays. Their 40 generated clips remain drafts pending factual review.

`GET /api/recordings` and `GET /api/recordings/:id` expose published replay metadata; `GET /api/media/source/:id` serves only published replay bytes or a signed admin preview. The legacy media table farther below predates replay publication.

### SPORTY and sports search

`POST /api/chat` retains authenticated SSE (`token`, `content`, `done`, `error`) and per-user Redis history/rate limits. SPORTY uses public sports recordings, published clips and provider fixtures. `GET /api/rag/search` searches a separate sports document collection, with Atlas vector search where available and local cosine/lexical fallback. `POST /api/internal/sync` remains token-protected. Gemini embeddings and model responses require a reachable configured Gemini API; the local Gemini embedding call returned 504 during this validation, so semantic indexing and live model chat are not verified end to end. Metadata lookup and local greetings work without Gemini.

Sporty also answers general questions through Gemini, including coding, science, writing and mathematics. Sports and mixed questions use the existing verified sports lookups. Chat history and SSE endpoints are unchanged.

See [DREAM11_PROGRESS.md](../DREAM11_PROGRESS.md) for the audit, exact test evidence and remaining limitations. Older chatbot and TMDB documentation below describes retained legacy modules and may not match the current sports-facing UI.

> Working title only. Not affiliated with, endorsed by or connected to Dream Sports or the official Dream11 app; all logos and artwork in this repo are original. Get permission from the trademark owner before showing it publicly.

Sports streaming and highlights platform: fixtures, live match info and AI-generated highlights.
Admins upload full match videos; a separate AI clipping pipeline cuts them into clips; admins review and publish; published clips appear in a reels-style Highlights feed.

> DREAM11 is not a fantasy, betting or prediction product. It is not affiliated with any league, team or broadcaster.

## Architecture

```
Browser (React/Vite :5173)
   │  /api (Vite proxy in dev)
   ▼
DREAM11 API (Express :4000) ── MongoDB (users, lists, videos, clips) · Redis (cache, rate limits)
   │  server-side only                    │
   │                                      └── server/storage/{originals,clips,thumbs}  (files on disk)
   ▼
AI clipping pipeline (Flask :5000, separate repo: ../sport-video-AI-analysis — unmodified)
```

Upload → process → publish flow:

1. Admin `POST /api/admin/videos` (metadata + declared file) → `PUT /api/admin/videos/:id/file` (raw stream, size + magic-byte checked) → stored in `storage/originals/`, status `queued`.
2. The in-process worker (one job at a time) sends the file to the pipeline `POST /api/analyze/start`, follows its SSE progress `GET /api/analyze/progress/<task>`, then downloads every clip via `GET /api/clips/download/<file>`.
3. Each clip is remuxed with `+faststart` (lossless), probed (duration/codec), thumbnailed, saved to `storage/clips/` + `storage/thumbs/`, and recorded in Mongo as an **unpublished draft**.
4. Admin previews (signed, short-lived URLs), edits metadata, publishes. Only published clips are served publicly (`/api/highlights`, `/api/media/clip/:id` with HTTP Range).

Statuses: `awaiting_upload → uploading → queued → processing → completed | failed` (failed jobs can be retried).

### Key decisions
- **No pipeline changes.** Integration uses the pipeline's existing HTTP API only.
- **One job at a time**: the pipeline writes all jobs' clips into one shared folder with colliding names (`clip_000_goal_12.mp4`).
- **Restart safety**: the pipeline keeps task state in memory, so jobs interrupted by a restart are marked `failed` with a Retry button (no fake resume).
- **`time_from`/`time_to` are always sent**: without them the pipeline's server-side path runs `ffmpeg -t 0` and extracts no frames.
- **Admin role** is an additive `role` field on `User` (default `user`), checked against the DB on every admin request; granted only via CLI.
- **Private media** (originals, draft clips) use HMAC-signed URLs, since `<video>` can't send an Authorization header.
- Originals are kept until an admin deletes them; deleting an original that has clips requires explicitly deleting the clips too. Deleting a clip never touches the original.

## Folder structure

```
jiohotstar-clone/                 (DREAM11 app; folder name kept)
├─ src/                           React frontend
│  ├─ api/            client.js (axios + refresh), highlights.js (public + admin), tmdb.js
│  ├─ components/
│  │  ├─ layout/      Sidebar, TopBar, MobileNav, Footer
│  │  ├─ highlights/  HighlightCard, ReelViewer (vertical player)
│  │  ├─ admin/       UploadPanel, ClipEditor
│  │  ├─ sports/      FixtureCard (match card), HomeHero, SportTile
│  │  └─ ui/          Logo, Rail, EmptyState, AuthLayout, ContentRow, ContentCard, …
│  ├─ constants/sports.js, hooks/useFixtures.js, hooks/useHighlights.js, utils/format.js
│  └─ pages/          Home, Sports (/explore, /sports/:sport), Live, Match, Highlights, Admin, Search,
│                     Login, Signup, Profile, Watchlist, Info, Movies, TVShows, Detail, NotFound
└─ server/
   ├─ src/routes/     admin.js, highlights.js, media.js (+ existing auth, catalog, sports, …)
   ├─ src/services/   pipeline.js (AI client), ffmpeg.js, highlights.js (response shapes), …
   ├─ src/jobs/processor.js       queue worker + restart recovery
   ├─ src/storage/media.js        safe keys, uploads, Range serving, signed URLs
   ├─ src/scripts/admin.js        grant/revoke admin
   └─ storage/                    media files (gitignored)
```

## Prerequisites
- Node.js ≥ 20.6, MongoDB, Redis (both already running locally on 27017 / 6379 here)
- ffmpeg + ffprobe on PATH (thumbnails, duration, faststart; the pipeline also needs ffmpeg)
- The pipeline repo `../sport-video-AI-analysis` with its `.venv`

## Environment
Copy `server/.env.example` to `server/.env` (existing `.env` files are never overwritten). New variables (all optional):

| Variable | Default | Purpose |
|---|---|---|
| `AI_PIPELINE_URL` | `http://127.0.0.1:5000` | Pipeline base URL (server-side only) |
| `AI_PIPELINE_BACKEND` | pipeline's own `llm_backend` | Override the analysis backend |
| `AI_PIPELINE_TIMEOUT_MINUTES` | 60 | Max time per job |
| `AI_PIPELINE_IDLE_SECONDS` | 180 | Fail if the pipeline goes silent (it sends keepalives every 30 s) |
| `MEDIA_ROOT` | `server/storage` | Where originals/clips/thumbnails live |
| `MAX_UPLOAD_MB` | 2048 | Upload size limit |
| `UPLOAD_TIMEOUT_MINUTES` | 120 | HTTP timeout for large uploads |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `ffmpeg` / `ffprobe` | Binaries |

Frontend API requests use `/api` on the current origin. Vite proxies it locally; Vercel rewrites it to the Render backend in production. Remove any old `VITE_API_URL` setting from Vercel; it is no longer read. For Google OAuth, set the backend's `FRONTEND_URL` to the exact Vercel origin and register `<FRONTEND_URL>/api/auth/google/callback` in Google Cloud Console.

## Start everything (PowerShell, three terminals)

```powershell
# 1) AI pipeline  (PYTHONUTF8 avoids a Windows console-encoding crash in the pipeline's progress prints)
cd ..\sport-video-AI-analysis
$env:PYTHONUTF8 = "1"; .\.venv\Scripts\python.exe app.py          # http://127.0.0.1:5000

# 2) API
cd jiohotstar-clone\server
npm install
npm run dev                                                         # http://localhost:4000/health

# 3) Frontend
cd jiohotstar-clone
npm install
npm run dev                                                         # http://localhost:5173
```

Make an admin (sign up in the app first):

```powershell
cd jiohotstar-clone\server
npm run admin:grant -- you@example.com     # admin:revoke / admin:list also available
```
Then log out and back in; **Admin** appears in the sidebar and account menu (`/admin`).

## Admin workflow
1. `/admin` → drag a video (MP4/MOV/WebM/MKV; H.264 MP4 plays best) → fill title, sport, tournament, match, description → **Upload & process**.
2. Watch status: Queued → Processing (step n/5 as reported by the pipeline) → Completed / Failed (Retry).
3. **Review clips**: preview each, retitle (the `simulated` backend's labels and timestamps are not real detections), set sport/tournament/match, **Publish**.
4. Published clips appear on `/highlights`, the Home "Latest highlights" rail, sport pages, and search.

## API (new endpoints; existing ones unchanged — see `server/README.md`)

| Endpoint | Access |
|---|---|
| `GET /api/highlights?sport=&tournament=&q=&page=&limit=` | public, published only, newest first |
| `GET /api/highlights/facets`, `GET /api/highlights/:id` | public, published only |
| `GET /api/media/clip/:id`, `/clip-thumb/:id` | public if published, else signed URL; Range supported |
| `GET /api/media/source/:id`, `/source-thumb/:id` | signed URL only (admin previews) |
| `GET /api/admin/status` | admin — pipeline reachability, queue + clip counts, upload limits |
| `GET/POST /api/admin/videos`, `GET/PATCH/DELETE /api/admin/videos/:id[?withClips=true]` | admin |
| `PUT /api/admin/videos/:id/file` | admin — raw body, `Content-Type` = declared type |
| `POST /api/admin/videos/:id/retry` | admin — failed jobs only |
| `GET /api/admin/clips?status=all\|published\|draft`, `PATCH/DELETE /api/admin/clips/:id` | admin |

## Testing
```powershell
cd server; npm test        # 97 tests: existing 87 + 10 highlights tests (fake pipeline speaking the real protocol)
cd ..; npm run build; npm run lint
```
End-to-end (manual): start all three services, log in as admin, upload a video, wait for **Completed**, publish a clip, open `/highlights` in a private window (guest) and play it.

## Troubleshooting
| Symptom | Cause / fix |
|---|---|
| Admin shows "AI pipeline Offline" | Start the pipeline; check `AI_PIPELINE_URL`. Queued uploads wait; failed ones can be retried. |
| Job fails: `'charmap' codec can't encode character` | Pipeline started without UTF-8 console on Windows. Start it with `$env:PYTHONUTF8="1"`. |
| Job fails: `No frames extracted` | Old DREAM11 build without `time_to`, or ffmpeg missing for the pipeline. |
| Job fails: `Interrupted: the server restarted…` | API restarted mid-job. Click Retry. |
| Clip shows "may not play in all browsers" | Source wasn't H.264/VP9/AV1; clips are stream-copied, not re-encoded. Upload H.264 MP4. |
| Admin link missing | Run `npm run admin:grant -- <email>`, then sign in again. |
| Upload 413 | Larger than `MAX_UPLOAD_MB`. |

## Known limitations
- No licensed live streams: match pages show status, score and details with an honest "stream not available" player.
- Fixture data (TheSportsDB free tier) covers yesterday→tomorrow and can be rate-limited; no team logos are available, so crests are monogram placeholders. Basketball/Kabaddi have no fixtures source.
- The pipeline's `simulated` backend picks moments at evenly spaced times; use a real vision backend in the pipeline's `config.yaml` for genuine detection.
- The pipeline keeps its own temp copies (`%TEMP%\temp_*.mp4`, `%TEMP%\clips`) indefinitely (existing pipeline behaviour).
- Single job worker per pipeline by design.

## Data sources
Fixtures: TheSportsDB. Film/series metadata and images: TMDB. Logos and artwork in this repo are original.
