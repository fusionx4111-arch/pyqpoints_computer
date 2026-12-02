import { NextRequest, NextResponse } from 'next/server';
import { verifyOtp, findOrCreateUser, purgeExpiredRecords } from '@/lib/db';
import { signSessionToken } from '@/lib/crypto';

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return NextResponse.json(
        { success: false, message: 'Content-Type must be application/json' },
        { status: 415 }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 });
    }
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 });
    }
    const { type, identifier, otp } = body as Record<string, unknown>;

    if (
      (type !== 'phone' && type !== 'email') ||
      typeof identifier !== 'string' ||
      typeof otp !== 'string' ||
      !identifier.trim() ||
      !otp.trim()
    ) {
      return NextResponse.json(
        { success: false, message: 'Missing type, identifier, or OTP code' },
        { status: 400 }
      );
    }

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return NextResponse.json(
        { success: false, message: 'Verification code must be exactly 6 numeric digits' },
        { status: 400 }
      );
    }

    let cleanIdentifier = identifier.trim();
    if (type === 'email') {
      cleanIdentifier = cleanIdentifier.toLowerCase();
      if (
        cleanIdentifier.length > 254 ||
        !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanIdentifier)
      ) {
        return NextResponse.json({ success: false, message: 'Please enter a valid email address' }, { status: 400 });
      }
    } else {
      cleanIdentifier = cleanIdentifier.replace(/[\s()-]/g, '');
      if (!/^\+[1-9]\d{6,14}$/.test(cleanIdentifier)) {
        return NextResponse.json({ success: false, message: 'Please enter a valid international phone number' }, { status: 400 });
      }
    }

    // 1. Verify OTP with attempt limits and expiry check
    await purgeExpiredRecords();
    const verification = await verifyOtp(cleanIdentifier, cleanOtp, type);

    if (!verification.success) {
      return NextResponse.json(
        {
          success: false,
          message: verification.error || 'Invalid OTP code',
          remainingAttempts: verification.remainingAttempts,
        },
        { status: 400 }
      );
    }

    // 2. Find or create user account (Account linking prevented duplicates)
    const user = await findOrCreateUser({
      email: type === 'email' ? cleanIdentifier : undefined,
      phone: type === 'phone' ? cleanIdentifier : undefined,
      authMethod: type,
    });

    // 3. Create secure signed JWT
    const token = await signSessionToken(user);

    // 4. Set secure HTTP-only cookie
    const response = NextResponse.json({
      success: true,
      message: 'Authentication successful! Redirecting...',
      user,
    });

    response.cookies.set('auth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    return response;
  } catch (err: unknown) {
    console.error('Error in verify-otp:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error during verification' },
      { status: 500 }
    );
  }
}
