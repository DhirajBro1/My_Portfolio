import { NextRequest, NextResponse } from 'next/server';
import { deleteResourceFile, getAcademicCategoryNames, getAcademicDb, isAcademicAdmin, parseObjectId, type ResourceRecord, type SubjectRecord } from '@/lib/bct2083';

export const runtime = 'nodejs';

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isAcademicAdmin(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await context.params;
  const objectId = parseObjectId(id);
  if (!objectId) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });

  try {
    const body = await request.json() as Partial<Pick<ResourceRecord, 'title' | 'category' | 'description' | 'author' | 'subjectSlug'>>;
    const title = body.title?.trim();
    const description = body.description?.trim() ?? '';
    const author = body.author?.trim() ?? '';
    if (!title || title.length > 160 || description.length > 1000 || author.length > 100 ||
        !body.subjectSlug) {
      return NextResponse.json({ error: 'Complete the required resource fields' }, { status: 400 });
    }

    const { db } = await getAcademicDb();
    if (!(await getAcademicCategoryNames(db)).includes(body.category ?? '')) return NextResponse.json({ error: 'Selected category does not exist' }, { status: 400 });
    const subject = await db.collection<SubjectRecord>('subjects').findOne({ slug: body.subjectSlug });
    if (!subject) return NextResponse.json({ error: 'Selected subject does not exist' }, { status: 400 });
    const update = {
      title,
      description,
      category: body.category,
      subjectSlug: subject.slug,
      subjectName: subject.name,
      subjectYear: subject.year ?? 1,
      subjectSemester: subject.semester ?? 1,
      ...(author ? { author } : { author: null }),
    };
    const result = await db.collection('resources').updateOne(
      { _id: objectId, status: { $ne: 'deleting' } },
      { $set: update },
    );
    if (!result.matchedCount) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
    const resource = await db.collection<ResourceRecord>('resources').findOne({ _id: objectId });
    return NextResponse.json(resource ? { ...resource, id: String(resource._id) } : { success: true });
  } catch (error) {
    console.error(`PUT /api/bct2083/resources/${id} error:`, error);
    return NextResponse.json({ error: 'Unable to update resource' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isAcademicAdmin(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await context.params;
  const objectId = parseObjectId(id);
  if (!objectId) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });

  try {
    const body = await request.json() as { action?: string };
    const { db, bucket } = await getAcademicDb();
    const resources = db.collection<ResourceRecord>('resources');
    if (body.action === 'approve') {
      const result = await resources.updateOne({ _id: objectId, status: 'pending' }, { $set: { status: 'approved', reviewedAt: new Date() } });
      if (!result.matchedCount) return NextResponse.json({ error: 'Pending contribution not found' }, { status: 404 });
      return NextResponse.json({ success: true, status: 'approved' });
    }
    if (body.action === 'reject') {
      const contribution = await resources.findOneAndUpdate({ _id: objectId, status: 'pending' }, { $set: { status: 'deleting' } }, { returnDocument: 'after' });
      if (!contribution) return NextResponse.json({ error: 'Pending contribution not found' }, { status: 404 });
      try {
        await deleteResourceFile(contribution, bucket);
      } catch (error) {
        await resources.updateOne({ _id: objectId }, { $set: { status: 'pending' } }).catch(() => undefined);
        console.error(`Stored file delete failed for rejected contribution ${id}:`, error);
        return NextResponse.json({ error: 'Could not remove the submitted file' }, { status: 502 });
      }
      await resources.deleteOne({ _id: objectId, status: 'deleting' });
      return NextResponse.json({ success: true, status: 'rejected' });
    }
    return NextResponse.json({ error: 'Unsupported moderation action' }, { status: 400 });
  } catch (error) {
    console.error(`PATCH /api/bct2083/resources/${id} error:`, error);
    return NextResponse.json({ error: 'Unable to review contribution' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isAcademicAdmin(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await context.params;
  const objectId = parseObjectId(id);
  if (!objectId) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });

  try {
    const { db, bucket } = await getAcademicDb();
    const resources = db.collection<ResourceRecord>('resources');
    const resource = await resources.findOneAndUpdate(
      { _id: objectId, status: { $ne: 'deleting' } } as never,
      { $set: { status: 'deleting' } },
      { returnDocument: 'after' },
    );
    if (!resource) return NextResponse.json({ error: 'Resource not found' }, { status: 404 });

    try {
      await deleteResourceFile(resource, bucket);
    } catch (error) {
      await resources.updateOne({ _id: objectId }, { $unset: { status: '' } }).catch((rollbackError) => {
        console.error('Unable to restore resource after GridFS deletion failure:', rollbackError);
      });
      console.error(`Stored file delete failed for resource ${id}:`, error);
      return NextResponse.json({ error: 'Document file could not be removed; the resource remains available' }, { status: 502 });
    }

    const deletion = await resources.deleteOne({ _id: objectId, status: 'deleting' });
    if (!deletion.deletedCount) {
      console.error(`Resource file was removed, but resource metadata ${id} remains marked for cleanup`);
      return NextResponse.json({ error: 'File removed; metadata cleanup is pending' }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(`DELETE /api/bct2083/resources/${id} error:`, error);
    return NextResponse.json({ error: 'Unable to delete resource' }, { status: 500 });
  }
}