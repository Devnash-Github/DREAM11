
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { S3Client, HeadBucketCommand, HeadObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';

export const tigrisEnabled = env.media.mode === 'tigris';

export const tigris = tigrisEnabled
    ? new S3Client({
        endpoint: env.tigris.endpoint,
        region: env.tigris.region,
        forcePathStyle: false,
        maxAttempts: 3,
        credentials: {
            accessKeyId: env.tigris.accessKeyId,
            secretAccessKey: env.tigris.secretAccessKey,
        },
    })
    : null;

export async function testTigrisConnection() {
    if (!tigrisEnabled || !tigris) {
        throw new Error('Tigris is not configured. Check your environment variables.');
    }

    await tigris.send(
        new HeadBucketCommand({
            Bucket: env.tigris.bucket,
        }),
    );

    return true;
}

const bucket = () => {
  if (!tigris) throw new Error('Tigris storage is not configured');
  return env.tigris.bucket;
};
export const isMissing = (err) => err?.name === 'NotFound' || err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404;

export async function headObject(key) {
  try { return await tigris.send(new HeadObjectCommand({ Bucket: bucket(), Key: key })); }
  catch (err) { if (isMissing(err)) return null; throw err; }
}
export async function objectExists(key) { return Boolean(await headObject(key)); }

export async function uploadFile(key, file, contentType, metadata) {
  const upload = new Upload({ client: tigris, params: {
    Bucket: bucket(), Key: key, Body: fs.createReadStream(file), ContentType: contentType,
    ...(metadata ? { Metadata: metadata } : {}),
  }, queueSize: 3, partSize: 8 * 1024 * 1024, leavePartsOnError: false });
  await upload.done();
}

export async function hashObject(key) {
  const response = await tigris.send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  const hash = crypto.createHash('sha256');
  for await (const chunk of response.Body) hash.update(chunk);
  return hash.digest('hex');
}

export async function downloadFile(key, file) {
  const response = await tigris.send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  await pipeline(response.Body, fs.createWriteStream(file, { flags: 'wx' }));
}

export async function getObjectRange(key, start, end) {
  return tigris.send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: `bytes=${start}-${end}` }));
}

export const CLIP_URL_TTL_SECONDS = 600;

// Sign GET without a Range header so the browser can seek to any byte range.
export async function presignGetObject(key, { client = tigris, bucketName = bucket(), expiresIn = CLIP_URL_TTL_SECONDS } = {}) {
  if (!client) throw new Error('Tigris storage is not configured');
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucketName, Key: key }), { expiresIn });
}

export async function deleteObject(key) {
  await tigris.send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
