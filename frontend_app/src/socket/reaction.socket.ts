import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '../config/api.config';

const REACTION_SOCKET_URL = API_CONFIG.SOCKET_URLs.REACTION;

export interface ReactionUpdatePayload {
  factorId: string;
  typeFactor: 'POST' | 'COMMENT' | 'MESSAGE';
  userId: string;
  action: 'added' | 'updated' | 'removed' | 'exists';
  type: string; // LIKE, LOVE, etc
  totalReacts?: number;
  postId?: string; // Legacy support
  commentId?: string; // Legacy support
  topReactions?: any[];
}

class ReactionSocket {
  private socket: Socket | null = null;
  private currentUserId: string | null = null;
  private subscribedFactors: Map<string, Set<string>> = new Map(); // key: factorId -> Set<typeFactor>
  private reactionListeners: Set<(data: ReactionUpdatePayload) => void> = new Set();

  connect(userId: string, token: string) {
    if (this.socket && this.socket.connected && this.currentUserId === userId) {
      console.log('[ReactionSocket] Already connected for user:', userId);
      return;
    }

    if (this.socket) {
      this.disconnect();
    }

    console.log('[ReactionSocket] Connecting for user:', userId);
    this.currentUserId = userId;

    this.socket = io(REACTION_SOCKET_URL, {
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
      console.log('[ReactionSocket] ✅ Connected with socket ID:', this.socket?.id);
      console.log('[ReactionSocket] Subscribed to:', Array.from(this.subscribedFactors.keys()));

      // Attach queued reaction listeners once socket is connected.
      this.reactionListeners.forEach((listener) => {
        this.socket?.on('reaction:updated', listener);
      });
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[ReactionSocket] ❌ Disconnected:', reason);
    });

    this.socket.on('connect_error', (err) => {
      console.error('[ReactionSocket] 🔴 Connection error:', err);
    });

    // IMPORTANT: Log every incoming reaction:updated event
    this.socket.on('reaction:updated', (data: any) => {
      console.log('[ReactionSocket] 📨 RAW reaction:updated event received:', {
        socketId: this.socket?.id,
        eventData: data,
        timestamp: new Date().toISOString(),
      });
    });
  }

  disconnect() {
    if (this.socket) {
      this.reactionListeners.forEach((listener) => {
        this.socket?.off('reaction:updated', listener);
      });
      this.socket.disconnect();
      this.socket = null;
      this.currentUserId = null;
      this.subscribedFactors.clear();
    }
  }

  isConnected() {
    return Boolean(this.socket?.connected);
  }

  /**
   * Subscribe to reaction updates for a post/comment
   */
  subscribeToFactor(factorId: string, typeFactor: 'POST' | 'COMMENT' | 'MESSAGE') {
    if (!this.socket) {
      console.error('[ReactionSocket] ❌ Cannot subscribe, socket not connected');
      return;
    }

    const key = `${typeFactor}:${factorId}`;
    
    if (!this.subscribedFactors.has(factorId)) {
      this.subscribedFactors.set(factorId, new Set());
    }
    
    if (this.subscribedFactors.get(factorId)!.has(typeFactor)) {
      console.log('[ReactionSocket] Already subscribed to', key);
      return;
    }

    console.log('[ReactionSocket] 🔔 Subscribing to', key, 'from socket', this.socket.id);
    this.socket.emit('factor:subscribe', { factorId, typeFactor }, (res: any) => {
      console.log('[ReactionSocket] ✅ Subscribe acknowledged for', key, ':', res);
    });

    this.subscribedFactors.get(factorId)!.add(typeFactor);
  }

  /**
   * Unsubscribe from reaction updates for a post/comment
   */
  unsubscribeFromFactor(factorId: string, typeFactor: 'POST' | 'COMMENT' | 'MESSAGE') {
    if (!this.socket) {
      console.warn('[ReactionSocket] Cannot unsubscribe, socket not connected');
      return;
    }

    const key = `${typeFactor}:${factorId}`;
    
    if (!this.subscribedFactors.has(factorId) || !this.subscribedFactors.get(factorId)!.has(typeFactor)) {
      console.log('[ReactionSocket] Not subscribed to', key);
      return;
    }

    console.log('[ReactionSocket] Unsubscribing from', key);
    this.socket.emit('factor:unsubscribe', { factorId, typeFactor }, (res: any) => {
      console.log('[ReactionSocket] Unsubscribe ack:', res);
    });

    this.subscribedFactors.get(factorId)!.delete(typeFactor);
    if (this.subscribedFactors.get(factorId)!.size === 0) {
      this.subscribedFactors.delete(factorId);
    }
  }

  /**
   * Listen to reaction updates (like, love, etc)
   */
  onReactionUpdated(callback: (data: ReactionUpdatePayload) => void) {
    this.reactionListeners.add(callback);

    if (!this.socket) {
      console.log('[ReactionSocket] ⏳ Listener queued until socket is connected');
      return;
    }

    console.log('[ReactionSocket] 👂 Attaching reaction:updated listener on socket', this.socket.id);
    this.socket.on('reaction:updated', callback);
  }

  /**
   * Stop listening to reaction updates
   */
  offReactionUpdated(callback?: (data: ReactionUpdatePayload) => void) {
    if (callback) {
      this.reactionListeners.delete(callback);
    } else {
      this.reactionListeners.clear();
    }

    if (!this.socket) {
      console.log('[ReactionSocket] Socket not connected, listener removed from queue');
      return;
    }
    if (callback) {
      console.log('[ReactionSocket] 🔇 Removing specific reaction:updated listener');
      this.socket.off('reaction:updated', callback);
    } else {
      console.log('[ReactionSocket] 🔇 Removing ALL reaction:updated listeners');
      this.socket.removeAllListeners('reaction:updated');
    }
  }

  /**
   * Toggle reaction (like/love/etc) via socket
   */
  emitToggleReaction(factorId: string, typeFactor: 'POST' | 'COMMENT' | 'MESSAGE', type: string) {
    if (!this.socket) {
      console.error('[ReactionSocket] ❌ Socket not connected, cannot emit reaction toggle');
      return false;
    }

    console.log('[ReactionSocket] 📤 Emitting reaction:toggle', {
      factorId,
      typeFactor,
      type,
      socketId: this.socket.id,
      connected: this.socket.connected,
    });

    this.socket.emit('reaction:toggle', { factorId, typeFactor, type }, (res: any) => {
      console.log('[ReactionSocket] ✅ Toggle acknowledged:', res);
    });

    return true;
  }
}

export const reactionSocket = new ReactionSocket();
