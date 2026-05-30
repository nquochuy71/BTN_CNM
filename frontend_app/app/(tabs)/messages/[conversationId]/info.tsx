import { API_CONFIG } from '@/src/config/api.config';
import { conversationService } from '@/src/services/conversationService';
import { ChatUploadFile, chatUploadService } from '@/src/services/chatUploadService';
import { messageService } from '@/src/services/messageService';
import { chatSocket } from '@/src/socket/chat.socket';
import { emitConversationCreated, emitConversationDeleted } from '@/src/socket/message-emitter';
import { useAuthStore } from '@/src/store/useAuthStore';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { shouldShowBlockedGroupAlert } from '@/src/utils/blockedGroupAlertGuard';
import { buildGroupInviteDeepLink, buildGroupInviteWebFallback } from '@/src/utils/groupInviteLink';
import { buildFallbackUploadFileName, normalizePickerMimeType } from '@/src/utils/uploadMime';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Modal,
  ScrollView,
  Share,
  Switch,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { CHAT_THEMES, ChatTheme } from '@/src/constants/chatThemes';
import { themeService } from '@/src/services/theme.service';
import { uploadService } from '@/src/services/uploadService';

type GroupSettingsState = {
  allowMembersToAdd: boolean;
};

const DEFAULT_GROUP_SETTINGS: GroupSettingsState = {
  allowMembersToAdd: true,
};

const QUICK_REACTION_OPTIONS = ['👍', '❤️', '😂', '😮', '😢', '😡', '🔥', '👏'];
const THEME_EMOJI_OPTIONS = ['🎨', '🌈', '🌸', '🌊', '🔥', '💜', '🍀', '⭐', '🎵', '🦋', '🌙', '☀️', '🍊', '🎀', '💎', '🌺'];

const COLOR_PALETTES = [
  { name: 'Rose', colors: ['#E11D48', '#FB7185', '#FFF1F2'] },
  { name: 'Cyan', colors: ['#0891B2', '#22D3EE', '#ECFEFF'] },
  { name: 'Indigo', colors: ['#4F46E5', '#818CF8', '#EEF2FF'] },
  { name: 'Lavender', colors: ['#8B5CF6', '#C4B5FD', '#FAF5FF'] },
  { name: 'Orange', colors: ['#F97316', '#FB923C', '#FFF7ED'] },
  { name: 'Teal', colors: ['#0D9488', '#2DD4BF', '#F0FDFA'] },
  { name: 'Slate', colors: ['#334155', '#64748B', '#F8FAFC'] },
];

const GRADIENT_SAMPLES = [
  { name: 'Sunset', colors: ['#fbc2eb', '#a6c1ee'] },
  { name: 'Sky', colors: ['#2af598', '#009efd'] },
  { name: 'Forest', colors: ['#0bab64', '#3bb78f'] },
  { name: 'Midnight', colors: ['#434343', '#000000'] },
  { name: 'Royal', colors: ['#7028e4', '#e5b2ca'] },
  { name: 'Lush', colors: ['#a8e063', '#56ab2f'] },
  { name: 'Mango', colors: ['#ffe259', '#ffa751'] },
];

const normalizeUploadMimeType = (asset: any) => {
  return normalizePickerMimeType(asset);
};

const buildUploadFileName = (asset: any) => {
  return buildFallbackUploadFileName('group-avatar', asset, {
    fallbackExtension: 'jpg',
  });
};

function extractGroupSettings(rawConversation: any): GroupSettingsState {
  const source = rawConversation?.settings || {};
  return {
    allowMembersToAdd: source.allowMembersToAdd !== false,
  };
}

function isConversationHiddenForUser(rawConversation: any, userId: string): boolean {
  if (!rawConversation || !userId) return false;

  const participant = (rawConversation?.participants || []).find(
    (p: any) => String(p?.user?._id || p?.user || '') === String(userId)
  );

  if (!participant?.deletedAt) return false;

  const deletedAtTs = new Date(participant.deletedAt).getTime();
  if (!Number.isFinite(deletedAtTs) || deletedAtTs <= 0) return false;

  const lastMessageAtRaw = rawConversation?.lastMessageAt || rawConversation?.lastMessage?.createdAt;
  const lastMessageAtTs = lastMessageAtRaw ? new Date(lastMessageAtRaw).getTime() : 0;

  if (!Number.isFinite(lastMessageAtTs) || lastMessageAtTs <= 0) {
    return true;
  }

  return lastMessageAtTs <= deletedAtTs;
}

