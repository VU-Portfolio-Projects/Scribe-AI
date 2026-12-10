import { NextResponse, type NextRequest } from "next/server";
import { WS_COOKIE, WS_HEADER, isWorkspaceId } from "./lib/workspace-id";

/**
 * Gives every browser its own private workspace. The workspace id is a random
 * value in an http-only cookie; it is passed to the app in a request header
 * that this proxy always overwrites, so a client can't choose it by header.
 */
export function proxy(request: NextRequest) {
  const fromCookie = request.cookies.get(WS_COOKIE)?.value;
  const id = fromCookie && isWorkspaceId(fromCookie) ? fromCookie : newWorkspaceId();
  const headers = new Headers(request.headers);
  headers.set(WS_HEADER, id);
  const res = NextResponse.next({ request: { headers } });
  // Refresh the cookie on page loads so an active workspace never expires; API calls leave it alone.
  if (id !== fromCookie || !request.nextUrl.pathname.startsWith("/api/")) {
    res.cookies.set(WS_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

function newWorkspaceId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/cleanup).*)"],
};
