import { BaseService } from './baseService';

class ReactionService extends BaseService<any> {
    constructor() {
        super('/reactions'); // Endpoint: /api/v1/reactions
    }

    // Thả tim, like message
    async reactToMessage(messageId: string, type: string) {
        return this.create({ messageId, type });
    }
}

export const reactionService = new ReactionService();
