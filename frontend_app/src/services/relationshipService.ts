import axiosClient from '../api/axiosClient';
import { BaseService } from './baseService';

class RelationshipService extends BaseService<any> {
    constructor() {
        super('/relationship'); // Endpoint: /api/v1/relationship
    }

    // Gửi lời mời kết bạn
    async addFriend(userId: string, friendId: string) {
        const response = await axiosClient.post(`${this.endpoint}/add-friend`, { userId, friendId });
        return response.data?.data || response.data;
    }

    // Cập nhật trạng thái (Generic)
    async updateStatus(userId: string, friendId: string, status: string) {
        const response = await axiosClient.patch(`${this.endpoint}/update-status`, { userId, friendId, status });
        return response.data?.data || response.data;
    }

    // Chấp nhận lời mời kết bạn
    async acceptFriend(userId: string, friendId: string) {
        const response = await axiosClient.patch(`${this.endpoint}/accept-friend`, { userId, friendId });
        return response.data?.data || response.data;
    }

    // Bỏ chặn người dùng
    async unblockUser(userId: string, unblockedUserId: string) {
        const response = await axiosClient.patch(`${this.endpoint}/unblock`, { userId, unblockedUserId });
        return response.data?.data || response.data;
    }

    // Chặn người dùng
    async blockUser(
        userId: string,
        blockedUserId: string,
        blockType: 'MESSAGE_ONLY' | 'FULL_BLOCK' = 'FULL_BLOCK'
    ) {
        const response = await axiosClient.post(`${this.endpoint}/block`, {
            userId,
            blockedUserId,
            blockType,
        });
        return response.data?.data || response.data;
    }

    // Kiểm tra trạng thái block giữa current user và target user
    async checkBlocked(targetUserId: string) {
        const response = await axiosClient.get(`${this.endpoint}/check-blocked/${targetUserId}`);
        return response.data?.data || response.data;
    }

    // Lấy danh sách user mà current user đã block
    async getBlockedUsers() {
        const response = await axiosClient.get(`${this.endpoint}/blocked-users`);
        return response.data?.data || response.data || response;
    }

    // Lấy danh sách lời mời đã nhận
    async getReceivedRequests() {
        const response = await axiosClient.get(`${this.endpoint}/received-requests`);
        return response.data?.data || response.data;
    }


    // Lấy danh sách lời mời đã gửi
    async getSentRequests() {
        const response = await axiosClient.get(`${this.endpoint}/sent-requests`);
        return response.data?.data || response.data;
    }

    // Lấy danh sách bạn bè
    async getFriends() {
        const response = await axiosClient.get(`${this.endpoint}/friends`);
        return response.data?.data || response.data;
    }

    // Lấy danh sách bạn bè theo userId
    async getFriendsByUserId(userId: string) {
        const response = await axiosClient.get(`${this.endpoint}/friends/${userId}`);
        return response.data?.data || response.data;
    }
}

export const relationshipService = new RelationshipService();
