import { cookies } from "next/headers";

/**
 * Server-side Authentication Helper
 * Used in Server Components/Actions to get the access token from cookies.
 */
export async function getServerAccessToken() {
  const cookieStore = await cookies();
  const token = cookieStore.get("accessToken")?.value || cookieStore.get("access_token")?.value;
  return token || null;
}

/**
 * Check if the user is authenticated on the server.
 */
export async function isServerAuthenticated() {
  const token = await getServerAccessToken();
  return !!token;
}
