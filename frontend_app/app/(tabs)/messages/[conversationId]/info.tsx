import { conversationService } from '@/src/services/conversationService';
import { chatSocket } from '@/src/socket/chat.socket';
import { emitConversationDeleted } from '@/src/socket/message-emitter';
import { useAuthStore } from '@/src/store/useAuthStore';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

type GroupSettingsState = {
  allowMembersToAdd: boolean;
};

const DEFAULT_GROUP_SETTINGS: GroupSettingsState = {
  allowMembersToAdd: true,
};

const QUICK_REACTION_OPTIONS = ['👍', '❤️', '😂', '😮', '😢', '😡', '🔥', '👏'];

const THEME_OPTIONS = [
  { id: 'default', name: 'Mặc định', color: '#0084ff' },
  { id: 'sunset', name: 'Hoàng hôn', color: '#ff7a18' },
  { id: 'forest', name: 'Rừng xanh', color: '#2e8b57' },
  { id: 'rose', name: 'Hồng', color: '#d63384' },
  { id: 'lavender', name: 'Lavender', color: '#7f5af0' },
  { id: 'slate', name: 'Slate', color: '#475569' },
];

function extractGroupSettings(rawConversation: any): GroupSettingsState {
  const source = rawConversation?.settings || {};
  return {
    allowMembersToAdd: source.allowMembersToAdd !== false,
  };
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
  const [groupSettings, setGroupSettings] = useState<GroupSettingsState>(DEFAULT_GROUP_SETTINGS);

  const [isNicknameModalVisible, setNicknameModalVisible] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');
  const [isQuickReactionModalVisible, setQuickReactionModalVisible] = useState(false);
  const [isThemeModalVisible, setThemeModalVisible] = useState(false);
  const [isUpdatingQuickReaction, setUpdatingQuickReaction] = useState(false);
  const [isUpdatingTheme, setUpdatingTheme] = useState(false);

  const [isLeavingGroup, setIsLeavingGroup] = useState(false);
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
          appAlert('Không thể truy cập', 'Bạn đã rời nhóm hoặc không còn là thành viên của nhóm này.', [
            {
              text: 'OK',
              onPress: () => {
                router.dismissAll();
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
        if (data.conversationId === conversationId) {
          setConversation((prev: any) => {
            if (!prev) return prev;
            return {
              ...prev,
              participants: prev.participants.map((p: any) =>
                p.user._id === data.targetUserId ? { ...p, nickname: data.nickname } : p
              )
            };
          });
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

  const otherParticipantParams = conversation?.participants?.find((p: any) => p.user._id !== user?._id);
  const otherParticipant = otherParticipantParams?.user;
  const activeNickname = otherParticipantParams?.nickname;
  const targetUserId = otherParticipant?._id;
  const routeSaysGroup = String(isGroup || '').toLowerCase() === 'true';
  const isGroupConversation = Boolean(routeSaysGroup || conversation?.isGroup || conversation?.type === 'GROUP');
  const currentUserId = String(user?._id || '');
  const creatorId = String(conversation?.creator?._id || conversation?.creator || '');
  const currentParticipant = conversation?.participants?.find(
    (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
  );
  const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);
  const isDeputy = Boolean(currentParticipant?.isAdmin) && !isCreator;
  const canManageGroupSettings = isGroupConversation && (isCreator || isDeputy);
  const canAddMembers = !isGroupConversation
    ? false
    : (isCreator || isDeputy || groupSettings.allowMembersToAdd);
  const canChangeThemeAndReaction = true; // Both DM and group can change theme/reaction
  const memberCount = conversation?.participants?.length || 1;
  const activeGroupParticipants = (conversation?.participants || []).filter(
    (p: any) => !p?.leftAt && !p?.kickedAt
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
  const groupCode = String(conversationId || '').slice(-8) || 'uajpwk203';
  const groupLink = `https://zalo.me/g/${groupCode}`;
  const activeQuickReaction = conversation?.quickReaction || '👍';
  const activeThemeId = String(conversation?.theme || 'default');
  const activeTheme = THEME_OPTIONS.find((item) => item.id === activeThemeId);

  const defaultName = isGroupConversation
    ? (conversation?.name || conversation?.nickname || name || 'Nhóm mới')
    : (activeNickname || name || (otherParticipant ? `${otherParticipant.firstName} ${otherParticipant.lastName}` : 'Đang tải...'));
  const groupAvatar = conversation?.avatar || routeAvatar || '';
  const defaultAvatar = isGroupConversation
    ? groupAvatar
    : (routeAvatar || otherParticipant?.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=default');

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
    if (!targetUserId) {
      appAlert('Lỗi', 'Không tìm thấy thông tin người dùng.');
      return;
    }
    setIsLoading(true);
    chatSocket.changeNickname({
      conversationId,
      targetUserId,
      nickname: nicknameInput.trim(),
    }, (res: any) => {
      setIsLoading(false);
      setNicknameModalVisible(false);
      if (res && !res.success) {
        appAlert('Lỗi', res.error || 'Cập nhật biệt danh thất bại.');
      }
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

  const handleDeleteConversation = () => {
    appAlert(
      'Xóa lịch sử trò chuyện',
      'Bạn có chắc chắn muốn xóa toàn bộ lịch sử trò chuyện này không? Hành động này không thể hoàn tác.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            chatSocket.deleteConversation(conversationId, (res: any) => {
              if (res && !res.success) {
                appAlert('Lỗi', res.error || 'Xóa cuộc trò chuyện thất bại.');
              } else {
                // Return to messages list and remove this screen from history
                router.dismissAll();
                router.replace('/(tabs)/messages');
              }
            });
          }
        }
      ]
    );
  };

  const handleLeaveGroup = () => {
    if (!conversationId) return;

    if (isCreator) {
      appAlert(
        'Không thể rời nhóm',
        'Bạn đang là trưởng nhóm. Vui lòng chuyển quyền trưởng nhóm cho một thành viên khác trước khi rời nhóm.'
      );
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
          onPress: () => {
            setIsLeavingGroup(true);
            chatSocket.leaveGroup(String(conversationId), (res: any) => {
              setIsLeavingGroup(false);

              if (res && !res.success) {
                appAlert('Lỗi', res.error || 'Rời nhóm thất bại.');
                return;
              }

              emitConversationDeleted({ conversationId: String(conversationId) });
              router.dismissAll();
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

  const handleCopyGroupLink = async () => {
    try {
      await Clipboard.setStringAsync(groupLink);
      appAlert('Đã sao chép', 'Link nhóm đã được sao chép vào clipboard.');
    } catch {
      appAlert('Lỗi', 'Không thể sao chép link.');
    }
  };

  const handleShareGroupLink = async () => {
    try {
      await Share.share({
        message: `Tham gia nhóm "${defaultName}": ${groupLink}`,
        url: groupLink,
      });
    } catch {
      // User cancelled share
    }
  };

  // Colors
  const bgColor = isDark ? '#000' : '#f4f5f7';
  const sectionBg = isDark ? '#1a1a1a' : '#fff';
  const textColor = isDark ? '#fff' : '#000';
  const subTextColor = isDark ? '#aaa' : '#888';
  const separatorColor = isDark ? '#333' : '#e5e5e5';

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
            {isGroupConversation ? renderGroupProfileAvatar() : <Image source={{ uri: defaultAvatar }} style={styles.profileImage} />}
          </View>

          <View style={styles.profileNameRow}>
            <Text style={[styles.profileName, { color: textColor }]}>{defaultName}</Text>
            {isGroupConversation && (isCreator || isDeputy || conversation?.settings?.allowMembersToChangeName !== false) ? (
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
          ) : null}

          {/* Quick Actions - both DM and Group */}
          <View style={styles.quickActionsContainer}>
            {isGroupConversation ? (
              <TouchableOpacity style={styles.quickActionItem} onPress={openAddMember}>
                <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                  <Ionicons name="person-add-outline" size={22} color={textColor} />
                </View>
                <Text style={[styles.quickActionText, { color: textColor }]}>Thêm{'\n'}thành viên</Text>
              </TouchableOpacity>
            ) : null}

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
              </View>
            </View>

            <View style={styles.sectionSpacing} />

            <View style={[styles.sectionBlock, { backgroundColor: sectionBg, marginBottom: 40 }]}>
              {renderOption('trash-outline', 'Xóa lịch sử trò chuyện', handleDeleteConversation, true)}
              {renderOption(
                'log-out-outline',
                'Rời nhóm',
                isLeavingGroup ? undefined : handleLeaveGroup,
                true,
                isLeavingGroup ? <ActivityIndicator size="small" color="#ff3b30" /> : undefined,
                undefined,
                !isLeavingGroup
              )}
            </View>
          </>
        ) : (
          <>
            <View style={styles.sectionSpacing} />

            <View style={[styles.sectionBlock, { backgroundColor: sectionBg, marginBottom: 40 }]}>
              {renderOption('pencil-outline', 'Đổi tên gợi nhớ', () => {
                setNicknameInput(activeNickname || '');
                setNicknameModalVisible(true);
              })}
              {renderOption('color-palette-outline', 'Đổi chủ đề', openThemePicker)}
              {renderOption('trash-outline', 'Xóa lịch sử trò chuyện', handleDeleteConversation, true)}
            </View>
          </>
        )}
      </ScrollView>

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
          <View style={[styles.modalContent, { backgroundColor: sectionBg }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Chọn chủ đề</Text>
            <Text style={[styles.modalSubtitle, { color: subTextColor }]}>Chủ đề sẽ áp dụng cho cuộc trò chuyện hiện tại.</Text>

            <View style={styles.themeListWrap}>
              {THEME_OPTIONS.map((themeItem) => {
                const isSelected = activeThemeId === themeItem.id;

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
                    onPress={() => handleChangeTheme(themeItem.id)}
                    disabled={isUpdatingTheme}
                  >
                    <View style={[styles.themeSwatch, { backgroundColor: themeItem.color }]} />
                    <Text style={[styles.themeName, { color: textColor }]}>{themeItem.name}</Text>
                    {isSelected ? <Ionicons name="checkmark" size={18} color="#0084ff" /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => setThemeModalVisible(false)}
                disabled={isUpdatingTheme}
              >
                <Text style={styles.modalButtonCancel}>Đóng</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Nickname Modal */}
      <Modal visible={isNicknameModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: sectionBg }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Đổi tên gợi nhớ</Text>
            <Text style={[styles.modalSubtitle, { color: subTextColor }]}>Bạn chỉ có thể đổi tên gợi nhớ người này ở phía bạn. (Tên gợi nhớ cũng là biệt danh của họ đối chiếu trên thiết bị của bạn)</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor }]}
              value={nicknameInput}
              onChangeText={setNicknameInput}
              placeholder="Nhập tên gợi nhớ/biệt danh"
              placeholderTextColor={subTextColor}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButton} onPress={() => setNicknameModalVisible(false)} disabled={isLoading}>
                <Text style={styles.modalButtonCancel}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalButton} onPress={handleChangeNickname} disabled={isLoading}>
                {isLoading ? <ActivityIndicator size="small" color="#0084ff" /> : <Text style={styles.modalButtonSave}>Lưu</Text>}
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
    alignItems: 'center',
    justifyContent: 'center',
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
});
