import { openDatabaseAsync, SQLiteDatabase } from 'expo-sqlite';
import { dbWriteQueue } from './databaseQueue';

/**
 * Chat App Database Manager
 * Hỗ trợ offline-first, caching conversations, messages, users
 * 
 * Tables:
 * - conversations (danh sách chat)
 * - messages (tin nhắn)
 * - users (user info)
 * - sync_metadata (tracking sync state)
 * 
 * Write Strategy:
 * - Tất cả write operations (cache, update) dùng dbWriteQueue
 * - Đảm bảo transaction-safety khi multiple users/screens update cùng lúc
 * - Scalable cho group chat, call group features
 */

export class ChatDatabase {
  private db: SQLiteDatabase | null = null;
  private isInitialized = false;
  private initializePromise: Promise<void> | null = null;

  async initialize() {
    if (this.isInitialized && this.db) {
      return;
    }

    if (this.initializePromise) {
      await this.initializePromise;
      return;
    }

    this.initializePromise = (async () => {
      try {
        const db = await openDatabaseAsync('chat_app.db');
        await this.createTables(db);

        // Only expose db after schema is fully ready.
        this.db = db;
        this.isInitialized = true;
        console.log('[DB] Database initialized successfully');
      } catch (error) {
        this.db = null;
        this.isInitialized = false;
        console.error('[DB] Failed to initialize database:', error);
        throw error;
      } finally {
        this.initializePromise = null;
      }
    })();

    await this.initializePromise;
  }

  private async createTables(db: SQLiteDatabase) {
    await db.execAsync(`
      -- Conversations table
      CREATE TABLE IF NOT EXISTS conversations (
        _id TEXT PRIMARY KEY,
        name TEXT,
        avatar TEXT,
        type TEXT,
        lastMessage TEXT,
        lastMessageAt INTEGER,
        isGroup BOOLEAN,
        participants TEXT,
        unreadCount TEXT,
        isBlocked BOOLEAN,
        isDeleted BOOLEAN,
        settings TEXT,
        quickReaction TEXT,
        createdAt INTEGER,
        updatedAt INTEGER
      );

      -- Messages table
      CREATE TABLE IF NOT EXISTS messages (
        _id TEXT PRIMARY KEY,
        conversationId TEXT NOT NULL,
        content TEXT,
        senderId TEXT,
        senderName TEXT,
        senderAvatar TEXT,
        type TEXT,
        status TEXT,
        attachments TEXT,
        reactions TEXT,
        createdAt INTEGER,
        updatedAt INTEGER,
        FOREIGN KEY (conversationId) REFERENCES conversations(_id)
      );

      -- Users table
      CREATE TABLE IF NOT EXISTS users (
        _id TEXT PRIMARY KEY,
        firstName TEXT,
        lastName TEXT,
        avatar TEXT,
        status TEXT,
        email TEXT,
        phone TEXT,
        bio TEXT,
        updatedAt INTEGER
      );

      -- Sync metadata (track sync state for each conversation)
      CREATE TABLE IF NOT EXISTS sync_metadata (
        conversationId TEXT PRIMARY KEY,
        lastSyncedAt INTEGER,
        lastMessageSyncedAt INTEGER,
        hasUnreadMessages BOOLEAN,
        pendingMessagesCount INTEGER,
        FOREIGN KEY (conversationId) REFERENCES conversations(_id)
      );

      -- Pending messages (để sync khi online)
      CREATE TABLE IF NOT EXISTS pending_messages (
        _id TEXT PRIMARY KEY,
        conversationId TEXT NOT NULL,
        content TEXT,
        type TEXT,
        attachments TEXT,
        createdAt INTEGER,
        syncedAt INTEGER,
        FOREIGN KEY (conversationId) REFERENCES conversations(_id)
      );

      -- Create indexes cho performance
      CREATE INDEX IF NOT EXISTS idx_messages_conversationId 
        ON messages(conversationId);
      
      CREATE INDEX IF NOT EXISTS idx_messages_createdAt 
        ON messages(createdAt DESC);
      
      CREATE INDEX IF NOT EXISTS idx_conversations_updatedAt 
        ON conversations(updatedAt DESC);
    `);

    console.log('[DB] Tables created successfully');
  }

