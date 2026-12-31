import { createHmac, timingSafeEqual } from 'node:crypto';
import { GridFSBucket, ObjectId } from 'mongodb';
import type { NextRequest } from 'next/server';
import clientPromise from './mongodb';
import { deleteTigrisObject } from './tigris';
import { ACADEMIC_FILE_MIME_TYPES, RESOURCE_CATEGORIES } from '@/app/BCT2083/constants';

export { RESOURCE_CATEGORIES };

export type ResourceCategory = string;

export interface SubjectRecord {
  _id: ObjectId;
  name: string;
  slug: string;
  code: string;
  description: string;
  year?: number;
  semester?: number;
  createdAt: Date;
}

export interface ResourceRecord {
  _id: ObjectId;
  title: string;
  subjectSlug: string;
  subjectName: string;
  subjectYear?: number;
  subjectSemester?: number;
  status?: 'uploading' | 'pending' | 'approved' | 'deleting';
  uploadExpiresAt?: Date;
  publishAfterUpload?: boolean;
  category: ResourceCategory;
  description: string;
  fileId?: ObjectId;
  storageProvider?: 'gridfs' | 'tigris';
  storageKey?: string;
  filename: string;
  contentType: (typeof ACADEMIC_FILE_MIME_TYPES)[number];
  size: number;
  author?: string;
  uploadedAt: Date;
}

export const SAMPLE_SUBJECTS = [
  { name: 'Engineering Mathematics I', code: 'MTH 101', description: 'Core mathematics for first-year engineering.' },
  { name: 'Computer Programming', code: 'CSC 101', description: 'Programming fundamentals and problem solving.' },
  { name: 'Engineering Physics', code: 'PHY 101', description: 'Principles of physics applied to engineering.' },
  { name: 'Basic Electrical Engineering', code: 'EEE 101', description: 'Electrical circuits and foundational concepts.' },
  { name: 'Workshop Technology', code: 'ME 101', description: 'Workshop practice, tools and manufacturing basics.' },
];

let indexesPromise: Promise<void> | undefined;

export async function getAcademicDb() {
  const client = await clientPromise;
  const db = client.db(process.env.MONGODB_DB ?? 'portfolio');

  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection('subjects').createIndex({ slug: 1 }, { unique: true }),
      db.collection('resources').createIndex({ subjectSlug: 1, category: 1, uploadedAt: -1 }),
      db.collection('resources').createIndex({ uploadedAt: -1 }),
      db.collection('resources').createIndex({ title: 'text', description: 'text' }),
      db.collection('announcements').createIndex({ createdAt: -1 }),
      db.collection('categories').createIndex({ name: 1 }, { unique: true }),
    ]).then(() => undefined).catch((error: unknown) => {
      indexesPromise = undefined;
      throw error;
    });
  }
  await indexesPromise;

  return { db, bucket: new GridFSBucket(db) };
}

export function slugify(value: string) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function sessionSignature(expiresAt: string, secret: string) {
  return createHmac('sha256', secret).update(expiresAt).digest('hex');
}

export function createAcademicSession() {
  const secret = process.env.BCT2083_ADMIN_SESSION_SECRET;
  if (!secret) throw new Error('BCT2083_ADMIN_SESSION_SECRET is not configured');

  const expiresAt = String(Date.now() + 1000 * 60 * 60 * 12);
  return `${expiresAt}.${sessionSignature(expiresAt, secret)}`;
}

export function isAcademicAdmin(request: NextRequest) {
  const secret = process.env.BCT2083_ADMIN_SESSION_SECRET;
  if (!secret) return false;

  const token = request.cookies.get('bct2083_admin')?.value;
  if (!token) return false;

  const [expiresAt, signature] = token.split('.');
  if (!expiresAt || !signature || Number(expiresAt) <= Date.now()) return false;

  const expected = sessionSignature(expiresAt, secret);
  const receivedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length && timingSafeEqual(receivedBuffer, expectedBuffer);
}

export function passwordMatches(password: string, expected: string) {
  const passwordBuffer = Buffer.from(password);
  const expectedBuffer = Buffer.from(expected);
  return passwordBuffer.length === expectedBuffer.length && timingSafeEqual(passwordBuffer, expectedBuffer);
}

export function serializeSubject(subject: SubjectRecord, resourceCount = 0) {
  return {
    id: String(subject._id),
    name: subject.name,
    slug: subject.slug,
    code: subject.code,
    description: subject.description,
    year: subject.year ?? 1,
    semester: subject.semester ?? 1,
    resourceCount,
  };
}

export function serializeResource(resource: ResourceRecord) {
  const fileType = resource.contentType === 'application/pdf'
    ? 'PDF'
    : resource.contentType === 'image/jpeg' ? 'JPEG' : 'PNG';
  return {
    id: String(resource._id),
    title: resource.title,
    subjectSlug: resource.subjectSlug,
    subjectName: resource.subjectName,
    subjectYear: resource.subjectYear ?? 1,
    subjectSemester: resource.subjectSemester ?? 1,
    category: resource.category,
    description: resource.description,
    fileType,
    contentType: resource.contentType,
    fileSize: resource.size,
    uploadedAt: resource.uploadedAt.toISOString(),
    author: resource.author ?? null,
    previewUrl: `/api/bct2083/resources/${resource._id}/file?disposition=inline`,
    downloadUrl: `/api/bct2083/resources/${resource._id}/file?disposition=attachment`,
  };
}

export async function getAcademicCategoryNames(db: import('mongodb').Db) {
  const custom = await db.collection<{ name: string }>('categories').find().sort({ name: 1 }).toArray();
  return [...new Set([...RESOURCE_CATEGORIES, ...custom.map((category) => category.name)])];
}

export async function deleteResourceFile(resource: Pick<ResourceRecord, 'storageProvider' | 'storageKey' | 'fileId'>, bucket: GridFSBucket) {
  if (resource.storageProvider === 'tigris') {
    if (!resource.storageKey) throw new Error('Tigris resource is missing its object key');
    await deleteTigrisObject(resource.storageKey);
    return;
  }
  if (!resource.fileId) throw new Error('GridFS resource is missing its file ID');
  await bucket.delete(resource.fileId);
}

export function parseObjectId(value: string) {
  return ObjectId.isValid(value) ? new ObjectId(value) : null;
}