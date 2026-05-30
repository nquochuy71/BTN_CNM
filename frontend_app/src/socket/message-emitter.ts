import { EventEmitter } from "eventemitter3";

// Global event emitter để share socket events
// Multiple subscribers có thể listen/unlisten mà không affect nhau
export const messageEmitter = new EventEmitter();

export const MESSAGE_EVENTS = {
  NEW_MESSAGE: "message:new",
  UNREAD_RESET: "conversation:unread:reset",
  LOCAL_CONVERSATION_READ: "local:conversation:read", // Local event when user enters chat detail
  TYPING_START: "typing:start",
  TYPING_STOP: "typing:stop",
  USER_ONLINE: "user:online",
  USER_OFFLINE: "user:offline",
  CONVERSATION_READ: "conversation:read",
  CONVERSATION_DELETED: "conversation:deleted",
  CONVERSATION_HISTORY_DELETED: "conversation:historyDeleted",
  CONVERSATION_CREATED: "conversation:created",
  CONVERSATION_MEMBER_REMOVED: "conversation:member:removed",
  CONVERSATION_KICKED: "conversation:kicked",
  CONVERSATION_NICKNAME_UPDATED: "conversation:nickname:updated",
  JUMP_TO_MESSAGE: "conversation:jump-to-message",
  AI_TASK_START: "ai_task:start",
  AI_STREAM_TOKEN: "ai_stream:token",
  AI_STREAM_COMPLETE: "ai_stream:complete",
  AI_TASK_END: "ai_task:end",
};

// Helper functions
export const onNewMessage = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.NEW_MESSAGE, callback);
  return () => messageEmitter.off(MESSAGE_EVENTS.NEW_MESSAGE, callback);
};

export const onUnreadReset = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.UNREAD_RESET, callback);
  return () => messageEmitter.off(MESSAGE_EVENTS.UNREAD_RESET, callback);
};

export const onLocalConversationRead = (
  callback: (conversationId: string) => void,
) => {
  messageEmitter.on(MESSAGE_EVENTS.LOCAL_CONVERSATION_READ, callback);
  return () =>
    messageEmitter.off(MESSAGE_EVENTS.LOCAL_CONVERSATION_READ, callback);
};

export const onConversationDeleted = (
  callback: (data: { conversationId: string }) => void,
) => {
  messageEmitter.on(MESSAGE_EVENTS.CONVERSATION_DELETED, callback);
  return () =>
    messageEmitter.off(MESSAGE_EVENTS.CONVERSATION_DELETED, callback);
};

export const emitNewMessage = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.NEW_MESSAGE, data);
};

export const emitUnreadReset = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.UNREAD_RESET, data);
};

export const emitLocalConversationRead = (conversationId: string) => {
  messageEmitter.emit(MESSAGE_EVENTS.LOCAL_CONVERSATION_READ, conversationId);
};

export const emitConversationDeleted = (data: { conversationId: string }) => {
  messageEmitter.emit(MESSAGE_EVENTS.CONVERSATION_DELETED, data);
};

export const onConversationHistoryDeleted = (
  callback: (data: { conversationId: string }) => void,
) => {
  messageEmitter.on(MESSAGE_EVENTS.CONVERSATION_HISTORY_DELETED, callback);
  return () =>
    messageEmitter.off(MESSAGE_EVENTS.CONVERSATION_HISTORY_DELETED, callback);
};

export const emitConversationHistoryDeleted = (data: {
  conversationId: string;
}) => {
  messageEmitter.emit(MESSAGE_EVENTS.CONVERSATION_HISTORY_DELETED, data);
};

export const onConversationCreated = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.CONVERSATION_CREATED, callback);
  return () =>
    messageEmitter.off(MESSAGE_EVENTS.CONVERSATION_CREATED, callback);
};

export const emitConversationCreated = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.CONVERSATION_CREATED, data);
};

export const onConversationMemberRemoved = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.CONVERSATION_MEMBER_REMOVED, callback);
  return () =>
    messageEmitter.off(MESSAGE_EVENTS.CONVERSATION_MEMBER_REMOVED, callback);
};

export const emitConversationMemberRemoved = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.CONVERSATION_MEMBER_REMOVED, data);
};

export const onConversationKicked = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.CONVERSATION_KICKED, callback);
  return () => messageEmitter.off(MESSAGE_EVENTS.CONVERSATION_KICKED, callback);
};

export const emitConversationKicked = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.CONVERSATION_KICKED, data);
};

export const onConversationNicknameUpdated = (
  callback: (data: any) => void,
) => {
  messageEmitter.on(MESSAGE_EVENTS.CONVERSATION_NICKNAME_UPDATED, callback);
  return () =>
    messageEmitter.off(MESSAGE_EVENTS.CONVERSATION_NICKNAME_UPDATED, callback);
};

export const emitConversationNicknameUpdated = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.CONVERSATION_NICKNAME_UPDATED, data);
};

export const onJumpToMessage = (
  callback: (data: { conversationId: string; messageId: string }) => void,
) => {
  messageEmitter.on(MESSAGE_EVENTS.JUMP_TO_MESSAGE, callback);
  return () => messageEmitter.off(MESSAGE_EVENTS.JUMP_TO_MESSAGE, callback);
};

export const emitJumpToMessage = (data: {
  conversationId: string;
  messageId: string;
}) => {
  messageEmitter.emit(MESSAGE_EVENTS.JUMP_TO_MESSAGE, data);
};

// AI events
export const emitAiTaskStart = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.AI_TASK_START, data);
};

export const emitAiStreamToken = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.AI_STREAM_TOKEN, data);
};

export const emitAiStreamComplete = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.AI_STREAM_COMPLETE, data);
};

export const emitAiTaskEnd = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.AI_TASK_END, data);
};

export const onAiTaskStart = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.AI_TASK_START, callback);
  return () => messageEmitter.off(MESSAGE_EVENTS.AI_TASK_START, callback);
};

export const onAiStreamToken = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.AI_STREAM_TOKEN, callback);
  return () => messageEmitter.off(MESSAGE_EVENTS.AI_STREAM_TOKEN, callback);
};

export const onAiStreamComplete = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.AI_STREAM_COMPLETE, callback);
  return () => messageEmitter.off(MESSAGE_EVENTS.AI_STREAM_COMPLETE, callback);
};

export const onAiTaskEnd = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.AI_TASK_END, callback);
  return () => messageEmitter.off(MESSAGE_EVENTS.AI_TASK_END, callback);
};
