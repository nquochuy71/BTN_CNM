import Constants from "expo-constants";
import * as FileSystemLegacy from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import axiosClient from "../api/axiosClient";
import { API_CONFIG } from "../config/api.config";

export type ChatUploadResult = {
  url: string;
  publicId: string;
  fileName: string;
  fileSize: number;
  mediaType: "IMAGE" | "VIDEO" | "RAW";
};

export type ChatUploadFile = {
  uri: string;
  name: string;
  type: string;
};

type UploadPath = "/upload" | "/upload-multiple";
type AnyRecord = Record<string, any>;

class ChatUploadService {
  private readonly endpoint = "/chat";

  private sanitizeFileName(fileName: string): string {
    const cleaned = String(fileName || "")
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
      .replace(/\s+/g, " ")
      .trim();

    return cleaned || `chat-upload-${Date.now()}`;
  }

  private normalizeUploadUri(uri: string): string {
    if (!uri) return uri;

    // Android sometimes returns absolute paths without scheme.
    // Prepend file:// to avoid RN XHR multipart failures.
    if (Platform.OS === "android" && uri.startsWith("/")) {
      return `file://${uri}`;
    }

    return uri;
  }

  private shouldCacheBeforeUpload(file: ChatUploadFile, uri: string): boolean {
    if (Platform.OS !== "android") {
      return false;
    }

    if (uri.startsWith("content://")) {
      return true;
    }

    const normalizedType = String(file.type || "").toLowerCase();
    return normalizedType.startsWith("image/") || normalizedType.startsWith("video/");
  }

  private extractHostFromValue(value?: string | null): string | null {
    if (!value) return null;

    const normalized = String(value).trim();
    if (!normalized) return null;

    const parseCandidates = /^[a-z][a-z0-9+.-]*:\/\//i.test(normalized)
      ? [normalized]
      : [
        normalized,
        `http://${normalized}`,
        `https://${normalized}`,
        `exp://${normalized}`,
      ];

    for (const candidate of parseCandidates) {
      try {
        const parsed = new URL(candidate);
        if (parsed.hostname) {
          return parsed.hostname;
        }
      } catch {
        // Continue with next candidate.
      }
    }

    const withoutScheme = normalized.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
    const hostWithPort = withoutScheme.split("/")[0];
    const host = hostWithPort.split(":")[0];
    return host || null;
  }

