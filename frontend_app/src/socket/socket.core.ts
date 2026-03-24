import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '../config/api.config';

const SOCKET_URL = API_CONFIG.SOCKET_URLs.RELATIONSHIP;

class SocketCore {
    private socket: Socket | null = null;
    private currentUserId: string | null = null;

    connect(userId: string, token: string) {
        if (this.socket && this.socket.connected && this.currentUserId === userId) {
            console.log('[SocketCore] Already connected for user:', userId);
            return;
        }

        if (this.socket) {
            this.disconnect();
        }

        console.log('[SocketCore] Connecting for user:', userId);
        this.currentUserId = userId;

        this.socket = io(SOCKET_URL, {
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

        this.socket.on('connect', () => console.log('[SocketCore] Connected:', this.socket?.id));
        this.socket.on('disconnect', (reason) => console.log('[SocketCore] Disconnected:', reason));
        this.socket.on('connect_error', (err) => console.log('[SocketCore] Error:', err));
    }

    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
            this.currentUserId = null;
        }
    }

    // Generic methods exposed for Modules
    on(event: string, callback: (...args: any[]) => void) {
        this.socket?.on(event, callback);
    }

    off(event: string, callback?: (...args: any[]) => void) {
        this.socket?.off(event, callback);
    }

    emit(event: string, data: any, callback?: (response: any) => void) {
        if (!this.socket) {
            console.warn('[SocketCore] Cannot emit, socket not connected');
            return;
        }
        this.socket.emit(event, data, callback);
    }
}

export const socketCore = new SocketCore();
