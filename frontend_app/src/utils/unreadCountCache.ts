/**
 * Hybrid cache cho unreadCount - support cả AsyncStorage (production) và in-memory (dev)
 * 
 * Khi server gửi unread:reset event, ta lưu lại unreadCount để confirm rằng
 * conversation đã được mark as read đúng.
 * 
 * Hoạt động:
 * - Production (APK): Dùng AsyncStorage để persist dữ liệu
 * - Dev (Expo Go): AsyncStorage fail → Fallback to memory cache
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

interface UnreadCountEntry {
  conversationId: string;
  unreadCounts: { [userId: string]: number };
  timestamp: number;
}

class UnreadCountCache {
  private memoryCache: Map<string, UnreadCountEntry> = new Map();
  private asyncStorageAvailable = true;
  private STORAGE_KEY_PREFIX = 'unread_cache_';

  /**
   * Lưu unreadCount từ server event vào cache
   * Được gọi khi server gửi unread:reset event
   * 
   * Lưu vào memory luôn, ngoài ra thử lưu vào AsyncStorage nếu available
   */
  async setCacheFromServer(conversationId: string, unreadCounts: { [userId: string]: number }) {
    const entry: UnreadCountEntry = {
      conversationId,
      unreadCounts,
      timestamp: Date.now(),
    };

    // Lưu vào memory cache luôn
    this.memoryCache.set(conversationId, entry);
    console.log('[UnreadCountCache] Cached to memory for conversation:', conversationId, unreadCounts);

    // Thử lưu vào AsyncStorage (nếu available)
    if (this.asyncStorageAvailable) {
      try {
        const key = this.STORAGE_KEY_PREFIX + conversationId;
        await AsyncStorage.setItem(key, JSON.stringify(entry));
        console.log('[UnreadCountCache] Cached to AsyncStorage for conversation:', conversationId);
      } catch (error) {
        console.warn('[UnreadCountCache] AsyncStorage unavailable, using memory cache only:', error);
        this.asyncStorageAvailable = false;
      }
    }
  }

  /**
   * Lấy cache unreadCount cho một conversation
   * Ưu tiên lấy từ AsyncStorage (production), fallback to memory
   */
  async getCache(conversationId: string): Promise<{ [userId: string]: number } | null> {
    // Thử lấy từ AsyncStorage trước (nếu available)
    if (this.asyncStorageAvailable) {
      try {
        const key = this.STORAGE_KEY_PREFIX + conversationId;
        const stored = await AsyncStorage.getItem(key);
        if (stored) {
          const entry: UnreadCountEntry = JSON.parse(stored);
          console.log('[UnreadCountCache] Retrieved from AsyncStorage for:', conversationId, entry.unreadCounts);
          return entry.unreadCounts;
        }
      } catch (error) {
        console.warn('[UnreadCountCache] AsyncStorage read error, falling back to memory:', error);
        this.asyncStorageAvailable = false;
      }
    }

    // Fallback to memory cache
    const entry = this.memoryCache.get(conversationId);
    if (entry) {
      console.log('[UnreadCountCache] Retrieved from memory for:', conversationId, entry.unreadCounts);
      return entry.unreadCounts;
    }

    return null;
  }

  /**
   * Kiểm tra xem unreadCount từ API có trùng với cache không (synchronous, chỉ check memory)
   * Nếu cache nói = 0 nhưng API nói = 58, dùng cache
   */
  shouldUseCacheSync(
    conversationId: string,
    apiUnreadCount: any,
    userId: string | undefined
  ): boolean {
    const cached = this.memoryCache.get(conversationId);
    if (!cached || !userId) return false;

    const cachedUnread = cached.unreadCounts[userId] || 0;
    const apiUnread = typeof apiUnreadCount === 'object' ? (apiUnreadCount[userId] || 0) : (apiUnreadCount || 0);

    // Nếu cache = 0 nhưng API > 0, dùng cache (API stale)
    if (cachedUnread === 0 && apiUnread > 0) {
      console.log(`[UnreadCountCache] API stale (${apiUnread}) vs cached (${cachedUnread}), using cache`);
      return true;
    }

    return false;
  }

  /**
   * Lấy cache unreadCount (synchronous, chỉ check memory)
   */
  getCacheSync(conversationId: string): { [userId: string]: number } | null {
    const entry = this.memoryCache.get(conversationId);
    if (entry) {
      console.log('[UnreadCountCache] Retrieved from memory for:', conversationId, entry.unreadCounts);
      return entry.unreadCounts;
    }
    return null;
  }

  /**
   * Clear cache (optional)
   */
  async clearCache() {
    this.memoryCache.clear();

    if (this.asyncStorageAvailable) {
      try {
        const keys = await AsyncStorage.getAllKeys();
        const cacheKeys = keys.filter(k => k.startsWith(this.STORAGE_KEY_PREFIX));
        await Promise.all(cacheKeys.map((key) => AsyncStorage.removeItem(key)));
        console.log('[UnreadCountCache] Cleared AsyncStorage cache');
      } catch (error) {
        console.warn('[UnreadCountCache] Failed to clear AsyncStorage:', error);
      }
    }

    console.log('[UnreadCountCache] Cache cleared');
  }

  /**
   * Kiểm tra status của AsyncStorage
   */
  isAsyncStorageAvailable(): boolean {
    return this.asyncStorageAvailable;
  }
}

export const unreadCountCache = new UnreadCountCache();
