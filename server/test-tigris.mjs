
import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3';

const client = new S3Client({
    endpoint: process.env.TIGRIS_ENDPOINT,
    region: process.env.TIGRIS_REGION,
    forcePathStyle: true,
    credentials: {
        accessKeyId: process.env.TIGRIS_ACCESS_KEY_ID,
        secretAccessKey: process.env.TIGRIS_SECRET_ACCESS_KEY,
    },
});

try {
    await client.send(
        new HeadBucketCommand({
            Bucket: process.env.TIGRIS_BUCKET,
        }),
    );

    console.log('SUCCESS: Tigris bucket connected!');
} catch (error) {
    console.log('Error name:', error.name);
    console.log('Error message:', error.message);
    console.log('HTTP status:', error.$metadata?.httpStatusCode);
    console.log('Request ID:', error.$metadata?.requestId);
    console.log('Cause:', error.cause?.message);
}
