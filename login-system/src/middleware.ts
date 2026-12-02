import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/jwt';

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const token = req.cookies.get('auth_token')?.value;
  const payload = token ? await verifySessionToken(token) : null;
  const isAuthenticated = Boolean(payload && payload.sub);

  if (pathname === '/cs' || pathname === '/cs/') {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL('/cs/index.html', req.url));
    }
    const loginUrl = new URL('/', req.url);
    loginUrl.searchParams.set('next', '/cs/index.html');
    return NextResponse.redirect(loginUrl);
  }

  if (!isAuthenticated) {
    const isHtmlOrPage = pathname.endsWith('.html') || !pathname.split('/').pop()?.includes('.');
    if (isHtmlOrPage) {
      const loginUrl = new URL('/', req.url);
      loginUrl.searchParams.set('next', `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/cs', '/cs/:path*'],
};
