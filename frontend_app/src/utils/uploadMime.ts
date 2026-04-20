const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/mp4",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  ogv: "video/ogg",
  "3gp": "video/3gpp",
};

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/bmp": "bmp",
  "image/tiff": "tiff",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/x-matroska": "mkv",
  "video/x-msvideo": "avi",
  "video/ogg": "ogv",
  "video/3gpp": "3gp",
};

const getExtensionFromPath = (rawPath?: string): string => {
  if (!rawPath) return "";

  const trimmed = String(rawPath).trim();
  if (!trimmed) return "";

  const withoutQuery = trimmed.split("?")[0];
  const decoded = decodeURIComponent(withoutQuery);
  const fileName = decoded.split("/").pop() || "";
  const extension = fileName.includes(".")
    ? fileName.split(".").pop() || ""
    : "";

  return extension.toLowerCase();
};

const normalizeMime = (rawMimeType?: string): string => {
  if (!rawMimeType) return "";

  return String(rawMimeType).split(";")[0].trim().toLowerCase();
};

export const inferMimeTypeFromPath = (path?: string): string | null => {
  const extension = getExtensionFromPath(path);
  if (!extension) return null;

  return MIME_BY_EXTENSION[extension] || null;
};

export const inferExtensionFromMimeType = (
  mimeType?: string,
  fallbackExtension = "jpg",
): string => {
  const normalized = normalizeMime(mimeType);
  if (!normalized) return fallbackExtension;

  return EXTENSION_BY_MIME[normalized] || fallbackExtension;
};

export const normalizePickerMimeType = (asset: any): string => {
  const normalizedExplicitMime = normalizeMime(asset?.mimeType);
  if (normalizedExplicitMime.includes("/")) {
    return normalizedExplicitMime;
  }

  const inferredFromName =
    inferMimeTypeFromPath(asset?.fileName) || inferMimeTypeFromPath(asset?.uri);
  if (inferredFromName) {
    return inferredFromName;
  }

  if (asset?.type === "video") {
    return "video/mp4";
  }

  return "image/jpeg";
};

export const buildFallbackUploadFileName = (
  prefix: string,
  asset: any,
  options?: {
    index?: number;
    fallbackExtension?: string;
  },
): string => {
  const existingFileName = String(asset?.fileName || "").trim();
  if (existingFileName) {
    return existingFileName;
  }

  const fallbackExtension = options?.fallbackExtension || "jpg";
  const mimeType = normalizePickerMimeType(asset);
  const extension = inferExtensionFromMimeType(mimeType, fallbackExtension);
  const safePrefix = String(prefix || "upload").replace(/[^a-zA-Z0-9-_]/g, "-");

  if (typeof options?.index === "number") {
    return `${safePrefix}-${Date.now()}-${options.index}.${extension}`;
  }

  return `${safePrefix}-${Date.now()}.${extension}`;
};
