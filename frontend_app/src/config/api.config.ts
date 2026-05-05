import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * API Configuration - Centralized
 * Tự động detect môi trường và trả về URL phù hợp
 */

// ============ CONFIGURATION ============
// Đọc IP và Port từ biến môi trường (.env), mặc định fallback

const DEFAULT_DEVICE_IP =
  process.env.EXPO_PUBLIC_API_FALLBACK_HOST ||
  (Platform.OS === "android" ? "10.0.2.2" : "localhost");

const parseCsv = (value?: string): string[] => {
  if (!value) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

const extractHost = (value?: string | null): string | null => {
  if (!value) return null;

  const trimmed = String(value).trim();
  if (!trimmed) return null;

  const parseCandidates = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? [trimmed]
    : [trimmed, `http://${trimmed}`, `https://${trimmed}`, `exp://${trimmed}`];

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

  const withoutScheme = trimmed.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const hostWithPort = withoutScheme.split("/")[0];
  const host = hostWithPort.split(":")[0];
  return host || null;
};

const normalizeLocalhostForPlatform = (host: string): string => {
  if (
    Platform.OS === "android" &&
    (host === "localhost" || host === "127.0.0.1")
  ) {
    return "10.0.2.2";
  }

  return host;
};

const resolveRuntimeHost = (): string | null => {
  const runtimeHostSources = [
    process.env.EXPO_PUBLIC_DEVICE_IP,
    process.env.EXPO_PUBLIC_API_HOST,
    (Constants as any)?.expoConfig?.hostUri,
    (Constants as any)?.manifest2?.extra?.expoClient?.hostUri,
    (Constants as any)?.manifest?.debuggerHost,
    (Constants as any)?.manifest?.hostUri,
    (Constants as any)?.expoGoConfig?.debuggerHost,
    (Constants as any)?.linkingUri,
    ...parseCsv(process.env.EXPO_PUBLIC_API_CANDIDATE_HOSTS),
  ];

  for (const source of runtimeHostSources) {
    const host = extractHost(source);
    if (host) {
      return normalizeLocalhostForPlatform(host);
    }
  }

  return null;
};

const DEVICE_IP = resolveRuntimeHost() || DEFAULT_DEVICE_IP;

const API_PORT = process.env.EXPO_PUBLIC_API_PORT || 8080;
const DEV_SERVER =
  process.env.EXPO_PUBLIC_API_URL || `http://${DEVICE_IP}:${API_PORT}`;

const DEFAULT_STUN_SERVERS = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

const getIceServers = () => {
  const stunFromEnv = parseCsv(process.env.EXPO_PUBLIC_STUN_URLS);
  const turnFromEnv = parseCsv(process.env.EXPO_PUBLIC_TURN_URLS);
  const turnUsername = process.env.EXPO_PUBLIC_TURN_USERNAME;
  const turnCredential = process.env.EXPO_PUBLIC_TURN_CREDENTIAL;

  const stunServers = (
    stunFromEnv.length > 0 ? stunFromEnv : DEFAULT_STUN_SERVERS
  ).map((url) => ({
    urls: url,
  }));

  const turnServers =
    turnFromEnv.length > 0 && turnUsername && turnCredential
      ? turnFromEnv.map((url) => ({
          urls: url,
          username: turnUsername,
          credential: turnCredential,
        }))
      : [];

  return [...stunServers, ...turnServers];
};

// ============ ENVIRONMENT DETECTION ============

// Loại bỏ dấu '/' cuối nếu có để ghép path an toàn
const stripTrailingSlash = (url: string): string => url.replace(/\/+$/, "");

// Backend HTTP base URL (lấy từ .env, fallback theo IP runtime)
const API_BASE_URL_RAW = stripTrailingSlash(
  process.env.EXPO_PUBLIC_API_URL || DEV_SERVER,
);

// Socket base URL (lấy từ .env, fallback về API URL nếu không khai báo riêng)
const SOCKET_BASE_URL_RAW = stripTrailingSlash(
  process.env.EXPO_PUBLIC_SOCKET_URL || API_BASE_URL_RAW,
);

/**
 * Xác định base URL cho HTTP requests
 */
export const getApiBaseUrl = (): string => `${API_BASE_URL_RAW}`;

/**
 * Xác định base URL cho WebSocket connections
 */
export const getSocketBaseUrl = (): string => SOCKET_BASE_URL_RAW;

/**
 * Lấy Socket URL cho một namespace cụ thể
 */
export const getSocketUrl = (
  namespace: "chat" | "reaction" | "relationship" | "call",
): string => `${SOCKET_BASE_URL_RAW}/${namespace}`;

// ============ EXPORTED CONFIG ============

export const API_CONFIG = {
  // HTTP API
  API_BASE_URL: getApiBaseUrl(),

  // Web frontend URL (for group invite links, etc.)
  WEB_APP_URL: process.env.EXPO_PUBLIC_WEB_URL || `http://${DEVICE_IP}:3000`,

  // WebSocket
  SOCKET_BASE_URL: SOCKET_BASE_URL_RAW,
  SOCKET_URLs: {
    CHAT: getSocketUrl("chat"),
    REACTION: getSocketUrl("reaction"),
    RELATIONSHIP: getSocketUrl("relationship"),
    CALL: getSocketUrl("call"),
  },

  // WebRTC
  WEBRTC_ICE_SERVERS: getIceServers(),

  // Call behavior
  CALL_RING_TIMEOUT_MS: Number(
    process.env.EXPO_PUBLIC_CALL_RING_TIMEOUT_MS || 30000,
  ),
  CALL_INCOMING_RINGTONE_URL:
    process.env.EXPO_PUBLIC_CALL_INCOMING_RINGTONE_URL ||
    "https://actions.google.com/sounds/v1/alarms/phone_alerts_and_rings.ogg",
  CALL_OUTGOING_RINGBACK_URL:
    process.env.EXPO_PUBLIC_CALL_OUTGOING_RINGBACK_URL ||
    "https://actions.google.com/sounds/v1/alarms/retro_phone_ringing.ogg",

  // Connection settings
  SOCKET_TRANSPORTS: ["websocket"],
  SOCKET_RECONNECTION_ATTEMPTS: 5,
  SOCKET_RECONNECTION_DELAY: 1000,

  // Debug
  DEBUG: __DEV__,
};

// ============ DEBUG INFO ============
if (__DEV__) {
  console.log("[ApiConfig] Environment:", Platform.OS);
  console.log("[ApiConfig] API URL:", API_CONFIG.API_BASE_URL);
  console.log("[ApiConfig] Socket URLs:", API_CONFIG.SOCKET_URLs);
  console.log("[ApiConfig] ICE servers:", API_CONFIG.WEBRTC_ICE_SERVERS.length);
}
