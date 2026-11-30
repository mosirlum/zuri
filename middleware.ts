import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

// Three kinds of people sign in: the boss, office staff and drivers. Drivers get
// their own portal and nothing else: the admin pages and the admin API are
// closed to them here, before any page or route code runs.
export default auth((req) => {
  const { pathname } = req.nextUrl;
  const session = req.auth;
  const role = (session?.user as any)?.role;
  const isApi = pathname.startsWith("/api/");

  if (pathname.startsWith("/api/admin")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (role === "driver") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/driver")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (role !== "driver") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.next();
  }
  if (isApi) return NextResponse.next();

  if (pathname.startsWith("/admin")) {
    if (!session) return NextResponse.redirect(new URL("/login", req.url));
    if (role === "driver") return NextResponse.redirect(new URL("/driver", req.url));
  }

  if (pathname.startsWith("/driver")) {
    if (!session) return NextResponse.redirect(new URL("/login", req.url));
    if (role !== "driver") return NextResponse.redirect(new URL("/admin", req.url));
  }

  if (pathname === "/login" && session) {
    return NextResponse.redirect(new URL(role === "driver" ? "/driver" : "/admin", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/admin/:path*", "/driver/:path*", "/login", "/api/admin/:path*", "/api/driver/:path*"],
};
