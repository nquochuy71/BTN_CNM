import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

interface CommentMediaPayload {
    mediaType: 'IMAGE' | 'VIDEO';
    url: string;
    publicId?: string;
    width?: number;
    height?: number;
}

interface CreateCommentPayload {
    postId: string;
    content?: string;
    media?: CommentMediaPayload[];
    parentId?: string;
}

class CommentService extends BaseService<any> {
    constructor() {
        super('/comment');
    }

    // Tạo bình luận mới
    // Backend: POST /comment
    async create(data: CreateCommentPayload) {
        const response = await axiosClient.post(this.endpoint, data);
        return response?.data?.data || response?.data || response;
    }

    // Lấy bình luận tin của 1 bài POST
    // Backend: GET /comment/post/:postId
    async getByPostId(postId: string, page: number = 1, limit: number = 10) {
        const response = await axiosClient.get(`${this.endpoint}/post/${postId}`, { 
            params: { page, limit } 
        });
        return response?.data?.data || response?.data || response;
    }

    // Lấy các phản hồi (reply) của 1 bình luận
    // Backend: GET /comment/:commentId/replies
    async getReplies(commentId: string, page: number = 1, limit: number = 5) {
         const response = await axiosClient.get(`${this.endpoint}/${commentId}/replies`, { 
            params: { page, limit } 
        });
        return response?.data?.data || response?.data || response;
    }
}

export const commentService = new CommentService();
