import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewToken,
  useColorScheme,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { accountService } from '@/src/services/accountService';
import { conversationService } from '@/src/services/conversationService';
import { postService } from '@/src/services/postService';
import { reactionService } from '@/src/services/reactionService';
import { relationshipService } from '@/src/services/relationshipService';
import { PostItem } from '@/src/components/feed/PostItem';
import { useAuthStore } from '@/src/store/useAuthStore';
import { Post } from '@/src/types/post';

const ITEMS_PER_PAGE = 10;
type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

type ProfileTab = 'posts' | 'saved' | 'interactions';

type RelationshipUiStatus =
  | 'LOADING'
  | 'NONE'
  | 'PENDING_SENT'
  | 'PENDING_RECEIVED'
  | 'ACCEPTED'
  | 'BLOCKED_BY_ME'
  | 'BLOCKED_BY_OTHER';

const NATURE_COVER_IMAGES = [
  'https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=1200&h=600&fit=crop',
  'https://images.unsplash.com/photo-1470770903676-69b98201ea1c?w=1200&h=600&fit=crop',
  'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1200&h=600&fit=crop',
  'https://images.unsplash.com/photo-1447752875215-b2761acb3c5d?w=1200&h=600&fit=crop',
  'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=1200&h=600&fit=crop',
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&h=600&fit=crop',
];

const AVATAR_PLACEHOLDER_PATTERNS = [
  /ui-avatars\.com/i,
  /api\.dicebear\.com/i,
  /images\.unsplash\.com\/photo-1535713875002-d1d0cf377fde/i,
  /images\.unsplash\.com\/photo-1527980965255-d3b416303d12/i,
  /images\.unsplash\.com\/photo-1545996124-0501ebae84d0/i,
];

const resolveAvatarUrl = (value: unknown) => {
  if (typeof value !== 'string') {
    return '';
  }

  const normalized = value.trim();
  if (!normalized || normalized === 'null' || normalized === 'undefined') {
    return '';
  }

  const isPlaceholder = AVATAR_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(normalized));
  return isPlaceholder ? '' : normalized;
};

const resolveCoverUrl = (value: unknown) => {
  if (typeof value !== 'string') {
    return '';
  }

  const normalized = value.trim();
  if (!normalized || normalized === 'null' || normalized === 'undefined') {
    return '';
  }

  return normalized;
};

const pickNatureCover = (seedValue: unknown) => {
  const seed = String(seedValue || 'nature-default');
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return NATURE_COVER_IMAGES[Math.abs(hash) % NATURE_COVER_IMAGES.length];
};

const normalizeId = (value: unknown) => String(value || '').trim();

const includesTarget = (items: any[], targetUserId: string) => {
  const target = normalizeId(targetUserId);
  return Array.isArray(items)
    ? items.some((item) => normalizeId(item?._id || item?.id || item) === target)
    : false;
};

const getStatNumber = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }

  return 0;
};

const getInitialsFromName = (fullName?: string) => {
  const tokens = (fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length >= 2) {
    return `${tokens[0][0]}${tokens[tokens.length - 1][0]}`.toUpperCase();
  }

  if (tokens.length === 1) {
    return tokens[0].slice(0, 2).toUpperCase();
  }

  return 'U';
};

