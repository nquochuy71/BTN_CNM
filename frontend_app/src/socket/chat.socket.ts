import { io, Socket } from "socket.io-client";
import { API_CONFIG } from "../config/api.config";
import {
  CHAT_SOCKET_EVENTS,
  type NormalizedSocketAck,
  normalizeSocketAck,
  type SocketAckRaw,
} from "../contracts/chat.contract";
import {
  emitConversationCreated,
  emitConversationDeleted,
  emitConversationHistoryDeleted,
  emitConversationKicked,
  emitConversationMemberRemoved,
  emitConversationNicknameUpdated,
  emitNewMessage,
  emitUnreadReset,
  emitAiTaskStart,
  emitAiStreamToken,
  emitAiStreamComplete,
  emitAiTaskEnd,
} from "./message-emitter";

const CHAT_SOCKET_URL = API_CONFIG.SOCKET_URLs.CHAT;

type SocketAckCallback<T = any> = (res: NormalizedSocketAck<T>) => void;

class ChatSocket {
  private socket: Socket | null = null;
  private currentUserId: string | null = null;
  private joinedConversationRooms = new Set<string>();
  private dualListenerRegistry = new Map<
    string,
    Map<Function, (data: any) => void>
  >();

  private flushJoinedRooms() {
    if (!this.socket?.connected) {
      return;
    }

    this.joinedConversationRooms.forEach((conversationId) => {
      this.socket?.emit(CHAT_SOCKET_EVENTS.emit.room, { conversationId });
    });
  }

  private emitWithAck<T = any>(
    event: string,
    payload: any,
    callback?: SocketAckCallback<T>,
  ) {
    if (!this.socket) {
      callback?.(
        normalizeSocketAck<T>({
          success: false,
          error: "Socket not connected",
        }),
      );
      return;
    }

    this.socket.emit(event, payload, (raw: SocketAckRaw) => {
      callback?.(normalizeSocketAck<T>(raw));
    });
  }

  private onDualEvent(
    eventA: string,
    eventB: string,
    callback: (data: any) => void,
  ) {
    if (!this.socket) return;

    const key = `${eventA}|${eventB}`;
    const callbackMap =
      this.dualListenerRegistry.get(key) ??
      new Map<Function, (data: any) => void>();

    if (callbackMap.has(callback)) {
      const existingWrapper = callbackMap.get(callback);
      if (existingWrapper) {
        this.socket.on(eventA, existingWrapper);
        this.socket.on(eventB, existingWrapper);
      }
      return;
    }

    let lastSignature = "";
    let lastTs = 0;
    const wrapper = (data: any) => {
      const now = Date.now();
      let signature = "";
      try {
        signature = JSON.stringify(data);
      } catch {
        signature = String(data);
      }

      if (signature && signature === lastSignature && now - lastTs < 80) {
        return;
      }

      lastSignature = signature;
      lastTs = now;
      callback(data);
    };

    callbackMap.set(callback, wrapper);
    this.dualListenerRegistry.set(key, callbackMap);
    this.socket.on(eventA, wrapper);
    this.socket.on(eventB, wrapper);
  }

  private offDualEvent(
    eventA: string,
    eventB: string,
    callback: (data: any) => void,
  ) {
    if (!this.socket) return;

    const key = `${eventA}|${eventB}`;
    const callbackMap = this.dualListenerRegistry.get(key);
    if (!callbackMap) {
      return;
    }

    const wrapper = callbackMap.get(callback);
    if (!wrapper) {
      return;
    }

    this.socket.off(eventA, wrapper);
    this.socket.off(eventB, wrapper);
    callbackMap.delete(callback);

    if (callbackMap.size === 0) {
      this.dualListenerRegistry.delete(key);
    }
  }