  private getUploadBaseUrls(): string[] {
    const baseUrls = [
      String(axiosClient.defaults.baseURL || ""),
      String(API_CONFIG.API_BASE_URL || ""),
    ].filter(Boolean);

    const extraBaseUrls = String(process.env.EXPO_PUBLIC_API_CANDIDATE_URLS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    const runtimeHostSources = [
      (Constants as any)?.expoConfig?.hostUri,
      (Constants as any)?.manifest2?.extra?.expoClient?.hostUri,
      (Constants as any)?.manifest?.debuggerHost,
      (Constants as any)?.manifest?.hostUri,
      (Constants as any)?.expoGoConfig?.debuggerHost,
      (Constants as any)?.linkingUri,
      process.env.EXPO_PUBLIC_DEVICE_IP,
      ...String(process.env.EXPO_PUBLIC_API_CANDIDATE_HOSTS || "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    ];

    const runtimeHosts = runtimeHostSources
      .map((source) => this.extractHostFromValue(source))
      .filter((host): host is string => Boolean(host));

    const urls = [...baseUrls, ...extraBaseUrls];

    if (runtimeHosts.length > 0) {
      baseUrls.forEach((baseUrl) => {
        try {
          const parsed = new URL(baseUrl);
          const port = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
          runtimeHosts.forEach((host) => {
            urls.push(`${parsed.protocol}//${host}:${port}${parsed.pathname}`);
          });
        } catch {
          // Ignore malformed URL and keep existing candidates.
        }
      });
    }

    if (Platform.OS === "android") {
      baseUrls.forEach((baseUrl) => {
        try {
          const parsed = new URL(baseUrl);
          const port = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
          if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
            urls.push(`${parsed.protocol}//10.0.2.2:${port}${parsed.pathname}`);
            urls.push(`${parsed.protocol}//10.0.3.2:${port}${parsed.pathname}`);
          }
        } catch {
          // Ignore malformed URL and keep existing candidates.
        }
      });
    }

    return Array.from(new Set(urls));
  }

  private async uploadWithNativeFileSystemFallback(
    path: UploadPath,
    file: ChatUploadFile,
    fieldName: "file" | "files",
  ): Promise<ChatUploadResult[]> {
    if (Platform.OS !== "android" || typeof FileSystemLegacy.uploadAsync !== "function") {
      throw new Error("Native file upload fallback unavailable");
    }

    const token = await SecureStore.getItemAsync("access_token");
    const uploadBaseUrls = this.getUploadBaseUrls();
    let lastError: any = null;

    for (const baseUrl of uploadBaseUrls) {
      const endpoint = `${baseUrl}${this.endpoint}${path}`;

      try {
        const uploadResult = await FileSystemLegacy.uploadAsync(endpoint, file.uri, {
          uploadType: FileSystemLegacy.FileSystemUploadType.MULTIPART,
          fieldName,
          mimeType: file.type || "application/octet-stream",
          httpMethod: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        const payload = this.parsePayload(uploadResult?.body || "");
        if (uploadResult.status < 200 || uploadResult.status >= 300) {
          const error: any = new Error(
            (payload && typeof payload === "object" && ((payload as any).message || (payload as any).error)) ||
            `Upload failed with status ${uploadResult.status}`,
          );
          error.response = {
            status: uploadResult.status,
            data: payload,
          };
          throw error;
        }

        return this.normalizeUploadResults(payload);
      } catch (error: any) {
        lastError = error;
        console.warn("[ChatUploadService] native upload fallback failed", {
          endpoint,
          uri: file.uri,
          fileName: file.name,
          type: file.type,
          message: error?.message,
          code: error?.code,
          status: error?.response?.status,
          response: error?.response?.data,
        });
      }
    }

    throw lastError || new Error("Native upload fallback failed");
  }

  private isNetworkError(error: any): boolean {
    if (!error || error?.response) return false;

    const code = String(error?.code || "").toUpperCase();
    const message = String(error?.message || "").toLowerCase();

    return (
      code === "ERR_NETWORK" ||
      message.includes("network error") ||
      message.includes("network request failed")
    );
  }

  private parsePayload(raw: string) {
    if (!raw) return null;

    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  private unwrapEnvelope(payload: any): any {
    if (!payload || typeof payload !== "object") {
      return payload;
    }

    const maybeEnvelope = payload as AnyRecord;
    if (
      Object.prototype.hasOwnProperty.call(maybeEnvelope, "data") &&
      (Object.prototype.hasOwnProperty.call(maybeEnvelope, "statusCode") ||
        Object.prototype.hasOwnProperty.call(maybeEnvelope, "timestamp"))
    ) {
      return maybeEnvelope.data;
    }

    return payload;
  }

  private inferMediaType(input: any): "IMAGE" | "VIDEO" | "RAW" {
    const mediaType = String(input?.mediaType || input?.type || "")
      .trim()
      .toUpperCase();

    if (mediaType === "IMAGE" || mediaType === "VIDEO" || mediaType === "RAW") {
      return mediaType;
    }

    const mime = String(input?.mimeType || input?.mimetype || "").toLowerCase();
    if (mime.startsWith("image/")) return "IMAGE";
    if (mime.startsWith("video/")) return "VIDEO";

    const fileName = String(input?.fileName || input?.name || "").toLowerCase();
    if (/\.(png|jpe?g|gif|webp|bmp|heic|heif|svg)$/.test(fileName)) return "IMAGE";
    if (/\.(mp4|mov|avi|mkv|webm|m4v|3gp)$/.test(fileName)) return "VIDEO";

    return "RAW";
  }

  private toUploadResult(item: any): ChatUploadResult {
    const source = this.unwrapEnvelope(item) as AnyRecord;

    const url =
      source?.url ||
      source?.secure_url ||
      source?.location ||
      source?.fileUrl ||
      source?.file_url ||
      "";

    if (!url) {
      throw new Error("Upload response missing url");
    }

    const fileName =
      source?.fileName ||
      source?.originalname ||
      source?.name ||
      source?.originalName ||
      `upload-${Date.now()}`;

    const fileSizeRaw = source?.fileSize ?? source?.size ?? 0;
    const fileSize = Number.isFinite(Number(fileSizeRaw)) ? Number(fileSizeRaw) : 0;

    return {
      url: String(url),
      publicId: String(source?.publicId || source?.public_id || source?.key || ""),
      fileName: String(fileName),
      fileSize,
      mediaType: this.inferMediaType(source),
    };
  }

  private normalizeUploadResults(payload: any): ChatUploadResult[] {
    const unwrapped = this.unwrapEnvelope(payload);

    if (Array.isArray(unwrapped)) {
      return unwrapped.map((item) => this.toUploadResult(item));
    }

    if (!unwrapped) {
      return [];
    }

    return [this.toUploadResult(unwrapped)];
  }

  private async uploadWithFetchFallback(
    path: UploadPath,
    files: ChatUploadFile[],
    fieldName: "file" | "files",
  ): Promise<ChatUploadResult[]> {
    const token = await SecureStore.getItemAsync("access_token");
    const uploadBaseUrls = this.getUploadBaseUrls();
    let lastError: any = null;

    for (const baseUrl of uploadBaseUrls) {
      const formData = new FormData();
      files.forEach((file) => {
        formData.append(fieldName, this.toFormDataFile(file));
      });

      const endpoint = `${baseUrl}${this.endpoint}${path}`;

      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          body: formData,
        });

        const raw = await response.text();
        const payload = this.parsePayload(raw);

        if (!response.ok) {
          const error: any = new Error(
            (payload && typeof payload === "object" && ((payload as any).message || (payload as any).error)) ||
              `Upload failed with status ${response.status}`,
          );
          error.response = {
            status: response.status,
            data: payload,
          };
          throw error;
        }

        return this.normalizeUploadResults(payload);
      } catch (error: any) {
        lastError = error;
        console.warn("[ChatUploadService] fetch fallback failed", {
          endpoint,
          message: error?.message,
          code: error?.code,
          status: error?.response?.status,
          response: error?.response?.data,
        });
      }
    }

    throw lastError || new Error("Upload fallback failed");
  }

  private async ensureUploadReadyFile(file: ChatUploadFile): Promise<ChatUploadFile> {
    const normalizedUri = this.normalizeUploadUri(file.uri);
    const normalizedFile = {
      ...file,
      uri: normalizedUri,
    };

    if (!normalizedUri || !this.shouldCacheBeforeUpload(normalizedFile, normalizedUri)) {
      return normalizedFile;
    }

    const cacheDirectory =
      FileSystemLegacy.cacheDirectory || FileSystemLegacy.documentDirectory;

    if (!cacheDirectory) {
      return normalizedFile;
    }

    const safeFileName = this.sanitizeFileName(normalizedFile.name);
    const cacheUri = `${cacheDirectory}${Date.now()}-${safeFileName}`;

    try {
      await FileSystemLegacy.copyAsync({
        from: normalizedUri,
        to: cacheUri,
      });

      return {
        ...normalizedFile,
        uri: cacheUri,
      };
    } catch (error: any) {
      console.warn("[ChatUploadService] Failed to cache upload asset", {
        originalUri: normalizedUri,
        cacheUri,
        type: normalizedFile.type,
        name: normalizedFile.name,
        message: error?.message,
      });

      return normalizedFile;
    }
  }

  private toFormDataFile(file: ChatUploadFile) {
    return {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as any;
  }

  async uploadSingleFile(file: ChatUploadFile): Promise<ChatUploadResult> {
    const preparedFile = await this.ensureUploadReadyFile(file);
    const formData = new FormData();
    formData.append("file", this.toFormDataFile(preparedFile));

    try {
      const response = await axiosClient.post(
        `${this.endpoint}/upload`,
        formData,
        {
          timeout: 180000,
        },
      );

      const payload = response?.data ?? response;
      const results = this.normalizeUploadResults(payload);
      if (results.length === 0) {
        throw new Error("Empty upload response");
      }

      return results[0];
    } catch (error: any) {
      if (this.isNetworkError(error)) {
        if (Platform.OS === "android") {
          try {
            const nativeFallbackResults = await this.uploadWithNativeFileSystemFallback(
              "/upload",
              preparedFile,
              "file",
            );

            if (nativeFallbackResults.length > 0) {
              return nativeFallbackResults[0];
            }
          } catch {
            // Continue with fetch fallback.
          }
        }

        const fallbackResults = await this.uploadWithFetchFallback("/upload", [preparedFile], "file");
        if (fallbackResults.length === 0) {
          throw new Error("Empty fallback upload response");
        }

        return fallbackResults[0];
      }

      console.error("[ChatUploadService] uploadSingleFile failed", {
        endpoint: `${axiosClient.defaults.baseURL || ""}${this.endpoint}/upload`,
        originalUri: file.uri,
        preparedUri: preparedFile.uri,
        type: preparedFile.type,
        name: preparedFile.name,
        code: error?.code,
        status: error?.response?.status,
        response: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  }

  async uploadMultipleFiles(
    files: ChatUploadFile[],
  ): Promise<ChatUploadResult[]> {
    if (!files || files.length === 0) {
      return [];
    }

    if (files.length === 1) {
      const uploaded = await this.uploadSingleFile(files[0]);
      return [uploaded];
    }

    const preparedFiles = await Promise.all(files.map((file) => this.ensureUploadReadyFile(file)));

    // Expo Go Android is more stable with sequential single uploads than one large multipart batch.
    if (Platform.OS === "android") {
      const sequentialResults: ChatUploadResult[] = [];
      for (const file of preparedFiles) {
        const uploaded = await this.uploadSingleFile(file);
        sequentialResults.push(uploaded);
      }
      return sequentialResults;
    }

    const formData = new FormData();
    preparedFiles.forEach((file) => {
      formData.append("files", this.toFormDataFile(file));
    });

    try {
      const response = await axiosClient.post(
        `${this.endpoint}/upload-multiple`,
        formData,
        {
          timeout: 180000,
        },
      );

      const payload = response?.data ?? response;
      return this.normalizeUploadResults(payload);
    } catch (error: any) {
      if (this.isNetworkError(error)) {
        try {
          const fallbackResults = await this.uploadWithFetchFallback(
            "/upload-multiple",
            preparedFiles,
            "files",
          );

          if (fallbackResults.length > 0) {
            return fallbackResults;
          }
        } catch {
          // Continue to sequential fallback below.
        }
      }

      console.error("[ChatUploadService] uploadMultipleFiles failed", {
        endpoint: `${axiosClient.defaults.baseURL || ""}${this.endpoint}/upload-multiple`,
        count: preparedFiles.length,
        files: preparedFiles.map((file) => ({
          name: file.name,
          type: file.type,
          uri: file.uri,
        })),
        code: error?.code,
        status: error?.response?.status,
        response: error?.response?.data,
        message: error?.message,
      });

      // Fallback: upload sequentially to reduce request size and avoid batch multipart instability.
      if (files.length === 1) {
        const uploaded = await this.uploadSingleFile(files[0]);
        return [uploaded];
      }

      const uploadResults: ChatUploadResult[] = [];
      for (const file of files) {
        const uploaded = await this.uploadSingleFile(file);
        uploadResults.push(uploaded);
      }

      return uploadResults;
    }
  }
}

export const chatUploadService = new ChatUploadService();
