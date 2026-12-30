import { NextRequest, NextResponse } from 'next/server';
import { RESOURCE_CATEGORIES } from '@/app/BCT2083/constants';
import { getAcademicCategoryNames, getAcademicDb, isAcademicAdmin, slugify } from '@/lib/bct2083';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { db } = await getAcademicDb();
    const custom = await db.collection<{ name: string; slug: string }>('categories').find().sort({ name: 1 }).toArray();
    return NextResponse.json([
      ...RESOURCE_CATEGORIES.map((name) => ({ name, slug: slugify(name), builtIn: true })),
      ...custom.map(({ name, slug }) => ({ name, slug, builtIn: false })),
    ]);
  } catch (error) {
    console.error('GET /api/bct2083/categories error:', error);
    return NextResponse.json({ error: 'Unable to load categories' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!isAcademicAdmin(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await request.json() as { name?: string };
    const name = body.name?.trim().replace(/\s+/g, ' ');
    if (!name || name.length > 60) return NextResponse.json({ error: 'Enter a category name of up to 60 characters' }, { status: 400 });
    const { db } = await getAcademicDb();
    if ((await getAcademicCategoryNames(db)).some((item) => item.toLowerCase() === name.toLowerCase())) {
      return NextResponse.json({ error: 'That category already exists' }, { status: 409 });
    }
    const category = { name, slug: slugify(name), createdAt: new Date() };
    await db.collection('categories').insertOne(category);
    return NextResponse.json({ ...category, builtIn: false }, { status: 201 });
  } catch (error) {
    console.error('POST /api/bct2083/categories error:', error);
    return NextResponse.json({ error: 'Unable to create category' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAcademicAdmin(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const slug = request.nextUrl.searchParams.get('slug');
  if (!slug) return NextResponse.json({ error: 'Category slug is required' }, { status: 400 });
  try {
    const { db } = await getAcademicDb();
    const category = await db.collection<{ name: string; slug: string }>('categories').findOne({ slug });
    if (!category) return NextResponse.json({ error: 'Custom category not found' }, { status: 404 });
    if (await db.collection('resources').countDocuments({ category: category.name, status: { $ne: 'deleting' } })) {
      return NextResponse.json({ error: 'Move or delete resources in this category before removing it' }, { status: 409 });
    }
    await db.collection('categories').deleteOne({ _id: category._id });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/bct2083/categories error:', error);
    return NextResponse.json({ error: 'Unable to delete category' }, { status: 500 });
  }
}