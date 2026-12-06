
import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3';
import { env } from '../config/env.js';

export const tigrisEnabled = env.tigris.enabled;

export const tigris = tigrisEnabled
    ? new S3Client({
        endpoint: env.tigris.endpoint,
        region: env.tigris.region,
        forcePathStyle: false,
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
