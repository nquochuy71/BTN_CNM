import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  AppState,
  Pressable,
  View,
  Text,
  Image,
  Share,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  FlatList,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import * as Clipboard from 'expo-clipboard';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Post } from '@/src/types/post';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';
import { useAuthStore } from '@/src/store/useAuthStore';
import { useFeedStore } from '@/src/store/useFeedStore';
import { postService } from '@/src/services/postService';
import { reactionService } from '@/src/services/reactionService';
import { PostMoreMenu, PostMenuAction } from './PostMoreMenu';
import { HorizontalReactionPicker, ReactionType } from '../common/HorizontalReactionPicker';
import { SharedPostPreview } from './SharedPostPreview';
import { API_CONFIG } from '@/src/config/api.config';
import { conversationService } from '@/src/services/conversationService';
import { chatSocket } from '@/src/socket/chat.socket';

const safePlayVideo = (playFn: () => unknown) => {
  try {
    const maybePromise = playFn();
    if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
      (maybePromise as Promise<unknown>).catch(() => {
        // Ignore transient native playback errors (e.g., keep-awake activation race).
      });
    }
  } catch {
    // Ignore transient native playback errors (e.g., keep-awake activation race).
  }
};

type ReactionActor = {
  _id: string;
  type: ReactionType;
  userId?: {
    _id?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
  };
};

type ReactionFilter = 'ALL' | ReactionType;
type PostMediaItem = Post['media'][number];
const HASHTAG_PATTERN = /(#[\w\u00C0-\u024F\u1E00-\u1EFF]+)/g;
const HASHTAG_TOKEN_PATTERN = /^#[\w\u00C0-\u024F\u1E00-\u1EFF]+$/;

interface PostItemProps {
  post: Post;
  shouldAutoPlay?: boolean;
  onReactionPress?: (postId: string, type?: ReactionType, fromPicker?: boolean) => void;
  onCommentPress?: (postId: string) => void;
  onPostDeleted?: (postId: string) => void;
  onPostUpdated?: (postId: string, updatedPost: Post) => void;
  isLoadingReaction?: boolean;
}

const PostViewerVideoPlayer = React.memo(({ url }: { url: string }) => {
  const [hasEnded, setHasEnded] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const player = useVideoPlayer({ uri: url });

  useEffect(() => {
    const subscription = player.addListener('playToEnd', () => {
      setHasEnded(true);
      setShowControls(false);
      player.pause();
      player.currentTime = 0;
    });

    return () => {
      subscription.remove();
    };
  }, [player]);

  const handleReplay = () => {
    setHasEnded(false);
    setShowControls(false);
    player.currentTime = 0;
    safePlayVideo(() => player.play());
  };

  const handleVideoTap = () => {
    if (hasEnded || !player.playing) return;
    setShowControls(true);
  };

  useEffect(() => {
    if (!showControls) return;
    const timeout = setTimeout(() => setShowControls(false), 2500);
    return () => clearTimeout(timeout);
  }, [showControls]);

  return (
    <View style={styles.videoPlayerContainer}>
      <VideoView
        player={player}
        style={styles.viewerVideoPlayer}
        nativeControls={showControls && !hasEnded}
        contentFit="contain"
        allowsFullscreen
        allowsPictureInPicture
      />

      {!showControls && !hasEnded && (
        <Pressable style={styles.videoTapLayer} onPress={handleVideoTap} />
      )}

      {hasEnded && (
        <Pressable style={styles.videoReplayOverlay} onPress={handleReplay}>
          <Ionicons name="refresh-circle" size={58} color="#fff" />
          <Text style={styles.videoReplayText}>Phát lại</Text>
        </Pressable>
      )}
    </View>
  );
});

PostViewerVideoPlayer.displayName = 'PostViewerVideoPlayer';

const PostInlineVideoActivePlayer = React.memo(({ url, shouldPlay }: { url: string; shouldPlay: boolean }) => {
  const [hasEnded, setHasEnded] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const player = useVideoPlayer(
    { uri: url },
    (p) => {
      p.loop = false;
      p.muted = false;
    }
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      setIsAppActive(nextState === 'active');
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const subscription = player.addListener('playToEnd', () => {
      setHasEnded(true);
      setShowControls(false);
      player.pause();
      player.currentTime = 0;
    });

    return () => {
      subscription.remove();
    };
  }, [player]);

  useEffect(() => {
    if (shouldPlay && !hasEnded && isAppActive) {
      safePlayVideo(() => player.play());
      return;
    }

    setShowControls(false);
    player.pause();
  }, [player, shouldPlay, hasEnded, isAppActive]);

  const handleReplay = () => {
    setHasEnded(false);
    setShowControls(false);
    player.currentTime = 0;
    safePlayVideo(() => player.play());
  };

  const handleVideoTap = () => {
    if (hasEnded || !player.playing) return;
    setShowControls(true);
  };

  useEffect(() => {
    if (!showControls) return;
    const timeout = setTimeout(() => setShowControls(false), 2500);
    return () => clearTimeout(timeout);
  }, [showControls]);

  return (
    <View style={styles.videoPlayerContainer}>
      <VideoView
        player={player}
        style={styles.mediaInlineVideo}
        contentFit="cover"
        nativeControls={showControls && !hasEnded}
        allowsFullscreen
        allowsPictureInPicture
      />

      {!showControls && !hasEnded && (
        <Pressable style={styles.videoTapLayer} onPress={handleVideoTap} />
      )}

      {hasEnded && (
        <Pressable style={styles.videoReplayOverlay} onPress={handleReplay}>
          <Ionicons name="refresh-circle" size={52} color="#fff" />
          <Text style={styles.videoReplayText}>Phát lại</Text>
        </Pressable>
      )}
    </View>
  );
});

PostInlineVideoActivePlayer.displayName = 'PostInlineVideoActivePlayer';

