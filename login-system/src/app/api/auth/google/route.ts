import { NextRequest, NextResponse } from 'next/server';
import { OAuth2Client } from 'google-auth-library';
import { findOrCreateUser } from '@/lib/db';
import { signSessionToken } from '@/lib/crypto';

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return NextResponse.json(
        { success: false, message: 'Content-Type must be application/json' },
        { status: 415 }
      );
    }

    const googleClientId = (
      process.env.GOOGLE_CLIENT_ID ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      ''
    ).trim();

    const client = googleClientId ? new OAuth2Client(googleClientId) : null;
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 });
    }
    const credentialValue =
      body && typeof body === 'object'
        ? (body as Record<string, unknown>).credential
        : undefined;
    const credential = typeof credentialValue === 'string' ? credentialValue : '';

    let email = '';
    let name = '';
    let picture = '';

    if (credential) {
      if (!googleClientId || !client) {
        return NextResponse.json(
          {
            success: false,
            message: 'Google Client ID is not configured on the server. Please check your environment variables.',
          },
          { status: 500 }
        );
      }

      // Verify Google ID Token securely on server
      const ticket = await client
        .verifyIdToken({
          idToken: credential,
          audience: googleClientId,
        })
        .catch(() => null);
      if (!ticket) {
        return NextResponse.json(
          { success: false, message: 'Invalid Google authentication credential.' },
          { status: 401 }
        );
      }

      const payload = ticket.getPayload();
      if (!payload || !payload.email || !payload.email_verified) {
        return NextResponse.json(
          { success: false, message: 'Google account email is not verified.' },
          { status: 401 }
        );
      }

      email = payload.email;
      name = payload.name || payload.email.split('@')[0];
      picture = payload.picture || '';
    } else {
      return NextResponse.json(
        { success: false, message: 'Missing Google authentication credential' },
        { status: 400 }
      );
    }

    // Link or create user with verified email
    const user = await findOrCreateUser({
      email,
      name,
      avatar: picture,
      authMethod: 'google',
    });

    const token = await signSessionToken(user);

    const response = NextResponse.json({
      success: true,
      message: `Signed in as ${user.name}`,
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
    console.error('Error verifying Google Auth:', err);
    return NextResponse.json(
      {
        success: false,
        message: 'Google authentication could not be completed.',
      },
      { status: 500 }
    );
  }
}
