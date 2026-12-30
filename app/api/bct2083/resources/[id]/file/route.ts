import { NextRequest, NextResponse } from 'next/server';
import { Readable } from 'node:stream';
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
    if (resource.status === 'pending' && !isAcademicAdmin(request)) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });

    const disposition = request.nextUrl.searchParams.get('disposition') === 'attachment' ? 'attachment' : 'inline';
    const downloadStream = bucket.openDownloadStream(resource.fileId);
    downloadStream.on('error', (error) => console.error(`GridFS read failed for ${id}:`, error));
    const safeName = encodeURIComponent(resource.filename || `${resource.title}.${resource.contentType === 'application/pdf' ? 'pdf' : resource.contentType === 'image/jpeg' ? 'jpg' : 'png'}`);
    return new Response(Readable.toWeb(downloadStream) as ReadableStream, {
      headers: {
        'Content-Type': resource.contentType,
        'Content-Disposition': `${disposition}; filename*=UTF-8''${safeName}`,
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