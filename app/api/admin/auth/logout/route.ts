import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, assertSameOriginCsrf } from "@/lib/admin-auth";

export async function POST(request: Request) {
  const csrf = assertSameOriginCsrf(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.message }, { status: 403 });
  }

  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
