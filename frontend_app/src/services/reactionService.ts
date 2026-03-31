import { BaseService } from './baseService';

type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';
type TypeFactor = 'POST' | 'COMMENT' | 'MESSAGE';

class ReactionService extends BaseService<any> {
    constructor() {
        super('/reaction'); // Endpoint: /api/v1/reaction
    }

    /**
     * Toggle reaction on post
     * Backend: POST /reaction/post
     * Body: { postId, type }
     */
    async toggleReaction(postId: string, type: ReactionType = 'LIKE') {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.post(`${this.endpoint}/post`, { postId, type });
        return response?.data?.data || response?.data || response;
    }

    /**
     * React to message (realtime chat)
     * Backend: POST /reaction (generic)
     * Body: { factorId, typeFactor: 'MESSAGE', type }
     */
    async reactToMessage(messageId: string, type: ReactionType = 'LIKE') {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.post(this.endpoint, {
            factorId: messageId,
            typeFactor: 'MESSAGE',
            type,
        });
        return response?.data?.data || response?.data || response;
    }

    /**
     * React to comment
     * Backend: POST /reaction/comment
     * Body: { commentId, type }
     */
    async toggleCommentReaction(commentId: string, type: ReactionType = 'LIKE') {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.post(`${this.endpoint}/comment`, { commentId, type });
        return response?.data?.data || response?.data || response;
    }

    /**
     * Get current user's reaction on a comment
     * Backend: GET /reaction/comment/:commentId/user
     */
    async getCommentUserReaction(commentId: string) {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/comment/${commentId}/user`);
        return response?.data?.data || response?.data || response;
    }

    /**
     * React to story
     * Backend currently has no dedicated story route.
     * Use generic endpoint if backend supports story as a factor type.
     */
    async reactToStory(storyId: string, type: ReactionType = 'LIKE') {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.post(this.endpoint, {
            factorId: storyId,
            typeFactor: 'STORY',
            type,
        });
        return response?.data?.data || response?.data || response;
    }

    /**
     * Get reactions summary for post
     * Backend: GET /reaction/post/:postId
     */
    async getPostReactions(postId: string, page: number = 1, limit: number = 30) {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/post/${postId}`, {
            params: { page, limit },
        });

        const payload = response?.data ? response.data : response;
        const source = payload?.data && (Array.isArray(payload.data) || payload.data?.data || payload.data?.counts)
            ? payload.data
            : payload;

        if (Array.isArray(source)) {
            return {
                data: source,
                counts: { LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 },
                pagination: { page, limit, total: source.length, totalPages: 1 },
            };
        }

        const list = Array.isArray(source?.data)
            ? source.data
            : Array.isArray(source?.reactions)
                ? source.reactions
                : [];

        return {
            ...source,
            data: list,
            counts: source?.counts || { LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 },
        };
    }

    /**
     * Get reactions list + counts for a comment
     * Backend: GET /reaction/comment/:commentId
     */
    async getCommentReactions(commentId: string, page: number = 1, limit: number = 30) {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/comment/${commentId}`, {
            params: { page, limit },
        });

        // axiosClient already returns response.data, so avoid over-unwrapping.
        // Normalize multiple backend payload shapes into one object:
        // { data: Reaction[], counts, pagination }
        const payload = response?.data ? response.data : response;
        const source = payload?.data && (Array.isArray(payload.data) || payload.data?.data || payload.data?.counts)
            ? payload.data
            : payload;

        if (Array.isArray(source)) {
            return {
                data: source,
                counts: { LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 },
                pagination: { page, limit, total: source.length, totalPages: 1 },
            };
        }

        const list = Array.isArray(source?.data)
            ? source.data
            : Array.isArray(source?.reactions)
                ? source.reactions
                : [];

        return {
            ...source,
            data: list,
            counts: source?.counts || { LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 },
        };
    }

    /**
     * Get reaction summary for any factor type
     * Backend: POST /reaction/summary/:typeFactor
     */
    async getFactorReactionsSummary(typeFactor: TypeFactor, factorIds: string[]) {
        if (!factorIds?.length) return {};

        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.post(`${this.endpoint}/summary/${typeFactor}`, { factorIds });
        return response?.data?.data || response?.data || response;
    }

    /**
     * Convenience wrapper for comment reaction summary
     */
    async getCommentReactionsSummary(commentIds: string[]) {
        return this.getFactorReactionsSummary('COMMENT', commentIds);
    }
}

export const reactionService = new ReactionService();