const PostInlineVideoPlayer = React.memo(({ url, shouldPlay }: { url?: string; shouldPlay: boolean }) => {
  if (!url) {
    return (
      <View style={[styles.mediaInlineVideoPreview, styles.mediaTileInner]}>
        <Ionicons name="play-circle" size={44} color="#ff4757" />
        <Text style={styles.videoOverlayText}>Video không hợp lệ</Text>
      </View>
    );
  }

  // Avoid allocating native player for off-screen posts to prevent OOM.
  if (!shouldPlay) {
    return (
      <View style={[styles.mediaInlineVideoPreview, styles.mediaTileInner]}>
        <Ionicons name="play-circle" size={44} color="#ff4757" />
        <Text style={styles.videoOverlayText}>Video</Text>
      </View>
    );
  }

  return <PostInlineVideoActivePlayer url={url} shouldPlay={shouldPlay} />;
});

PostInlineVideoPlayer.displayName = 'PostInlineVideoPlayer';

const PostViewerVideo = React.memo(({ url }: { url?: string }) => {
  if (!url) {
    return (
      <View style={styles.viewerVideoUnavailable}>
        <Text style={styles.viewerVideoHint}>Video không hợp lệ.</Text>
      </View>
    );
  }

  return <PostViewerVideoPlayer url={url} />;
});

PostViewerVideo.displayName = 'PostViewerVideo';

