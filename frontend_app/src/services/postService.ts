import { BaseService } from './baseService';

class PostService extends BaseService<any> {
    constructor() {
        super('/post'); // Endpoint: /api/v1/post
    }

    // Lấy News Feed (Bảng tin)
    // Backend: GET /post/news-feed
    async getNewsFeed(page: number = 1, limit: number = 10, friendIds: string[] = []) {
        // Gọi hàm apiGet helper bên dưới để gọi custom path
        return this.apiGet('/news-feed', { 
            page, 
            limit, 
            friendIds: friendIds.join(',') 
        });
    }

    // Lấy danh sách bài đăng của 1 user
    // Backend: GET /post/user/:userId
    async getByUserId(userId: string, page: number = 1, limit: number = 10) {
        return this.apiGet(`/user/${userId}`, { page, limit });
    }

    // Hàm helper để gọi các API không theo chuẩn CRUD của BaseService
    private async apiGet(path: string, params?: any) {
        const axiosClient = require('../api/axiosClient').default; // Lazy load
        const response = await axiosClient.get(`${this.endpoint}${path}`, { params });
        return response.data?.data || response.data;
    }
}

export const postService = new PostService();
