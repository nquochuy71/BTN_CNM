import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_API_URL;
const ACCESS_TOKEN_COOKIE_NAMES = ["accessToken", "access_token"];

/** POST /api/auth/refresh — use httpOnly sessionId cookie to refresh access token */
export async function POST(request: NextRequest) {
  const sessionId = request.cookies.get("sessionId")?.value;

  if (!sessionId) {
    return NextResponse.json({ error: "No session" }, { status: 401 });
  }

  try {
    const backendRes = await fetch(`${BACKEND_URL}/auth/refresh-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, platform: "web" }),
    });

    if (!backendRes.ok) {
      const shouldClearSession = backendRes.status >= 400 && backendRes.status < 500;
      const errorResponse = NextResponse.json(
        { error: shouldClearSession ? "Session expired" : "Failed to refresh" },
        { status: shouldClearSession ? 401 : 502 },
      );
      if (shouldClearSession) {
        errorResponse.cookies.delete("sessionId");
        ACCESS_TOKEN_COOKIE_NAMES.forEach((cookieName) => errorResponse.cookies.delete(cookieName));
      }
      return errorResponse;
    }

    const backendData = await backendRes.json();
    const data = backendData?.data || backendData;

    if (!data?.access_token) {
      return NextResponse.json(
        { error: "No access token in response" },
        { status: 500 },
      );
    }

    // Set new access token cookie
    const response = NextResponse.json({
      access_token: data.access_token,
      loginNonce: data.loginNonce,
      payload: data.payload,
    });

    ACCESS_TOKEN_COOKIE_NAMES.forEach((cookieName) => {
      response.cookies.set(cookieName, data.access_token, {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60,
      });
    });

    return response;
  } catch {
    return NextResponse.json({ error: "Failed to refresh" }, { status: 500 });
  }
}
