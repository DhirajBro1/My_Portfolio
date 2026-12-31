import { NextRequest, NextResponse } from 'next/server';
import { Readable } from 'node:stream';
import { createTigrisDownloadUrl } from '@/lib/tigris';
import { getAcademicDb, isAcademicAdmin, parseObjectId, type ResourceRecord } from '@/lib/bct2083';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const objectId = parseObjectId(id);
  if (!objectId) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });

  try {
    const { db, bucket } = await getAcademicDb();
    const resource = await db.collection<ResourceRecord>('resources').findOne({
      _id: objectId,
      status: { $ne: 'deleting' },
    } as never);
    if (!resource) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
    if (resource.status === 'uploading' || resource.status === 'deleting') return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
    if (resource.status === 'pending' && !isAcademicAdmin(request)) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });

    const disposition = request.nextUrl.searchParams.get('disposition') === 'attachment' ? 'attachment' : 'inline';
    const extension = resource.contentType === 'application/pdf' ? 'pdf' : resource.contentType === 'image/jpeg' ? 'jpg' : 'png';
    const safeName = resource.filename || `${resource.title}.${extension}`;
    if (resource.storageProvider === 'tigris') {
      if (!resource.storageKey) return NextResponse.json({ error: 'Resource file is unavailable' }, { status: 404 });
      const signedUrl = await createTigrisDownloadUrl({
        key: resource.storageKey,
        contentType: resource.contentType,
        filename: safeName,
        disposition,
      });
      return NextResponse.redirect(signedUrl, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    if (!resource.fileId) return NextResponse.json({ error: 'Resource file is unavailable' }, { status: 404 });

    const downloadStream = bucket.openDownloadStream(resource.fileId);
    downloadStream.on('error', (error) => console.error(`GridFS read failed for ${id}:`, error));
    return new Response(Readable.toWeb(downloadStream) as ReadableStream, {
      headers: {
        'Content-Type': resource.contentType,
        'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(safeName)}`,
        'Content-Length': String(resource.size),
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error(`GET /api/bct2083/resources/${id}/file error:`, error);
    return NextResponse.json({ error: 'Unable to retrieve this document' }, { status: 500 });
  }
}