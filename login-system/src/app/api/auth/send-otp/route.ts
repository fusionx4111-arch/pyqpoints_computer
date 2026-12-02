import { NextRequest, NextResponse } from 'next/server';
import { issueOtp, purgeExpiredRecords } from '@/lib/db';
import { generateOtp } from '@/lib/crypto';
import { sendOtpSms } from '@/lib/sms';
import { sendOtpEmail } from '@/lib/email';

// Simple email regex validation
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
// E.164 phone regex (e.g., +919876543210 or +15551234567)
const PHONE_REGEX = /^\+[1-9]\d{6,14}$/;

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
    const { type, identifier } = body as Record<string, unknown>;

    if (
      (type !== 'phone' && type !== 'email') ||
      typeof identifier !== 'string' ||
      !identifier.trim()
    ) {
      return NextResponse.json(
        { success: false, message: 'Missing type or identifier' },
        { status: 400 }
      );
    }

    let cleanIdentifier = identifier.trim();

    // 1. Validation
    if (type === 'email') {
      if (cleanIdentifier.length > 254 || !EMAIL_REGEX.test(cleanIdentifier)) {
        return NextResponse.json(
          { success: false, message: 'Please enter a valid email address (e.g. name@example.com)' },
          { status: 400 }
        );
      }
      cleanIdentifier = cleanIdentifier.toLowerCase();
    } else if (type === 'phone') {
      // Clean spaces and dashes
      const sanitizedPhone = cleanIdentifier.replace(/[\s()-]/g, '');
      if (!PHONE_REGEX.test(sanitizedPhone)) {
        return NextResponse.json(
          {
            success: false,
            message: 'Please enter a valid international phone number with country code (e.g. +91 98765 43210)',
          },
          { status: 400 }
        );
      }
      cleanIdentifier = sanitizedPhone;
    }

    // 2. Generate and store the hashed OTP with an atomic rate-limit reservation.
    await purgeExpiredRecords();
    const plainOtp = generateOtp();
    const issueResult = await issueOtp(cleanIdentifier, plainOtp, type);
    if (!issueResult.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: issueResult.error,
          retryAfter: issueResult.retryAfter,
        },
        { status: 429 }
      );
    }

    // 3. Dispatch via corresponding provider.
    let sendResult;
    if (type === 'phone') {
      sendResult = await sendOtpSms(cleanIdentifier, plainOtp);
    } else {
      sendResult = await sendOtpEmail(cleanIdentifier, plainOtp);
    }

    if (!sendResult.success) {
      return NextResponse.json(
        {
          success: false,
          message: 'Failed to deliver OTP. Check the delivery provider configuration and try again.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `A 6-digit verification code has been sent to ${cleanIdentifier}`,
      expiresIn: Math.floor((issueResult.expiresAt - Date.now()) / 1000),
      retryAfter: 30, // 30 seconds countdown for resend
      devOtp: process.env.NODE_ENV === 'development' ? sendResult.devOtp : undefined,
    });
  } catch (err: unknown) {
    console.error('Error in send-otp:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error while processing OTP' },
      { status: 500 }
    );
  }
}
