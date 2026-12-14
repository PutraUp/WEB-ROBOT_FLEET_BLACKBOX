import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Pengalihan optimistik: hanya memeriksa keberadaan cookie sesi (validasi penuh tetap di DAL/server)
export function proxy(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    return NextResponse.redirect(new URL("/masuk", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dasbor/:path*",
    "/admin/:path*",
    "/katalog/tambah",
    "/kunci",
    "/keamanan",
  ],
};

export default proxy;
