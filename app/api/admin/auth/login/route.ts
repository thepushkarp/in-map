import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  assertSameOriginCsrf,
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionToken,
  extractClientIp,
  isAdminAuthConfigured,
  recordLoginFailure,
  SESSION_TTL_SECONDS,
  verifyPassword,
} from "@/lib/admin-auth";

export async function POST(request: Request) {
  const csrf = assertSameOriginCsrf(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.message }, { status: 403 });
  }

  const config = isAdminAuthConfigured();
  if (!config.ok) {
    return NextResponse.json({ error: config.reason }, { status: 503 });
  }

  const ip = extractClientIp(request);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many failed login attempts. Please try again shortly." },
      {
        status: 429,
        headers: {
          "Retry-After": String(limit.retryAfterSeconds ?? 900),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body.password === "string") password = body.password;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!verifyPassword(password)) {
    recordLoginFailure(ip);
    // Brief constant delay to slow automated guessing
    await new Promise((resolve) => setTimeout(resolve, 250));
    return NextResponse.json(
      { error: "Incorrect password." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  clearLoginFailures(ip);
  const token = createSessionToken();
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}
