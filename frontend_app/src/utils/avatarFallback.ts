export const AVATAR_BG_COLORS = [
    "#c00000",
    "#973f00",
    "#967000",
    "#00491b",
    "#003d36",
    "#002869",
    "#0003a1",
    "#200069",
    "#a30052",
    "#6e6e6e",
];

const AVATAR_PLACEHOLDER_PATTERNS = [
    /ui-avatars\.com/i,
    /api\.dicebear\.com/i,
    /avatar-placeholder\.jpg/i,
    /images\.unsplash\.com\/photo-1535713875002-d1d0cf377fde/i,
    /images\.unsplash\.com\/photo-1527980965255-d3b416303d12/i,
    /images\.unsplash\.com\/photo-1545996124-0501ebae84d0/i,
];

const removeDiacritics = (value: string) =>
    value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const tokenize = (value?: string) =>
    (value || "").trim().split(/\s+/).filter(Boolean);

const extractFirstAlphaNumeric = (value?: string) => {
    const normalized = removeDiacritics((value || "").trim()).toUpperCase();
    for (const char of normalized) {
        if (/^[A-Z0-9]$/.test(char)) {
            return char;
        }
    }
    return "";
};

const compactAlphaNumeric = (value?: string) =>
    removeDiacritics((value || "").trim())
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");

export interface AvatarFallbackInput {
    firstName?: string;
    lastName?: string;
    fullName?: string;
    username?: string;
    phone?: string;
    seed?: string;
}

const getFallbackSource = (input: AvatarFallbackInput) => {
    const fromNames = `${input.firstName || ""} ${input.lastName || ""}`.trim();
    return fromNames || input.fullName || input.username || "User";
};

export const normalizeAvatarUrl = (value?: string) => {
    if (typeof value !== "string") {
        return "";
    }

    const normalized = value.trim();
    if (!normalized || normalized === "null" || normalized === "undefined") {
        return "";
    }

    const isPlaceholder = AVATAR_PLACEHOLDER_PATTERNS.some((pattern) =>
        pattern.test(normalized),
    );

    return isPlaceholder ? "" : normalized;
};

export const getAvatarInitials = (input: AvatarFallbackInput) => {
    const source = getFallbackSource(input);
    const sourceTokens = tokenize(source);

    const firstToken = (input.firstName || "").trim() || sourceTokens[0] || "";
    const lastToken =
        (input.lastName || "").trim() ||
        (sourceTokens.length > 1 ? sourceTokens[sourceTokens.length - 1] : "");

    const firstInitial = extractFirstAlphaNumeric(firstToken);
    const lastInitial = extractFirstAlphaNumeric(lastToken);

    if (firstInitial && lastInitial) {
        return `${firstInitial}${lastInitial}`;
    }

    const compactFirst = compactAlphaNumeric(firstToken);
    if (compactFirst.length >= 2) {
        return compactFirst.slice(0, 2);
    }
    if (compactFirst.length === 1) {
        return compactFirst;
    }

    const compactSource = compactAlphaNumeric(source);
    if (compactSource.length >= 2) {
        return compactSource.slice(0, 2);
    }
    if (compactSource.length === 1) {
        return compactSource;
    }

    return "U";
};

export const getAvatarColorIndex = (input: AvatarFallbackInput) => {
    const digits = (input.phone || "").replace(/\D/g, "");
    if (digits.length > 0) {
        return Number(digits[digits.length - 1]) % AVATAR_BG_COLORS.length;
    }

    const hashSource =
        input.seed || input.username || getFallbackSource(input) || "user";

    let hash = 0;
    for (let i = 0; i < hashSource.length; i += 1) {
        hash = (hash * 31 + hashSource.charCodeAt(i)) % AVATAR_BG_COLORS.length;
    }

    return Math.abs(hash) % AVATAR_BG_COLORS.length;
};

export const getAvatarBackgroundColor = (input: AvatarFallbackInput) =>
    AVATAR_BG_COLORS[getAvatarColorIndex(input)];

export const getAvatarFallback = (input: AvatarFallbackInput) => ({
    initials: getAvatarInitials(input),
    backgroundColor: getAvatarBackgroundColor(input),
});
