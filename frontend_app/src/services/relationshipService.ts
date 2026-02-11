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

    // Cập nhật trạng thái (Hủy kết bạn, block...)
    async updateStatus(userId: string, friendId: string, status: string) {
        const response = await axiosClient.patch(`${this.endpoint}/update-status`, { userId, friendId, status });
        return response.data?.data || response.data;
    }

    // Chấp nhận lời mời kết bạn
    async acceptFriend(userId: string, friendId: string) {
        const response = await axiosClient.patch(`${this.endpoint}/accept-friend`, { userId, friendId });
        return response.data?.data || response.data;
    }

    // Từ chối lời mời kết bạn
    async declineFriend(userId: string, friendId: string) {
        // Giả sử backend dùng update-status với status 'DECLINED'
        // Nếu backend API khác, hãy điều chỉnh lại endpoint này
        return this.updateStatus(userId, friendId, 'DECLINED');
    }

    // Thu hồi lời mời kết bạn (Hủy yêu cầu đã gửi)
    async cancelRequest(userId: string, friendId: string) {
        // Giả sử backend dùng update-status với status 'CANCELLED' hoặc API xóa riêng
        return this.updateStatus(userId, friendId, 'CANCELLED');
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
}

export const relationshipService = new RelationshipService();
