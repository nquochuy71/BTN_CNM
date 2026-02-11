import { socketCore } from './socket.core';
import { FriendRequestPayload, FriendUpdateStatusPayload } from './socket.types';

export const friendSocket = {
    // --- Listeners ---
    onReceivedRequestsFull: (callback: (data: any[]) => void) => {
        socketCore.on('friend:received', callback);
    },
    offReceivedRequestsFull: (callback: (data: any[]) => void) => {
        socketCore.off('friend:received', callback);
    },

    onSentRequestsFull: (callback: (data: any[]) => void) => {
        socketCore.on('friend:sent', callback);
    },
    offSentRequestsFull: (callback: (data: any[]) => void) => {
        socketCore.off('friend:sent', callback);
    },

    onReceivedDelta: (callback: (delta: any) => void) => {
        socketCore.on('friend:received:delta', callback);
    },
    offReceivedDelta: (callback: (delta: any) => void) => {
        socketCore.off('friend:received:delta', callback);
    },

    onSentDelta: (callback: (delta: any) => void) => {
        socketCore.on('friend:sent:delta', callback);
    },
    offSentDelta: (callback: (delta: any) => void) => {
        socketCore.off('friend:sent:delta', callback);
    },

    // --- Emitters ---
    emitAcceptFriend: (userId: string, friendId: string) => {
        const payload: FriendRequestPayload = { userId, friendId };
        console.log('[FriendSocket] Emitting accept', payload);
        socketCore.emit('friend:accept', payload, (res) => console.log('Ack Accept:', res));
    },

    emitDeclineFriend: (userId: string, friendId: string) => {
        const payload: FriendUpdateStatusPayload = { userId, friendId, status: 'DECLINED' };
        console.log('[FriendSocket] Emitting decline', payload);
        socketCore.emit('friend:cancel', payload, (res) => console.log('Ack Decline:', res));
    },

    emitCancelRequest: (userId: string, friendId: string) => {
        const payload: FriendUpdateStatusPayload = { userId, friendId, status: 'CANCELLED' };
        console.log('[FriendSocket] Emitting cancel', payload);
        socketCore.emit('friend:cancel', payload, (res) => console.log('Ack Cancel:', res));
    }
};