export default function ChatInfoScreen() {
  const router = useRouter();
  const { conversationId, name, avatar, isGroup, groupAvatars } = useLocalSearchParams<any>();
  const routeAvatar = Array.isArray(avatar) ? avatar[0] : avatar;
  const routeGroupAvatarsRaw = Array.isArray(groupAvatars) ? groupAvatars[0] : groupAvatars;
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { user } = useAuthStore();

  const [conversation, setConversation] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [dbThemes, setDbThemes] = useState<ChatTheme[]>([]);

  useEffect(() => {
    themeService.getAllAvailableThemes().then(setDbThemes).catch(console.error);
  }, []);

  const allThemes = useMemo(() => {
    return [CHAT_THEMES[0], ...dbThemes];
  }, [dbThemes]);

  const renderThemeSwatch = (theme: ChatTheme) => {
    const bg = theme.background || '';
    if (bg.includes('gradient')) {
      const colorsMatches = bg.match(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))/g);
      const colors = colorsMatches && colorsMatches.length >= 2 ? colorsMatches : ['#fff', '#fff'];
      return (
        <LinearGradient colors={colors as [string, string, ...string[]]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.themeSwatch} />
      );
    }
    // Extract image URL from url('...') or url("...") or url(...) or raw http
    const urlMatch = bg.match(/url\(['"]?([^'"\)]+)['"]?\)/);
    const imageUriRaw = urlMatch ? urlMatch[1] : (bg.startsWith('http') ? bg : null);
    if (imageUriRaw) {
      const imageUri = imageUriRaw.trim();
      // console.log('[Theme][SwatchRendering] Rendering with ExpoImage. Extracted URI:', imageUri, 'Length:', imageUri.length);
      return (
        <ExpoImage
          source={{ uri: imageUri }}
          style={styles.themeSwatch}
          contentFit="cover"
          transition={300}
          onLoad={() => { }}
          onError={(e) => console.log('[Theme][SwatchRendering] ExpoImage Failed for:', imageUri, e)}
        />
      );
    }
    return (
      <View style={[styles.themeSwatch, { backgroundColor: bg || (isDark ? '#000' : '#fff') }]} />
    );
  };
  const [groupSettings, setGroupSettings] = useState<GroupSettingsState>(DEFAULT_GROUP_SETTINGS);

  const [isNicknameModalVisible, setNicknameModalVisible] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');
  const [nicknameTargetId, setNicknameTargetId] = useState<string | null>(null);
  const pendingNicknameUpdateRef = useRef<{ targetUserId: string; nickname: string } | null>(null);
  const nicknameRequestTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isQuickReactionModalVisible, setQuickReactionModalVisible] = useState(false);
  const [isThemeModalVisible, setThemeModalVisible] = useState(false);
  const [selectedThemeId, setSelectedThemeId] = useState<string | null>(null);
  const [isUpdatingQuickReaction, setUpdatingQuickReaction] = useState(false);
  const [isUpdatingTheme, setUpdatingTheme] = useState(false);

  // Custom theme creator state
  const [isCreateThemeModalVisible, setCreateThemeModalVisible] = useState(false);
  const [newThemeName, setNewThemeName] = useState('Theme của tôi');
  const [newThemeIcon, setNewThemeIcon] = useState('🎨');
  const [newThemeBgType, setNewThemeBgType] = useState<'color' | 'gradient' | 'image'>('color');
  const [newThemeColor, setNewThemeColor] = useState('#e5e7eb');
  const [newThemeImageUri, setNewThemeImageUri] = useState<string | null>(null);
  const [isCreatingTheme, setIsCreatingTheme] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Gradient state
  const [gradColor1, setGradColor1] = useState('#667eea');
  const [gradColor2, setGradColor2] = useState('#764ba2');
  const [gradAngle, setGradAngle] = useState(135);
  const [gradStop, setGradStop] = useState(50);

  const buildGradient = (angle: number, c1: string, c2: string, stop: number) =>
    `linear-gradient(${angle}deg, ${c1}, ${stop}%, ${c2})`;

  const [isLeavingGroup, setIsLeavingGroup] = useState(false);
  const [isDissolvingGroup, setIsDissolvingGroup] = useState(false);
  const [leaveTransferModalVisible, setLeaveTransferModalVisible] = useState(false);
  const [selectedTransferUserId, setSelectedTransferUserId] = useState<string | null>(null);
  const [isDeletingHistory, setIsDeletingHistory] = useState(false);
  const [isConversationHidden, setIsConversationHidden] = useState(false);
  const [isTogglingConversationHidden, setIsTogglingConversationHidden] = useState(false);
  const [isGroupAvatarLoaded, setIsGroupAvatarLoaded] = useState(Boolean(routeAvatar));

  // Mute / Pin conversation
  const [isMuted, setIsMuted] = useState(false);
  const [isPinnedConversation, setIsPinnedConversation] = useState(false);
  const [isTogglingMute, setIsTogglingMute] = useState(false);
  const [isTogglingPin, setIsTogglingPin] = useState(false);

  // Group name edit
  const [isGroupNameModalVisible, setGroupNameModalVisible] = useState(false);
  const [groupNameInput, setGroupNameInput] = useState('');
  const [isUpdatingGroupName, setUpdatingGroupName] = useState(false);
  const [isUpdatingGroupAvatar, setUpdatingGroupAvatar] = useState(false);

  // Media/File/Link preview state
  const [mediaPreview, setMediaPreview] = useState<any[]>([]);
  const [filePreview, setFilePreview] = useState<any[]>([]);
  const [linkPreview, setLinkPreview] = useState<any[]>([]);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    media: true, file: true, link: true,
  });

  // Share group link to conversations modal
  const [isShareLinkModalVisible, setShareLinkModalVisible] = useState(false);
  const [shareLinkConversations, setShareLinkConversations] = useState<any[]>([]);
  const [shareLinkSelected, setShareLinkSelected] = useState<string[]>([]);
  const [shareLinkSearch, setShareLinkSearch] = useState('');
  const [shareLinkLoading, setShareLinkLoading] = useState(false);
  const [shareLinkSending, setShareLinkSending] = useState(false);

  const MEDIA_THUMB_SIZE = Math.floor((Dimensions.get('window').width - 64) / 4);

  const clearNicknamePendingState = () => {
    pendingNicknameUpdateRef.current = null;
    if (nicknameRequestTimeoutRef.current) {
      clearTimeout(nicknameRequestTimeoutRef.current);
      nicknameRequestTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (nicknameRequestTimeoutRef.current) {
        clearTimeout(nicknameRequestTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!conversationId) return;
    messageService.getMediaMessages(conversationId, 1, 4).then(res => {
      setMediaPreview(res?.data || res || []);
    }).catch(() => { });
    messageService.getFileMessages(conversationId, 1, 3).then(res => {
      setFilePreview(res?.data || res || []);
    }).catch(() => { });
    messageService.getLinkMessages(conversationId, 1, 3).then(res => {
      setLinkPreview(res?.data || res || []);
    }).catch(() => { });
  }, [conversationId]);

  const toggleSection = (key: string) => {
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const getFileIconInfo = (fileName?: string) => {
    const ext = fileName?.split('.').pop()?.toLowerCase() || '';
    if (['pdf'].includes(ext)) return { label: 'PDF', color: '#e41e3f' };
    if (['doc', 'docx'].includes(ext)) return { label: 'W', color: '#2b579a' };
    if (['xls', 'xlsx'].includes(ext)) return { label: 'X', color: '#217346' };
    return { label: 'FILE', color: '#65676b' };
  };

  const extractLinks = (content: string) => {
    const urlRegex = /(https?:\/\/[^\s]+)/gi;
    return content?.match(urlRegex) || [];
  };

  useEffect(() => {
    if (conversationId) {
      conversationService.getById(conversationId).then(info => {
        const actualInfo = info?.data ? info.data : info;

        const myParticipant = actualInfo?.participants?.find(
          (p: any) => String(p?.user?._id || p?.user || '') === String(user?._id || '')
        );
        const isGroup = Boolean(actualInfo?.isGroup || actualInfo?.type === 'GROUP');

        // Initialize mute/pin state from participant data
        if (myParticipant) {
          setIsMuted(Boolean(myParticipant.isMuted));
          setIsPinnedConversation(Boolean(myParticipant.isPinned));
        }

        if (isGroup && myParticipant && (myParticipant.leftAt || myParticipant.kickedAt)) {
          emitConversationDeleted({ conversationId: String(conversationId) });

          if (!shouldShowBlockedGroupAlert(String(conversationId || ''))) {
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
          return;
        }

        setConversation(actualInfo);
        setGroupSettings(extractGroupSettings(actualInfo));
      }).catch(err => console.error(err));

      // Listen to nickname changes
      const handleNicknameUpdate = (data: any) => {
        const incomingConversationId = String(data?.conversationId || '');
        if (incomingConversationId === String(conversationId || '')) {
          setConversation((prev: any) => {
            if (!prev) return prev;
            return {
              ...prev,
              participants: prev.participants.map((p: any) =>
                p.user._id === data.targetUserId ? { ...p, nickname: data.nickname } : p
              )
            };
          });

          const pending = pendingNicknameUpdateRef.current;
          if (
            pending &&
            String(data?.targetUserId || '') === pending.targetUserId &&
            String(data?.nickname ?? '').trim() === pending.nickname
          ) {
            setIsLoading(false);
            setNicknameModalVisible(false);
            clearNicknamePendingState();
          }
        }
      };

      const handleQuickReactionUpdated = (data: any) => {
        if (String(data?.conversationId || '') !== String(conversationId || '')) {
          return;
        }

        const quickReactionEmoji = data?.quickReactionEmoji;
        if (!quickReactionEmoji) return;

        setConversation((prev: any) => {
          if (!prev) return prev;
          return {
            ...prev,
            quickReaction: quickReactionEmoji,
          };
        });
      };

      const handleThemeUpdated = (data: any) => {
        if (String(data?.conversationId || '') !== String(conversationId || '')) {
          return;
        }

        const themeId = data?.themeId;
        if (!themeId) return;

        setConversation((prev: any) => {
          if (!prev) return prev;
          return {
            ...prev,
            theme: themeId,
          };
        });
      };

      const handleSettingsUpdated = (data: any) => {
        const incomingConversation = data?.conversation;
        const incomingConversationId = String(incomingConversation?._id || data?.conversationId || '');

        if (!incomingConversationId || incomingConversationId !== String(conversationId || '')) {
          return;
        }

        if (incomingConversation) {
          setConversation(incomingConversation);
          setGroupSettings(extractGroupSettings(incomingConversation));
        } else if (data?.settings && typeof data.settings === 'object') {
          setGroupSettings((prev) => ({ ...prev, ...data.settings }));
        }
      };

      const handleMessagePinned = (data: any) => {
        if (String(data?.conversationId || '') !== String(conversationId || '')) {
          return;
        }

        setConversation((prev: any) => ({
          ...(prev || {}),
          pinnedMessage: data?.pinnedMessage || null,
          pinnedBy: data?.pinnedBy,
          pinnedAt: data?.pinnedAt,
        }));
      };

      const handleMessageUnpinned = (data: any) => {
        if (String(data?.conversationId || '') !== String(conversationId || '')) {
          return;
        }

        setConversation((prev: any) => ({
          ...(prev || {}),
          pinnedMessage: null,
          pinnedBy: null,
          pinnedAt: null,
        }));
      };

      const handleMuteUpdated = (data: any) => {
        if (String(data?.conversationId || '') !== String(conversationId || '')) return;
        setIsMuted(Boolean(data?.isMuted));
      };

      const handleConversationPinned = (data: any) => {
        if (String(data?.conversationId || '') !== String(conversationId || '')) return;
        setIsPinnedConversation(Boolean(data?.isPinned));
      };

      const handleNameUpdated = (data: any) => {
        const conv = data?.conversation;
        if (!conv) return;
        if (String(conv?._id || data?.conversationId || '') !== String(conversationId || '')) return;
        setConversation((prev: any) => prev ? { ...prev, name: data?.name || conv?.name } : prev);
      };

      const handleAvatarUpdated = (data: any) => {
        const conv = data?.conversation;
        if (!conv) return;
        if (String(conv?._id || data?.conversationId || '') !== String(conversationId || '')) return;
        setConversation((prev: any) => prev ? { ...prev, avatar: conv?.avatar } : prev);
      };

      chatSocket.onConversationNicknameUpdated(handleNicknameUpdate);
      chatSocket.onQuickReactionUpdated(handleQuickReactionUpdated);
      chatSocket.onThemeUpdated(handleThemeUpdated);
      chatSocket.onConversationSettingsUpdated(handleSettingsUpdated);
      chatSocket.onMessagePinned(handleMessagePinned);
      chatSocket.onMessageUnpinned(handleMessageUnpinned);
      chatSocket.onConversationMuteUpdated(handleMuteUpdated);
      chatSocket.onConversationPinned(handleConversationPinned);
      chatSocket.onConversationNameUpdated(handleNameUpdated);
      chatSocket.onConversationAvatarUpdated(handleAvatarUpdated);

      return () => {
        chatSocket.offConversationNicknameUpdated(handleNicknameUpdate);
        chatSocket.offQuickReactionUpdated(handleQuickReactionUpdated);
        chatSocket.offThemeUpdated(handleThemeUpdated);
        chatSocket.offConversationSettingsUpdated(handleSettingsUpdated);
        chatSocket.offMessagePinned(handleMessagePinned);
        chatSocket.offMessageUnpinned(handleMessageUnpinned);
        chatSocket.offConversationMuteUpdated(handleMuteUpdated);
        chatSocket.offConversationPinned(handleConversationPinned);
        chatSocket.offConversationNameUpdated(handleNameUpdated);
        chatSocket.offConversationAvatarUpdated(handleAvatarUpdated);
      };
    }
  }, [conversationId, router, user?._id]);

  useEffect(() => {
    if (!conversationId) {
      return;
    }

    chatSocket.joinRoom(String(conversationId));

    const handleConversationDeleted = (data: any) => {
      if (String(data?.conversationId || '') !== String(conversationId || '')) {
        return;
      }

      emitConversationDeleted({ conversationId: String(conversationId) });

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

    chatSocket.onConversationDeleted(handleConversationDeleted);
    return () => {
      chatSocket.offConversationDeleted(handleConversationDeleted);
    };
  }, [conversationId, router, user?._id]);

  const otherParticipantParams = conversation?.participants?.find((p: any) => p.user._id !== user?._id);
  const otherParticipant = otherParticipantParams?.user;
  const activeNickname = otherParticipantParams?.nickname;
  const targetUserId = otherParticipant?._id;
  const routeSaysGroup = String(isGroup || '').toLowerCase() === 'true';
  const isGroupConversation = Boolean(routeSaysGroup || conversation?.isGroup || conversation?.type === 'GROUP');
  const isAloneConversation = conversation?.type === 'ALONE';
  const currentUserId = String(user?._id || '');
  const creatorId = String(conversation?.creator?._id || conversation?.creator || '');
  const currentParticipant = conversation?.participants?.find(
    (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
  );

  useEffect(() => {
    setIsConversationHidden(isConversationHiddenForUser(conversation, currentUserId));
  }, [conversation, currentUserId]);

  const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);
  const isDeputy = Boolean(currentParticipant?.isAdmin) && !isCreator;
  const canEditGroupProfile = Boolean(
    isGroupConversation && (isCreator || isDeputy || conversation?.settings?.allowMembersToChangeName !== false)
  );
  const canManageGroupSettings = isGroupConversation && (isCreator || isDeputy);
  const canAddMembers = !isGroupConversation
    ? false
    : (isCreator || isDeputy || groupSettings.allowMembersToAdd);
  const canChangeThemeAndReaction = true; // Both DM and group can change theme/reaction
  const memberCount = conversation?.participants?.length || 1;
  const activeGroupParticipants = (conversation?.participants || []).filter(
    (p: any) => !p?.leftAt && !p?.kickedAt
  );
  const leaveTransferCandidates = activeGroupParticipants.filter(
    (p: any) => String(p?.user?._id || p?.user || '') !== currentUserId
  );
  const routeGroupAvatarUris = useMemo(() => {
    if (!routeGroupAvatarsRaw) return [];

    try {
      const parsed = JSON.parse(String(routeGroupAvatarsRaw));
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((uri: unknown): uri is string => typeof uri === 'string' && uri.trim().length > 0);
    } catch {
      return [];
    }
  }, [routeGroupAvatarsRaw]);

  const liveGroupAvatarUris = activeGroupParticipants
    .map((p: any, index: number) => p?.user?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.user?.firstName || `U${index + 1}`)}&background=random`)
    .filter(Boolean);
  const groupAvatarUris = liveGroupAvatarUris.length > 0 ? liveGroupAvatarUris : routeGroupAvatarUris;
  const groupMemberTotal = activeGroupParticipants.length || memberCount;
  const groupCode = String(conversationId || '').slice(-8);
  const groupDeepLink = groupCode ? buildGroupInviteDeepLink(groupCode) : '';
  const groupWebFallback = groupCode ? buildGroupInviteWebFallback(groupCode, API_CONFIG.WEB_APP_URL) : '';
  const groupLink = groupDeepLink || groupWebFallback;
  const activeQuickReaction = conversation?.quickReaction || '👍';
  const activeThemeId = String(conversation?.theme || 'default');

  const defaultName = isAloneConversation
    ? 'My Document'
    : isGroupConversation
      ? (conversation?.name || conversation?.nickname || name || 'Nhóm mới')
      : (activeNickname || name || (otherParticipant ? `${otherParticipant.firstName} ${otherParticipant.lastName}` : 'Đang tải...'));
  const groupAvatar = conversation?.avatar || routeAvatar || '';
  const defaultAvatar = isGroupConversation
    ? groupAvatar
    : (routeAvatar || otherParticipant?.avatar || null);
  const profileInitial = (defaultName || 'U').charAt(0).toUpperCase();

  useEffect(() => {
    if (!isGroupConversation || !defaultAvatar) {
      setIsGroupAvatarLoaded(true);
      return;
    }

    const avatarUri = String(defaultAvatar);
    let cancelled = false;

    if (routeAvatar && avatarUri === String(routeAvatar)) {
      setIsGroupAvatarLoaded(true);
    } else {
      setIsGroupAvatarLoaded(false);
    }

    Image.prefetch(avatarUri)
      .then(() => {
        if (!cancelled) {
          setIsGroupAvatarLoaded(true);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [isGroupConversation, defaultAvatar, routeAvatar]);

  const handleChangeNickname = () => {
    const theTargetId = nicknameTargetId || targetUserId;
    if (!theTargetId) {
      appAlert('Lỗi', 'Không tìm thấy thông tin người dùng.');
      return;
    }

    const trimmedNickname = nicknameInput.trim();
    clearNicknamePendingState();
    pendingNicknameUpdateRef.current = {
      targetUserId: String(theTargetId),
      nickname: trimmedNickname,
    };

    nicknameRequestTimeoutRef.current = setTimeout(() => {
      if (!pendingNicknameUpdateRef.current) {
        return;
      }

      setIsLoading(false);
      clearNicknamePendingState();
    }, 10000);

    setIsLoading(true);
    chatSocket.changeNickname({
      conversationId,
      targetUserId: theTargetId,
      nickname: trimmedNickname,
    }, (res: any) => {
      if (res && !res.success) {
        setIsLoading(false);
        clearNicknamePendingState();
        appAlert('Lỗi', res.error || 'Cập nhật biệt danh thất bại.');
        return;
      }

      setIsLoading(false);
      setNicknameModalVisible(false);
      clearNicknamePendingState();
    });
  };

  const guardGroupAction = (
    allowed: boolean,
    blockedMessage: string = 'Bạn không có quyền thực hiện thao tác này.'
  ) => {
    if (!isGroupConversation) return true;
    if (allowed) return true;
    appAlert('Không có quyền', blockedMessage);
    return false;
  };

  const openAddMember = () => {
    if (!conversationId) return;
    const canProceed = guardGroupAction(
      canAddMembers,
      'Nhóm đang giới hạn thêm thành viên. Chỉ trưởng/phó nhóm mới có thể thêm.'
    );
    if (!canProceed) return;
    router.push(`/(tabs)/messages/${conversationId}/add-member` as any);
  };

  const openGroupSettings = () => {
    if (!conversationId) return;
    const canProceed = guardGroupAction(
      canManageGroupSettings,
      'Chỉ trưởng nhóm hoặc phó nhóm mới có thể mở cài đặt nhóm.'
    );
    if (!canProceed) return;
    router.push(`/(tabs)/messages/${conversationId}/group-settings` as any);
  };

  const openThemePicker = () => {
    const canProceed = guardGroupAction(
      canChangeThemeAndReaction,
      'Bạn không có quyền đổi chủ đề cuộc trò chuyện.'
    );
    if (!canProceed) return;
    setSelectedThemeId(activeThemeId);
    setThemeModalVisible(true);
  };

  const openQuickReactionPicker = () => {
    const canProceed = guardGroupAction(
      canChangeThemeAndReaction,
      'Bạn không có quyền đổi biểu tượng cảm xúc nhanh.'
    );
    if (!canProceed) return;
    setQuickReactionModalVisible(true);
  };

  const openMessageSearch = () => {
    if (!conversationId) return;

    router.replace({
      pathname: `/(tabs)/messages/${conversationId}`,
      params: {
        openSearch: 'true',
        isGroup: isGroupConversation ? 'true' : 'false',
      },
    } as any);
  };

  const handleChangeQuickReaction = (emoji: string) => {
    if (!conversationId || isUpdatingQuickReaction) return;

    const canProceed = guardGroupAction(
      canChangeThemeAndReaction,
      'Bạn không có quyền đổi biểu tượng cảm xúc nhanh.'
    );
    if (!canProceed) return;

    setUpdatingQuickReaction(true);
    chatSocket.changeQuickReaction(String(conversationId), emoji, (res: any) => {
      setUpdatingQuickReaction(false);

      if (!res || res.success === false) {
        appAlert('Lỗi', res?.error || 'Không thể cập nhật quick reaction.');
        return;
      }

      setConversation((prev: any) => ({
        ...(prev || {}),
        quickReaction: emoji,
        ...(res?.conversation || {}),
      }));
      setQuickReactionModalVisible(false);
    });
  };

  const handleConfirmTheme = () => {
    if (selectedThemeId && selectedThemeId !== activeThemeId) {
      handleChangeTheme(selectedThemeId);
    } else {
      setThemeModalVisible(false);
    }
  };

  const handleChangeTheme = (themeId: string) => {
    if (!conversationId || isUpdatingTheme) return;

    const canProceed = guardGroupAction(
      canChangeThemeAndReaction,
      'Bạn không có quyền đổi chủ đề cuộc trò chuyện.'
    );
    if (!canProceed) return;

    setUpdatingTheme(true);
    chatSocket.changeTheme(String(conversationId), themeId, (res: any) => {
      setUpdatingTheme(false);

      if (!res || res.success === false) {
        appAlert('Lỗi', res?.error || 'Không thể cập nhật chủ đề.');
        return;
      }

      setConversation((prev: any) => ({
        ...(prev || {}),
        theme: themeId,
        ...(res?.conversation || {}),
      }));
      setThemeModalVisible(false);
    });
  };

  const handleSetConversationHidden = (nextHiddenState: boolean) => {
    if (!conversationId || isTogglingConversationHidden) return;

    const doHideConversation = () => {
      setIsTogglingConversationHidden(true);
      chatSocket.deleteConversation(String(conversationId), (res: any) => {
        setIsTogglingConversationHidden(false);

        if (res && !res.success) {
          appAlert('Lỗi', res.error || 'Ẩn cuộc trò chuyện thất bại.');
          return;
        }

        setIsConversationHidden(true);
        emitConversationDeleted({ conversationId: String(conversationId) });
        router.replace('/(tabs)/messages');
      });
    };

    if (nextHiddenState) {
      appAlert(
        'Ẩn cuộc trò chuyện',
        'Bạn có muốn ẩn cuộc trò chuyện này khỏi danh sách của mình không?',
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Ẩn',
            style: 'destructive',
            onPress: doHideConversation,
          },
        ]
      );
      return;
    }

    setIsTogglingConversationHidden(true);
    chatSocket.restoreConversation(String(conversationId), (res: any) => {
      setIsTogglingConversationHidden(false);

      if (res && !res.success) {
        appAlert('Lỗi', res.error || 'Bỏ ẩn cuộc trò chuyện thất bại.');
        return;
      }

      const restoredConversation = res?.conversation;

      setConversation((prev: any) => {
        if (restoredConversation) {
          return restoredConversation;
        }

        if (!prev) return prev;
        return {
          ...prev,
          participants: (prev.participants || []).map((participant: any) => {
            const participantUserId = String(participant?.user?._id || participant?.user || '');
            if (participantUserId !== String(currentUserId)) {
              return participant;
            }

            return {
              ...participant,
              deletedAt: null,
            };
          }),
        };
      });

      setIsConversationHidden(false);
      emitConversationCreated(restoredConversation || conversation);
      router.replace('/(tabs)/messages');
    });
  };

  const handleDeleteHistory = () => {
    if (!conversationId || isDeletingHistory) return;

    appAlert(
      'Xóa lịch sử trò chuyện',
      'Bạn có chắc chắn muốn xóa lịch sử trò chuyện không? Bạn vẫn ở trong nhóm sau thao tác này.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa lịch sử',
          style: 'destructive',
          onPress: () => {
            setIsDeletingHistory(true);
            chatSocket.deleteHistory(String(conversationId), (res: any) => {
              setIsDeletingHistory(false);

              if (res && !res.success) {
                appAlert('Lỗi', res.error || 'Xóa lịch sử trò chuyện thất bại.');
                return;
              }

              appAlert('Thành công', 'Đã xóa lịch sử trò chuyện. Nhóm vẫn được giữ nguyên trong danh sách.');
            });
          },
        },
      ]
    );
  };

  const executeLeaveGroup = (options?: { transferToUserId?: string; transferToRandom?: boolean }) => {
    if (!conversationId) return;

    setIsLeavingGroup(true);
    chatSocket.leaveGroup(String(conversationId), options, (res: any) => {
      setIsLeavingGroup(false);
      setLeaveTransferModalVisible(false);

      if (res && !res.success) {
        appAlert('Lỗi', res.error || 'Rời nhóm thất bại.');
        return;
      }

      emitConversationDeleted({ conversationId: String(conversationId) });
      router.replace('/(tabs)/messages');
    });
  };

  const handleLeaveGroup = () => {
    if (!conversationId) return;

    if (isCreator) {
      if (leaveTransferCandidates.length === 0) {
        appAlert('Không thể rời nhóm', 'Không còn thành viên khác để nhận quyền trưởng nhóm.');
        return;
      }
      setSelectedTransferUserId(null);
      setLeaveTransferModalVisible(true);
      return;
    }

    appAlert(
      'Rời nhóm',
      'Bạn có chắc chắn muốn rời nhóm này không?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Rời nhóm',
          style: 'destructive',
          onPress: () => executeLeaveGroup(),
        },
      ]
    );
  };

  const handleDissolveGroup = () => {
    if (!conversationId || !isCreator || isDissolvingGroup) return;

    appAlert(
      'Giải tán nhóm',
      'Nhóm sẽ bị đóng cho toàn bộ thành viên và không thể khôi phục. Bạn có chắc chắn muốn tiếp tục không?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Giải tán',
          style: 'destructive',
          onPress: () => {
            setIsDissolvingGroup(true);
            chatSocket.dissolveGroup(String(conversationId), (res: any) => {
              setIsDissolvingGroup(false);

              if (res && !res.success) {
                appAlert('Lỗi', res.error || 'Giải tán nhóm thất bại.');
                return;
              }

              emitConversationDeleted({ conversationId: String(conversationId) });
              router.replace('/(tabs)/messages');
            });
          },
        },
      ]
    );
  };

  // --- Mute / Pin / Group Name / Invite Link ---

  const handleToggleMute = () => {
    if (!conversationId || isTogglingMute) return;
    setIsTogglingMute(true);
    chatSocket.toggleMuteConversation(String(conversationId), (res: any) => {
      setIsTogglingMute(false);
      if (res && !res.success) {
        appAlert('Lỗi', res.error || 'Không thể thay đổi trạng thái thông báo.');
        return;
      }
      setIsMuted(Boolean(res?.isMuted));
    });
  };

  const handleTogglePinConversation = () => {
    if (!conversationId || isTogglingPin) return;
    setIsTogglingPin(true);
    const action = isPinnedConversation ? chatSocket.unpinConversation : chatSocket.pinConversation;
    action.call(chatSocket, String(conversationId), (res: any) => {
      setIsTogglingPin(false);
      if (res && !res.success) {
        appAlert('Lỗi', res.error || 'Không thể thay đổi ghim hội thoại.');
        return;
      }
      setIsPinnedConversation(!isPinnedConversation);
    });
  };

  const handleChangeGroupName = () => {
    if (!conversationId || !groupNameInput.trim() || isUpdatingGroupName) return;
    setUpdatingGroupName(true);
    chatSocket.changeGroupName(String(conversationId), groupNameInput.trim(), (res: any) => {
      setUpdatingGroupName(false);
      if (res && !res.success) {
        appAlert('Lỗi', res.error || 'Không thể đổi tên nhóm.');
        return;
      }
      setConversation((prev: any) => prev ? { ...prev, name: groupNameInput.trim() } : prev);
      setGroupNameModalVisible(false);
    });
  };

  const applyGroupAvatarViaSocket = (targetConversationId: string, avatarUrl: string) =>
    new Promise<void>((resolve, reject) => {
      chatSocket.changeGroupAvatar(targetConversationId, avatarUrl, (res: any) => {
        if (res && res.success === false) {
          reject(new Error(res.error || 'Không thể cập nhật ảnh nhóm qua socket.'));
          return;
        }

        resolve();
      });
    });

  const handleChangeGroupAvatar = async () => {
    if (!conversationId || isUpdatingGroupAvatar) return;

    const canProceed = guardGroupAction(
      canEditGroupProfile,
      'Bạn không có quyền đổi ảnh đại diện nhóm.'
    );
    if (!canProceed) return;

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        appAlert('Quyền truy cập', 'Bạn cần cấp quyền thư viện để đổi ảnh nhóm.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];
      const file: ChatUploadFile = {
        uri: asset.uri,
        name: buildUploadFileName(asset),
        type: normalizeUploadMimeType(asset),
      };

      setUpdatingGroupAvatar(true);
      const uploadResult = await chatUploadService.uploadSingleFile(file);
      const uploadedAvatarUrl = String(uploadResult?.url || '').trim();

      if (!uploadedAvatarUrl) {
        throw new Error('Không nhận được URL ảnh sau khi tải lên.');
      }

      try {
        await applyGroupAvatarViaSocket(String(conversationId), uploadedAvatarUrl);
      } catch {
        await conversationService.updateGroupAvatar(String(conversationId), uploadedAvatarUrl);
      }

      setIsGroupAvatarLoaded(false);
      setConversation((prev: any) => prev ? { ...prev, avatar: uploadedAvatarUrl } : prev);
    } catch (error: any) {
      console.log('Error changing group avatar:', error);
      appAlert('Lỗi', error?.message || 'Không thể đổi ảnh đại diện nhóm.');
    } finally {
      setUpdatingGroupAvatar(false);
    }
  };

  const handleCopyGroupLink = async () => {
    if (!groupLink) {
      appAlert('Lỗi', 'Không thể tạo link nhóm lúc này.');
      return;
    }

    try {
      await Clipboard.setStringAsync(groupLink);
      appAlert('Đã sao chép', 'Link nhóm đã được sao chép vào clipboard.');
    } catch {
      appAlert('Lỗi', 'Không thể sao chép link.');
    }
  };

  const handleShareGroupLink = async () => {
    if (!groupLink) {
      appAlert('Lỗi', 'Không thể tạo link nhóm lúc này.');
      return;
    }

    const sharePayload = [
      `Tham gia nhóm "${defaultName}"`,
      `Mở bằng app: ${groupDeepLink || groupLink}`,
      groupWebFallback && groupWebFallback !== groupDeepLink
        ? `Nếu chưa cài app: ${groupWebFallback}`
        : '',
    ].filter(Boolean).join('\n');

    try {
      await Share.share({
        message: sharePayload,
        url: groupDeepLink || groupLink,
      });
    } catch {
      // User cancelled share
    }
  };

  const openShareLinkModal = async () => {
    setShareLinkSelected([]);
    setShareLinkSearch('');
    setShareLinkModalVisible(true);
    setShareLinkLoading(true);
    try {
      const res = await conversationService.getMyConversations();
      const convs = (res?.data || res || []).filter((c: any) => c._id !== conversationId);
      setShareLinkConversations(convs);
    } catch {
      setShareLinkConversations([]);
    } finally {
      setShareLinkLoading(false);
    }
  };

  const handleShareLinkToConversations = async () => {
    if (shareLinkSelected.length === 0) return;
    setShareLinkSending(true);
    const content = [
      defaultName,
      'Bấm vào đây để tham gia nhóm',
      groupDeepLink || groupLink,
      groupWebFallback && groupWebFallback !== groupDeepLink ? groupWebFallback : '',
    ].filter(Boolean).join('\n');
    let sent = 0;
    for (const convId of shareLinkSelected) {
      try {
        await new Promise<void>((resolve, reject) => {
          chatSocket.sendMessage({
            conversationId: convId,
            senderId: user?._id || '',
            content,
            type: 'SHARE_GROUP',
          }, (res: any) => {
            if (res && res.success === false) reject(new Error(res.error));
            else resolve();
          });
        });
        sent++;
      } catch {
        // skip failed
      }
    }
    setShareLinkSending(false);
    setShareLinkModalVisible(false);
    if (sent > 0) appAlert('Thành công', `Đã chia sẻ đến ${sent} cuộc trò chuyện`);
  };

  const getConversationDisplayName = (conv: any) => {
    if (conv.isGroup || conv.type === 'GROUP') return conv.name || conv.nickname || 'Nhóm chat';
    const other = conv.participants?.find((p: any) => String(p?.user?._id || p?.user || '') !== user?._id);
    if (other?.user) return `${other.user.firstName || ''} ${other.user.lastName || ''}`.trim() || 'Chat';
    return conv.nickname || 'Chat';
  };

  // Colors
  const bgColor = isDark ? '#000' : '#f4f5f7';
  const sectionBg = isDark ? '#1a1a1a' : '#fff';
  const textColor = isDark ? '#fff' : '#000';
  const subTextColor = isDark ? '#aaa' : '#888';
  const separatorColor = isDark ? '#333' : '#e5e5e5';

  const hiddenConversationSwitch = isTogglingConversationHidden ? (
    <ActivityIndicator size="small" color="#0084ff" />
  ) : (
    <Switch
      value={isConversationHidden}
      onValueChange={handleSetConversationHidden}
      disabled={isTogglingConversationHidden}
      trackColor={{
        false: isDark ? '#3f3f46' : '#d1d5db',
        true: '#0084ff',
      }}
      thumbColor="#ffffff"
    />
  );

  const renderOption = (
    icon: string,
    label: string,
    onPress?: () => void,
    isDanger: boolean = false,
    rightElement?: React.ReactNode,
    subLabel?: string,
    showChevron: boolean = true
  ) => (
    <TouchableOpacity
      style={[styles.optionItem, { backgroundColor: sectionBg, borderBottomColor: separatorColor }]}
      onPress={onPress}
      disabled={!onPress && !rightElement}
      activeOpacity={0.7}
    >
      <Ionicons name={icon as any} size={24} color={isDanger ? '#ff3b30' : (isDark ? '#aaa' : '#666')} style={styles.optionIcon} />
      <View style={styles.optionTextContainer}>
        <Text style={[styles.optionLabel, { color: isDanger ? '#ff3b30' : textColor }]}>{label}</Text>
        {subLabel && <Text style={[styles.optionSubLabel, { color: subTextColor }]}>{subLabel}</Text>}
      </View>
      {rightElement ? rightElement : (
        showChevron && !isDanger && <Ionicons name="chevron-forward" size={20} color={subTextColor} />
      )}
    </TouchableOpacity>
  );

  const renderGroupAvatarPlaceholder = () => {
    const showCountBadge = groupMemberTotal > 4;
    const avatarsToShow = groupAvatarUris.slice(0, showCountBadge ? 3 : Math.min(3, groupAvatarUris.length));
    const positions = [
      { left: 4, top: 14 },
      { left: 46, top: 14 },
      { left: 25, top: 46 },
    ];

    if (avatarsToShow.length === 0) {
      return (
        <View style={styles.groupAvatarFallbackLarge}>
          <Ionicons name="people-outline" size={36} color={isDark ? '#777' : '#999'} />
        </View>
      );
    }

    return (
      <View style={styles.groupCompositeAvatarLarge}>
        {avatarsToShow.map((uri: string, index: number) => (
          <Image
            key={`${uri}-${index}`}
            source={{ uri }}
            style={[styles.groupCompositeAvatarItemLarge, positions[index] || positions[0]]}
          />
        ))}
        {showCountBadge && (
          <View style={styles.groupCompositeCountLarge}>
            <Text style={styles.groupCompositeCountTextLarge}>{groupMemberTotal}</Text>
          </View>
        )}
      </View>
    );
  };

  const renderGroupProfileAvatar = () => {
    if (!defaultAvatar) {
      return renderGroupAvatarPlaceholder();
    }

    return (
      <View style={styles.groupAvatarImageWrap}>
        {!isGroupAvatarLoaded ? renderGroupAvatarPlaceholder() : null}
        <Image
          source={{ uri: defaultAvatar }}
          style={styles.profileImage}
          onLoadEnd={() => setIsGroupAvatarLoaded(true)}
          onError={() => setIsGroupAvatarLoaded(false)}
        />
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: '#0084ff' }]}>
        <TouchableOpacity style={styles.headerBackButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tùy chọn</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Profile Section */}
        <View style={[styles.profileSection, { backgroundColor: sectionBg }]}>
          <View style={styles.profileAvatarWrapper}>
            {isAloneConversation ? (
              <View style={[styles.profileImage, styles.profileImageInitials, { backgroundColor: '#0084ff' }]}>
                <Ionicons name="cloud-outline" size={40} color="#fff" />
              </View>
            ) : isGroupConversation ? renderGroupProfileAvatar() : (
              defaultAvatar ? (
                <Image source={{ uri: defaultAvatar }} style={styles.profileImage} />
              ) : (
                <View style={[styles.profileImage, styles.profileImageInitials]}>
                  <Text style={styles.profileImageInitialsText}>{profileInitial}</Text>
                </View>
              )
            )}

            {canEditGroupProfile ? (
              <TouchableOpacity
                style={[styles.avatarActionButton, { backgroundColor: isDark ? '#2d3748' : '#fff' }]}
                onPress={handleChangeGroupAvatar}
                disabled={isUpdatingGroupAvatar}
                activeOpacity={0.8}
              >
                {isUpdatingGroupAvatar ? (
                  <ActivityIndicator size="small" color="#0084ff" />
                ) : (
                  <Ionicons name="camera" size={16} color={isDark ? '#e2e8f0' : '#334155'} />
                )}
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.profileNameRow}>
            <Text style={[styles.profileName, { color: textColor }]}>{defaultName}</Text>
            {canEditGroupProfile ? (
              <TouchableOpacity
                style={[styles.nameEditButton, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}
                onPress={() => {
                  setGroupNameInput(conversation?.name || '');
                  setGroupNameModalVisible(true);
                }}
              >
                <Ionicons name="pencil" size={14} color={subTextColor} />
              </TouchableOpacity>
            ) : null}
          </View>

          {isGroupConversation ? (
            <Text style={[styles.groupRoleText, { color: subTextColor }]}>
              Vai trò: {isCreator ? 'Trưởng nhóm' : isDeputy ? 'Phó nhóm' : 'Thành viên'}
            </Text>
          ) : isAloneConversation ? (
            <Text style={[styles.groupRoleText, { color: subTextColor }]}>
              Lưu trữ cá nhân
            </Text>
          ) : null}

          {/* Quick Actions - both DM and Group */}
          <View style={styles.quickActionsContainer}>
            <TouchableOpacity style={styles.quickActionItem} onPress={openMessageSearch}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="search" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Tìm{'\n'}tin nhắn</Text>
            </TouchableOpacity>

            {isGroupConversation ? (
              <TouchableOpacity style={styles.quickActionItem} onPress={openAddMember}>
                <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                  <Ionicons name="person-add-outline" size={22} color={textColor} />
                </View>
                <Text style={[styles.quickActionText, { color: textColor }]}>Thêm{'\n'}thành viên</Text>
              </TouchableOpacity>
            ) : null}

            {!isAloneConversation && (
              <TouchableOpacity style={styles.quickActionItem} onPress={handleToggleMute}>
                <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                  {isTogglingMute ? (
                    <ActivityIndicator size="small" color={textColor} />
                  ) : (
                    <Ionicons name={isMuted ? 'notifications-off-outline' : 'notifications-outline'} size={22} color={textColor} />
                  )}
                </View>
                <Text style={[styles.quickActionText, { color: textColor }]}>{isMuted ? 'Bật\nthông báo' : 'Tắt\nthông báo'}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={styles.quickActionItem} onPress={handleTogglePinConversation}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                {isTogglingPin ? (
                  <ActivityIndicator size="small" color={textColor} />
                ) : (
                  <Ionicons name={isPinnedConversation ? 'pin' : 'pin-outline'} size={22} color={textColor} />
                )}
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>{isPinnedConversation ? 'Bỏ ghim\nhội thoại' : 'Ghim\nhội thoại'}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.quickActionItem} onPress={openQuickReactionPicker}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Text style={styles.quickReactionText}>{activeQuickReaction}</Text>
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Quick{'\n'}reaction</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* DM-only actions: Create group, Rename, Theme - shown ABOVE media sections (hidden for ALONE) */}
        {!isGroupConversation && !isAloneConversation && (
          <>
            <View style={styles.sectionSpacing} />
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              {renderOption('people-outline', 'Tạo nhóm với người này', () => {
                if (!targetUserId) return;

                router.push({
                  pathname: '/(tabs)/messages/create-group',
                  params: {
                    preselectUserId: String(targetUserId),
                  },
                } as any);
              })}
            </View>

            <View style={styles.sectionSpacing} />
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              {renderOption('pencil-outline', 'Đổi biệt danh', () => {
                setNicknameTargetId(null);
                setNicknameInput('');
                setNicknameModalVisible(true);
              })}
              {renderOption('color-palette-outline', 'Đổi chủ đề', openThemePicker)}
            </View>
          </>
        )}
        {/* ALONE: only show theme option */}
        {isAloneConversation && (
          <>
            <View style={styles.sectionSpacing} />
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              {renderOption('color-palette-outline', 'Đổi chủ đề', openThemePicker)}
            </View>
          </>
        )}

        {/* Ảnh/Video Section */}
        <View style={styles.sectionSpacing} />
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          <TouchableOpacity
            style={[styles.sectionHeader, { borderBottomColor: separatorColor }]}
            onPress={() => toggleSection('media')}
            activeOpacity={0.7}
          >
            <Text style={[styles.sectionHeaderText, { color: textColor }]}>Ảnh/Video</Text>
            <Ionicons name={expandedSections.media ? 'chevron-up' : 'chevron-down'} size={20} color={subTextColor} />
          </TouchableOpacity>
          {expandedSections.media && (
            <View style={styles.sectionContent}>
              {mediaPreview.length === 0 ? (
                <Text style={[styles.sectionEmpty, { color: subTextColor }]}>Chưa có ảnh/video được chia sẻ</Text>
              ) : (
                <>
                  <View style={styles.mediaPreviewGrid}>
                    {mediaPreview
                      .flatMap((msg: any) => (msg.attachments || []).map((att: any) => ({ ...att, msgId: msg._id })))
                      .slice(0, 4)
                      .map((att: any, idx: number) => {
                        if (!att?.url) return null;
                        return (
                          <TouchableOpacity
                            key={`${att.msgId}-${idx}`}
                            style={[styles.mediaPreviewThumb, { width: MEDIA_THUMB_SIZE, height: MEDIA_THUMB_SIZE }]}
                            activeOpacity={0.8}
                            onPress={() => att.url && Linking.openURL(att.url)}
                          >
                            <Image source={{ uri: att.url }} style={styles.mediaPreviewImage} />
                          </TouchableOpacity>
                        );
                      })}
                  </View>
                  <TouchableOpacity
                    style={[styles.viewAllBtn, { borderColor: separatorColor }]}
                    onPress={() => router.push(`/(tabs)/messages/${conversationId}/media-storage?initialTab=0` as any)}
                  >
                    <Text style={[styles.viewAllText, { color: textColor }]}>Xem tất cả</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>

        {/* File Section */}
        <View style={styles.sectionSpacing} />
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          <TouchableOpacity
            style={[styles.sectionHeader, { borderBottomColor: separatorColor }]}
            onPress={() => toggleSection('file')}
            activeOpacity={0.7}
          >
            <Text style={[styles.sectionHeaderText, { color: textColor }]}>File</Text>
            <Ionicons name={expandedSections.file ? 'chevron-up' : 'chevron-down'} size={20} color={subTextColor} />
          </TouchableOpacity>
          {expandedSections.file && (
            <View style={styles.sectionContent}>
              {filePreview.length === 0 ? (
                <Text style={[styles.sectionEmpty, { color: subTextColor }]}>Chưa có file được chia sẻ</Text>
              ) : (
                <>
                  {filePreview.slice(0, 3).map((msg: any) => {
                    const att = msg.attachments?.[0];
                    if (!att) return null;
                    const icon = getFileIconInfo(att.fileName);
                    return (
                      <TouchableOpacity
                        key={msg._id}
                        style={[styles.filePreviewRow, { borderBottomColor: separatorColor }]}
                        activeOpacity={0.7}
                        onPress={() => att.url && Linking.openURL(att.url)}
                      >
                        <View style={[styles.filePreviewIcon, { backgroundColor: icon.color + '18' }]}>
                          <Text style={[styles.filePreviewIconText, { color: icon.color }]}>{icon.label}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[{ fontSize: 14, fontWeight: '500', color: textColor }]} numberOfLines={1}>
                            {att.fileName || 'Không có tên'}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                            <Text style={{ fontSize: 12, color: subTextColor }}>{formatFileSize(att.fileSize)}</Text>
                            <Ionicons name="time-outline" size={11} color={subTextColor} style={{ marginLeft: 8, marginRight: 2 }} />
                            <Text style={{ fontSize: 12, color: subTextColor }}>
                              {new Date(msg.createdAt).toLocaleDateString('vi-VN')}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    style={[styles.viewAllBtn, { borderColor: separatorColor }]}
                    onPress={() => router.push(`/(tabs)/messages/${conversationId}/media-storage?initialTab=1` as any)}
                  >
                    <Text style={[styles.viewAllText, { color: textColor }]}>Xem tất cả</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>

        {/* Link Section */}
        <View style={styles.sectionSpacing} />
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          <TouchableOpacity
            style={[styles.sectionHeader, { borderBottomColor: separatorColor }]}
            onPress={() => toggleSection('link')}
            activeOpacity={0.7}
          >
            <Text style={[styles.sectionHeaderText, { color: textColor }]}>Link</Text>
            <Ionicons name={expandedSections.link ? 'chevron-up' : 'chevron-down'} size={20} color={subTextColor} />
          </TouchableOpacity>
          {expandedSections.link && (
            <View style={styles.sectionContent}>
              {linkPreview.length === 0 ? (
                <Text style={[styles.sectionEmpty, { color: subTextColor }]}>Chưa có link được chia sẻ</Text>
              ) : (
                <>
                  {linkPreview.slice(0, 3).map((msg: any) => {
                    const links = extractLinks(msg.content || '');
                    if (links.length === 0) return null;
                    return (
                      <TouchableOpacity
                        key={msg._id}
                        style={[styles.filePreviewRow, { borderBottomColor: separatorColor }]}
                        activeOpacity={0.7}
                        onPress={() => Linking.openURL(links[0] || "")}
                      >
                        <Ionicons name="link-outline" size={20} color="#0084ff" style={{ marginRight: 12 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14, color: '#0084ff' }} numberOfLines={1}>{links[0]}</Text>
                          <Text style={{ fontSize: 12, color: subTextColor, marginTop: 2 }}>
                            {new Date(msg.createdAt).toLocaleDateString('vi-VN')}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    style={[styles.viewAllBtn, { borderColor: separatorColor }]}
                    onPress={() => router.push(`/(tabs)/messages/${conversationId}/media-storage?initialTab=2` as any)}
                  >
                    <Text style={[styles.viewAllText, { color: textColor }]}>Xem tất cả</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>

        {isGroupConversation ? (
          <>
            <View style={styles.sectionSpacing} />

            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              {renderOption(
                'settings-outline',
                'Cài đặt nhóm',
                openGroupSettings,
                false,
                undefined,
                canManageGroupSettings
                  ? 'Bạn có thể chỉnh sửa tất cả thiết lập nhóm.'
                  : 'Chỉ trưởng nhóm/phó nhóm mới được chỉnh sửa thiết lập.',
                true
              )}
              {renderOption('people-outline', `Xem thành viên (${memberCount})`, () => {
                if (!conversationId) return;
                router.push(`/(tabs)/messages/${conversationId}/member-list` as any);
              })}
              {renderOption('color-palette-outline', 'Đổi chủ đề', openThemePicker)}
            </View>

            <View style={styles.sectionSpacing} />

            {/* Group Invite Link */}
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              <View style={[styles.optionItem, { backgroundColor: sectionBg, borderBottomColor: separatorColor }]}>
                <Ionicons name="link-outline" size={24} color={isDark ? '#aaa' : '#666'} style={styles.optionIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optionLabel, { color: textColor }]}>Link nhóm</Text>
                  <Text style={[styles.optionSubLabel, { color: subTextColor }]} numberOfLines={1}>{groupLink}</Text>
                </View>
              </View>
              <View style={styles.inviteLinkActions}>
                <TouchableOpacity style={[styles.inviteLinkBtn, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]} onPress={handleCopyGroupLink}>
                  <Ionicons name="copy-outline" size={18} color={textColor} />
                  <Text style={[styles.inviteLinkBtnText, { color: textColor }]}>Sao chép</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.inviteLinkBtn, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]} onPress={handleShareGroupLink}>
                  <Ionicons name="share-outline" size={18} color={textColor} />
                  <Text style={[styles.inviteLinkBtnText, { color: textColor }]}>Chia sẻ</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.inviteLinkBtn, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]} onPress={openShareLinkModal}>
                  <Ionicons name="chatbubbles-outline" size={18} color={textColor} />
                  <Text style={[styles.inviteLinkBtnText, { color: textColor }]}>Gửi tin</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.sectionSpacing} />

            <View style={[styles.sectionBlock, { backgroundColor: sectionBg, marginBottom: 40 }]}>
              {renderOption(
                'time-outline',
                'Xóa lịch sử trò chuyện',
                isDeletingHistory ? undefined : handleDeleteHistory,
                true,
                isDeletingHistory ? <ActivityIndicator size="small" color="#ff3b30" /> : undefined,
                undefined,
                !isDeletingHistory
              )}
              {renderOption(
                'eye-off-outline',
                'Ẩn cuộc trò chuyện',
                () => handleSetConversationHidden(!isConversationHidden),
                false,
                hiddenConversationSwitch,
                isConversationHidden ? 'Cuộc trò chuyện đang bị ẩn khỏi danh sách của bạn.' : undefined,
                false
              )}
              {renderOption(
                'log-out-outline',
                'Rời nhóm',
                isLeavingGroup ? undefined : handleLeaveGroup,
                true,
                isLeavingGroup ? <ActivityIndicator size="small" color="#ff3b30" /> : undefined,
                isCreator ? 'Chọn người nhận quyền trưởng nhóm trước khi rời.' : undefined,
                !isLeavingGroup
              )}
              {isCreator ? renderOption(
                'trash-outline',
                'Giải tán nhóm',
                isDissolvingGroup ? undefined : handleDissolveGroup,
                true,
                isDissolvingGroup ? <ActivityIndicator size="small" color="#ff3b30" /> : undefined,
                undefined,
                !isDissolvingGroup
              ) : null}
            </View>
          </>
        ) : (
          <>
            <View style={styles.sectionSpacing} />

            <View style={[styles.sectionBlock, { backgroundColor: sectionBg, marginBottom: 40 }]}>
              {renderOption(
                'time-outline',
                'Xóa lịch sử trò chuyện',
                isDeletingHistory ? undefined : handleDeleteHistory,
                true,
                isDeletingHistory ? <ActivityIndicator size="small" color="#ff3b30" /> : undefined,
                undefined,
                !isDeletingHistory
              )}
              {renderOption(
                'eye-off-outline',
                'Ẩn cuộc trò chuyện',
                () => handleSetConversationHidden(!isConversationHidden),
                false,
                hiddenConversationSwitch,
                isConversationHidden ? 'Cuộc trò chuyện đang bị ẩn khỏi danh sách của bạn.' : undefined,
                false
              )}
            </View>
          </>
        )}
      </ScrollView>

      <Modal visible={leaveTransferModalVisible} transparent animationType="fade" onRequestClose={() => !isLeavingGroup && setLeaveTransferModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: sectionBg }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Rời nhóm</Text>
            <Text style={[styles.modalSubtitle, { color: subTextColor }]}>Bạn đang là trưởng nhóm. Chọn người nhận quyền hoặc để hệ thống chọn ngẫu nhiên.</Text>

            <TouchableOpacity
              style={[styles.transferRandomButton, { backgroundColor: isDark ? '#1f2b38' : '#eaf4ff' }]}
              onPress={() => executeLeaveGroup({ transferToRandom: true })}
              disabled={isLeavingGroup}
            >
              {isLeavingGroup ? <ActivityIndicator size="small" color="#0084ff" /> : <Ionicons name="shuffle-outline" size={18} color="#0084ff" />}
              <Text style={styles.transferRandomText}>Chọn ngẫu nhiên</Text>
            </TouchableOpacity>

            <ScrollView style={styles.transferListWrap} showsVerticalScrollIndicator={false}>
              {leaveTransferCandidates.map((participant: any) => {
                const targetId = String(participant?.user?._id || participant?.user || '');
                const firstName = participant?.user?.firstName || '';
                const lastName = participant?.user?.lastName || '';
                const fullName = `${firstName} ${lastName}`.trim() || participant?.user?.username || 'Thành viên';
                const avatarUri = participant?.user?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=random`;
                const selected = selectedTransferUserId === targetId;

                return (
                  <TouchableOpacity
                    key={targetId}
                    style={[
                      styles.transferCandidateRow,
                      {
                        borderColor: selected ? '#0084ff' : (isDark ? '#333' : '#e5e7eb'),
                        backgroundColor: selected ? (isDark ? '#172333' : '#eaf4ff') : 'transparent',
                      },
                    ]}
                    onPress={() => setSelectedTransferUserId(targetId)}
                    disabled={isLeavingGroup}
                  >
                    <Image source={{ uri: avatarUri }} style={styles.transferCandidateAvatar} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.transferCandidateName, { color: textColor }]} numberOfLines={1}>{fullName}</Text>
                      <Text style={[styles.transferCandidateRole, { color: subTextColor }]}>{participant?.isAdmin ? 'Phó nhóm' : 'Thành viên'}</Text>
                    </View>
                    {selected ? <Ionicons name="checkmark-circle" size={22} color="#0084ff" /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => setLeaveTransferModalVisible(false)}
                disabled={isLeavingGroup}
              >
                <Text style={styles.modalButtonCancel}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, (!selectedTransferUserId || isLeavingGroup) && styles.modalButtonDisabled]}
                onPress={() => selectedTransferUserId && executeLeaveGroup({ transferToUserId: selectedTransferUserId })}
                disabled={!selectedTransferUserId || isLeavingGroup}
              >
                <Text style={[styles.modalButtonSave, (!selectedTransferUserId || isLeavingGroup) && styles.modalButtonDisabledText]}>Rời nhóm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={isQuickReactionModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: sectionBg }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Chọn quick reaction</Text>
            <Text style={[styles.modalSubtitle, { color: subTextColor }]}>Biểu tượng cảm xúc xuất hiện nhanh khi phản hồi tin nhắn.</Text>

            <View style={styles.pickerGrid}>
              {QUICK_REACTION_OPTIONS.map((emoji) => {
                const isSelected = activeQuickReaction === emoji;

                return (
                  <TouchableOpacity
                    key={emoji}
                    style={[
                      styles.emojiOption,
                      {
                        borderColor: isSelected ? '#0084ff' : (isDark ? '#444' : '#ddd'),
                        backgroundColor: isSelected ? (isDark ? '#1f2b38' : '#eaf4ff') : 'transparent',
                      },
                    ]}
                    onPress={() => handleChangeQuickReaction(emoji)}
                    disabled={isUpdatingQuickReaction}
                  >
                    <Text style={styles.emojiOptionText}>{emoji}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => setQuickReactionModalVisible(false)}
                disabled={isUpdatingQuickReaction}
              >
                <Text style={styles.modalButtonCancel}>Đóng</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={isThemeModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          {!isCreateThemeModalVisible ? (
            /* === TRANG 1: CHỌN CHỦ ĐỀ === */
            <View style={[styles.modalContent, { backgroundColor: sectionBg }]}>
              <Text style={[styles.modalTitle, { color: textColor }]}>Chọn chủ đề</Text>
              <Text style={[styles.modalSubtitle, { color: subTextColor }]}>Chủ đề sẽ áp dụng cho cuộc trò chuyện hiện tại.</Text>

              <ScrollView style={[styles.themeListWrap, { maxHeight: Dimensions.get('window').height * 0.5 }]} showsVerticalScrollIndicator={false}>
                {/* Nút tạo chủ đề tùy chỉnh */}
                <TouchableOpacity
                  style={[
                    styles.themeOption,
                    {
                      borderColor: isDark ? '#444' : '#ddd',
                      borderStyle: 'dashed',
                      backgroundColor: 'transparent',
                    },
                  ]}
                  onPress={() => {
                    setNewThemeName('Theme của tôi');
                    setNewThemeIcon('🎨');
                    setNewThemeBgType('color');
                    setNewThemeColor('#e5e7eb');
                    setNewThemeImageUri(null);
                    setShowEmojiPicker(false);
                    setGradColor1('#667eea');
                    setGradColor2('#764ba2');
                    setGradAngle(135);
                    setGradStop(50);
                    setCreateThemeModalVisible(true);
                  }}
                >
                  <View style={[styles.themeSwatch, { backgroundColor: isDark ? '#333' : '#f0f0f0', alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name="add" size={14} color={isDark ? '#aaa' : '#666'} />
                  </View>
                  <Text style={[styles.themeName, { color: '#0084ff', fontWeight: '600' }]}>Tạo chủ đề tùy chỉnh</Text>
                </TouchableOpacity>

                {allThemes.map((themeItem) => {
                  const isSelected = selectedThemeId === themeItem.id;

                  return (
                    <TouchableOpacity
                      key={themeItem.id}
                      style={[
                        styles.themeOption,
                        {
                          borderColor: isSelected ? '#0084ff' : (isDark ? '#444' : '#ddd'),
                          backgroundColor: isSelected ? (isDark ? '#1f2b38' : '#eaf4ff') : 'transparent',
                        },
                      ]}
                      onPress={() => setSelectedThemeId(themeItem.id)}
                      disabled={isUpdatingTheme}
                    >
                      {renderThemeSwatch(themeItem)}
                      <Text style={[styles.themeName, { color: textColor }]}>{themeItem.name}</Text>
                      {isSelected ? <Ionicons name="checkmark" size={18} color="#0084ff" /> : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.modalButton}
                  onPress={() => setThemeModalVisible(false)}
                  disabled={isUpdatingTheme}
                >
                  <Text style={styles.modalButtonCancel}>Hủy</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalButton}
                  onPress={handleConfirmTheme}
                  disabled={isUpdatingTheme}
                >
                  <Text style={styles.modalButtonSave}>Xong</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* === TRANG 2: TẠO CHỦ ĐỀ TÙY CHỈNH === */
            <View style={[styles.createThemeModal, { backgroundColor: sectionBg }]}>
              <View style={styles.createThemeHeader}>
                <TouchableOpacity onPress={() => setCreateThemeModalVisible(false)} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="arrow-back" size={22} color={textColor} />
                  <Text style={[{ color: textColor, fontSize: 14, marginLeft: 6 }]}>Quay lại</Text>
                </TouchableOpacity>
                <Text style={[styles.modalTitle, { color: textColor, marginBottom: 0, flex: 1, textAlign: 'center' }]}>Tạo chủ đề mới</Text>
                <TouchableOpacity onPress={() => { setCreateThemeModalVisible(false); setThemeModalVisible(false); }}>
                  <Ionicons name="close" size={24} color={subTextColor} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.modalSubtitle, { color: subTextColor }]}>Tùy chỉnh chủ đề riêng cho cuộc trò chuyện của bạn.</Text>

              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: Dimensions.get('window').height * 0.55 }}>
                {/* Tên chủ đề */}
                <Text style={[styles.createThemeLabel, { color: textColor }]}>Tên chủ đề</Text>
                <TextInput
                  style={[styles.modalInput, { backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor, marginBottom: 16 }]}
                  value={newThemeName}
                  onChangeText={setNewThemeName}
                  placeholder="Nhập tên chủ đề"
                  placeholderTextColor={subTextColor}
                />

                {/* Biểu tượng */}
                <Text style={[styles.createThemeLabel, { color: textColor }]}>Biểu tượng (Emoji)</Text>
                <TouchableOpacity
                  style={[styles.createThemeIconBtn, { borderColor: isDark ? '#444' : '#ddd', backgroundColor: isDark ? '#333' : '#f8f9fa' }]}
                  onPress={() => setShowEmojiPicker(!showEmojiPicker)}
                >
                  <Text style={{ fontSize: 32 }}>{newThemeIcon}</Text>
                  <Text style={[{ fontSize: 13, color: subTextColor, marginTop: 4 }]}>Nhấn để đổi</Text>
                </TouchableOpacity>

                {showEmojiPicker && (
                  <View style={styles.emojiPickerGrid}>
                    {THEME_EMOJI_OPTIONS.map((emoji) => (
                      <TouchableOpacity
                        key={emoji}
                        style={[
                          styles.emojiPickerItem,
                          {
                            borderColor: newThemeIcon === emoji ? '#0084ff' : (isDark ? '#444' : '#ddd'),
                            backgroundColor: newThemeIcon === emoji ? (isDark ? '#1f2b38' : '#eaf4ff') : 'transparent',
                          },
                        ]}
                        onPress={() => {
                          setNewThemeIcon(emoji);
                          setShowEmojiPicker(false);
                        }}
                      >
                        <Text style={{ fontSize: 22 }}>{emoji}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Chế độ nền */}
                <Text style={[styles.createThemeLabel, { color: textColor, marginTop: 16 }]}>Nền chủ đề</Text>
                <View style={styles.createThemeBgTypeRow}>
                  <TouchableOpacity
                    style={[styles.createThemeBgTypeBtn, { backgroundColor: newThemeBgType === 'color' ? '#0084ff' : (isDark ? '#333' : '#f0f0f0') }]}
                    onPress={() => setNewThemeBgType('color')}
                  >
                    <Text style={{ color: newThemeBgType === 'color' ? '#fff' : textColor, fontWeight: '600', fontSize: 12 }}>Đơn sắc</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.createThemeBgTypeBtn, { backgroundColor: newThemeBgType === 'gradient' ? '#0084ff' : (isDark ? '#333' : '#f0f0f0') }]}
                    onPress={() => setNewThemeBgType('gradient')}
                  >
                    <Text style={{ color: newThemeBgType === 'gradient' ? '#fff' : textColor, fontWeight: '600', fontSize: 12 }}>Chuyển sắc</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.createThemeBgTypeBtn, { backgroundColor: newThemeBgType === 'image' ? '#0084ff' : (isDark ? '#333' : '#f0f0f0') }]}
                    onPress={() => setNewThemeBgType('image')}
                  >
                    <Text style={{ color: newThemeBgType === 'image' ? '#fff' : textColor, fontWeight: '600', fontSize: 12 }}>Hình ảnh</Text>
                  </TouchableOpacity>
                </View>

                {/* === ĐƠN SẮC === */}
                {newThemeBgType === 'color' && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={[styles.createThemeLabel, { color: subTextColor, fontSize: 12, marginBottom: 8 }]}>Bảng màu đề xuất</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
                      {COLOR_PALETTES.map((p, idx) => (
                        <View key={idx} style={{ marginRight: 12, alignItems: 'center' }}>
                          <View style={{ flexDirection: 'row', gap: 4 }}>
                            {p.colors.map((c, cIdx) => (
                              <TouchableOpacity
                                key={cIdx}
                                style={[styles.paletteCircle, { backgroundColor: c }]}
                                onPress={() => setNewThemeColor(c)}
                              />
                            ))}
                          </View>
                          <Text style={{ fontSize: 10, color: subTextColor, marginTop: 4 }}>{p.name}</Text>
                        </View>
                      ))}
                    </ScrollView>

                    <View style={styles.colorPickerGrid}>
                      {[
                        '#e5e7eb', '#fecaca', '#fed7aa', '#fde68a', '#bbf7d0',
                        '#bae6fd', '#c7d2fe', '#e9d5ff', '#fbcfe8', '#fca5a5',
                        '#fdba74', '#fcd34d', '#86efac', '#7dd3fc', '#a5b4fc',
                        '#d8b4fe', '#f9a8d4', '#ef4444', '#f97316', '#eab308',
                        '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#1a1a2e',
                      ].map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[styles.colorPickerItem, { backgroundColor: c }, newThemeColor === c && styles.colorPickerItemSelected]}
                          onPress={() => setNewThemeColor(c)}
                        />
                      ))}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 }}>
                      <View style={[styles.colorPreviewBox, { backgroundColor: newThemeColor }]} />
                      <TextInput
                        style={[styles.colorHexInput, { backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor }]}
                        value={newThemeColor}
                        onChangeText={setNewThemeColor}
                        placeholder="#HEXCODE"
                        placeholderTextColor={subTextColor}
                      />
                    </View>
                  </View>
                )}

                {/* === CHUYỂN SẮC === */}
                {newThemeBgType === 'gradient' && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={[styles.createThemeLabel, { color: subTextColor, fontSize: 12, marginBottom: 8 }]}>Mẫu gradient phổ biến</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
                      {GRADIENT_SAMPLES.map((s, idx) => (
                        <TouchableOpacity
                          key={idx}
                          onPress={() => {
                            setGradColor1(s.colors[0]);
                            setGradColor2(s.colors[1]);
                          }}
                          style={{ marginRight: 12, alignItems: 'center' }}
                        >
                          <LinearGradient
                            colors={s.colors as [string, string]}
                            style={styles.gradientSampleSquare}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                          />
                          <Text style={{ fontSize: 10, color: subTextColor, marginTop: 4 }}>{s.name}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>

                    <Text style={[styles.createThemeLabel, { color: textColor }]}>Tùy chỉnh màu sắc</Text>
                    <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, color: subTextColor, marginBottom: 4 }}>Màu bắt đầu</Text>
                        <View style={styles.colorPickerGrid}>
                          {['#667eea', '#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#06b6d4', '#14b8a6'].map((c) => (
                            <TouchableOpacity key={`g1-${c}`} style={[styles.colorPickerItem, { backgroundColor: c, width: 26, height: 26, borderRadius: 13 }, gradColor1 === c && styles.colorPickerItemSelected]} onPress={() => setGradColor1(c)} />
                          ))}
                        </View>
                        <TextInput
                          style={[styles.modalInput, { height: 36, paddingVertical: 0, marginTop: 8, fontSize: 12, backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor }]}
                          value={gradColor1}
                          onChangeText={setGradColor1}
                          placeholder="#Hex"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, color: subTextColor, marginBottom: 4 }}>Màu kết thúc</Text>
                        <View style={styles.colorPickerGrid}>
                          {['#764ba2', '#fecaca', '#fed7aa', '#fde68a', '#bbf7d0', '#bae6fd', '#c7d2fe', '#e9d5ff', '#fbcfe8', '#1a1a2e'].map((c) => (
                            <TouchableOpacity key={`g2-${c}`} style={[styles.colorPickerItem, { backgroundColor: c, width: 26, height: 26, borderRadius: 13 }, gradColor2 === c && styles.colorPickerItemSelected]} onPress={() => setGradColor2(c)} />
                          ))}
                        </View>
                        <TextInput
                          style={[styles.modalInput, { height: 36, paddingVertical: 0, marginTop: 8, fontSize: 12, backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor }]}
                          value={gradColor2}
                          onChangeText={setGradColor2}
                          placeholder="#Hex"
                        />
                      </View>
                    </View>

                    <Text style={[styles.createThemeLabel, { color: textColor }]}>Hướng đổ màu & Tỉ lệ</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                      {[
                        { angle: 0, label: '↑' }, { angle: 45, label: '↗' },
                        { angle: 90, label: '→' }, { angle: 135, label: '↘' },
                        { angle: 180, label: '↓' }, { angle: 225, label: '↙' },
                        { angle: 270, label: '←' }, { angle: 315, label: '↖' },
                      ].map(({ angle, label }) => (
                        <TouchableOpacity
                          key={`angle-${angle}`}
                          style={{
                            width: 36, height: 36, borderRadius: 18,
                            alignItems: 'center', justifyContent: 'center',
                            backgroundColor: gradAngle === angle ? '#0084ff' : (isDark ? '#333' : '#f0f0f0')
                          }}
                          onPress={() => setGradAngle(angle)}
                        >
                          <Text style={{ fontSize: 16, color: gradAngle === angle ? '#fff' : textColor }}>{label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <View style={{ marginBottom: 12 }}>
                      <Text style={{ fontSize: 11, color: subTextColor, marginBottom: 6 }}>Tỉ lệ: {gradStop}% — {100 - gradStop}%</Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {[20, 35, 50, 65, 80].map((v) => (
                          <TouchableOpacity key={`stop-${v}`} style={[styles.createThemeBgTypeBtn, { backgroundColor: gradStop === v ? '#0084ff' : (isDark ? '#333' : '#f0f0f0'), paddingVertical: 6 }]} onPress={() => setGradStop(v)}>
                            <Text style={{ color: gradStop === v ? '#fff' : textColor, fontSize: 11, fontWeight: '600' }}>{v}%</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>

                    <Text style={[styles.createThemeLabel, { color: textColor }]}>Xem trước kết quả</Text>
                    <LinearGradient
                      colors={[gradColor1, gradColor2] as [string, string]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: gradAngle === 90 || gradAngle === 45 || gradAngle === 135 ? 1 : 0, y: gradAngle === 180 || gradAngle === 135 || gradAngle === 225 ? 1 : 0 }}
                      style={{ width: '100%', height: 64, borderRadius: 14, marginBottom: 4 }}
                    />
                    <Text style={{ fontSize: 10, color: subTextColor, fontFamily: 'monospace', textAlign: 'center' }}>
                      {gradColor1} → {gradColor2} ({gradAngle}°)
                    </Text>
                  </View>
                )}

                {/* === HÌNH ẢNH === */}
                {newThemeBgType === 'image' && (
                  <View style={{ marginTop: 12 }}>
                    {newThemeImageUri ? (
                      <View>
                        <Image source={{ uri: newThemeImageUri }} style={styles.createThemeImagePreview} />
                        <TouchableOpacity style={styles.createThemeRemoveImage} onPress={() => setNewThemeImageUri(null)}>
                          <Ionicons name="close-circle" size={28} color="#ff3b30" />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={[styles.createThemeUploadArea, { borderColor: isDark ? '#444' : '#ccc', backgroundColor: isDark ? '#1a1a1a' : '#f9fafb' }]}
                        onPress={async () => {
                          const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [9, 16], quality: 0.8 });
                          if (!result.canceled && result.assets?.[0]) setNewThemeImageUri(result.assets[0].uri);
                        }}
                      >
                        <Ionicons name="cloud-upload-outline" size={36} color={subTextColor} />
                        <Text style={[{ fontSize: 14, fontWeight: '500', color: textColor, marginTop: 8 }]}>Nhấn để chọn ảnh nền</Text>
                        <Text style={[{ fontSize: 12, color: subTextColor, marginTop: 4 }]}>Hỗ trợ JPG, PNG (Tối đa 10MB)</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </ScrollView>

              <View style={[styles.modalButtons, { marginTop: 16 }]}>
                <TouchableOpacity style={styles.modalButton} onPress={() => setCreateThemeModalVisible(false)} disabled={isCreatingTheme}>
                  <Text style={styles.modalButtonCancel}>Quay lại</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, { backgroundColor: '#0084ff', borderRadius: 8, paddingHorizontal: 20 }]}
                  onPress={async () => {
                    if (!newThemeName.trim()) { appAlert('Lỗi', 'Vui lòng nhập tên chủ đề.'); return; }
                    setIsCreatingTheme(true);
                    try {
                      let finalBackground = newThemeColor;
                      if (newThemeBgType === 'gradient') {
                        finalBackground = buildGradient(gradAngle, gradColor1, gradColor2, gradStop);
                      } else if (newThemeBgType === 'image' && newThemeImageUri) {
                        const uploadResult = await uploadService.uploadSingleFile({ uri: newThemeImageUri, name: `theme_bg_${Date.now()}.jpg`, type: 'image/jpeg' }, 'background');
                        finalBackground = `url('${uploadResult.url}')`;
                      }
                      const created = await themeService.createCustomTheme({ name: newThemeName.trim(), icon: newThemeIcon, background: finalBackground });
                      if (created) {
                        const refreshed = await themeService.getAllAvailableThemes();
                        setDbThemes(refreshed);
                        setSelectedThemeId(created.id);
                        setCreateThemeModalVisible(false);
                        appAlert('Thành công', `Chủ đề "${created.name}" đã được tạo!`);
                      } else {
                        appAlert('Lỗi', 'Không thể tạo chủ đề. Vui lòng thử lại.');
                      }
                    } catch (err: any) {
                      console.error('[CreateTheme] Error:', err?.response?.status, err?.response?.data || err?.message || err);
                      const errMsg = err?.response?.data?.message
                        ? (Array.isArray(err.response.data.message) ? err.response.data.message.join(', ') : err.response.data.message)
                        : (err?.message || 'Có lỗi xảy ra khi tạo chủ đề.');
                      appAlert('Lỗi', errMsg);
                    } finally {
                      setIsCreatingTheme(false);
                    }
                  }}
                  disabled={isCreatingTheme || !newThemeName.trim()}
                >
                  {isCreatingTheme ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={[styles.modalButtonSave, { color: '#fff' }]}>Lưu Chủ Đề</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* Nickname Modal */}
      <Modal visible={isNicknameModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: sectionBg }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Đổi biệt danh</Text>

            {/* Target selector */}
            <View style={{ marginBottom: 12 }}>
              <TouchableOpacity
                style={[styles.nicknameTargetRow, {
                  backgroundColor: nicknameTargetId === targetUserId ? '#e5efff' : (isDark ? '#333' : '#f5f5f5'),
                  borderColor: nicknameTargetId === targetUserId ? '#1d4ed8' : 'transparent',
                }]}
                onPress={() => {
                  setNicknameTargetId(targetUserId);
                  setNicknameInput(activeNickname || '');
                }}
              >
                <Ionicons name={nicknameTargetId === targetUserId ? 'radio-button-on' : 'radio-button-off'} size={20} color={nicknameTargetId === targetUserId ? '#1d4ed8' : subTextColor} />
                <Text style={[{ marginLeft: 8, fontSize: 14 }, { color: textColor }]}>
                  {otherParticipant ? `${otherParticipant.firstName || ''} ${otherParticipant.lastName || ''}`.trim() : name || 'Đối phương'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.nicknameTargetRow, {
                  backgroundColor: nicknameTargetId === user?._id ? '#e5efff' : (isDark ? '#333' : '#f5f5f5'),
                  borderColor: nicknameTargetId === user?._id ? '#1d4ed8' : 'transparent',
                  marginTop: 6,
                }]}
                onPress={() => {
                  setNicknameTargetId(user?._id || null);
                  setNicknameInput('');
                }}
              >
                <Ionicons name={nicknameTargetId === user?._id ? 'radio-button-on' : 'radio-button-off'} size={20} color={nicknameTargetId === user?._id ? '#1d4ed8' : subTextColor} />
                <Text style={[{ marginLeft: 8, fontSize: 14 }, { color: textColor }]}>Chính mình</Text>
              </TouchableOpacity>
            </View>

            {nicknameTargetId && (
              <TextInput
                style={[styles.modalInput, { backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor }]}
                value={nicknameInput}
                onChangeText={setNicknameInput}
                placeholder="Nhập biệt danh"
                placeholderTextColor={subTextColor}
                autoFocus
              />
            )}
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setIsLoading(false);
                  clearNicknamePendingState();
                  setNicknameModalVisible(false);
                }}
              >
                <Text style={styles.modalButtonCancel}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalButton} onPress={handleChangeNickname} disabled={isLoading || !nicknameTargetId}>
                {isLoading ? <ActivityIndicator size="small" color="#0084ff" /> : <Text style={[styles.modalButtonSave, !nicknameTargetId && { opacity: 0.4 }]}>Lưu</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Group Name Edit Modal */}
      <Modal visible={isGroupNameModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: sectionBg }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Đổi tên nhóm</Text>
            <Text style={[styles.modalSubtitle, { color: subTextColor }]}>Tên nhóm sẽ được hiển thị cho tất cả thành viên.</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor }]}
              value={groupNameInput}
              onChangeText={setGroupNameInput}
              placeholder="Nhập tên nhóm mới"
              placeholderTextColor={subTextColor}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButton} onPress={() => setGroupNameModalVisible(false)} disabled={isUpdatingGroupName}>
                <Text style={styles.modalButtonCancel}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalButton} onPress={handleChangeGroupName} disabled={isUpdatingGroupName || !groupNameInput.trim()}>
                {isUpdatingGroupName ? <ActivityIndicator size="small" color="#0084ff" /> : <Text style={styles.modalButtonSave}>Lưu</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Share Link to Conversations Modal */}
      <Modal visible={isShareLinkModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.createGroupModal, { backgroundColor: sectionBg }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Chia sẻ link nhóm</Text>
            <Text style={[styles.modalSubtitle, { color: subTextColor }]}>
              Chọn cuộc trò chuyện để gửi link mời vào nhóm
            </Text>

            <TextInput
              style={[styles.modalInput, { backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor, marginBottom: 8 }]}
              placeholder="Tìm kiếm..."
              placeholderTextColor={subTextColor}
              value={shareLinkSearch}
              onChangeText={setShareLinkSearch}
            />

            {shareLinkSelected.length > 0 && (
              <Text style={[{ fontSize: 12, color: subTextColor, marginBottom: 8 }]}>
                Đã chọn: {shareLinkSelected.length} cuộc trò chuyện
              </Text>
            )}

            {shareLinkLoading ? (
              <ActivityIndicator size="small" color="#0084ff" style={{ marginVertical: 20 }} />
            ) : (
              <FlatList
                data={shareLinkConversations.filter((c: any) => {
                  const q = shareLinkSearch.trim().toLowerCase();
                  if (!q) return true;
                  const cName = getConversationDisplayName(c).toLowerCase();
                  return cName.includes(q);
                })}
                keyExtractor={(item: any) => item._id}
                style={{ maxHeight: 300 }}
                renderItem={({ item: conv }: any) => {
                  const isSelected = shareLinkSelected.includes(conv._id);
                  const cName = getConversationDisplayName(conv);
                  const cAvatar = conv.avatar || conv.participants?.find((p: any) => String(p?.user?._id || '') !== user?._id)?.user?.avatar;
                  return (
                    <TouchableOpacity
                      style={[styles.friendPickerRow, { borderBottomColor: separatorColor }]}
                      onPress={() => {
                        setShareLinkSelected((prev: string[]) =>
                          isSelected ? prev.filter((id: string) => id !== conv._id) : [...prev, conv._id]
                        );
                      }}
                      activeOpacity={0.7}
                    >
                      {cAvatar ? (
                        <Image source={{ uri: cAvatar }} style={styles.friendPickerAvatar} />
                      ) : (
                        <View style={[styles.friendPickerAvatar, { backgroundColor: '#e5efff', alignItems: 'center', justifyContent: 'center' }]}>
                          <Text style={{ fontSize: 16, fontWeight: '700', color: '#1d4ed8' }}>{(cName || 'C').charAt(0).toUpperCase()}</Text>
                        </View>
                      )}
                      <Text style={[styles.friendPickerName, { color: textColor }]}>{cName}</Text>
                      <Ionicons
                        name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={24}
                        color={isSelected ? '#0084ff' : subTextColor}
                      />
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <Text style={[{ textAlign: 'center', color: subTextColor, marginVertical: 20, fontSize: 13 }]}>
                    Không có cuộc trò chuyện nào
                  </Text>
                }
              />
            )}

            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButton} onPress={() => setShareLinkModalVisible(false)} disabled={shareLinkSending}>
                <Text style={styles.modalButtonCancel}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={handleShareLinkToConversations}
                disabled={shareLinkSending || shareLinkSelected.length === 0}
              >
                {shareLinkSending ? <ActivityIndicator size="small" color="#0084ff" /> : (
                  <Text style={[styles.modalButtonSave, shareLinkSelected.length === 0 && { opacity: 0.4 }]}>
                    Gửi ({shareLinkSelected.length})
                  </Text>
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
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  headerBackButton: {
    padding: 8,
    width: 44,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  profileSection: {
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 20,
  },
  profileAvatarWrapper: {
    position: 'relative',
    marginBottom: 12,
  },
  groupAvatarImageWrap: {
    width: 90,
    height: 90,
    borderRadius: 45,
    overflow: 'hidden',
  },
  profileImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
  },
  profileImageInitials: {
    backgroundColor: '#e5efff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileImageInitialsText: {
    fontSize: 36,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  groupAvatarFallbackLarge: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupCompositeAvatarLarge: {
    width: 90,
    height: 90,
    borderRadius: 45,
    position: 'relative',
    backgroundColor: 'transparent',
  },
  groupCompositeAvatarItemLarge: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#fff',
    backgroundColor: 'transparent',
  },
  groupCompositeCountLarge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#8f99a6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  groupCompositeCountTextLarge: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  avatarActionButton: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#d1d5db',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  profileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  groupRoleText: {
    fontSize: 13,
    marginBottom: 16,
    fontWeight: '500',
  },
  profileName: {
    fontSize: 20,
    fontWeight: '700',
  },
  nameEditButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  quickActionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    width: '100%',
    paddingHorizontal: 20,
  },
  quickActionItem: {
    alignItems: 'center',
    width: 70,
  },
  quickActionIconBg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickActionText: {
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
  },
  quickReactionText: {
    fontSize: 22,
  },
  sectionSpacing: {
    height: 8,
  },
  sectionBlock: {
    paddingVertical: 0,
  },
  groupDescriptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  groupDescriptionIcon: {
    marginRight: 12,
  },
  groupDescriptionText: {
    fontSize: 18,
    fontWeight: '500',
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionIcon: {
    width: 38,
  },
  optionTextContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  optionLabel: {
    fontSize: 16,
  },
  optionSubLabel: {
    fontSize: 13,
    marginTop: 2,
  },
  mediaPreviewContainer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    flexDirection: 'row',
  },
  mediaPlaceholder: {
    width: 65,
    height: 65,
    borderRadius: 8,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaMoreButton: {
    width: 65,
    height: 65,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionHeaderText: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  sectionEmpty: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 16,
  },
  mediaPreviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  mediaPreviewThumb: {
    borderRadius: 6,
    overflow: 'hidden',
  },
  mediaPreviewImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#e5e7eb',
  },
  filePreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  filePreviewIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  filePreviewIconText: {
    fontSize: 11,
    fontWeight: '800',
  },
  viewAllBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalContent: {
    width: '100%',
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 13,
    marginBottom: 16,
  },
  modalInput: {
    padding: 12,
    borderRadius: 8,
    fontSize: 16,
    marginBottom: 20,
  },
  pickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4,
    marginBottom: 16,
  },
  emojiOption: {
    width: '23%',
    marginRight: '2%',
    marginBottom: 10,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  emojiOptionText: {
    fontSize: 23,
  },
  themeListWrap: {
    marginTop: 4,
    marginBottom: 16,
  },
  themeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  themeSwatch: {
    width: 18,
    height: 18,
    borderRadius: 9,
    marginRight: 10,
  },
  themeName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  modalButton: {
    marginLeft: 20,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  modalButtonCancel: {
    color: '#888',
    fontSize: 16,
    fontWeight: '600',
  },
  modalButtonSave: {
    color: '#0084ff',
    fontSize: 16,
    fontWeight: '600',
  },
  modalButtonDisabled: {
    opacity: 0.45,
  },
  modalButtonDisabledText: {
    color: '#9aa0a6',
  },
  transferRandomButton: {
    marginTop: 14,
    marginBottom: 12,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  transferRandomText: {
    color: '#0084ff',
    fontSize: 15,
    fontWeight: '700',
  },
  transferListWrap: {
    maxHeight: 260,
    marginBottom: 16,
  },
  transferCandidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  transferCandidateAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginRight: 10,
  },
  transferCandidateName: {
    fontSize: 14,
    fontWeight: '700',
  },
  transferCandidateRole: {
    marginTop: 2,
    fontSize: 12,
  },
  nicknameTargetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  inviteLinkActions: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 10,
  },
  inviteLinkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  inviteLinkBtnText: {
    fontSize: 14,
    fontWeight: '500',
  },
  createGroupModal: {
    width: '90%',
    maxHeight: '80%',
    borderRadius: 16,
    padding: 20,
  },
  friendPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  friendPickerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
    backgroundColor: '#e5e7eb',
  },
  friendPickerName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  // Custom theme creator styles
  createThemeModal: {
    width: '92%',
    maxHeight: '85%',
    borderRadius: 16,
    padding: 20,
  },
  createThemeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  createThemeLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  createThemeIconBtn: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emojiPickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  emojiPickerItem: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createThemeBgTypeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  createThemeBgTypeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  colorPickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorPickerItem: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorPickerItemSelected: {
    borderColor: '#0084ff',
    borderWidth: 3,
  },
  colorPreviewBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  colorHexInput: {
    flex: 1,
    padding: 8,
    borderRadius: 8,
    fontSize: 14,
    fontFamily: 'monospace',
  },
  createThemeUploadArea: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createThemeImagePreview: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    resizeMode: 'cover',
  },
  createThemeRemoveImage: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  paletteCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
  },
  gradientSampleSquare: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
  },
});
