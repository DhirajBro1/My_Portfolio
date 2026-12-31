import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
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

export async function createTigrisUploadUrl({ key, contentType, size }: { key: string; contentType: string; size: number }) {
  return getSignedUrl(getTigrisClient(), new PutObjectCommand({
    Bucket: getTigrisBucketName(),
    Key: key,
    ContentType: contentType,
    ContentLength: size,
  }), { expiresIn: 5 * 60 });
}

export async function inspectTigrisObject(key: string) {
  const client = getTigrisClient();
  const bucket = getTigrisBucketName();
  const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  const byteCount = head.ContentLength ?? 0;
  const contentType = head.ContentType ?? '';
  const signatureLength = contentType === 'application/pdf' ? 5 : contentType === 'image/png' ? 8 : 3;
  const result = await client.send(new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    Range: `bytes=0-${signatureLength - 1}`,
  }));
  if (!result.Body) throw new Error('Uploaded file could not be read');
  const signature = Buffer.from(await result.Body.transformToByteArray());
  return { byteCount, contentType, signature };
}
