import { getServerAccessToken } from "./auth.server";

const API_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_API_URL || "http://localhost:8080/api/v1";

/**
 * Fetch conversations for the current user on the server.
 */
export async function getServerConversations() {
  const token = await getServerAccessToken();
  if (!token) return null;

  try {
    const res = await fetch(`${API_BASE_URL}/conversations/by-user`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      next: { revalidate: 0 }, // Disable caching for real-time list
    });

    if (!res.ok) return null;
    return await res.json();
  } catch (error) {
    console.error("Error fetching conversations on server:", error);
    return null;
  }
}
