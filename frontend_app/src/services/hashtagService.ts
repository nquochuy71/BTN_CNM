import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

export type HashtagSearchItem = {
  id: string;
  tag: string;
  tagLowercase?: string;
  usageCount?: number;
};

export type HashtagPostsResponse = {
  postIds: string[];
  total: number;
  page: number;
  totalPages: number;
};

class HashtagService extends BaseService<HashtagSearchItem> {
  constructor() {
    super('/hashtags');
  }

  private unwrapData(value: any): any {
    let current = value;
    let guard = 0;

    while (
      current &&
      typeof current === 'object' &&
      !Array.isArray(current) &&
      Object.prototype.hasOwnProperty.call(current, 'data') &&
      guard < 6
    ) {
      current = current.data;
      guard += 1;
    }

    return current;
  }

  private extractListPayload(response: any): HashtagSearchItem[] {
    const payload = this.unwrapData(response);
    if (Array.isArray(payload)) return payload;
    return [];
  }

  private extractItemPayload(response: any): HashtagSearchItem | null {
    const payload = this.unwrapData(response);
    if (!payload) return null;
    if (typeof payload === 'object' && !Array.isArray(payload)) return payload as HashtagSearchItem;
    return null;
  }

  async searchHashtags(query: string, limit: number = 8): Promise<HashtagSearchItem[]> {
    const response = await axiosClient.get(`${this.endpoint}/search`, {
      params: { q: query, limit },
    });

    return this.extractListPayload(response);
  }

  async getTrendingHashtags(limit: number = 8): Promise<HashtagSearchItem[]> {
    const response = await axiosClient.get(`${this.endpoint}/trending`, {
      params: { period: 'DAILY', limit },
    });

    return this.extractListPayload(response);
  }

  async getHashtag(tag: string): Promise<HashtagSearchItem | null> {
    const cleanTag = (tag || '').replace(/^#/, '').trim();
    if (!cleanTag) return null;

    const response = await axiosClient.get(`${this.endpoint}/${cleanTag}`);
    return this.extractItemPayload(response);
  }

  async getPostsByHashtag(tag: string, page: number = 1, limit: number = 10): Promise<HashtagPostsResponse> {
    const cleanTag = (tag || '').replace(/^#/, '').trim();
    if (!cleanTag) {
      return { postIds: [], total: 0, page: 1, totalPages: 0 };
    }

    const response = await axiosClient.get(`${this.endpoint}/${cleanTag}/posts`, {
      params: { page, limit },
    });

    const payload = this.unwrapData(response) || {};

    return {
      postIds: Array.isArray(payload.postIds) ? payload.postIds : [],
      total: Number(payload.total || 0),
      page: Number(payload.page || page),
      totalPages: Number(payload.totalPages || 0),
    };
  }
}

export const hashtagService = new HashtagService();
