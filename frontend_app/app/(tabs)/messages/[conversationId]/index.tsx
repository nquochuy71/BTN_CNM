import { ChatUploadFile, chatUploadService } from '@/src/services/chatUploadService';
import { conversationService } from '@/src/services/conversationService';
import { messageService } from '@/src/services/messageService';
import { callSocket } from '@/src/socket/call.socket';
import { chatSocket } from '@/src/socket/chat.socket';
import { emitConversationDeleted, emitLocalConversationRead, onNewMessage } from '@/src/socket/message-emitter';
import { useAuthStore } from '@/src/store/useAuthStore';
import { parseSystemMessage } from '@/src/utils/messageParser';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

const CHAT_MAX_UPLOAD_FILES = 10;
const CHAT_IMAGE_SIZE = Math.min(260, Math.round(Dimensions.get('window').width * 0.65));

interface MessageAttachment {
  url: string;
  fileName?: string;
  fileSize?: number;
  mediaType: 'IMAGE' | 'VIDEO' | 'RAW';
}

interface Message {
  _id: string;
  content: string;
  senderId: string | { _id: string };
  type: string;
  createdAt: string;
  attachments?: MessageAttachment[];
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
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [conversationId, setConversationId] = useState(params.conversationId);
  const flatListRef = useRef<FlatList>(null);
  const handledBlockedAccessRef = useRef(false);

  const resolveSenderId = (sender: Message['senderId']) => {
    if (!sender) return '';
    if (typeof sender === 'string') return sender;
    return sender._id || '';
  };

  const normalizeUploadMimeType = (asset: any) => {
    if (asset?.mimeType) return asset.mimeType;
    if (asset?.type === 'video') return 'video/mp4';
    return 'image/jpeg';
  };

  const buildUploadFileName = (asset: any, index: number) => {
    if (asset?.fileName && String(asset.fileName).trim()) {
      return asset.fileName;
    }

    const mimeType = normalizeUploadMimeType(asset);
    const extFromMime = mimeType.split('/')[1] || (asset?.type === 'video' ? 'mp4' : 'jpg');
    return `chat-media-${Date.now()}-${index}.${extFromMime}`;
  };

  const openImageViewer = (imageUrls: string[], startIndex: number) => {
    if (!imageUrls.length) return;

    setViewerImages(imageUrls);
    setViewerIndex(startIndex);
    setViewerVisible(true);
  };

  const closeImageViewer = () => {
    setViewerVisible(false);
    setViewerImages([]);
    setViewerIndex(0);
  };

  const showPreviousImage = () => {
    setViewerIndex((prev) => (prev > 0 ? prev - 1 : prev));
  };

