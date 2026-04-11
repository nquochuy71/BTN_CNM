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
  CONVERSATION_CREATED: "conversation:created",
  CONVERSATION_NICKNAME_UPDATED: "conversation:nickname:updated",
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

export const onConversationCreated = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.CONVERSATION_CREATED, callback);
  return () =>
    messageEmitter.off(MESSAGE_EVENTS.CONVERSATION_CREATED, callback);
};

export const emitConversationCreated = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.CONVERSATION_CREATED, data);
};

export const onConversationNicknameUpdated = (callback: (data: any) => void) => {
  messageEmitter.on(MESSAGE_EVENTS.CONVERSATION_NICKNAME_UPDATED, callback);
  return () =>
    messageEmitter.off(MESSAGE_EVENTS.CONVERSATION_NICKNAME_UPDATED, callback);
};

export const emitConversationNicknameUpdated = (data: any) => {
  messageEmitter.emit(MESSAGE_EVENTS.CONVERSATION_NICKNAME_UPDATED, data);
};
