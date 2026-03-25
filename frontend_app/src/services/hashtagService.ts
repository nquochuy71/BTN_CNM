import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

export type HashtagSearchItem = {
  id: string;
  tag: string;
  tagLowercase?: string;
  usageCount?: number;
};

class HashtagService extends BaseService<HashtagSearchItem> {
  constructor() {
    super('/hashtags');
  }

  async searchHashtags(query: string, limit: number = 8): Promise<HashtagSearchItem[]> {
    const response = await axiosClient.get(`${this.endpoint}/search`, {
      params: { q: query, limit },
    });

    return response?.data || response || [];
  }

  async getTrendingHashtags(limit: number = 8): Promise<HashtagSearchItem[]> {
    const response = await axiosClient.get(`${this.endpoint}/trending`, {
      params: { period: 'DAILY', limit },
    });

    return response?.data || response || [];
  }
}

export const hashtagService = new HashtagService();
