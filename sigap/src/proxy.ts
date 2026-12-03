import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { getSessionSecret } from "@/lib/session";

const secret = getSessionSecret();

// Paths a guest may open without being sent to the login form. The public
// landing page is rendered at "/" via a rewrite (see below) so the marketing
// URL stays clean while authenticated users still get the dashboard.
const PUBLIC_PATHS = new Set(["/login", "/register", "/landing", "/force-2fa"]);

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get("linmas_session")?.value;

  let valid = false;
  if (token) {
    try {
      await jwtVerify(token, secret);
      valid = true;
    } catch {
      valid = false;
    }
  }

  if (!valid) {
    if (pathname === "/") {
      // Guests see the public landing page without changing the URL.
      return NextResponse.rewrite(new URL("/landing", request.url));
    }
    if (!PUBLIC_PATHS.has(pathname)) {
      const url = new URL("/login", request.url);
      url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
  }

  // Note: redirecting a signed-in user away from /login is handled by the login
  // page via getSessionUser(), which also checks token revocation server-side.
  // Doing it here on signature alone would loop when a token has been revoked.
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|verify|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
