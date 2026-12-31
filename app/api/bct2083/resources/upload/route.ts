import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import {
  getAcademicCategoryNames,
  getAcademicDb,
  isAcademicAdmin,
  type ResourceRecord,
  type SubjectRecord,
} from '@/lib/bct2083';
import { createTigrisUploadUrl, getTigrisBucketName } from '@/lib/tigris';

export const runtime = 'nodejs';
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const isAdminUpload = isAcademicAdmin(request);

  try {
    const body = await request.json() as {
      title?: string;
      subjectSlug?: string;
      category?: string;
      description?: string;
      author?: string;
      fileName?: string;
      contentType?: string;
      size?: number;
    };
    const title = body.title?.trim();
    const fileName = body.fileName?.split(/[\\/]/).pop()?.trim() ?? '';
    const contentType = body.contentType ?? '';
    const size = Number(body.size);
    const category = body.category?.trim();
    const description = body.description?.trim() ?? '';
    const author = body.author?.trim() ?? '';
    const extension = fileName.toLowerCase().split('.').pop();
    const validType = (contentType === 'application/pdf' && extension === 'pdf') ||
      (contentType === 'image/jpeg' && ['jpg', 'jpeg'].includes(extension ?? '')) ||
      (contentType === 'image/png' && extension === 'png');

    if (!title || title.length > 160 || description.length > 1000 || author.length > 100 ||
        !fileName || !validType || !body.subjectSlug || !Number.isInteger(size) || size <= 0 || size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: 'Check the title, subject, file type, and file size (25 MB maximum).' }, { status: size > MAX_FILE_BYTES ? 413 : 400 });
    }

    const { db } = await getAcademicDb();
    const [subject, categoryNames] = await Promise.all([
      db.collection<SubjectRecord>('subjects').findOne({ slug: body.subjectSlug }),
      getAcademicCategoryNames(db),
    ]);
    if (!subject) return NextResponse.json({ error: 'Selected subject does not exist' }, { status: 400 });
    if (!category || !categoryNames.includes(category)) return NextResponse.json({ error: 'Selected category does not exist' }, { status: 400 });

    const resourceId = new ObjectId();
    const storedExtension = extension === 'jpeg' ? 'jpg' : extension;
    const storageKey = `bct2083/${resourceId}.${storedExtension}`;
    getTigrisBucketName();
    const uploadUrl = await createTigrisUploadUrl({ key: storageKey, contentType, size });
    const resource: Omit<ResourceRecord, '_id'> = {
      title,
      subjectSlug: subject.slug,
      subjectName: subject.name,
      subjectYear: subject.year ?? 1,
      subjectSemester: subject.semester ?? 1,
      category,
      description,
      storageProvider: 'tigris',
      storageKey,
      filename: fileName.slice(0, 180),
      contentType: contentType as ResourceRecord['contentType'],
      size,
      ...(author ? { author } : {}),
      uploadedAt: new Date(),
      status: 'uploading',
      uploadExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
      publishAfterUpload: isAdminUpload,
    };
    await db.collection('resources').insertOne({ ...resource, _id: resourceId });

    return NextResponse.json({
      id: resourceId.toHexString(),
      uploadUrl,
      headers: { 'Content-Type': contentType },
      expiresIn: 300,
    }, { status: 201 });
  } catch (error) {
    console.error('POST /api/bct2083/resources/upload error:', error);
    return NextResponse.json({ error: 'Unable to prepare the file upload. Check server storage configuration.' }, { status: 503 });
  }
}