  const showNextImage = () => {
    setViewerIndex((prev) => (prev < viewerImages.length - 1 ? prev + 1 : prev));
  };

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
  const currentUserId = String(user?._id || '');
  const creatorId = String(conversation?.creator?._id || conversation?.creator || '');
  const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);
  const onlyCreatorCanChat = Boolean(isGroupConversation && conversation?.settings?.onlyAdminCanChat);
  const canCurrentUserCompose = !onlyCreatorCanChat || isCreator;
  const activeQuickReaction = String(conversation?.quickReaction || '👍');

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

    appAlert('Không thể truy cập', 'Bạn đã rời nhóm hoặc không còn là thành viên của nhóm này.', [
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
      appAlert('Không thể gọi', 'Thiếu conversationId.');
      return;
    }

    if (!callSocket.isConnected()) {
      appAlert('Không thể gọi', 'Kết nối cuộc gọi chưa sẵn sàng, vui lòng thử lại sau vài giây.');
      return;
    }

    if (conversation?.isGroup) {
      appAlert('Chưa hỗ trợ', 'Hiện chỉ hỗ trợ cuộc gọi 1:1.');
      return;
    }

    if (!targetUserId) {
      appAlert('Không thể gọi', 'Không tìm thấy người nhận cuộc gọi.');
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

  useEffect(() => {
    const handleSettingsUpdated = (data: any) => {
      const incomingConversation = data?.conversation;
      const incomingConversationId = String(incomingConversation?._id || data?.conversationId || '');

      if (!incomingConversationId || incomingConversationId !== String(conversationId || '')) {
        return;
      }

      if (incomingConversation) {
        setConversation(incomingConversation);
        return;
      }

      if (data?.settings && typeof data.settings === 'object') {
        setConversation((prev: any) => ({
          ...(prev || {}),
          settings: {
            ...(prev?.settings || {}),
            ...data.settings,
          },
        }));
      }
    };

    chatSocket.onConversationSettingsUpdated(handleSettingsUpdated);
    return () => {
      chatSocket.offConversationSettingsUpdated(handleSettingsUpdated);
    };
  }, [conversationId]);

  useEffect(() => {
    const sameConversation = (id: any) => String(id || '') === String(conversationId || '');

    const applyIncomingConversation = (incomingConversation: any) => {
      if (!incomingConversation) return;

      const incomingConversationId = String(incomingConversation?._id || '');
      if (!sameConversation(incomingConversationId)) {
        return;
      }

      if (!isCurrentUserActiveMember(incomingConversation)) {
        handleBlockedGroupAccess(incomingConversationId);
        return;
      }

      setConversation(incomingConversation);
    };

    const handleMemberAdded = (data: any) => {
      applyIncomingConversation(data?.conversation);
    };

    const handleMemberRemoved = (data: any) => {
      const removedUserId = String(data?.removedUserId || '');
      if (removedUserId && removedUserId === String(user?._id || '')) {
        handleBlockedGroupAccess(String(conversationId || ''));
        return;
      }

      applyIncomingConversation(data?.conversation);
    };

    const handleMemberLeft = (data: any) => {
      const leftUserId = String(data?.leftUserId || '');
      if (leftUserId && leftUserId === String(user?._id || '')) {
        handleBlockedGroupAccess(String(conversationId || ''));
        return;
      }

      applyIncomingConversation(data?.conversation);
    };

    const handleAdminUpdated = (data: any) => {
      applyIncomingConversation(data);
    };

    const handleJoinApproved = (data: any) => {
      applyIncomingConversation(data?.conversation);
    };

    chatSocket.onConversationMemberAdded(handleMemberAdded);
    chatSocket.onConversationMemberRemoved(handleMemberRemoved);
    chatSocket.onConversationMemberLeft(handleMemberLeft);
    chatSocket.onConversationAdminUpdated(handleAdminUpdated);
    chatSocket.onGroupJoinApproved(handleJoinApproved);

    return () => {
      chatSocket.offConversationMemberAdded(handleMemberAdded);
      chatSocket.offConversationMemberRemoved(handleMemberRemoved);
      chatSocket.offConversationMemberLeft(handleMemberLeft);
      chatSocket.offConversationAdminUpdated(handleAdminUpdated);
      chatSocket.offGroupJoinApproved(handleJoinApproved);
    };
  }, [conversationId, user?._id, isCurrentUserActiveMember, handleBlockedGroupAccess]);

  useEffect(() => {
    const handleQuickReactionUpdated = (data: any) => {
      if (String(data?.conversationId || '') !== String(conversationId || '')) {
        return;
      }

      const quickReactionEmoji = data?.quickReactionEmoji;
      if (!quickReactionEmoji) return;

      setConversation((prev: any) => ({
        ...(prev || {}),
        quickReaction: quickReactionEmoji,
      }));
    };

    chatSocket.onQuickReactionUpdated(handleQuickReactionUpdated);
    return () => {
      chatSocket.offQuickReactionUpdated(handleQuickReactionUpdated);
    };
  }, [conversationId]);

  const handleSendMessage = () => {
    if (!canCurrentUserCompose) {
      return;
    }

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

  const handleSendQuickReaction = () => {
    if (!canCurrentUserCompose || !conversationId || isUploadingMedia) {
      return;
    }

    const payload = {
      conversationId,
      content: activeQuickReaction,
      type: 'TEXT',
      senderId: user?._id,
    };

    chatSocket.sendMessage(payload, (res: any) => {
      if (!res?.success) {
        console.error('Failed to send quick reaction:', res?.error || res);
      }
    });

    chatSocket.emitTypingStop(conversationId);
  };

  const handlePickAndSendMedia = async () => {
    if (!canCurrentUserCompose) {
      return;
    }

    if (!conversationId) {
      appAlert('Không thể gửi file', 'Thiếu thông tin cuộc trò chuyện.');
      return;
    }

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        appAlert('Quyền truy cập', 'Bạn cần cấp quyền thư viện để chọn ảnh/video.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        allowsMultipleSelection: true,
        quality: 0.9,
        selectionLimit: CHAT_MAX_UPLOAD_FILES,
      });

      if (result.canceled) {
        return;
      }

      const assets = result.assets || [];
      if (assets.length === 0) {
        return;
      }

      const files: ChatUploadFile[] = assets
        .slice(0, CHAT_MAX_UPLOAD_FILES)
        .map((asset: any, index: number) => ({
          uri: asset.uri,
          name: buildUploadFileName(asset, index),
          type: normalizeUploadMimeType(asset),
        }));

      if (files.length === 0) {
        appAlert('Không thể gửi file', 'Không đọc được dữ liệu file đã chọn.');
        return;
      }

      setIsUploadingMedia(true);
      const uploadResults =
        files.length === 1
          ? [await chatUploadService.uploadSingleFile(files[0])]
          : await chatUploadService.uploadMultipleFiles(files);

      if (!uploadResults || uploadResults.length === 0) {
        appAlert('Upload thất bại', 'Không nhận được dữ liệu upload từ máy chủ.');
        return;
      }

      const hasVideo = uploadResults.some((item) => item.mediaType === 'VIDEO');
      const messageType = hasVideo ? 'VIDEO' : 'IMAGE';

      const payload = {
        conversationId,
        senderId: user?._id,
        type: messageType,
        content: messageText.trim(),
        attachments: uploadResults.map((item) => ({
          url: item.url,
          fileName: item.fileName,
          fileSize: item.fileSize,
          mediaType: item.mediaType,
        })),
      };

      chatSocket.sendMessage(payload, (res: any) => {
        if (!res?.success) {
          console.error('Failed to send media message:', res?.error || res);
          appAlert('Không thể gửi', 'Gửi tin nhắn media thất bại. Vui lòng thử lại.');
        }
      });

      setMessageText('');
      chatSocket.emitTypingStop(conversationId);
    } catch (error: any) {
      const backendMessage =
        error?.response?.data?.message ||
        error?.response?.message ||
        error?.message;

      console.error('Failed to pick/upload media:', {
        message: error?.message,
        status: error?.response?.status,
        response: error?.response?.data,
      });

      appAlert(
        'Upload thất bại',
        backendMessage || 'Không thể upload ảnh/video. Vui lòng thử lại.'
      );
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleInputFocus = () => {
    if (!canCurrentUserCompose) {
      return;
    }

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

    const isMe = resolveSenderId(item.senderId) === user?._id;
    const attachments = Array.isArray(item.attachments) ? item.attachments : [];
    const imageAttachments = attachments.filter((att) => att.mediaType === 'IMAGE');
    const videoAttachments = attachments.filter((att) => att.mediaType === 'VIDEO');
    const textContent = (item.content || '').trim();
    const imageUrls = imageAttachments.map((attachment) => attachment.url).filter(Boolean);

    const handleOpenMediaLink = async (url: string) => {
      if (!url) return;

      try {
        await Linking.openURL(url);
      } catch {
        appAlert('Không thể mở media', 'Không thể mở tệp media này.');
      }
    };

    return (
      <View
        style={[
          styles.messageContainer,
          isMe ? styles.userMessageContainer : styles.otherMessageContainer,
        ]}
      >
        {!!textContent && (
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
              {textContent}
            </Text>
          </View>
        )}

        {imageAttachments.length > 0 && (
          <View style={styles.mediaListContainer}>
            {imageAttachments.map((attachment, index) => (
              <TouchableOpacity
                key={`${item._id}-image-${index}`}
                activeOpacity={0.92}
                onPress={() => openImageViewer(imageUrls, index)}
              >
                <Image
                  source={{ uri: attachment.url }}
                  style={styles.imageAttachment}
                  resizeMode="contain"
                />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {videoAttachments.length > 0 && (
          <View style={styles.mediaListContainer}>
            {videoAttachments.map((attachment, index) => (
              <TouchableOpacity
                key={`${item._id}-video-${index}`}
                style={styles.videoAttachmentCard}
                onPress={() => {
                  void handleOpenMediaLink(attachment.url);
                }}
              >
                <Ionicons name="play-circle" size={18} color={isMe ? '#fff' : '#0084ff'} />
                <Text
                  style={[
                    styles.videoAttachmentText,
                    { color: isMe ? '#fff' : isDark ? '#fff' : '#000' },
                  ]}
                  numberOfLines={1}
                >
                  {attachment.fileName || 'Video đính kèm'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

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
      {canCurrentUserCompose ? (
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
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => {
                void handlePickAndSendMedia();
              }}
              disabled={isUploadingMedia}
            >
              {isUploadingMedia ? (
                <ActivityIndicator size="small" color="#0084ff" />
              ) : (
                <Ionicons name="images" size={26} color="#0084ff" />
              )}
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
              onPress={handleSendQuickReaction}
              style={[styles.quickReactionButton, isUploadingMedia && { opacity: 0.5 }]}
              disabled={isUploadingMedia}
            >
              <Text style={styles.quickReactionButtonText}>{activeQuickReaction}</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              onPress={handleSendMessage} 
              style={[styles.sendButton, (!messageText.trim() || isUploadingMedia) && { opacity: 0.5 }]}
              disabled={!messageText.trim() || isUploadingMedia}
            >
              <Ionicons name="send" size={22} color="#0084ff" />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      ) : (
        <View
          style={[
            styles.lockedInputContainer,
            {
              backgroundColor: isDark ? '#1a1a1a' : '#fff',
              borderTopColor: isDark ? '#333' : '#e5e5e5',
            },
          ]}
        >
          <Ionicons name="lock-closed" size={16} color={isDark ? '#d1d5db' : '#4b5563'} />
          <Text style={[styles.lockedInputText, { color: isDark ? '#d1d5db' : '#4b5563' }]}>
            Nhóm đang bật chế độ chỉ trưởng nhóm được nhắn tin.
          </Text>
        </View>
      )}

      <Modal visible={viewerVisible} transparent animationType="fade" onRequestClose={closeImageViewer}>
        <View style={styles.viewerOverlay}>
          <TouchableOpacity style={styles.viewerCloseButton} onPress={closeImageViewer}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>

          {!!viewerImages[viewerIndex] && (
            <Image
              source={{ uri: viewerImages[viewerIndex] }}
              style={styles.viewerImage}
              resizeMode="contain"
            />
          )}

          {viewerImages.length > 1 && (
            <View style={styles.viewerNavigationContainer}>
              <TouchableOpacity
                style={[styles.viewerNavButton, viewerIndex === 0 && styles.viewerNavButtonDisabled]}
                onPress={showPreviousImage}
                disabled={viewerIndex === 0}
              >
                <Ionicons name="chevron-back" size={24} color="#fff" />
              </TouchableOpacity>

              <Text style={styles.viewerCounterText}>
                {viewerIndex + 1}/{viewerImages.length}
              </Text>

              <TouchableOpacity
                style={[
                  styles.viewerNavButton,
                  viewerIndex === viewerImages.length - 1 && styles.viewerNavButtonDisabled,
                ]}
                onPress={showNextImage}
                disabled={viewerIndex === viewerImages.length - 1}
              >
                <Ionicons name="chevron-forward" size={24} color="#fff" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>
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
  mediaListContainer: { marginTop: 6, gap: 6 },
  imageAttachment: {
    width: CHAT_IMAGE_SIZE,
    height: CHAT_IMAGE_SIZE,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  videoAttachmentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 132, 255, 0.12)',
    maxWidth: 220,
  },
  videoAttachmentText: { fontSize: 13, flexShrink: 1 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 10, borderTopWidth: 1 },
  lockedInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  lockedInputText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  actionButton: { padding: 8 },
  messageInput: { flex: 1, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, fontSize: 15, maxHeight: 100, marginHorizontal: 4 },
  quickReactionButton: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    marginRight: 2,
  },
  quickReactionButtonText: {
    fontSize: 23,
  },
  sendButton: { padding: 8 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  typingIndicator: { paddingHorizontal: 16, paddingVertical: 4 },
  typingText: { fontSize: 13, fontStyle: 'italic', fontWeight: '500' },
  typingContainer: { flexDirection: 'row', alignItems: 'center' },
  systemMessageContainer: { marginVertical: 12, alignItems: 'center', paddingHorizontal: 16 },
  systemMessageText: { fontSize: 13, color: '#888', textAlign: 'center' },
  viewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerCloseButton: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 20,
    padding: 8,
  },
  viewerImage: {
    width: '100%',
    height: '78%',
  },
  viewerNavigationContainer: {
    position: 'absolute',
    bottom: 50,
    width: '100%',
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewerNavButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerNavButtonDisabled: {
    opacity: 0.35,
  },
  viewerCounterText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});
