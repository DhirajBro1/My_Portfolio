import { DeleteObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

let client: S3Client | undefined;

export function getTigrisBucketName() {
  const bucket = process.env.TIGRIS_STORAGE_BUCKET_NAME;
  if (!bucket) throw new Error('TIGRIS_STORAGE_BUCKET_NAME is not configured');
  return bucket;
}

export function getTigrisClient() {
  if (client) return client;

  const accessKeyId = process.env.TIGRIS_STORAGE_ACCESS_KEY_ID;
  const secretAccessKey = process.env.TIGRIS_STORAGE_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) throw new Error('Tigris credentials are not configured');

  client = new S3Client({
    endpoint: process.env.TIGRIS_STORAGE_ENDPOINT ?? 'https://t3.storage.dev',
    region: process.env.TIGRIS_STORAGE_REGION ?? 'auto',
    credentials: { accessKeyId, secretAccessKey },
  });
  return client;
}

export async function deleteTigrisObject(key: string) {
  await getTigrisClient().send(new DeleteObjectCommand({
    Bucket: getTigrisBucketName(),
    Key: key,
  }));
}

export async function createTigrisDownloadUrl({
  key,
  contentType,
  filename,
  disposition,
}: {
  key: string;
  contentType: string;
  filename: string;
  disposition: 'inline' | 'attachment';
}) {
  const encodedFilename = encodeURIComponent(filename);
  return getSignedUrl(getTigrisClient(), new GetObjectCommand({
    Bucket: getTigrisBucketName(),
    Key: key,
    ResponseContentType: contentType,
    ResponseContentDisposition: `${disposition}; filename*=UTF-8''${encodedFilename}`,
  }), { expiresIn: 15 * 60 });
}
