import { SearchHeader } from '@/src/components/common/SearchHeader';
import { chatDB } from '@/src/db/database';
import { conversationService } from '@/src/services/conversationService';
import { onConversationDeleted, onLocalConversationRead, onNewMessage, onUnreadReset } from '@/src/socket/message-emitter';
import { useAuthStore } from '@/src/store/useAuthStore'; // Sửa từ AuthContext sang useAuthStore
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
  type?: string;
  avatar?: string;
  lastMessage?: {
    content: string;
    createdAt: string;
    senderId: string;
  };
  unreadCount: number | { [userId: string]: number }; // Can be object from backend or number from local state
  isGroup: boolean;
  participants: Participant[];
}

export default function MessagesScreen() {
  const router = useRouter();
  const { user } = useAuthStore(); // Lấy thông tin user hiện tại từ store
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [searchText, setSearchText] = useState('');
  const [selectedTab, setSelectedTab] = useState<'all' | 'unread'>('all');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Track conversations that were marked as read by current user
  // to prevent message:new from resetting unreadCount back
  const readConversationsRef = useRef<Set<string>>(new Set());

  const fetchConversations = async () => {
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
      
      if (cachedConversations.length > 0) {
        console.log('[MessageList] Displaying', cachedConversations.length, 'cached conversations');
        setConversations(cachedConversations);
      }
      
      // 2. FETCH FROM API (in background)
      console.log('[MessageList] Fetching fresh data from API...');
      const apiConversations = await conversationService.getMyConversations();
      
      // 4. MERGE WITH SMART LOGIC (before caching to DB)
      console.log('[MessageList] Merging with current state');
      const mergedConversations = apiConversations.map((apiConversation: any) => {
        // Ensure isGroup is always defined correctly based on type
        apiConversation.isGroup = apiConversation.type === 'GROUP';
        apiConversation.name = apiConversation.name || apiConversation.nickname || 'Nhóm mới';

        const prevConversation = cachedConversations.find(c => c._id === apiConversation._id);
        
        // Check cache - nếu server đã confirm unreadCount = 0 nhưng API còn trả về data cũ
        if (unreadCountCache.shouldUseCacheSync(apiConversation._id, apiConversation.unreadCount, user?._id)) {
          console.log(`[MessageList] Sử dụng cached unreadCount cho conversation ${apiConversation._id}`);
          const cached = unreadCountCache.getCacheSync(apiConversation._id);
          return { ...apiConversation, unreadCount: cached };
        }
        
        // If this conversation was marked as read by user AND current state shows 0
        if (readConversationsRef.current.has(apiConversation._id) && prevConversation) {
          const prevUnread = typeof prevConversation.unreadCount === 'object'
            ? (prevConversation.unreadCount as any)[user?._id || ''] || 0
            : (prevConversation.unreadCount || 0);
          
          if (prevUnread === 0) {
            console.log(`[MessageList] Sử dụng local state unreadCount=0 cho conversation ${apiConversation._id}`);
            return { ...apiConversation, unreadCount: 0 };
          }
        }
        
        return apiConversation;
      });

      // 3. CACHE MERGED DATA TO DATABASE (after applying cache logic)
      console.log('[MessageList] Caching merged data to database...');
      try {
          await chatDB.cacheConversations(mergedConversations);

          const validIds = new Set(mergedConversations.map((c: any) => c._id));
          for (const cc of cachedConversations) {
            if (!validIds.has(cc._id)) {
               await chatDB.deleteConversation(cc._id).catch(() => {});
            }
          }
        } catch (cacheError: any) {
        if (cacheError?.message?.includes('not initialized')) {
          console.warn('[MessageList] DB not ready for caching yet, will retry on next load');
        } else {
          console.error('[MessageList] Failed to cache conversations:', cacheError);
        }
      }
      
      // 5. UPDATE STATE WITH MERGED DATA
      console.log('[MessageList] Updating state with merged data');
      setConversations(mergedConversations);
    } catch (error) {
      console.error('[MessageList] Failed to fetch conversations:', error);
      // If API fails but cache exists, that's ok (offline scenario)
      // User can still see cached conversations
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

  useEffect(() => {
    // Setup event emitter listeners - these persist across screen transitions
    console.log('[MessageList] Setting up message emitter listeners');
    
    // Inline callbacks
    const handleNewMessage = (msg: any) => {
      console.log('[MessageList] Received message:new event', msg);
      console.log('[MessageList] Current user ID:', user?._id);
      console.log('[MessageList] Message sender ID:', msg.senderId);
      
      if (!msg?.conversationId) {
        console.log('[MessageList] No conversationId in message, skipping');
        return;
      }
      
      setConversations(prev => {
        const index = prev.findIndex(c => c._id === msg.conversationId);
        console.log('[MessageList] Found conversation index:', index);
        
        if (index !== -1) {
          const updated = [...prev];
          const conversation = { ...updated[index] };
          
          conversation.lastMessage = {
            content: msg.content || '',
            createdAt: msg.createdAt || new Date().toISOString(),
            senderId: msg.senderId
          };
          
          // Backend sends unreadCount as object with user IDs as keys
          // Extract the current user's unreadCount value
          let currentUnreadCount = 0;
          if (typeof conversation.unreadCount === 'object' && conversation.unreadCount !== null) {
            currentUnreadCount = (conversation.unreadCount as any)[user?._id || ''] || 0;
          } else {
            currentUnreadCount = conversation.unreadCount || 0;
          }
          
          console.log('[MessageList] Extracted unreadCount for current user:', currentUnreadCount);
          
          // Only increment unreadCount if message is from others, not from current user
          console.log('[MessageList] Is message from current user?', msg.senderId === user?._id);
          console.log('[MessageList] Current unreadCount before:', currentUnreadCount);
          
          if (msg.senderId !== user?._id) {
            // Check if this conversation was marked as read by current user
            const wasMarkedAsRead = readConversationsRef.current.has(msg.conversationId);
            
            if (wasMarkedAsRead && currentUnreadCount === 0) {
              // Still 0 - user viewed but didn't reply
              console.log('[MessageList] Conversation was marked as read, not incrementing unreadCount');
              conversation.unreadCount = 1;
            } else {
              // Increment normally
              conversation.unreadCount = currentUnreadCount + 1;
            }
          } else {
            // Keep as number for current user's messages
            conversation.unreadCount = currentUnreadCount;
          }
          
          console.log('[MessageList] Current unreadCount after:', conversation.unreadCount);
          console.log('[MessageList] Updated conversation:', conversation);
          
          updated.splice(index, 1);
          return [conversation, ...updated];
        }
        
        // NẾU INDEX === -1 (ĐOẠN CHAT MỚI HOẶC VỪA NHẮN LẠI SAU KHI XÓA)
        console.log('[MessageList] Đoạn chat mới chưa có mặt trong List, đang fetch bổ sung từ API...');
        setTimeout(() => {
          conversationService.getById(msg.conversationId).then(res => {
            const newConv = res?.data ? res.data : res;
            if (newConv) {
              newConv.isGroup = newConv.type === 'GROUP';
              newConv.name = newConv.name || newConv.nickname || 'Nhóm mới';
              setConversations(curr => {
                // Kiểm tra lại lần nữa để phòng duplicate
                if (curr.some(c => c._id === newConv._id)) return curr;
                return [newConv, ...curr];
              });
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
      const unreadCountForUser = typeof data.unreadCount === 'object' && data.unreadCount !== null
        ? ((data.unreadCount as any)[user?._id || ''] || 0)
        : (data.unreadCount || 0);
      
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

    // Subscribe to emitter events - these return cleanup functions that work reliably
    const unsubscribeMessage = onNewMessage(handleNewMessage);
    const unsubscribeUnread = onUnreadReset(handleUnreadReset);
    const unsubscribeLocalRead = onLocalConversationRead(handleLocalConversationRead);
    const unsubscribeConversationDeleted = onConversationDeleted(handleConversationDeleted);
    
    return () => {
      console.log('[MessageList] Cleaning up message emitter listeners');
      unsubscribeMessage();
      unsubscribeUnread();
      unsubscribeLocalRead();
      unsubscribeConversationDeleted();
    };
  }, []);

  const filteredConversations = useMemo(() => {
    let list = conversations;
    if (selectedTab === 'unread') {
      list = list.filter(c => {
         const uc = typeof c.unreadCount === 'object' && c.unreadCount !== null
            ? (c.unreadCount as any)[user?._id || ''] || 0
            : (c.unreadCount || 0);
         return uc > 0;
      });
    }
    if (searchText.trim()) {
      const searchLower = searchText.toLowerCase();
      list = list.filter(c => {
        const otherParticipant = c.participants.find(p => p.user._id !== user?._id);
        const nickname = otherParticipant?.nickname;
        const name = c.isGroup ? (c.name || (c as any).nickname || 'Nhóm mới') : (nickname || `${otherParticipant?.user.firstName} ${otherParticipant?.user.lastName}`);
        return name?.toLowerCase().includes(searchLower);
      });
    }
    return list;
  }, [conversations, selectedTab, searchText, user?._id]);

  const renderConversationItem = ({ item }: { item: Conversation }) => {
    const otherParticipantParams = item.participants.find(p => p.user._id !== user?._id);
    const otherUser = otherParticipantParams?.user;
    const activeNickname = otherParticipantParams?.nickname;

    const displayName = item.isGroup ? (item.name || (item as any).nickname || 'Nhóm mới') : (activeNickname || `${otherUser?.firstName} ${otherUser?.lastName}`);
    const displayAvatar = item.isGroup 
      ? (item.avatar || 'https://ui-avatars.com/api/?name=Group&background=random')
      : (otherUser?.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=default');
    const isOnline = !item.isGroup && otherUser?.status === 'ACTIVE';

    const isMe = item.lastMessage?.senderId === user?._id;
    let lastMessageContentRaw = item.lastMessage?.content || 'Bắt đầu cuộc trò chuyện';
    let lastMessageContentDisplay = parseSystemMessage(lastMessageContentRaw, item.participants || [], user?._id);
    let isSystemNicknameMsg = lastMessageContentRaw !== lastMessageContentDisplay;

    // Xử lý hiển thị tên người gửi trong Group
    let groupSenderPrefix = '';
    if (item.isGroup && !isMe && !isSystemNicknameMsg && item.lastMessage?.senderId) {
      const sender = item.participants.find(p => p.user._id === item.lastMessage?.senderId);
      if (sender) {
        groupSenderPrefix = `${sender.nickname || sender.user?.firstName || 'Ai đó'}: `;
      }
    }

    // Extract unreadCount - backend sends object with user IDs as keys
    const unreadCountValue = typeof item.unreadCount === 'object' && item.unreadCount !== null
      ? (item.unreadCount as any)[user?._id || ''] || 0
      : (item.unreadCount || 0);
    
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
            avatar: displayAvatar,
            status: isOnline ? 'ACTIVE' : 'OFFLINE'
          }
        } as any)}
      >
        <View style={styles.avatarContainer}>
            <Image
              source={{ uri: displayAvatar }}
              style={styles.avatar}
            />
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
              {item.lastMessage?.createdAt ? new Date(item.lastMessage.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}
            </Text>
          </View>
            <Text 
              style={[
                styles.message, 
                { color: isDark ? '#ccc' : '#666' },
                unreadCountValue > 0 && !isMe && {
                  fontWeight: 'bold',
                  color: isDark ? '#fff' : '#000', // Bold + darker color for unread
                }
              ]} 
              numberOfLines={1}
            >
              {isSystemNicknameMsg ? lastMessageContentDisplay : (isMe ? `Bạn: ${lastMessageContentDisplay}` : `${groupSenderPrefix}${lastMessageContentDisplay}`)}
            </Text>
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
            Tất cả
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
            Chưa đọc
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
          renderItem={renderConversationItem}
          keyExtractor={(item) => item._id}
          ItemSeparatorComponent={() => (
            <View style={{ height: 1, backgroundColor: isDark ? '#1a1a1a' : '#e5e5e5' }} />
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="chat-outline" size={48} color={isDark ? '#666' : '#ccc'} />
              <Text style={{ color: isDark ? '#999' : '#666', marginTop: 8 }}>Không có tin nhắn</Text>
            </View>
          }
          refreshing={loading}
          onRefresh={fetchConversations}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabsContainer: { flexDirection: 'row', borderBottomWidth: 1, paddingHorizontal: 16 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: '#0084ff' },
  tabText: { fontSize: 14, fontWeight: '500', paddingVertical: 12, marginRight: 24 },
  conversationItem: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 12 },
  avatarContainer: { position: 'relative', marginRight: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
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
  message: { fontSize: 14 },
  time: { fontSize: 12, marginLeft: 8 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 100 },
});


