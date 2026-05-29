import { Platform } from "react-native";

/**
 * API Configuration - Centralized
 * Tự động detect môi trường và trả về URL phù hợp
 */

// ============ CONFIGURATION ============
// Đọc IP và Port từ biến môi trường (.env), mặc định fallback

const DEVICE_IP = process.env.EXPO_PUBLIC_DEVICE_IP || " 172.28.32.176";

const API_PORT = process.env.EXPO_PUBLIC_API_PORT || 8080;
const DEV_SERVER =
  process.env.EXPO_PUBLIC_API_URL || `http://${DEVICE_IP}:${API_PORT}`;

const DEFAULT_STUN_SERVERS = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

const parseCsv = (value?: string): string[] => {
  if (!value) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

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

/**
 * Xác định base URL cho HTTP requests
 */
export const getApiBaseUrl = (): string => {
  if (__DEV__) {
    // Development mode - dùng DEV_SERVER cho mọi platform (hỗ trợ test trên thiết bị thật)
    return `${DEV_SERVER}/api/v1`;
  } else {
    // Production mode
    return `${DEV_SERVER}/api/v1`; // Bạn có thể thay đổi URL production ở đây
  }
};

/**
 * Xác định base URL cho WebSocket connections
 */
export const getSocketBaseUrl = (): string => {
  if (__DEV__) {
    // Development mode
    return DEV_SERVER;
  } else {
    // Production mode
    return DEV_SERVER;
  }
};

/**
 * Lấy Socket URL cho một namespace cụ thể
 */
export const getSocketUrl = (
  namespace: "chat" | "reaction" | "relationship" | "call",
): string => {
  const baseUrl = getSocketBaseUrl();
  return `${baseUrl}/${namespace}`;
};

// ============ EXPORTED CONFIG ============

export const API_CONFIG = {
  // HTTP API
  API_BASE_URL: getApiBaseUrl(),

  // Web frontend URL (for group invite links, etc.)
  WEB_APP_URL: process.env.EXPO_PUBLIC_WEB_URL || `http://${DEVICE_IP}:3000`,

  // WebSocket
  SOCKET_BASE_URL: getSocketBaseUrl(),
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
    'https://actions.google.com/sounds/v1/alarms/phone_alerts_and_rings.ogg',
  CALL_OUTGOING_RINGBACK_URL:
    process.env.EXPO_PUBLIC_CALL_OUTGOING_RINGBACK_URL ||
    'https://actions.google.com/sounds/v1/alarms/retro_phone_ringing.ogg',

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
