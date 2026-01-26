import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

class CommentService extends BaseService<any> {
    constructor() {
        super('/comment');
    }

    // Lấy bình luận tin của 1 bài POST
    // Backend: GET /comment/post/:postId
    async getByPostId(postId: string, page: number = 1, limit: number = 10) {
        const response = await axiosClient.get(`${this.endpoint}/post/${postId}`, { 
            params: { page, limit } 
        });
        return response.data?.data || response.data;
    }

    // Lấy các phản hồi (reply) của 1 bình luận
    // Backend: GET /comment/:commentId/replies
    async getReplies(commentId: string, page: number = 1, limit: number = 5) {
         const response = await axiosClient.get(`${this.endpoint}/${commentId}/replies`, { 
            params: { page, limit } 
        });
        return response.data?.data || response.data;
    }
}

export const commentService = new CommentService();
