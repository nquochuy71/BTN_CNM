export interface FriendRequestPayload {
    userId: string;
    friendId: string;
}

export interface FriendUpdateStatusPayload {
    userId: string;
    friendId: string;
    status: 'DECLINED' | 'CANCELED' | 'ACCEPTED' | 'REJECTED';
}

export interface SocketDeltaUpdate<T> {
    action: 'add' | 'remove' | 'update';
    id?: string;
    item?: T;
}
