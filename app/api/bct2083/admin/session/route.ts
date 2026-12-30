import { NextRequest, NextResponse } from 'next/server';
import { createAcademicSession, isAcademicAdmin, passwordMatches } from '@/lib/bct2083';

export const runtime = 'nodejs';
const COOKIE_NAME = 'bct2083_admin';
const SESSION_SECONDS = 60 * 60 * 12;

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_SECONDS,
  };
}

export async function GET(request: NextRequest) {
  return NextResponse.json({ authenticated: isAcademicAdmin(request) });
}

export async function POST(request: NextRequest) {
  const expectedPassword = process.env.ADMIN_PW;
  if (!expectedPassword || !process.env.BCT2083_ADMIN_SESSION_SECRET) {
    return NextResponse.json({ error: 'Academic admin authentication is not configured' }, { status: 503 });
  }

  try {
    const body = await request.json() as { password?: unknown };
    if (typeof body.password !== 'string' || !passwordMatches(body.password, expectedPassword)) {
      return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
    }

    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(COOKIE_NAME, createAcademicSession(), cookieOptions());
    return response;
  } catch (error) {
    console.error('POST /api/bct2083/admin/session error:', error);
    return NextResponse.json({ error: 'Unable to authenticate' }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(COOKIE_NAME, '', { ...cookieOptions(), maxAge: 0 });
  return response;
}