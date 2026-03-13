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

    // Full list listeners (server sends full lists on every change)
    onFriendsListUpdate: (callback: (data: any[]) => void) => {
        socketCore.on('friend:friends', callback);
    },
    offFriendsListUpdate: (callback: (data: any[]) => void) => {
        socketCore.off('friend:friends', callback);
    },

    onSentListUpdate: (callback: (data: any[]) => void) => {
        socketCore.on('friend:sent', callback);
    },
    offSentListUpdate: (callback: (data: any[]) => void) => {
        socketCore.off('friend:sent', callback);
    },

    onReceivedListUpdate: (callback: (data: any[]) => void) => {
        socketCore.on('friend:received', callback);
    },
    offReceivedListUpdate: (callback: (data: any[]) => void) => {
        socketCore.off('friend:received', callback);
    },

    // --- Emitters ---

    // Gửi lời mời kết bạn (dùng trên màn hình Profile)
    emitSendRequest: (userId: string, friendId: string) => {
        const payload: FriendRequestPayload = { userId, friendId };
        console.log('[FriendSocket] Emitting send request', payload);
        socketCore.emit('friend:request', payload, (res: any) => console.log('Ack SendRequest:', res));
    },

    emitAcceptFriend: (userId: string, friendId: string) => {
        const payload: FriendRequestPayload = { userId, friendId };
        console.log('[FriendSocket] Emitting accept', payload);
        socketCore.emit('friend:accept', payload, (res: any) => console.log('Ack Accept:', res));
    },

    emitDeclineFriend: (userId: string, friendId: string) => {
        const payload: FriendUpdateStatusPayload = { userId, friendId, status: 'DECLINED' };
        console.log('[FriendSocket] Emitting decline', payload);
        socketCore.emit('friend:cancel', payload, (res: any) => console.log('Ack Decline:', res));
    },

    emitCancelRequest: (userId: string, friendId: string) => {
        const payload: FriendUpdateStatusPayload = { userId, friendId, status: 'CANCELED' };
        console.log('[FriendSocket] Emitting cancel', payload);
        socketCore.emit('friend:cancel', payload, (res: any) => console.log('Ack Cancel:', res));
    },

    emitUnfriend: (userId: string, friendId: string) => {
        const payload: FriendUpdateStatusPayload = { userId, friendId, status: 'REJECTED' };
        console.log('[FriendSocket] Emitting unfriend', payload);
        socketCore.emit('friend:cancel', payload, (res: any) => console.log('Ack Unfriend:', res));
    }
};
