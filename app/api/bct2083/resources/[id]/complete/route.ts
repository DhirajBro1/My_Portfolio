import { NextRequest, NextResponse } from 'next/server';
import { getAcademicDb, isAcademicAdmin, parseObjectId, serializeResource, type ResourceRecord } from '@/lib/bct2083';
import { deleteTigrisObject, inspectTigrisObject } from '@/lib/tigris';

export const runtime = 'nodejs';
const MAX_FILE_BYTES = 25 * 1024 * 1024;

function hasValidSignature(contentType: string, signature: Buffer) {
  if (contentType === 'application/pdf') return signature.subarray(0, 5).toString('ascii') === '%PDF-';
  if (contentType === 'image/png') return signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return contentType === 'image/jpeg' && signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const objectId = parseObjectId(id);
  if (!objectId) return NextResponse.json({ error: 'Upload session not found' }, { status: 404 });

  try {
    const { db } = await getAcademicDb();
    const resources = db.collection<ResourceRecord>('resources');
    const resource = await resources.findOne({ _id: objectId });
    if (!resource) {
      console.warn(`Tigris completion session ${id} has no MongoDB resource record`);
      return NextResponse.json({ error: 'Upload session record was not found. Start the upload again.' }, { status: 404 });
    }
    if (resource.status === 'approved' || resource.status === 'pending') {
      return NextResponse.json({ id, status: resource.status, message: 'Upload was already completed.' });
    }
    if (resource.status !== 'uploading' || resource.storageProvider !== 'tigris' || !resource.storageKey) {
      console.warn(`Tigris completion session ${id} has unexpected state: status=${resource.status ?? 'missing'}, provider=${resource.storageProvider ?? 'missing'}`);
      return NextResponse.json({ error: 'Upload session is no longer active. Start the upload again.' }, { status: 409 });
    }

    if (!resource.uploadExpiresAt || resource.uploadExpiresAt.getTime() <= Date.now()) {
      await deleteTigrisObject(resource.storageKey).catch((error) => console.error('Expired Tigris upload cleanup failed:', error));
      await resources.deleteOne({ _id: objectId, status: 'uploading' });
      return NextResponse.json({ error: 'Upload session expired. Please start again.' }, { status: 410 });
    }

    let inspected: Awaited<ReturnType<typeof inspectTigrisObject>>;
    try {
      inspected = await inspectTigrisObject(resource.storageKey);
    } catch (error) {
      console.error(`Unable to inspect Tigris upload ${id}:`, error);
      return NextResponse.json({ error: 'The uploaded file is not available yet. Retry the upload.' }, { status: 409 });
    }

    const validUpload = inspected.byteCount > 0 &&
      inspected.byteCount <= MAX_FILE_BYTES &&
      inspected.byteCount === resource.size &&
      inspected.contentType === resource.contentType &&
      hasValidSignature(resource.contentType, inspected.signature);

    if (!validUpload) {
      await deleteTigrisObject(resource.storageKey).catch((error) => console.error('Invalid Tigris upload cleanup failed:', error));
      await resources.deleteOne({ _id: objectId, status: 'uploading' });
      return NextResponse.json({ error: 'Uploaded file did not pass size, MIME type, or file-signature validation.' }, { status: 400 });
    }

    const status = resource.publishAfterUpload && isAcademicAdmin(request) ? 'approved' : 'pending';
    const result = await resources.updateOne(
      { _id: objectId, status: 'uploading' },
      {
        $set: { status, uploadedAt: new Date() },
        $unset: { uploadExpiresAt: '', publishAfterUpload: '' },
      },
    );
    if (!result.matchedCount) return NextResponse.json({ error: 'Upload session has already been completed' }, { status: 409 });

    return NextResponse.json({
      ...serializeResource({ ...resource, status, uploadedAt: new Date() }),
      status,
      message: status === 'approved' ? 'Resource uploaded' : 'Contribution received and is awaiting review',
    }, { status: 201 });
  } catch (error) {
    console.error(`POST /api/bct2083/resources/${id}/complete error:`, error);
    return NextResponse.json({ error: 'Unable to complete the resource upload' }, { status: 500 });
  }
}