  private parseTimestampValue(value: any): number {
    if (value === null || value === undefined) return 0;

    if (Array.isArray(value)) {
      for (const item of value) {
        const ts = this.parseTimestampValue(item);
        if (ts > 0) return ts;
      }
      return 0;
    }

    if (value instanceof Date) {
      return value.getTime();
    }

    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : 0;
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      const numeric = Number(trimmed);

      if (!Number.isNaN(numeric) && Number.isFinite(numeric) && /^\d+$/.test(trimmed)) {
        return numeric;
      }

      const parsed = Date.parse(trimmed);
      return Number.isNaN(parsed) ? 0 : parsed;
    }

    if (typeof value === 'object' && value && '$date' in value) {
      return this.parseTimestampValue((value as any).$date);
    }

    return 0;
  }

  private getConversationActivityTimestamp(conv: any): number {
    const messageTimestamp = Math.max(
      this.parseTimestampValue(conv?.lastMessage?.createdAt),
      this.parseTimestampValue(conv?.lastMessageAt),
      0
    );

    if (messageTimestamp > 0) {
      return messageTimestamp;
    }

    return Math.max(
      this.parseTimestampValue(conv?.createdAt),
      0
    );
  }

  // ============= CONVERSATIONS =============

  async cacheConversations(conversations: any[]) {
    if (!this.db) throw new Error('Database not initialized');

    // ✅ Dùng queue để đảm bảo transaction-safe
    // Nếu 2 users cùng cache → queue sẽ xử lý tuần tự
    return dbWriteQueue.enqueue(
      `cache_conversations_${conversations.length}_${Date.now()}`,
      async () => {
        // ✅ Transaction dùng withTransactionAsync (trong queue)
        await this.db!.withTransactionAsync(async () => {
          for (const conv of conversations) {
            const conversationActivityTimestamp = this.getConversationActivityTimestamp(conv);

            // INSERT OR REPLACE conversations
            await this.db!.runAsync(
              `INSERT OR REPLACE INTO conversations 
              (_id, name, avatar, type, lastMessage, lastMessageAt, isGroup, participants, unreadCount, isBlocked, isDeleted, settings, quickReaction, updatedAt)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                conv._id,
                conv.name || conv.nickname || null,
                conv.avatar || null,
                conv.type,
                JSON.stringify(conv.lastMessage || {}),
                this.parseTimestampValue(conv?.lastMessage?.createdAt) || this.parseTimestampValue(conv.lastMessageAt) || null,
                (conv.isGroup || conv.type === 'GROUP') ? 1 : 0,
                JSON.stringify(conv.participants || []),
                JSON.stringify(conv.unreadCount || {}),
                conv.isBlocked ? 1 : 0,
                conv.isDeleted ? 1 : 0,
                JSON.stringify(conv.settings || {}),
                conv.quickReaction || null,
                conversationActivityTimestamp
              ]
            );

            // Update sync metadata (trong cùng transaction)
            await this.db!.runAsync(
              `INSERT OR REPLACE INTO sync_metadata (conversationId, lastSyncedAt)
              VALUES (?, ?)`,
              [conv._id, new Date().getTime()]
            );
          }
        });

        console.log('[DB] Cached', conversations.length, 'conversations (via queue)');
      },
      'normal' // normal priority - không urgent
    );
  }

  async getConversations() {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync(`
        SELECT * FROM conversations 
        ORDER BY updatedAt DESC
      `);

      return result.map((conv: any) => ({
        ...conv,
        lastMessage: conv.lastMessage ? JSON.parse(conv.lastMessage) : {},
        participants: conv.participants ? JSON.parse(conv.participants) : [],
        unreadCount: conv.unreadCount ? JSON.parse(conv.unreadCount) : {},
        settings: conv.settings ? JSON.parse(conv.settings) : {},
        isGroup: !!conv.isGroup,
        isBlocked: !!conv.isBlocked,
        isDeleted: !!conv.isDeleted
      }));
    } catch (error) {
      console.error('[DB] Failed to get conversations:', error);
      return [];
    }
  }

  async getConversation(conversationId: string) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getFirstAsync<any>(
        `SELECT * FROM conversations WHERE _id = ?`,
        [conversationId]
      );

      if (!result) return null;

      const row = result as any;

      return {
        ...row,
        lastMessage: row.lastMessage ? JSON.parse(row.lastMessage) : {},
        participants: row.participants ? JSON.parse(row.participants) : [],
        unreadCount: row.unreadCount ? JSON.parse(row.unreadCount) : {},
        settings: row.settings ? JSON.parse(row.settings) : {},
        isGroup: !!row.isGroup,
        isBlocked: !!row.isBlocked,
        isDeleted: !!row.isDeleted
      };
    } catch (error) {
      console.error('[DB] Failed to get conversation:', error);
      return null;
    }
  }

  // ============= MESSAGES =============

  async cacheMessages(conversationId: string, messages: any[]) {
    if (!this.db) throw new Error('Database not initialized');

    // ✅ Dùng queue để đảm bảo transaction-safe
    return dbWriteQueue.enqueue(
      `cache_messages_${conversationId}_${messages.length}_${Date.now()}`,
      async () => {
        // ✅ Transaction đảm bảo all messages hoặc không
        await this.db!.withTransactionAsync(async () => {
          for (const msg of messages) {
            await this.db!.runAsync(
              `INSERT OR REPLACE INTO messages 
              (_id, conversationId, content, senderId, senderName, senderAvatar, type, status, attachments, reactions, createdAt, updatedAt)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                msg._id,
                conversationId,
                msg.content || '',
                msg.senderId,
                msg.senderName || null,
                msg.senderAvatar || null,
                msg.type || 'TEXT',
                msg.status || 'SENT',
                JSON.stringify(msg.attachments || []),
                JSON.stringify(msg.reactions || []),
                new Date(msg.createdAt).getTime(),
                new Date().getTime()
              ]
            );
          }

          // Update sync metadata (trong cùng transaction)
          await this.db!.runAsync(
            `UPDATE sync_metadata SET lastMessageSyncedAt = ? WHERE conversationId = ?`,
            [new Date().getTime(), conversationId]
          );
        });

        console.log('[DB] Cached', messages.length, 'messages for conversation:', conversationId);
      },
      'high' // high priority - messages quan trọng
    );
  }

  async getMessages(conversationId: string, limit: number = 50, offset: number = 0) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync(
        `SELECT * FROM messages 
        WHERE conversationId = ? 
        ORDER BY createdAt DESC 
        LIMIT ? OFFSET ?`,
        [conversationId, limit, offset]
      );

      return result.map((msg: any) => ({
        ...msg,
        attachments: msg.attachments ? JSON.parse(msg.attachments) : [],
        reactions: msg.reactions ? JSON.parse(msg.reactions) : []
      })).reverse(); // Reverse để newest last
    } catch (error) {
      console.error('[DB] Failed to get messages:', error);
      return [];
    }
  }

  async addMessage(conversationId: string, message: any) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT INTO messages 
        (_id, conversationId, content, senderId, senderName, senderAvatar, type, status, attachments, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          message._id || Date.now().toString(),
          conversationId,
          message.content || '',
          message.senderId,
          message.senderName || null,
          message.senderAvatar || null,
          message.type || 'TEXT',
          message.status || 'SENT',
          JSON.stringify(message.attachments || []),
          new Date(message.createdAt || new Date()).getTime(),
          new Date().getTime()
        ]
      );

      console.log('[DB] Added message to conversation:', conversationId);
    } catch (error) {
      console.error('[DB] Failed to add message:', error);
      throw error;
    }
  }

  // ============= USERS =============

  async cacheUser(user: any) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO users 
        (_id, firstName, lastName, avatar, status, email, phone, bio, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user._id,
          user.firstName || null,
          user.lastName || null,
          user.avatar || null,
          user.status || 'ONLINE',
          user.email || null,
          user.phone || null,
          user.bio || null,
          new Date().getTime()
        ]
      );
    } catch (error) {
      console.error('[DB] Failed to cache user:', error);
    }
  }

  async getUser(userId: string) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      return await this.db.getFirstAsync(
        `SELECT * FROM users WHERE _id = ?`,
        [userId]
      );
    } catch (error) {
      console.error('[DB] Failed to get user:', error);
      return null;
    }
  }

  // ============= SYNC METADATA =============

  async updateUnreadCount(conversationId: string, unreadCount: any) {
    if (!this.db) throw new Error('Database not initialized');

    // ✅ Dùng queue để đảm bảo write-safe
    // unreadCount update phải tuần tự để tránh race condition
    return dbWriteQueue.enqueue(
      `update_unread_${conversationId}_${Date.now()}`,
      async () => {
        await this.db!.runAsync(
          `UPDATE conversations SET unreadCount = ? WHERE _id = ?`,
          [(unreadCount !== undefined ? JSON.stringify(unreadCount) : '{}'), conversationId]
        );
      },
      'high' // high priority - unread state quan trọng
    );
  }

  async getSyncMetadata(conversationId: string) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      return await this.db.getFirstAsync(
        `SELECT * FROM sync_metadata WHERE conversationId = ?`,
        [conversationId]
      );
    } catch (error) {
      console.error('[DB] Failed to get sync metadata:', error);
      return null;
    }
  }

  // ============= PENDING MESSAGES (for offline) =============

  async addPendingMessage(conversationId: string, message: any) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT INTO pending_messages 
        (_id, conversationId, content, type, attachments, createdAt)
        VALUES (?, ?, ?, ?, ?, ?)`,
        [
          message._id || 'pending_' + Date.now(),
          conversationId,
          message.content,
          message.type || 'TEXT',
          JSON.stringify(message.attachments || []),
          new Date().getTime()
        ]
      );

      console.log('[DB] Added pending message for conversation:', conversationId);
    } catch (error) {
      console.error('[DB] Failed to add pending message:', error);
    }
  }

  async getPendingMessages(conversationId: string) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync(
        `SELECT * FROM pending_messages WHERE conversationId = ? ORDER BY createdAt ASC`,
        [conversationId]
      );

      return result.map((msg: any) => ({
        ...msg,
        attachments: msg.attachments ? JSON.parse(msg.attachments) : []
      }));
    } catch (error) {
      console.error('[DB] Failed to get pending messages:', error);
      return [];
    }
  }

  async removePendingMessage(messageId: string) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `DELETE FROM pending_messages WHERE _id = ?`,
        [messageId]
      );
    } catch (error) {
      console.error('[DB] Failed to remove pending message:', error);
    }
  }

  async deleteConversation(conversationId: string) {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `DELETE FROM conversations WHERE _id = ?`,
        [conversationId]
      );
      // Xoá cả những messages local thuộc về conversation đó
      await this.db.runAsync(
        `DELETE FROM messages WHERE conversationId = ?`,
        [conversationId]
      );
      console.log(`[DB] Deleted conversation ${conversationId}`);
    } catch (error) {
      console.error('[DB] Failed to delete conversation:', error);
    }
  }

  // ============= CLEAR DATA =============

  async clearAllData() {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.execAsync(`
        DELETE FROM pending_messages;
        DELETE FROM messages;
        DELETE FROM conversations;
        DELETE FROM sync_metadata;
        DELETE FROM users;
      `);

      console.log('[DB] All data cleared');
    } catch (error) {
      console.error('[DB] Failed to clear data:', error);
    }
  }

  // ============= CACHE RESTORATION =============

  async getAllUnreadCounts(): Promise<Record<string, any>> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync(
        `SELECT _id, unreadCount FROM conversations`
      );

      const unreadCounts: Record<string, any> = {};
      result.forEach((conv: any) => {
        if (conv.unreadCount) {
          try {
            unreadCounts[conv._id] = JSON.parse(conv.unreadCount);
          } catch (e) {
            unreadCounts[conv._id] = conv.unreadCount;
          }
        }
      });

      console.log('[DB] Restored', Object.keys(unreadCounts).length, 'unread count(s) from database');
      return unreadCounts;
    } catch (error) {
      console.error('[DB] Failed to get all unread counts:', error);
      return {};
    }
  }

  // ============= MONITORING =============

  /**
   * Get queue stats (dùng debug/monitoring)
   */
  getQueueStats() {
    return dbWriteQueue.getStats();
  }

  /**
   * Get queue length
   */
  getQueueLength() {
    return dbWriteQueue.getQueueLength();
  }

  /**
   * Wait cho queue xong (dùng trước logout)
   */
  async waitQueueUntilEmpty(timeout?: number) {
    return dbWriteQueue.waitUntilEmpty(timeout);
  }

  /**
   * Clear queue (dùng khi logout)
   */
  clearQueue() {
    dbWriteQueue.clear();
  }
}

// ✅ Singleton instances
export const chatDB = new ChatDatabase();
export { dbWriteQueue } from './databaseQueue';

