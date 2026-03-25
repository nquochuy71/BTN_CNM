import { BaseService } from './baseService';

type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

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
    async getPostReactions(postId: string) {
        const axiosClient = require('../api/axiosClient').default;
        const response = await axiosClient.get(`${this.endpoint}/post/${postId}`);
        return response?.data?.data || response?.data || response;
    }
}

export const reactionService = new ReactionService();