export const PostItem = React.memo(({
  post,
  shouldAutoPlay = false,
  onReactionPress,
  onCommentPress,
  onPostDeleted,
  onPostUpdated,
  isLoadingReaction = false,
}: PostItemProps) => {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { user: currentUser } = useAuthStore();
  const { removePost, updatePost } = useFeedStore();

  const [viewerMediaIndex, setViewerMediaIndex] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [showMediaViewer, setShowMediaViewer] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [showReactionDetails, setShowReactionDetails] = useState(false);
  const [reactionDetailsLoading, setReactionDetailsLoading] = useState(false);
  const [shareChatVisible, setShareChatVisible] = useState(false);
  const [shareChatLoading, setShareChatLoading] = useState(false);
  const [shareChatConversations, setShareChatConversations] = useState<any[]>([]);
  const [shareChatSentIds, setShareChatSentIds] = useState<Set<string>>(new Set());
  const [reactionDetailsActors, setReactionDetailsActors] = useState<ReactionActor[]>([]);
  const [reactionFilter, setReactionFilter] = useState<ReactionFilter>('ALL');
  const [reactionDetailsCounts, setReactionDetailsCounts] = useState<Record<ReactionType, number>>({
    LIKE: 0,
    LOVE: 0,
    HAHA: 0,
    WOW: 0,
    SAD: 0,
    ANGRY: 0,
  });
  const [reactionPickerPosition, setReactionPickerPosition] = useState({
    x: Dimensions.get('window').width / 2,
    y: 0,
    anchorBottomY: 0,
  });
  const moreMenuRef = useRef<{ show: () => void; hide: () => void }>(null);
  const mediaViewerListRef = useRef<FlatList<PostMediaItem>>(null);
  const reactionPickerRef = useRef<any>(null);
  const reactionButtonRef = useRef<View>(null);
  const pressTimerRef = useRef<any>(null);
  const isLongPressRef = useRef(false);

  // Format timestamp
  const formattedTime = useMemo(() => {
    try {
      return formatDistanceToNow(new Date(post.createdAt), {
        addSuffix: true,
        locale: vi,
      });
    } catch {
      return 'Vừa xong';
    }
  }, [post.createdAt]);

  const mediaWidth = Dimensions.get('window').width;
  const hasMultipleMedia = post.media?.length > 1;
  const mediaGap = 2;
  const mediaHalf = (mediaWidth - mediaGap) / 2;
  const displayedMedia = post.media?.slice(0, 4) || [];
  const hiddenMediaCount = Math.max((post.media?.length || 0) - 4, 0);
  const reactInfo = post.reactInfo ?? { isReact: false, type: null };
  const authorName = `${post.userId.firstName} ${post.userId.lastName}`.trim();
  const isAuthorVerified =
    !!post.userId?.isVerified ||
    !!post.userId?.mfaSetupCompleted ||
    !!post.userId?.mfaEmailVerified ||
    !!post.userId?.mfaTotpEnabled ||
    !!post.userId?.mfaRsaEnabled;
  const isUserReacted = reactInfo.isReact;
  const userReactionType = reactInfo.type;
  const parsedContentParts = useMemo(() => {
    const text = post.content || '';
    if (!text) return [] as Array<{ value: string; isHashtag: boolean }>;

    return text.split(HASHTAG_PATTERN).filter(Boolean).map((value) => ({
      value,
      isHashtag: HASHTAG_TOKEN_PATTERN.test(value),
    }));
  }, [post.content]);

  const handleHashtagPress = (hashtag: string) => {
    const normalized = hashtag.trim();
    if (!normalized) return;

    router.push({
      pathname: '/(tabs)/feed/search',
      params: { q: normalized },
    } as any);
  };

  const currentReactionVisual = useMemo(() => {
    if (!isUserReacted || !userReactionType) {
      return {
        iconName: 'thumb-up-outline' as const,
        emoji: null as string | null,
        color: isDark ? '#aaa' : '#666',
      };
    }

    switch (userReactionType) {
      case 'LIKE':
        return {
          iconName: null,
          emoji: '👍',
          color: '#0084ff',
        };
      case 'LOVE':
        return { iconName: null, emoji: '❤️', color: '#ff4757' };
      case 'HAHA':
        return { iconName: null, emoji: '😂', color: '#f39c12' };
      case 'WOW':
        return { iconName: null, emoji: '😮', color: '#f1c40f' };
      case 'SAD':
        return { iconName: null, emoji: '😢', color: '#f5b041' };
      case 'ANGRY':
        return { iconName: null, emoji: '😠', color: '#e74c3c' };
      default:
        return {
          iconName: 'thumb-up-outline' as const,
          emoji: null as string | null,
          color: isDark ? '#aaa' : '#666',
        };
    }
  }, [isUserReacted, userReactionType, isDark]);

  const topReactionEmojis = useMemo(() => {
    const reactionToEmoji: Record<ReactionType, string> = {
      LIKE: '👍',
      LOVE: '❤️',
      HAHA: '😂',
      WOW: '😮',
      SAD: '😢',
      ANGRY: '😠',
    };

    return (post.topReactions || [])
      .filter((reaction) => reaction.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3)
      .map((reaction) => reactionToEmoji[reaction.type]);
  }, [post.topReactions]);

  // Check if current user is the post owner
  const isOwnPost = currentUser?._id === post.userId._id;

  const getReactionEmoji = (type?: ReactionType | null) => {
    switch (type) {
      case 'LIKE':
        return '👍';
      case 'LOVE':
        return '❤️';
      case 'HAHA':
        return '😂';
      case 'WOW':
        return '😮';
      case 'SAD':
        return '😢';
      case 'ANGRY':
        return '😠';
      default:
        return '👍';
    }
  };

  const getDisplayName = (actor?: ReactionActor) => {
    const user = actor?.userId;
    if (!user) return 'Người dùng';
    if (currentUser?._id && user._id === currentUser._id) return 'Bạn';

    const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
    if (fullName) return fullName;
    if (user.username) return user.username;
    return 'Người dùng';
  };

  const getUserInitials = (user?: {
    firstName?: string;
    lastName?: string;
    username?: string;
  }) => {
    const first = user?.firstName?.trim() || '';
    const last = user?.lastName?.trim() || '';
    const initials = `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
    if (initials.trim()) return initials;

    const username = user?.username?.trim() || 'U';
    return username.slice(0, 2).toUpperCase();
  };

  const getActorInitials = (actor?: ReactionActor) => {
    const first = actor?.userId?.firstName?.trim() || '';
    const last = actor?.userId?.lastName?.trim() || '';
    const initials = `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
    if (initials.trim()) return initials;

    const username = actor?.userId?.username?.trim() || 'U';
    return username.slice(0, 2).toUpperCase();
  };

  const renderReactorAvatar = (actor: ReactionActor) => {
    const avatar = actor.userId?.avatar?.trim();

    if (avatar) {
      return (
        <Image
          source={{ uri: avatar }}
          style={styles.reactorAvatar}
        />
      );
    }

    return (
      <View style={[styles.reactorAvatar, styles.reactorAvatarFallback]}>
        <Text style={styles.reactorAvatarText}>{getActorInitials(actor)}</Text>
      </View>
    );
  };

  const renderAuthorAvatar = () => {
    const avatar = post.userId.avatar?.trim();
    if (avatar) {
      return (
        <Image
          source={{ uri: avatar }}
          style={styles.authorAvatar}
        />
      );
    }

    return (
      <View style={[styles.authorAvatar, styles.authorAvatarFallback]}>
        <Text style={styles.authorAvatarText}>{getUserInitials(post.userId)}</Text>
      </View>
    );
  };

  const handleReactorPress = (actor?: ReactionActor) => {
    const userId = actor?.userId?._id;
    if (!userId) return;

    if (currentUser?._id && userId === currentUser._id) {
      router.push('/(tabs)/profile' as any);
      return;
    }

    router.push({
      pathname: '/(tabs)/profile/[userId]',
      params: { userId },
    } as any);
  };

  const normalizeReactionDetails = (payload: any) => {
    const defaultCounts: Record<ReactionType, number> = {
      LIKE: 0,
      LOVE: 0,
      HAHA: 0,
      WOW: 0,
      SAD: 0,
      ANGRY: 0,
    };

    const source = payload?.data && (Array.isArray(payload.data) || payload.data?.data || payload.data?.counts)
      ? payload.data
      : payload;

    const list = Array.isArray(source)
      ? source
      : Array.isArray(source?.data)
        ? source.data
        : Array.isArray(source?.reactions)
          ? source.reactions
          : [];

    const actors: ReactionActor[] = list.map((item: any, index: number) => {
      const rawUser = item?.userId || item?.user || null;
      const userObj = rawUser && typeof rawUser === 'object'
        ? rawUser
        : rawUser
          ? { _id: String(rawUser) }
          : undefined;

      return {
        _id: item?._id || `${post._id}-reactor-${index}`,
        type: (item?.type || 'LIKE') as ReactionType,
        userId: userObj,
      };
    });

    const countedFromActors: Record<ReactionType, number> = {
      LIKE: 0,
      LOVE: 0,
      HAHA: 0,
      WOW: 0,
      SAD: 0,
      ANGRY: 0,
    };
    actors.forEach((actor) => {
      countedFromActors[actor.type] = (countedFromActors[actor.type] || 0) + 1;
    });

    const serverCounts = {
      ...defaultCounts,
      ...(source?.counts || {}),
    };

    return {
      data: actors,
      counts: {
        LIKE: Math.max(serverCounts.LIKE || 0, countedFromActors.LIKE || 0),
        LOVE: Math.max(serverCounts.LOVE || 0, countedFromActors.LOVE || 0),
        HAHA: Math.max(serverCounts.HAHA || 0, countedFromActors.HAHA || 0),
        WOW: Math.max(serverCounts.WOW || 0, countedFromActors.WOW || 0),
        SAD: Math.max(serverCounts.SAD || 0, countedFromActors.SAD || 0),
        ANGRY: Math.max(serverCounts.ANGRY || 0, countedFromActors.ANGRY || 0),
      },
    };
  };

  const filteredReactionActors = useMemo(() => {
    if (reactionFilter === 'ALL') return reactionDetailsActors;
    return reactionDetailsActors.filter((actor) => actor.type === reactionFilter);
  }, [reactionDetailsActors, reactionFilter]);

  const totalReactionCount = useMemo(
    () => Object.values(reactionDetailsCounts).reduce((sum, n) => sum + (n || 0), 0),
    [reactionDetailsCounts]
  );
  const isCommentsAllowed = post.allowComments !== false;
  const isSharesAllowed = post.allowShares !== false;
  const isReactionsAllowed = post.allowReactions !== false;

  const handleTopReactionsPress = async () => {
    setShowReactionDetails(true);
    setReactionDetailsLoading(true);
    setReactionFilter('ALL');

    try {
      const details = await reactionService.getPostReactions(post._id, 1, 80);
      const normalized = normalizeReactionDetails(details);
      setReactionDetailsCounts(normalized.counts);
      setReactionDetailsActors(normalized.data);
    } catch {
      setReactionDetailsCounts({ LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 });
      setReactionDetailsActors([]);
    } finally {
      setReactionDetailsLoading(false);
    }
  };

  // Handle reactions (with picker on long press)
  const handleReactionPressIn = () => {
    if (!isReactionsAllowed) return;
    isLongPressRef.current = false;
    pressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      reactionButtonRef.current?.measureInWindow((pageX, pageY, width, height) => {
        const screenCenterX = Dimensions.get('window').width / 2;
        setReactionPickerPosition({
          x: screenCenterX,
          y: pageY,
          anchorBottomY: pageY + height,
        });
        setShowReactionPicker(true);
      });
    }, 300);
  };

  const handleReactionPressOut = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const handleReactionPress = () => {
    handleReactionPressOut();
    if (!isReactionsAllowed) {
      appAlert('Thông báo', 'Bài viết này đã tắt tính năng bày tỏ cảm xúc.');
      return;
    }
    if (!isLongPressRef.current) {
      onReactionPress?.(post._id, 'LIKE', false);
    }
  };

  const handleReactionSelect = async (reactionType: ReactionType) => {
    if (!isReactionsAllowed) {
      setShowReactionPicker(false);
      return;
    }
    setShowReactionPicker(false);
    try {
      onReactionPress?.(post._id, reactionType, true);
    } catch (error) {
      console.error('Error selecting reaction:', error);
    }
  };

  // Navigate to author profile
  const handleAuthorPress = () => {
    if (post.userId._id === currentUser?._id) {
      router.push('/(tabs)/profile' as any);
    } else {
      router.push({
        pathname: '/(tabs)/profile/[userId]',
        params: {
          userId: post.userId._id,
          from: 'feed',
        },
      } as any);
    }
  };

  // Handle more menu actions
  const handleMoreMenuAction = async (action: PostMenuAction) => {
    switch (action) {
      case 'view-detail':
        router.push({
          pathname: '/(tabs)/feed/[postId]',
          params: { postId: post._id },
        } as any);
        break;
      case 'edit':
        router.push(`/(tabs)/post/${post._id}/edit` as any);
        break;
      case 'delete':
        await handleDeletePost();
        break;
      case 'copy-link':
        await handleCopyLink();
        break;
      case 'hide-post':
        handleHidePost();
        break;
    }
  };

  const buildPostLink = () => {
    const fallbackBase = API_CONFIG.API_BASE_URL.replace(/\/api\/v\d+\/?$/, '');
    const base = (API_CONFIG.WEB_APP_URL || fallbackBase).replace(/\/$/, '');
    return `${base}/post/${post._id}`;
  };

  const handleRepost = async () => {
    if (!isSharesAllowed) {
      appAlert('Thông báo', 'Bài viết này đã tắt tính năng chia sẻ.');
      return;
    }

    if (!currentUser?._id) {
      appAlert('Thông báo', 'Bạn cần đăng nhập để chia sẻ bài viết.');
      return;
    }

    if (isSharing) return;

    setIsSharing(true);
    try {
      await postService.create({
        userId: currentUser._id,
        sharedPostId: post._id,
        privacy: 'PUBLIC',
      });

      const nextPost = {
        ...post,
        totalShares: Math.max((post.totalShares || 0) + 1, 0),
      };
      updatePost(post._id, nextPost);
      onPostUpdated?.(post._id, nextPost);

      appAlert('Thành công', 'Đã chia sẻ bài viết lên bảng tin của bạn.');
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        'Không thể chia sẻ bài viết lúc này.';
      appAlert('Lỗi', Array.isArray(message) ? message.join(', ') : message);
    } finally {
      setIsSharing(false);
    }
  };

  const handleNativeShare = async () => {
    try {
      const link = buildPostLink();
      await Share.share({
        title: 'Chia sẻ bài viết',
        message: `Xem bài viết này: ${link}`,
        url: link,
      });
    } catch {
      appAlert('Lỗi', 'Không thể mở chia sẻ hệ thống. Vui lòng thử lại.');
    }
  };

  const openShareToChat = async () => {
    if (!isSharesAllowed) {
      appAlert('Thông báo', 'Bài viết này đã tắt tính năng chia sẻ.');
      return;
    }

    setShareChatVisible(true);
    setShareChatLoading(true);
    setShareChatSentIds(new Set());
    try {
      const res = await conversationService.getMyConversations();
      const conversations = (res?.data || res || []).filter((conversation: any) =>
        conversation?.type !== 'ALONE' && conversation?.type !== 'CHATBOT'
      );
      setShareChatConversations(conversations);
    } catch {
      setShareChatConversations([]);
    } finally {
      setShareChatLoading(false);
    }
  };

  const getConversationTitle = (conversation: any) => {
    if (conversation?.isGroup || conversation?.type === 'GROUP') {
      return conversation?.name || conversation?.nickname || 'Nhóm chat';
    }
    const other = (conversation?.participants || []).find(
      (participant: any) => String(participant?.user?._id || '') !== String(currentUser?._id || '')
    )?.user;
    return `${other?.firstName || ''} ${other?.lastName || ''}`.trim() || other?.username || 'Cuộc trò chuyện';
  };

  const getConversationAvatar = (conversation: any) => {
    if (conversation?.isGroup || conversation?.type === 'GROUP') return conversation?.avatar;
    const other = (conversation?.participants || []).find(
      (participant: any) => String(participant?.user?._id || '') !== String(currentUser?._id || '')
    )?.user;
    return other?.avatar;
  };

  const handleSendPostToConversation = (conversationId: string) => {
    if (!conversationId || shareChatSentIds.has(conversationId)) return;

    chatSocket.sendMessage(
      {
        conversationId,
        senderId: currentUser?._id || '',
        type: 'POST',
        postId: post._id,
        content: 'Đã chia sẻ bài viết',
      },
      (res: any) => {
        if (res?.success === false) {
          appAlert('Lỗi', res?.error || 'Không thể gửi bài viết vào tin nhắn.');
          return;
        }
        setShareChatSentIds((prev) => new Set(prev).add(conversationId));
      },
    );
  };

  const handleSharePost = () => {
    if (!isSharesAllowed) {
      appAlert('Thông báo', 'Bài viết này đã tắt tính năng chia sẻ.');
      return;
    }

    if (isSharing) return;

    appAlert('Chia sẻ bài viết', 'Chọn cách bạn muốn chia sẻ:', [
      {
        text: 'Đăng lại lên bảng tin',
        onPress: () => {
          void handleRepost();
        },
      },
      {
        text: 'Gửi vào tin nhắn',
        onPress: () => {
          void openShareToChat();
        },
      },
      {
        text: 'Chia sẻ qua ứng dụng khác',
        onPress: () => {
          void handleNativeShare();
        },
      },
      {
        text: 'Sao chép liên kết',
        onPress: () => {
          void handleCopyLink();
        },
      },
      { text: 'Huỷ', style: 'cancel' },
    ]);
  };

  const handleCopyLink = async () => {
    try {
      await Clipboard.setStringAsync(buildPostLink());
      appAlert('Thành công', 'Đã sao chép liên kết bài viết');
    } catch {
      appAlert('Lỗi', 'Không thể sao chép liên kết. Vui lòng thử lại.');
    }
  };

  const handleHidePost = () => {
    removePost(post._id);
    appAlert('Đã ẩn bài viết', 'Bài viết sẽ không còn hiển thị trong bảng tin của bạn.');
  };

  const handleDeletePost = async () => {
    appAlert(
      'Xoá bài viết',
      'Bạn có chắc muốn xoá bài viết này? Hành động này không thể được hoàn tác.',
      [
        {
          text: 'Huỷ',
          onPress: () => {},
          style: 'cancel',
        },
        {
          text: 'Xoá',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await postService.delete(post._id);
              removePost(post._id);
              onPostDeleted?.(post._id);
              appAlert('Thành công', 'Bài viết đã được xoá');
            } catch (error: any) {
              const errorMsg = error.response?.data?.message || 'Không thể xoá bài viết';
              appAlert('Lỗi', errorMsg);
            } finally {
              setIsDeleting(false);
            }
          },
          style: 'destructive',
        },
      ]
    );
  };

  const handleCommentPress = () => {
    if (!isCommentsAllowed) {
      appAlert('Thông báo', 'Bài viết này đã tắt tính năng bình luận.');
      return;
    }

    if (onCommentPress) {
      onCommentPress(post._id);
      return;
    }

    router.push({
      pathname: '/(tabs)/feed/[postId]',
      params: { postId: post._id },
    } as any);
  };

  const handleMoreMenuPress = () => {
    moreMenuRef.current?.show();
  };

  const openMediaViewer = (index: number) => {
    setViewerMediaIndex(index);
    setShowMediaViewer(true);
    requestAnimationFrame(() => {
      mediaViewerListRef.current?.scrollToIndex({ index, animated: false });
    });
  };

  const formatVideoDuration = (duration?: number) => {
    if (!duration || Number.isNaN(duration)) return 'Video';
    const totalSeconds = Math.max(0, Math.floor(duration));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const renderMediaTile = (
    item: PostMediaItem,
    index: number,
    width: number,
    height: number,
    showMoreOverlay: boolean = false
  ) => {
    const isVideo = item.mediaType === 'VIDEO';

    if (isVideo) {
      const isVideoActive = shouldAutoPlay && !!item.url;

      if (!isVideoActive) {
        return (
          <TouchableOpacity
            key={`${post._id}-grid-media-${index}`}
            activeOpacity={0.9}
            onPress={() => openMediaViewer(index)}
            style={[styles.mediaTile, { width, height }]}
          >
            <View style={styles.mediaTileInner}>
              <PostInlineVideoPlayer url={item.url} shouldPlay={false} />
            </View>

            <View style={styles.videoBadge}>
              <Ionicons name="videocam" size={12} color="#fff" />
              <Text style={styles.videoBadgeText}>{formatVideoDuration(item.duration)}</Text>
            </View>

            {showMoreOverlay && (
              <View style={styles.moreMediaOverlay}>
                <Text style={styles.moreMediaText}>+{hiddenMediaCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        );
      }

      return (
        <View key={`${post._id}-grid-media-${index}`} style={[styles.mediaTile, { width, height }]}> 
          <View style={styles.mediaTileInner}>
            <PostInlineVideoPlayer url={item.url} shouldPlay />
          </View>

          <View style={styles.videoBadge}>
            <Ionicons name="videocam" size={12} color="#fff" />
            <Text style={styles.videoBadgeText}>{formatVideoDuration(item.duration)}</Text>
          </View>

          {showMoreOverlay && (
            <View style={styles.moreMediaOverlay}>
              <Text style={styles.moreMediaText}>+{hiddenMediaCount}</Text>
            </View>
          )}
        </View>
      );
    }

    return (
      <TouchableOpacity
        key={`${post._id}-grid-media-${index}`}
        activeOpacity={0.9}
        onPress={() => openMediaViewer(index)}
        style={[styles.mediaTile, { width, height }]}
      >
        <Image source={{ uri: item.url }} style={styles.mediaTileImage} resizeMode="cover" />

        {showMoreOverlay && (
          <View style={styles.moreMediaOverlay}>
            <Text style={styles.moreMediaText}>+{hiddenMediaCount}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderMediaGrid = () => {
    const count = displayedMedia.length;
    if (!count) return null;

    if (count === 1) {
      return renderMediaTile(displayedMedia[0], 0, mediaWidth, 320);
    }

    if (count === 2) {
      return (
        <View style={styles.mediaRow}>
          {renderMediaTile(displayedMedia[0], 0, mediaHalf, 220)}
          <View style={{ width: mediaGap }} />
          {renderMediaTile(displayedMedia[1], 1, mediaHalf, 220)}
        </View>
      );
    }

    if (count === 3) {
      return (
        <View style={styles.mediaRow}>
          {renderMediaTile(displayedMedia[0], 0, mediaHalf, mediaHalf * 2 + mediaGap)}
          <View style={{ width: mediaGap }} />
          <View>
            {renderMediaTile(displayedMedia[1], 1, mediaHalf, mediaHalf)}
            <View style={{ height: mediaGap }} />
            {renderMediaTile(displayedMedia[2], 2, mediaHalf, mediaHalf)}
          </View>
        </View>
      );
    }

    return (
      <View>
        <View style={styles.mediaRow}>
          {renderMediaTile(displayedMedia[0], 0, mediaHalf, mediaHalf)}
          <View style={{ width: mediaGap }} />
          {renderMediaTile(displayedMedia[1], 1, mediaHalf, mediaHalf)}
        </View>
        <View style={{ height: mediaGap }} />
        <View style={styles.mediaRow}>
          {renderMediaTile(displayedMedia[2], 2, mediaHalf, mediaHalf)}
          <View style={{ width: mediaGap }} />
          {renderMediaTile(displayedMedia[3], 3, mediaHalf, mediaHalf, hiddenMediaCount > 0)}
        </View>
      </View>
    );
  };

  const renderViewerMediaItem = ({ item }: { item: PostMediaItem }) => {
    const isVideo = item.mediaType === 'VIDEO';

    return (
      <View style={[styles.viewerMediaSlide, { width: mediaWidth }]}> 
        {isVideo ? (
          <View style={styles.viewerVideoWrap}>
            <PostViewerVideo url={item.url} />
          </View>
        ) : (
          <Image source={{ uri: item.url }} style={styles.viewerImage} resizeMode="contain" />
        )}
      </View>
    );
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
    >
      {/* Header - Avatar, Author, Timestamp, More Menu */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleAuthorPress} activeOpacity={0.7}>
          {renderAuthorAvatar()}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.authorInfo}
          onPress={handleAuthorPress}
          activeOpacity={0.7}
        >
          <Text style={[styles.authorName, { color: isDark ? '#fff' : '#000' }]}>
            {authorName}
          </Text>
          {(post.userId.username || isAuthorVerified) && (
            <View style={styles.usernameRow}>
              {post.userId.username ? (
                <Text style={[styles.username, { color: isDark ? '#aaa' : '#666' }]}>
                  @{post.userId.username}
                </Text>
              ) : null}
              {isAuthorVerified ? (
                <Ionicons name="checkmark-circle" size={14} color="#1d9bf0" />
              ) : null}
            </View>
          )}
          <Text style={[styles.timestamp, { color: isDark ? '#999' : '#888' }]}>
            {formattedTime}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.moreButton}
          onPress={handleMoreMenuPress}
          disabled={isDeleting}
        >
          {isDeleting ? (
            <ActivityIndicator size="small" color={isDark ? '#aaa' : '#666'} />
          ) : (
            <Ionicons
              name="ellipsis-vertical"
              size={20}
              color={isDark ? '#aaa' : '#666'}
            />
          )}
        </TouchableOpacity>
      </View>

      {/* Content */}
      <Text style={[styles.content, { color: isDark ? '#fff' : '#000' }]}>
        {parsedContentParts.length > 0
          ? parsedContentParts.map((part, index) =>
              part.isHashtag ? (
                <Text
                  key={`${post._id}-content-${index}`}
                  style={styles.hashtagLink}
                  onPress={() => handleHashtagPress(part.value)}
                >
                  {part.value}
                </Text>
              ) : (
                <Text key={`${post._id}-content-${index}`}>{part.value}</Text>
              )
            )
          : post.content}
      </Text>

      {/* Media Grid */}
      {!post.sharedPostId && !!post.media?.length && (
        <View style={styles.mediaContainer}>
          {renderMediaGrid()}

          {hasMultipleMedia && (
            <View style={styles.mediaCounter}>
              <Text style={styles.mediaCounterText}>{post.media.length} mục media</Text>
            </View>
          )}
        </View>
      )}

      {/* Shared Post Preview */}
      {post.sharedPostId && typeof post.sharedPostId === 'object' && (
        <SharedPostPreview post={post.sharedPostId as Post} />
      )}

      {/* Action Buttons */}
      <View
        style={[
          styles.actionsContainer,
          { borderTopColor: isDark ? '#333' : '#e5e5e5' },
        ]}
      >
        <View ref={reactionButtonRef} style={styles.actionButton}>
          <TouchableOpacity
            style={styles.actionButtonContent}
            onPress={handleReactionPress}
            onPressIn={handleReactionPressIn}
            onPressOut={handleReactionPressOut}
            disabled={isLoadingReaction || !isReactionsAllowed}
            activeOpacity={0.7}
          >
            {isLoadingReaction ? (
              <ActivityIndicator size="small" color="#ff4757" />
            ) : (
              <>
                {currentReactionVisual.emoji ? (
                  <Text style={styles.reactionEmoji}>{currentReactionVisual.emoji}</Text>
                ) : (
                  <MaterialCommunityIcons
                    name={currentReactionVisual.iconName || 'thumb-up-outline'}
                    size={20}
                    color={isReactionsAllowed ? currentReactionVisual.color : isDark ? '#666' : '#aaa'}
                  />
                )}
                <Text style={[styles.actionText, { color: isReactionsAllowed ? currentReactionVisual.color : isDark ? '#666' : '#aaa' }]}>
                  {post.totalReacts}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.actionButton, styles.actionInlineContent]}
          onPress={handleCommentPress}
          disabled={!isCommentsAllowed}
          activeOpacity={0.7}
        >
          <Ionicons
            name="chatbubble-outline"
            size={20}
            color={isCommentsAllowed ? (isDark ? '#aaa' : '#666') : isDark ? '#666' : '#aaa'}
          />
          <Text style={[styles.actionText, { color: isCommentsAllowed ? (isDark ? '#aaa' : '#666') : isDark ? '#666' : '#aaa' }]}>
            {post.totalComments}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.actionInlineContent]}
          onPress={handleSharePost}
          disabled={isSharing || !isSharesAllowed}
          activeOpacity={0.7}
        >
          {isSharing ? (
            <ActivityIndicator size="small" color={isDark ? '#aaa' : '#666'} />
          ) : (
            <Ionicons
              name="share-social-outline"
              size={20}
              color={isSharesAllowed ? (isDark ? '#aaa' : '#666') : isDark ? '#666' : '#aaa'}
            />
          )}
          <Text style={[styles.actionText, { color: isSharesAllowed ? (isDark ? '#aaa' : '#666') : isDark ? '#666' : '#aaa' }]}>
            {post.totalShares}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.topReactionContainer]}
          activeOpacity={0.7}
          onPress={handleTopReactionsPress}
        >
          {topReactionEmojis.length > 0 ? (
            topReactionEmojis.map((emoji, index) => (
              <Text
                key={`${emoji}-${index}`}
                style={[styles.topReactionEmoji, index > 0 ? styles.topReactionOverlap : null]}
              >
                {emoji}
              </Text>
            ))
          ) : (
            <Ionicons
              name="happy-outline"
              size={20}
              color={isDark ? '#aaa' : '#666'}
            />
          )}
        </TouchableOpacity>
      </View>

      {/* More Menu */}
      <PostMoreMenu
        ref={moreMenuRef}
        postId={post._id}
        isOwnPost={isOwnPost}
        onAction={handleMoreMenuAction}
        onDelete={async () => await handleDeletePost()}
        isDeleting={isDeleting}
      />

      <Modal visible={shareChatVisible} transparent animationType="fade" onRequestClose={() => setShareChatVisible(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalDismissArea} activeOpacity={1} onPress={() => setShareChatVisible(false)} />
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#171717' : '#fff' }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: isDark ? '#fff' : '#111' }]}>Gửi vào tin nhắn</Text>
              <TouchableOpacity onPress={() => setShareChatVisible(false)} style={styles.modalCloseButton}>
                <Ionicons name="close" size={22} color={isDark ? '#ddd' : '#333'} />
              </TouchableOpacity>
            </View>

            {shareChatLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" color="#0084ff" />
              </View>
            ) : (
              <FlatList
                data={shareChatConversations}
                keyExtractor={(item) => String(item?._id || Math.random())}
                style={{ maxHeight: 360 }}
                ListEmptyComponent={<Text style={[styles.modalEmptyText, { color: isDark ? '#aaa' : '#777' }]}>Không có cuộc trò chuyện để gửi.</Text>}
                renderItem={({ item }) => {
                  const id = String(item?._id || '');
                  const sent = shareChatSentIds.has(id);
                  const title = getConversationTitle(item);
                  const avatarUri = getConversationAvatar(item) || `https://ui-avatars.com/api/?name=${encodeURIComponent(title)}&background=random`;

                  return (
                    <View style={styles.shareChatRow}>
                      <Image source={{ uri: avatarUri }} style={styles.shareChatAvatar} />
                      <Text style={[styles.shareChatTitle, { color: isDark ? '#fff' : '#111' }]} numberOfLines={1}>{title}</Text>
                      <TouchableOpacity
                        style={[styles.shareChatSendButton, sent && styles.shareChatSentButton]}
                        onPress={() => handleSendPostToConversation(id)}
                        disabled={sent}
                      >
                        <Text style={[styles.shareChatSendText, sent && styles.shareChatSentText]}>{sent ? 'Đã gửi' : 'Gửi'}</Text>
                      </TouchableOpacity>
                    </View>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={showMediaViewer} transparent={false} animationType="fade" onRequestClose={() => setShowMediaViewer(false)}>
        <View style={styles.viewerContainer}>
          <View style={styles.viewerHeader}>
            <TouchableOpacity onPress={() => setShowMediaViewer(false)} style={styles.viewerCloseButton}>
              <Ionicons name="close" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.viewerCounterText}>{viewerMediaIndex + 1} / {post.media.length}</Text>
          </View>

          <FlatList
            ref={mediaViewerListRef}
            data={post.media}
            horizontal
            pagingEnabled
            bounces={false}
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item, index) => `viewer-${post._id}-${index}-${item.publicId || 'noid'}`}
            renderItem={renderViewerMediaItem}
            initialScrollIndex={viewerMediaIndex}
            onScrollToIndexFailed={() => {}}
            onMomentumScrollEnd={(event) => {
              const nextIndex = Math.round(event.nativeEvent.contentOffset.x / mediaWidth);
              setViewerMediaIndex(nextIndex);
            }}
          />
        </View>
      </Modal>

      <HorizontalReactionPicker
        ref={reactionPickerRef}
        visible={showReactionPicker}
        renderMode="screen"
        position={reactionPickerPosition}
        onSelectReaction={handleReactionSelect}
        userReactionType={userReactionType as ReactionType | null | undefined}
        onRequestClose={() => setShowReactionPicker(false)}
      />

      <Modal visible={showReactionDetails} transparent animationType="fade" onRequestClose={() => setShowReactionDetails(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalDismissArea} activeOpacity={1} onPress={() => setShowReactionDetails(false)} />
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#171717' : '#fff' }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: isDark ? '#fff' : '#111' }]}>Tương tác bài viết ({post.totalReacts || 0})</Text>
              <TouchableOpacity onPress={() => setShowReactionDetails(false)}>
                <Ionicons name="close" size={20} color={isDark ? '#bbb' : '#666'} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalCountsRow}>
              <TouchableOpacity
                style={[
                  styles.modalCountChip,
                  { backgroundColor: reactionFilter === 'ALL' ? '#ff4757' : isDark ? '#232323' : '#f0f2f5' },
                ]}
                onPress={() => setReactionFilter('ALL')}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalCountText, { color: reactionFilter === 'ALL' ? '#fff' : isDark ? '#ddd' : '#333' }]}>Tất cả {totalReactionCount}</Text>
              </TouchableOpacity>
              {(['LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'ANGRY'] as ReactionType[]).map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.modalCountChip,
                    { backgroundColor: reactionFilter === type ? '#ff4757' : isDark ? '#232323' : '#f0f2f5' },
                  ]}
                  onPress={() => setReactionFilter(type)}
                  activeOpacity={0.8}
                >
                  <Text>{getReactionEmoji(type)}</Text>
                  <Text style={[styles.modalCountText, { color: reactionFilter === type ? '#fff' : isDark ? '#ddd' : '#333' }]}>{reactionDetailsCounts[type] || 0}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {reactionDetailsLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="small" color="#ff4757" />
              </View>
            ) : (
              <FlatList
                data={filteredReactionActors}
                keyExtractor={(item) => item._id}
                ListEmptyComponent={<Text style={[styles.modalEmptyText, { color: isDark ? '#aaa' : '#777' }]}>Không có dữ liệu cho loại reaction này.</Text>}
                renderItem={({ item }) => (
                  <View style={styles.reactorRow}>
                    {renderReactorAvatar(item)}
                    <View style={styles.reactorInfo}>
                      <TouchableOpacity onPress={() => handleReactorPress(item)}>
                        <Text style={[styles.reactorName, styles.reactorNameLink, { color: isDark ? '#fff' : '#111' }]}>{getDisplayName(item)}</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.reactorEmoji}>{getReactionEmoji(item.type)}</Text>
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

    </View>
  );
});

PostItem.displayName = 'PostItem';

const styles = StyleSheet.create({
  container: {
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
  },
  authorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  authorAvatarFallback: {
    backgroundColor: '#0084ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorAvatarText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  authorInfo: {
    flex: 1,
  },
  authorName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  username: {
    fontSize: 12,
    marginBottom: 2,
  },
  usernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  timestamp: {
    fontSize: 11,
  },
  moreButton: {
    padding: 8,
    marginRight: -8,
  },
  content: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  hashtagLink: {
    color: '#0084FF',
    fontWeight: '600',
  },
  mediaContainer: {
    position: 'relative',
    backgroundColor: '#000',
  },
  mediaRow: {
    flexDirection: 'row',
  },
  mediaTile: {
    overflow: 'hidden',
    borderRadius: 0,
  },
  mediaTileImage: {
    width: '100%',
    height: '100%',
  },
  mediaTileInner: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  mediaInlineVideo: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
  videoPlayerContainer: {
    width: '100%',
    height: '100%',
  },
  videoTapLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  videoReplayOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  videoReplayText: {
    marginTop: 6,
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  mediaInlineVideoPreview: {
    backgroundColor: '#0f1115',
  },
  mediaImage: {
    width: '100%',
    height: 300,
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoOverlayText: {
    marginTop: 8,
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  videoBadge: {
    position: 'absolute',
    left: 10,
    top: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  videoBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  moreMediaOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreMediaText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '800',
  },
  mediaCounter: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  mediaCounterText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
  actionsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  actionButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionInlineContent: {
    flexDirection: 'row',
    gap: 6,
  },
  actionButtonContent: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 6,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '500',
  },
  reactionEmoji: {
    fontSize: 18,
    lineHeight: 20,
  },
  topReactionContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topReactionEmoji: {
    fontSize: 18,
    lineHeight: 20,
  },
  topReactionOverlap: {
    marginLeft: -4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  modalDismissArea: {
    flex: 1,
  },
  modalCard: {
    minHeight: 260,
    maxHeight: '70%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalCloseButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareChatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  shareChatAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 10,
  },
  shareChatTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  shareChatSendButton: {
    borderRadius: 16,
    backgroundColor: '#0084ff',
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginLeft: 10,
  },
  shareChatSentButton: {
    backgroundColor: '#e5e7eb',
  },
  shareChatSendText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  shareChatSentText: {
    color: '#4b5563',
  },
  modalCountsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  modalCountChip: {
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  modalCountText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalLoading: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  modalEmptyText: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 14,
  },
  reactorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  reactorAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 10,
  },
  reactorAvatarFallback: {
    backgroundColor: '#0084ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactorAvatarText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  reactorInfo: {
    flex: 1,
  },
  reactorName: {
    fontSize: 14,
    fontWeight: '600',
  },
  reactorNameLink: {
    textDecorationLine: 'underline',
  },
  reactorEmoji: {
    fontSize: 18,
  },
  viewerContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  viewerHeader: {
    position: 'absolute',
    top: 46,
    left: 0,
    right: 0,
    zIndex: 5,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewerCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  viewerCounterText: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    fontSize: 12,
    fontWeight: '600',
  },
  viewerMediaSlide: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerImage: {
    width: '100%',
    height: '100%',
  },
  viewerVideoWrap: {
    width: '92%',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    backgroundColor: '#101319',
    borderWidth: 1,
    borderColor: '#1f2733',
  },
  viewerVideoPlayer: {
    width: '100%',
    height: 320,
    borderRadius: 12,
    backgroundColor: '#000',
  },
  viewerVideoUnavailable: {
    width: '100%',
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111',
    borderRadius: 12,
  },
  viewerVideoHint: {
    marginTop: 6,
    color: '#9db0c7',
    fontSize: 13,
    textAlign: 'center',
  },
});
