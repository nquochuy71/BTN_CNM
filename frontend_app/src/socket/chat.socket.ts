import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '../config/api.config';
import { emitConversationDeleted, emitNewMessage, emitUnreadReset } from './message-emitter';

const CHAT_SOCKET_URL = API_CONFIG.SOCKET_URLs.CHAT;

class ChatSocket {
  private socket: Socket | null = null;
  private currentUserId: string | null = null;

  connect(userId: string, token: string) {
    if (this.socket && this.socket.connected && this.currentUserId === userId) {
      console.log('[ChatSocket] Already connected for user:', userId);
      return;
    }

    if (this.socket) {
      this.disconnect();
    }

    console.log('[ChatSocket] Connecting for user:', userId);
    this.currentUserId = userId;

    this.socket = io(CHAT_SOCKET_URL, {
      query: { userId },
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 5,
    });

    this.setupListeners();
  }

  private setupListeners() {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('[ChatSocket] ✅ Connected with socket ID:', this.socket?.id);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[ChatSocket] ❌ Disconnected:', reason);
    });

    this.socket.on('connect_error', (err) => {
      console.error('[ChatSocket] 🔴 Connection error:', err);
    });

    // Setup socket listeners to emit through event emitter
    this.socket.on('message:new', (data: any) => {
      console.log('[ChatSocket] Received message:new from server');
      emitNewMessage(data);
    });

    this.socket.on('conversation:unread:reset', (data: any) => {
      console.log('[ChatSocket] Received conversation:unread:reset from server');
      emitUnreadReset(data);
    });

    this.socket.on('conversation:deleted', (data: any) => {
      console.log('[ChatSocket] Received conversation:deleted from server');
      emitConversationDeleted(data);
    });

    this.socket.on('typing:start', (data: any) => {
      console.log('[ChatSocket] Received typing:start from server');
    });

    this.socket.on('typing:stop', (data: any) => {
      console.log('[ChatSocket] Received typing:stop from server');
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.currentUserId = null;
    }
  }

  // --- Listeners ---
  onMessageNew(callback: (data: any) => void) {
    // Just add listener, don't remove (allow multiple listeners)
    this.socket?.on('message:new', callback);
    console.log('[ChatSocket] Listener added: message:new');
  }

  offMessageNew(callback: (data: any) => void) {
    this.socket?.off('message:new', callback);
    console.log('[ChatSocket] Listener removed: message:new');
  }

  onTypingStart(callback: (data: { conversationId: string; userId: string }) => void) {
    this.socket?.on('typing:start', callback);
  }

  offTypingStart(callback: (data: { conversationId: string; userId: string }) => void) {
    this.socket?.off('typing:start', callback);
  }

  onTypingStop(callback: (data: { conversationId: string; userId: string }) => void) {
    this.socket?.on('typing:stop', callback);
  }

  offTypingStop(callback: (data: { conversationId: string; userId: string }) => void) {
    this.socket?.off('typing:stop', callback);
  }

  onUserOnline(callback: (data: any) => void) {
    this.socket?.on('user:online', callback);
  }

  onUserOffline(callback: (data: any) => void) {
    this.socket?.on('user:offline', callback);
  }

  onConversationRead(callback: (data: { conversationId: string; userId: string; unreadCount?: number }) => void) {
    this.socket?.on('conversation:read', callback);
  }

  offConversationRead(callback: (data: { conversationId: string; userId: string; unreadCount?: number }) => void) {
    this.socket?.off('conversation:read', callback);
  }

  onConversationUnreadReset(callback: (data: { conversationId: string; unreadCount: number }) => void) {
    this.socket?.on('conversation:unread:reset', callback);
    console.log('[ChatSocket] Listener added: conversation:unread:reset');
  }

  offConversationUnreadReset(callback: (data: { conversationId: string; unreadCount: number }) => void) {
    this.socket?.off('conversation:unread:reset', callback);
    console.log('[ChatSocket] Listener removed: conversation:unread:reset');
  }

  onConversationNicknameUpdated(callback: (data: any) => void) {
    this.socket?.on('conversation:nicknameUpdated', callback);
  }

  offConversationNicknameUpdated(callback: (data: any) => void) {
    this.socket?.off('conversation:nicknameUpdated', callback);
  }

  // --- Emitters ---
  joinRoom(conversationId: string) {
    console.log('[ChatSocket] Joining room:', conversationId);
    this.socket?.emit('room', { conversationId });
  }

  sendMessage(data: any, callback?: (res: any) => void) {
    this.socket?.emit('message', data, callback);
  }

  emitTypingStart(conversationId: string) {
    this.socket?.emit('typing:start', { conversationId });
  }

  emitTypingStop(conversationId: string) {
    this.socket?.emit('typing:stop', { conversationId });
  }

  changeNickname(data: { conversationId: string; targetUserId: string; nickname: string }, callback?: (res: any) => void) {
    this.socket?.emit('conversation:changeNickname', data, callback);
  }

  addMember(conversationId: string, newUserId: string, callback?: (res: any) => void) {
    this.socket?.emit('conversation:member:add', { conversationId, newUserId }, callback);
  }

  updateGroupSettings(
    conversationId: string,
    settings: { allowMembersToAdd?: boolean; onlyAdminCanChat?: boolean; requireApproval?: boolean },
    callback?: (res: any) => void
  ) {
    this.socket?.emit('conversation:settings', { conversationId, settings }, callback);
  }

  getJoinRequests(conversationId: string, callback?: (res: any) => void) {
    this.socket?.emit('group:getJoinRequests', { conversationId }, callback);
  }

  approveJoinRequest(conversationId: string, requestUserId: string, callback?: (res: any) => void) {
    this.socket?.emit('group:approveJoin', { conversationId, requestUserId }, callback);
  }

  rejectJoinRequest(conversationId: string, requestUserId: string, callback?: (res: any) => void) {
    this.socket?.emit('group:rejectJoin', { conversationId, requestUserId }, callback);
  }

  deleteConversation(conversationId: string, callback?: (res: any) => void) {
    this.socket?.emit('conversation:delete', { conversationId }, callback);
  }

  leaveGroup(conversationId: string, callback?: (res: any) => void) {
    this.socket?.emit('conversation:leave', { conversationId }, callback);
  }

  onConversationDeleted(callback: (data: { conversationId: string }) => void) {
    this.socket?.on('conversation:deleted', callback);
  }

  offConversationDeleted(callback: (data: { conversationId: string }) => void) {
    this.socket?.off('conversation:deleted', callback);
  }

  markRead(conversationId: string, messageId?: string) {
    this.socket?.emit('message:read', { conversationId, messageId });
  }
}

export const chatSocket = new ChatSocket();
