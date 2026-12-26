import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export const publicRoutes = [
  '/',
  '/login',
  '/signup',
  '/join',
  '/approve',
  '/card',
  '/skill.md',
  '/about',
  '/privacy',
  '/terms',
  '/delete-account',
  '/robots.txt',
  '/sitemap.xml',
  '/api/firebase-config',
  '/api/auth',
  '/api/board-access/board',
  '/api/board-access/request',
  '/getting-started',
];

export function isPublicRoute(pathname: string) {
  return publicRoutes.some(route => {
    if (route.endsWith('*')) {
      const prefix = route.slice(0, -1);
      return pathname.startsWith(prefix);
    }
    return pathname === route || pathname.startsWith(route + '/');
  });
}

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Canonical host is www.getanban.com; send apex traffic there permanently.
  const host = request.headers.get("host")?.split(":")[0].toLowerCase();
  if (host === "getanban.com") {
    const url = request.nextUrl.clone();
    url.hostname = "www.getanban.com";
    url.port = "";
    return NextResponse.redirect(url, 308);
  }

  // Always allow static file requests (public/ assets like logo.png, og-image.png, etc.)
  if (/\.(png|svg|jpg|jpeg|gif|webp|ico|xml|json|txt|webmanifest)$/i.test(pathname)) {
    return NextResponse.next();
  }

  // Content negotiation for /join/[token]: return JSON for curl/AI agents
  const joinMatch = pathname.match(/^\/join\/([^/]+)$/);
  if (joinMatch) {
    const accept = request.headers.get('accept') || '';
    if (!accept.includes('text/html')) {
      const token = joinMatch[1];
      const url = request.nextUrl.clone();
      url.pathname = '/api/board-access/join-info';
      url.searchParams.set('shareToken', token);
      return NextResponse.rewrite(url);
    }
  }

  // OG link previews: rewrite unauthenticated /boards/[id] requests to the
  // OG route handler so crawlers (Telegram, Twitter, Slack) see OG tags
  // instead of a 307 redirect to /login.
  const boardMatch = pathname.match(/^\/boards\/([^/]+)$/);
  if (boardMatch) {
    const hasAuth = request.cookies.get('firebase-auth-token')?.value;
    if (!hasAuth) {
      const url = request.nextUrl.clone();
      url.pathname = `/api/og/board/${boardMatch[1]}`;
      return NextResponse.rewrite(url);
    }
  }

  // Check if auth is disabled via environment variable
  const authDisabled = process.env.DISABLE_AUTH === 'true';

  if (authDisabled) {
    // Auth disabled - allow all requests through
    return NextResponse.next();
  }

  // Check if the current path is a public route
  const isPublicRouteRequest = isPublicRoute(pathname);

  // Public routes pass through
  if (isPublicRouteRequest) {
    return NextResponse.next();
  }

  // Protected routes require firebase-auth-token cookie
  const token = request.cookies.get('firebase-auth-token')?.value;

  if (!token) {
    // Redirect to login if no token is present — preserve the original
    // path + query in ?next= so login can return the user where they
    // were going (validated as a relative path before use; see
    // lib/auth/return-url.ts).
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  // Valid token, allow access
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};