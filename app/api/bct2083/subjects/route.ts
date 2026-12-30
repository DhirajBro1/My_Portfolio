import { NextRequest, NextResponse } from 'next/server';
import {
  getAcademicDb,
  isAcademicAdmin,
  SAMPLE_SUBJECTS,
  serializeSubject,
  slugify,
  type SubjectRecord,
} from '@/lib/bct2083';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { db } = await getAcademicDb();
    const subjects = db.collection<Omit<SubjectRecord, '_id'>>('subjects');
    if (await subjects.countDocuments() === 0) {
      const now = new Date();
      await subjects.insertMany(SAMPLE_SUBJECTS.map((subject) => ({
        ...subject,
        slug: slugify(`year-1-semester-1-${subject.name}`),
        year: 1,
        semester: 1,
        createdAt: now,
      })));
    }

    const [records, counts] = await Promise.all([
      subjects.find().sort({ year: 1, semester: 1, name: 1 }).toArray(),
      db.collection('resources').aggregate<{ _id: string; count: number }>([
        { $match: { $and: [{ $or: [{ status: 'approved' }, { status: { $exists: false } }] }, { status: { $ne: 'deleting' } }] } },
        { $group: { _id: '$subjectSlug', count: { $sum: 1 } } },
      ]).toArray(),
    ]);
    const countBySlug = new Map(counts.map(({ _id, count }) => [_id, count]));
    return NextResponse.json(records.map((subject) => serializeSubject(subject, countBySlug.get(subject.slug) ?? 0)));
  } catch (error) {
    console.error('GET /api/bct2083/subjects error:', error);
    return NextResponse.json({ error: 'Unable to load subjects' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!isAcademicAdmin(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json() as { name?: string; code?: string; description?: string; year?: number; semester?: number };
    const name = body.name?.trim();
    const code = body.code?.trim() ?? '';
    const description = body.description?.trim() ?? '';
    const year = Number(body.year ?? 1);
    const semester = Number(body.semester ?? 1);
    const slug = name ? slugify(`year-${year}-semester-${semester}-${name}`) : '';
    if (!name || !slug || name.length > 100 || code.length > 30 || description.length > 400 ||
      !Number.isInteger(year) || year < 1 || year > 5 || !Number.isInteger(semester) || semester < 1 || semester > 2) {
      return NextResponse.json({ error: 'Enter a valid subject name, code and description' }, { status: 400 });
    }

    const { db } = await getAcademicDb();
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await db.collection<SubjectRecord>('subjects').findOne({
      name: { $regex: `^${escapedName}$`, $options: 'i' },
      $and: [
        { $or: [{ year }, { year: { $exists: false } }] },
        { $or: [{ semester }, { semester: { $exists: false } }] },
      ],
    });
    if (duplicate) return NextResponse.json({ error: 'That subject already exists in this year and semester' }, { status: 409 });
    const subject: Omit<SubjectRecord, '_id'> = { name, code, description, slug, year, semester, createdAt: new Date() };
    const result = await db.collection('subjects').insertOne(subject);
    return NextResponse.json({ ...subject, id: String(result.insertedId), resourceCount: 0 }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'A subject with that name already exists' }, { status: 409 });
    }
    console.error('POST /api/bct2083/subjects error:', error);
    return NextResponse.json({ error: 'Unable to create subject' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAcademicAdmin(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const slug = request.nextUrl.searchParams.get('slug');
  if (!slug) return NextResponse.json({ error: 'Subject slug is required' }, { status: 400 });

  try {
    const { db } = await getAcademicDb();
    if (await db.collection('resources').countDocuments({ subjectSlug: slug, status: { $ne: 'deleting' } })) {
      return NextResponse.json({ error: 'Move or delete this subject’s resources before removing it' }, { status: 409 });
    }
    const result = await db.collection('subjects').deleteOne({ slug });
    if (!result.deletedCount) return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/bct2083/subjects error:', error);
    return NextResponse.json({ error: 'Unable to delete subject' }, { status: 500 });
  }
}