  connect(userId: string, token: string) {
    if (this.socket && this.currentUserId === userId) {
      this.socket.auth = { token };

      if (this.socket.connected) {
        console.log("[ChatSocket] Already connected for user:", userId);
        return;
      }

      console.log(
        "[ChatSocket] Reconnecting existing socket for user:",
        userId,
      );
      this.socket.connect();
      return;
    }

    if (this.socket && this.currentUserId !== userId) {
      this.disconnect();
    }

    console.log("[ChatSocket] Connecting for user:", userId);
    this.currentUserId = userId;

    this.socket = io(CHAT_SOCKET_URL, {
      query: { userId },
      auth: { token },
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: API_CONFIG.SOCKET_RECONNECTION_DELAY,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    this.setupListeners();
  }

  private setupListeners() {
    if (!this.socket) return;

    this.socket.on("connect", () => {
      this.flushJoinedRooms();
      console.log("[ChatSocket] ✅ Connected with socket ID:", this.socket?.id);
    });

    this.socket.on("disconnect", (reason) => {
      console.log("[ChatSocket] ❌ Disconnected:", reason);
    });

    this.socket.on("connect_error", (err) => {
      console.error("[ChatSocket] 🔴 Connection error:", err);
    });

    // Setup socket listeners to emit through event emitter
    this.socket.on(CHAT_SOCKET_EVENTS.listen.messageNew, (data: any) => {
      console.log("[ChatSocket] Received message:new from server");
      emitNewMessage(data);
    });

    this.socket.on(
      CHAT_SOCKET_EVENTS.listen.conversationUnreadReset,
      (data: any) => {
        console.log(
          "[ChatSocket] Received conversation:unread:reset from server",
        );
        emitUnreadReset(data);
      },
    );

    this.socket.on(
      CHAT_SOCKET_EVENTS.listen.conversationUnreadUpdate,
      (data: any) => {
        console.log(
          "[ChatSocket] Received conversation:unread:update from server",
        );
        emitUnreadReset(data);
      },
    );

    this.socket.on(
      CHAT_SOCKET_EVENTS.listen.conversationDeleted,
      (data: any) => {
        console.log("[ChatSocket] Received conversation:deleted from server");
        emitConversationDeleted(data);
      },
    );

    this.socket.on(
      CHAT_SOCKET_EVENTS.listen.conversationHistoryDeleted,
      (data: any) => {
        console.log(
          "[ChatSocket] Received conversation:historyDeleted from server",
        );
        emitConversationHistoryDeleted(data);
      },
    );

    this.socket.on(
      CHAT_SOCKET_EVENTS.listen.conversationCreated,
      (data: any) => {
        console.log("[ChatSocket] Received conversation:created from server");
        emitConversationCreated(data);
      },
    );

    this.socket.on(
      CHAT_SOCKET_EVENTS.listen.conversationMemberRemoved,
      (data: any) => {
        console.log(
          "[ChatSocket] Received conversation:member:removed from server",
        );
        emitConversationMemberRemoved(data);
      },
    );

    this.socket.on(
      CHAT_SOCKET_EVENTS.listen.conversationKicked,
      (data: any) => {
        console.log("[ChatSocket] Received conversation:kicked from server");
        emitConversationKicked(data);
      },
    );

    this.onDualEvent(
      CHAT_SOCKET_EVENTS.listen.conversationNicknameUpdated,
      CHAT_SOCKET_EVENTS.listen.conversationNicknameUpdatedLegacy,
      (data: any) => {
        console.log(
          "[ChatSocket] Received conversation nickname update from server",
        );
        emitConversationNicknameUpdated(data);
      },
    );

    this.socket.on(CHAT_SOCKET_EVENTS.listen.typingStart, (data: any) => {
      console.log("[ChatSocket] Received typing:start from server");
    });

    this.socket.on(CHAT_SOCKET_EVENTS.listen.typingStop, (data: any) => {
      console.log("[ChatSocket] Received typing:stop from server");
    });

    // AI streaming events
    this.socket.on("ai_task:start", (data: any) => {
      console.log("[ChatSocket] AI task started for:", data.conversationId);
      emitAiTaskStart(data);
    });

    this.socket.on("ai_stream:token", (data: any) => {
      emitAiStreamToken(data);
    });

    this.socket.on("ai_stream:complete", (data: any) => {
      console.log("[ChatSocket] AI stream complete for:", data.conversationId);
      emitAiStreamComplete(data);
    });

    this.socket.on("ai_task:end", (data: any) => {
      console.log("[ChatSocket] AI task ended for:", data.conversationId);
      emitAiTaskEnd(data);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.currentUserId = null;
      this.joinedConversationRooms.clear();
      this.dualListenerRegistry.clear();
    }
  }

  // --- Listeners ---
  onMessageNew(callback: (data: any) => void) {
    // Just add listener, don't remove (allow multiple listeners)
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.messageNew, callback);
    console.log("[ChatSocket] Listener added: message:new");
  }

  offMessageNew(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.messageNew, callback);
    console.log("[ChatSocket] Listener removed: message:new");
  }

  onTypingStart(
    callback: (data: { conversationId: string; userId: string }) => void,
  ) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.typingStart, callback);
  }

  offTypingStart(
    callback: (data: { conversationId: string; userId: string }) => void,
  ) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.typingStart, callback);
  }

  onTypingStop(
    callback: (data: { conversationId: string; userId: string }) => void,
  ) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.typingStop, callback);
  }

  offTypingStop(
    callback: (data: { conversationId: string; userId: string }) => void,
  ) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.typingStop, callback);
  }

  onUserOnline(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.userOnline, callback);
  }

  offUserOnline(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.userOnline, callback);
  }

  onUserOffline(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.userOffline, callback);
  }

  offUserOffline(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.userOffline, callback);
  }

  onConversationRead(
    callback: (data: {
      conversationId: string;
      userId: string;
      unreadCount?: number;
    }) => void,
  ) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.conversationRead, callback);
  }

  offConversationRead(
    callback: (data: {
      conversationId: string;
      userId: string;
      unreadCount?: number;
    }) => void,
  ) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.conversationRead, callback);
  }

  onConversationUnreadReset(
    callback: (data: { conversationId: string; unreadCount: number }) => void,
  ) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationUnreadReset,
      callback,
    );
    console.log("[ChatSocket] Listener added: conversation:unread:reset");
  }

  offConversationUnreadReset(
    callback: (data: { conversationId: string; unreadCount: number }) => void,
  ) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationUnreadReset,
      callback,
    );
    console.log("[ChatSocket] Listener removed: conversation:unread:reset");
  }

  onConversationNicknameUpdated(callback: (data: any) => void) {
    this.onDualEvent(
      CHAT_SOCKET_EVENTS.listen.conversationNicknameUpdated,
      CHAT_SOCKET_EVENTS.listen.conversationNicknameUpdatedLegacy,
      callback,
    );
  }

  offConversationNicknameUpdated(callback: (data: any) => void) {
    this.offDualEvent(
      CHAT_SOCKET_EVENTS.listen.conversationNicknameUpdated,
      CHAT_SOCKET_EVENTS.listen.conversationNicknameUpdatedLegacy,
      callback,
    );
  }

  onConversationSettingsUpdated(callback: (data: any) => void) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationSettingsUpdated,
      callback,
    );
  }

  offConversationSettingsUpdated(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationSettingsUpdated,
      callback,
    );
  }

  onQuickReactionUpdated(callback: (data: any) => void) {
    this.onDualEvent(
      CHAT_SOCKET_EVENTS.listen.conversationQuickReactionUpdated,
      CHAT_SOCKET_EVENTS.listen.conversationQuickReactionUpdatedLegacy,
      callback,
    );
  }

  offQuickReactionUpdated(callback: (data: any) => void) {
    this.offDualEvent(
      CHAT_SOCKET_EVENTS.listen.conversationQuickReactionUpdated,
      CHAT_SOCKET_EVENTS.listen.conversationQuickReactionUpdatedLegacy,
      callback,
    );
  }

  onThemeUpdated(callback: (data: any) => void) {
    this.onDualEvent(
      CHAT_SOCKET_EVENTS.listen.conversationThemeUpdated,
      CHAT_SOCKET_EVENTS.listen.conversationThemeUpdatedLegacy,
      callback,
    );
  }

  offThemeUpdated(callback: (data: any) => void) {
    this.offDualEvent(
      CHAT_SOCKET_EVENTS.listen.conversationThemeUpdated,
      CHAT_SOCKET_EVENTS.listen.conversationThemeUpdatedLegacy,
      callback,
    );
  }

  onMessagePinned(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.messagePinned, callback);
  }

  offMessagePinned(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.messagePinned, callback);
  }

  onMessageUnpinned(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.messageUnpinned, callback);
  }

  offMessageUnpinned(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.messageUnpinned, callback);
  }

  onMessageEdited(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.messageEdited, callback);
  }

  offMessageEdited(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.messageEdited, callback);
  }

  onMessageRecalled(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.messageRecalled, callback);
  }

  offMessageRecalled(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.messageRecalled, callback);
  }

  onMessageDeleted(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.messageDeleted, callback);
  }

  offMessageDeleted(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.messageDeleted, callback);
  }

  onConversationMemberAdded(callback: (data: any) => void) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationMemberAdded,
      callback,
    );
  }

  offConversationMemberAdded(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationMemberAdded,
      callback,
    );
  }

  onConversationMemberRemoved(callback: (data: any) => void) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationMemberRemoved,
      callback,
    );
  }

  offConversationMemberRemoved(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationMemberRemoved,
      callback,
    );
  }

  onConversationMemberLeft(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.conversationMemberLeft, callback);
  }

  offConversationMemberLeft(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationMemberLeft,
      callback,
    );
  }

  onConversationAdminUpdated(callback: (data: any) => void) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationAdminUpdated,
      callback,
    );
  }

  offConversationAdminUpdated(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationAdminUpdated,
      callback,
    );
  }

  onConversationOwnerTransferred(callback: (data: any) => void) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationOwnerTransferred,
      callback,
    );
  }

  offConversationOwnerTransferred(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationOwnerTransferred,
      callback,
    );
  }

  onGroupJoinRequested(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.groupJoinRequested, callback);
  }

  offGroupJoinRequested(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.groupJoinRequested, callback);
  }

  onGroupJoinApproved(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.groupJoinApproved, callback);
  }

  offGroupJoinApproved(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.groupJoinApproved, callback);
  }

  onGroupJoinRejected(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.groupJoinRejected, callback);
  }

  offGroupJoinRejected(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.groupJoinRejected, callback);
  }

  // --- Emitters ---
  isConnected() {
    return Boolean(this.socket?.connected);
  }

  joinRoom(conversationId: string) {
    if (!conversationId) {
      return;
    }

    this.joinedConversationRooms.add(conversationId);
    console.log("[ChatSocket] Joining room:", conversationId);
    if (this.socket?.connected) {
      this.socket.emit(CHAT_SOCKET_EVENTS.emit.room, { conversationId });
    }
  }

  sendMessage(data: any, callback?: SocketAckCallback) {
    this.emitWithAck(CHAT_SOCKET_EVENTS.emit.message, data, callback);
  }

  emitTypingStart(conversationId: string) {
    this.socket?.emit(CHAT_SOCKET_EVENTS.emit.typingStart, { conversationId });
  }

  emitTypingStop(conversationId: string) {
    this.socket?.emit(CHAT_SOCKET_EVENTS.emit.typingStop, { conversationId });
  }

  changeNickname(
    data: { conversationId: string; targetUserId: string; nickname: string },
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationChangeNickname,
      data,
      callback,
    );
  }

  addMember(
    conversationId: string,
    newUserId: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationMemberAdd,
      { conversationId, newUserId },
      callback,
    );
  }

  addMembers(
    conversationId: string,
    newUserIds: string[],
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      "conversation:member:addBulk",
      { conversationId, newUserIds },
      callback,
    );
  }

  createGroup(
    data: { memberIds: string[]; groupName?: string; avatar?: string },
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationCreateGroup,
      {
        memberIds: data.memberIds,
        groupName: data.groupName,
        avatar: data.avatar,
      },
      callback,
    );
  }

  removeMember(
    conversationId: string,
    targetUserId: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationMemberRemove,
      { conversationId, targetUserId },
      callback,
    );
  }

  updateAdminStatus(
    conversationId: string,
    targetUserId: string,
    isAdmin: boolean,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationAdmin,
      { conversationId, targetUserId, isAdmin },
      callback,
    );
  }

  transferOwnership(
    conversationId: string,
    targetUserId: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationOwnerTransfer,
      { conversationId, targetUserId },
      callback,
    );
  }

  updateGroupSettings(
    conversationId: string,
    settings: {
      allowMembersToAdd?: boolean;
      onlyAdminCanChat?: boolean;
      requireApproval?: boolean;
      allowMembersToChangeName?: boolean;
      allowMembersToPin?: boolean;
      allowMembersToSendMessages?: boolean;
      allowMembersToCreatePolls?: boolean;
      allowMembersToChangeAvatar?: boolean;
      onlyAdminCanAddMembers?: boolean;
      onlyAdminCanChangeInfo?: boolean;
    },
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationSettings,
      { conversationId, settings },
      callback,
    );
  }

  requestJoinGroup(
    conversationId: string,
    description?: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.groupRequestJoin,
      { conversationId, description },
      callback,
    );
  }

  getJoinRequests(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.groupGetJoinRequests,
      { conversationId },
      callback,
    );
  }

  approveJoinRequest(
    conversationId: string,
    requestUserId: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.groupApproveJoin,
      { conversationId, requestUserId },
      callback,
    );
  }

  rejectJoinRequest(
    conversationId: string,
    requestUserId: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.groupRejectJoin,
      { conversationId, requestUserId },
      callback,
    );
  }

  deleteConversation(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationDelete,
      { conversationId },
      callback,
    );
  }

  restoreConversation(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationRestore,
      { conversationId },
      callback,
    );
  }

  deleteHistory(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationDeleteHistory,
      { conversationId },
      callback,
    );
  }

  leaveGroup(
    conversationId: string,
    optionsOrCallback?: { transferToUserId?: string; transferToRandom?: boolean } | SocketAckCallback,
    callback?: SocketAckCallback,
  ) {
    const options = typeof optionsOrCallback === "function" ? undefined : optionsOrCallback;
    const ack = typeof optionsOrCallback === "function" ? optionsOrCallback : callback;
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationLeave,
      { conversationId, ...(options || {}) },
      ack,
    );
  }

  dissolveGroup(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationDissolve,
      { conversationId },
      callback,
    );
  }

  changeQuickReaction(
    conversationId: string,
    quickReactionEmoji: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationChangeQuickReaction,
      { conversationId, quickReactionEmoji },
      callback,
    );
  }

  changeTheme(
    conversationId: string,
    themeId: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationChangeTheme,
      { conversationId, themeId },
      callback,
    );
  }

  pinMessage(
    conversationId: string,
    messageId: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.messagePin,
      { conversationId, messageId },
      callback,
    );
  }

  unpinMessage(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.messageUnpin,
      { conversationId },
      callback,
    );
  }

  getPinnedMessage(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationGetPinnedMessage,
      { conversationId },
      callback,
    );
  }

  editMessage(
    conversationId: string,
    messageId: string,
    content: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.messageEdit,
      { conversationId, messageId, content },
      callback,
    );
  }

  recallMessage(
    conversationId: string,
    messageId: string,
    recallType: "EVERYONE" | "SELF" = "EVERYONE",
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.messageRecall,
      { conversationId, messageId, recallType },
      callback,
    );
  }

  deleteMessage(
    conversationId: string,
    messageId: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.messageDelete,
      { conversationId, messageId },
      callback,
    );
  }

  onConversationDeleted(callback: (data: { conversationId: string }) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.conversationDeleted, callback);
  }

  offConversationDeleted(callback: (data: { conversationId: string }) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.conversationDeleted, callback);
  }

  markRead(
    conversationId: string,
    messageId?: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.messageRead,
      { conversationId, messageId },
      callback,
    );
  }

  reactToMessage(
    data: { conversationId: string; messageId: string; emotionType: string },
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(CHAT_SOCKET_EVENTS.emit.messageReact, data, callback);
  }

  unreactMessage(
    data: { conversationId: string; messageId: string },
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(CHAT_SOCKET_EVENTS.emit.messageUnreact, data, callback);
  }

  onMessageReacted(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.messageReacted, callback);
  }

  offMessageReacted(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.messageReacted, callback);
  }

  onPollUpdated(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.pollUpdated, callback);
  }

  offPollUpdated(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.pollUpdated, callback);
  }

  createPoll(
    data: {
      conversationId: string;
      question: string;
      options: string[];
      allowMultiple?: boolean;
      isAnonymous?: boolean;
      closedAt?: string;
    },
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(CHAT_SOCKET_EVENTS.emit.pollCreate, data, callback);
  }

  votePoll(
    data: { messageId: string; optionId: string; conversationId: string },
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(CHAT_SOCKET_EVENTS.emit.pollVote, data, callback);
  }

  // --- Mute / Pin Conversation ---

  toggleMuteConversation(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationToggleMute,
      { conversationId },
      callback,
    );
  }

  muteConversation(
    conversationId: string,
    isMuted: boolean,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationMute,
      { conversationId, isMuted },
      callback,
    );
  }

  pinConversation(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationPin,
      { conversationId },
      callback,
    );
  }

  unpinConversation(conversationId: string, callback?: SocketAckCallback) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationUnpin,
      { conversationId },
      callback,
    );
  }

  onConversationMuteUpdated(callback: (data: any) => void) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationMuteUpdated,
      callback,
    );
  }

  offConversationMuteUpdated(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationMuteUpdated,
      callback,
    );
  }

  onConversationPinned(callback: (data: any) => void) {
    this.socket?.on(CHAT_SOCKET_EVENTS.listen.conversationPinned, callback);
  }

  offConversationPinned(callback: (data: any) => void) {
    this.socket?.off(CHAT_SOCKET_EVENTS.listen.conversationPinned, callback);
  }

  // --- Group Name / Avatar ---

  changeGroupName(
    conversationId: string,
    name: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationName,
      { conversationId, name },
      callback,
    );
  }

  changeGroupAvatar(
    conversationId: string,
    avatar: string,
    callback?: SocketAckCallback,
  ) {
    this.emitWithAck(
      CHAT_SOCKET_EVENTS.emit.conversationAvatar,
      { conversationId, avatar },
      callback,
    );
  }

  onConversationNameUpdated(callback: (data: any) => void) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationNameUpdated,
      callback,
    );
  }

  offConversationNameUpdated(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationNameUpdated,
      callback,
    );
  }

  onConversationAvatarUpdated(callback: (data: any) => void) {
    this.socket?.on(
      CHAT_SOCKET_EVENTS.listen.conversationAvatarUpdated,
      callback,
    );
  }

  offConversationAvatarUpdated(callback: (data: any) => void) {
    this.socket?.off(
      CHAT_SOCKET_EVENTS.listen.conversationAvatarUpdated,
      callback,
    );
  }
}

export const chatSocket = new ChatSocket();
