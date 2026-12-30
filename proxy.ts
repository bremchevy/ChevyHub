import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isUnlocked } from "@/lib/auth";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/api/")) return NextResponse.next();
  if (pathname.startsWith("/api/auth/pin")) return NextResponse.next();
  if (!isUnlocked(request)) {
    return NextResponse.json(
      { error: "PIN required", code: "PIN_REQUIRED" },
      { status: 401 },
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
