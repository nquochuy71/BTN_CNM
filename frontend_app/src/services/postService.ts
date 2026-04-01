import { BaseService } from './baseService';
import { Post, GetNewsFeedResponse, CreatePostRequest, CreatePostResponse } from '../types/post';

class PostService extends BaseService<Post> {
    constructor() {
        super('/post'); // Endpoint: /api/v1/post
    }

    /**
     * Lấy News Feed (Bảng tin) - posts từ bạn bè
     * Backend: GET /post/news-feed?page=1&limit=10&friendIds=...
     */
    async getNewsFeed(
        page: number = 1,
        limit: number = 10,
        friendIds: string[] = []
    ): Promise<GetNewsFeedResponse> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/news-feed`, {
            params: {
                page,
                limit,
                friendIds: friendIds.length > 0 ? friendIds.join(',') : undefined,
            },
        });

        // Response format: { data: [...], total, page, totalPages }
        const responseData = response?.data || response;
        return {
            data: responseData.data || [],
            total: responseData.total || 0,
            page: responseData.page || page,
            totalPages: responseData.totalPages || 0,
        };
    }

    /**
     * Lấy danh sách bài đăng của 1 user
     * Backend: GET /post/user/:userId?page=1&limit=10
     */
    async getByUserId(
        userId: string,
        page: number = 1,
        limit: number = 10,
        friendIds: string[] = []
    ): Promise<GetNewsFeedResponse> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/user/${userId}`, {
            params: {
                page,
                limit,
                friendIds: friendIds.length > 0 ? friendIds.join(',') : undefined,
            },
        });

        const responseData = response?.data || response;
        return {
            data: responseData.data || [],
            total: responseData.total || 0,
            page: responseData.page || page,
            totalPages: responseData.totalPages || 0,
        };
    }

    /**
     * Lấy chi tiết 1 bài post
     * Backend: GET /post/:id
     */
    async getById(postId: string): Promise<Post> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/${postId}`);
        return response?.data?.data || response?.data || response;
    }

    /**
     * Lấy chi tiết 1 bài post (alias theo naming yêu cầu màn hình)
     * Backend: GET /post/:id
     */
    async getOne(postId: string): Promise<Post> {
        return this.getById(postId);
    }

    /**
     * Tạo bài post mới
     * Backend: POST /post
     */
    async create(data: CreatePostRequest): Promise<CreatePostResponse> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.post(this.endpoint, data);
        return response?.data?.data || response?.data || response;
    }

    /**
     * Cập nhật bài post
     * Backend: PATCH /post/:id
     */
    async update(postId: string, data: Partial<CreatePostRequest>): Promise<Post> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.patch(`${this.endpoint}/${postId}`, data);
        return response?.data?.data || response?.data || response;
    }

    /**
     * Xóa bài post
     * Backend: DELETE /post/:id
     */
    async delete(postId: string): Promise<any> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.delete(`${this.endpoint}/${postId}`);
        return response?.data?.data || response?.data || response;
    }

    /**
     * Báo cáo bài post
     * Backend dự kiến: POST /post/:id/report
     */
    async reportPost(postId: string, reason: string): Promise<any> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.post(`${this.endpoint}/${postId}/report`, { reason });
        return response?.data?.data || response?.data || response;
    }

    /**
     * Lấy posts theo hashtag
     * Backend: GET /post/hashtag/:tag?page=1&limit=10
     */
    async getByHashtag(tag: string, page: number = 1, limit: number = 10): Promise<GetNewsFeedResponse> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/hashtag/${tag}`, {
            params: { page, limit },
        });
        const responseData = response?.data || response;
        return {
            data: responseData.data || [],
            total: responseData.total || 0,
            page: responseData.page || page,
            totalPages: responseData.totalPages || 0,
        };
    }

    /**
     * Lấy Reels (short videos) - posts với media type VIDEO
     * Backend: GET /post/reels?page=1&limit=10
     */
    async getReels(page: number = 1, limit: number = 10): Promise<GetNewsFeedResponse> {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/reels`, {
            params: { page, limit },
        });
        const responseData = response?.data || response;
        return {
            data: responseData.data || [],
            total: responseData.total || 0,
            page: responseData.page || page,
            totalPages: responseData.totalPages || 0,
        };
    }
}

export const postService = new PostService();
