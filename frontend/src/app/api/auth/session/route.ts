import { NextRequest, NextResponse } from "next/server";

const ACCESS_TOKEN_COOKIE_NAMES = ["accessToken", "access_token"];

/** GET /api/auth/session - check whether the browser still has a session cookie */
export async function GET(request: NextRequest) {
  const sessionId = request.cookies.get("sessionId")?.value;
  return NextResponse.json({ hasSession: Boolean(sessionId) });
}

/** POST /api/auth/session — save sessionId + accessToken as cookies */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { sessionId, accessToken } = body as {
    sessionId?: string;
    accessToken?: string;
  };

  if (!sessionId || !accessToken) {
    return NextResponse.json(
      { error: "sessionId and accessToken required" },
      { status: 400 },
    );
  }

  const response = NextResponse.json({ success: true });

  // sessionId — long-lived (matches refresh token TTL, e.g. 30 days)
  response.cookies.set("sessionId", sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });

  // access token — short-lived and httpOnly; client keeps only an in-memory copy.
  ACCESS_TOKEN_COOKIE_NAMES.forEach((cookieName) => {
    response.cookies.set(cookieName, accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60, // 1 hour (match JWT_ACCESS_EXPIRE)
    });
  });

  return response;
}

/** DELETE /api/auth/session — clear cookies on logout */
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete("sessionId");
  ACCESS_TOKEN_COOKIE_NAMES.forEach((cookieName) => response.cookies.delete(cookieName));
  return response;
}
