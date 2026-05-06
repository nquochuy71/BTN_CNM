import { SearchHeader } from '@/src/components/common/SearchHeader';
import { chatDB } from '@/src/db/database';
import { useI18n } from '@/src/i18n/useI18n';
import { conversationService } from '@/src/services/conversationService';
import { chatSocket } from '@/src/socket/chat.socket';
import {
  onConversationCreated,
  onConversationDeleted,
  onConversationHistoryDeleted,
  onConversationKicked,
  onConversationMemberRemoved,
  onConversationNicknameUpdated,
  onLocalConversationRead,
  onNewMessage,
  onUnreadReset,
} from '@/src/socket/message-emitter';
import { useAuthStore } from '@/src/store/useAuthStore'; // Sửa từ AuthContext sang useAuthStore
import { useNotificationStore } from '@/src/store/useNotificationStore';
import { parseSystemMessage } from '@/src/utils/messageParser';
import { unreadCountCache } from '@/src/utils/unreadCountCache';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';

interface Participant {
  nickname?: string;
  leftAt?: string | Date | null;
  kickedAt?: string | Date | null;
  isPinned?: boolean;
  pinnedAt?: string | null;
  isAdmin?: boolean;
  user: {
    _id: string;
    firstName: string;
    lastName: string;
    avatar: string;
    status: string;
  };
}

interface Conversation {
  _id: string;
  name?: string;
  nickname?: string;
  type?: string;
  avatar?: string;
  lastMessage?: {
    content: string;
    createdAt: string;
    senderId: string | { _id: string };
    type?: string;
    isForwarded?: boolean;
  };
  unreadCount?: number | Record<string, number>;
  isGroup: boolean;
  participants: Participant[];
}

/** Safely extract unread count for a specific user from the unreadCount field */
const getUnreadCount = (unreadCount: number | Record<string, number> | null | undefined, userId: string): number => {
  if (unreadCount === null || unreadCount === undefined) return 0;
  if (typeof unreadCount === 'object') return unreadCount[userId] || 0;
  return unreadCount || 0;
};

/** Safely extract senderId string from senderId that may be string or object */
const resolveSenderIdString = (senderId: string | { _id: string } | undefined): string => {
  if (!senderId) return '';
  if (typeof senderId === 'object' && senderId._id) return String(senderId._id);
  return String(senderId);
};

const toTimestamp = (value: any): number => {
  if (value === null || value === undefined) return 0;

  if (Array.isArray(value)) {
    for (const item of value) {
      const ts = toTimestamp(item);
      if (ts > 0) return ts;
    }
    return 0;
  }

  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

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
    return toTimestamp((value as any).$date);
  }

  return 0;
};

const normalizeUnreadCountForUser = (conversation: any, userId: string): number => {
  const backendUnread = getUnreadCount(conversation?.unreadCount, userId);
  const lastMessage = conversation?.lastMessage;
  const lastMessageTs = toTimestamp(lastMessage?.createdAt || conversation?.lastMessageAt);
  const lastMessageSenderId = resolveSenderIdString(lastMessage?.senderId);

  if (!lastMessageTs || !lastMessageSenderId) {
    return Math.max(0, Number.isFinite(backendUnread) ? backendUnread : 0);
  }

  if (lastMessageSenderId === userId) {
    return 0;
  }

  const myParticipant = (conversation?.participants || []).find(
    (participant: any) => String(participant?.user?._id || participant?.user || '') === userId
  );
  const lastReadAtTs = toTimestamp(myParticipant?.lastReadAt);

  if (lastReadAtTs > 0 && lastMessageTs <= lastReadAtTs) {
    return 0;
  }

  if (backendUnread > 0) {
    return backendUnread;
  }

  return 1;
};

