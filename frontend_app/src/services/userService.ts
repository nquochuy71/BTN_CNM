import { BaseService } from './baseService';
import { User } from '../types/auth';

class UserService extends BaseService<User> {
    constructor() {
        super('/account'); // Endpoint chính: /api/v1/account
    }

    // Lấy thông tin chi tiết user theo ID
    // Backend: GET /account/:id
    // Hàm getById đã có sẵn trong BaseService

    // Tìm kiếm user (Hiện tại Backend chưa có API search riêng, dùng tạm getAll)
    // Cần backend bổ sung: GET /account/search?q=keyword
    async searchUser(keyword: string) {
        if (!keyword.trim()) return [];
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/search`, { params: { q: keyword } });
        return response.data?.data || response.data;
    }
}

export const userService = new UserService();
