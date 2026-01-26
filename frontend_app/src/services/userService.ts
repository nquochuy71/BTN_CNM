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
        // Tạm thời trả về rỗng hoặc logic tự chế
        console.warn("Backend chưa hỗ trợ tìm kiếm user");
        return [];
    }
}

export const userService = new UserService();
