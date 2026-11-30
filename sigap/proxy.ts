import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { getSessionSecret } from "@/lib/session";

const secret = getSessionSecret();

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

  if (!valid && pathname !== "/login" && pathname !== "/register" && pathname !== "/verify") {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  // Note: redirecting a signed-in user away from /login is handled by the login
  // page via getSessionUser(), which also checks token revocation server-side.
  // Doing it here on signature alone would loop when a token has been revoked.
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|verify|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
