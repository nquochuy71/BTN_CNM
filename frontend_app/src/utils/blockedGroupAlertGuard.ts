const blockedAlertSeenAt = new Map<string, number>();

const DEFAULT_DEDUPE_WINDOW_MS = 4000;

export const shouldShowBlockedGroupAlert = (
  conversationId: string,
  dedupeWindowMs: number = DEFAULT_DEDUPE_WINDOW_MS,
): boolean => {
  const normalizedId = String(conversationId || '').trim();
  if (!normalizedId) return true;

  const now = Date.now();
  const lastSeenAt = blockedAlertSeenAt.get(normalizedId) || 0;

  if (now - lastSeenAt < dedupeWindowMs) {
    return false;
  }

  blockedAlertSeenAt.set(normalizedId, now);
  return true;
};

export const clearBlockedGroupAlertGuard = (conversationId: string): void => {
  const normalizedId = String(conversationId || '').trim();
  if (!normalizedId) return;
  blockedAlertSeenAt.delete(normalizedId);
};
