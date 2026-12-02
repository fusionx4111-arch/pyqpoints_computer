import { NextResponse } from 'next/server';
import { getRecentDevMessages } from '@/lib/email';

export async function GET() {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ success: false }, { status: 404 });
  }

  const messages = getRecentDevMessages();
  return NextResponse.json({
    success: true,
    messages,
  });
}
