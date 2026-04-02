import { NextRequest, NextResponse } from "next/server";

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

  // accessToken — short-lived, readable by JS for axios
  response.cookies.set("accessToken", accessToken, {
    httpOnly: false, // Readable by JS (axios interceptor)
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60, // 1 hour (match JWT_ACCESS_EXPIRE)
  });

  return response;
}

/** DELETE /api/auth/session — clear cookies on logout */
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete("sessionId");
  response.cookies.delete("accessToken");
  return response;
}
