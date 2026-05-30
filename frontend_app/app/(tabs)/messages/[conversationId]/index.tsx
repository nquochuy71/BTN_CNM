import { CHAT_THEMES, ChatTheme, getThemeById } from '@/src/constants/chatThemes';
import { ChatUploadFile, chatUploadService } from '@/src/services/chatUploadService';
import { conversationService } from '@/src/services/conversationService';
import { messageService } from '@/src/services/messageService';
import { themeService } from '@/src/services/theme.service';
import { callSocket } from '@/src/socket/call.socket';
import { chatSocket } from '@/src/socket/chat.socket';
import { emitConversationDeleted, emitLocalConversationRead, onAiStreamComplete, onAiStreamToken, onAiTaskEnd, onAiTaskStart, onJumpToMessage, onNewMessage } from '@/src/socket/message-emitter';
import { useAuthStore } from '@/src/store/useAuthStore';
import { ConversationData, ConversationParticipant, SettingsUpdatedEvent } from '@/src/types/conversation';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { shouldShowBlockedGroupAlert } from '@/src/utils/blockedGroupAlertGuard';
import { buildGroupInviteRoute, parseShareGroupMessage } from '@/src/utils/groupInviteLink';
import { parseSystemMessage } from '@/src/utils/messageParser';
import { buildFallbackUploadFileName, normalizePickerMimeType } from '@/src/utils/uploadMime';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import { Image as ExpoImage } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const CHAT_MAX_UPLOAD_FILES = 10;
const CHAT_IMAGE_SIZE = Math.min(260, Math.round(Dimensions.get('window').width * 0.65));
const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000;
const MESSAGE_SEARCH_PAGE_LIMIT = 50;
const MESSAGE_SEARCH_MAX_PAGES = 120;
const RECALLED_MESSAGE_CONTENT = 'Tin nhắn đã được thu hồi';
const DELETED_MESSAGE_CONTENT = 'Tin nhắn đã bị xóa';

interface MessageAttachment {
  url: string;
  fileName?: string;
  fileSize?: number;
  mediaType?: 'IMAGE' | 'VIDEO' | 'RAW' | 'FILE' | 'DOCUMENT' | string;
}

interface MessageEmotion {
  userId: string | { _id: string; username?: string; avatar?: string; fullname?: string };
  emotionType: string;
}

interface ReplyToInfo {
  _id: string;
  content: string;
  type: string;
  senderId: string | { _id: string };
  isRecalled?: boolean;
  isDeleted?: boolean;
  attachments?: MessageAttachment[];
  createdAt: string;
  sender?: {
    firstName?: string;
    lastName?: string;
    avatar?: string;
  };
}

interface MessageCallData {
  callType?: 'audio' | 'video' | string;
  callStatus?: 'ONGOING' | 'MISSED' | 'CANCELLED' | 'REJECTED' | 'ENDED' | string;
  callDuration?: number;
}

interface PollOption {
  id: string;
  text: string;
  voters: string[];
}

interface MessagePollData {
  question: string;
  options: PollOption[];
  allowMultiple?: boolean;
  isAnonymous?: boolean;
  closedAt?: string;
}

interface Message {
  _id: string;
  conversationId?: string;
  content: string;
  senderId: string | { _id: string };
  type: string;
  createdAt: string;
  isEdited?: boolean;
  isRecalled?: boolean;
  isDeleted?: boolean;
  recalledAt?: string;
  attachments?: MessageAttachment[];
  replyTo?: ReplyToInfo;
  emotions?: MessageEmotion[];
  isForwarded?: boolean;
  originalSenderId?: string | { _id: string; firstName?: string; lastName?: string };
  originalMessageId?: string;
  postId?: string | {
    _id?: string;
    content?: string;
    media?: any[];
    userId?: {
      _id?: string;
      firstName?: string;
      lastName?: string;
      username?: string;
      avatar?: string;
    };
    totalReacts?: number;
    totalComments?: number;
  };
  sender?: {
    firstName: string;
    lastName: string;
    avatar: string;
    username?: string;
    role?: string;
  };
  callData?: MessageCallData;
  pollData?: MessagePollData;
}

type PendingOutgoingMessage = {
  tempId: string;
  type: string;
  content: string;
  replyTo?: ReplyToInfo;
  attachmentSignature?: string;
};


