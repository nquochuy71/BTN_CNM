import { conversationService } from '@/src/services/conversationService';
import { messageService } from '@/src/services/messageService';
import { callSocket } from '@/src/socket/call.socket';
import { chatSocket } from '@/src/socket/chat.socket';
import { emitConversationDeleted, emitLocalConversationRead, onNewMessage } from '@/src/socket/message-emitter';
import { useAuthStore } from '@/src/store/useAuthStore';
import { parseSystemMessage } from '@/src/utils/messageParser';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useColorScheme,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Message {
  _id: string;
  content: string;
  senderId: string;
  type: string;
  createdAt: string;
  sender?: {
    firstName: string;
    lastName: string;
    avatar: string;
  };
}

const TypingIndicator = () => {
  const [dots, setDots] = React.useState('');
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  React.useEffect(() => {
    const interval = setInterval(() => {
      setDots(prev => (prev.length < 3 ? prev + '.' : ''));
    }, 400);
    return () => clearInterval(interval);
  }, []);

  return (
    <View style={styles.typingContainer}>
      <Text style={[styles.typingText, { color: isDark ? '#999' : '#666' }]}>
        Đang soạn tin nhắn{dots}
      </Text>
    </View>
  );
};

export default function ChatDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<any>();
  const isNewFromContact = params.isNewFromContact === 'true';
  const initialIsGroup = Array.isArray(params.isGroup) ? params.isGroup[0] === 'true' : params.isGroup === 'true';
  const initialMemberCount = Number(Array.isArray(params.memberCount) ? params.memberCount[0] : params.memberCount) || 0;
  const initialGroupAvatarsRaw = Array.isArray(params.groupAvatars) ? params.groupAvatars[0] : params.groupAvatars;
  const { name: initialName, avatar: initialAvatar, status: initialStatus } = params;
  
  const { user } = useAuthStore();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversation, setConversation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [conversationId, setConversationId] = useState(params.conversationId);
  const flatListRef = useRef<FlatList>(null);
  const handledBlockedAccessRef = useRef(false);

  // Derived header data with Instant UI support
  const otherParticipantParams = conversation?.participants?.find((p: any) => p.user._id !== user?._id);
  const otherParticipant = otherParticipantParams?.user;
  const activeNickname = otherParticipantParams?.nickname;
  const isGroupConversation = Boolean(conversation?.isGroup || conversation?.type === 'GROUP' || initialIsGroup);
  const activeGroupParticipants = (conversation?.participants || []).filter((p: any) => !p?.leftAt && !p?.kickedAt);
  const initialGroupAvatarUris = useMemo(() => {
    if (!initialGroupAvatarsRaw) return [];
    try {
      const parsed = JSON.parse(String(initialGroupAvatarsRaw));
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((uri: unknown): uri is string => typeof uri === 'string' && uri.trim().length > 0);
    } catch {
      return [];
    }
  }, [initialGroupAvatarsRaw]);

  const groupAvatarUrisForInfo = useMemo(() => {
    if (activeGroupParticipants.length > 0) {
      return activeGroupParticipants
        .map((p: any, index: number) => p?.user?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.user?.firstName || `U${index + 1}`)}&background=random`)
        .filter(Boolean)
        .slice(0, 3);
    }

    return initialGroupAvatarUris.slice(0, 3);
  }, [activeGroupParticipants, initialGroupAvatarUris]);

  const liveGroupMemberCount = activeGroupParticipants.length || (conversation?.participants?.length || 0);
  const displayGroupMemberCount = liveGroupMemberCount || initialMemberCount;

  const displayName = initialName || (isGroupConversation ? conversation?.name : (activeNickname || (otherParticipant ? `${otherParticipant.firstName} ${otherParticipant.lastName}` : '')));
  const displayStatus = isGroupConversation
    ? `${displayGroupMemberCount} thành viên`
    : (conversation ? (otherParticipant?.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngoại tuyến') : (initialStatus === 'ACTIVE' ? 'Đang hoạt động' : 'Ngoại tuyến'));
  const displayAvatar = initialAvatar || (isGroupConversation ? conversation?.avatar || 'https://ui-avatars.com/api/?name=Group&background=random' : otherParticipant?.avatar);
  const isOnline = isGroupConversation ? false : (conversation ? otherParticipant?.status === 'ACTIVE' : initialStatus === 'ACTIVE');
  const targetUserId = otherParticipant?._id;

  useEffect(() => {
    if (!isGroupConversation || !displayAvatar) return;
    Image.prefetch(String(displayAvatar)).catch(() => undefined);
  }, [displayAvatar, isGroupConversation]);

  const isCurrentUserActiveMember = useCallback((conversationData: any) => {
    if (!conversationData) return false;
    const isGroup = Boolean(conversationData?.isGroup || conversationData?.type === 'GROUP');
    if (!isGroup) return true;

    const me = conversationData?.participants?.find(
      (p: any) => String(p?.user?._id || p?.user || '') === String(user?._id || '')
    );

    if (!me) return false;
    return !me.leftAt && !me.kickedAt;
  }, [user?._id]);

  const handleBlockedGroupAccess = useCallback((blockedConversationId?: string) => {
    if (handledBlockedAccessRef.current) return;
    handledBlockedAccessRef.current = true;

    if (blockedConversationId) {
      emitConversationDeleted({ conversationId: String(blockedConversationId) });
    }

    Alert.alert('Không thể truy cập', 'Bạn đã rời nhóm hoặc không còn là thành viên của nhóm này.', [
      {
        text: 'OK',
        onPress: () => {
          router.dismissAll();
          router.replace('/(tabs)/messages');
        },
      },
    ]);
  }, [router]);

  const startCall = (callType: 'video' | 'audio') => {
    if (!conversationId) {
      Alert.alert('Không thể gọi', 'Thiếu conversationId.');
      return;
    }

    if (!callSocket.isConnected()) {
      Alert.alert('Không thể gọi', 'Kết nối cuộc gọi chưa sẵn sàng, vui lòng thử lại sau vài giây.');
      return;
    }

    if (conversation?.isGroup) {
      Alert.alert('Chưa hỗ trợ', 'Hiện chỉ hỗ trợ cuộc gọi 1:1.');
      return;
    }

    if (!targetUserId) {
      Alert.alert('Không thể gọi', 'Không tìm thấy người nhận cuộc gọi.');
      return;
    }

    const query =
      `conversationId=${encodeURIComponent(String(conversationId))}` +
      `&peerUserId=${encodeURIComponent(String(targetUserId))}` +
      `&role=caller` +
      `&callType=${encodeURIComponent(callType)}` +
      `&displayName=${encodeURIComponent(displayName || 'Người dùng')}`;

    router.push(`/(tabs)/video-call/${conversationId}?${query}` as any);
  };

  const fetchMessages = useCallback(async (cId: string = conversationId) => {
    if (!cId) return;
    try {
      const res = await messageService.getMessages(cId);
      if (res && res.data) {
        setMessages(res.data.sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()));
      }
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  const fetchConversationInfo = useCallback(async () => {
    if (!conversationId && !isNewFromContact) return;
    
    try {
      if (isNewFromContact && params.conversationId) {
        // Here params.conversationId is actually the target user's ID
        const targetUserId = params.conversationId;
        console.log('[ChatDetail] Creating/getting conversation with user:', targetUserId);
        const res = await conversationService.getOrCreateAloneConversation(targetUserId);
        
        if (res && res._id) {
          if (!isCurrentUserActiveMember(res)) {
            handleBlockedGroupAccess(res._id);
            return null;
          }

          setConversationId(res._id);
          setConversation(res);
          return res;
        }
      } else if (conversationId) {
        const info = await conversationService.getById(conversationId);
        // Backend returns structure with data or direct object depending on workaround
        const actualInfo = info?.data ? info.data : info;

        if (actualInfo && !isCurrentUserActiveMember(actualInfo)) {
          handleBlockedGroupAccess(actualInfo._id || conversationId);
          return null;
        }

        setConversation(actualInfo);
        return actualInfo;
      }
    } catch (error) {
      console.error('Failed to fetch conversation info:', error);
    }
  }, [conversationId, isNewFromContact, params.conversationId, isCurrentUserActiveMember, handleBlockedGroupAccess]);

  useEffect(() => {
    fetchConversationInfo().then((info) => {
      if (info && info._id) {
        fetchMessages(info._id);
        
        // Ensure socket is connected and join room
        const timer = setTimeout(() => {
          chatSocket.joinRoom(info._id);
          chatSocket.markRead(info._id); // Mark as read khi vào cuộc trò chuyện
          
          // Emit local event to immediately reset unreadCount in messages list
          emitLocalConversationRead(info._id);
        }, 100);

        return () => clearTimeout(timer);
      } else {
        setLoading(false);
      }
    });

  }, [fetchConversationInfo, fetchMessages]);

  useEffect(() => {
    const handleNewMessage = (msg: any) => {
      // Kiểm tra nếu tin nhắn là cho cuộc trò chuyện này
      if (msg.conversationId === conversationId) {
        console.log('[ChatDetail] New message received:', msg);
        setMessages(prev => {
          const updated = [...prev, msg];
          // Auto scroll to end khi có tin nhắn mới
          // Delay để đảm bảo FlatList đã render
          setTimeout(() => {
            flatListRef.current?.scrollToEnd({ animated: true });
          }, 50);
          return updated;
        });
      }
    };

    const handleTypingStart = (data: any) => {
      if (data.conversationId === conversationId && data.userId !== user?._id) {
        setIsTyping(true);
      }
    };

    const handleTypingStop = (data: any) => {
      if (data.conversationId === conversationId && data.userId !== user?._id) {
        setIsTyping(false);
      }
    };

    // Use emitter for message:new events
    const unsubscribeMessage = onNewMessage(handleNewMessage);
    
    // Keep socket methods for typing and sending
    chatSocket.onTypingStart(handleTypingStart);
    chatSocket.onTypingStop(handleTypingStop);

    return () => {
      unsubscribeMessage();
      chatSocket.offTypingStart(handleTypingStart);
      chatSocket.offTypingStop(handleTypingStop);
      if (conversationId) {
        chatSocket.emitTypingStop(conversationId);
      }
    };
  }, [conversationId, user?._id]);

  const handleSendMessage = () => {
    if (messageText.trim() && conversationId) {
      const payload = {
        conversationId,
        content: messageText,
        type: 'TEXT',
        senderId: user?._id,
      };

      // Gửi qua socket để nhanh hơn (hoặc dùng API tùy kiến trúc)
      chatSocket.sendMessage(payload, (res: any) => {
        if (!res.success) {
          console.error('Failed to send message:', res.error);
        }
      });

      setMessageText('');
      chatSocket.emitTypingStop(conversationId);
    }
  };

  const handleInputFocus = () => {
    if (conversationId) {
      chatSocket.emitTypingStart(conversationId);
    }
  };

  const handleInputBlur = () => {
    if (conversationId) {
      chatSocket.emitTypingStop(conversationId);
    }
  };

  const renderMessageItem = ({ item }: { item: Message }) => {
    if (item.type === 'SYSTEM') {
      const contentDisplay = parseSystemMessage(item.content, conversation?.participants || [], user?._id);

      return (
        <View style={styles.systemMessageContainer}>
           <Text style={styles.systemMessageText}>{contentDisplay}</Text>
        </View>
      );
    }

    const isMe = item.senderId === user?._id;
    return (
      <View
        style={[
          styles.messageContainer,
          isMe ? styles.userMessageContainer : styles.otherMessageContainer,
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            {
              backgroundColor: isMe ? '#0084ff' : isDark ? '#333' : '#f0f0f0',
            },
          ]}
        >
          <Text
            style={[
              styles.messageText,
              { color: isMe ? '#fff' : isDark ? '#fff' : '#000' },
            ]}
          >
            {item.content}
          </Text>
        </View>
        <Text style={[styles.messageTime, { color: isDark ? '#999' : '#666' }]}>
          {new Date(item.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#fff',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]} numberOfLines={1}>
            {displayName || 'Đang tải...'}
          </Text>
          <Text style={[styles.headerSubtitle, { color: isOnline ? '#44b700' : isDark ? '#999' : '#666' }]}>
            {displayStatus}
          </Text>
        </View>
        <TouchableOpacity style={styles.headerButton} onPress={() => startCall('audio')}>
          <Ionicons name="call" size={20} color="#0084ff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerButton} onPress={() => startCall('video')}>
          <Ionicons name="videocam" size={20} color="#0084ff" />
        </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => {
                const infoAvatar = isGroupConversation
                  ? (conversation?.avatar || (typeof initialAvatar === 'string' ? initialAvatar : '') || '')
                  : (displayAvatar || '');

                if (infoAvatar) {
                  Image.prefetch(infoAvatar).catch(() => undefined);
                }

                router.push({
                  pathname: `/(tabs)/messages/${conversationId}/info`,
                  params: {
                    name: displayName || '',
                    avatar: infoAvatar,
                    isGroup: isGroupConversation ? 'true' : 'false',
                    groupAvatars: isGroupConversation ? JSON.stringify(groupAvatarUrisForInfo) : undefined,
                  },
                } as any);
            }}
          >
          <Ionicons name="information-circle" size={22} color="#0084ff" />
        </TouchableOpacity>
      </View>

      {/* Messages List */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="small" color="#0084ff" />
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderMessageItem}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.messagesList}
          // Auto scroll to end only on initial load, new messages handle their own scroll
          onLayout={() => {
            if (messages.length > 0) {
              flatListRef.current?.scrollToEnd({ animated: false });
            }
          }}
        />
      )}

      {/* Typing Indicator */}
      {isTyping && (
        <View style={styles.typingIndicator}>
          <TypingIndicator />
        </View>
      )}

      {/* Message Input */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
      >
        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: isDark ? '#1a1a1a' : '#fff',
              borderTopColor: isDark ? '#333' : '#e5e5e5',
            },
          ]}
        >
          <TouchableOpacity style={styles.actionButton}>
            <Ionicons name="add-circle" size={28} color="#0084ff" />
          </TouchableOpacity>

          <TextInput
            style={[
              styles.messageInput,
              {
                backgroundColor: isDark ? '#333' : '#f0f2f5',
                color: isDark ? '#fff' : '#000',
              },
            ]}
            placeholder="Nhập tin nhắn..."
            placeholderTextColor={isDark ? '#888' : '#999'}
            value={messageText}
            onChangeText={setMessageText}
            onFocus={handleInputFocus}
            onBlur={handleInputBlur}
            multiline
          />

          <TouchableOpacity 
            onPress={handleSendMessage} 
            style={[styles.sendButton, !messageText.trim() && { opacity: 0.5 }]}
            disabled={!messageText.trim()}
          >
            <Ionicons name="send" size={22} color="#0084ff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    height: 60,
  },
  backButton: { padding: 8 },
  headerInfo: { flex: 1, marginLeft: 4 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerSubtitle: { fontSize: 12 },
  headerButton: { padding: 8 },
  messagesList: { paddingHorizontal: 12, paddingVertical: 12 },
  messageContainer: { marginBottom: 12, alignItems: 'flex-end' },
  userMessageContainer: { alignItems: 'flex-end' },
  otherMessageContainer: { alignItems: 'flex-start' },
  messageBubble: { maxWidth: '75%', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
  messageText: { fontSize: 15, lineHeight: 20 },
  messageTime: { fontSize: 11, marginTop: 4, marginHorizontal: 4 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 10, borderTopWidth: 1 },
  actionButton: { padding: 8 },
  messageInput: { flex: 1, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, fontSize: 15, maxHeight: 100, marginHorizontal: 4 },
  sendButton: { padding: 8 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  typingIndicator: { paddingHorizontal: 16, paddingVertical: 4 },
  typingText: { fontSize: 13, fontStyle: 'italic', fontWeight: '500' },
  typingContainer: { flexDirection: 'row', alignItems: 'center' },
  systemMessageContainer: { marginVertical: 12, alignItems: 'center', paddingHorizontal: 16 },
  systemMessageText: { fontSize: 13, color: '#888', textAlign: 'center' },
});