export default function MessagesScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { user } = useAuthStore(); // Lấy thông tin user hiện tại từ store
  const notificationUnreadCount = useNotificationStore((state) => state.unreadCount);
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [searchText, setSearchText] = useState('');
  const [selectedTab, setSelectedTab] = useState<'all' | 'unread' | 'group'>('all');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [searchedGroups, setSearchedGroups] = useState<Conversation[]>([]);
  const [isSearchingGroups, setIsSearchingGroups] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Track conversations that were marked as read by current user
  // to prevent message:new from resetting unreadCount back
  const readConversationsRef = useRef<Set<string>>(new Set());
  const groupSearchRequestRef = useRef(0);

  const toTimestamp = (value: any): number => {
    if (value === null || value === undefined) return 0;

    if (Array.isArray(value)) {
      for (const item of value) {
        const ts = toTimestamp(item);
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
      return toTimestamp((value as any).$date);
    }

    return 0;
  };
  const currentUserId = String(user?._id || '');

  const getConversationActivityTimestamp = (conversation: any): number => {
    const messageTimestamp = Math.max(
      toTimestamp(conversation?.lastMessage?.createdAt),
      toTimestamp(conversation?.lastMessageAt),
      0
    );

    if (messageTimestamp > 0) {
      return messageTimestamp;
    }

    return Math.max(
      toTimestamp(conversation?.createdAt),
      0
    );
  };

  const dedupeAndSortConversations = (list: any[], previousList?: any[]): any[] => {
    const byId = new Map<string, any>();

    for (const conversation of list) {
      const id = String(conversation?._id || '');
      if (!id) continue;

      const existing = byId.get(id);
      if (!existing) {
        byId.set(id, conversation);
        continue;
      }

      const currentTs = getConversationActivityTimestamp(conversation);
      const existingTs = getConversationActivityTimestamp(existing);

      if (currentTs >= existingTs) {
        byId.set(id, conversation);
      }
    }

    const pinnedReferenceOrder = new Map<string, number>();
    (previousList || []).forEach((conversation, index) => {
      const id = String(conversation?._id || '');
      if (!id) return;

      const participant = conversation?.participants?.find(
        (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
      );

      if (participant?.isPinned) {
        pinnedReferenceOrder.set(id, index);
      }
    });

    const resolvePinnedAt = (conversation: any) => {
      const participant = conversation?.participants?.find(
        (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
      );
      return toTimestamp(participant?.pinnedAt);
    };

    return Array.from(byId.values()).sort((a, b) => {
      const aId = String(a?._id || '');
      const bId = String(b?._id || '');

      const aParticipant = a?.participants?.find(
        (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
      );
      const bParticipant = b?.participants?.find(
        (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
      );

      const aPinned = Boolean(aParticipant?.isPinned);
      const bPinned = Boolean(bParticipant?.isPinned);

      // Pinned conversations stay at the top as a fixed block.
      if (aPinned !== bPinned) {
        return aPinned ? -1 : 1;
      }

      if (aPinned && bPinned) {
        const aRef = pinnedReferenceOrder.get(aId);
        const bRef = pinnedReferenceOrder.get(bId);

        if (aRef !== undefined && bRef !== undefined) {
          return aRef - bRef;
        }
        if (aRef !== undefined) return -1;
        if (bRef !== undefined) return 1;

        const pinnedAtDiff = resolvePinnedAt(b) - resolvePinnedAt(a);
        if (pinnedAtDiff !== 0) return pinnedAtDiff;

        return aId.localeCompare(bId);
      }

      const timeDiff = getConversationActivityTimestamp(b) - getConversationActivityTimestamp(a);
      if (timeDiff !== 0) return timeDiff;

      return bId.localeCompare(aId);
    });
  };

  const isConversationActiveForCurrentUser = (conversation: any) => {
    const participant = conversation?.participants?.find(
      (p: any) => String(p?.user?._id || p?.user || '') === String(user?._id || '')
    );

    if (!participant) return true;
    return !participant.leftAt && !participant.kickedAt;
  };

  const applyRealtimeConversationUpdate = (incomingConversation: any) => {
    const conversationId = String(incomingConversation?._id || '');
    if (!conversationId) return;

    if (!isConversationActiveForCurrentUser(incomingConversation)) {
      setConversations((prev) => prev.filter((item) => item._id !== conversationId));
      chatDB.deleteConversation(conversationId).catch(() => { });
      return;
    }

    const normalizedConversation = {
      ...incomingConversation,
      isGroup: incomingConversation?.type === 'GROUP',
      name: incomingConversation?.name || incomingConversation?.nickname || '',
    };

    setConversations((prev) => {
      const withoutCurrent = prev.filter((item) => item._id !== conversationId);
      return dedupeAndSortConversations([normalizedConversation, ...withoutCurrent], prev);
    });

    chatDB.cacheConversations([normalizedConversation]).catch(() => { });
  };

  const fetchConversations = async (options?: { hydrateFromCache?: boolean; filter?: 'all' | 'unread' | 'group'; search?: string }) => {
    if (!currentUserId) {
      return;
    }

    const filter = options?.filter || 'all';
    const search = (options?.search || '').trim();
    const isFilteredFetch = filter !== 'all' || search.length > 0;
    const shouldHydrateFromCache = !isFilteredFetch && (options?.hydrateFromCache ?? conversations.length === 0);
    const isManualRefresh = options?.hydrateFromCache === false;

    if (isManualRefresh) {
      if (refreshing) return;
      setRefreshing(true);
    }

    console.log('[MessageList] fetchConversations called');

    try {
      // 1. LOAD FROM CACHE (SQLite) - for offline support
      console.log('[MessageList] Loading conversations from cache...');

      // Retry logic for DB initialization race condition
      let cachedConversations = [];
      let retries = 0;
      const maxRetries = 5;

      while (retries < maxRetries) {
        try {
          cachedConversations = await chatDB.getConversations();
          break; // Success
        } catch (dbError: any) {
          if (dbError?.message?.includes('not initialized') && retries < maxRetries - 1) {
            retries++;
            console.log(`[MessageList] DB not ready, retrying (${retries}/${maxRetries})...`);
            await new Promise(resolve => setTimeout(resolve, 100 * retries)); // Exponential backoff
            continue;
          } else {
            throw dbError; // Fail after retries
          }
        }
      }

      const activeCachedConversations = dedupeAndSortConversations(
        cachedConversations
          .filter(isConversationActiveForCurrentUser)
          .map((conversation: any) => ({
            ...conversation,
            unreadCount: normalizeUnreadCountForUser(conversation, currentUserId),
          }))
      );

      if (shouldHydrateFromCache && activeCachedConversations.length > 0) {
        console.log('[MessageList] Displaying', activeCachedConversations.length, 'cached conversations');
        setConversations(activeCachedConversations);
      }

      // 2. FETCH FROM API (in background)
      console.log('[MessageList] Fetching fresh data from API...', { filter, search });
      const apiConversations = await conversationService.getMyConversations({ filter, search: search || undefined });
      const activeApiConversations = dedupeAndSortConversations(
        (Array.isArray(apiConversations) ? apiConversations : []).filter(isConversationActiveForCurrentUser)
      );

      // 4. MERGE WITH SMART LOGIC (before caching to DB)
      console.log('[MessageList] Merging with current state');
      const mergedConversations = activeApiConversations.map((apiConversation: any) => {
        // Ensure isGroup is always defined correctly based on type
        apiConversation.isGroup = apiConversation.type === 'GROUP';
        apiConversation.name = apiConversation.name || apiConversation.nickname || '';

        const prevConversation = activeCachedConversations.find(c => c._id === apiConversation._id);

        // Check cache - nếu server đã confirm unreadCount = 0 nhưng API còn trả về data cũ
        if (unreadCountCache.shouldUseCacheSync(apiConversation._id, apiConversation.unreadCount, currentUserId)) {
          console.log(`[MessageList] Sử dụng cached unreadCount cho conversation ${apiConversation._id}`);
          const cached = unreadCountCache.getCacheSync(apiConversation._id);
          return { ...apiConversation, unreadCount: cached };
        }

        // If this conversation was marked as read by user AND current state shows 0
        if (readConversationsRef.current.has(apiConversation._id) && prevConversation) {
          const prevUnread = getUnreadCount(prevConversation.unreadCount, currentUserId);

          if (prevUnread === 0) {
            console.log(`[MessageList] Sử dụng local state unreadCount=0 cho conversation ${apiConversation._id}`);
            return { ...apiConversation, unreadCount: 0 };
          }
        }

        return {
          ...apiConversation,
          unreadCount: normalizeUnreadCountForUser(apiConversation, currentUserId),
        };
      });

      const preparedMergedConversations = dedupeAndSortConversations(mergedConversations);

      // 3. CACHE MERGED DATA TO DATABASE (only when fetching the full unfiltered list)
      if (!isFilteredFetch) {
        console.log('[MessageList] Caching merged data to database...');
        try {
          await chatDB.cacheConversations(preparedMergedConversations);

          const validIds = new Set(preparedMergedConversations.map((c: any) => c._id));
          for (const cc of cachedConversations) {
            if (!validIds.has(cc._id)) {
              await chatDB.deleteConversation(cc._id).catch(() => { });
            }
          }
        } catch (cacheError: any) {
          if (cacheError?.message?.includes('not initialized')) {
            console.warn('[MessageList] DB not ready for caching yet, will retry on next load');
          } else {
            console.error('[MessageList] Failed to cache conversations:', cacheError);
          }
        }
      }

      // 5. UPDATE STATE WITH MERGED DATA
      console.log('[MessageList] Updating state with merged data');
      setConversations(preparedMergedConversations);
    } catch (error) {
      console.error('[MessageList] Failed to fetch conversations:', error);
      // If API fails but cache exists, that's ok (offline scenario)
      // User can still see cached conversations
    } finally {
      setLoading(false);
      if (isManualRefresh) {
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    if (!currentUserId) return;
    fetchConversations({ hydrateFromCache: true });
  }, [currentUserId]);

  // Refetch from backend when tab filter changes
  useEffect(() => {
    if (!currentUserId) return;
    const filter = selectedTab === 'unread' ? 'unread' : selectedTab === 'group' ? 'group' : 'all';
    fetchConversations({ hydrateFromCache: filter === 'all', filter, search: searchText.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTab, currentUserId]);

  useEffect(() => {
    const keyword = searchText.trim();

    if (!keyword) {
      setSearchedGroups([]);
      setIsSearchingGroups(false);
      return;
    }

    const currentRequestId = ++groupSearchRequestRef.current;
    let cancelled = false;

    const timer = setTimeout(async () => {
      setIsSearchingGroups(true);

      try {
        const data = await conversationService.getGroupConversations({
          sort: 'recent',
          search: keyword,
        });

        if (cancelled || currentRequestId !== groupSearchRequestRef.current) {
          return;
        }

        const currentUserId = String(user?._id || '');
        const normalized = (Array.isArray(data) ? data : [])
          .filter((conversation: any) => {
            const participant = conversation?.participants?.find(
              (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
            );

            if (!participant) return true;
            return !participant.leftAt && !participant.kickedAt;
          })
          .map((conversation: any) => ({
            ...conversation,
            isGroup: true,
            name: conversation?.name || conversation?.nickname || '',
          }));

        setSearchedGroups(dedupeAndSortConversations(normalized) as Conversation[]);
      } catch {
        if (!cancelled && currentRequestId === groupSearchRequestRef.current) {
          setSearchedGroups([]);
        }
      } finally {
        if (!cancelled && currentRequestId === groupSearchRequestRef.current) {
          setIsSearchingGroups(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchText, user?._id]);

  useEffect(() => {
    const handleMemberAdded = (data: any) => {
      if (data?.conversation) {
        applyRealtimeConversationUpdate(data.conversation);
      }
    };

    const handleMemberLeft = (data: any) => {
      const leftUserId = String(data?.leftUserId || '');
      const conversationId = String(data?.conversation?._id || '');

      if (leftUserId && leftUserId === String(user?._id || '') && conversationId) {
        setConversations((prev) => prev.filter((item) => item._id !== conversationId));
        chatDB.deleteConversation(conversationId).catch(() => { });
        return;
      }

      if (data?.conversation) {
        applyRealtimeConversationUpdate(data.conversation);
      }
    };

    const handleAdminUpdated = (data: any) => {
      if (data?._id) {
        applyRealtimeConversationUpdate(data);
      }
    };

    const handleJoinApproved = (data: any) => {
      if (data?.conversation) {
        applyRealtimeConversationUpdate(data.conversation);
      }
    };

    const handleNameUpdated = (data: any) => {
      if (data?.conversation) {
        applyRealtimeConversationUpdate(data.conversation);
      }
    };

    const handleAvatarUpdated = (data: any) => {
      if (data?.conversation) {
        applyRealtimeConversationUpdate(data.conversation);
      }
    };

    chatSocket.onConversationMemberAdded(handleMemberAdded);
    chatSocket.onConversationMemberLeft(handleMemberLeft);
    chatSocket.onConversationAdminUpdated(handleAdminUpdated);
    chatSocket.onGroupJoinApproved(handleJoinApproved);
    chatSocket.onConversationNameUpdated(handleNameUpdated);
    chatSocket.onConversationAvatarUpdated(handleAvatarUpdated);

    return () => {
      chatSocket.offConversationMemberAdded(handleMemberAdded);
      chatSocket.offConversationMemberLeft(handleMemberLeft);
      chatSocket.offConversationAdminUpdated(handleAdminUpdated);
      chatSocket.offGroupJoinApproved(handleJoinApproved);
      chatSocket.offConversationNameUpdated(handleNameUpdated);
      chatSocket.offConversationAvatarUpdated(handleAvatarUpdated);
    };
  }, [currentUserId]);

  // Listen for user online/offline status changes
  useEffect(() => {
    const handleUserOnline = (data: any) => {
      const onlineUserId = String(data?.userId || data?._id || '');
      if (!onlineUserId || onlineUserId === String(user?._id || '')) return;
      setConversations(prev => prev.map(conv => {
        if (conv.isGroup || conv.type === 'GROUP') return conv;
        const otherP = conv.participants.find(p => p.user._id === onlineUserId);
        if (!otherP) return conv;
        const updatedParticipants = conv.participants.map(p =>
          p.user._id === onlineUserId ? { ...p, user: { ...p.user, status: 'ACTIVE' } } : p
        );
        return { ...conv, participants: updatedParticipants };
      }));
    };

    const handleUserOffline = (data: any) => {
      const offlineUserId = String(data?.userId || data?._id || '');
      if (!offlineUserId || offlineUserId === String(user?._id || '')) return;
      setConversations(prev => prev.map(conv => {
        if (conv.isGroup || conv.type === 'GROUP') return conv;
        const otherP = conv.participants.find(p => p.user._id === offlineUserId);
        if (!otherP) return conv;
        const updatedParticipants = conv.participants.map(p =>
          p.user._id === offlineUserId ? { ...p, user: { ...p.user, status: 'OFFLINE' } } : p
        );
        return { ...conv, participants: updatedParticipants };
      }));
    };

    chatSocket.onUserOnline(handleUserOnline);
    chatSocket.onUserOffline(handleUserOffline);

    return () => {
      chatSocket.offUserOnline(handleUserOnline);
      chatSocket.offUserOffline(handleUserOffline);
    };
  }, [user?._id]);

  useEffect(() => {
    if (!currentUserId) return;

    // Setup event emitter listeners - these persist across screen transitions
    console.log('[MessageList] Setting up message emitter listeners');

    // Inline callbacks
    const handleNewMessage = (msg: any) => {
      if (!msg?.conversationId) return;

      // Resolve senderId - can be string or object {_id, firstName, ...}
      const msgSenderId = typeof msg.senderId === 'object' && msg.senderId?._id
        ? String(msg.senderId._id)
        : String(msg.senderId || '');
      const isFromSelf = msgSenderId === currentUserId;

      setConversations(prev => {
        const index = prev.findIndex(c => c._id === msg.conversationId);

        if (index !== -1) {
          const conversation = { ...prev[index] };

          conversation.lastMessage = {
            content: msg.content || '',
            createdAt: msg.createdAt || new Date().toISOString(),
            senderId: msgSenderId,
            type: msg.type || 'TEXT',
            isForwarded: Boolean(msg.isForwarded),
          };

          // Use backend's _unreadCount if available (most accurate across devices).
          const unreadFromServer = msg?._unreadCount;
          if (typeof unreadFromServer === 'object' && unreadFromServer !== null) {
            conversation.unreadCount = getUnreadCount(unreadFromServer, currentUserId);
          } else if (typeof unreadFromServer === 'number' && Number.isFinite(unreadFromServer)) {
            conversation.unreadCount = Math.max(0, unreadFromServer);
          } else if (isFromSelf) {
            // Sender's own message — keep unreadCount as-is (0)
            const currentUnread = getUnreadCount(conversation.unreadCount, currentUserId);
            conversation.unreadCount = currentUnread;
          } else {
            // From others — increment
            const currentUnread = getUnreadCount(conversation.unreadCount, currentUserId);
            conversation.unreadCount = currentUnread + 1;
          }

          const remaining = prev.filter(c => c._id !== msg.conversationId);
          return dedupeAndSortConversations([conversation, ...remaining], prev);
        }

        // NẾU INDEX === -1 (ĐOẠN CHAT MỚI HOẶC VỪA NHẮN LẠI SAU KHI XÓA)
        console.log('[MessageList] Đoạn chat mới chưa có mặt trong List, đang fetch bổ sung từ API...');
        setTimeout(() => {
          conversationService.getById(msg.conversationId).then(res => {
            const newConv = res?.data ? res.data : res;
            if (newConv && isConversationActiveForCurrentUser(newConv)) {
              newConv.isGroup = newConv.type === 'GROUP';
              newConv.name = newConv.name || newConv.nickname || '';

              if (!isFromSelf) {
                const unreadForUser = getUnreadCount(newConv.unreadCount, currentUserId);
                newConv.unreadCount = Math.max(1, unreadForUser);
              }

              setConversations(curr => {
                // Kiểm tra lại lần nữa để phòng duplicate
                if (curr.some(c => c._id === newConv._id)) return curr;
                return dedupeAndSortConversations([newConv, ...curr], curr);
              });
            } else if (newConv?._id) {
              chatDB.deleteConversation(newConv._id).catch(() => { });
            }
          }).catch(err => {
            console.error('[MessageList] Lỗi fetch bổ sung đoạn chat mới:', err);
          });
        }, 0);

        return prev;
      });
    };

    const handleUnreadReset = (data: { conversationId: string; unreadCount: any }) => {
      console.log('[MessageList] Nhận unread:reset event từ server', data);

      // 1. Lưu unreadCount từ server vào cache (async, fire-and-forget)
      if (typeof data.unreadCount === 'object' && data.unreadCount !== null) {
        unreadCountCache.setCacheFromServer(data.conversationId, data.unreadCount).catch((error) => {
          console.warn('[MessageList] Failed to cache unread data:', error);
        });
      }

      // 2. Update SQLite database to persist correct unreadCount
      const unreadCountForUser = getUnreadCount(data.unreadCount, currentUserId);

      chatDB.updateUnreadCount(data.conversationId, data.unreadCount).catch((error) => {
        console.warn('[MessageList] Failed to update unreadCount in database:', error);
      });

      console.log('[MessageList] Extracted unreadCount cho user hiện tại:', unreadCountForUser);

      // 3. Update local state
      setConversations(prev => {
        const index = prev.findIndex(c => c._id === data.conversationId);
        if (index !== -1) {
          const updated = [...prev];
          updated[index] = { ...updated[index], unreadCount: unreadCountForUser };
          return updated;
        }
        return prev;
      });
    };

    const handleLocalConversationRead = (conversationId: string) => {
      console.log('[MessageList] Local conversation read event cho:', conversationId);

      // Track this conversation as marked-as-read
      readConversationsRef.current.add(conversationId);

      // Immediately set unreadCount to 0 in UI
      setConversations(prev => {
        const index = prev.findIndex(c => c._id === conversationId);
        if (index !== -1) {
          const updated = [...prev];
          updated[index] = { ...updated[index], unreadCount: 0 };
          console.log('[MessageList] Updated local state - unreadCount set to 0');
          return updated;
        }
        return prev;
      });

      // DON'T fetch from API - backend API returns stale data
      // Trust the server-sent unread:reset event instead
    };

    const handleConversationDeleted = (data: { conversationId: string }) => {
      console.log('[MessageList] Received conversation:deleted event', data);

      setConversations(prev => prev.filter(c => c._id !== data.conversationId));

      // Remove from local database
      chatDB.deleteConversation(data.conversationId).catch((error) => {
        console.warn('[MessageList] Failed to delete conversation from database:', error);
      });
    };

    const handleConversationHistoryDeleted = (data: { conversationId: string }) => {
      console.log('[MessageList] Received conversation:historyDeleted event', data);

      // Xóa lastMessage để hiển thị conversation trống
      setConversations(prev => prev.map(c => {
        if (c._id === data.conversationId) {
          return { ...c, lastMessage: undefined, unreadCount: 0 };
        }
        return c;
      }));
    };

    const handleConversationCreated = (data: any) => {
      console.log('[MessageList] Received conversation:created event', data);

      const incomingConversation = data?.conversation || data;
      const incomingId = String(incomingConversation?._id || '');
      if (!incomingId) return;

      const normalized = {
        ...incomingConversation,
        _id: incomingId,
        isGroup: incomingConversation?.type === 'GROUP',
        name: incomingConversation?.name || incomingConversation?.nickname || '',
      };

      setConversations((prev) => {
        const existing = prev.find((conversation) => String(conversation._id) === incomingId);
        const merged = existing
          ? {
            ...existing,
            ...normalized,
            participants: normalized.participants || existing.participants,
          }
          : normalized;

        const withoutCurrent = prev.filter((conversation) => String(conversation._id) !== incomingId);
        return dedupeAndSortConversations([merged, ...withoutCurrent], prev);
      });

      // Cache to SQLite
      chatDB.cacheConversations([normalized]).catch(() => { });
    };

    const handleConversationMemberRemoved = (data: any) => {
      const removedUserId = String(data?.removedUserId || '');
      const conversationId = String(data?.conversation?._id || data?.conversationId || '');
      if (!conversationId) return;

      if (removedUserId && removedUserId === currentUserId) {
        setConversations((prev) => prev.filter((conversation) => String(conversation._id) !== conversationId));
        chatDB.deleteConversation(conversationId).catch(() => { });
        return;
      }

      const participants = Array.isArray(data?.conversation?.participants)
        ? data.conversation.participants
        : null;

      if (!participants) return;

      setConversations((prev) =>
        prev.map((conversation) =>
          String(conversation._id) === conversationId
            ? { ...conversation, participants }
            : conversation,
        ),
      );
    };

    const handleConversationKicked = (data: any) => {
      const conversationId = String(data?.conversationId || '');
      if (!conversationId) return;

      setConversations((prev) => prev.filter((conversation) => String(conversation._id) !== conversationId));
      chatDB.deleteConversation(conversationId).catch(() => { });
    };

    const handleConversationNicknameUpdated = (data: any) => {
      const conversationId = String(data?.conversationId || '');
      const targetUserId = String(data?.targetUserId || '');
      if (!conversationId || !targetUserId) return;

      const nextNickname = typeof data?.nickname === 'string' ? data.nickname : '';

      setConversations((prev) =>
        prev.map((conversation) => {
          if (String(conversation._id) !== conversationId) {
            return conversation;
          }

          const updatedParticipants = (conversation.participants || []).map((participant: any) => {
            const participantUserId = String(participant?.user?._id || participant?.user || '');
            if (participantUserId !== targetUserId) {
              return participant;
            }

            return {
              ...participant,
              nickname: nextNickname,
            };
          });

          return {
            ...conversation,
            participants: updatedParticipants,
          };
        })
      );

      chatDB.getConversation(conversationId)
        .then((cachedConversation) => {
          if (!cachedConversation) return;

          const cachedConv = cachedConversation as Conversation;
          const cachedParticipants = Array.isArray(cachedConv.participants)
            ? cachedConv.participants
            : [];

          const updatedCachedConversation: Conversation = {
            ...cachedConv,
            participants: cachedParticipants.map((participant: Participant) => {
              const participantUserId = String(participant?.user?._id || '');
              if (participantUserId !== targetUserId) {
                return participant;
              }

              return {
                ...participant,
                nickname: nextNickname,
              };
            }),
          };

          chatDB.cacheConversations([updatedCachedConversation]).catch(() => { });
        })
        .catch(() => { });
    };

    // Subscribe to emitter events - these return cleanup functions that work reliably
    const unsubscribeMessage = onNewMessage(handleNewMessage);
    const unsubscribeUnread = onUnreadReset(handleUnreadReset);
    const unsubscribeLocalRead = onLocalConversationRead(handleLocalConversationRead);
    const unsubscribeConversationDeleted = onConversationDeleted(handleConversationDeleted);
    const unsubscribeConversationHistoryDeleted = onConversationHistoryDeleted(handleConversationHistoryDeleted);
    const unsubscribeConversationCreated = onConversationCreated(handleConversationCreated);
    const unsubscribeConversationMemberRemoved = onConversationMemberRemoved(handleConversationMemberRemoved);
    const unsubscribeConversationKicked = onConversationKicked(handleConversationKicked);
    const unsubscribeConversationNicknameUpdated = onConversationNicknameUpdated(handleConversationNicknameUpdated);

    return () => {
      console.log('[MessageList] Cleaning up message emitter listeners');
      unsubscribeMessage();
      unsubscribeUnread();
      unsubscribeLocalRead();
      unsubscribeConversationDeleted();
      unsubscribeConversationHistoryDeleted();
      unsubscribeConversationCreated();
      unsubscribeConversationMemberRemoved();
      unsubscribeConversationKicked();
      unsubscribeConversationNicknameUpdated();
    };
  }, [currentUserId]);

  const filteredConversations = useMemo(() => {
    const hasSearchKeyword = Boolean(searchText.trim());
    const mergedConversations = hasSearchKeyword
      ? dedupeAndSortConversations([...conversations, ...searchedGroups])
      : conversations;

    let list = mergedConversations.filter(isConversationActiveForCurrentUser);
    if (selectedTab === 'unread') {
      list = list.filter(c => {
        const uc = getUnreadCount(c.unreadCount, currentUserId);
        return uc > 0;
      });
    } else if (selectedTab === 'group') {
      list = list.filter(c => Boolean(c.isGroup) || c.type === 'GROUP');
    }
    if (searchText.trim()) {
      const searchLower = searchText.toLowerCase();
      list = list.filter(c => {
        if (c.type === 'ALONE') {
          return 'my document'.includes(searchLower) || 'cloud của tôi'.includes(searchLower);
        }
        const otherParticipant = c.participants.find((p: Participant) => p.user._id !== user?._id);
        const nickname = otherParticipant?.nickname;
        const name = c.isGroup ? (c.name || c.nickname || t('messages.defaultGroupName')) : (nickname || `${otherParticipant?.user.firstName} ${otherParticipant?.user.lastName}`);
        return name?.toLowerCase().includes(searchLower);
      });
    }
    return list;
  }, [conversations, searchedGroups, selectedTab, searchText, t, user?._id]);

  const renderConversationItem = ({ item }: { item: Conversation }) => {
    const isAlone = item.type === 'ALONE';
    const myParticipant = item.participants.find(p => p.user._id === user?._id);
    const otherParticipantParams = item.participants.find(p => p.user._id !== user?._id);
    const otherUser = otherParticipantParams?.user;
    const activeNickname = otherParticipantParams?.nickname;
    const isPinned = Boolean(myParticipant?.isPinned);
    const activeGroupParticipants = (item.participants || []).filter((p: Participant) => !p?.leftAt && !p?.kickedAt);
    const groupMemberTotal = activeGroupParticipants.length || (item.participants || []).length;
    const groupAvatarUris = activeGroupParticipants
      .map((p: Participant, index: number) => p?.user?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.user?.firstName || `U${index + 1}`)}&background=random`)
      .filter(Boolean);
    const hasGroupAvatar = Boolean(item.isGroup && item.avatar && String(item.avatar).trim());

    const displayName = isAlone ? 'My Document' : item.isGroup ? (item.name || item.nickname || t('messages.defaultGroupName')) : (activeNickname || `${otherUser?.firstName} ${otherUser?.lastName}`);
    const displayAvatar = isAlone
      ? undefined
      : item.isGroup
        ? (hasGroupAvatar ? item.avatar : undefined)
        : (otherUser?.avatar || undefined);
    const isOnline = !isAlone && !item.isGroup && otherUser?.status === 'ACTIVE';

    const lastMsgSenderId = resolveSenderIdString(item.lastMessage?.senderId);
    const isMe = lastMsgSenderId === String(user?._id || '');
    const lastMsgType = item.lastMessage?.type || 'TEXT';

    // Format last message based on type
    let lastMessageContentRaw = item.lastMessage?.content || t('messages.defaultStartConversation');
    let lastMessageContentDisplay: string;
    let isSystemNicknameMsg = false;

    if (item.lastMessage?.isForwarded) {
      lastMessageContentDisplay = '[Tin nhắn chuyển tiếp]';
    } else {
      switch (lastMsgType) {
        case 'IMAGE':
          lastMessageContentDisplay = '📷 Hình ảnh';
          break;
        case 'VIDEO':
          lastMessageContentDisplay = '🎬 Video';
          break;
        case 'FILE':
          lastMessageContentDisplay = '📎 File';
          break;
        case 'SHARE_GROUP':
          lastMessageContentDisplay = '🔗 Đã chia sẻ link nhóm';
          break;
        case 'EMOJI':
          lastMessageContentDisplay = lastMessageContentRaw || '😀';
          break;
        case 'STICKER':
          lastMessageContentDisplay = '🏷️ Sticker';
          break;
        case 'RECALL':
          lastMessageContentDisplay = 'Tin nhắn đã được thu hồi';
          break;
        default: {
          lastMessageContentDisplay = parseSystemMessage(lastMessageContentRaw, item.participants || [], user?._id);
          // Strip @[id:name] mention format to @name for display
          lastMessageContentDisplay = lastMessageContentDisplay.replace(/@\[([^\]:]+):([^\]]+)\]/g, '@$2');
          isSystemNicknameMsg = lastMessageContentRaw !== lastMessageContentDisplay;
          break;
        }
      }
    }

    // Xử lý hiển thị tên người gửi trong Group
    let groupSenderPrefix = '';
    if (item.isGroup && !isMe && !isSystemNicknameMsg && item.lastMessage?.senderId) {
      const lastMsgSender = resolveSenderIdString(item.lastMessage.senderId);
      const sender = item.participants.find(p => p.user._id === lastMsgSender);
      if (sender) {
        groupSenderPrefix = `${sender.nickname || sender.user?.firstName || t('messages.prefix.someone')}: `;
      }
    }

    // Extract unreadCount - backend sends object with user IDs as keys
    const unreadCountValue = getUnreadCount(item.unreadCount, currentUserId);

    // Debug logging
    console.log(`[Render] ${displayName} - unreadCount raw: ${JSON.stringify(item.unreadCount)}, extracted: ${unreadCountValue}, isMe: ${isMe}, should bold: ${unreadCountValue > 0 && !isMe}`);

    return (
      <TouchableOpacity
        style={[
          styles.conversationItem,
          { backgroundColor: isDark ? '#1a1a1a' : '#ffffff' },
        ]}
        activeOpacity={0.7}
        onPress={() => router.push({
          pathname: `/(tabs)/messages/${item._id}`,
          params: {
            name: displayName,
            avatar: item.isGroup ? (item.avatar || '') : (displayAvatar || ''),
            status: isOnline ? 'ACTIVE' : 'OFFLINE',
            isGroup: item.isGroup ? 'true' : 'false',
            memberCount: item.isGroup ? String(groupMemberTotal) : undefined,
            groupAvatars: item.isGroup ? JSON.stringify(groupAvatarUris.slice(0, 3)) : undefined,
          }
        } as any)}
      >
        <View style={styles.avatarContainer}>
          {isAlone ? (
            <View style={[styles.avatar, styles.avatarInitials, { backgroundColor: '#e5efff' }]}>
              <Ionicons name="cloud-outline" size={28} color="#1d4ed8" />
            </View>
          ) : item.isGroup && !hasGroupAvatar ? (
            <View style={styles.groupCompositeAvatar}>
              {groupAvatarUris.slice(0, 3).map((uri, index) => (
                <Image
                  key={`${uri}-${index}`}
                  source={{ uri }}
                  style={[
                    styles.groupCompositeAvatarItem,
                    index === 0 ? { left: 15, top: 0 } : index === 1 ? { left: 0, top: 22 } : { left: 28, top: 22 },
                  ]}
                />
              ))}
              {groupMemberTotal > 4 && (
                <View style={styles.groupCompositeCountBadge}>
                  <Text style={styles.groupCompositeCountText}>{groupMemberTotal}</Text>
                </View>
              )}
            </View>
          ) : displayAvatar ? (
            <Image
              source={{ uri: displayAvatar }}
              style={styles.avatar}
            />
          ) : (
            <View style={[styles.avatar, styles.avatarInitials, { backgroundColor: isDark ? '#2a4a7f' : '#e5efff' }]}>
              <Text style={[styles.avatarInitialsText, { color: isDark ? '#fff' : '#1d4ed8' }]}>
                {(displayName || 'U').charAt(0).toUpperCase()}
              </Text>
            </View>
          )}
          {isOnline && <View style={styles.onlineBadge} />}
          {unreadCountValue > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>
                {unreadCountValue > 9 ? '9+' : unreadCountValue}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.contentContainer}>
          <View style={styles.headerRow}>
            <Text
              style={[
                styles.name,
                { color: isDark ? '#fff' : '#000' },
                unreadCountValue > 0 && styles.nameUnread,
              ]}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            <Text style={[styles.time, { color: isDark ? '#999' : '#666' }]}>
              {item.lastMessage?.createdAt ? new Date(item.lastMessage.createdAt).toLocaleTimeString(language === 'vi' ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit' }) : ''}
            </Text>
          </View>
          <View style={styles.messageRow}>
            <Text
              style={[
                styles.message,
                { color: isDark ? '#ccc' : '#666' },
                unreadCountValue > 0 && !isMe && {
                  fontWeight: 'bold',
                  color: isDark ? '#fff' : '#000',
                }
              ]}
              numberOfLines={1}
            >
              {isSystemNicknameMsg ? lastMessageContentDisplay : (isMe ? `${t('messages.prefix.you')}: ${lastMessageContentDisplay}` : `${groupSenderPrefix}${lastMessageContentDisplay}`)}
            </Text>
            {isPinned && (
              <View style={[styles.pinBadge, { backgroundColor: isDark ? '#1f2937' : '#eef2ff' }]}>
                <MaterialCommunityIcons name="pin" size={13} color={isDark ? '#93c5fd' : '#2563eb'} style={{ transform: [{ rotate: '30deg' }] }} />
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      <SearchHeader
        searchText={searchText}
        setSearchText={setSearchText}
        rightAction={
          <>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/notifications' as any)}
              style={styles.headerActionBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="notifications-outline" size={22} color="#fff" />
              {notificationUnreadCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText} numberOfLines={1}>
                    {notificationUnreadCount > 99 ? '99+' : String(notificationUnreadCount)}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/qr-scan' as any)}>
              <Ionicons name="qr-code-outline" size={22} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/(tabs)/messages/create-group' as any)}>
              <Ionicons name="add" size={28} color="#fff" />
            </TouchableOpacity>
          </>
        }
      />

      {/* Tabs */}
      <View style={[styles.tabsContainer, { borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <TouchableOpacity
          style={[selectedTab === 'all' && styles.tabActive]}
          onPress={() => setSelectedTab('all')}
        >
          <Text
            style={[
              styles.tabText,
              { color: selectedTab === 'all' ? '#0084ff' : isDark ? '#999' : '#666' },
            ]}
          >
            {t('messages.tab.all')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[selectedTab === 'unread' && styles.tabActive]}
          onPress={() => setSelectedTab('unread')}
        >
          <Text
            style={[
              styles.tabText,
              { color: selectedTab === 'unread' ? '#0084ff' : isDark ? '#999' : '#666' },
            ]}
          >
            {t('messages.tab.unread')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[selectedTab === 'group' && styles.tabActive]}
          onPress={() => setSelectedTab('group')}
        >
          <Text
            style={[
              styles.tabText,
              { color: selectedTab === 'group' ? '#0084ff' : isDark ? '#999' : '#666' },
            ]}
          >
            {t('messages.tab.group', { defaultValue: 'Nhóm' })}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Conversation List */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#0084ff" />
        </View>
      ) : (
        <FlatList
          data={filteredConversations}
          ListHeaderComponent={
            isSearchingGroups && searchText.trim()
              ? (
                <View style={styles.searchLoadingRow}>
                  <ActivityIndicator size="small" color="#0084ff" />
                  <Text style={[styles.searchLoadingText, { color: isDark ? '#999' : '#666' }]}>Đang tìm nhóm ẩn...</Text>
                </View>
              )
              : null
          }
          renderItem={renderConversationItem}
          keyExtractor={(item) => item._id}
          ItemSeparatorComponent={() => (
            <View style={{ height: 1, backgroundColor: isDark ? '#1a1a1a' : '#e5e5e5' }} />
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="chat-outline" size={48} color={isDark ? '#666' : '#ccc'} />
              <Text style={{ color: isDark ? '#999' : '#666', marginTop: 8 }}>{t('messages.empty')}</Text>
            </View>
          }
          refreshing={refreshing}
          onRefresh={() => {
            fetchConversations({ hydrateFromCache: false });
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerActionBtn: {
    position: 'relative',
    paddingHorizontal: 4,
  },
  notificationBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: '#ff3b30',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#1e7bfd',
  },
  notificationBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
  },
  tabsContainer: { flexDirection: 'row', borderBottomWidth: 1, paddingHorizontal: 16 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: '#0084ff' },
  tabText: { fontSize: 14, fontWeight: '500', paddingVertical: 12, marginRight: 24 },
  conversationItem: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 12 },
  avatarContainer: { position: 'relative', marginRight: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarInitials: { alignItems: 'center', justifyContent: 'center' },
  avatarInitialsText: { fontSize: 22, fontWeight: '700' },
  groupCompositeAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    position: 'relative',
    backgroundColor: 'transparent',
  },
  groupCompositeAvatarItem: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#fff',
    backgroundColor: '#e5efff',
  },
  groupCompositeCountBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#8f99a6',
    borderWidth: 1.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupCompositeCountText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  onlineBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#44b700',
    borderWidth: 2,
    borderColor: '#fff',
  },
  unreadBadge: {
    position: 'absolute',
    right: -4,
    top: -4,
    backgroundColor: '#ff3b30',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  unreadText: { color: '#fff', fontSize: 10, fontWeight: '700', paddingHorizontal: 4 },
  contentContainer: { flex: 1, justifyContent: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  name: { fontSize: 16, fontWeight: '500', flex: 1 },
  nameUnread: { fontWeight: '700' },
  message: { fontSize: 14, flex: 1 },
  messageRow: { flexDirection: 'row', alignItems: 'center' },
  pinBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  time: { fontSize: 12, marginLeft: 8 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  searchLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  searchLoadingText: {
    fontSize: 13,
    fontWeight: '500',
  },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 100 },
});