const EMOJI_CATEGORIES = [
  { name: 'Mặt cười', icon: '😀', emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '🥲', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🫡', '🤐', '🤨', '😐', '😑', '😶', '🫥', '😏', '😒', '🙄', '😬', '😮‍💨', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '🥸', '😎', '🤓', '🧐'] },
  { name: 'Cử chỉ', icon: '👋', emojis: ['👋', '🤚', '🖐️', '✋', '🖖', '🫱', '🫲', '🫳', '🫴', '👌', '🤌', '🤏', '✌️', '🤞', '🫰', '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️', '🫵', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '🫶', '👐', '🤲', '🤝', '🙏', '💪', '🦾', '🦿', '🦵', '🦶', '💅', '🤳'] },
  { name: 'Trái tim', icon: '❤️', emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '❤️‍🩹', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '♥️', '🫀', '💋', '💌', '💐', '🌹', '🥀', '🌺', '🌸', '🌼', '🌻'] },
  { name: 'Động vật', icon: '🐶', emojis: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐻‍❄️', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🪱', '🐛', '🦋', '🐌', '🐞', '🐜'] },
  { name: 'Đồ ăn', icon: '🍔', emojis: ['🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🥦', '🥬', '🥒', '🌶️', '🫑', '🌽', '🥕', '🧄', '🧅', '🥔', '🍠', '🥐', '🥯', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳', '🧈', '🥞', '🧇', '🥓', '🥩', '🍗', '🍖', '🌭', '🍔', '🍟', '🍕', '🫔', '🌮', '🌯', '🥙'] },
  { name: 'Hoạt động', icon: '⚽', emojis: ['⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓', '🏸', '🏒', '🥅', '⛳', '🪁', '🏹', '🎣', '🤿', '🥊', '🥋', '🎽', '🛹', '🛼', '🛷', '⛸️', '🥌', '🎿', '⛷️', '🏂', '🪂', '🏋️', '🤼', '🤸', '⛹️', '🤺', '🏊', '🚣', '🧗', '🚴', '🏆', '🥇', '🥈', '🥉', '🏅', '🎖️', '🎗️'] },
  { name: 'Đồ vật', icon: '💡', emojis: ['⌚', '📱', '💻', '⌨️', '🖥️', '🖨️', '🖱️', '🖲️', '💽', '💾', '💿', '📀', '📷', '📹', '🎥', '📽️', '📞', '☎️', '📺', '📻', '🎙️', '🎚️', '🎛️', '🧭', '⏱️', '⏲️', '⏰', '🕰️', '💡', '🔦', '🕯️', '💰', '💳', '💎', '⚖️', '🔧', '🔨', '⚒️', '🛠️', '⛏️', '🪚', '🔩', '🪛', '🔑', '🗝️'] },
];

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

function FullscreenVideoPlayer({ url, onClose }: { url: string; onClose: () => void }) {
  const player = useVideoPlayer(url, (p) => {
    p.play();
  });
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <TouchableOpacity
            onPress={onClose}
            style={{ position: 'absolute', top: 12, right: 16, zIndex: 10, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 16, padding: 4 }}
          >
            <Ionicons name="close" size={26} color="#fff" />
          </TouchableOpacity>
          <VideoView
            style={{ flex: 1 }}
            player={player}
            allowsFullscreen
            allowsPictureInPicture
          />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export default function ChatDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<any>();
  const jumpToMessageIdFromRoute = useMemo(
    () => String(Array.isArray(params.jumpToMessageId) ? params.jumpToMessageId[0] : params.jumpToMessageId || ''),
    [params.jumpToMessageId]
  );
  const isNewFromContact = params.isNewFromContact === 'true';
  const initialIsGroup = Array.isArray(params.isGroup) ? params.isGroup[0] === 'true' : params.isGroup === 'true';
  const initialMemberCount = Number(Array.isArray(params.memberCount) ? params.memberCount[0] : params.memberCount) || 0;
  const initialGroupAvatarsRaw = Array.isArray(params.groupAvatars) ? params.groupAvatars[0] : params.groupAvatars;
  const { name: initialName, avatar: initialAvatar, status: initialStatus } = params;

  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const refetchedThemeIdRef = useRef<string | null>(null);
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversation, setConversation] = useState<ConversationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [isMessageActionVisible, setMessageActionVisible] = useState(false);
  const [isEditModalVisible, setEditModalVisible] = useState(false);
  const [editingContent, setEditingContent] = useState('');
  const [isSubmittingEdit, setSubmittingEdit] = useState(false);
  const [pinnedMessage, setPinnedMessage] = useState<Message | null>(null);
  const [pinningMessageId, setPinningMessageId] = useState<string | null>(null);
  const [isUnpinning, setUnpinning] = useState(false);
  const [isLoadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlderMessages, setHasMoreOlderMessages] = useState(true);
  const [conversationId, setConversationId] = useState(params.conversationId);
  const [replyToMessage, setReplyToMessage] = useState<Message | null>(null);
  const [reactionDetailVisible, setReactionDetailVisible] = useState(false);
  const [reactionDetailMessage, setReactionDetailMessage] = useState<Message | null>(null);
  const [reactionDetailTab, setReactionDetailTab] = useState<string>('ALL');
  const [isMessageSearchMode, setMessageSearchMode] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState('');
  const [messageSearchActiveIndex, setMessageSearchActiveIndex] = useState(-1);
  const [messageSearchResultIds, setMessageSearchResultIds] = useState<string[]>([]);
  const [isSearchingMessages, setSearchingMessages] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiCategoryIndex, setEmojiCategoryIndex] = useState(0);
  // Forward message
  const [forwardModalVisible, setForwardModalVisible] = useState(false);
  const [forwardMessage, setForwardMessage] = useState<Message | null>(null);
  const [forwardConversations, setForwardConversations] = useState<any[]>([]);
  const [forwardSearch, setForwardSearch] = useState('');
  const [forwardLoading, setForwardLoading] = useState(false);
  const [videoPlayerUrl, setVideoPlayerUrl] = useState<string | null>(null);
  const [forwardSentIds, setForwardSentIds] = useState<Set<string>>(new Set());
  const [pollModalVisible, setPollModalVisible] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [isCreatingPoll, setIsCreatingPoll] = useState(false);
  // AI Chat state
  const [showAiMenu, setShowAiMenu] = useState(false);
  const [activeAiMode, setActiveAiMode] = useState<{ mode: string; prefix: string; label: string; iconName: string; color: string } | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [aiStreamContent, setAiStreamContent] = useState('');
  const [aiStreaming, setAiStreaming] = useState(false);
  const aiStreamContentRef = useRef('');
  const flatListRef = useRef<FlatList>(null);
  const pendingOutgoingRef = useRef<PendingOutgoingMessage[]>([]);
  const consumedJumpMessageRef = useRef('');
  const jumpLockRef = useRef(false);
  const jumpLockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handledBlockedAccessRef = useRef(false);
  const hasInitialAutoScrolledRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const isKeyboardVisibleRef = useRef(false);
  const attachmentFileNameCacheRef = useRef<Map<string, string>>(new Map());
  const messageSearchInputRef = useRef<TextInput>(null);
  const messageSearchRequestIdRef = useRef(0);
  const messageSearchLoadedMessageIdRef = useRef('');
  const messageSearchPaginationRef = useRef<{ nextPage: number; hasMore: boolean; query: string }>({
    nextPage: 1,
    hasMore: false,
    query: '',
  });
  const messageSearchLoadingMoreRef = useRef(false);

  const beginJumpLock = useCallback((durationMs: number = 1200) => {
    jumpLockRef.current = true;
    isNearBottomRef.current = false;

    if (jumpLockTimerRef.current) {
      clearTimeout(jumpLockTimerRef.current);
    }

    jumpLockTimerRef.current = setTimeout(() => {
      jumpLockRef.current = false;
      jumpLockTimerRef.current = null;
    }, durationMs);
  }, []);

  const [dbThemes, setDbThemes] = useState<ChatTheme[]>([]);

  useEffect(() => {
    themeService.getAllAvailableThemes().then(setDbThemes).catch(console.error);
  }, []);


  const KeyboardContainer = KeyboardAvoidingView;

  const scrollToLatest = useCallback((animated = false, withRetry = false) => {
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToEnd({ animated });
    });

    if (withRetry) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 90);

      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 180);
    }
  }, []);

  const resolveSenderId = (sender: Message['senderId']) => {
    if (!sender) return '';
    if (typeof sender === 'string') return sender;
    return sender._id || '';
  };

  const normalizePollData = (rawPollData: any): MessagePollData | undefined => {
    if (!rawPollData || typeof rawPollData !== 'object') {
      return undefined;
    }

    const normalizeVoterId = (voterLike: any) => {
      if (!voterLike) return '';
      if (typeof voterLike === 'string') return voterLike;
      return String(voterLike?._id || voterLike?.id || '');
    };

    const optionsRaw = Array.isArray(rawPollData.options) ? rawPollData.options : [];
    const options = optionsRaw
      .map((option: any) => {
        const normalizedVoters = Array.isArray(option?.voters)
          ? option.voters.map(normalizeVoterId).filter(Boolean)
          : [];

        return {
          id: String(option?.id || ''),
          text: String(option?.text || ''),
          voters: normalizedVoters,
        } as PollOption;
      })
      .filter((option: PollOption) => option.id && option.text);

    if (!options.length) {
      return undefined;
    }

    return {
      question: String(rawPollData.question || ''),
      options,
      allowMultiple: Boolean(rawPollData.allowMultiple),
      isAnonymous: Boolean(rawPollData.isAnonymous),
      closedAt: rawPollData.closedAt ? String(rawPollData.closedAt) : undefined,
    };
  };
  const getExplicitAttachmentFileName = (attachment: any) =>
    String(
      attachment?.fileName ||
      attachment?.name ||
      attachment?.originalName ||
      '',
    ).trim();

  const rememberAttachmentFileNames = useCallback((attachments: any[] | undefined) => {
    if (!Array.isArray(attachments)) return;

    attachments.forEach((attachment) => {
      const url = String(attachment?.url || '').trim();
      const fileName = getExplicitAttachmentFileName(attachment);

      if (url && fileName) {
        attachmentFileNameCacheRef.current.set(url, fileName);
      }
    });
  }, []);

  const hydrateAttachmentFileNames = useCallback((attachments: any[] | undefined) => {
    if (!Array.isArray(attachments)) return [];

    return attachments.map((attachment) => {
      if (!attachment || typeof attachment !== 'object') {
        return attachment;
      }

      const url = String(attachment?.url || '').trim();
      const explicitName = getExplicitAttachmentFileName(attachment);

      if (explicitName) {
        if (url) {
          attachmentFileNameCacheRef.current.set(url, explicitName);
        }
        return attachment;
      }

      const cachedName = url ? attachmentFileNameCacheRef.current.get(url) : '';
      if (!cachedName) {
        return attachment;
      }

      return {
        ...attachment,
        fileName: cachedName,
      };
    });
  }, []);

  const toReplyToInfo = (rawReply: any, fallbackMessages: Message[] = []): ReplyToInfo | undefined => {
    if (!rawReply) return undefined;

    const asStringId = typeof rawReply === 'string' ? rawReply : '';
    const source =
      (rawReply && typeof rawReply === 'object' ? rawReply : null) ||
      (asStringId
        ? fallbackMessages.find((message) => String(message?._id || '') === asStringId)
        : null);

    if (!source) {
      if (asStringId) {
        return {
          _id: asStringId,
          content: '...',
          type: 'TEXT',
          senderId: '',
          createdAt: '',
        };
      }

      return undefined;
    }

    const senderCandidate = source?.senderId ?? source?.sender;
    const senderId =
      typeof senderCandidate === 'string'
        ? senderCandidate
        : String(senderCandidate?._id || '');

    return {
      _id: String(source?._id || asStringId || ''),
      content: String(source?.content || ''),
      type: String(source?.type || 'TEXT'),
      senderId: senderId,
      isRecalled: Boolean(source?.isRecalled),
      isDeleted: Boolean(source?.isDeleted),
      attachments: Array.isArray(source?.attachments)
        ? hydrateAttachmentFileNames(source.attachments)
        : undefined,
      createdAt: String(source?.createdAt || ''),
      sender: source?.sender,
    };
  };

  const maskReplyReferenceState = (
    replyInfo: ReplyToInfo | undefined,
    fallbackMessages: Message[] = [],
  ): ReplyToInfo | undefined => {
    if (!replyInfo) return undefined;

    const replyId = String(replyInfo._id || '');
    const referencedMessage = replyId
      ? fallbackMessages.find((message) => String(message._id || '') === replyId)
      : null;

    const isRecalled = Boolean(replyInfo.isRecalled || referencedMessage?.isRecalled);
    const isDeleted = Boolean(replyInfo.isDeleted || referencedMessage?.isDeleted);

    if (!isRecalled && !isDeleted) {
      return replyInfo;
    }

    return {
      ...replyInfo,
      content: isRecalled ? RECALLED_MESSAGE_CONTENT : DELETED_MESSAGE_CONTENT,
      type: 'TEXT',
      attachments: [],
      isRecalled,
      isDeleted,
    };
  };

  const patchReplyReferences = (
    messageList: Message[],
    targetMessageId: string,
    replyPatch: Partial<ReplyToInfo>,
  ): Message[] => {
    if (!targetMessageId) return messageList;

    let hasChanged = false;
    const next = messageList.map((message) => {
      const currentReply = message.replyTo;
      if (!currentReply || String(currentReply._id || '') !== targetMessageId) {
        return message;
      }

      hasChanged = true;
      return {
        ...message,
        replyTo: {
          ...currentReply,
          ...replyPatch,
        },
      };
    });

    return hasChanged ? next : messageList;
  };

  const normalizeIncomingMessage = (rawMessage: any, fallbackMessages: Message[] = []): Message => {
    const message = rawMessage && typeof rawMessage === 'object' ? rawMessage : {};

    const normalizedSenderIdCandidate =
      message?.senderId ??
      message?.sender?._id ??
      '';

    const normalizedSenderId =
      typeof normalizedSenderIdCandidate === 'string'
        ? normalizedSenderIdCandidate
        : { _id: String(normalizedSenderIdCandidate?._id || '') };

    // Extract sender info from populated senderId (API returns populated object with firstName, username, role, etc.)
    const senderFromPopulated = (() => {
      if (message?.sender) return message.sender;
      const raw = message?.senderId;
      if (raw && typeof raw === 'object' && (raw.firstName || raw.username)) {
        return {
          firstName: raw.firstName || '',
          lastName: raw.lastName || '',
          avatar: raw.avatar || '',
          username: raw.username,
          role: raw.role,
        };
      }
      return undefined;
    })();

    const replyCandidate =
      message?.replyToMessage ??
      message?.replyMessage ??
      message?.quotedMessage ??
      message?.replyTo;

    const normalizedReply = toReplyToInfo(replyCandidate, fallbackMessages);
    const normalizedAttachments = hydrateAttachmentFileNames(
      Array.isArray(message?.attachments) ? message.attachments : [],
    );

    return {
      ...message,
      _id: String(message?._id || message?.id || `msg-${Date.now()}`),
      senderId: normalizedSenderId,
      ...(senderFromPopulated ? { sender: senderFromPopulated } : {}),
      pollData: normalizePollData(message?.pollData),
      attachments: normalizedAttachments,
      replyTo: maskReplyReferenceState(normalizedReply, fallbackMessages),
    } as Message;
  };

  const getMessageCreatedAt = (message: Message) => {
    const timestamp = new Date(message.createdAt || '').getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
  };

  const getMessageDayKey = (createdAt?: string) => {
    const date = new Date(createdAt || '');
    if (!Number.isFinite(date.getTime())) {
      return '';
    }

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  };

  const formatMessageTime = (createdAt?: string) => {
    const date = new Date(createdAt || '');
    if (!Number.isFinite(date.getTime())) {
      return '';
    }

    return date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDayDividerLabel = (createdAt?: string) => {
    const date = new Date(createdAt || '');
    if (!Number.isFinite(date.getTime())) {
      return '';
    }

    const today = new Date();
    const isToday =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();

    if (isToday) {
      return 'Hôm nay';
    }

    const datePart = date.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const timePart = formatMessageTime(createdAt);

    return timePart ? `${timePart} ${datePart}` : datePart;
  };

  const isSystemDateMarker = (content?: string) =>
    /^\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}\/\d{4}$/.test(String(content || '').trim());

  const normalizeUploadMimeType = (asset: any) => {
    return normalizePickerMimeType(asset);
  };

  const buildUploadFileName = (asset: any, index: number) => {
    return buildFallbackUploadFileName('chat-media', asset, {
      index,
      fallbackExtension: asset?.type === 'video' ? 'mp4' : 'jpg',
    });
  };

  const buildAttachmentSignature = (attachments?: MessageAttachment[]) => {
    if (!Array.isArray(attachments) || attachments.length === 0) {
      return '';
    }

    return attachments
      .map((attachment) => {
        const fileName = String(attachment?.fileName || '').trim().toLowerCase();
        const mediaType = String(attachment?.mediaType || '').trim().toUpperCase();
        const fileSize = Number(attachment?.fileSize || 0);
        return [fileName, mediaType, Number.isFinite(fileSize) ? String(fileSize) : '0'].join('::');
      })
      .sort()
      .join('||');
  };

  const resolveReplyTargetForSend = (candidate: Message | null) => {
    if (!candidate) return null;

    const candidateSenderId = resolveSenderId(candidate.senderId);
    const candidateContent = String(candidate.content || '').trim();
    const candidateCreatedAt = getMessageCreatedAt(candidate);
    const candidateType = String(candidate.type || 'TEXT').toUpperCase();
    const candidateId = String(candidate._id || '').trim();

    const findPersistedMatch = () => {
      const persistedMatch = [...messages]
        .reverse()
        .find((message) => {
          const messageId = String(message._id || '');
          if (!messageId || messageId.startsWith('temp-')) return false;

          const sameSender = resolveSenderId(message.senderId) === candidateSenderId;
          const sameType = String(message.type || 'TEXT').toUpperCase() === candidateType;
          const sameContent = String(message.content || '').trim() === candidateContent;

          if (!(sameSender && sameType && sameContent)) {
            return false;
          }

          const messageCreatedAt = getMessageCreatedAt(message);
          if (!candidateCreatedAt || !messageCreatedAt) {
            return true;
          }

          return Math.abs(messageCreatedAt - candidateCreatedAt) <= 2 * 60 * 1000;
        });

      return persistedMatch || null;
    };

    if (!candidateId || candidateId.startsWith('temp-')) {
      const persisted = findPersistedMatch();
      if (persisted) {
        return {
          id: String(persisted._id || ''),
          message: normalizeIncomingMessage(persisted, messages),
        };
      }

      return {
        id: '',
        message: normalizeIncomingMessage(candidate, messages),
      };
    }

    return {
      id: candidateId,
      message: normalizeIncomingMessage(candidate, messages),
    };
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
  const otherParticipantParams = conversation?.participants?.find((p: ConversationParticipant) => p.user._id !== user?._id);
  const otherParticipant = otherParticipantParams?.user;
  const activeNickname = otherParticipantParams?.nickname;
  const isGroupConversation = Boolean(conversation?.isGroup || conversation?.type === 'GROUP' || initialIsGroup);
  const activeGroupParticipants = (conversation?.participants || []).filter((p: ConversationParticipant) => !p?.leftAt && !p?.kickedAt);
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

  const isAloneConversation = conversation?.type === 'ALONE';
  const displayName = isAloneConversation ? 'My Document' : (initialName || (isGroupConversation ? conversation?.name : (activeNickname || (otherParticipant ? `${otherParticipant.firstName} ${otherParticipant.lastName}` : ''))));
  const displayStatus = isAloneConversation
    ? 'Lưu trữ cá nhân'
    : isGroupConversation
      ? `${displayGroupMemberCount} thành viên`
      : (conversation ? (otherParticipant?.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngoại tuyến') : (initialStatus === 'ACTIVE' ? 'Đang hoạt động' : 'Ngoại tuyến'));
  const displayAvatar = isAloneConversation ? undefined : (isGroupConversation ? (conversation?.avatar || initialAvatar || undefined) : (initialAvatar || otherParticipant?.avatar));
  const isOnline = isAloneConversation ? false : (isGroupConversation ? false : (conversation ? otherParticipant?.status === 'ACTIVE' : initialStatus === 'ACTIVE'));
  const targetUserId = otherParticipant?._id;
  const canOpenTargetProfile = Boolean(targetUserId && !isGroupConversation && !isAloneConversation);
  const currentUserId = String(user?._id || '');
  const creatorId = String((conversation?.creator && typeof conversation.creator === 'object' ? (conversation.creator as { _id: string })._id : conversation?.creator) || '');
  const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);
  const currentUserParticipant = conversation?.participants?.find(
    (p: ConversationParticipant) => String(p?.user?._id || '') === currentUserId
  );
  const isCurrentUserAdmin = Boolean(currentUserParticipant?.isAdmin) || isCreator;
  const onlyAdminCanChat = Boolean(isGroupConversation && conversation?.settings?.onlyAdminCanChat);
  const canCurrentUserCompose = !onlyAdminCanChat || isCurrentUserAdmin;

  const activeThemeId = conversation?.theme || 'default';
  const currentTheme = useMemo(() => getThemeById(String(activeThemeId), dbThemes), [activeThemeId, dbThemes]);

  // Ensure dbThemes stays fresh if the socket broadcasts a new theme ID
  useEffect(() => {
    if (activeThemeId && activeThemeId !== 'default') {
      const foundInHardcoded = CHAT_THEMES.some((t) => t.id === activeThemeId);
      const foundInDb = dbThemes.some((t) => t.id === activeThemeId);

      // Prevent infinite loop by tracking which ID we already tried to refetch
      if (!foundInHardcoded && !foundInDb && refetchedThemeIdRef.current !== activeThemeId) {
        console.log('[MessageList] activeThemeId missing from dbThemes, refetching:', activeThemeId);
        refetchedThemeIdRef.current = activeThemeId;
        themeService.getAllAvailableThemes()
          .then(setDbThemes)
          .catch(e => console.log('[MessageList] Failed to refetch dbThemes:', e));
      }
    }
  }, [activeThemeId, dbThemes.length]);
  const activeQuickReaction = useMemo(() => {
    if (conversation?.quickReaction && conversation.quickReaction !== '👍') {
      return conversation.quickReaction;
    }
    if (currentTheme?.icon && currentTheme.icon !== '💬' && currentTheme.icon !== '👍') {
      return currentTheme.icon;
    }
    return conversation?.quickReaction || currentTheme?.icon || '👍';
  }, [conversation?.quickReaction, currentTheme?.icon]);

  const isCurrentUserMessage = useCallback(
    (message: Message) => resolveSenderId(message.senderId) === String(user?._id || ''),
    [user?._id]
  );

  const canEditMessageWithGuard = useCallback(
    (message: Message) => {
      if (!message || !isCurrentUserMessage(message)) return false;
      if (message.type === 'SYSTEM' || message.isDeleted || message.isRecalled) return false;
      if (!(message.content || '').trim()) return false;

      const ageMs = Date.now() - getMessageCreatedAt(message);
      return ageMs >= 0 && ageMs <= MESSAGE_EDIT_WINDOW_MS;
    },
    [isCurrentUserMessage]
  );

  const canRecallMessageWithGuard = useCallback(
    (message: Message) => {
      if (!message || !isCurrentUserMessage(message)) return false;
      return message.type !== 'SYSTEM' && !message.isDeleted && !message.isRecalled;
    },
    [isCurrentUserMessage]
  );

  const canPinMessageWithGuard = (message: Message) => {
    if (!message) return false;
    return message.type !== 'SYSTEM' && !message.isDeleted && !message.isRecalled;
  };

  const handleOpenChatPartnerProfile = useCallback(() => {
    if (!canOpenTargetProfile || !targetUserId) return;

    if (String(targetUserId) === String(user?._id || '')) {
      router.push('/(tabs)/profile' as any);
      return;
    }

    router.push({
      pathname: '/(tabs)/profile/[userId]',
      params: {
        userId: String(targetUserId),
        from: 'messages',
        fromConversationId: String(conversationId || ''),
      },
    } as any);
  }, [canOpenTargetProfile, conversationId, router, targetUserId, user?._id]);

  // Simple HTML to React Native renderer for AI bot messages
  const renderHtmlContent = (html: string, textColor: string) => {
    // Strip surrounding whitespace
    let content = html.trim();
    // Split into blocks by top-level tags
    const elements: React.ReactNode[] = [];
    let key = 0;

    // Helper to render inline HTML (bold, italic, code, links)
    const renderInline = (text: string, baseStyle: any = {}): React.ReactNode[] => {
      const inlineParts: React.ReactNode[] = [];
      // Process <strong>, <b>, <em>, <i>, <code>, <br>, plain text
      const inlineRegex = /<(strong|b|em|i|code)>([\s\S]*?)<\/\1>|<br\s*\/?>|([^<]+)/gi;
      let inlineMatch;
      let inlineKey = 0;
      while ((inlineMatch = inlineRegex.exec(text)) !== null) {
        if (inlineMatch[1]) {
          const tag = inlineMatch[1].toLowerCase();
          const inner = inlineMatch[2];
          const style: any = { ...baseStyle };
          if (tag === 'strong' || tag === 'b') style.fontWeight = '700';
          if (tag === 'em' || tag === 'i') style.fontStyle = 'italic';
          if (tag === 'code') {
            style.fontFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
            style.backgroundColor = 'rgba(0,0,0,0.05)';
            style.paddingHorizontal = 3;
            style.borderRadius = 3;
            style.fontSize = 13;
          }
          inlineParts.push(<Text key={`i${inlineKey++}`} style={style}>{inner}</Text>);
        } else if (inlineMatch[0].match(/^<br/i)) {
          inlineParts.push(<Text key={`i${inlineKey++}`}>{'\n'}</Text>);
        } else if (inlineMatch[3]) {
          // Decode basic HTML entities
          const decoded = inlineMatch[3]
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'");
          inlineParts.push(<Text key={`i${inlineKey++}`}>{decoded}</Text>);
        }
      }
      return inlineParts;
    };

    // Process block-level elements
    const blockRegex = /<(h[1-3]|p|ul|ol)>([\s\S]*?)<\/\1>|<li>([\s\S]*?)<\/li>|([^<]+)/gi;
    let match;
    while ((match = blockRegex.exec(content)) !== null) {
      if (match[1]) {
        const tag = match[1].toLowerCase();
        const inner = match[2].trim();
        if (tag === 'ul' || tag === 'ol') {
          // Parse <li> items inside
          const liRegex = /<li>([\s\S]*?)<\/li>/gi;
          let liMatch;
          const items: React.ReactNode[] = [];
          let liKey = 0;
          while ((liMatch = liRegex.exec(inner)) !== null) {
            items.push(
              <View key={`li${liKey}`} style={{ flexDirection: 'row', paddingLeft: 8, marginBottom: 3 }}>
                <Text style={{ color: textColor, marginRight: 6, fontSize: 14 }}>•</Text>
                <Text style={{ color: textColor, fontSize: 14, flex: 1, lineHeight: 20 }}>
                  {renderInline(liMatch[1].trim(), { color: textColor })}
                </Text>
              </View>
            );
            liKey++;
          }
          elements.push(<View key={key++} style={{ marginBottom: 6 }}>{items}</View>);
        } else if (tag.startsWith('h')) {
          const level = parseInt(tag[1]);
          const fontSize = level === 1 ? 18 : level === 2 ? 16 : 15;
          elements.push(
            <Text key={key++} style={{ color: textColor, fontSize, fontWeight: '700', marginBottom: 4, lineHeight: fontSize + 6 }}>
              {renderInline(inner, { color: textColor, fontWeight: '700' })}
            </Text>
          );
        } else if (tag === 'p') {
          elements.push(
            <Text key={key++} style={{ color: textColor, fontSize: 14, marginBottom: 6, lineHeight: 20 }}>
              {renderInline(inner, { color: textColor })}
            </Text>
          );
        }
      } else if (match[4]) {
        // Plain text outside tags
        const plain = match[4].trim();
        if (plain) {
          elements.push(
            <Text key={key++} style={{ color: textColor, fontSize: 14, lineHeight: 20 }}>
              {renderInline(plain, { color: textColor })}
            </Text>
          );
        }
      }
    }
    return elements.length > 0 ? <View>{elements}</View> : <Text style={{ color: textColor, fontSize: 14 }}>{content}</Text>;
  };

  // Check if content contains HTML tags
  const containsHtml = (text: string): boolean => {
    return /<\/?[a-z][\s\S]*>/i.test(text);
  };

  const renderMentionText = (content: string, textColor: string) => {
    const parts = content.split(/(@\[[^\]]+\])/g);
    return parts.map((part, i) => {
      const m = part.match(/^@\[([^\]:]+):([^\]]+)\]$/);
      if (m) {
        return <Text key={i} style={{ color: '#0068ff', fontWeight: '600' }}>@{m[2]}</Text>;
      }
      return <Text key={i}>{part}</Text>;
    });
  };

  useEffect(() => {
    if (!isMessageSearchMode) {
      messageSearchRequestIdRef.current += 1;
      messageSearchLoadingMoreRef.current = false;
      messageSearchPaginationRef.current = {
        nextPage: 1,
        hasMore: false,
        query: '',
      };
      setSearchingMessages(false);
      setMessageSearchResultIds([]);
      return;
    }

    const query = String(messageSearchQuery || '').trim();
    const normalizedConversationId = String(conversationId || '').trim();
    messageSearchLoadedMessageIdRef.current = '';

    if (!query || !normalizedConversationId) {
      messageSearchRequestIdRef.current += 1;
      messageSearchLoadingMoreRef.current = false;
      messageSearchPaginationRef.current = {
        nextPage: 1,
        hasMore: false,
        query: '',
      };
      setSearchingMessages(false);
      setMessageSearchResultIds([]);
      return;
    }

    const requestId = messageSearchRequestIdRef.current + 1;
    messageSearchRequestIdRef.current = requestId;
    let disposed = false;

    const fetchInitialSearchResults = async () => {
      setSearchingMessages(true);
      setMessageSearchResultIds([]);
      messageSearchLoadingMoreRef.current = false;
      messageSearchPaginationRef.current = {
        nextPage: 1,
        hasMore: false,
        query,
      };

      const res = await messageService.searchMessages(
        normalizedConversationId,
        query,
        1,
        MESSAGE_SEARCH_PAGE_LIMIT,
      );

      if (disposed || requestId !== messageSearchRequestIdRef.current) {
        return;
      }

      const incoming = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];

      const seen = new Set<string>();
      const chronologicalIds = incoming
        .map((message: any) => String(message?._id || '').trim())
        .filter((messageId: string) => {
          if (!messageId || seen.has(messageId)) {
            return false;
          }

          seen.add(messageId);
          return true;
        })
        .reverse();

      const backendHasMore = Boolean(res?.pagination?.hasMore);
      const hasMore =
        (backendHasMore || incoming.length >= MESSAGE_SEARCH_PAGE_LIMIT) &&
        2 <= MESSAGE_SEARCH_MAX_PAGES;

      messageSearchPaginationRef.current = {
        nextPage: 2,
        hasMore,
        query,
      };

      setMessageSearchResultIds(chronologicalIds);
      setSearchingMessages(false);
    };

    void fetchInitialSearchResults().catch((error) => {
      console.error('Failed to search messages in conversation:', error);
      if (requestId !== messageSearchRequestIdRef.current) {
        return;
      }

      messageSearchLoadingMoreRef.current = false;
      messageSearchPaginationRef.current = {
        nextPage: 1,
        hasMore: false,
        query,
      };
      setMessageSearchResultIds([]);
      setSearchingMessages(false);
    });

    return () => {
      disposed = true;
    };
  }, [conversationId, isMessageSearchMode, messageSearchQuery]);

  const loadOlderSearchResultPage = useCallback(async () => {
    const query = String(messageSearchQuery || '').trim();
    const normalizedConversationId = String(conversationId || '').trim();
    const activeRequestId = messageSearchRequestIdRef.current;
    const pagination = messageSearchPaginationRef.current;

    if (!query || !normalizedConversationId) {
      return [] as string[];
    }

    if (pagination.query !== query || !pagination.hasMore || messageSearchLoadingMoreRef.current) {
      return [] as string[];
    }

    if (pagination.nextPage > MESSAGE_SEARCH_MAX_PAGES) {
      messageSearchPaginationRef.current = {
        ...pagination,
        hasMore: false,
      };
      return [] as string[];
    }

    messageSearchLoadingMoreRef.current = true;

    try {
      const page = pagination.nextPage;
      const res = await messageService.searchMessages(
        normalizedConversationId,
        query,
        page,
        MESSAGE_SEARCH_PAGE_LIMIT,
      );

      if (activeRequestId !== messageSearchRequestIdRef.current) {
        return [] as string[];
      }

      const incoming = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];

      const seen = new Set<string>();
      const incomingChronologicalIds = incoming
        .map((message: any) => String(message?._id || '').trim())
        .filter((messageId: string) => {
          if (!messageId || seen.has(messageId)) {
            return false;
          }

          seen.add(messageId);
          return true;
        })
        .reverse();

      let addedIds: string[] = [];

      setMessageSearchResultIds((prev) => {
        const existing = new Set(prev);
        addedIds = incomingChronologicalIds.filter((messageId: string) => !existing.has(messageId));

        if (addedIds.length === 0) {
          return prev;
        }

        return [...addedIds, ...prev];
      });

      const backendHasMore = Boolean(res?.pagination?.hasMore);
      const nextPage = page + 1;
      const hasMore =
        (backendHasMore || incoming.length >= MESSAGE_SEARCH_PAGE_LIMIT) &&
        nextPage <= MESSAGE_SEARCH_MAX_PAGES;

      messageSearchPaginationRef.current = {
        nextPage,
        hasMore,
        query,
      };

      return addedIds;
    } catch (error) {
      console.error('Failed to load older search results:', error);
      return [] as string[];
    } finally {
      messageSearchLoadingMoreRef.current = false;
    }
  }, [conversationId, messageSearchQuery]);

  const selectedSearchMessageId =
    messageSearchActiveIndex >= 0 && messageSearchActiveIndex < messageSearchResultIds.length
      ? messageSearchResultIds[messageSearchActiveIndex]
      : null;

  const selectedSearchMessageListIndex = useMemo(() => {
    if (!selectedSearchMessageId) return -1;
    return messages.findIndex((message) => String(message._id || '') === selectedSearchMessageId);
  }, [messages, selectedSearchMessageId]);

  const closeMessageSearchMode = () => {
    messageSearchRequestIdRef.current += 1;
    messageSearchLoadedMessageIdRef.current = '';
    messageSearchLoadingMoreRef.current = false;
    messageSearchPaginationRef.current = {
      nextPage: 1,
      hasMore: false,
      query: '',
    };
    setSearchingMessages(false);
    setMessageSearchResultIds([]);
    setMessageSearchMode(false);
    setMessageSearchQuery('');
    setMessageSearchActiveIndex(-1);
  };

  const gotoPreviousSearchResult = async () => {
    if (messageSearchResultIds.length === 0) return;

    const currentIndex =
      messageSearchActiveIndex < 0
        ? messageSearchResultIds.length - 1
        : messageSearchActiveIndex;

    if (currentIndex > 0) {
      setMessageSearchActiveIndex(currentIndex - 1);
      return;
    }

    const addedIds = await loadOlderSearchResultPage();
    if (addedIds.length > 0) {
      setMessageSearchActiveIndex(addedIds.length - 1);
    }
  };

  const gotoNextSearchResult = () => {
    if (messageSearchResultIds.length === 0) return;
    setMessageSearchActiveIndex((prev) => {
      if (prev < 0) return messageSearchResultIds.length - 1;
      if (prev >= messageSearchResultIds.length - 1) return prev;
      return prev + 1;
    });
  };

  const renderMessageTextWithSearch = (content: string, textColor: string, shouldHighlight: boolean) => {
    if (!shouldHighlight) {
      return renderMentionText(content, textColor);
    }

    const query = String(messageSearchQuery || '').trim();
    if (!query) {
      return renderMentionText(content, textColor);
    }

    const lowerContent = content.toLowerCase();
    const lowerQuery = query.toLowerCase();
    const foundAt = lowerContent.indexOf(lowerQuery);

    if (foundAt < 0) {
      return <Text style={{ color: textColor }}>{content}</Text>;
    }

    const before = content.slice(0, foundAt);
    const match = content.slice(foundAt, foundAt + query.length);
    const after = content.slice(foundAt + query.length);

    return (
      <>
        <Text style={{ color: textColor }}>{before}</Text>
        <Text style={styles.messageSearchHighlight}>{match}</Text>
        <Text style={{ color: textColor }}>{after}</Text>
      </>
    );
  };

  useEffect(() => {
    const shouldOpenSearch =
      params?.openSearch === 'true' ||
      params?.openSearch === true ||
      params?.searchMode === 'true' ||
      params?.searchMode === true;

    if (!shouldOpenSearch || isMessageSearchMode) return;

    setMessageSearchMode(true);
    setTimeout(() => {
      messageSearchInputRef.current?.focus();
    }, 80);
  }, [isMessageSearchMode, params?.openSearch, params?.searchMode]);

  useEffect(() => {
    if (!isMessageSearchMode) return;

    const query = String(messageSearchQuery || '').trim();
    if (!query || messageSearchResultIds.length === 0) {
      setMessageSearchActiveIndex(-1);
      return;
    }

    setMessageSearchActiveIndex((prev) => {
      if (prev < 0 || prev >= messageSearchResultIds.length) {
        return messageSearchResultIds.length - 1;
      }

      return prev;
    });
  }, [isMessageSearchMode, messageSearchQuery, messageSearchResultIds.length]);

  useEffect(() => {
    if (!isMessageSearchMode || selectedSearchMessageListIndex < 0) return;

    const timer = setTimeout(() => {
      flatListRef.current?.scrollToIndex({
        index: selectedSearchMessageListIndex,
        animated: true,
        viewPosition: 0.45,
      });
    }, 80);

    return () => clearTimeout(timer);
  }, [isMessageSearchMode, selectedSearchMessageListIndex]);

  const getPinnedPreviewText = (message: Message | null) => {
    if (!message) return '';
    const text = (message.content || '').trim();
    if (text) return text.replace(/@\[([^\]:]+):([^\]]+)\]/g, '@$2');
    if (Array.isArray(message.attachments) && message.attachments.length > 0) {
      return 'Tin nhắn đính kèm';
    }
    return 'Tin nhắn đã ghim';
  };

  const fetchPinnedMessage = useCallback(() => {
    if (!conversationId) return;

    chatSocket.getPinnedMessage(String(conversationId), (res: any) => {
      if (!res?.success) {
        return;
      }

      setPinnedMessage((res?.pinnedMessage as Message) || null);
    });
  }, [conversationId]);

  useEffect(() => {
    if (!isGroupConversation || !displayAvatar) return;
    Image.prefetch(String(displayAvatar)).catch(() => undefined);
  }, [displayAvatar, isGroupConversation]);

  const isCurrentUserActiveMember = useCallback((conversationData: any) => {
    if (!conversationData) return false;
    const isGroup = Boolean(conversationData?.isGroup || conversationData?.type === 'GROUP');
    if (!isGroup) return true;

    const me = conversationData?.participants?.find(
      (p: ConversationParticipant) => String(p?.user?._id || '') === String(user?._id || '')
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

    if (!shouldShowBlockedGroupAlert(String(blockedConversationId || conversationId || ''))) {
      router.replace('/(tabs)/messages');
      return;
    }

    appAlert('Không thể truy cập', 'Bạn đã rời nhóm hoặc không còn là thành viên của nhóm này.', [
      {
        text: 'OK',
        onPress: () => {
          router.replace('/(tabs)/messages');
        },
      },
    ]);
  }, [conversationId, router]);

  const ensureCallSocketReady = useCallback(async () => {
    if (callSocket.isConnected()) {
      return true;
    }

    if (!user?._id) {
      return false;
    }

    try {
      const token = await SecureStore.getItemAsync('access_token');
      callSocket.connect(String(user._id), token || '');
    } catch {
      // No-op: final readiness is checked below.
    }

    for (let attempt = 0; attempt < 10; attempt += 1) {
      if (callSocket.isConnected()) {
        return true;
      }

      await new Promise((resolve) => setTimeout(resolve, 150));
    }

    return callSocket.isConnected();
  }, [user?._id]);

  const startCall = async (callType: 'video' | 'audio') => {
    if (!conversationId) {
      appAlert('Không thể gọi', 'Thiếu conversationId.');
      return;
    }

    const isCallSocketReady = await ensureCallSocketReady();
    if (!isCallSocketReady) {
      appAlert('Không thể gọi', 'Kết nối cuộc gọi chưa sẵn sàng, vui lòng thử lại sau vài giây.');
      return;
    }

    const isGroupCall = Boolean(isGroupConversation);

    if (!isGroupCall && !targetUserId) {
      appAlert('Không thể gọi', 'Không tìm thấy người nhận cuộc gọi.');
      return;
    }

    if (isGroupCall) {
      const query =
        `conversationId=${encodeURIComponent(String(conversationId))}` +
        `&role=caller` +
        `&callType=${encodeURIComponent(callType)}` +
        `&displayName=${encodeURIComponent(displayName || 'Nhóm chat')}` +
        `&initiatorId=${encodeURIComponent(String(user?._id || ''))}` +
        `&_attempt=${Date.now()}`;

      router.push(`/(tabs)/video-call/group/${conversationId}?${query}` as any);
      return;
    }

    const query =
      `conversationId=${encodeURIComponent(String(conversationId))}` +
      `&peerUserId=${encodeURIComponent(String(targetUserId))}` +
      `&role=caller` +
      `&callType=${encodeURIComponent(callType)}` +
      `&displayName=${encodeURIComponent(displayName || 'Người dùng')}` +
      `&_attempt=${Date.now()}`;

    router.push(`/(tabs)/video-call/${conversationId}?${query}` as any);
  };

  const handleCallLogAction = async (callType: 'video' | 'audio') => {
    if (!conversationId) {
      appAlert('Không thể gọi', 'Thiếu conversationId.');
      return;
    }

    if (!isGroupConversation) {
      await startCall(callType);
      return;
    }

    const isCallSocketReady = await ensureCallSocketReady();
    if (!isCallSocketReady) {
      appAlert('Không thể gọi', 'Kết nối cuộc gọi chưa sẵn sàng, vui lòng thử lại sau vài giây.');
      return;
    }

    const status = await new Promise<{
      success?: boolean;
      active?: boolean;
      callerId?: string;
      callType?: 'video' | 'audio';
      error?: string;
    }>((resolve) => {
      callSocket.emitGroupCallStatus(
        { conversationId: String(conversationId) },
        (response: any) => resolve(response || {})
      );
    });

    if (status?.success && status.active && status.callerId) {
      const resolvedType = status.callType === 'audio' ? 'audio' : 'video';
      const query =
        `conversationId=${encodeURIComponent(String(conversationId))}` +
        `&role=callee` +
        `&autoAnswer=1` +
        `&callerId=${encodeURIComponent(String(status.callerId))}` +
        `&callType=${encodeURIComponent(resolvedType)}` +
        `&displayName=${encodeURIComponent(displayName || 'Nhóm chat')}` +
        `&_attempt=${Date.now()}`;

      router.push(`/(tabs)/video-call/group/${conversationId}?${query}` as any);
      return;
    }

    if (status?.success === false && status?.error) {
      appAlert('Không thể gọi', status.error);
      return;
    }

    await startCall(callType);
  };

  const fetchMessages = useCallback(async (cId: string = conversationId) => {
    if (!cId) return;
    try {
      const res = await messageService.getMessages(cId);
      const incoming = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];

      const sortedMessages = incoming.sort(
        (a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

      const normalizedMessages = sortedMessages.map((message: any) =>
        normalizeIncomingMessage(message, sortedMessages as Message[])
      );

      setMessages(normalizedMessages);

      if (typeof res?.pagination?.hasMore === 'boolean') {
        setHasMoreOlderMessages(res.pagination.hasMore);
      } else {
        setHasMoreOlderMessages(incoming.length >= 20);
      }
    } catch (error) {
      console.error('Failed to fetch messages:', error);
      setHasMoreOlderMessages(false);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const loadOlderMessages = useCallback(async () => {
    if (!conversationId || isLoadingOlder || !hasMoreOlderMessages || messages.length === 0) {
      return;
    }

    const oldestMessageId = String(messages[0]?._id || '');
    if (!oldestMessageId) return;

    try {
      setLoadingOlder(true);
      const res = await messageService.getMessages(String(conversationId), 1, 20, oldestMessageId);
      const incoming = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];

      const sortedIncoming = incoming.sort(
        (a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

      const normalizedOlderMessages = sortedIncoming.map((message: any) =>
        normalizeIncomingMessage(message, [...messages, ...(sortedIncoming as Message[])])
      );

      if (normalizedOlderMessages.length > 0) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((message) => String(message._id || '')));
          const olderUnique = normalizedOlderMessages.filter(
            (message: any) => !existingIds.has(String(message?._id || ''))
          );

          if (olderUnique.length === 0) {
            return prev;
          }

          return [...olderUnique, ...prev];
        });
      }

      if (typeof res?.pagination?.hasMore === 'boolean') {
        setHasMoreOlderMessages(res.pagination.hasMore);
      } else {
        setHasMoreOlderMessages(normalizedOlderMessages.length >= 20);
      }
    } catch (error) {
      console.error('Failed to load older messages:', error);
    } finally {
      setLoadingOlder(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, hasMoreOlderMessages, isLoadingOlder, messages]);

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

  useFocusEffect(
    useCallback(() => {
      if (!conversationId) {
        return undefined;
      }

      void fetchMessages(String(conversationId));
      // Re-fetch conversation info (includes theme) when screen regains focus
      void fetchConversationInfo();
      return undefined;
    }, [conversationId, fetchMessages, fetchConversationInfo])
  );

  useEffect(() => {
    hasInitialAutoScrolledRef.current = false;
    setHasMoreOlderMessages(true);
    setLoadingOlder(false);
  }, [conversationId]);

  useEffect(() => {
    const handleNewMessage = (msg: any) => {
      // Kiểm tra nếu tin nhắn là cho cuộc trò chuyện này
      const incomingConversationId = String(msg?.conversationId || msg?.conversation?._id || '');

      if (incomingConversationId === String(conversationId || '')) {
        console.log('[ChatDetail] New message received:', msg);
        setMessages(prev => {
          let normalizedIncoming = normalizeIncomingMessage(msg, prev);
          const incomingType = String(normalizedIncoming.type || 'TEXT').toUpperCase();
          const incomingContent = String(normalizedIncoming.content || '').trim();
          const incomingAttachmentSignature = buildAttachmentSignature(normalizedIncoming.attachments);

          let pendingMatchIndex = -1;
          for (let i = pendingOutgoingRef.current.length - 1; i >= 0; i--) {
            const pending = pendingOutgoingRef.current[i];
            const sameType = String(pending.type || 'TEXT').toUpperCase() === incomingType;
            const sameContent = String(pending.content || '').trim() === incomingContent;
            const sameAttachments =
              Boolean(incomingAttachmentSignature) &&
              Boolean(pending.attachmentSignature) &&
              incomingAttachmentSignature === pending.attachmentSignature;

            if (
              sameAttachments ||
              (sameType && sameContent && (!pending.attachmentSignature || !incomingAttachmentSignature))
            ) {
              pendingMatchIndex = i;
              break;
            }
          }

          const pendingMatch =
            pendingMatchIndex >= 0
              ? pendingOutgoingRef.current.splice(pendingMatchIndex, 1)[0]
              : undefined;

          if (!normalizedIncoming.replyTo && pendingMatch?.replyTo) {
            normalizedIncoming = {
              ...normalizedIncoming,
              replyTo: pendingMatch.replyTo,
            };
          }

          // If message already exists, hydrate missing fields instead of dropping the update.
          const existingIndex = prev.findIndex(
            (message) => String(message._id || '') === String(normalizedIncoming._id || ''),
          );

          if (existingIndex >= 0) {
            const existingMessage = prev[existingIndex];
            const shouldHydrateReply = !existingMessage.replyTo && Boolean(normalizedIncoming.replyTo);
            const shouldHydrateSender = !existingMessage.sender && Boolean(normalizedIncoming.sender);
            const shouldHydrateAttachments =
              (!existingMessage.attachments || existingMessage.attachments.length === 0) &&
              Boolean(normalizedIncoming.attachments?.length);

            if (!shouldHydrateReply && !shouldHydrateSender && !shouldHydrateAttachments) {
              return prev;
            }

            const updated = [...prev];
            updated[existingIndex] = {
              ...existingMessage,
              ...normalizedIncoming,
              replyTo: normalizedIncoming.replyTo || existingMessage.replyTo,
              sender: normalizedIncoming.sender || existingMessage.sender,
              attachments:
                (normalizedIncoming.attachments && normalizedIncoming.attachments.length > 0)
                  ? normalizedIncoming.attachments
                  : existingMessage.attachments,
            };

            return updated;
          }

          // If this is our own message, replace the oldest temp message
          const isMyMessage = resolveSenderId(normalizedIncoming.senderId) === String(user?._id || '');
          if (isMyMessage) {
            let tempIndex = pendingMatch?.tempId
              ? prev.findIndex((message) => String(message._id || '') === String(pendingMatch.tempId || ''))
              : -1;

            const tempCandidates = prev
              .map((message, index) => ({ message, index }))
              .filter(({ message }) => String(message._id || '').startsWith('temp-'))
              .filter(({ message }) => {
                const sameType = String(message.type || 'TEXT').toUpperCase() === incomingType;
                const sameContent = String(message.content || '').trim() === incomingContent;
                const tempAttachmentSignature = buildAttachmentSignature(message.attachments);
                const sameAttachments =
                  Boolean(incomingAttachmentSignature) &&
                  Boolean(tempAttachmentSignature) &&
                  incomingAttachmentSignature === tempAttachmentSignature;

                return (
                  sameAttachments ||
                  (sameType && sameContent && (!tempAttachmentSignature || !incomingAttachmentSignature))
                );
              });

            if (tempIndex < 0) {
              tempIndex = tempCandidates.length > 0
                ? tempCandidates[tempCandidates.length - 1].index
                : prev.findIndex(m => String(m._id).startsWith('temp-'));
            }

            if (tempIndex >= 0) {
              const updated = [...prev];
              const tempMessage = updated[tempIndex];
              updated[tempIndex] = {
                ...tempMessage,
                ...normalizedIncoming,
                replyTo: normalizedIncoming.replyTo || tempMessage.replyTo,
              };
              // No scroll needed — handleSendMessage already scrolled to bottom
              return updated;
            }
          }

          const updated = [...prev, normalizedIncoming];
          if (!jumpLockRef.current && (isNearBottomRef.current || isKeyboardVisibleRef.current)) {
            scrollToLatest(false, true);
          }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, user?._id, scrollToLatest]);

  // AI streaming listeners
  useEffect(() => {
    const unsubStart = onAiTaskStart((data: any) => {
      if (data.conversationId === conversationId) {
        setAiThinking(true);
        setAiStreamContent('');
        aiStreamContentRef.current = '';
        setAiStreaming(false);
      }
    });
    const unsubToken = onAiStreamToken((data: any) => {
      if (data.conversationId === conversationId) {
        if (data.done) {
          setAiStreaming(false);
        } else if (data.token) {
          setAiThinking(false);
          setAiStreaming(true);
          aiStreamContentRef.current += data.token;
          setAiStreamContent(aiStreamContentRef.current);
          scrollToLatest(false, false);
        }
      }
    });
    const unsubComplete = onAiStreamComplete((data: any) => {
      if (data.conversationId === conversationId) {
        setAiStreaming(false);
        setAiStreamContent('');
        aiStreamContentRef.current = '';
        // Add final message
        if (data.message) {
          setMessages(prev => {
            const exists = prev.some(m => m._id === data.message._id);
            if (exists) return prev;
            return [...prev, data.message];
          });
          scrollToLatest(true, true);
        }
      }
    });
    const unsubEnd = onAiTaskEnd((data: any) => {
      if (data.conversationId === conversationId) {
        setAiThinking(false);
      }
    });
    return () => {
      unsubStart();
      unsubToken();
      unsubComplete();
      unsubEnd();
    };
  }, [conversationId, scrollToLatest]);

  // Listen for user online/offline status changes in chat detail
  useEffect(() => {
    const handleUserOnline = (data: { userId?: string; _id?: string }) => {
      const onlineUserId = String(data?.userId || data?._id || '');
      if (!onlineUserId) return;
      setConversation((prev) => {
        if (!prev || prev.type === 'GROUP') return prev;
        const hasUser = prev.participants?.some((p: ConversationParticipant) => String(p?.user?._id || '') === onlineUserId);
        if (!hasUser) return prev;
        return {
          ...prev,
          participants: prev.participants.map((p: ConversationParticipant) =>
            String(p?.user?._id || '') === onlineUserId
              ? { ...p, user: { ...p.user, status: 'ACTIVE' } }
              : p
          ),
        };
      });
    };

    const handleUserOffline = (data: { userId?: string; _id?: string }) => {
      const offlineUserId = String(data?.userId || data?._id || '');
      if (!offlineUserId) return;
      setConversation((prev) => {
        if (!prev || prev.type === 'GROUP') return prev;
        const hasUser = prev.participants?.some((p: ConversationParticipant) => String(p?.user?._id || '') === offlineUserId);
        if (!hasUser) return prev;
        return {
          ...prev,
          participants: prev.participants.map((p: ConversationParticipant) =>
            String(p?.user?._id || '') === offlineUserId
              ? { ...p, user: { ...p.user, status: 'OFFLINE' } }
              : p
          ),
        };
      });
    };

    chatSocket.onUserOnline(handleUserOnline);
    chatSocket.onUserOffline(handleUserOffline);

    return () => {
      chatSocket.offUserOnline(handleUserOnline);
      chatSocket.offUserOffline(handleUserOffline);
    };
  }, [conversationId]);

  useEffect(() => {
    const handleSettingsUpdated = (data: SettingsUpdatedEvent) => {
      const incomingConversationId = String(data?.conversation?._id || data?.conversationId || '');

      if (!incomingConversationId || incomingConversationId !== String(conversationId || '')) {
        return;
      }

      // Only merge settings — do NOT replace the whole conversation
      // because the server response may not populate participant avatars/names
      const incomingSettings = data?.conversation?.settings || data?.settings;
      if (incomingSettings && typeof incomingSettings === 'object') {
        setConversation((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            settings: {
              ...prev.settings,
              ...incomingSettings,
            },
          };
        });
      }
    };

    chatSocket.onConversationSettingsUpdated(handleSettingsUpdated);
    return () => {
      chatSocket.offConversationSettingsUpdated(handleSettingsUpdated);
    };
  }, [conversationId]);

  useEffect(() => {
    const handleKeyboardDidShow = () => {
      isKeyboardVisibleRef.current = true;
      isNearBottomRef.current = true;
      scrollToLatest(false, true);
    };

    const handleKeyboardDidHide = () => {
      isKeyboardVisibleRef.current = false;
    };

    const keyboardShowSub = Keyboard.addListener('keyboardDidShow', handleKeyboardDidShow);
    const keyboardHideSub = Keyboard.addListener('keyboardDidHide', handleKeyboardDidHide);

    return () => {
      keyboardShowSub.remove();
      keyboardHideSub.remove();
    };
  }, [scrollToLatest]);

  useEffect(() => {
    if (!messages.length) return;
    if (!jumpLockRef.current && (isNearBottomRef.current || isKeyboardVisibleRef.current)) {
      scrollToLatest(false);
    }
  }, [messages.length, scrollToLatest]);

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
    const handleConversationProfileUpdated = (data: any) => {
      const incomingConversation = data?.conversation;
      const incomingConversationId = String(
        incomingConversation?._id || data?.conversationId || ''
      );

      if (!incomingConversation || incomingConversationId !== String(conversationId || '')) {
        return;
      }

      if (!isCurrentUserActiveMember(incomingConversation)) {
        handleBlockedGroupAccess(incomingConversationId);
        return;
      }

      setConversation((prev) => ({
        ...(prev || {}),
        ...incomingConversation,
        participants: incomingConversation.participants || prev?.participants || [],
        settings: {
          ...(prev?.settings || {}),
          ...(incomingConversation.settings || {}),
        },
      }));
    };

    const handleConversationDeleted = (data: any) => {
      if (String(data?.conversationId || '') !== String(conversationId || '')) {
        return;
      }

      emitConversationDeleted({ conversationId: String(conversationId || '') });

      if (handledBlockedAccessRef.current) {
        router.replace('/(tabs)/messages');
        return;
      }

      handledBlockedAccessRef.current = true;

      const wasDissolved = data?.reason === 'dissolved';
      const wasDeletedByCurrentUser =
        String(data?.byUserId || '') === String(user?._id || '');

      if (wasDissolved && !wasDeletedByCurrentUser) {
        appAlert('Nhóm đã giải tán', 'Trưởng nhóm đã giải tán nhóm chat này.', [
          {
            text: 'OK',
            onPress: () => {
              router.replace('/(tabs)/messages');
            },
          },
        ]);
        return;
      }

      router.replace('/(tabs)/messages');
    };

    chatSocket.onConversationNameUpdated(handleConversationProfileUpdated);
    chatSocket.onConversationAvatarUpdated(handleConversationProfileUpdated);
    chatSocket.onConversationDeleted(handleConversationDeleted);

    return () => {
      chatSocket.offConversationNameUpdated(handleConversationProfileUpdated);
      chatSocket.offConversationAvatarUpdated(handleConversationProfileUpdated);
      chatSocket.offConversationDeleted(handleConversationDeleted);
    };
  }, [conversationId, handleBlockedGroupAccess, isCurrentUserActiveMember, router, user?._id]);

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

  // Listen for theme updates via socket so chat background updates immediately
  useEffect(() => {
    const handleThemeUpdated = (data: any) => {
      if (String(data?.conversationId || '') !== String(conversationId || '')) return;
      const themeId = data?.themeId;
      if (!themeId) return;
      setConversation((prev: any) => {
        if (!prev) return prev;
        return { ...prev, theme: themeId };
      });
    };

    chatSocket.onThemeUpdated(handleThemeUpdated);
    return () => {
      chatSocket.offThemeUpdated(handleThemeUpdated);
    };
  }, [conversationId]);

  useEffect(() => {
    const sameConversation = (incomingConversationId: any) =>
      String(incomingConversationId || '') === String(conversationId || '');

    const handleMessageEdited = (data: any) => {
      const editedMessageId = String(data?.messageId || '');
      if (!editedMessageId) return;

      setMessages((prev) => {
        let matched = false;
        const next = prev.map((message) => {
          if (String(message._id || '') !== editedMessageId) return message;
          matched = true;
          return {
            ...message,
            content: data?.content ?? message.content,
            isEdited: data?.isEdited !== false,
          };
        });

        return matched ? next : prev;
      });
    };

    const handleMessageRecalled = (data: any) => {
      if (!sameConversation(data?.conversationId)) return;

      const recalledMessageId = String(data?.messageId || '');
      if (!recalledMessageId) return;

      const recalledContent = String(data?.content || RECALLED_MESSAGE_CONTENT);

      setMessages((prev) => {
        const updatedMessages = prev.map((message) => {
          if (String(message._id || '') !== recalledMessageId) return message;
          return {
            ...message,
            content: recalledContent,
            attachments: [],
            isRecalled: true,
            isDeleted: false,
            recalledAt: data?.recalledAt || message.recalledAt,
          };
        });

        return patchReplyReferences(updatedMessages, recalledMessageId, {
          content: recalledContent,
          type: 'TEXT',
          attachments: [],
          isRecalled: true,
          isDeleted: false,
        });
      });

      setReplyToMessage((prev) => {
        if (!prev || String(prev._id || '') !== recalledMessageId) return prev;
        return {
          ...prev,
          content: recalledContent,
          attachments: [],
          isRecalled: true,
          isDeleted: false,
        };
      });

      setPinnedMessage((prev) =>
        String(prev?._id || '') === recalledMessageId ? null : prev
      );
    };

    const handleMessageDeleted = (data: any) => {
      const deletedConversationId = data?.conversationId || data?.message?.conversationId;
      if (!sameConversation(deletedConversationId)) return;

      const deletedMessageId = String(data?._id || data?.message?._id || data?.messageId || '');
      if (!deletedMessageId) return;

      const deletedContent = String(data?.content || DELETED_MESSAGE_CONTENT);

      setMessages((prev) => {
        const updatedMessages = prev.map((message) => {
          if (String(message._id || '') !== deletedMessageId) return message;
          return {
            ...message,
            content: deletedContent,
            attachments: [],
            isDeleted: true,
            isRecalled: false,
          };
        });

        return patchReplyReferences(updatedMessages, deletedMessageId, {
          content: deletedContent,
          type: 'TEXT',
          attachments: [],
          isDeleted: true,
          isRecalled: false,
        });
      });

      setReplyToMessage((prev) => {
        if (!prev || String(prev._id || '') !== deletedMessageId) return prev;
        return {
          ...prev,
          content: deletedContent,
          attachments: [],
          isDeleted: true,
          isRecalled: false,
        };
      });

      setPinnedMessage((prev) =>
        String(prev?._id || '') === deletedMessageId ? null : prev
      );
    };

    const handleMessagePinned = (data: any) => {
      if (!sameConversation(data?.conversationId)) return;
      setPinnedMessage((data?.pinnedMessage as Message) || null);
    };

    const handleMessageUnpinned = (data: any) => {
      if (!sameConversation(data?.conversationId)) return;
      setPinnedMessage(null);
    };

    chatSocket.onMessageEdited(handleMessageEdited);
    chatSocket.onMessageRecalled(handleMessageRecalled);
    chatSocket.onMessageDeleted(handleMessageDeleted);
    chatSocket.onMessagePinned(handleMessagePinned);
    chatSocket.onMessageUnpinned(handleMessageUnpinned);

    return () => {
      chatSocket.offMessageEdited(handleMessageEdited);
      chatSocket.offMessageRecalled(handleMessageRecalled);
      chatSocket.offMessageDeleted(handleMessageDeleted);
      chatSocket.offMessagePinned(handleMessagePinned);
      chatSocket.offMessageUnpinned(handleMessageUnpinned);
    };
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    fetchPinnedMessage();
  }, [conversationId, fetchPinnedMessage]);

  useFocusEffect(
    useCallback(() => {
      if (conversationId) {
        fetchPinnedMessage();
      }

      return () => undefined;
    }, [conversationId, fetchPinnedMessage])
  );

  // Listen for message reactions
  useEffect(() => {
    const handleMessageReacted = (data: any) => {
      const reactedMessageId = String(data?.messageId || '');
      if (!reactedMessageId) return;
      setMessages(prev => prev.map(msg =>
        String(msg._id) === reactedMessageId
          ? { ...msg, emotions: data.emotions || [] }
          : msg
      ));
    };

    chatSocket.onMessageReacted(handleMessageReacted);
    return () => chatSocket.offMessageReacted(handleMessageReacted);
  }, []);

  useEffect(() => {
    const handlePollUpdated = (data: any) => {
      const updatedMessageId = String(data?._id || data?.messageId || '');
      const incomingConversationId = String(data?.conversationId || data?.conversation?._id || '');

      if (!updatedMessageId) return;
      if (incomingConversationId && incomingConversationId !== String(conversationId || '')) return;

      setMessages((prev) =>
        prev.map((message) =>
          String(message._id || '') === updatedMessageId
            ? normalizeIncomingMessage(data, prev)
            : message
        )
      );
    };

    chatSocket.onPollUpdated(handlePollUpdated);
    return () => {
      chatSocket.offPollUpdated(handlePollUpdated);
    };
  }, [conversationId]);

  const EMOTION_TYPES = [
    { type: 'LIKE', emoji: '👍' },
    { type: 'LOVE', emoji: '❤️' },
    { type: 'FUNNY', emoji: '😂' },
    { type: 'WOW', emoji: '😮' },
    { type: 'SAD', emoji: '😢' },
    { type: 'ANGRY', emoji: '😡' },
  ];

  const getEmotionEmoji = (emotionType: string) => {
    return EMOTION_TYPES.find(e => e.type === emotionType)?.emoji || '👍';
  };

  const handleReactToMessage = (messageId: string, emotionType: string) => {
    if (!conversationId) return;
    // Optimistic update
    setMessages(prev => prev.map(msg => {
      if (String(msg._id) !== messageId) return msg;
      const currentEmotions = msg.emotions || [];
      const myReactionIndex = currentEmotions.findIndex(e => {
        const uid = typeof e.userId === 'string' ? e.userId : e.userId?._id;
        return uid === String(user?._id || '');
      });
      let newEmotions: MessageEmotion[];
      if (myReactionIndex >= 0 && currentEmotions[myReactionIndex].emotionType === emotionType) {
        // Toggle off - remove reaction
        newEmotions = currentEmotions.filter((_, i) => i !== myReactionIndex);
      } else if (myReactionIndex >= 0) {
        // Change reaction type
        newEmotions = currentEmotions.map((e, i) => i === myReactionIndex ? { ...e, emotionType } : e);
      } else {
        // Add reaction
        newEmotions = [...currentEmotions, { userId: user?._id || '', emotionType }];
      }
      return { ...msg, emotions: newEmotions };
    }));

    chatSocket.reactToMessage({ conversationId, messageId, emotionType }, (res: any) => {
      if (!res.success) {
        console.error('Failed to react:', res.error);
      }
    });
    // Close the message action modal if open (when reacting from quick reaction row)
    setMessageActionVisible(false);
    setSelectedMessage(null);
  };

  const openReactionDetail = (message: Message) => {
    setReactionDetailMessage(message);
    setReactionDetailTab('ALL');
    setReactionDetailVisible(true);
  };

  const handleUnreact = (messageId: string) => {
    if (!conversationId) return;
    // Optimistic remove
    setMessages(prev => prev.map(msg => {
      if (String(msg._id) !== messageId) return msg;
      const newEmotions = (msg.emotions || []).filter(e => {
        const uid = typeof e.userId === 'string' ? e.userId : e.userId?._id;
        return uid !== String(user?._id || '');
      });
      return { ...msg, emotions: newEmotions };
    }));
    chatSocket.unreactMessage({ conversationId, messageId }, (res: any) => {
      if (!res?.success) console.error('Failed to unreact:', res?.error);
    });
    // Update detail modal message too
    setReactionDetailMessage(prev => {
      if (!prev || String(prev._id) !== messageId) return prev;
      const newEmotions = (prev.emotions || []).filter(e => {
        const uid = typeof e.userId === 'string' ? e.userId : e.userId?._id;
        return uid !== String(user?._id || '');
      });
      return { ...prev, emotions: newEmotions };
    });
  };

  const startReplyToMessage = (message: Message) => {
    setReplyToMessage(normalizeIncomingMessage(message, messages));
    setMessageActionVisible(false);
    setSelectedMessage(null);
  };

  const FORWARDABLE_TYPES = new Set(['TEXT', 'IMAGE', 'VIDEO', 'FILE', 'EMOJI', 'SHARE_GROUP', 'POST']);

  const openForwardModal = async (message: Message) => {
    setForwardMessage(message);
    setForwardSearch('');
    setForwardSentIds(new Set());
    setForwardModalVisible(true);
    setMessageActionVisible(false);
    setSelectedMessage(null);
    setForwardLoading(true);
    try {
      const res = await conversationService.getMyConversations();
      const convs = (res?.data || res || []).filter((c: any) =>
        c._id !== conversationId && c.type !== 'ALONE' && c.type !== 'CHATBOT'
      );
      setForwardConversations(convs);
    } catch {
      setForwardConversations([]);
    } finally {
      setForwardLoading(false);
    }
  };

  const handleForwardToConversation = (targetConvId: string) => {
    if (!forwardMessage || forwardSentIds.has(targetConvId)) return;

    const sourceType = forwardMessage.type || 'TEXT';
    const fallbackByType: Record<string, string> = {
      IMAGE: '📷 Hình ảnh',
      VIDEO: '🎬 Video',
      FILE: '📎 File',
      EMOJI: forwardMessage.content || '👍',
      SHARE_GROUP: forwardMessage.content || 'Đã chia sẻ link nhóm',
      POST: 'Đã chia sẻ bài viết',
    };
    const fallbackContent = forwardMessage.content?.trim() || fallbackByType[sourceType] || 'Tin nhắn được chuyển tiếp';
    const resolvedType = FORWARDABLE_TYPES.has(sourceType) ? sourceType : 'TEXT';
    const originalSenderId = typeof forwardMessage.senderId === 'object' && (forwardMessage.senderId as any)?._id
      ? String((forwardMessage.senderId as any)._id)
      : String(forwardMessage.senderId || user?._id || '');

    const payload: any = {
      conversationId: targetConvId,
      senderId: user?._id || '',
      type: resolvedType,
      content: fallbackContent,
      attachments: forwardMessage.attachments?.map((att: any) => ({ ...att })),
      isForwarded: true,
      originalSenderId,
      originalMessageId: forwardMessage._id,
    };

    if (resolvedType === 'POST') {
      payload.postId = typeof forwardMessage.postId === 'object'
        ? String((forwardMessage.postId as any)?._id || '')
        : String(forwardMessage.postId || '');
    }

    chatSocket.sendMessage(payload, (res: any) => {
      if (res?.success !== false) {
        setForwardSentIds(prev => new Set(prev).add(targetConvId));
      }
    });
  };

  const getForwardConversationName = (conv: ConversationData) => {
    if (conv.isGroup || conv.type === 'GROUP') return conv.name || 'Nhóm chat';
    const other = conv.participants?.find((p: ConversationParticipant) => String(p?.user?._id || '') !== String(user?._id || ''));
    if (other?.user) return `${other.user.firstName || ''} ${other.user.lastName || ''}`.trim() || 'Chat';
    return 'Chat';
  };

  const getForwardConversationAvatar = (conv: ConversationData) => {
    if (conv.isGroup || conv.type === 'GROUP') return conv.avatar || null;
    const other = conv.participants?.find((p: ConversationParticipant) => String(p?.user?._id || '') !== String(user?._id || ''));
    return other?.user?.avatar || null;
  };

  const closeMessageAction = () => {
    setMessageActionVisible(false);
    setSelectedMessage(null);
  };

  const openMessageAction = (message: Message) => {
    setSelectedMessage(message);
    setMessageActionVisible(true);
  };

  const openEditModal = () => {
    if (!selectedMessage) return;

    if (!canEditMessageWithGuard(selectedMessage)) {
      appAlert('Không thể chỉnh sửa', 'Bạn chỉ có thể chỉnh sửa tin nhắn của mình trong vòng 15 phút.');
      return;
    }

    setEditingContent(selectedMessage.content || '');
    setMessageActionVisible(false);
    setEditModalVisible(true);
  };

  const submitEditMessage = () => {
    if (!conversationId || !selectedMessage) return;

    const nextContent = editingContent.trim();
    if (!nextContent) {
      appAlert('Nội dung trống', 'Vui lòng nhập nội dung tin nhắn cần chỉnh sửa.');
      return;
    }

    if (nextContent === (selectedMessage.content || '').trim()) {
      setEditModalVisible(false);
      return;
    }

    if (!canEditMessageWithGuard(selectedMessage)) {
      appAlert('Không thể chỉnh sửa', 'Tin nhắn đã quá thời gian cho phép hoặc không đủ quyền.');
      return;
    }

    setSubmittingEdit(true);
    chatSocket.editMessage(String(conversationId), selectedMessage._id, nextContent, (res: any) => {
      setSubmittingEdit(false);

      if (!res?.success) {
        appAlert('Chỉnh sửa thất bại', res?.error || 'Không thể chỉnh sửa tin nhắn này.');
        return;
      }

      setMessages((prev) =>
        prev.map((message) => {
          if (String(message._id || '') !== String(selectedMessage._id || '')) return message;
          return {
            ...message,
            content: nextContent,
            isEdited: true,
          };
        })
      );

      setEditModalVisible(false);
      closeMessageAction();
    });
  };

  const recallSelectedMessage = () => {
    if (!conversationId || !selectedMessage) return;

    if (!canRecallMessageWithGuard(selectedMessage)) {
      appAlert('Không thể thu hồi', 'Bạn chỉ có thể thu hồi tin nhắn của mình chưa bị xóa/thu hồi.');
      return;
    }

    appAlert('Thu hồi tin nhắn', 'Bạn có muốn thu hồi tin nhắn này với mọi người?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Thu hồi',
        style: 'destructive',
        onPress: () => {
          chatSocket.recallMessage(String(conversationId), selectedMessage._id, 'EVERYONE', (res: any) => {
            if (!res?.success) {
              const errorMessage = String(res?.error || '');
              if (errorMessage.toLowerCase().includes('đã được thu hồi')) {
                const recalledMessageId = String(selectedMessage._id || '');
                setMessages((prev) => {
                  const updatedMessages = prev.map((message) => {
                    if (String(message._id || '') !== recalledMessageId) return message;
                    return {
                      ...message,
                      content: RECALLED_MESSAGE_CONTENT,
                      attachments: [],
                      isRecalled: true,
                      isDeleted: false,
                    };
                  });

                  return patchReplyReferences(updatedMessages, recalledMessageId, {
                    content: RECALLED_MESSAGE_CONTENT,
                    type: 'TEXT',
                    attachments: [],
                    isRecalled: true,
                    isDeleted: false,
                  });
                });

                setReplyToMessage((prev) => {
                  if (!prev || String(prev._id || '') !== recalledMessageId) return prev;
                  return {
                    ...prev,
                    content: RECALLED_MESSAGE_CONTENT,
                    attachments: [],
                    isRecalled: true,
                    isDeleted: false,
                  };
                });

                closeMessageAction();
                return;
              }

              appAlert('Thu hồi thất bại', res?.error || 'Không thể thu hồi tin nhắn.');
              return;
            }

            const recalledMessageId = String(selectedMessage._id || '');
            setMessages((prev) => {
              const updatedMessages = prev.map((message) => {
                if (String(message._id || '') !== recalledMessageId) return message;
                return {
                  ...message,
                  content: RECALLED_MESSAGE_CONTENT,
                  attachments: [],
                  isRecalled: true,
                  isDeleted: false,
                };
              });

              return patchReplyReferences(updatedMessages, recalledMessageId, {
                content: RECALLED_MESSAGE_CONTENT,
                type: 'TEXT',
                attachments: [],
                isRecalled: true,
                isDeleted: false,
              });
            });

            setReplyToMessage((prev) => {
              if (!prev || String(prev._id || '') !== recalledMessageId) return prev;
              return {
                ...prev,
                content: RECALLED_MESSAGE_CONTENT,
                attachments: [],
                isRecalled: true,
                isDeleted: false,
              };
            });

            if (String(pinnedMessage?._id || '') === String(selectedMessage._id || '')) {
              setPinnedMessage(null);
            }

            closeMessageAction();
          });
        },
      },
    ]);
  };

  const pinSelectedMessage = () => {
    if (!conversationId || !selectedMessage) return;

    if (!canPinMessageWithGuard(selectedMessage)) {
      appAlert('Không thể ghim', 'Tin nhắn hệ thống hoặc đã xóa/thu hồi không thể ghim.');
      return;
    }

    if (String(pinnedMessage?._id || '') === String(selectedMessage._id || '')) {
      appAlert('Đã ghim', 'Tin nhắn này đã được ghim trước đó.');
      closeMessageAction();
      return;
    }

    setPinningMessageId(selectedMessage._id);
    chatSocket.pinMessage(String(conversationId), selectedMessage._id, (res: any) => {
      setPinningMessageId(null);

      if (!res?.success) {
        appAlert('Ghim thất bại', res?.error || 'Không thể ghim tin nhắn này.');
        return;
      }

      setPinnedMessage((res?.pinnedMessage as Message) || selectedMessage);
      closeMessageAction();
    });
  };

  const unpinCurrentMessage = (fromMenu: boolean = false) => {
    if (!conversationId) return;

    if (!pinnedMessage?._id) {
      appAlert('Thông báo', 'Hiện chưa có tin nhắn nào đang được ghim.');
      if (fromMenu) {
        closeMessageAction();
      }
      return;
    }

    setUnpinning(true);
    chatSocket.unpinMessage(String(conversationId), (res: any) => {
      setUnpinning(false);

      if (!res?.success) {
        const errorMessage = String(res?.error || '').toLowerCase();
        const isIdempotentError =
          errorMessage.includes('không') && errorMessage.includes('ghim') ||
          errorMessage.includes('not found') ||
          errorMessage.includes('no pinned');

        if (isIdempotentError) {
          setPinnedMessage(null);
          if (fromMenu) {
            closeMessageAction();
          }
          return;
        }

        appAlert('Bỏ ghim thất bại', res?.error || 'Không thể bỏ ghim tin nhắn.');
        return;
      }

      setPinnedMessage(null);
      if (fromMenu) {
        closeMessageAction();
      }
    });
  };

  const jumpToPinnedMessage = () => {
    if (!pinnedMessage?._id) {
      appAlert('Thông báo', 'Hiện chưa có tin nhắn nào đang ghim.');
      return;
    }

    void jumpToMessageById(String(pinnedMessage._id), {
      notFoundAlertMessage: 'Không tìm thấy tin nhắn đã ghim trong lịch sử.',
      fallbackErrorMessage: 'Không thể mở vị trí tin nhắn đã ghim.',
    });
  };

  const jumpToMessageById = useCallback(async (
    targetMessageId: string,
    options?: {
      notFoundAlertMessage?: string;
      fallbackErrorMessage?: string;
    }
  ) => {
    const normalizedMessageId = String(targetMessageId || '').trim();
    if (!normalizedMessageId) {
      return;
    }

    beginJumpLock();

    const localIndex = messages.findIndex(
      (message) => String(message._id || '') === normalizedMessageId,
    );

    if (localIndex >= 0) {
      flatListRef.current?.scrollToIndex({
        index: localIndex,
        animated: true,
        viewPosition: 0.45,
      });
      return;
    }

    if (!conversationId) {
      return;
    }

    try {
      const aroundRes = await messageService.getMessagesAround(
        String(conversationId),
        normalizedMessageId,
        40,
      );

      const aroundRaw = Array.isArray(aroundRes?.data)
        ? aroundRes.data
        : Array.isArray(aroundRes)
          ? aroundRes
          : [];

      if (aroundRaw.length === 0) {
        if (options?.notFoundAlertMessage) {
          appAlert('Không tìm thấy', options.notFoundAlertMessage);
        }
        return;
      }

      const sortedAround = aroundRaw.sort(
        (a: any, b: any) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );

      setMessages((prev) => {
        const normalizedAround = sortedAround.map((message: any) =>
          normalizeIncomingMessage(message, [...prev, ...(sortedAround as Message[])]),
        );

        const mergedById = new Map<string, Message>();
        [...prev, ...normalizedAround].forEach((message) => {
          const key = String(message._id || '');
          if (!key) return;
          mergedById.set(key, message);
        });

        const merged = Array.from(mergedById.values()).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );

        const targetIndex = merged.findIndex(
          (message) => String(message._id || '') === normalizedMessageId,
        );

        if (targetIndex >= 0) {
          setTimeout(() => {
            flatListRef.current?.scrollToIndex({
              index: targetIndex,
              animated: true,
              viewPosition: 0.45,
            });
          }, 80);
        } else if (options?.notFoundAlertMessage) {
          appAlert('Không tìm thấy', options.notFoundAlertMessage);
        }

        return merged;
      });
    } catch (error) {
      console.error('Failed to jump to target message:', error);
      if (options?.fallbackErrorMessage) {
        appAlert('Không tìm thấy', options.fallbackErrorMessage);
      }
    }
  }, [beginJumpLock, conversationId, messages]);

  useEffect(() => {
    if (!isMessageSearchMode || !selectedSearchMessageId) {
      messageSearchLoadedMessageIdRef.current = '';
      return;
    }

    const targetMessageId = String(selectedSearchMessageId || '').trim();
    if (!targetMessageId) {
      return;
    }

    const isMessageLoaded = messages.some(
      (message) => String(message._id || '') === targetMessageId,
    );

    if (isMessageLoaded) {
      messageSearchLoadedMessageIdRef.current = '';
      return;
    }

    if (messageSearchLoadedMessageIdRef.current === targetMessageId) {
      return;
    }

    messageSearchLoadedMessageIdRef.current = targetMessageId;
    void jumpToMessageById(targetMessageId);
  }, [isMessageSearchMode, jumpToMessageById, messages, selectedSearchMessageId]);

  useEffect(() => {
    return () => {
      if (jumpLockTimerRef.current) {
        clearTimeout(jumpLockTimerRef.current);
      }
    };
  }, []);

  const jumpToReplyMessage = async (replyTo?: ReplyToInfo) => {
    const replyMessageId = String(replyTo?._id || '').trim();
    if (!replyMessageId) {
      return;
    }

    await jumpToMessageById(replyMessageId, {
      notFoundAlertMessage: 'Không thể tải tin nhắn được trả lời.',
      fallbackErrorMessage: 'Không thể tải tin nhắn được trả lời.',
    });
  };

  useEffect(() => {
    const unsubscribe = onJumpToMessage((data) => {
      const incomingConversationId = String(data?.conversationId || '');
      const incomingMessageId = String(data?.messageId || '');

      if (!incomingConversationId || !incomingMessageId) return;
      if (incomingConversationId !== String(conversationId || '')) return;

      void jumpToMessageById(incomingMessageId, {
        notFoundAlertMessage: 'Không tìm thấy tin nhắn trong lịch sử hiện có.',
        fallbackErrorMessage: 'Không thể mở vị trí tin nhắn.',
      });
    });

    return () => {
      unsubscribe();
    };
  }, [conversationId, jumpToMessageById]);

  useEffect(() => {
    const incomingMessageId = String(jumpToMessageIdFromRoute || '').trim();
    const incomingConversationId = String(conversationId || '').trim();

    if (!incomingMessageId || !incomingConversationId) {
      return;
    }

    const jumpKey = `${incomingConversationId}:${incomingMessageId}`;
    if (consumedJumpMessageRef.current === jumpKey) {
      return;
    }

    consumedJumpMessageRef.current = jumpKey;

    void jumpToMessageById(incomingMessageId, {
      notFoundAlertMessage: 'Không tìm thấy tin nhắn trong lịch sử hiện có.',
      fallbackErrorMessage: 'Không thể mở vị trí tin nhắn.',
    });
  }, [conversationId, jumpToMessageById, jumpToMessageIdFromRoute]);

  const handleSendMessage = () => {
    if (!canCurrentUserCompose) {
      return;
    }

    if (messageText.trim() && conversationId) {
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const rawContent = messageText.trim();
      const content = activeAiMode ? `${activeAiMode.prefix}${rawContent}` : rawContent;
      const replyTarget = resolveReplyTargetForSend(replyToMessage);
      const replyPreview = replyTarget?.message;

      // If sending AI command, set thinking state
      if (activeAiMode || content.toLowerCase().startsWith('/ai ')) {
        setAiThinking(true);
      }

      // Optimistic: add message to UI immediately
      const optimisticMsg: Message = {
        _id: tempId,
        conversationId,
        content,
        senderId: user?._id || '',
        type: 'TEXT',
        createdAt: new Date().toISOString(),
        sender: {
          firstName: user?.firstName || '',
          lastName: user?.lastName || '',
          avatar: user?.avatar || '',
        },
        ...(replyPreview ? {
          replyTo: {
            _id: replyPreview._id,
            content: replyPreview.content,
            type: replyPreview.type,
            senderId: replyPreview.senderId,
            createdAt: replyPreview.createdAt,
            attachments: replyPreview.attachments,
            sender: replyPreview.sender,
          },
        } : {}),
      };

      pendingOutgoingRef.current.push({
        tempId,
        type: 'TEXT',
        content,
        replyTo: optimisticMsg.replyTo,
      });

      isNearBottomRef.current = true;
      setMessages(prev => [...prev, optimisticMsg]);
      setMessageText('');
      setReplyToMessage(null);
      setActiveAiMode(null);
      setShowAiMenu(false);
      scrollToLatest(false, true);
      chatSocket.emitTypingStop(conversationId);

      const payload: any = {
        conversationId,
        content,
        type: 'TEXT',
        senderId: user?._id,
      };
      if (replyTarget?.id) {
        payload.replyTo = replyTarget.id;
      }

      chatSocket.sendMessage(payload, (res: any) => {
        if (!res.success) {
          pendingOutgoingRef.current = pendingOutgoingRef.current.filter(
            (pending) => pending.tempId !== tempId,
          );
          setMessages(prev => prev.filter(m => m._id !== tempId));
          appAlert('Gửi thất bại', 'Không thể gửi tin nhắn.');
          return;
        }

        const ackMessage = res?.message;
        if (ackMessage?._id) {
          setMessages((prev) => {
            const tempIndex = prev.findIndex((message) => String(message._id || '') === tempId);
            if (tempIndex < 0) {
              return prev;
            }

            const normalizedAck = normalizeIncomingMessage(ackMessage, prev);
            const tempMessage = prev[tempIndex];
            const updated = [...prev];
            updated[tempIndex] = {
              ...tempMessage,
              ...normalizedAck,
              replyTo: normalizedAck.replyTo || tempMessage.replyTo,
            };

            return updated;
          });

          pendingOutgoingRef.current = pendingOutgoingRef.current.filter(
            (pending) => pending.tempId !== tempId,
          );
        }

        // Real message arrives via message:new socket event which replaces the temp message
      });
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

    let pendingMediaTempId: string | null = null;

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

      const draftContent = messageText.trim();
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      pendingMediaTempId = tempId;
      const localAttachments: MessageAttachment[] = assets
        .slice(0, files.length)
        .map((asset: any, index: number) => ({
          url: asset.uri,
          fileName: files[index]?.name,
          fileSize: Number(asset?.fileSize || 0),
          mediaType: asset?.type === 'video' ? 'VIDEO' : 'IMAGE',
        }));
      const localAttachmentSignature = buildAttachmentSignature(localAttachments);
      const localHasVideo = localAttachments.some((attachment) => attachment.mediaType === 'VIDEO');
      const localMessageType = localHasVideo ? 'VIDEO' : 'IMAGE';

      pendingOutgoingRef.current.push({
        tempId,
        type: localMessageType,
        content: draftContent,
        attachmentSignature: localAttachmentSignature,
      });

      setMessages((prev) => [
        ...prev,
        {
          _id: tempId,
          conversationId,
          content: draftContent,
          senderId: user?._id || '',
          type: localMessageType,
          createdAt: new Date().toISOString(),
          attachments: localAttachments,
          sender: {
            firstName: user?.firstName || '',
            lastName: user?.lastName || '',
            avatar: user?.avatar || '',
          },
        },
      ]);
      isNearBottomRef.current = true;
      scrollToLatest(false, true);

      setIsUploadingMedia(true);
      const uploadResults =
        files.length === 1
          ? [await chatUploadService.uploadSingleFile(files[0])]
          : await chatUploadService.uploadMultipleFiles(files);

      if (!uploadResults || uploadResults.length === 0) {
        pendingOutgoingRef.current = pendingOutgoingRef.current.filter(
          (pending) => pending.tempId !== tempId,
        );
        setMessages((prev) => prev.filter((message) => message._id !== tempId));
        appAlert('Upload thất bại', 'Không nhận được dữ liệu upload từ máy chủ.');
        return;
      }

      const hasVideo = uploadResults.some((item) => item.mediaType === 'VIDEO');
      const messageType = hasVideo ? 'VIDEO' : 'IMAGE';

      const attachments = uploadResults.map((item, index) => ({
        url: item.url,
        fileName: files[index]?.name || item.fileName,
        fileSize: item.fileSize,
        mediaType: item.mediaType,
      }));
      rememberAttachmentFileNames(attachments);

      const payload = {
        conversationId,
        senderId: user?._id,
        type: messageType,
        content: draftContent,
        attachments,
      };

      chatSocket.sendMessage(payload, (res: any) => {
        if (!res?.success) {
          // Remove optimistic message on failure
          pendingOutgoingRef.current = pendingOutgoingRef.current.filter(
            (pending) => pending.tempId !== tempId,
          );
          setMessages(prev => prev.filter(m => m._id !== tempId));
          console.error('Failed to send media message:', res?.error || res);
          appAlert('Không thể gửi', 'Gửi tin nhắn media thất bại. Vui lòng thử lại.');
          return;
        }

        const ackMessage = res?.message;
        if (ackMessage?._id) {
          setMessages((prev) => {
            const tempIndex = prev.findIndex((message) => String(message._id || '') === tempId);
            if (tempIndex < 0) {
              return prev;
            }

            const normalizedAck = normalizeIncomingMessage(ackMessage, prev);
            const tempMessage = prev[tempIndex];
            const updated = [...prev];
            updated[tempIndex] = {
              ...tempMessage,
              ...normalizedAck,
              attachments:
                (normalizedAck.attachments && normalizedAck.attachments.length > 0)
                  ? normalizedAck.attachments
                  : tempMessage.attachments,
            };

            return updated;
          });

          pendingOutgoingRef.current = pendingOutgoingRef.current.filter(
            (pending) => pending.tempId !== tempId,
          );
        }
      });

      setMessageText('');
      chatSocket.emitTypingStop(conversationId);
    } catch (error: any) {
      if (pendingMediaTempId) {
        pendingOutgoingRef.current = pendingOutgoingRef.current.filter(
          (pending) => pending.tempId !== pendingMediaTempId,
        );
        setMessages((prev) => prev.filter((message) => message._id !== pendingMediaTempId));
      }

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

  const handlePickAndSendDocument = async () => {
    if (!canCurrentUserCompose || !conversationId) return;

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (result.canceled || !result.assets?.length) return;

      const files: ChatUploadFile[] = result.assets.slice(0, CHAT_MAX_UPLOAD_FILES).map((asset, index) => ({
        uri: asset.uri,
        name: asset.name || `document-${Date.now()}-${index}`,
        type: asset.mimeType || 'application/octet-stream',
      }));

      if (files.length === 0) return;

      setIsUploadingMedia(true);
      const uploadResults =
        files.length === 1
          ? [await chatUploadService.uploadSingleFile(files[0])]
          : await chatUploadService.uploadMultipleFiles(files);

      if (!uploadResults?.length) {
        appAlert('Upload thất bại', 'Không nhận được dữ liệu upload từ máy chủ.');
        return;
      }

      const attachments = uploadResults.map((item, index) => ({
        url: item.url,
        fileName: files[index]?.name || item.fileName,
        fileSize: item.fileSize,
        mediaType: item.mediaType || 'RAW',
      }));
      rememberAttachmentFileNames(attachments);

      // Optimistic: add file message to UI immediately
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const optimisticMsg: Message = {
        _id: tempId,
        conversationId,
        content: '',
        senderId: user?._id || '',
        type: 'FILE',
        createdAt: new Date().toISOString(),
        attachments,
        sender: {
          firstName: user?.firstName || '',
          lastName: user?.lastName || '',
          avatar: user?.avatar || '',
        },
      };
      isNearBottomRef.current = true;
      setMessages(prev => [...prev, optimisticMsg]);
      scrollToLatest(false, true);

      const payload = {
        conversationId,
        senderId: user?._id,
        type: 'FILE',
        content: '',
        attachments,
      };

      chatSocket.sendMessage(payload, (res: any) => {
        if (!res?.success) {
          setMessages(prev => prev.filter(m => m._id !== tempId));
          appAlert('Không thể gửi', 'Gửi file thất bại. Vui lòng thử lại.');
        }
      });
    } catch (error: any) {
      console.error('Failed to pick/upload document:', error);
      appAlert('Upload thất bại', error?.message || 'Không thể upload file. Vui lòng thử lại.');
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

  const inferFileNameFromUrl = (url?: string) => {
    if (!url) return '';

    try {
      const withoutQuery = url.split('?')[0];
      const rawSegment = withoutQuery.split('/').pop() || '';
      return decodeURIComponent(rawSegment).trim();
    } catch {
      return '';
    }
  };

  const resolveAttachmentFileName = (attachment: MessageAttachment) => {
    const attachmentUrl = String(attachment?.url || '').trim();
    const explicitName = String(
      attachment?.fileName ||
      (attachment as any)?.name ||
      (attachment as any)?.originalName ||
      '',
    ).trim();

    if (explicitName) {
      if (attachmentUrl) {
        attachmentFileNameCacheRef.current.set(attachmentUrl, explicitName);
      }
      return explicitName;
    }

    const cachedName = attachmentUrl
      ? String(attachmentFileNameCacheRef.current.get(attachmentUrl) || '').trim()
      : '';

    if (cachedName) {
      return cachedName;
    }

    return inferFileNameFromUrl(attachment?.url) || 'File đính kèm';
  };

  const resolveDisplayNameBySender = (
    senderLike: any,
    fallbackSender?: { firstName?: string; lastName?: string }
  ) => {
    const senderId =
      typeof senderLike === 'string'
        ? senderLike
        : String(senderLike?._id || '');

    if (senderId && senderId === String(user?._id || '')) {
      const meName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
      return meName || 'Bạn';
    }

    const participant = conversation?.participants?.find(
      (p: ConversationParticipant) => String(p?.user?._id || '') === senderId
    );

    if (participant?.user) {
      return `${participant.user.firstName || ''} ${participant.user.lastName || ''}`.trim();
    }

    if (fallbackSender) {
      const fallbackName = `${fallbackSender.firstName || ''} ${fallbackSender.lastName || ''}`.trim();
      if (fallbackName) return fallbackName;
    }

    return '';
  };

  const getReplyPreviewText = (replyLike: any) => {
    if (replyLike?.isRecalled) return RECALLED_MESSAGE_CONTENT;
    if (replyLike?.isDeleted) return DELETED_MESSAGE_CONTENT;

    const replyType = String(replyLike?.type || '').toUpperCase();
    const replyContent = String(replyLike?.content || '').trim();

    if (replyType === 'IMAGE') return '📷 Hình ảnh';
    if (replyType === 'VIDEO') return '🎬 Video';
    if (replyType === 'FILE' || replyType === 'RAW') {
      const firstAttachment = Array.isArray(replyLike?.attachments) ? replyLike.attachments[0] : null;
      const fileName = firstAttachment ? resolveAttachmentFileName(firstAttachment) : '';
      return fileName ? `📎 ${fileName}` : '📎 File đính kèm';
    }

    if (replyContent) return replyContent;

    const firstAttachment = Array.isArray(replyLike?.attachments) ? replyLike.attachments[0] : null;
    if (firstAttachment) {
      const fileName = resolveAttachmentFileName(firstAttachment);
      return fileName ? `📎 ${fileName}` : 'Tin nhắn đính kèm';
    }

    return 'Tin nhắn đính kèm';
  };

  const inferMimeTypeFromFileName = (fileName: string) => {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    const mimeByExt: Record<string, string> = {
      pdf: 'application/pdf',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xls: 'application/vnd.ms-excel',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ppt: 'application/vnd.ms-powerpoint',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      txt: 'text/plain',
      csv: 'text/csv',
      zip: 'application/zip',
      rar: 'application/vnd.rar',
      '7z': 'application/x-7z-compressed',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      mp4: 'video/mp4',
      mov: 'video/quicktime',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
    };

    return mimeByExt[ext] || 'application/octet-stream';
  };

  const sanitizeFileName = (fileName: string) => {
    const cleaned = fileName
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();

    return cleaned || `file-${Date.now()}`;
  };

  const handleDownloadAttachment = async (attachment: MessageAttachment) => {
    const sourceUrl = String(attachment?.url || '').trim();
    if (!sourceUrl) {
      appAlert('Không thể tải file', 'Tệp đính kèm không hợp lệ.');
      return;
    }

    const displayName = resolveAttachmentFileName(attachment);
    const safeFileName = sanitizeFileName(displayName);
    const targetDir =
      FileSystemLegacy.cacheDirectory ||
      FileSystemLegacy.documentDirectory ||
      FileSystem.Paths?.cache?.uri ||
      FileSystem.Paths?.document?.uri;

    if (!targetDir) {
      appAlert('Không thể tải file', 'Không truy cập được bộ nhớ tạm của ứng dụng.');
      return;
    }

    const downloadedUri = `${targetDir}${Date.now()}-${safeFileName}`;

    try {
      const result = await FileSystemLegacy.downloadAsync(sourceUrl, downloadedUri);

      if (!result?.uri) {
        throw new Error('Không nhận được dữ liệu file sau khi tải.');
      }

      if (Platform.OS === 'android' && FileSystemLegacy.StorageAccessFramework) {
        const permission = await FileSystemLegacy.StorageAccessFramework.requestDirectoryPermissionsAsync();

        if (permission.granted && permission.directoryUri) {
          const destinationUri = await FileSystemLegacy.StorageAccessFramework.createFileAsync(
            permission.directoryUri,
            safeFileName,
            inferMimeTypeFromFileName(safeFileName),
          );

          const base64Data = await FileSystemLegacy.readAsStringAsync(result.uri, {
            encoding: FileSystemLegacy.EncodingType.Base64,
          });

          await FileSystemLegacy.writeAsStringAsync(destinationUri, base64Data, {
            encoding: FileSystemLegacy.EncodingType.Base64,
          });

          appAlert('Tải thành công', `Đã lưu ${displayName}.`);
          return;
        }
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri, {
          mimeType: inferMimeTypeFromFileName(safeFileName),
          dialogTitle: `Lưu ${displayName}`,
        });
        return;
      }

      appAlert('Tải thành công', `Đã tải ${displayName}.`);
    } catch (error: any) {
      console.error('Failed to download attachment:', error);
      appAlert('Tải thất bại', error?.message || 'Không thể tải tệp này.');
    }
  };

  const formatCallDurationLabel = (durationSeconds?: number) => {
    const totalSeconds = Math.max(0, Number(durationSeconds || 0));
    if (!totalSeconds) return '';

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  };

  const getFileIconConfig = (fileName: string) => {
    const extension = fileName?.includes('.')
      ? (fileName.split('.').pop() || '').toLowerCase().trim()
      : '';

    const extensionLabel = extension ? extension.toUpperCase() : 'FILE';

    if (['doc', 'docx'].includes(extension)) {
      return { iconName: 'file-word-box', color: '#2b579a', extensionLabel };
    }

    if (['xls', 'xlsx', 'csv'].includes(extension)) {
      return { iconName: 'file-excel-box', color: '#217346', extensionLabel };
    }

    if (['ppt', 'pptx'].includes(extension)) {
      return { iconName: 'file-powerpoint-box', color: '#d24726', extensionLabel };
    }

    if (extension === 'pdf') {
      return { iconName: 'file-pdf-box', color: '#e41e3f', extensionLabel };
    }

    if (['zip', 'rar', '7z'].includes(extension)) {
      return { iconName: 'folder-zip-outline', color: '#f0ad4e', extensionLabel };
    }

    if (extension === 'env') {
      return { iconName: 'file-code-outline', color: '#4b5563', extensionLabel };
    }

    if (extension === 'sql') {
      return { iconName: 'database-outline', color: '#f59e0b', extensionLabel };
    }

    if (['txt', 'md', 'log'].includes(extension)) {
      return { iconName: 'file-document-outline', color: '#0891b2', extensionLabel };
    }

    if (['json', 'yml', 'yaml'].includes(extension)) {
      return { iconName: 'file-code-outline', color: '#0f766e', extensionLabel };
    }

    return { iconName: 'file-outline', color: '#6b7280', extensionLabel };
  };

  const getCallLogSummary = (message: Message, isMe: boolean) => {
    const callType = String(message.callData?.callType || '').toLowerCase() === 'audio' ? 'audio' : 'video';
    const callTypeText = callType === 'audio' ? 'Cuộc gọi thoại' : 'Cuộc gọi video';
    const callStatus = String(message.callData?.callStatus || '').toUpperCase();
    const durationLabel = formatCallDurationLabel(message.callData?.callDuration);
    const subtitleIcon = callType === 'audio' ? 'call-outline' as const : 'videocam-outline' as const;

    if (callStatus === 'ONGOING') {
      return {
        callType,
        title: 'Cuộc gọi đang diễn ra',
        subtitle: callTypeText,
        titleColor: '#1d4ed8',
        subtitleIcon,
        actionLabel: 'THAM GIA',
      };
    }

    if (callStatus === 'MISSED') {
      return {
        callType,
        title: isMe ? 'Cuộc gọi đi' : 'Bạn bị nhỡ',
        subtitle: callTypeText,
        titleColor: isMe ? '#000000' : '#e11d48',
        subtitleIcon,
        actionLabel: 'GỌI LẠI',
      };
    }

    if (callStatus === 'CANCELLED') {
      return {
        callType,
        title: isMe ? 'Bạn đã hủy cuộc gọi' : 'Người gọi đã hủy',
        subtitle: callTypeText,
        titleColor: '#000000',
        subtitleIcon,
        actionLabel: 'GỌI LẠI',
      };
    }

    if (callStatus === 'REJECTED') {
      return {
        callType,
        title: isMe ? 'Người nhận từ chối' : 'Bạn đã từ chối',
        subtitle: callTypeText,
        titleColor: isMe ? '#000000' : '#e11d48',
        subtitleIcon,
        actionLabel: 'GỌI LẠI',
      };
    }

    return {
      callType,
      title: 'Cuộc gọi đã kết thúc',
      subtitle: durationLabel ? `${callTypeText} • ${durationLabel}` : callTypeText,
      titleColor: '#000000',
      subtitleIcon,
      actionLabel: 'GỌI LẠI',
    };
  };

  const canCreatePoll = Boolean(
    isGroupConversation && (
      isCurrentUserAdmin ||
      conversation?.settings?.allowMembersToCreatePoll !== false
    )
  );

  const resetPollComposer = () => {
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollAllowMultiple(false);
  };

  const closePollComposer = () => {
    if (isCreatingPoll) return;
    setPollModalVisible(false);
    resetPollComposer();
  };

  const updatePollOptionAt = (index: number, value: string) => {
    setPollOptions((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const addPollOptionInput = () => {
    setPollOptions((prev) => {
      if (prev.length >= 10) return prev;
      return [...prev, ''];
    });
  };

  const removePollOptionInput = (index: number) => {
    setPollOptions((prev) => {
      if (prev.length <= 2) return prev;
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleCreatePoll = () => {
    if (!conversationId) {
      appAlert('Không thể tạo bình chọn', 'Thiếu thông tin cuộc trò chuyện.');
      return;
    }

    const trimmedQuestion = pollQuestion.trim();
    const trimmedOptions = pollOptions.map((option) => option.trim()).filter(Boolean);

    if (!trimmedQuestion) {
      appAlert('Thiếu câu hỏi', 'Vui lòng nhập câu hỏi bình chọn.');
      return;
    }

    if (trimmedOptions.length < 2) {
      appAlert('Thiếu lựa chọn', 'Bình chọn cần ít nhất 2 lựa chọn.');
      return;
    }

    setIsCreatingPoll(true);
    chatSocket.createPoll(
      {
        conversationId: String(conversationId),
        question: trimmedQuestion,
        options: trimmedOptions,
        allowMultiple: pollAllowMultiple,
      },
      (res: any) => {
        setIsCreatingPoll(false);

        if (!res?.success) {
          appAlert('Không thể tạo bình chọn', res?.error || 'Không thể tạo bình chọn.');
          return;
        }

        if (res?.message?._id) {
          setMessages((prev) => {
            const normalized = normalizeIncomingMessage(res.message, prev);
            const exists = prev.some((message) => String(message._id || '') === String(normalized._id || ''));
            if (exists) return prev;
            return [...prev, normalized];
          });
          scrollToLatest(false, true);
        }

        setPollModalVisible(false);
        resetPollComposer();
      }
    );
  };

  const handleVotePoll = (pollMessage: Message, optionId: string) => {
    if (!conversationId) return;

    chatSocket.votePoll(
      {
        messageId: String(pollMessage._id || ''),
        optionId,
        conversationId: String(conversationId),
      },
      (res: any) => {
        if (!res?.success) {
          appAlert('Không thể bình chọn', res?.error || 'Không thể bình chọn.');
          return;
        }

        if (res?.message?._id) {
          setMessages((prev) =>
            prev.map((message) =>
              String(message._id || '') === String(res.message._id || '')
                ? normalizeIncomingMessage(res.message, prev)
                : message
            )
          );
        }
      }
    );
  };

  const isSameDay = (d1: string | Date, d2: string | Date) => {
    const date1 = new Date(d1);
    const date2 = new Date(d2);
    return (
      date1.getFullYear() === date2.getFullYear() &&
      date1.getMonth() === date2.getMonth() &&
      date1.getDate() === date2.getDate()
    );
  };

  const renderDateSeparator = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    let display = "";

    if (isSameDay(date, now)) {
      display = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')} Hôm nay`;
    } else {
      display = `${date.getDate()} Thg ${date.getMonth() + 1}, ${date.getFullYear()}`;
    }

    return (
      <View style={styles.dateSeparatorWrapper}>
        <View style={styles.dateSeparatorPill}>
          <Text style={styles.dateSeparatorText}>{display}</Text>
        </View>
      </View>
    );
  };

  const renderMessageItem = ({ item, index }: { item: Message; index: number }) => {
    const prevMessage = index > 0 ? messages[index - 1] : null;
    const showDate = !prevMessage || !isSameDay(item.createdAt, prevMessage.createdAt);

    return (
      <View key={item._id}>
        {showDate && renderDateSeparator(item.createdAt)}
        {renderOriginalMessageItem({ item, index })}
      </View>
    );
  };

  const renderOriginalMessageItem = ({ item }: { item: Message; index?: number }) => {
    if (item.type === 'SYSTEM') {
      if (isSystemDateMarker(item.content)) {
        return null; // Dates are handled by renderDateSeparator in the wrapper
      }

      const contentDisplay = parseSystemMessage(item.content, conversation?.participants || [], user?._id);

      return (
        <View style={styles.systemMessageWrapper}>
          <View style={styles.systemMessagePill}>
            <Text style={styles.systemMessageText}>{contentDisplay}</Text>
          </View>
        </View>
      );
    }

    const isMe = resolveSenderId(item.senderId) === user?._id;
    const isSelectedSearchHit =
      isMessageSearchMode &&
      Boolean(selectedSearchMessageId) &&
      selectedSearchMessageId === String(item._id || '');
    const attachments = Array.isArray(item.attachments) ? item.attachments : [];
    const messageType = String(item.type || '').toUpperCase();

    if (messageType === 'CALL') {
      const senderId = resolveSenderId(item.senderId);
      const senderProfile = conversation?.participants?.find(
        (participant: any) => String(participant?.user?._id || '') === senderId
      )?.user;
      const senderAvatar = !isMe ? (item.sender?.avatar || senderProfile?.avatar || null) : null;
      const senderInitial = (
        senderProfile?.firstName ||
        item.sender?.firstName ||
        'U'
      )
        .toString()
        .charAt(0)
        .toUpperCase();
      const senderName = !isMe
        ? (
          item.sender
            ? `${item.sender.firstName || ''} ${item.sender.lastName || ''}`.trim()
            : `${senderProfile?.firstName || ''} ${senderProfile?.lastName || ''}`.trim()
        )
        : '';
      const callSummary = getCallLogSummary(item, isMe);
      const callCardPalette = isMe
        ? {
          backgroundColor: '#d9f0ff',
          borderColor: '#c4dff4',
          subtitleColor: '#334155',
          subtitleIconColor: '#64748b',
          actionColor: '#1d8ff0',
          actionDividerColor: '#c4dff4',
        }
        : {
          backgroundColor: isDark ? '#262b33' : '#ffffff',
          borderColor: isDark ? '#3f4752' : '#e5e7eb',
          subtitleColor: isDark ? '#d1d5db' : '#334155',
          subtitleIconColor: isDark ? '#9ca3af' : '#6b7280',
          actionColor: '#1d8ff0',
          actionDividerColor: isDark ? '#3f4752' : '#e5e7eb',
        };

      return (
        <View style={[
          styles.messageRow,
          isMe ? styles.messageRowMe : styles.messageRowOther,
        ]}>
          {!isMe && (
            senderAvatar ? (
              <Image source={{ uri: senderAvatar }} style={styles.messageAvatar} />
            ) : (
              <View style={[styles.messageAvatar, styles.messageAvatarInitials]}>
                <Text style={styles.messageAvatarInitialsText}>{senderInitial}</Text>
              </View>
            )
          )}

          <View
            style={[
              styles.messageContainer,
              isMe ? styles.userMessageContainer : styles.otherMessageContainer,
            ]}
          >
            {!isMe && isGroupConversation && senderName ? (
              <Text style={[styles.senderNameText, { color: isDark ? '#aaa' : '#666' }]}>{senderName}</Text>
            ) : null}

            <View
              style={[
                styles.callLogCard,
                {
                  backgroundColor: callCardPalette.backgroundColor,
                  borderColor: callCardPalette.borderColor,
                },
              ]}
            >
              <View style={styles.callLogBody}>
                <Text style={[styles.callLogTitle, { color: callSummary.titleColor }]}>{callSummary.title}</Text>

                <View style={styles.callLogSubtitleRow}>
                  <Ionicons name={callSummary.subtitleIcon} size={15} color={callCardPalette.subtitleIconColor} />
                  <Text style={[styles.callLogSubtitle, { color: callCardPalette.subtitleColor }]}>
                    {callSummary.subtitle}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.callLogActionButton,
                  {
                    borderTopColor: callCardPalette.actionDividerColor,
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => {
                  const callType = callSummary.callType === 'audio' ? 'audio' : 'video';
                  void handleCallLogAction(callType);
                }}
              >
                <Text style={[styles.callLogActionText, { color: callCardPalette.actionColor }]}>{callSummary.actionLabel || 'GỌI LẠI'}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.messageMetaRow}>
              <Text style={[styles.messageTime, { color: isDark ? '#999' : '#666' }]}>
                {formatMessageTime(item.createdAt)}
              </Text>
            </View>
          </View>

        </View>
      );
    }

    const normalizeAttachmentType = (attachment: MessageAttachment) =>
      String(attachment?.mediaType || '').toUpperCase();
    const getAttachmentKindByName = (attachment: MessageAttachment) => {
      const lowerFileName = resolveAttachmentFileName(attachment).toLowerCase();
      const isImageByName = /\.(png|jpe?g|gif|webp|bmp|heic|heif|svg)$/.test(lowerFileName);
      const isVideoByName = /\.(mp4|mov|avi|mkv|webm|m4v|3gp)$/.test(lowerFileName);

      if (isImageByName) return 'IMAGE';
      if (isVideoByName) return 'VIDEO';
      return 'FILE';
    };

    const imageAttachments = attachments.filter((att) => {
      if (messageType === 'FILE') {
        return false;
      }

      if (messageType !== 'IMAGE' && messageType !== 'VIDEO' && getAttachmentKindByName(att) === 'FILE') {
        return false;
      }

      const mediaType = normalizeAttachmentType(att);
      return mediaType === 'IMAGE' || (!mediaType && messageType === 'IMAGE');
    });

    const videoAttachments = attachments.filter((att) => {
      if (messageType === 'FILE') {
        return false;
      }

      if (messageType !== 'IMAGE' && messageType !== 'VIDEO' && getAttachmentKindByName(att) === 'FILE') {
        return false;
      }

      const mediaType = normalizeAttachmentType(att);
      return mediaType === 'VIDEO' || (!mediaType && messageType === 'VIDEO');
    });

    const fileAttachments = attachments.filter((att) => {
      if (messageType === 'FILE') {
        return true;
      }

      if (messageType !== 'IMAGE' && messageType !== 'VIDEO' && getAttachmentKindByName(att) === 'FILE') {
        return true;
      }

      const mediaType = normalizeAttachmentType(att);
      if (mediaType === 'IMAGE' || mediaType === 'VIDEO') {
        return false;
      }

      if (!mediaType) {
        if (messageType === 'IMAGE' || messageType === 'VIDEO') {
          return false;
        }

        const lowerFileName = resolveAttachmentFileName(att).toLowerCase();
        const isImageByName = /\.(png|jpe?g|gif|webp|bmp|heic|heif|svg)$/.test(lowerFileName);
        const isVideoByName = /\.(mp4|mov|avi|mkv|webm|m4v|3gp)$/.test(lowerFileName);
        return !isImageByName && !isVideoByName;
      }

      return mediaType === 'RAW' || mediaType === 'FILE' || mediaType === 'DOCUMENT' || mediaType === 'DOC';
    });
    const rawTextContent = (item.content || '').trim();
    // Hide fallback labels when actual media attachments exist
    const MEDIA_FALLBACK_LABELS = ['📷 Hình ảnh', '🎬 Video', '📎 File', '📎 File đính kèm', 'Hình ảnh', 'Video'];
    const textContent = (imageAttachments.length > 0 || videoAttachments.length > 0) && MEDIA_FALLBACK_LABELS.includes(rawTextContent)
      ? ''
      : rawTextContent;
    const imageUrls = imageAttachments.map((attachment) => attachment.url).filter(Boolean);

    // Detect AI bot messages
    const isAiBot = (() => {
      const si = (item as any).senderInfo;
      if (si?.username === 'ai_assistant' || si?.role === 'BOT') return true;
      if (item.sender?.username === 'ai_assistant' || item.sender?.role === 'BOT') return true;
      if (item.sender?.firstName === 'Social Chat' && item.sender?.lastName === 'AI') return true;
      const senderId = resolveSenderId(item.senderId);
      const participant = conversation?.participants?.find((p: ConversationParticipant) => String(p?.user?._id || '') === senderId);
      if (participant?.user?.username === 'ai_assistant' || participant?.user?.role === 'BOT') return true;
      return false;
    })();

    // Detect admin/creator messages for markAdminMessages badge
    const isMessageFromAdmin = (() => {
      if (!isGroupConversation || !conversation?.settings?.markAdminMessages) return false;
      const senderId = resolveSenderId(item.senderId);
      const senderIsCreator = senderId === String(conversation?.creator && typeof conversation.creator === 'object' ? conversation.creator._id : conversation?.creator || '');
      if (senderIsCreator) return true;
      const participant = conversation?.participants?.find((p: ConversationParticipant) => String(p?.user?._id || '') === senderId);
      return Boolean(participant?.isAdmin);
    })();

    const emotions = item.emotions || [];

    // Group emotions by type for display
    const emotionGroups = emotions.reduce<Record<string, number>>((acc, e) => {
      acc[e.emotionType] = (acc[e.emotionType] || 0) + 1;
      return acc;
    }, {});

    const handleOpenMediaLink = async (url: string) => {
      if (!url) return;

      try {
        await Linking.openURL(url);
      } catch {
        appAlert('Không thể mở media', 'Không thể mở tệp media này.');
      }
    };

    // Resolve replyTo sender name
    const getReplyToSenderName = () => {
      if (!item.replyTo) return '';
      return resolveDisplayNameBySender(item.replyTo.senderId, item.replyTo.sender);
    };

    // Resolve sender avatar for received messages
    const getSenderAvatar = (): string | null => {
      if (isMe) return '';
      // Check item.sender first (populated by backend)
      if (item.sender?.avatar) return item.sender.avatar;
      // Try from conversation participants
      const senderId = resolveSenderId(item.senderId);
      const participant = conversation?.participants?.find((p: ConversationParticipant) => String(p?.user?._id || '') === senderId);
      if (participant?.user?.avatar) return participant.user.avatar;
      // No avatar - return null to render initials
      return null;
    };

    const getSenderInitial = () => {
      const senderId = resolveSenderId(item.senderId);
      const participant = conversation?.participants?.find((p: ConversationParticipant) => String(p?.user?._id || '') === senderId);
      const firstName = participant?.user?.firstName || item.sender?.firstName || '';
      return (firstName || 'U').charAt(0).toUpperCase();
    };

    const getSenderName = () => {
      if (isMe) return '';
      if (item.sender) return `${item.sender.firstName || ''} ${item.sender.lastName || ''}`.trim();
      const senderId = resolveSenderId(item.senderId);
      const participant = conversation?.participants?.find((p: ConversationParticipant) => String(p?.user?._id || '') === senderId);
      if (participant?.user) return `${participant.user.firstName || ''} ${participant.user.lastName || ''}`.trim();
      return '';
    };

    const senderAvatar = getSenderAvatar();
    const senderName = getSenderName();

    if (messageType === 'POLL') {
      const pollData = item.pollData;

      if (!pollData) {
        return (
          <View style={[
            styles.messageRow,
            isMe ? styles.messageRowMe : styles.messageRowOther,
          ]}>
            {!isMe && (
              senderAvatar ? (
                <Image source={{ uri: senderAvatar }} style={styles.messageAvatar} />
              ) : (
                <View style={[styles.messageAvatar, styles.messageAvatarInitials]}>
                  <Text style={styles.messageAvatarInitialsText}>{getSenderInitial()}</Text>
                </View>
              )
            )}

            <View style={[
              styles.messageContainer,
              isMe ? styles.userMessageContainer : styles.otherMessageContainer,
            ]}>
              {!isMe && isGroupConversation && senderName ? (
                <Text style={[styles.senderNameText, { color: isDark ? '#aaa' : '#666' }]}>{senderName}</Text>
              ) : null}

              <View style={[
                styles.pollCard,
                {
                  backgroundColor: isDark ? '#202327' : '#fff',
                  borderColor: isDark ? '#3a3f45' : '#d9e5f7',
                },
              ]}>
                <Text style={[styles.pollHeaderLabel, { color: '#0a66ff' }]}>BÌNH CHỌN</Text>
                <Text style={[styles.pollQuestion, { color: isDark ? '#f4f4f5' : '#111827' }]}>
                  Đang tải bình chọn...
                </Text>
              </View>
            </View>
          </View>
        );
      }

      const totalVotes = pollData.options.reduce((sum, option) => sum + (option.voters?.length || 0), 0);
      const loggedInUserId = String(user?._id || '');
      const isClosed = Boolean(
        pollData.closedAt && new Date(String(pollData.closedAt)).getTime() < Date.now()
      );

      return (
        <View style={[
          styles.messageRow,
          isMe ? styles.messageRowMe : styles.messageRowOther,
        ]}>
          {!isMe && (
            senderAvatar ? (
              <Image source={{ uri: senderAvatar }} style={styles.messageAvatar} />
            ) : (
              <View style={[styles.messageAvatar, styles.messageAvatarInitials]}>
                <Text style={styles.messageAvatarInitialsText}>{getSenderInitial()}</Text>
              </View>
            )
          )}

          <View style={[
            styles.messageContainer,
            isMe ? styles.userMessageContainer : styles.otherMessageContainer,
          ]}>
            {!isMe && isGroupConversation && senderName ? (
              <Text style={[styles.senderNameText, { color: isDark ? '#aaa' : '#666' }]}>{senderName}</Text>
            ) : null}

            <View style={[
              styles.pollCard,
              {
                backgroundColor: isDark ? '#202327' : '#fff',
                borderColor: isDark ? '#3a3f45' : '#d9e5f7',
              },
            ]}>
              <View style={styles.pollTitleRow}>
                <Ionicons name="bar-chart-outline" size={16} color="#0a66ff" />
                <Text style={styles.pollHeaderLabel}>BÌNH CHỌN</Text>
                {isClosed ? (
                  <View style={styles.pollClosedBadge}>
                    <Ionicons name="lock-closed-outline" size={10} color="#ef4444" />
                    <Text style={styles.pollClosedText}>Đã đóng</Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.pollQuestion, { color: isDark ? '#f4f4f5' : '#111827' }]}>
                {pollData.question || item.content || 'Bình chọn'}
              </Text>

              {pollData.allowMultiple ? (
                <Text style={[styles.pollHint, { color: isDark ? '#a1a1aa' : '#64748b' }]}>Có thể chọn nhiều đáp án</Text>
              ) : null}

              <View style={styles.pollOptionsWrap}>
                {pollData.options.map((option) => {
                  const voters = Array.isArray(option.voters) ? option.voters : [];
                  const voteCount = voters.length;
                  const percentage = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
                  const hasVoted = voters.some((voterId) => String(voterId) === loggedInUserId);

                  return (
                    <TouchableOpacity
                      key={option.id}
                      activeOpacity={isClosed ? 1 : 0.8}
                      disabled={isClosed}
                      onPress={() => handleVotePoll(item, option.id)}
                      style={[
                        styles.pollOption,
                        {
                          borderColor: hasVoted ? '#0a66ff' : (isDark ? '#434a54' : '#dbe4ef'),
                          backgroundColor: hasVoted
                            ? (isDark ? 'rgba(10,102,255,0.2)' : 'rgba(10,102,255,0.1)')
                            : (isDark ? '#292d32' : '#f8fafc'),
                          opacity: isClosed && !hasVoted ? 0.8 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.pollOptionProgress,
                          {
                            width: `${percentage}%`,
                            backgroundColor: hasVoted
                              ? (isDark ? 'rgba(59,130,246,0.26)' : 'rgba(59,130,246,0.16)')
                              : (isDark ? 'rgba(148,163,184,0.16)' : 'rgba(148,163,184,0.14)'),
                          },
                        ]}
                      />
                      <View style={styles.pollOptionContent}>
                        <View style={styles.pollOptionLabelWrap}>
                          {hasVoted ? <Ionicons name="checkmark-circle" size={14} color="#0a66ff" /> : null}
                          <Text style={[styles.pollOptionText, { color: isDark ? '#f4f4f5' : '#111827' }]} numberOfLines={2}>
                            {option.text}
                          </Text>
                        </View>
                        <Text style={[styles.pollOptionMeta, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                          {voteCount > 0 ? `${voteCount} • ${percentage}%` : ''}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.pollSummary, { color: isDark ? '#a1a1aa' : '#64748b' }]}>
                {totalVotes} lượt bình chọn
              </Text>
            </View>

            <View style={styles.messageMetaRow}>
              <Text style={[styles.messageTime, { color: isDark ? '#999' : '#666' }]}>
                {new Date(item.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          </View>
        </View>
      );
    }

    const hasReplyPreview = Boolean(item.replyTo);
    const bubblePalette = hasReplyPreview
      ? (isMe
        ? {
          backgroundColor: '#dbeafe',
          borderColor: '#bfdbfe',
          textColor: '#0f172a',
          replyLabelColor: '#0369a1',
          replyTextColor: '#475569',
          dividerColor: '#bfdbfe',
        }
        : {
          backgroundColor: isDark ? '#2f2f2f' : '#ffffff',
          borderColor: isDark ? '#3f3f46' : '#e5e7eb',
          textColor: isDark ? '#f3f4f6' : '#111827',
          replyLabelColor: '#0284c7',
          replyTextColor: isDark ? '#cbd5e1' : '#6b7280',
          dividerColor: isDark ? '#52525b' : '#e2e8f0',
        })
      : isAiBot
        ? {
          backgroundColor: isDark ? '#1a2332' : '#ffffff',
          borderColor: 'rgba(0, 104, 255, 0.3)',
          textColor: isDark ? '#f3f4f6' : '#081c36',
          replyLabelColor: '#0284c7',
          replyTextColor: isDark ? '#cbd5e1' : '#6b7280',
          dividerColor: isDark ? '#52525b' : '#e2e8f0',
        }
        : {
          backgroundColor: isMe ? '#0084ff' : isDark ? '#333' : '#f0f0f0',
          borderColor: 'transparent',
          textColor: isMe ? '#fff' : isDark ? '#fff' : '#000',
          replyLabelColor: isMe ? 'rgba(255,255,255,0.8)' : '#0084ff',
          replyTextColor: isMe ? 'rgba(255,255,255,0.7)' : isDark ? '#aaa' : '#666',
          dividerColor: 'transparent',
        };

    return (
      <View style={[
        styles.messageRow,
        isMe ? styles.messageRowMe : styles.messageRowOther,
      ]}>
        {/* Avatar for received messages */}
        {!isMe && (
          <View>
            {isAiBot ? (
              <View style={[styles.messageAvatar, { backgroundColor: '#10b981', alignItems: 'center', justifyContent: 'center' }]}>
                <Ionicons name="hardware-chip-outline" size={18} color="#fff" />
              </View>
            ) : senderAvatar ? (
              <Image
                source={{ uri: senderAvatar }}
                style={styles.messageAvatar}
              />
            ) : (
              <View style={[styles.messageAvatar, styles.messageAvatarInitials]}>
                <Text style={styles.messageAvatarInitialsText}>{getSenderInitial()}</Text>
              </View>
            )}
            {isMessageFromAdmin && (
              <View style={styles.adminBadge}>
                <Ionicons name="key" size={8} color="#facc15" />
              </View>
            )}
          </View>
        )}
        <TouchableOpacity
          activeOpacity={1}
          delayLongPress={260}
          onLongPress={() => openMessageAction(item)}
          style={[
            styles.messageContainer,
            isMe ? styles.userMessageContainer : styles.otherMessageContainer,
          ]}
        >
          {/* AI bot label */}
          {!isMe && isAiBot && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 }}>
              <Ionicons name="hardware-chip-outline" size={11} color="#0068ff" />
              <Text style={{ fontSize: 10, fontWeight: '700', color: '#0068ff' }}>Social Chat AI</Text>
            </View>
          )}
          {/* AI command indicator for /ai messages */}
          {isMe && textContent.toLowerCase().startsWith('/ai') && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 }}>
              <Ionicons name="flash" size={11} color="rgba(255,255,255,0.75)" />
              <Text style={{ fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.75)' }}>Chatbot</Text>
            </View>
          )}
          {/* Sender name for group chats */}
          {!isMe && !isAiBot && isGroupConversation && senderName ? (
            <Text style={[styles.senderNameText, { color: isDark ? '#aaa' : '#666' }]}>{senderName}</Text>
          ) : null}

          {/* Forwarded indicator */}
          {item.isForwarded && (
            <View style={styles.forwardedIndicator}>
              <Ionicons name="arrow-redo" size={12} color={isMe ? 'rgba(255,255,255,0.7)' : (isDark ? '#aaa' : '#888')} />
              <Text style={[styles.forwardedText, { color: isMe ? 'rgba(255,255,255,0.7)' : (isDark ? '#aaa' : '#888') }]}>
                {(() => {
                  const origSender = item.originalSenderId;
                  if (!origSender) return 'Tin nhắn chuyển tiếp';
                  if (typeof origSender === 'object' && origSender.firstName) {
                    return `Chuyển tiếp từ ${origSender.firstName} ${origSender.lastName || ''}`.trim();
                  }
                  const origId = typeof origSender === 'string' ? origSender : origSender._id;
                  const origParticipant = conversation?.participants?.find((p: ConversationParticipant) => String(p?.user?._id || '') === String(origId));
                  if (origParticipant?.user) {
                    return `Chuyển tiếp từ ${origParticipant.user.firstName || ''} ${origParticipant.user.lastName || ''}`.trim();
                  }
                  return 'Tin nhắn chuyển tiếp';
                })()}
              </Text>
            </View>
          )}

          {messageType === 'SHARE_GROUP' ? (
            (() => {
              const { groupName, inviteText, shortId, primaryLink, fallbackLink } = parseShareGroupMessage(textContent || '');

              const openGroupInvite = () => {
                if (shortId) {
                  router.push(buildGroupInviteRoute(shortId) as any);
                  return;
                }

                const url = primaryLink || fallbackLink || '';
                if (!url) {
                  appAlert('Không thể mở link', 'Link mời nhóm không hợp lệ.');
                  return;
                }

                Linking.openURL(url).catch(() => {
                  appAlert('Không thể mở link', 'Không thể mở link mời nhóm.');
                });
              };

              return (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={openGroupInvite}
                  onLongPress={() => openMessageAction(item)}
                  delayLongPress={260}
                  style={styles.shareGroupCard}
                >
                  <View style={styles.shareGroupHeader}>
                    <View style={styles.shareGroupIconWrap}>
                      <Ionicons name="people" size={24} color="#fff" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.shareGroupName} numberOfLines={2}>{groupName}</Text>
                      <Text style={styles.shareGroupInvite} numberOfLines={1}>{inviteText}</Text>
                    </View>
                  </View>
                  {(shortId || primaryLink || fallbackLink) ? (
                    <View style={styles.shareGroupFooter}>
                      <Text style={styles.shareGroupLink}>Tham gia nhóm</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })()
          ) : messageType === 'POST' ? (
            (() => {
              const post = typeof item.postId === 'object' ? item.postId as any : null;
              const postId = String(post?._id || item.postId || '');
              const author = post?.userId;
              const authorName = `${author?.firstName || ''} ${author?.lastName || ''}`.trim() || author?.username || 'Người dùng';
              const rawMedia = Array.isArray(post?.media) ? post.media[0] : undefined;
              const mediaUri = typeof rawMedia === 'string' ? rawMedia : rawMedia?.url || rawMedia?.secure_url;
              const postText = String(post?.content || item.content || 'Bài viết được chia sẻ')
                .replace(/<[^>]*>/g, '')
                .trim() || 'Bài viết được chia sẻ';

              const openPost = () => {
                if (!postId) return;
                router.push({ pathname: '/(tabs)/feed/[postId]', params: { postId } } as any);
              };

              return (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={openPost}
                  onLongPress={() => openMessageAction(item)}
                  delayLongPress={260}
                  style={[styles.sharedPostCard, { backgroundColor: isDark ? '#1f1f1f' : '#fff', borderColor: isDark ? '#333' : '#e4e6eb' }]}
                >
                  {mediaUri ? (
                    <Image source={{ uri: mediaUri }} style={styles.sharedPostMedia} resizeMode="cover" />
                  ) : (
                    <View style={[styles.sharedPostMediaPlaceholder, { backgroundColor: isDark ? '#27272a' : '#f0f2f5' }]}>
                      <Ionicons name="newspaper-outline" size={34} color="#0084ff" />
                    </View>
                  )}
                  <View style={styles.sharedPostBody}>
                    <View style={styles.sharedPostAuthorRow}>
                      <Image
                        source={{ uri: author?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(authorName)}&background=random` }}
                        style={styles.sharedPostAvatar}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.sharedPostAuthor, { color: isDark ? '#fff' : '#111' }]} numberOfLines={1}>{authorName}</Text>
                        <Text style={[styles.sharedPostMeta, { color: isDark ? '#aaa' : '#666' }]}>Bài viết được chia sẻ</Text>
                      </View>
                    </View>
                    <Text style={[styles.sharedPostText, { color: isDark ? '#f5f5f5' : '#111827' }]} numberOfLines={3}>{postText}</Text>
                    <Text style={[styles.sharedPostStats, { color: isDark ? '#aaa' : '#6b7280' }]}>{post?.totalReacts || 0} cảm xúc · {post?.totalComments || 0} bình luận</Text>
                  </View>
                </TouchableOpacity>
              );
            })()
          ) : (item.replyTo || !!textContent) && (
            <View
              style={[
                styles.messageBubble,
                hasReplyPreview && styles.messageBubbleWithReply,
                {
                  backgroundColor: bubblePalette.backgroundColor,
                  borderColor: bubblePalette.borderColor,
                  ...(isAiBot && !hasReplyPreview ? { borderWidth: 1 } : {}),
                },
              ]}
            >
              {item.replyTo && (
                <TouchableOpacity
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel="Nhảy tới tin nhắn được trả lời"
                  style={[
                    styles.replyPreview,
                    styles.replyPreviewEmbedded,
                    { borderBottomColor: bubblePalette.dividerColor },
                  ]}
                  onPress={() => { void jumpToReplyMessage(item.replyTo); }}
                  activeOpacity={0.75}
                >
                  <View style={styles.replyPreviewAccent} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.replyPreviewLabel, { color: bubblePalette.replyLabelColor }]}
                      numberOfLines={1}
                    >
                      {getReplyToSenderName() || 'Tin nhắn đã trả lời'}
                    </Text>
                    <Text
                      style={[styles.replyPreviewText, { color: bubblePalette.replyTextColor }]}
                      numberOfLines={2}
                      ellipsizeMode="tail"
                    >
                      {getReplyPreviewText(item.replyTo)}
                    </Text>
                  </View>
                </TouchableOpacity>
              )}

              {!!textContent && (
                isAiBot && containsHtml(textContent) ? (
                  <View style={{ paddingHorizontal: 12, paddingVertical: 2 }}>
                    {renderHtmlContent(textContent, bubblePalette.textColor)}
                  </View>
                ) : (
                  <Text
                    style={[
                      styles.messageText,
                      item.isRecalled && styles.recalledMessageText,
                      { color: bubblePalette.textColor },
                    ]}
                  >
                    {renderMessageTextWithSearch(textContent, bubblePalette.textColor, isSelectedSearchHit)}
                  </Text>
                )
              )}
            </View>
          )}

          {imageAttachments.length > 0 && (
            <View
              style={[
                styles.mediaListContainer,
                styles.imageGalleryWrap,
                {
                  backgroundColor: isMe
                    ? 'rgba(255,255,255,0.14)'
                    : (isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc'),
                  borderColor: isMe
                    ? 'rgba(255,255,255,0.24)'
                    : (isDark ? 'rgba(148,163,184,0.26)' : '#dbe4ef'),
                },
              ]}
            >
              <View
                style={[
                  styles.imageGalleryGrid,
                  imageAttachments.length === 1
                    ? styles.imageGalleryGridSingle
                    : styles.imageGalleryGridMulti,
                ]}
              >
                {imageAttachments.slice(0, 4).map((attachment, index) => {
                  const isSingleImage = imageAttachments.length === 1;
                  const isThreeImageWideTile = imageAttachments.length === 3 && index === 2;
                  const remainingCount = imageAttachments.length - 4;
                  const showMoreOverlay = index === 3 && remainingCount > 0;

                  return (
                    <TouchableOpacity
                      key={`${item._id}-image-${index}`}
                      activeOpacity={0.9}
                      onPress={() => openImageViewer(imageUrls, index)}
                      onLongPress={() => openMessageAction(item)}
                      delayLongPress={260}
                      style={[
                        styles.imageGalleryTile,
                        isSingleImage ? styles.imageGalleryTileSingle : styles.imageGalleryTileMulti,
                        isThreeImageWideTile && styles.imageGalleryTileWide,
                      ]}
                    >
                      <Image
                        source={{ uri: attachment.url }}
                        style={styles.imageGalleryImage}
                        resizeMode="cover"
                      />

                      {showMoreOverlay ? (
                        <View style={styles.imageGalleryMoreOverlay}>
                          <Text style={styles.imageGalleryMoreText}>+{remainingCount}</Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {videoAttachments.length > 0 && (
            <View style={styles.mediaListContainer}>
              {videoAttachments.map((attachment, index) => (
                <TouchableOpacity
                  key={`${item._id}-video-${index}`}
                  style={styles.videoCard}
                  activeOpacity={0.85}
                  onPress={() => {
                    if (attachment.url) setVideoPlayerUrl(attachment.url);
                  }}
                  onLongPress={() => openMessageAction(item)}
                  delayLongPress={260}
                >
                  <View style={styles.videoThumbnailWrap}>
                    <View style={styles.videoThumbnailPlaceholder}>
                      <Ionicons name="videocam" size={32} color="#fff" />
                    </View>
                    <View style={styles.videoPlayOverlay}>
                      <View style={styles.videoPlayButton}>
                        <Ionicons name="play" size={28} color="#fff" />
                      </View>
                    </View>
                  </View>
                  <View style={[styles.videoInfoBar, { backgroundColor: isMe ? 'rgba(255,255,255,0.15)' : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)') }]}>
                    <Ionicons name="videocam-outline" size={14} color={isMe ? '#fff' : '#0084ff'} />
                    <Text
                      style={[
                        styles.videoInfoText,
                        { color: isMe ? 'rgba(255,255,255,0.9)' : (isDark ? '#ccc' : '#444') },
                      ]}
                      numberOfLines={1}
                    >
                      {attachment.fileName || 'Video'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {fileAttachments.length > 0 && (
            <View style={styles.mediaListContainer}>
              {fileAttachments.map((attachment, index) => {
                const fileName = resolveAttachmentFileName(attachment);
                const fileIcon = getFileIconConfig(fileName);
                const fileSizeStr = attachment.fileSize
                  ? attachment.fileSize > 1024 * 1024
                    ? `${(attachment.fileSize / (1024 * 1024)).toFixed(1)} MB`
                    : `${Math.round(attachment.fileSize / 1024)} KB`
                  : '';

                const fileCardColors = isMe
                  ? {
                    backgroundColor: '#dbeafe',
                    borderColor: '#bfdbfe',
                    iconBackgroundColor: `${fileIcon.color}22`,
                    iconColor: fileIcon.color,
                    nameColor: '#0f172a',
                    metaColor: '#475569',
                    actionColor: fileIcon.color,
                  }
                  : {
                    backgroundColor: isDark ? '#2a2a2a' : '#f5f5f5',
                    borderColor: isDark ? '#444' : '#e0e0e0',
                    iconBackgroundColor: `${fileIcon.color}22`,
                    iconColor: fileIcon.color,
                    nameColor: isDark ? '#fff' : '#111',
                    metaColor: isDark ? '#888' : '#999',
                    actionColor: fileIcon.color,
                  };

                return (
                  <TouchableOpacity
                    key={`${item._id}-file-${index}`}
                    style={[
                      styles.fileAttachmentCard,
                      {
                        backgroundColor: fileCardColors.backgroundColor,
                        borderColor: fileCardColors.borderColor,
                      },
                    ]}
                    onPress={() => { void handleOpenMediaLink(attachment.url); }}
                    onLongPress={() => openMessageAction(item)}
                    delayLongPress={260}
                    activeOpacity={0.7}
                  >
                    <View style={[
                      styles.fileAttachmentIcon,
                      { backgroundColor: fileCardColors.iconBackgroundColor },
                    ]}>
                      <MaterialCommunityIcons
                        name={fileIcon.iconName as any}
                        size={24}
                        color={fileCardColors.iconColor}
                      />
                    </View>
                    <View style={styles.fileAttachmentInfo}>
                      <Text
                        style={[styles.fileAttachmentName, { color: fileCardColors.nameColor }]}
                        numberOfLines={1}
                      >
                        {fileName}
                      </Text>
                      <Text style={[styles.fileAttachmentMeta, { color: fileCardColors.metaColor }]}>
                        {[fileIcon.extensionLabel, fileSizeStr].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => { void handleDownloadAttachment(attachment); }}
                      style={styles.fileAttachmentDownloadButton}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="download-outline" size={18} color={fileCardColors.actionColor} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={styles.messageMetaRow}>
            {item.isEdited ? (
              <Text style={[styles.messageMetaText, { color: isDark ? '#999' : '#666' }]}>Đã chỉnh sửa</Text>
            ) : null}
            <Text style={[styles.messageTime, { color: isDark ? '#999' : '#666' }]}>
              {formatMessageTime(item.createdAt)}
            </Text>
          </View>

          {/* Emoji reactions row */}
          {Object.keys(emotionGroups).length > 0 && (
            <TouchableOpacity
              style={[styles.reactionsRow, { alignSelf: isMe ? 'flex-end' : 'flex-start' }]}
              activeOpacity={0.7}
              onPress={() => openReactionDetail(item)}
            >
              {Object.entries(emotionGroups).map(([type, count]) => (
                <View
                  key={type}
                  style={[
                    styles.reactionBadge,
                    { backgroundColor: isDark ? '#2a2a2a' : '#f0f0f0' },
                  ]}
                >
                  <Text style={styles.reactionBadgeEmoji}>{getEmotionEmoji(type)}</Text>
                  {count > 1 && (
                    <Text style={[styles.reactionBadgeCount, { color: isDark ? '#ccc' : '#666' }]}>{count}</Text>
                  )}
                </View>
              ))}
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      </View>
    );
  };

  const renderBackgroundWrapper = (children: React.ReactNode) => {
    const bg = currentTheme.background || '';
    if (bg.includes('gradient')) {
      const colorsMatches = bg.match(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))/g);
      const colors = colorsMatches && colorsMatches.length >= 2 ? colorsMatches : ['#fff', '#fff'];
      return (
        <LinearGradient colors={colors as [string, string, ...string[]]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ flex: 1 }}>
          {children}
        </LinearGradient>
      );
    } else if (bg.includes('url(') || bg.startsWith('http')) {
      const urlMatch = bg.match(/url\(['"]?([^'"\)]+)['"]?\)/);
      const uriRaw = urlMatch ? urlMatch[1] : (bg.startsWith('http') ? bg : null);
      if (uriRaw) {
        const uri = uriRaw.trim();
        console.log('[Theme][BackgroundRendering] Extracting background image URI:', uri);
        const { width, height } = Dimensions.get('window');
        return (
          <View style={{ flex: 1, backgroundColor: isDark ? '#000' : '#fff' }}>
            <ExpoImage
              source={{ uri }}
              style={{ position: 'absolute', top: 0, left: 0, width, height }}
              contentFit="cover"
              transition={300}
              onLoad={() => console.log('[Theme][BackgroundRendering] ExpoImage Loaded successfully for:', uri)}
              onError={(e) => console.log('[Theme][BackgroundRendering] ExpoImage Failed for:', uri, e)}
            />
            {/* Overlay to ensure messages are readable on varied backgrounds */}
            <View style={{ position: 'absolute', top: 0, left: 0, width, height, backgroundColor: 'rgba(0,0,0,0.45)' }} />
            {children}
          </View>
        );
      }
    }
    return (
      <View style={{ flex: 1, backgroundColor: bg || (isDark ? '#000' : '#fff') }}>
        {children}
      </View>
    );
  };

  return renderBackgroundWrapper(
    <SafeAreaView style={[styles.container, { backgroundColor: 'transparent' }]} edges={['left', 'right']}>
      <StatusBar style={isDark ? 'light' : 'dark'} translucent backgroundColor="transparent" />

      {isMessageSearchMode ? (
        <View
          style={[
            styles.searchHeader,
            {
              backgroundColor: isDark ? '#1a1a1a' : '#fff',
              borderBottomColor: isDark ? '#333' : '#e5e5e5',
              paddingTop: insets.top + 10,
              height: 60 + insets.top,
            },
          ]}
        >
          <TouchableOpacity onPress={closeMessageSearchMode} style={styles.backButton}>
            <Ionicons name="chevron-back" size={28} color={isDark ? '#d1d5db' : '#6b7280'} />
          </TouchableOpacity>
          <TextInput
            ref={messageSearchInputRef}
            style={[styles.searchHeaderInput, { color: isDark ? '#fff' : '#111827' }]}
            placeholder="Tìm tin nhắn văn bản"
            placeholderTextColor={isDark ? '#9ca3af' : '#9ca3af'}
            value={messageSearchQuery}
            onChangeText={setMessageSearchQuery}
            autoFocus
            returnKeyType="search"
          />
        </View>
      ) : (
        <View
          style={[
            styles.header,
            {
              backgroundColor: isDark ? '#1a1a1a' : '#fff',
              borderBottomColor: isDark ? '#333' : '#e5e5e5',
              paddingTop: insets.top + 10,
              height: 60 + insets.top,
            },
          ]}
        >
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={28} color="#0084ff" />
          </TouchableOpacity>
          {/* Header Avatar */}
          <TouchableOpacity
            style={styles.headerAvatarContainer}
            activeOpacity={canOpenTargetProfile ? 0.72 : 1}
            onPress={handleOpenChatPartnerProfile}
            disabled={!canOpenTargetProfile}
          >
            {isAloneConversation ? (
              <View style={[styles.headerAvatar, { backgroundColor: '#e5efff' }]}>
                <Ionicons name="cloud-outline" size={20} color="#1d4ed8" />
              </View>
            ) : displayAvatar ? (
              <Image source={{ uri: displayAvatar }} style={styles.headerAvatar} />
            ) : isGroupConversation && groupAvatarUrisForInfo.length > 0 ? (
              <View style={styles.headerGroupComposite}>
                {groupAvatarUrisForInfo.slice(0, 3).map((uri: string, idx: number) => (
                  <Image
                    key={`hdr-${idx}`}
                    source={{ uri }}
                    style={[
                      styles.headerGroupCompositeItem,
                      idx === 0 ? { left: 10, top: 0 } : idx === 1 ? { left: 0, top: 16 } : { left: 20, top: 16 },
                    ]}
                  />
                ))}
              </View>
            ) : (
              <View style={[styles.headerAvatar, { backgroundColor: isDark ? '#2a4a7f' : '#e5efff' }]}>
                {isGroupConversation ? (
                  <Ionicons name="people-outline" size={18} color={isDark ? '#fff' : '#1d4ed8'} />
                ) : (
                  <Text style={{ color: isDark ? '#fff' : '#1d4ed8', fontSize: 16, fontWeight: '700' }}>
                    {(displayName || 'U').charAt(0).toUpperCase()}
                  </Text>
                )}
              </View>
            )}
            {isOnline && <View style={styles.headerOnlineBadge} />}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerInfo}
            activeOpacity={canOpenTargetProfile ? 0.72 : 1}
            onPress={handleOpenChatPartnerProfile}
            disabled={!canOpenTargetProfile}
          >
            <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]} numberOfLines={1}>
              {displayName || 'Đang tải...'}
            </Text>
            <Text style={[styles.headerSubtitle, { color: isOnline ? '#44b700' : isDark ? '#999' : '#666' }]}>
              {displayStatus}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerButton} onPress={() => startCall('audio')}>
            <Ionicons name="call" size={20} color="#0084ff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerButton} onPress={() => { void startCall('video'); }}>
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
      )}

      {pinnedMessage ? (
        <View
          style={[
            styles.pinnedBar,
            {
              backgroundColor: isDark ? '#101828' : '#f8fbff',
              borderBottomColor: isDark ? '#243244' : '#dbe7f5',
            },
          ]}
        >
          <TouchableOpacity
            style={styles.pinnedMain}
            activeOpacity={0.8}
            onPress={jumpToPinnedMessage}
          >
            <View style={[styles.pinnedIconBadge, { backgroundColor: isDark ? '#1d4ed8' : '#2563eb' }]}>
              <MaterialCommunityIcons name="pin" size={12} color="#fff" style={{ transform: [{ rotate: '30deg' }] }} />
            </View>
            <View style={styles.pinnedTextWrap}>
              <View style={styles.pinnedTitleRow}>
                <Text style={[styles.pinnedTitle, { color: isDark ? '#dbeafe' : '#1e3a8a' }]}>Tin nhắn ghim</Text>
                <Ionicons name="chevron-forward" size={14} color={isDark ? '#93c5fd' : '#3b82f6'} />
              </View>
              <Text
                style={[styles.pinnedContent, { color: isDark ? '#9ca3af' : '#4b5563' }]}
                numberOfLines={1}
              >
                {getPinnedPreviewText(pinnedMessage)}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.unpinButton,
              { backgroundColor: isDark ? '#1f2937' : '#eef2ff' },
            ]}
            onPress={() => unpinCurrentMessage(false)}
            disabled={isUnpinning}
          >
            {isUnpinning ? (
              <ActivityIndicator size="small" color="#2563eb" />
            ) : (
              <MaterialCommunityIcons name="pin-off-outline" size={18} color={isDark ? '#cbd5e1' : '#475569'} />
            )}
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Messages List */}
      <KeyboardContainer
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="small" color="#0084ff" />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            style={styles.messagesListView}
            data={messages}
            renderItem={renderMessageItem}
            keyExtractor={(item) => item._id}
            contentContainerStyle={styles.messagesList}
            maintainVisibleContentPosition={Platform.OS === 'ios' ? { minIndexForVisible: 1 } : undefined}
            windowSize={11}
            maxToRenderPerBatch={10}
            initialNumToRender={20}
            removeClippedSubviews={Platform.OS === 'android'}
            ListHeaderComponent={
              isLoadingOlder ? (
                <View style={styles.loadOlderWrap}>
                  <ActivityIndicator size="small" color="#0084ff" />
                  <Text style={[styles.loadOlderText, { color: isDark ? '#9ca3af' : '#6b7280' }]}>Đang tải tin nhắn cũ...</Text>
                </View>
              ) : hasMoreOlderMessages && messages.length > 0 ? (
                <View style={styles.loadOlderWrap}>
                  <Text style={[styles.loadOlderText, { color: isDark ? '#9ca3af' : '#6b7280' }]}>Kéo lên để tải tin nhắn cũ</Text>
                </View>
              ) : null
            }
            onContentSizeChange={() => {
              if (jumpLockRef.current) {
                return;
              }

              if (!hasInitialAutoScrolledRef.current && messages.length > 0) {
                hasInitialAutoScrolledRef.current = true;
                scrollToLatest(false, true);
                return;
              }

              if (isNearBottomRef.current || isKeyboardVisibleRef.current) {
                scrollToLatest(false);
              }
            }}
            onScroll={({ nativeEvent }) => {
              const distanceToBottom =
                nativeEvent.contentSize.height -
                (nativeEvent.contentOffset.y + nativeEvent.layoutMeasurement.height);
              isNearBottomRef.current = distanceToBottom <= 110;

              if (nativeEvent.contentOffset.y <= 72) {
                void loadOlderMessages();
              }
            }}
            onScrollEndDrag={({ nativeEvent }) => {
              if (nativeEvent.contentOffset.y <= 72) {
                void loadOlderMessages();
              }
            }}
            scrollEventThrottle={120}
            onScrollToIndexFailed={(info) => {
              // Fallback when target item has not been measured yet.
              flatListRef.current?.scrollToOffset({
                offset: Math.max(0, info.averageItemLength * info.index),
                animated: true,
              });
            }}
          />
        )}

        {/* AI Streaming / Thinking Indicator */}
        {(aiStreaming || aiThinking) && (
          <View style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '80%' }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#10b981', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="hardware-chip-outline" size={16} color="#fff" />
              </View>
              <View style={{
                backgroundColor: isDark ? '#262626' : '#fff',
                borderRadius: 16,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderWidth: 1,
                borderColor: 'rgba(0,104,255,0.3)',
                maxWidth: '100%',
                flexShrink: 1,
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                  <Ionicons name="hardware-chip-outline" size={10} color="#0068ff" />
                  <Text style={{ fontSize: 10, fontWeight: '700', color: '#0068ff' }}>Social Chat AI</Text>
                </View>
                {aiStreamContent ? (
                  containsHtml(aiStreamContent) ? (
                    <View style={{ paddingVertical: 2 }}>
                      {renderHtmlContent(aiStreamContent, isDark ? '#fff' : '#081c36')}
                      <Text style={{ color: '#0068ff', fontWeight: '700' }}>▎</Text>
                    </View>
                  ) : (
                    <Text style={{ fontSize: 15, lineHeight: 20, color: isDark ? '#fff' : '#081c36' }}>
                      {aiStreamContent}
                      <Text style={{ color: '#0068ff', fontWeight: '700' }}>▎</Text>
                    </Text>
                  )
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {[0, 1, 2].map(i => (
                      <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#10b981', opacity: 0.5 }} />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </View>
        )}

        {isMessageSearchMode ? (
          <View
            style={[
              styles.searchResultBar,
              {
                backgroundColor: isDark ? '#1a1a1a' : '#fff',
                borderTopColor: isDark ? '#333' : '#e5e7eb',
              },
            ]}
          >
            <Text style={[styles.searchResultText, { color: isDark ? '#d1d5db' : '#6b7280' }]}>
              {!messageSearchQuery.trim()
                ? 'Nhập từ khóa để tìm trong cuộc trò chuyện'
                : isSearchingMessages
                  ? 'Đang tìm trong toàn bộ cuộc trò chuyện...'
                  : messageSearchResultIds.length === 0
                    ? 'Không tìm thấy kết quả'
                    : `Kết quả thứ ${messageSearchActiveIndex + 1}/${messageSearchResultIds.length}`}
            </Text>
            <View style={styles.searchResultActions}>
              <TouchableOpacity
                style={styles.searchResultButton}
                onPress={gotoPreviousSearchResult}
                disabled={isSearchingMessages || messageSearchResultIds.length === 0}
              >
                <Ionicons
                  name="chevron-up"
                  size={20}
                  color={isSearchingMessages || messageSearchResultIds.length === 0 ? '#9ca3af' : '#6b7280'}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.searchResultButton}
                onPress={gotoNextSearchResult}
                disabled={isSearchingMessages || messageSearchResultIds.length === 0}
              >
                <Ionicons
                  name="chevron-down"
                  size={20}
                  color={isSearchingMessages || messageSearchResultIds.length === 0 ? '#9ca3af' : '#6b7280'}
                />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Typing Indicator */}
        {isTyping && (
          <View style={styles.typingIndicator}>
            <TypingIndicator />
          </View>
        )}

        {/* Message Input */}
        {!isMessageSearchMode && (canCurrentUserCompose ? (
          <>
            {/* Reply preview bar */}
            {replyToMessage && (
              <View
                style={[
                  styles.replyBar,
                  {
                    backgroundColor: isDark ? '#1f1f1f' : '#f0f2f5',
                    borderTopColor: isDark ? '#333' : '#e5e5e5',
                  },
                ]}
              >
                <View style={styles.replyBarAccent} />
                <View style={styles.replyBarContent}>
                  <Text style={[styles.replyBarLabel, { color: '#0084ff' }]} numberOfLines={1}>
                    Trả lời{' '}
                    {resolveDisplayNameBySender(replyToMessage.senderId, replyToMessage.sender) || 'tin nhắn'}
                  </Text>
                  <Text style={[styles.replyBarText, { color: isDark ? '#ccc' : '#666' }]} numberOfLines={1}>
                    {getReplyPreviewText(replyToMessage)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setReplyToMessage(null)} style={styles.replyBarClose}>
                  <Ionicons name="close" size={20} color={isDark ? '#ccc' : '#666'} />
                </TouchableOpacity>
              </View>
            )}

            {/* AI Active Mode Indicator */}
            {activeAiMode && !showAiMenu && (
              <View style={{
                flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6,
                backgroundColor: isDark ? '#1f2937' : '#eff6ff',
                borderTopWidth: 1, borderTopColor: isDark ? '#374151' : '#dbeafe',
              }}>
                <View style={{
                  width: 24, height: 24, borderRadius: 12,
                  backgroundColor: activeAiMode.color, alignItems: 'center', justifyContent: 'center', marginRight: 8,
                }}>
                  <Ionicons name={activeAiMode.iconName as any} size={14} color="#fff" />
                </View>
                <Text style={{ fontSize: 13, fontWeight: '600', color: activeAiMode.color, flex: 1 }}>{activeAiMode.label}</Text>
                <TouchableOpacity onPress={() => setActiveAiMode(null)}>
                  <Ionicons name="close-circle" size={20} color={isDark ? '#9ca3af' : '#6b7280'} />
                </TouchableOpacity>
              </View>
            )}

            {/* AI Slash Command Menu */}
            {showAiMenu && (
              <View style={{
                backgroundColor: isDark ? '#1f1f1f' : '#fff',
                borderTopWidth: 1, borderTopColor: isDark ? '#333' : '#e5e5e5',
                paddingVertical: 4,
              }}>
                <Text style={{
                  fontSize: 11, fontWeight: '700', color: '#65676b',
                  textTransform: 'uppercase', paddingHorizontal: 16, paddingVertical: 6,
                }}>SOCIAL CHAT AI</Text>
                {[
                  { mode: 'DEFAULT', prefix: '/ai ', label: 'Trợ lý đa năng', desc: 'Hỏi bất cứ điều gì', iconName: 'hardware-chip-outline', color: '#0068ff' },
                  { mode: 'SUMMARY', prefix: '/ai tóm tắt: ', label: 'Tóm tắt', desc: 'Tùy chọn khoảng thời gian để tóm tắt', iconName: 'document-text-outline', color: '#10b981' },
                  { mode: 'TRANSLATE', prefix: '/ai dịch: ', label: 'Dịch thuật', desc: 'Dịch tin nhắn sang ngôn ngữ khác', iconName: 'language-outline', color: '#8b5cf6' },

                ].map((item) => (
                  <TouchableOpacity
                    key={item.mode}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}
                    onPress={() => {
                      setActiveAiMode(item);
                      setShowAiMenu(false);
                      setMessageText('');
                    }}
                  >
                    <View style={{
                      width: 36, height: 36, borderRadius: 18,
                      backgroundColor: item.color, alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Ionicons name={item.iconName as any} size={20} color="#fff" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '600', color: isDark ? '#fff' : '#050505' }}>{item.label}</Text>
                      <Text style={{ fontSize: 12, color: '#65676b' }}>{item.desc}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View
              style={[
                styles.inputContainer,
                {
                  backgroundColor: isDark ? '#1a1a1a' : '#fff',
                  borderTopColor: isDark ? '#333' : '#e5e5e5',
                  paddingBottom: showEmojiPicker ? 8 : Math.max(insets.bottom, 8),
                },
              ]}
            >
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => { void handlePickAndSendMedia(); }}
                disabled={isUploadingMedia}
              >
                {isUploadingMedia ? (
                  <ActivityIndicator size="small" color="#0084ff" />
                ) : (
                  <Ionicons name="images" size={24} color="#0084ff" />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => { void handlePickAndSendDocument(); }}
                disabled={isUploadingMedia}
              >
                <Ionicons name="document-attach" size={24} color="#0084ff" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => {
                  Keyboard.dismiss();
                  setShowEmojiPicker(prev => !prev);
                }}
              >
                <Ionicons name={showEmojiPicker ? 'keypad' : 'happy-outline'} size={24} color="#0084ff" />
              </TouchableOpacity>

              {canCreatePoll ? (
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowEmojiPicker(false);
                    setPollModalVisible(true);
                  }}
                  disabled={isCreatingPoll}
                >
                  {isCreatingPoll ? (
                    <ActivityIndicator size="small" color="#0084ff" />
                  ) : (
                    <Ionicons name="bar-chart-outline" size={22} color="#0084ff" />
                  )}
                </TouchableOpacity>
              ) : null}

              <TextInput
                style={[
                  styles.messageInput,
                  {
                    backgroundColor: isDark ? '#333' : '#f0f2f5',
                    color: isDark ? '#fff' : '#000',
                  },
                ]}
                placeholder={activeAiMode ? `${activeAiMode.label}: Nhập câu hỏi...` : "Nhập tin nhắn..."}
                placeholderTextColor={isDark ? '#888' : '#999'}
                value={messageText}
                onChangeText={(text) => {
                  setMessageText(text);
                  const trimmed = text.trimStart();
                  if (trimmed === '/' || trimmed === '/a' || trimmed === '/ai') {
                    setShowAiMenu(true);
                  } else {
                    setShowAiMenu(false);
                  }
                }}
                onFocus={() => {
                  setShowEmojiPicker(false);
                  handleInputFocus();
                  isNearBottomRef.current = true;
                  scrollToLatest(true, true);
                }}
                onBlur={handleInputBlur}
                multiline
              />

              {messageText.trim() ? (
                <TouchableOpacity
                  onPress={handleSendMessage}
                  style={[styles.sendButton, isUploadingMedia && { opacity: 0.5 }]}
                  disabled={isUploadingMedia}
                >
                  <Ionicons name="send" size={22} color="#0084ff" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={handleSendQuickReaction}
                  style={[styles.quickReactionButton, isUploadingMedia && { opacity: 0.5 }]}
                  disabled={isUploadingMedia}
                >
                  <Text style={styles.quickReactionButtonText}>{activeQuickReaction}</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Emoji Picker Panel */}
            {showEmojiPicker && (
              <View style={[styles.emojiPickerContainer, { backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopColor: isDark ? '#333' : '#e5e5e5', paddingBottom: insets.bottom, height: 260 + insets.bottom }]}>
                <View style={styles.emojiCategoryTabs}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {EMOJI_CATEGORIES.map((cat, idx) => (
                      <TouchableOpacity
                        key={cat.name}
                        style={[
                          styles.emojiCategoryTab,
                          emojiCategoryIndex === idx && styles.emojiCategoryTabActive,
                        ]}
                        onPress={() => setEmojiCategoryIndex(idx)}
                      >
                        <Text style={styles.emojiCategoryIcon}>{cat.icon}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
                <ScrollView style={styles.emojiGrid} keyboardShouldPersistTaps="always">
                  <View style={styles.emojiGridInner}>
                    {EMOJI_CATEGORIES[emojiCategoryIndex].emojis.map((emoji, idx) => (
                      <TouchableOpacity
                        key={`${emoji}-${idx}`}
                        style={styles.emojiItem}
                        onPress={() => setMessageText(prev => prev + emoji)}
                      >
                        <Text style={styles.emojiItemText}>{emoji}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}
          </>
        ) : (
          <View
            style={[
              styles.lockedInputContainer,
              {
                backgroundColor: isDark ? '#1a1a1a' : '#fff',
                borderTopColor: isDark ? '#333' : '#e5e5e5',
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}
          >
            <Ionicons name="lock-closed" size={16} color={isDark ? '#d1d5db' : '#4b5563'} />
            <Text style={[styles.lockedInputText, { color: isDark ? '#d1d5db' : '#4b5563' }]}>
              Nhóm đang bật chế độ chỉ quản trị viên được nhắn tin.
            </Text>
          </View>
        ))}
      </KeyboardContainer>

      <Modal
        visible={isMessageActionVisible}
        transparent
        animationType="fade"
        onRequestClose={closeMessageAction}
      >
        <View style={styles.actionModalOverlay}>
          <View style={[styles.actionModalCard, { backgroundColor: isDark ? '#1f1f1f' : '#fff' }]}>
            <Text style={[styles.actionModalTitle, { color: isDark ? '#f3f4f6' : '#111827' }]}>Tùy chọn tin nhắn</Text>

            {/* Quick reaction row */}
            {selectedMessage && !selectedMessage.isRecalled && !selectedMessage.isDeleted && selectedMessage.type !== 'SYSTEM' && (
              <View style={styles.quickReactionRow}>
                {EMOTION_TYPES.map((emotion) => (
                  <TouchableOpacity
                    key={emotion.type}
                    style={styles.quickReactionItem}
                    onPress={() => selectedMessage && handleReactToMessage(selectedMessage._id, emotion.type)}
                  >
                    <Text style={styles.quickReactionEmoji}>{emotion.emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Reply option */}
            {selectedMessage && !selectedMessage.isRecalled && !selectedMessage.isDeleted && selectedMessage.type !== 'SYSTEM' && (
              <TouchableOpacity style={styles.actionRow} onPress={() => selectedMessage && startReplyToMessage(selectedMessage)}>
                <Ionicons name="arrow-undo-outline" size={18} color="#2563eb" />
                <Text style={[styles.actionText, { color: isDark ? '#f3f4f6' : '#111827' }]}>Trả lời</Text>
              </TouchableOpacity>
            )}

            {/* Forward message */}
            {selectedMessage && !selectedMessage.isRecalled && !selectedMessage.isDeleted && selectedMessage.type !== 'SYSTEM' && FORWARDABLE_TYPES.has(selectedMessage.type || 'TEXT') && (
              <TouchableOpacity style={styles.actionRow} onPress={() => selectedMessage && openForwardModal(selectedMessage)}>
                <Ionicons name="arrow-redo-outline" size={18} color="#2563eb" />
                <Text style={[styles.actionText, { color: isDark ? '#f3f4f6' : '#111827' }]}>Chuyển tiếp</Text>
              </TouchableOpacity>
            )}

            {selectedMessage && canEditMessageWithGuard(selectedMessage) ? (
              <TouchableOpacity style={styles.actionRow} onPress={openEditModal}>
                <Ionicons name="create-outline" size={18} color="#2563eb" />
                <Text style={[styles.actionText, { color: isDark ? '#f3f4f6' : '#111827' }]}>Chỉnh sửa tin nhắn</Text>
              </TouchableOpacity>
            ) : null}

            {selectedMessage && canRecallMessageWithGuard(selectedMessage) ? (
              <TouchableOpacity style={styles.actionRow} onPress={recallSelectedMessage}>
                <Ionicons name="return-up-back-outline" size={18} color="#ef4444" />
                <Text style={[styles.actionText, { color: isDark ? '#f3f4f6' : '#111827' }]}>Thu hồi tin nhắn</Text>
              </TouchableOpacity>
            ) : null}

            {selectedMessage && canPinMessageWithGuard(selectedMessage) ? (
              String(pinnedMessage?._id || '') === String(selectedMessage._id || '') ? (
                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={() => unpinCurrentMessage(true)}
                  disabled={isUnpinning}
                >
                  {isUnpinning ? (
                    <ActivityIndicator size="small" color="#2563eb" />
                  ) : (
                    <Ionicons name="remove-circle-outline" size={18} color="#2563eb" />
                  )}
                  <Text style={[styles.actionText, { color: isDark ? '#f3f4f6' : '#111827' }]}>Bỏ ghim tin nhắn</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={pinSelectedMessage}
                  disabled={pinningMessageId === selectedMessage._id}
                >
                  {pinningMessageId === selectedMessage._id ? (
                    <ActivityIndicator size="small" color="#2563eb" />
                  ) : (
                    <Ionicons name="attach-outline" size={18} color="#2563eb" />
                  )}
                  <Text style={[styles.actionText, { color: isDark ? '#f3f4f6' : '#111827' }]}>Ghim tin nhắn</Text>
                </TouchableOpacity>
              )
            ) : null}

            <TouchableOpacity style={[styles.actionRow, styles.actionRowCancel]} onPress={closeMessageAction}>
              <Ionicons name="close-outline" size={18} color={isDark ? '#d1d5db' : '#6b7280'} />
              <Text style={[styles.actionText, { color: isDark ? '#d1d5db' : '#6b7280' }]}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={isEditModalVisible} transparent animationType="fade" onRequestClose={() => setEditModalVisible(false)}>
        <View style={styles.actionModalOverlay}>
          <View style={[styles.editModalCard, { backgroundColor: isDark ? '#1f1f1f' : '#fff' }]}>
            <Text style={[styles.actionModalTitle, { color: isDark ? '#f3f4f6' : '#111827' }]}>Chỉnh sửa tin nhắn</Text>
            <TextInput
              value={editingContent}
              onChangeText={setEditingContent}
              multiline
              style={[
                styles.editInput,
                {
                  color: isDark ? '#f3f4f6' : '#111827',
                  borderColor: isDark ? '#374151' : '#d1d5db',
                  backgroundColor: isDark ? '#111827' : '#f9fafb',
                },
              ]}
              placeholder="Nhập nội dung mới..."
              placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'}
            />

            <View style={styles.editActionRow}>
              <TouchableOpacity
                style={[styles.editButton, styles.editCancelButton]}
                onPress={() => setEditModalVisible(false)}
                disabled={isSubmittingEdit}
              >
                <Text style={styles.editCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.editButton, styles.editSubmitButton, isSubmittingEdit && { opacity: 0.6 }]}
                onPress={submitEditMessage}
                disabled={isSubmittingEdit}
              >
                {isSubmittingEdit ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.editSubmitText}>Lưu</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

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

      {/* Reaction Detail Modal */}
      <Modal
        visible={reactionDetailVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setReactionDetailVisible(false)}
      >
        <View style={styles.centeredModalOverlay}>
          <View style={[styles.reactionDetailModal, { backgroundColor: isDark ? '#1f1f1f' : '#fff' }]}>
            <View style={styles.reactionDetailHeader}>
              <Text style={[styles.reactionDetailTitle, { color: isDark ? '#fff' : '#000' }]}>Cảm xúc</Text>
              <TouchableOpacity onPress={() => setReactionDetailVisible(false)}>
                <Ionicons name="close" size={24} color={isDark ? '#ccc' : '#666'} />
              </TouchableOpacity>
            </View>

            {/* Tabs */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.reactionDetailTabs}>
              <TouchableOpacity
                style={[
                  styles.reactionDetailTab,
                  reactionDetailTab === 'ALL' && styles.reactionDetailTabActive,
                ]}
                onPress={() => setReactionDetailTab('ALL')}
              >
                <Text style={[
                  styles.reactionDetailTabText,
                  { color: reactionDetailTab === 'ALL' ? '#0084ff' : (isDark ? '#ccc' : '#666') },
                ]}>
                  Tất cả {reactionDetailMessage?.emotions?.length || 0}
                </Text>
              </TouchableOpacity>
              {(() => {
                const emotionGroupsMap: Record<string, number> = {};
                (reactionDetailMessage?.emotions || []).forEach(e => {
                  emotionGroupsMap[e.emotionType] = (emotionGroupsMap[e.emotionType] || 0) + 1;
                });
                return Object.entries(emotionGroupsMap).map(([type, count]) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.reactionDetailTab,
                      reactionDetailTab === type && styles.reactionDetailTabActive,
                    ]}
                    onPress={() => setReactionDetailTab(type)}
                  >
                    <Text style={styles.reactionDetailTabEmoji}>{getEmotionEmoji(type)}</Text>
                    <Text style={[
                      styles.reactionDetailTabText,
                      { color: reactionDetailTab === type ? '#0084ff' : (isDark ? '#ccc' : '#666') },
                    ]}>{count}</Text>
                  </TouchableOpacity>
                ));
              })()}
            </ScrollView>

            {/* User list */}
            <FlatList
              data={(reactionDetailMessage?.emotions || []).filter(e =>
                reactionDetailTab === 'ALL' || e.emotionType === reactionDetailTab
              )}
              keyExtractor={(item, index) => `${typeof item.userId === 'string' ? item.userId : item.userId?._id}-${index}`}
              renderItem={({ item: emotion }) => {
                const uid = typeof emotion.userId === 'string' ? emotion.userId : emotion.userId?._id;
                const participant = conversation?.participants?.find((p: ConversationParticipant) => String(p.user._id) === String(uid));
                const reactorUser = participant?.user;
                const reactorName = reactorUser
                  ? `${reactorUser.firstName || ''} ${reactorUser.lastName || ''}`.trim()
                  : 'Người dùng';
                const isMyReaction = String(uid) === String(user?._id || '');

                return (
                  <View style={[styles.reactionDetailRow, { borderBottomColor: isDark ? '#333' : '#eee' }]}>
                    {reactorUser?.avatar ? (
                      <Image source={{ uri: reactorUser.avatar }} style={styles.reactionDetailAvatar} />
                    ) : (
                      <View style={[styles.reactionDetailAvatar, styles.reactionDetailAvatarFallback]}>
                        <Text style={styles.reactionDetailAvatarText}>{(reactorName).charAt(0).toUpperCase()}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reactionDetailName, { color: isDark ? '#fff' : '#000' }]}>
                        {isMyReaction ? 'Bạn' : reactorName}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 20 }}>{getEmotionEmoji(emotion.emotionType)}</Text>
                    {isMyReaction && (
                      <TouchableOpacity
                        style={styles.reactionDetailRemoveBtn}
                        onPress={() => reactionDetailMessage && handleUnreact(reactionDetailMessage._id)}
                      >
                        <Ionicons name="close-circle-outline" size={20} color="#ef4444" />
                      </TouchableOpacity>
                    )}
                  </View>
                );
              }}
              ListEmptyComponent={
                <Text style={[styles.reactionDetailEmpty, { color: isDark ? '#aaa' : '#888' }]}>Chưa có cảm xúc nào</Text>
              }
              style={{ maxHeight: 300 }}
            />
          </View>
        </View>
      </Modal>

      {/* Forward Message Modal */}
      <Modal
        visible={forwardModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setForwardModalVisible(false)}
      >
        <View style={styles.centeredModalOverlay}>
          <View style={[styles.forwardModal, { backgroundColor: isDark ? '#1f1f1f' : '#fff' }]}>
            <View style={styles.forwardHeader}>
              <Text style={[styles.forwardTitle, { color: isDark ? '#fff' : '#000' }]}>Chuyển tiếp</Text>
              <TouchableOpacity onPress={() => setForwardModalVisible(false)}>
                <Ionicons name="close" size={24} color={isDark ? '#ccc' : '#666'} />
              </TouchableOpacity>
            </View>

            <View style={[styles.forwardSearchWrap, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
              <Ionicons name="search" size={18} color={isDark ? '#aaa' : '#888'} />
              <TextInput
                style={[styles.forwardSearchInput, { color: isDark ? '#fff' : '#000' }]}
                placeholder="Tìm kiếm cuộc trò chuyện..."
                placeholderTextColor={isDark ? '#888' : '#aaa'}
                value={forwardSearch}
                onChangeText={setForwardSearch}
              />
            </View>

            {forwardLoading ? (
              <ActivityIndicator size="large" color="#0084ff" style={{ marginTop: 30 }} />
            ) : (
              <FlatList
                data={forwardConversations.filter(c => {
                  if (!forwardSearch.trim()) return true;
                  const name = getForwardConversationName(c);
                  return name.toLowerCase().includes(forwardSearch.toLowerCase());
                })}
                keyExtractor={(item) => item._id}
                renderItem={({ item: conv }) => {
                  const convName = getForwardConversationName(conv);
                  const convAvatar = getForwardConversationAvatar(conv);
                  const isSent = forwardSentIds.has(conv._id);

                  return (
                    <View style={[styles.forwardRow, { borderBottomColor: isDark ? '#333' : '#eee' }]}>
                      {convAvatar ? (
                        <Image source={{ uri: convAvatar }} style={styles.forwardAvatar} />
                      ) : (
                        <View style={[styles.forwardAvatar, styles.forwardAvatarFallback]}>
                          <Text style={styles.forwardAvatarText}>{(convName).charAt(0).toUpperCase()}</Text>
                        </View>
                      )}
                      <Text style={[styles.forwardName, { color: isDark ? '#fff' : '#000' }]} numberOfLines={1}>{convName}</Text>
                      <TouchableOpacity
                        style={[
                          styles.forwardSendBtn,
                          isSent ? styles.forwardSentBtn : {},
                        ]}
                        onPress={() => handleForwardToConversation(conv._id)}
                        disabled={isSent}
                      >
                        <Text style={[styles.forwardSendText, isSent ? styles.forwardSentText : {}]}>
                          {isSent ? 'Đã gửi' : 'Gửi'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                }}
                ListEmptyComponent={
                  <Text style={[styles.forwardEmpty, { color: isDark ? '#aaa' : '#888' }]}>Không có cuộc trò chuyện nào</Text>
                }
                style={{ maxHeight: 400 }}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Fullscreen Video Player */}
      {videoPlayerUrl ? (
        <FullscreenVideoPlayer url={videoPlayerUrl} onClose={() => setVideoPlayerUrl(null)} />
      ) : null}

      <Modal
        visible={pollModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closePollComposer}
      >
        <View style={styles.centeredModalOverlay}>
          <View style={[styles.pollComposerModal, { backgroundColor: isDark ? '#1f1f1f' : '#fff' }]}>
            <View style={styles.pollComposerHeader}>
              <Text style={[styles.pollComposerTitle, { color: isDark ? '#fff' : '#111827' }]}>Tạo bình chọn</Text>
              <TouchableOpacity onPress={closePollComposer} disabled={isCreatingPoll}>
                <Ionicons name="close" size={22} color={isDark ? '#cbd5e1' : '#64748b'} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[
                styles.pollComposerQuestionInput,
                {
                  color: isDark ? '#f3f4f6' : '#111827',
                  backgroundColor: isDark ? '#111827' : '#f8fafc',
                  borderColor: isDark ? '#374151' : '#dbe4ef',
                },
              ]}
              value={pollQuestion}
              onChangeText={setPollQuestion}
              multiline
              maxLength={220}
              placeholder="Nhập câu hỏi bình chọn"
              placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
            />

            <ScrollView style={styles.pollComposerOptionsWrap}>
              {pollOptions.map((option, idx) => (
                <View key={`poll-option-${idx}`} style={styles.pollComposerOptionRow}>
                  <TextInput
                    style={[
                      styles.pollComposerOptionInput,
                      {
                        color: isDark ? '#f3f4f6' : '#111827',
                        backgroundColor: isDark ? '#111827' : '#f8fafc',
                        borderColor: isDark ? '#374151' : '#dbe4ef',
                      },
                    ]}
                    value={option}
                    onChangeText={(value) => updatePollOptionAt(idx, value)}
                    placeholder={`Lựa chọn ${idx + 1}`}
                    placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
                    maxLength={120}
                  />

                  {pollOptions.length > 2 ? (
                    <TouchableOpacity
                      style={styles.pollComposerRemoveOptionButton}
                      onPress={() => removePollOptionInput(idx)}
                      disabled={isCreatingPoll}
                    >
                      <Ionicons name="remove-circle-outline" size={20} color="#ef4444" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </ScrollView>

            <View style={styles.pollComposerControlsRow}>
              <TouchableOpacity
                style={styles.pollComposerControlButton}
                onPress={addPollOptionInput}
                disabled={isCreatingPoll || pollOptions.length >= 10}
              >
                <Ionicons name="add-circle-outline" size={18} color="#2563eb" />
                <Text style={styles.pollComposerControlText}>Thêm lựa chọn</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.pollComposerControlButton}
                onPress={() => setPollAllowMultiple((prev) => !prev)}
                disabled={isCreatingPoll}
              >
                <Ionicons
                  name={pollAllowMultiple ? 'checkbox-outline' : 'square-outline'}
                  size={18}
                  color="#2563eb"
                />
                <Text style={styles.pollComposerControlText}>Cho phép chọn nhiều</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.pollComposerActions}>
              <TouchableOpacity
                style={[styles.pollComposerActionButton, styles.pollComposerCancelButton]}
                onPress={closePollComposer}
                disabled={isCreatingPoll}
              >
                <Text style={styles.pollComposerCancelText}>Hủy</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.pollComposerActionButton,
                  styles.pollComposerSubmitButton,
                  isCreatingPoll && { opacity: 0.7 },
                ]}
                onPress={handleCreatePoll}
                disabled={isCreatingPoll}
              >
                {isCreatingPoll ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.pollComposerSubmitText}>Tạo</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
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
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    minHeight: 60,
  },
  searchHeaderInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  backButton: { padding: 8 },
  headerAvatarContainer: { position: 'relative', marginRight: 8 },
  headerAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerGroupComposite: { width: 40, height: 40, borderRadius: 20, position: 'relative', backgroundColor: 'transparent', overflow: 'hidden' },
  headerGroupCompositeItem: { position: 'absolute', width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: '#fff', backgroundColor: '#e5efff' },
  headerOnlineBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#44b700',
    borderWidth: 2,
    borderColor: '#fff',
  },
  headerInfo: { flex: 1, marginLeft: 0 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerSubtitle: { fontSize: 12 },
  headerButton: { padding: 8 },
  pinnedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  pinnedMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pinnedIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinnedTextWrap: {
    flex: 1,
  },
  pinnedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  pinnedTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  pinnedContent: {
    marginTop: 2,
    fontSize: 12,
  },
  unpinButton: {
    marginLeft: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesList: { paddingHorizontal: 4, paddingTop: 12, paddingBottom: 22 },
  messagesListView: { flex: 1 },
  loadOlderWrap: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  loadOlderText: {
    fontSize: 12,
    fontWeight: '500',
  },
  loadOlderButton: {
    alignSelf: 'center',
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(0,132,255,0.14)',
  },
  loadOlderButtonText: {
    color: '#0084ff',
    fontSize: 12,
    fontWeight: '600',
  },
  dateSeparatorWrapper: {
    alignItems: 'center',
    marginVertical: 16,
    width: '100%',
  },
  dateSeparatorPill: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  dateSeparatorText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  systemMessageWrapper: {
    alignItems: 'center',
    marginVertical: 8,
    width: '100%',
    paddingHorizontal: 20,
  },
  systemMessagePill: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
  },
  systemMessageText: {
    textAlign: 'center',
    fontSize: 12,
    color: '#fff',
    fontWeight: '500',
  },
  messageContainer: { marginBottom: 2, alignItems: 'flex-end', flexShrink: 1, maxWidth: '90%' },
  userMessageContainer: { alignItems: 'flex-end' },
  otherMessageContainer: { alignItems: 'flex-start' },
  messageRow: { flexDirection: 'row', marginBottom: 10, paddingHorizontal: 8 },
  messageRowMe: { justifyContent: 'flex-end' },
  messageRowOther: { justifyContent: 'flex-start' },
  messageAvatar: { width: 32, height: 32, borderRadius: 16, marginRight: 8, marginTop: 4 },
  messageAvatarInitials: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#e5efff' },
  messageAvatarInitialsText: { fontSize: 13, fontWeight: '700', color: '#1d4ed8' },
  adminBadge: {
    position: 'absolute',
    bottom: -2,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  senderNameText: { fontSize: 11, marginBottom: 2, marginLeft: 4 },
  messageBubble: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
  messageBubbleWithReply: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minWidth: 180,
  },
  callLogCard: {
    borderWidth: 1,
    borderRadius: 16,
    minWidth: 220,
    maxWidth: 300,
    overflow: 'hidden',
  },
  callLogBody: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
  },
  callLogSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  callLogTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  callLogSubtitle: {
    fontSize: 13,
    fontWeight: '500',
  },
  callLogActionButton: {
    borderTopWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  callLogActionText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.35,
  },
  messageText: { fontSize: 15, lineHeight: 20 },
  messageSearchHighlight: {
    backgroundColor: '#fef08a',
    color: '#1f2937',
    borderRadius: 2,
    overflow: 'hidden',
  },
  recalledMessageText: {
    fontStyle: 'italic',
    opacity: 0.9,
  },
  messageMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    marginHorizontal: 4,
  },
  messageMetaText: {
    fontSize: 10,
    fontWeight: '600',
  },
  messageTime: { fontSize: 11 },
  mediaListContainer: { marginTop: 6, gap: 6 },
  imageGalleryWrap: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 4,
    alignSelf: 'flex-start',
  },
  imageGalleryGrid: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  imageGalleryGridSingle: {
    width: CHAT_IMAGE_SIZE,
    height: Math.round(CHAT_IMAGE_SIZE * 0.92),
  },
  imageGalleryGridMulti: {
    width: CHAT_IMAGE_SIZE,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 4,
  },
  imageGalleryTile: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#0f172a',
  },
  imageGalleryTileSingle: {
    width: '100%',
    height: '100%',
  },
  imageGalleryTileMulti: {
    width: '49%',
    aspectRatio: 1,
  },
  imageGalleryTileWide: {
    width: '100%',
    aspectRatio: 1.35,
  },
  imageGalleryImage: {
    width: '100%',
    height: '100%',
  },
  imageGalleryMoreOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(2, 6, 23, 0.58)',
  },
  imageGalleryMoreText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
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
  videoCard: {
    width: 220,
    borderRadius: 12,
    overflow: 'hidden',
  },
  videoThumbnailWrap: {
    width: '100%',
    height: 140,
    position: 'relative',
  },
  videoThumbnailPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#2c3e50',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPlayOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPlayButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
  videoInfoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  videoInfoText: {
    fontSize: 12,
    flexShrink: 1,
  },
  inputContainer: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8, borderTopWidth: 1 },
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
  actionButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  messageInput: { flex: 1, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, fontSize: 15, maxHeight: 100, marginHorizontal: 6, minHeight: 36 },
  quickReactionButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickReactionButtonText: {
    fontSize: 23,
  },
  sendButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  typingIndicator: { paddingHorizontal: 16, paddingVertical: 4 },
  typingText: { fontSize: 13, fontStyle: 'italic', fontWeight: '500' },
  typingContainer: { flexDirection: 'row', alignItems: 'center' },
  searchResultBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  searchResultText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  searchResultActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
  },
  searchResultButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDividerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
    paddingHorizontal: 16,
  },
  dayDividerText: {
    fontSize: 12,
    color: '#ffffff',
    textAlign: 'center',
    fontWeight: '600',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  actionModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.38)',
    justifyContent: 'flex-end',
  },
  centeredModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionModalCard: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  actionModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  actionRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  actionRowCancel: {
    marginTop: 6,
  },
  actionText: {
    fontSize: 15,
    fontWeight: '500',
  },
  editModalCard: {
    marginHorizontal: 20,
    marginBottom: 80,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
  },
  editInput: {
    minHeight: 92,
    maxHeight: 180,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlignVertical: 'top',
    fontSize: 15,
  },
  editActionRow: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  editButton: {
    minWidth: 84,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  editCancelButton: {
    backgroundColor: '#e5e7eb',
  },
  editCancelText: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '600',
  },
  editSubmitButton: {
    backgroundColor: '#2563eb',
  },
  editSubmitText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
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
  // Reply bar above input
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  replyBarAccent: {
    width: 3,
    height: '100%',
    minHeight: 32,
    backgroundColor: '#0084ff',
    borderRadius: 2,
    marginRight: 8,
  },
  replyBarContent: {
    flex: 1,
  },
  replyBarLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  replyBarText: {
    fontSize: 12,
    marginTop: 2,
  },
  replyBarClose: {
    padding: 6,
  },
  // Reply preview in message bubble
  replyPreview: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  replyPreviewEmbedded: {
    alignSelf: 'stretch',
    marginBottom: 8,
    paddingBottom: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  replyPreviewAccent: {
    width: 3,
    borderRadius: 2,
    marginRight: 8,
    backgroundColor: '#0ea5e9',
  },
  replyPreviewLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
    color: '#0369a1',
  },
  replyPreviewText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
  },
  // File attachment card
  fileAttachmentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minWidth: 220,
    maxWidth: 290,
  },
  fileAttachmentIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  fileAttachmentInfo: {
    minWidth: 130,
    maxWidth: 190,
    flexShrink: 1,
    marginRight: 10,
  },
  fileAttachmentName: {
    fontSize: 13,
    fontWeight: '600',
  },
  fileAttachmentMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  fileAttachmentDownloadButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Emoji reactions row
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
    marginHorizontal: 4,
  },
  reactionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    gap: 2,
  },
  reactionBadgeEmoji: {
    fontSize: 14,
  },
  reactionBadgeCount: {
    fontSize: 11,
    fontWeight: '600',
  },
  // Quick reaction row in action modal
  quickReactionRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 8,
    marginBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.2)',
  },
  quickReactionItem: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,132,255,0.08)',
  },
  quickReactionEmoji: {
    fontSize: 22,
  },
  // Emoji Picker
  emojiPickerContainer: {
    height: 260,
    borderTopWidth: 1,
  },
  emojiCategoryTabs: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.2)',
  },
  emojiCategoryTab: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 4,
  },
  emojiCategoryTabActive: {
    backgroundColor: 'rgba(0,132,255,0.12)',
  },
  emojiCategoryIcon: {
    fontSize: 20,
  },
  emojiGrid: {
    flex: 1,
    paddingHorizontal: 4,
  },
  emojiGridInner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: 4,
  },
  emojiItem: {
    width: '12.5%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiItemText: {
    fontSize: 26,
  },
  // Share Group Card
  shareGroupCard: {
    width: 260,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  shareGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
    backgroundColor: '#0a66ff',
  },
  shareGroupIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareGroupName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
  shareGroupInvite: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  shareGroupFooter: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: '#e5e5e5',
    backgroundColor: '#f8f9fa',
    alignItems: 'center',
  },
  shareGroupLink: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0068ff',
  },
  sharedPostCard: {
    width: 280,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  sharedPostMedia: {
    width: '100%',
    height: 140,
  },
  sharedPostMediaPlaceholder: {
    width: '100%',
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sharedPostBody: {
    padding: 12,
  },
  sharedPostAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  sharedPostAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: 8,
  },
  sharedPostAuthor: {
    fontSize: 13,
    fontWeight: '700',
  },
  sharedPostMeta: {
    fontSize: 11,
    marginTop: 1,
  },
  sharedPostText: {
    fontSize: 14,
    lineHeight: 19,
  },
  sharedPostStats: {
    marginTop: 8,
    fontSize: 12,
  },
  pollCard: {
    minWidth: 230,
    maxWidth: 310,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  pollTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pollHeaderLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
    color: '#0a66ff',
  },
  pollClosedBadge: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(239,68,68,0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pollClosedText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ef4444',
  },
  pollQuestion: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
  },
  pollHint: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '500',
  },
  pollOptionsWrap: {
    marginTop: 8,
    gap: 6,
  },
  pollOption: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  pollOptionProgress: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  pollOptionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pollOptionLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  pollOptionText: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  pollOptionMeta: {
    fontSize: 11,
    fontWeight: '600',
  },
  pollSummary: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: '500',
  },
  pollComposerModal: {
    width: '92%',
    maxHeight: '78%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
  },
  pollComposerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  pollComposerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  pollComposerQuestionInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 72,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  pollComposerOptionsWrap: {
    marginTop: 10,
    maxHeight: 240,
  },
  pollComposerOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  pollComposerOptionInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  pollComposerRemoveOptionButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  pollComposerControlsRow: {
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  pollComposerControlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  pollComposerControlText: {
    fontSize: 13,
    color: '#2563eb',
    fontWeight: '600',
  },
  pollComposerActions: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  pollComposerActionButton: {
    minWidth: 88,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  pollComposerCancelButton: {
    backgroundColor: '#e5e7eb',
  },
  pollComposerCancelText: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '600',
  },
  pollComposerSubmitButton: {
    backgroundColor: '#2563eb',
  },
  pollComposerSubmitText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  // Reaction Detail Modal
  reactionDetailModal: {
    width: '90%',
    maxHeight: '60%',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  reactionDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  reactionDetailTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  reactionDetailTabs: {
    flexDirection: 'row',
    marginBottom: 12,
    maxHeight: 40,
  },
  reactionDetailTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.05)',
    gap: 4,
  },
  reactionDetailTabActive: {
    backgroundColor: 'rgba(0, 132, 255, 0.12)',
  },
  reactionDetailTabText: {
    fontSize: 13,
    fontWeight: '600',
  },
  reactionDetailTabEmoji: {
    fontSize: 16,
  },
  reactionDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  reactionDetailAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  reactionDetailAvatarFallback: {
    backgroundColor: '#e5efff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionDetailAvatarText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1d4ed8',
  },
  reactionDetailName: {
    fontSize: 14,
    fontWeight: '500',
  },
  reactionDetailRemoveBtn: {
    marginLeft: 8,
    padding: 4,
  },
  reactionDetailEmpty: {
    textAlign: 'center',
    marginTop: 20,
    fontSize: 14,
  },
  // Forward Modal
  forwardModal: {
    width: '90%',
    maxHeight: '70%',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  forwardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  forwardTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  forwardSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    gap: 8,
  },
  forwardSearchInput: {
    flex: 1,
    fontSize: 14,
    padding: 0,
  },
  forwardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  forwardAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  forwardAvatarFallback: {
    backgroundColor: '#e5efff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  forwardAvatarText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1d4ed8',
  },
  forwardName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  forwardSendBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#0084ff',
  },
  forwardSentBtn: {
    backgroundColor: '#e5efff',
  },
  forwardSendText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
  },
  forwardSentText: {
    color: '#0084ff',
  },
  forwardEmpty: {
    textAlign: 'center',
    marginTop: 20,
    fontSize: 14,
  },
  // Forwarded indicator
  forwardedIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
    paddingHorizontal: 2,
  },
  forwardedText: {
    fontSize: 11,
    fontStyle: 'italic',
  },
});
