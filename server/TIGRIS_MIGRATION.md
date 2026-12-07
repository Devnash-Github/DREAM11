# Tigris media migration

## Local setup

Use Node 20.6 or newer. Copy `.env.example` to `.env`, fill in the existing app variables, and keep `MEDIA_STORAGE=local` for local development. The local source folder defaults to `Dream11/highlight`; migration also scans `Dream11/test-videos`. Set `HIGHLIGHT_ROOT` or `REPLAY_ROOT` if those folders are elsewhere. Install dependencies with `npm ci`, then start with `npm run dev`. FFmpeg and FFprobe on `PATH` provide duration metadata and JPEG thumbnails. The AI clipping service is optional for playing imported media.

## Tigris and Render

Create a **private** `dream11-videos` bucket. Configure Render with `MEDIA_STORAGE=tigris`, `TIGRIS_ENDPOINT=https://t3.storage.dev`, `TIGRIS_REGION=auto`, `TIGRIS_BUCKET=dream11-videos`, `TIGRIS_ACCESS_KEY_ID`, and `TIGRIS_SECRET_ACCESS_KEY`. Keep the existing MongoDB, Redis, JWT, frontend URL, and other required variables. Do not add Tigris credentials to Vercel or the frontend. `MEDIA_ROOT` remains a writable temporary directory; FFmpeg and uploads use it only while working. Install FFmpeg and FFprobe on Render if thumbnails and AI jobs are needed.

The production process validates all five Tigris variables at startup. A private bucket is essential because media authorization happens at the existing `/api/media` routes. Deploy the backend after the migration has registered records and uploaded objects.

Run `node --env-file=.env src/scripts/checkTigris.js` to verify bucket access, upload, download, Range, and deletion with one temporary object. It does not touch MongoDB.

## Migration

From `server`, run `npm run videos:dry-run`. This only lists the source files and sizes and requires no production credentials or database access. Review the list before running a real migration. The real command is `npm run videos:migrate` with `.env` containing the intended MongoDB URI, `MEDIA_STORAGE=tigris`, and Tigris settings. **Do not run the real command until the dry run has been reviewed and approved.** FFmpeg is required for thumbnails; set `FFMPEG_PATH` if it is not on `PATH`. The command checks FFmpeg and bucket access before any database writes, uploads missing objects, and creates or updates records with stable `importKey` values. New records start unpublished; existing publication choices are preserved. Existing objects are checked for size and SHA-256 before reuse, including a content hash when checksum metadata is absent. A mismatch fails that item without overwriting it. Newly uploaded, unreferenced objects are cleaned up after failed thumbnail generation or database registration. Re-running retries failures without making duplicate records. Local source files are never deleted.

The script reports created, updated, skipped, uploaded, and failed counts and exits with an error if any item failed. It uses original folder names for highlight titles and human-readable names for replays. Check these titles in the admin UI after import and edit them as needed.

## Verify and roll back

After migration, check the reported counts: 14 highlights and 4 replays for the current source folders. Review the new records and explicitly publish approved items in the admin UI. Then check `/api/highlights?sport=cricket`, `football`, and `hockey`, plus `/api/recordings`. Play a clip and a replay in the deployed frontend, seek into each, and verify their thumbnails. A valid Range request to a published media URL should return `206`; an invalid range should return `416`. Unpublished items must remain inaccessible without signed preview URLs.

Before the real migration, take a MongoDB backup. To roll back the application, deploy the prior backend version and restore that backup if records were modified. Tigris objects can remain in the private bucket during rollback; deleting objects before restoring the database can leave broken records. The migration never deletes local originals.