export default function OtherProfileScreen() {
  const router = useRouter();
  const { userId, from, fromConversationId } = useLocalSearchParams<{
    userId: string | string[];
    from?: string | string[];
    fromConversationId?: string | string[];
  }>();
  const isProfileFocused = useIsFocused();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { user: currentUser } = useAuthStore();

  const [activeTab] = useState<ProfileTab>('posts');
  const [profileUser, setProfileUser] = useState<any | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [relationStatus, setRelationStatus] = useState<RelationshipUiStatus>('LOADING');
  const [relationLoading, setRelationLoading] = useState(false);
  const [startingChat, setStartingChat] = useState(false);
  const [relationError, setRelationError] = useState<string | null>(null);

  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(1);
  const [totalPosts, setTotalPosts] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [friendsCount, setFriendsCount] = useState(0);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [isAvatarLoadFailed, setIsAvatarLoadFailed] = useState(false);
  const [isCoverLoadFailed, setIsCoverLoadFailed] = useState(false);
  const [isCoverUnavailable, setIsCoverUnavailable] = useState(false);
  const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);

  const isFetchingPostsRef = useRef(false);
  const viewabilityConfigRef = useRef({ itemVisiblePercentThreshold: 70 });
  const onViewableItemsChangedRef = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const firstVisible = viewableItems.find(
        (entry) => entry.isViewable && entry.item && (entry.item as Post)._id
      );
      const nextActiveId = (firstVisible?.item as Post | undefined)?._id ?? null;
      setActivePostId(nextActiveId);
    }
  );

  const targetUserId = useMemo(() => {
    if (Array.isArray(userId)) {
      return userId[0] || '';
    }
    return userId || '';
  }, [userId]);

  const source = useMemo(() => {
    if (Array.isArray(from)) {
      return from[0] || '';
    }
    return from || '';
  }, [from]);

  const sourceConversationId = useMemo(() => {
    if (Array.isArray(fromConversationId)) {
      return fromConversationId[0] || '';
    }
    return fromConversationId || '';
  }, [fromConversationId]);

  const currentUserId = currentUser?._id || '';
  const isSelfProfile = !!targetUserId && (targetUserId === 'me' || targetUserId === currentUserId);

  const displayName = useMemo(() => {
    const firstLast = [profileUser?.firstName, profileUser?.lastName].filter(Boolean).join(' ').trim();
    return firstLast || profileUser?.fullname || profileUser?.username || 'Người dùng';
  }, [profileUser?.firstName, profileUser?.fullname, profileUser?.lastName, profileUser?.username]);

  const username = profileUser?.username ? `@${profileUser.username}` : '@unknown';
  const isVerified =
    !!profileUser?.isVerified ||
    !!profileUser?.mfaSetupCompleted ||
    !!profileUser?.mfaEmailVerified ||
    !!profileUser?.mfaTotpEnabled ||
    !!profileUser?.mfaRsaEnabled;
  const bio = profileUser?.bio;
  const avatar = resolveAvatarUrl(profileUser?.avatar);
  const hasAvatar = !!avatar;
  const fallbackCover = useMemo(
    () => pickNatureCover(profileUser?._id || targetUserId || profileUser?.username || displayName),
    [displayName, profileUser?._id, profileUser?.username, targetUserId]
  );
  const cover = useMemo(() => {
    const primary = resolveCoverUrl(profileUser?.background);
    if (primary) return primary;

    const secondary = resolveCoverUrl(profileUser?.cover);
    if (secondary) return secondary;

    const tertiary = resolveCoverUrl(profileUser?.banner);
    if (tertiary) return tertiary;

    return fallbackCover;
  }, [fallbackCover, profileUser]);

  const profileInitials = useMemo(() => {
    const first = profileUser?.firstName?.trim() || '';
    const last = profileUser?.lastName?.trim() || '';
    const initials = `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
    if (initials.trim()) {
      return initials;
    }

    return getInitialsFromName(profileUser?.fullname);
  }, [profileUser?.firstName, profileUser?.fullname, profileUser?.lastName]);

  const refreshRelationStatus = useCallback(async () => {
    if (!currentUserId || !targetUserId || isSelfProfile) {
      setRelationStatus('NONE');
      return;
    }

    try {
      setRelationError(null);

      const blockedResult = await relationshipService
        .checkBlocked(targetUserId)
        .catch(() => ({ isBlocked: false, blockedBy: null }));

      if (blockedResult?.isBlocked) {
        const blockedBy = normalizeId(blockedResult?.blockedBy);
        if (blockedBy && blockedBy === normalizeId(currentUserId)) {
          setRelationStatus('BLOCKED_BY_ME');
        } else {
          setRelationStatus('BLOCKED_BY_OTHER');
        }
        return;
      }

      const [friends, sent, received] = await Promise.all([
        relationshipService.getFriends(),
        relationshipService.getSentRequests(),
        relationshipService.getReceivedRequests(),
      ]);

      if (includesTarget(friends, targetUserId)) {
        setRelationStatus('ACCEPTED');
        return;
      }

      if (includesTarget(sent, targetUserId)) {
        setRelationStatus('PENDING_SENT');
        return;
      }

      if (includesTarget(received, targetUserId)) {
        setRelationStatus('PENDING_RECEIVED');
        return;
      }

      setRelationStatus('NONE');
    } catch (error: any) {
      setRelationStatus('NONE');
      setRelationError(error?.response?.data?.message || error?.message || 'Không thể tải quan hệ bạn bè.');
    }
  }, [currentUserId, isSelfProfile, targetUserId]);

  const loadProfile = useCallback(async () => {
    if (!targetUserId) {
      return;
    }

    try {
      setLoadingProfile(true);
      setRelationError(null);
      let profile: any = null;

      try {
        profile = await accountService.getOne(targetUserId);
      } catch {
        profile = await accountService.getProfileByUsername(targetUserId);
      }

      setProfileUser(profile);
    } catch (error: any) {
      setRelationError(error?.response?.data?.message || error?.message || 'Không thể tải hồ sơ người dùng.');
      setProfileUser(null);
    } finally {
      setLoadingProfile(false);
    }
  }, [targetUserId]);

  const loadFriendsCount = useCallback(async () => {
    if (!targetUserId) {
      return;
    }

    try {
      const response = await relationshipService.getFriendsByUserId(targetUserId);
      const items = Array.isArray(response)
        ? response
        : Array.isArray((response as any)?.data)
          ? (response as any).data
          : [];
      setFriendsCount(items.length);
    } catch {
      // Keep previous friend count when endpoint is temporarily unavailable.
    }
  }, [targetUserId]);

  const loadPosts = useCallback(
    async (nextPage: number, mode: 'initial' | 'refresh' | 'more' = 'initial') => {
      if (
        !targetUserId ||
        isFetchingPostsRef.current ||
        activeTab !== 'posts' ||
        relationStatus === 'BLOCKED_BY_ME' ||
        relationStatus === 'BLOCKED_BY_OTHER'
      ) {
        return;
      }

      isFetchingPostsRef.current = true;

      if (mode === 'initial') {
        setLoadingInitial(true);
      } else if (mode === 'refresh') {
        setRefreshing(true);
      } else {
        setLoadingMore(true);
      }

      try {
        setPostsError(null);

        const response = await postService.getByUserId(targetUserId, nextPage, ITEMS_PER_PAGE);
        const incomingPosts = response.data || [];

        if (mode === 'more') {
          setPosts((prevPosts) => {
            const existingIds = new Set(prevPosts.map((post) => post._id));
            const uniqueNewPosts = incomingPosts.filter((post) => !existingIds.has(post._id));
            const mergedPosts = [...prevPosts, ...uniqueNewPosts];

            if (!response.total) {
              setTotalPosts(mergedPosts.length);
            }

            return mergedPosts;
          });
        } else {
          setPosts(incomingPosts);
          if (!response.total) {
            setTotalPosts(incomingPosts.length);
          }
        }

        if (response.total) {
          setTotalPosts(response.total);
        }

        const totalPages =
          response.totalPages > 0
            ? response.totalPages
            : Math.ceil((response.total || incomingPosts.length) / ITEMS_PER_PAGE);

        setPage(response.page || nextPage);
        setHasMore(nextPage < totalPages);
      } catch (error: any) {
        const errorMessage =
          error?.response?.data?.message || error?.message || 'Không thể tải bài viết của người dùng này.';
        setPostsError(errorMessage);
      } finally {
        if (mode === 'initial') {
          setLoadingInitial(false);
        } else if (mode === 'refresh') {
          setRefreshing(false);
        } else {
          setLoadingMore(false);
        }

        isFetchingPostsRef.current = false;
      }
    },
    [activeTab, relationStatus, targetUserId]
  );

  const executeRelationshipAction = useCallback(
    async (action: () => Promise<any>, optimisticStatus?: RelationshipUiStatus) => {
      if (!currentUserId || !targetUserId || relationLoading) {
        return;
      }

      try {
        setRelationLoading(true);
        setRelationError(null);

        if (optimisticStatus) {
          setRelationStatus(optimisticStatus);
        }

        await action();
        await refreshRelationStatus();
        if (activeTab === 'posts') {
          await loadPosts(1, 'initial');
        }
      } catch (error: any) {
        setRelationError(
          error?.response?.data?.message || error?.message || 'Không thể thực hiện thao tác quan hệ lúc này.'
        );
        await refreshRelationStatus();
      } finally {
        setRelationLoading(false);
      }
    },
    [activeTab, currentUserId, loadPosts, refreshRelationStatus, relationLoading, targetUserId]
  );

  const handleSendFriendRequest = useCallback(() => {
    void executeRelationshipAction(
      () => relationshipService.addFriend(currentUserId, targetUserId),
      'PENDING_SENT'
    );
  }, [currentUserId, executeRelationshipAction, targetUserId]);

  const handleCancelRequest = useCallback(() => {
    if (!currentUserId || !targetUserId || relationLoading) {
      return;
    }

    appAlert('Huỷ lời mời', 'Bạn có chắc muốn huỷ lời mời kết bạn đã gửi?', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Huỷ lời mời',
        style: 'destructive',
        onPress: () => {
          void executeRelationshipAction(
            () => relationshipService.updateStatus(currentUserId, targetUserId, 'CANCELED'),
            'NONE'
          );
        },
      },
    ]);
  }, [currentUserId, executeRelationshipAction, relationLoading, targetUserId]);

  const handleAcceptRequest = useCallback(() => {
    void executeRelationshipAction(
      () => relationshipService.acceptFriend(currentUserId, targetUserId),
      'ACCEPTED'
    );
  }, [currentUserId, executeRelationshipAction, targetUserId]);

  const handleDeclineRequest = useCallback(() => {
    void executeRelationshipAction(
      () => relationshipService.updateStatus(currentUserId, targetUserId, 'REJECTED'),
      'NONE'
    );
  }, [currentUserId, executeRelationshipAction, targetUserId]);

  const handleUnfriend = useCallback(() => {
    if (!currentUserId || !targetUserId || relationLoading) {
      return;
    }

    appAlert('Huỷ kết bạn', 'Bạn có chắc muốn huỷ kết bạn với người này?', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Huỷ kết bạn',
        style: 'destructive',
        onPress: () => {
          void executeRelationshipAction(
            () => relationshipService.updateStatus(currentUserId, targetUserId, 'REJECTED'),
            'NONE'
          );
        },
      },
    ]);
  }, [currentUserId, executeRelationshipAction, relationLoading, targetUserId]);

  const handleUnblock = useCallback(() => {
    void executeRelationshipAction(
      () => relationshipService.unblockUser(currentUserId, targetUserId),
      'NONE'
    );
  }, [currentUserId, executeRelationshipAction, targetUserId]);

  const handleBlockUser = useCallback(() => {
    if (!currentUserId || !targetUserId || relationLoading) {
      return;
    }

    appAlert(
      'Chặn người dùng',
      'Bạn có chắc muốn chặn người dùng này? Bạn sẽ không nhìn thấy nội dung của họ cho đến khi bỏ chặn.',
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Chặn',
          style: 'destructive',
          onPress: () => {
            void executeRelationshipAction(
              () => relationshipService.blockUser(currentUserId, targetUserId, 'FULL_BLOCK'),
              'BLOCKED_BY_ME'
            );
          },
        },
      ]
    );
  }, [currentUserId, executeRelationshipAction, relationLoading, targetUserId]);

  const handleMessageUser = useCallback(async () => {
    if (!targetUserId || relationLoading || startingChat) {
      return;
    }

    try {
      setStartingChat(true);
      const response = await conversationService.getOrCreateAloneConversation(targetUserId);
      const conversationId = response?._id || response?.data?._id;

      if (!conversationId) {
        throw new Error('Không thể tạo cuộc trò chuyện mới.');
      }

      router.push({
        pathname: '/(tabs)/messages/[conversationId]',
        params: { conversationId: String(conversationId) },
      } as any);
    } catch (error: any) {
      appAlert(
        'Không thể nhắn tin',
        error?.response?.data?.message || error?.message || 'Vui lòng thử lại sau.'
      );
    } finally {
      setStartingChat(false);
    }
  }, [relationLoading, router, startingChat, targetUserId]);

  const handleRefresh = useCallback(() => {
    void Promise.all([loadProfile(), loadFriendsCount(), refreshRelationStatus(), loadPosts(1, 'refresh')]);
  }, [loadFriendsCount, loadPosts, loadProfile, refreshRelationStatus]);

  const handleLoadMore = useCallback(() => {
    if (!hasMore || loadingMore || loadingInitial || activeTab !== 'posts') {
      return;
    }

    void loadPosts(page + 1, 'more');
  }, [activeTab, hasMore, loadPosts, loadingInitial, loadingMore, page]);

  const handleReactionPress = useCallback(
    async (postId: string, type: ReactionType = 'LIKE', fromPicker: boolean = false) => {
      let hasTargetPost = false;

      setPosts((prevPosts) =>
        prevPosts.map((post) => {
          if (post._id !== postId) {
            return post;
          }

          hasTargetPost = true;

          const currentIsReact = !!post.reactInfo?.isReact;
          const currentType = post.reactInfo?.type ?? null;
          const currentTotalReacts = Number.isFinite(post.totalReacts) ? post.totalReacts : 0;

          let nextIsReact = currentIsReact;
          let nextType = currentType;
          let nextTotalReacts = currentTotalReacts;

          if (fromPicker) {
            if (!currentIsReact) {
              nextIsReact = true;
              nextType = type;
              nextTotalReacts = currentTotalReacts + 1;
            } else {
              nextIsReact = true;
              nextType = type;
              nextTotalReacts = currentTotalReacts;
            }
          } else {
            const toggledOn = !currentIsReact;
            nextIsReact = toggledOn;
            nextType = toggledOn ? 'LIKE' : null;
            nextTotalReacts = toggledOn
              ? currentTotalReacts + 1
              : Math.max(currentTotalReacts - 1, 0);
          }

          return {
            ...post,
            totalReacts: nextTotalReacts,
            reactInfo: {
              isReact: nextIsReact,
              type: nextType,
            },
          };
        })
      );

      if (!hasTargetPost) {
        return;
      }

      try {
        await reactionService.toggleReaction(postId, type);
      } catch (error) {
        console.error('[OtherProfile] Error toggling reaction:', error);
        void loadPosts(1, 'refresh');
      }
    },
    [loadPosts]
  );

  useFocusEffect(
    useCallback(() => {
      if (!targetUserId) {
        return;
      }

      if (isSelfProfile) {
        router.replace('/(tabs)/profile' as any);
        return;
      }

      void Promise.all([loadProfile(), loadFriendsCount(), refreshRelationStatus()]);
    }, [isSelfProfile, loadFriendsCount, loadProfile, refreshRelationStatus, router, targetUserId])
  );

  React.useEffect(() => {
    if (!targetUserId || !currentUserId || isSelfProfile || activeTab !== 'posts') {
      return;
    }

    void loadPosts(1, 'initial');
  }, [activeTab, currentUserId, isSelfProfile, loadPosts, targetUserId]);

  React.useEffect(() => {
    setIsAvatarLoadFailed(false);
  }, [avatar]);

  React.useEffect(() => {
    setIsCoverLoadFailed(false);
    setIsCoverUnavailable(false);
  }, [cover]);

  React.useEffect(() => {
    if (relationStatus === 'BLOCKED_BY_ME' || relationStatus === 'BLOCKED_BY_OTHER') {
      setPosts([]);
      setTotalPosts(0);
      setHasMore(false);
    }
  }, [relationStatus]);

  const canViewFriendPosts = relationStatus === 'ACCEPTED';

  const handleBack = useCallback(() => {
    if (source === 'member-list' && sourceConversationId) {
      router.replace(`/(tabs)/messages/${sourceConversationId}/member-list` as any);
      return;
    }

    if (source === 'feed') {
      router.replace('/(tabs)/feed');
      return;
    }

    const canGoBack = typeof (router as any).canGoBack === 'function' ? (router as any).canGoBack() : false;
    if (canGoBack) {
      router.back();
      return;
    }

    router.replace('/(tabs)/feed');
  }, [router, source, sourceConversationId]);

  const visiblePosts = useMemo(() => {
    if (relationStatus === 'BLOCKED_BY_ME' || relationStatus === 'BLOCKED_BY_OTHER') {
      return [];
    }

    return posts.filter((post) => {
      if (post.privacy === 'PUBLIC') {
        return true;
      }

      if (post.privacy === 'FRIEND') {
        return canViewFriendPosts;
      }

      return false;
    });
  }, [canViewFriendPosts, posts, relationStatus]);

  const postCount = getStatNumber(
    profileUser?.postsCount,
    profileUser?.totalPosts,
    totalPosts,
    visiblePosts.length
  );

  const handleOpenFriends = useCallback(() => {
    if (!targetUserId) {
      return;
    }

    router.push({
      pathname: '/(tabs)/profile/friends',
      params: {
        userId: targetUserId,
        title: `Bạn bè của ${displayName}`,
      },
    } as any);
  }, [displayName, router, targetUserId]);

  const handleOpenImageViewer = useCallback((uri?: string) => {
    const normalizedUri = (uri || '').trim();
    if (!normalizedUri) {
      return;
    }

    setImageViewerUri(normalizedUri);
  }, []);

  const handleCloseImageViewer = useCallback(() => {
    setImageViewerUri(null);
  }, []);

  const renderRelationshipActions = () => {
    const disabled = relationLoading || startingChat;

    const renderQuickActions = () => (
      <View style={styles.quickActionRow}>
        <TouchableOpacity
          style={[
            styles.secondaryAction,
            styles.messageAction,
            { borderColor: isDark ? '#334155' : '#cbd5e1' },
            disabled && styles.actionDisabled,
          ]}
          onPress={handleMessageUser}
          disabled={disabled}
          activeOpacity={0.85}
        >
          <Text style={[styles.secondaryActionText, { color: isDark ? '#d7e0ea' : '#334155' }]}>
            {startingChat ? 'Đang mở chat...' : 'Nhắn tin'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.warningOutlineActionCompact, disabled && styles.actionDisabled]}
          onPress={handleBlockUser}
          disabled={disabled}
          activeOpacity={0.85}
        >
          <Text style={styles.warningOutlineActionText}>Chặn</Text>
        </TouchableOpacity>
      </View>
    );

    if (relationStatus === 'LOADING') {
      return (
        <View style={styles.relationLoadingWrap}>
          <ActivityIndicator size="small" color="#1e7bfd" />
        </View>
      );
    }

    if (relationStatus === 'PENDING_RECEIVED') {
      return (
        <View style={styles.actionGroup}>
          <View style={styles.dualActionRow}>
            <TouchableOpacity
              style={[styles.primaryAction, disabled && styles.actionDisabled]}
              onPress={handleAcceptRequest}
              disabled={disabled}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryActionText}>Chấp nhận</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.secondaryAction,
                { borderColor: isDark ? '#334155' : '#cbd5e1' },
                disabled && styles.actionDisabled,
              ]}
              onPress={handleDeclineRequest}
              disabled={disabled}
              activeOpacity={0.85}
            >
              <Text style={[styles.secondaryActionText, { color: isDark ? '#d7e0ea' : '#334155' }]}>Từ chối</Text>
            </TouchableOpacity>
          </View>
          {renderQuickActions()}
        </View>
      );
    }

    if (relationStatus === 'NONE') {
      return (
        <View style={styles.actionGroup}>
          <TouchableOpacity
            style={[styles.primaryAction, disabled && styles.actionDisabled]}
            onPress={handleSendFriendRequest}
            disabled={disabled}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryActionText}>Kết bạn</Text>
          </TouchableOpacity>
          {renderQuickActions()}
        </View>
      );
    }

    if (relationStatus === 'PENDING_SENT') {
      return (
        <View style={styles.actionGroup}>
          <TouchableOpacity
            style={[
              styles.secondaryAction,
              { borderColor: isDark ? '#334155' : '#cbd5e1' },
              disabled && styles.actionDisabled,
            ]}
            onPress={handleCancelRequest}
            disabled={disabled}
            activeOpacity={0.85}
          >
            <Text style={[styles.secondaryActionText, { color: isDark ? '#d7e0ea' : '#334155' }]}>Huỷ lời mời</Text>
          </TouchableOpacity>
          {renderQuickActions()}
        </View>
      );
    }

    if (relationStatus === 'ACCEPTED') {
      return null;
    }

    if (relationStatus === 'BLOCKED_BY_ME') {
      return (
        <TouchableOpacity
          style={[styles.warningAction, disabled && styles.actionDisabled]}
          onPress={handleUnblock}
          disabled={disabled}
          activeOpacity={0.85}
        >
          <Text style={styles.warningActionText}>Bỏ chặn</Text>
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity style={[styles.disabledAction]} disabled activeOpacity={1}>
        <Text style={styles.disabledActionText}>Bạn đã bị người này chặn</Text>
      </TouchableOpacity>
    );
  };

  const renderHeader = () => {
    const resolvedCover = isCoverLoadFailed ? fallbackCover : cover;
    const relationBusy = relationLoading || startingChat;

    const topPrimaryAction = (() => {
      switch (relationStatus) {
        case 'ACCEPTED':
          return {
            icon: 'person-remove-outline',
            onPress: handleUnfriend,
            disabled: relationLoading,
            isDanger: false,
          };
        case 'PENDING_SENT':
          return {
            icon: 'close-outline',
            onPress: handleCancelRequest,
            disabled: relationLoading,
            isDanger: false,
          };
        case 'PENDING_RECEIVED':
          return {
            icon: 'checkmark-outline',
            onPress: handleAcceptRequest,
            disabled: relationLoading,
            isDanger: false,
          };
        case 'BLOCKED_BY_ME':
          return {
            icon: 'lock-open-outline',
            onPress: handleUnblock,
            disabled: relationLoading,
            isDanger: false,
          };
        case 'BLOCKED_BY_OTHER':
          return {
            icon: 'ban-outline',
            onPress: () => undefined,
            disabled: true,
            isDanger: false,
          };
        case 'LOADING':
          return {
            icon: 'hourglass-outline',
            onPress: () => undefined,
            disabled: true,
            isDanger: false,
          };
        case 'NONE':
        default:
          return {
            icon: 'person-add-outline',
            onPress: handleSendFriendRequest,
            disabled: relationLoading,
            isDanger: false,
          };
      }
    })();

    const messageDisabled =
      relationBusy || relationStatus === 'BLOCKED_BY_ME' || relationStatus === 'BLOCKED_BY_OTHER';
    const blockDisabled = relationLoading || relationStatus === 'BLOCKED_BY_ME' || relationStatus === 'BLOCKED_BY_OTHER';

    return (
      <View style={styles.profileHeaderWrap}>
        <View style={styles.coverWrap}>
          {isCoverUnavailable ? (
            <View style={styles.coverImageFallback}>
              <Ionicons name="image-outline" size={28} color="#ffffff" />
              <Text style={styles.coverFallbackText}>Không tải được ảnh bìa</Text>
            </View>
          ) : (
            <TouchableOpacity
              activeOpacity={0.95}
              onPress={() => handleOpenImageViewer(resolvedCover)}
            >
              <Image
                source={{ uri: resolvedCover }}
                style={styles.coverImage}
                onError={() => {
                  if (isCoverLoadFailed) {
                    setIsCoverUnavailable(true);
                    return;
                  }
                  setIsCoverLoadFailed(true);
                }}
              />
            </TouchableOpacity>
          )}

          <View style={styles.coverActionsRow}>
            <TouchableOpacity
              onPress={handleBack}
              style={styles.backFloatingButton}
              activeOpacity={0.85}
            >
              <Ionicons name="chevron-back" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <View style={styles.coverRightActions}>
            <TouchableOpacity
              style={[
                styles.coverActionCircle,
                topPrimaryAction.isDanger && styles.coverDangerCircle,
                topPrimaryAction.disabled && styles.actionDisabled,
              ]}
              onPress={topPrimaryAction.onPress}
              disabled={topPrimaryAction.disabled}
              activeOpacity={0.85}
            >
              <Ionicons name={topPrimaryAction.icon as any} size={18} color="#ffffff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.coverActionCircle, messageDisabled && styles.actionDisabled]}
              onPress={handleMessageUser}
              disabled={messageDisabled}
              activeOpacity={0.85}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={18} color="#ffffff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.coverActionCircle, styles.coverDangerCircle, blockDisabled && styles.actionDisabled]}
              onPress={handleBlockUser}
              disabled={blockDisabled}
              activeOpacity={0.85}
            >
              <Ionicons name="ban-outline" size={18} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.profileMetaFrame, { backgroundColor: isDark ? '#0a0f16' : '#ffffff' }]}>
          <View style={styles.profileMetaSection}>
            <View style={styles.identityRow}>
              {hasAvatar && !isAvatarLoadFailed ? (
                <TouchableOpacity activeOpacity={0.9} onPress={() => handleOpenImageViewer(avatar)}>
                  <Image
                    source={{ uri: avatar }}
                    style={styles.avatar}
                    onError={() => setIsAvatarLoadFailed(true)}
                  />
                </TouchableOpacity>
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarFallbackText}>{profileInitials}</Text>
                </View>
              )}

              <View style={styles.identityTextWrap}>
                <Text
                  numberOfLines={1}
                  style={[styles.nameText, { color: isDark ? '#f1f5f9' : '#0f1720' }]}
                >
                  {displayName}
                </Text>
                <View style={styles.usernameRow}>
                  <Text
                    numberOfLines={1}
                    style={[styles.usernameText, { color: isDark ? '#8fa3b8' : '#64748b' }]}
                  >
                    {username}
                  </Text>
                  {isVerified ? <Ionicons name="checkmark-circle" size={16} color="#1d9bf0" /> : null}
                </View>
              </View>
            </View>

            {bio ? <Text style={[styles.bioText, { color: isDark ? '#d7e0ea' : '#334155' }]}>{bio}</Text> : null}

            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={[styles.statValue, { color: isDark ? '#f1f5f9' : '#0f1720' }]}>{postCount}</Text>
                <Text style={[styles.statLabel, { color: isDark ? '#8fa3b8' : '#64748b' }]}>Bài viết</Text>
              </View>
              <TouchableOpacity style={styles.statItem} onPress={handleOpenFriends} activeOpacity={0.8}>
                <Text style={[styles.statValue, { color: isDark ? '#f1f5f9' : '#0f1720' }]}>{friendsCount}</Text>
                <Text style={[styles.statLabel, { color: isDark ? '#8fa3b8' : '#64748b' }]}>Bạn bè</Text>
              </TouchableOpacity>
            </View>

            {relationStatus === 'PENDING_RECEIVED' ? (
              <View style={styles.actionsWrap}>{renderRelationshipActions()}</View>
            ) : null}

            {relationError ? (
              <Text style={[styles.relationErrorText, { color: isDark ? '#fda4af' : '#e11d48' }]}>{relationError}</Text>
            ) : null}
          </View>
        </View>

      </View>
    );
  };

  const renderFooter = () => {
    if (activeTab !== 'posts') {
      return null;
    }

    if (!loadingMore) {
      return <View style={styles.footerSpacing} />;
    }

    return (
      <View style={styles.loadMoreWrap}>
        <ActivityIndicator size="small" color="#1e7bfd" />
      </View>
    );
  };

  if (!targetUserId) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0f16' : '#f4f7fb' }]}>
        <View style={styles.centerMessageWrap}>
          <Text style={[styles.centerMessageText, { color: isDark ? '#d7e0ea' : '#334155' }]}>Không tìm thấy người dùng.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isSelfProfile) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0f16' : '#f4f7fb' }]}>
        <View style={styles.centerMessageWrap}>
          <ActivityIndicator size="small" color="#1e7bfd" />
        </View>
      </SafeAreaView>
    );
  }

  // Check if profile is locked (self-blocked or profile hidden)
  if (profileUser?.isProfileLocked) {
    const lockReason = profileUser?.lockReason;
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0f16' : '#f4f7fb' }]}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 }}>
          <TouchableOpacity
            onPress={handleBack}
            style={{ position: 'absolute', top: 12, left: 16, width: 36, height: 36, borderRadius: 18, backgroundColor: isDark ? '#1e293b' : '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}
            activeOpacity={0.85}
          >
            <Ionicons name="chevron-back" size={22} color={isDark ? '#e5edf6' : '#0f172a'} />
          </TouchableOpacity>

          <View style={{
            width: 72, height: 72, borderRadius: 36,
            backgroundColor: lockReason === 'ACCOUNT_LOCKED' ? '#fef2f2' : '#fefce8',
            alignItems: 'center', justifyContent: 'center', marginBottom: 16,
          }}>
            <Ionicons
              name="lock-closed"
              size={32}
              color={lockReason === 'ACCOUNT_LOCKED' ? '#ef4444' : '#eab308'}
            />
          </View>

          {profileUser?.avatar ? (
            <Image
              source={{ uri: resolveAvatarUrl(profileUser.avatar) || undefined }}
              style={{ width: 64, height: 64, borderRadius: 32, marginBottom: 12, opacity: 0.5, borderWidth: 2, borderColor: isDark ? '#334155' : '#e2e8f0' }}
            />
          ) : null}

          <Text style={{ fontSize: 18, fontWeight: '700', color: isDark ? '#f1f5f9' : '#111827', marginBottom: 4, textAlign: 'center' }}>
            {displayName}
          </Text>
          <Text style={{ fontSize: 14, color: isDark ? '#8fa3b8' : '#6b7280', marginBottom: 16 }}>
            @{profileUser?.username || targetUserId}
          </Text>

          <View style={{
            paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12,
            backgroundColor: lockReason === 'ACCOUNT_LOCKED' ? '#fef2f2' : '#fefce8',
            marginBottom: 12,
          }}>
            <Text style={{
              fontSize: 14, fontWeight: '600',
              color: lockReason === 'ACCOUNT_LOCKED' ? '#dc2626' : '#ca8a04',
            }}>
              {lockReason === 'ACCOUNT_LOCKED' ? 'Tài khoản đang tạm khóa' : 'Trang cá nhân đang bị ẩn'}
            </Text>
          </View>

          <Text style={{ fontSize: 13, color: isDark ? '#94a3b8' : '#6b7280', textAlign: 'center', lineHeight: 20 }}>
            {lockReason === 'ACCOUNT_LOCKED'
              ? 'Người dùng này đã tạm khóa tài khoản của họ. Trang cá nhân hiện không khả dụng.'
              : 'Người dùng này đã ẩn trang cá nhân. Nội dung hiện không khả dụng.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (activeTab !== 'posts') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0f16' : '#f4f7fb' }]}>
        <FlatList
          data={[]}
          keyExtractor={(_, index) => `placeholder-${index}`}
          renderItem={() => null}
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={
            <View style={styles.centerMessageWrap}>
              <Text style={[styles.centerMessageText, { color: isDark ? '#d7e0ea' : '#334155' }]}>
                Tính năng này sẽ được triển khai ở phase sau.
              </Text>
            </View>
          }
          contentContainerStyle={styles.listContentContainer}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0f16' : '#f4f7fb' }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={isDark ? '#0a0f16' : '#f4f7fb'} />
      <FlatList
        data={visiblePosts}
        keyExtractor={(item, index) => `${item._id}-${index}`}
        renderItem={({ item }) => (
          <PostItem
            post={item}
            shouldAutoPlay={isProfileFocused && activePostId === item._id}
            onReactionPress={handleReactionPress}
          />
        )}
        onViewableItemsChanged={onViewableItemsChangedRef.current}
        viewabilityConfig={viewabilityConfigRef.current}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          loadingProfile || loadingInitial ? (
            <View style={styles.centerMessageWrap}>
              <ActivityIndicator size="small" color="#1e7bfd" />
            </View>
          ) : postsError ? (
            <View style={styles.centerMessageWrap}>
              <Text style={[styles.errorText, { color: isDark ? '#fda4af' : '#e11d48' }]}>{postsError}</Text>
              <TouchableOpacity style={styles.retryButton} onPress={() => void loadPosts(1, 'initial')}>
                <Text style={styles.retryButtonText}>Thử lại</Text>
              </TouchableOpacity>
            </View>
          ) : relationStatus === 'BLOCKED_BY_OTHER' ? (
            <View style={styles.centerMessageWrap}>
              <Text style={[styles.centerMessageText, { color: isDark ? '#d7e0ea' : '#334155' }]}>
                Bạn không thể xem bài viết từ người dùng này.
              </Text>
            </View>
          ) : relationStatus === 'BLOCKED_BY_ME' ? (
            <View style={styles.centerMessageWrap}>
              <Text style={[styles.centerMessageText, { color: isDark ? '#d7e0ea' : '#334155' }]}>
                Bạn đã chặn người dùng này.
              </Text>
            </View>
          ) : (
            <View style={styles.centerMessageWrap}>
              <Text style={[styles.centerMessageText, { color: isDark ? '#d7e0ea' : '#334155' }]}>
                Người dùng này chưa có bài viết công khai.
              </Text>
            </View>
          )
        }
        ListFooterComponent={renderFooter}
        contentContainerStyle={styles.listContentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={isDark ? '#d7e0ea' : '#334155'}
          />
        }
        onEndReachedThreshold={0.25}
        onEndReached={handleLoadMore}
      />

      <Modal
        visible={!!imageViewerUri}
        transparent
        animationType="fade"
        onRequestClose={handleCloseImageViewer}
      >
        <View style={styles.imageViewerOverlay}>
          <TouchableOpacity
            style={styles.imageViewerBackdrop}
            activeOpacity={1}
            onPress={handleCloseImageViewer}
          />
          {imageViewerUri ? (
            <Image source={{ uri: imageViewerUri }} style={styles.imageViewerImage} resizeMode="contain" />
          ) : null}
          <TouchableOpacity
            style={styles.imageViewerCloseButton}
            onPress={handleCloseImageViewer}
            activeOpacity={0.85}
          >
            <Ionicons name="close" size={24} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContentContainer: {
    paddingBottom: 24,
  },
  profileHeaderWrap: {
    paddingHorizontal: 0,
    paddingTop: 8,
    paddingBottom: 10,
  },
  coverWrap: {
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: 186,
    borderRadius: 0,
    marginBottom: 0,
  },
  coverImageFallback: {
    width: '100%',
    height: 186,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#64748b',
    gap: 6,
  },
  coverActionsRow: {
    position: 'absolute',
    left: 12,
    top: 12,
    flexDirection: 'row',
  },
  coverRightActions: {
    position: 'absolute',
    right: 12,
    top: 12,
    flexDirection: 'row',
    gap: 8,
  },
  coverActionCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,32,0.28)',
  },
  coverDangerCircle: {
    backgroundColor: 'rgba(15,23,32,0.28)',
  },
  coverFallbackText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  backFloatingButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,32,0.28)',
  },
  profileMetaFrame: {
    marginTop: -14,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
    zIndex: 2,
  },
  profileMetaSection: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 10,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  identityTextWrap: {
    flex: 1,
    marginLeft: 12,
    minWidth: 0,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e7bfd',
  },
  avatarFallbackText: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  nameText: {
    fontSize: 27,
    lineHeight: 31,
    fontWeight: '800',
  },
  usernameRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  usernameText: {
    fontSize: 14,
    fontWeight: '600',
  },
  bioText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 19,
  },
  statsRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    marginTop: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  actionsWrap: {
    marginTop: 14,
  },
  actionGroup: {
    gap: 10,
  },
  relationLoadingWrap: {
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dualActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionDisabled: {
    opacity: 0.55,
  },
  primaryAction: {
    flex: 1,
    height: 42,
    borderRadius: 6,
    backgroundColor: '#1e7bfd',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryAction: {
    flex: 1,
    height: 42,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  messageAction: {
    height: 40,
  },
  secondaryActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  warningAction: {
    height: 42,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e11d48',
  },
  warningActionText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  warningOutlineAction: {
    height: 42,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  warningOutlineActionText: {
    color: '#dc2626',
    fontSize: 14,
    fontWeight: '700',
  },
  warningOutlineActionCompact: {
    height: 40,
    minWidth: 88,
    paddingHorizontal: 14,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  disabledAction: {
    height: 42,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#94a3b8',
    backgroundColor: '#f1f5f9',
  },
  disabledActionText: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: '600',
  },
  relationErrorText: {
    marginTop: 10,
    fontSize: 13,
    textAlign: 'center',
  },
  centerMessageWrap: {
    paddingHorizontal: 24,
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerMessageText: {
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
  },
  errorText: {
    textAlign: 'center',
    fontSize: 14,
    marginBottom: 12,
  },
  retryButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1e7bfd',
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  loadMoreWrap: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerSpacing: {
    height: 20,
  },
  imageViewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageViewerBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  imageViewerImage: {
    width: '100%',
    height: '100%',
  },
  imageViewerCloseButton: {
    position: 'absolute',
    top: 52,
    right: 20,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 32, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
