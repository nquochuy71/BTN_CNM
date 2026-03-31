import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { createJSONStorage, persist, StateStorage } from 'zustand/middleware';

export type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

export interface PostReactionNotification {
  id: string;
  type: 'post-reaction';
  postId: string;
  actorId: string;
  actorName: string;
  actorAvatar?: string;
  reactionType: ReactionType;
  createdAt: string;
  isRead: boolean;
}

interface NotificationState {
  notifications: PostReactionNotification[];
  unreadCount: number;
  addReactionNotification: (payload: {
    postId: string;
    actorId: string;
    actorName: string;
    actorAvatar?: string;
    reactionType: ReactionType;
    createdAt?: string;
  }) => void;
  removeNotification: (id: string) => void;
  removeReactionNotification: (payload: { postId: string; actorId: string }) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clearNotifications: () => void;
}

const MAX_NOTIFICATIONS = 100;
const memoryFallbackStorage = new Map<string, string>();

const safePersistStorage: StateStorage = {
  getItem: async (name) => {
    try {
      const value = await SecureStore.getItemAsync(name);
      if (value != null) {
        memoryFallbackStorage.set(name, value);
      }
      return value ?? memoryFallbackStorage.get(name) ?? null;
    } catch {
      return memoryFallbackStorage.get(name) ?? null;
    }
  },
  setItem: async (name, value) => {
    memoryFallbackStorage.set(name, value);
    try {
      await SecureStore.setItemAsync(name, value);
    } catch {
      // Keep app running even when native async storage is unavailable.
    }
  },
  removeItem: async (name) => {
    memoryFallbackStorage.delete(name);
    try {
      await SecureStore.deleteItemAsync(name);
    } catch {
      // Ignore removal failures and rely on memory fallback.
    }
  },
};

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set, get) => ({
      notifications: [],
      unreadCount: 0,

      addReactionNotification: ({
        postId,
        actorId,
        actorName,
        actorAvatar,
        reactionType,
        createdAt,
      }) => {
        const state = get();

        const duplicate = state.notifications.find(
          (item) =>
            !item.isRead &&
            item.type === 'post-reaction' &&
            item.postId === postId &&
            item.actorId === actorId &&
            item.reactionType === reactionType
        );

        if (duplicate) {
          return;
        }

        const nextNotification: PostReactionNotification = {
          id: `${Date.now()}-${postId}-${actorId}`,
          type: 'post-reaction',
          postId,
          actorId,
          actorName,
          actorAvatar,
          reactionType,
          createdAt: createdAt || new Date().toISOString(),
          isRead: false,
        };

        const nextNotifications = [nextNotification, ...state.notifications].slice(0, MAX_NOTIFICATIONS);

        set({
          notifications: nextNotifications,
          unreadCount: nextNotifications.filter((item) => !item.isRead).length,
        });
      },

      removeNotification: (id) => {
        const nextNotifications = get().notifications.filter((item) => item.id !== id);
        set({
          notifications: nextNotifications,
          unreadCount: nextNotifications.filter((item) => !item.isRead).length,
        });
      },

      removeReactionNotification: ({ postId, actorId }) => {
        const nextNotifications = get().notifications.filter(
          (item) => !(item.type === 'post-reaction' && item.postId === postId && item.actorId === actorId)
        );

        set({
          notifications: nextNotifications,
          unreadCount: nextNotifications.filter((item) => !item.isRead).length,
        });
      },

      markAsRead: (id) => {
        const nextNotifications = get().notifications.map((item) =>
          item.id === id ? { ...item, isRead: true } : item
        );
        set({
          notifications: nextNotifications,
          unreadCount: nextNotifications.filter((item) => !item.isRead).length,
        });
      },

      markAllAsRead: () => {
        const nextNotifications = get().notifications.map((item) => ({ ...item, isRead: true }));
        set({ notifications: nextNotifications, unreadCount: 0 });
      },

      clearNotifications: () => {
        set({ notifications: [], unreadCount: 0 });
      },
    }),
    {
      name: 'zalo-notification-store',
      storage: createJSONStorage(() => safePersistStorage),
      partialize: (state) => ({
        notifications: state.notifications,
        unreadCount: state.unreadCount,
      }),
    }
  )
);
