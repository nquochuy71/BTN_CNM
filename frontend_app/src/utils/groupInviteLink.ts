const SHORT_ID_PATTERN = /^[A-Za-z0-9]{8}$/;

const normalizeValue = (value: string) => value.trim().replace(/[)\]}>.,;]+$/, '');

export const normalizeInviteShortId = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const normalized = normalizeValue(decodeURIComponent(value));
  return SHORT_ID_PATTERN.test(normalized) ? normalized : null;
};

const extractShortIdByPattern = (value: string): string | null => {
  const text = value.trim();
  const match = text.match(/(?:^|\b|\/)(?:messages\/)?join\/([A-Za-z0-9]{8})(?=$|[/?#\s])/i);
  if (!match?.[1]) return null;
  return normalizeInviteShortId(match[1]);
};

export const extractShortIdFromInviteLink = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;

  const direct = normalizeInviteShortId(value);
  if (direct) return direct;

  const normalized = normalizeValue(value);
  const byPattern = extractShortIdByPattern(normalized);
  if (byPattern) return byPattern;

  try {
    const parsed = new URL(normalized);
    const combined = `${parsed.host}${parsed.pathname}`;
    return extractShortIdByPattern(combined);
  } catch {
    return null;
  }
};

export const extractShortIdFromInviteText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;

  const byPattern = extractShortIdByPattern(value);
  if (byPattern) return byPattern;

  const parts = value.split(/\s+/).map((part) => part.trim()).filter(Boolean);
  for (const part of parts) {
    const shortId = extractShortIdFromInviteLink(part);
    if (shortId) return shortId;
  }

  return null;
};

export const buildGroupInviteDeepLink = (shortId: string): string =>
  `zaloapp://messages/join/${shortId}`;

export const buildGroupInviteWebFallback = (shortId: string, webAppUrl?: string): string => {
  const safeBase = (webAppUrl || '').trim().replace(/\/$/, '');
  if (!safeBase) {
    return buildGroupInviteDeepLink(shortId);
  }
  return `${safeBase}/join/${shortId}`;
};

export const buildGroupInviteRoute = (shortId: string): string =>
  `/(tabs)/messages/join/${shortId}`;

export const parseShareGroupMessage = (rawContent: unknown): {
  groupName: string;
  inviteText: string;
  shortId: string | null;
  primaryLink: string;
  fallbackLink?: string;
} => {
  const content = typeof rawContent === 'string' ? rawContent : '';
  const lines = content.split('\n').map((line) => line.trim()).filter(Boolean);
  const groupName = lines[0] || 'Nhóm';
  const inviteText = lines[1] || 'Bấm vào đây để tham gia nhóm';

  const candidateLinks = lines.slice(2);
  const primaryLink = candidateLinks[0] || '';
  const fallbackLink = candidateLinks[1] || undefined;
  const shortId = extractShortIdFromInviteText(content);

  return {
    groupName,
    inviteText,
    shortId,
    primaryLink,
    fallbackLink,
  };
};
