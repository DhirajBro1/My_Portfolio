import { NextRequest, NextResponse } from 'next/server';
import { createAcademicSession, passwordMatches } from '@/lib/bct2083';

const COOKIE_NAME = 'bct2083_admin';
const SESSION_SECONDS = 60 * 60 * 12;

export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();
    const correctPassword = process.env.ADMIN_PW;

    if (!correctPassword || !process.env.BCT2083_ADMIN_SESSION_SECRET) {
      return NextResponse.json(
        { error: 'Admin authentication is not configured' },
        { status: 503 }
      );
    }

    if (typeof password === 'string' && passwordMatches(password, correctPassword) && process.env.BCT2083_ADMIN_SESSION_SECRET) {
      const response = NextResponse.json({ success: true });
      response.cookies.set(COOKIE_NAME, createAcademicSession(), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: SESSION_SECONDS,
      });
      return response;
    }

    return NextResponse.json(
      { error: 'Invalid password' },
      { status: 401 }
    );
  } catch {
    return NextResponse.json(
      { error: 'Server error' },
      { status: 500 }
    );
  }
}
