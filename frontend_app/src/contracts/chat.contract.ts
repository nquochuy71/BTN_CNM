export const CHAT_SOCKET_EVENTS = {
  emit: {
    room: "room",
    message: "message",
    typingStart: "typing:start",
    typingStop: "typing:stop",
    messageRead: "message:read",
    messageDelete: "message:delete",
    messageEdit: "message:edit",
    messageRecall: "message:recall",
    messagePin: "message:pin",
    messageUnpin: "message:unpin",
    conversationGetPinnedMessage: "conversation:getPinnedMessage",
    conversationChangeQuickReaction: "conversation:changeQuickReaction",
    conversationChangeTheme: "conversation:changeTheme",
    conversationChangeNickname: "conversation:changeNickname",
    conversationMemberAdd: "conversation:member:add",
    conversationMemberRemove: "conversation:member:remove",
    conversationAdmin: "conversation:admin",
    conversationSettings: "conversation:settings",
    conversationOwnerTransfer: "conversation:owner:transfer",
    conversationLeave: "conversation:leave",
    conversationDissolve: "conversation:dissolve",
    conversationDelete: "conversation:delete",
    conversationRestore: "conversation:restore",
    conversationDeleteHistory: "conversation:deleteHistory",
    conversationMute: "conversation:mute",
    conversationToggleMute: "conversation:toggle-mute",
    conversationPin: "conversation:pin",
    conversationUnpin: "conversation:unpin",
    conversationName: "conversation:name",
    conversationAvatar: "conversation:avatar",
    conversationCreateGroup: "conversation:create-group",
    groupRequestJoin: "group:requestJoin",
    groupGetJoinRequests: "group:getJoinRequests",
    groupApproveJoin: "group:approveJoin",
    groupRejectJoin: "group:rejectJoin",
    pollCreate: "poll:create",
    pollVote: "poll:vote",
    messageReact: "message:react",
    messageUnreact: "message:unreact",
  },
  listen: {
    messageNew: "message:new",
    messageEdited: "message:edited",
    messageRecalled: "message:recalled",
    messageDeleted: "message:deleted",
    messagePinned: "message:pinned",
    messageUnpinned: "message:unpinned",
    messageReacted: "message:reacted",
    typingStart: "typing:start",
    typingStop: "typing:stop",
    userOnline: "user:online",
    userOffline: "user:offline",
    conversationRead: "conversation:read",
    conversationUnreadReset: "conversation:unread:reset",
    conversationUnreadUpdate: "conversation:unread:update",
    conversationSettingsUpdated: "conversation:settings:updated",
    conversationDeleted: "conversation:deleted",
    conversationHistoryDeleted: "conversation:historyDeleted",
    conversationNicknameUpdated: "conversation:nicknameUpdated",
    conversationNicknameUpdatedLegacy: "conversation:nickname:updated",
    conversationQuickReactionUpdated: "conversation:quick-reaction:updated",
    conversationQuickReactionUpdatedLegacy: "conversation:quickReactionUpdated",
    conversationThemeUpdated: "conversation:theme:updated",
    conversationThemeUpdatedLegacy: "conversation:themeUpdated",
    conversationMemberAdded: "conversation:member:added",
    conversationMemberRemoved: "conversation:member:removed",
    conversationMemberLeft: "conversation:member:left",
    conversationKicked: "conversation:kicked",
    conversationAdminUpdated: "conversation:admin:updated",
    conversationOwnerTransferred: "conversation:owner:transferred",
    conversationMuted: "conversation:muted",
    conversationMuteUpdated: "conversation:mute:updated",
    conversationPinned: "conversation:pinned",
    conversationNameUpdated: "conversation:name:updated",
    conversationAvatarUpdated: "conversation:avatar:updated",
    groupJoinRequested: "group:joinRequested",
    groupJoinApproved: "group:joinApproved",
    groupJoinRejected: "group:joinRejected",
    pollUpdated: "poll:updated",
    conversationCreated: "conversation:created",
  },
} as const;

export const CHAT_REST_ENDPOINTS = {
  chat: {
    messages: "/chat/messages",
    messagesByConversation: (conversationId: string) =>
      `/chat/messages/${conversationId}`,
    messagesAround: (conversationId: string, messageId: string) =>
      `/chat/messages/${conversationId}/around/${messageId}`,
    messagesMedia: (conversationId: string) =>
      `/chat/messages/${conversationId}/media`,
    messagesFiles: (conversationId: string) =>
      `/chat/messages/${conversationId}/files`,
    messagesLinks: (conversationId: string) =>
      `/chat/messages/${conversationId}/links`,
    messagesSearch: (conversationId: string) =>
      `/chat/messages/${conversationId}/search`,
    conversationRead: (conversationId: string) =>
      `/chat/conversations/${conversationId}/read`,
    uploadSingle: "/chat/upload",
    uploadMultiple: "/chat/upload-multiple",
    messageById: (messageId: string) => `/chat/${messageId}`,
    messagePatchById: (messageId: string) => `/chat/${messageId}`,
  },
  conversation: {
    root: "/conversation",
    groups: "/conversation/groups",
    detailById: (conversationId: string) =>
      `/conversation/detail/${conversationId}`,
    byId: (conversationId: string) => `/conversation/${conversationId}`,
    alone: "/conversation/alone",
    group: "/conversation/group",
    addMember: (conversationId: string) =>
      `/conversation/${conversationId}/members`,
    groupName: (conversationId: string) =>
      `/conversation/${conversationId}/group-name`,
    groupAvatar: (conversationId: string) =>
      `/conversation/${conversationId}/group-avatar`,
    joinByShortId: (shortId: string) => `/conversation/join/${shortId}`,
  },
} as const;

export type SocketAckRaw = Record<string, any> | null | undefined;

export type SocketAckStatus = "success" | "error" | "idempotent";

export type NormalizedSocketAck<T = any> = {
  success: boolean;
  idempotent: boolean;
  status: SocketAckStatus;
  error?: string;
  message?: string;
  raw: SocketAckRaw;
} & Partial<T> &
  Record<string, any>;

export function normalizeSocketAck<T = any>(
  ack: SocketAckRaw,
): NormalizedSocketAck<T> {
  const payload = ack && typeof ack === "object" ? ack : {};
  const success = payload.success === true;
  const idempotent = payload.idempotent === true;
  const status: SocketAckStatus = !success
    ? "error"
    : idempotent
      ? "idempotent"
      : "success";

  return {
    ...payload,
    success,
    idempotent,
    status,
    error: typeof payload.error === "string" ? payload.error : undefined,
    message: typeof payload.message === "string" ? payload.message : undefined,
    raw: ack,
  } as NormalizedSocketAck<T>;
}
