import { NextRequest, NextResponse } from 'next/server';
import { Upload } from '@aws-sdk/lib-storage';
import { deleteTigrisObject, getTigrisBucketName, getTigrisClient } from '@/lib/tigris';
import {
  getAcademicDb,
  getAcademicCategoryNames,
  isAcademicAdmin,
  serializeResource,
  type ResourceRecord,
  type SubjectRecord,
} from '@/lib/bct2083';

export const runtime = 'nodejs';
const PAGE_SIZE = 24;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(request: NextRequest) {
  try {
    const { db } = await getAcademicDb();
    const { searchParams } = request.nextUrl;
    const pendingOnly = searchParams.get('status') === 'pending';
    if (pendingOnly && !isAcademicAdmin(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const query = searchParams.get('q')?.trim().slice(0, 100);
    const category = searchParams.get('category');
    const subject = searchParams.get('subject');
    const sort = searchParams.get('sort') === 'oldest' ? 1 : -1;
    const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);
    const filter: Record<string, unknown> = pendingOnly
      ? { status: 'pending' }
      : { $and: [{ $or: [{ status: 'approved' }, { status: { $exists: false } }] }, { status: { $ne: 'deleting' } }] };

    if (query) filter.title = { $regex: escapeRegex(query), $options: 'i' };
    if (category && (await getAcademicCategoryNames(db)).includes(category)) filter.category = category;
    if (subject) filter.subjectSlug = subject;

    const resources = db.collection<ResourceRecord>('resources');
    const categoryCountsPromise = searchParams.get('categoryStats') === 'true'
      ? resources.aggregate<{ _id: string; count: number }>([
        { $match: { $and: [{ $or: [{ status: 'approved' }, { status: { $exists: false } }] }, { status: { $ne: 'deleting' } }, ...(subject ? [{ subjectSlug: subject }] : [])] } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]).toArray()
      : Promise.resolve(undefined);
    const recentCountPromise = searchParams.get('stats') === 'true'
      ? resources.countDocuments({ ...filter, uploadedAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } })
      : Promise.resolve(undefined);
    const [items, total, recentCount, categoryCounts] = await Promise.all([
      resources.find(filter).sort({ uploadedAt: sort }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
      resources.countDocuments(filter),
      recentCountPromise,
      categoryCountsPromise,
    ]);

    return NextResponse.json({
      data: items.map(serializeResource),
      total,
      page,
      pageSize: PAGE_SIZE,
      totalPages: Math.ceil(total / PAGE_SIZE),
      ...(recentCount !== undefined ? { recentCount } : {}),
      ...(categoryCounts !== undefined ? { categoryCounts: categoryCounts.map(({ _id, count }) => ({ category: _id, count })) } : {}),
    });
  } catch (error) {
    console.error('GET /api/bct2083/resources error:', error);
    return NextResponse.json({ error: 'Unable to load resources' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const isAdminUpload = isAcademicAdmin(request);

  const contentLength = Number(request.headers.get('content-length'));
  const maxBytes = 25 * 1024 * 1024;
  const fileName = decodeURIComponent(request.headers.get('x-file-name') ?? '');
  let metadata: { title?: string; subjectSlug?: string; category?: string; description?: string; author?: string };
  try {
    metadata = JSON.parse(decodeURIComponent(request.headers.get('x-resource-metadata') ?? ''));
  } catch {
    return NextResponse.json({ error: 'Invalid resource metadata' }, { status: 400 });
  }

  const title = metadata.title?.trim();
  const description = metadata.description?.trim() ?? '';
  const author = metadata.author?.trim() ?? '';
  if (!request.body) return NextResponse.json({ error: 'File body is required' }, { status: 400 });
  if (!fileName) return NextResponse.json({ error: 'File name is required' }, { status: 400 });
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return NextResponse.json({ error: 'File must be smaller than 25 MB' }, { status: 413 });
  }
  const contentType = request.headers.get('content-type')?.split(';')[0] ?? '';
  const fileExtension = fileName.toLowerCase().split('.').pop();
  const validType = (contentType === 'application/pdf' && fileExtension === 'pdf') ||
    (contentType === 'image/jpeg' && ['jpg', 'jpeg'].includes(fileExtension ?? '')) ||
    (contentType === 'image/png' && fileExtension === 'png');
  if (!validType) {
    return NextResponse.json({ error: 'Upload a PDF, JPEG or PNG file' }, { status: 415 });
  }
  if (!title || title.length > 160 || description.length > 1000 || author.length > 100 ||
      !metadata.subjectSlug) {
    return NextResponse.json({ error: 'Complete the required resource fields' }, { status: 400 });
  }

  try {
    const { db } = await getAcademicDb();
    const subject = await db.collection<SubjectRecord>('subjects').findOne({ slug: metadata.subjectSlug });
    if (!subject) return NextResponse.json({ error: 'Selected subject does not exist' }, { status: 400 });
    if (!(await getAcademicCategoryNames(db)).includes(metadata.category ?? '')) return NextResponse.json({ error: 'Selected category does not exist' }, { status: 400 });

    const { ObjectId } = await import('mongodb');
    const { Readable, Transform } = await import('node:stream');
    const resourceId = new ObjectId();
    const extension = fileExtension === 'jpeg' ? 'jpg' : fileExtension;
    const storageKey = `bct2083/${resourceId}.${extension}`;
    let bytes = 0;
    let prefix = Buffer.alloc(0);
    const validator = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > maxBytes) return callback(new Error('File must be smaller than 25 MB'));
        const signatureLength = contentType === 'application/pdf' ? 5 : contentType === 'image/png' ? 8 : 3;
        if (prefix.length < signatureLength) prefix = Buffer.concat([prefix, chunk]).subarray(0, signatureLength);
        callback(null, chunk);
      },
      flush(callback) {
        if (bytes === 0) return callback(new Error('File is empty'));
        const validSignature = contentType === 'application/pdf'
          ? prefix.toString('ascii') === '%PDF-'
          : contentType === 'image/png'
            ? prefix.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            : prefix[0] === 0xff && prefix[1] === 0xd8 && prefix[2] === 0xff;
        if (!validSignature) return callback(new Error('File content does not match its declared type'));
        callback();
      },
    });

    let bucketName: string;
    let s3Client;
    try {
      bucketName = getTigrisBucketName();
      s3Client = getTigrisClient();
    } catch (error) {
      console.error('Tigris storage configuration error:', error);
      return NextResponse.json({ error: 'Tigris storage is not configured on the server' }, { status: 503 });
    }

    try {
      const fileStream = Readable.fromWeb(request.body as import('node:stream/web').ReadableStream).pipe(validator);
      await new Upload({
        client: s3Client,
        params: {
          Bucket: bucketName,
          Key: storageKey,
          Body: fileStream,
          ContentType: contentType,
          Metadata: { portal: 'bct2083', 'resource-id': String(resourceId) },
        },
        queueSize: 2,
        partSize: 5 * 1024 * 1024,
        leavePartsOnError: false,
      }).done();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'File upload failed';
      await deleteTigrisObject(storageKey).catch(() => undefined);
      const isFileValidationError = message.includes('25 MB') || message.includes('File is empty') || message.includes('File content');
      console.error('Tigris upload failed:', error);
      return NextResponse.json({ error: isFileValidationError ? message : 'Unable to upload file to storage' }, {
        status: message.includes('25 MB') ? 413 : isFileValidationError ? 400 : 502,
      });
    }

    const resource: Omit<ResourceRecord, '_id'> = {
      title,
      subjectSlug: subject.slug,
      subjectName: subject.name,
      subjectYear: subject.year ?? 1,
      subjectSemester: subject.semester ?? 1,
      category: metadata.category as ResourceRecord['category'],
      description,
      storageProvider: 'tigris',
      storageKey,
      filename: fileName.slice(0, 180),
      contentType: contentType as ResourceRecord['contentType'],
      size: bytes,
      ...(author ? { author } : {}),
      uploadedAt: new Date(),
      status: isAdminUpload ? 'approved' : 'pending',
    };

    try {
      await db.collection('resources').insertOne({ ...resource, _id: resourceId });
      return NextResponse.json({
        ...serializeResource({ ...resource, _id: resourceId }),
        status: resource.status,
        message: isAdminUpload ? 'Resource uploaded' : 'Contribution received and is awaiting review',
      }, { status: 201 });
    } catch (error) {
      await deleteTigrisObject(storageKey).catch((cleanupError) => console.error('Tigris cleanup failed after metadata insert error:', cleanupError));
      throw error;
    }
  } catch (error) {
    console.error('POST /api/bct2083/resources error:', error);
    return NextResponse.json({ error: 'Unable to save resource' }, { status: 500 });
  }
}