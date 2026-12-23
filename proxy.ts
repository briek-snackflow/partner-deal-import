import { NextResponse, type NextRequest } from "next/server";
import { vendorCheck } from "./lib/vendor-auth";

/**
 * Everything is for the vendor, except reading a partner's own page. Without
 * this, a partner could remove /p/<token> from its link and see every partner.
 */
export function proxy(request: NextRequest) {
  const partnerPage = request.nextUrl.pathname.startsWith("/p/");
  if (partnerPage && (request.method === "GET" || request.method === "HEAD")) return NextResponse.next();

  const check = vendorCheck(request.headers.get("authorization"));
  if (check === "ok") return NextResponse.next();
  if (check === "not configured") {
    return new NextResponse("Set ADMIN_PASSWORD to open the vendor pages.", { status: 503 });
  }
  return new NextResponse("Log in to open the vendor pages.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Partner deals", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
