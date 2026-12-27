import { NextResponse, type NextRequest } from 'next/server';
import { clientNetworks } from '@/lib/client-ip';
import { allowView } from '@/lib/view-limit';

/** Stops floods of requests, and adds a strict Content-Security-Policy with a fresh nonce to every page. */
export function proxy(request: NextRequest) {
  if (!allowView(clientNetworks(request.headers))) {
    return new NextResponse('Too many requests. Please try again in a minute.\nZu viele Anfragen. Bitte versuchen Sie es in einer Minute erneut.', {
      status: 429,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60' },
    });
  }
  if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.next();

  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === 'development';
  const csp = [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');

  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = { matcher: ['/((?!api/|_next/static|_next/image|fonts/|icon.svg).*)', '/api/photos/:path*'] };
