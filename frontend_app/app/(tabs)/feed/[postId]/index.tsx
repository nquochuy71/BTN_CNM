import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Alert,
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';
import { VideoView, useVideoPlayer } from 'expo-video';

import { postService } from '@/src/services/postService';
import { commentService } from '@/src/services/commentService';
import { reactionService } from '@/src/services/reactionService';
import { Post } from '@/src/types/post';
import { useAuthStore } from '@/src/store/useAuthStore';
import { useFeedStore } from '@/src/store/useFeedStore';
import { HorizontalReactionPicker, ReactionType } from '@/src/components/common/HorizontalReactionPicker';
import { PostItem } from '@/src/components/feed/PostItem';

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

type UserRef = {
  _id: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  avatar?: string;
};

type ReplyTarget = {
  commentId: string;
  authorName: string;
  authorId?: string;
  authorMention: string;
};

type EditTarget = {
  commentId: string;
  parentCommentId?: string;
};

type CommentItem = {
  _id: string;
  postId: string;
  parentId?: string | null;
  userId: UserRef;
  mentionUserId?: string;
  content?: string;
  media?: Array<{ mediaType: 'IMAGE' | 'VIDEO'; url: string }>;
  totalReplies?: number;
  totalLikes?: number;
  topReactions?: Array<{ type: ReactionType; count: number }>;
  reactInfo?: {
    isReact: boolean;
    type?: ReactionType | null;
  };
  createdAt: string;
  isOptimistic?: boolean;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type CommentListResponse = {
  data: CommentItem[];
  pagination?: Pagination;
};

type ReactionActor = {
  _id: string;
  type: ReactionType;
  userId?: UserRef;
};

type ReactionDetailsPayload = {
  data: ReactionActor[];
  counts: Record<ReactionType, number>;
};

type ReactionFilter = 'ALL' | ReactionType;
type PostMediaItem = Post['media'][number];

const COMMENT_LIMIT = 10;
const REPLY_LIMIT = 5;
const HASHTAG_PATTERN = /(#[\w\u00C0-\u024F\u1E00-\u1EFF]+)/g;
const HASHTAG_TOKEN_PATTERN = /^#[\w\u00C0-\u024F\u1E00-\u1EFF]+$/;

const DetailViewerVideoPlayer = React.memo(({ url }: { url: string }) => {
  const [hasEnded, setHasEnded] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const player = useVideoPlayer({ uri: url }, (p) => {
    p.loop = false;
    p.muted = false;
  });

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

DetailViewerVideoPlayer.displayName = 'DetailViewerVideoPlayer';

const DetailInlineVideoActivePlayer = React.memo(({ url, shouldPlay }: { url: string; shouldPlay: boolean }) => {
  const [hasEnded, setHasEnded] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const player = useVideoPlayer({ uri: url }, (p) => {
    p.loop = false;
    p.muted = false;
  });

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
        style={styles.postMediaInlineVideo}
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

DetailInlineVideoActivePlayer.displayName = 'DetailInlineVideoActivePlayer';

const DetailInlineVideoPlayer = React.memo(({ url, shouldPlay }: { url?: string; shouldPlay: boolean }) => {
  if (!url) {
    return (
      <View style={[styles.postMediaVideoTile, styles.postMediaVideoPreview]}>
        <Ionicons name="play-circle" size={46} color="#ff4757" />
        <Text style={styles.postMediaVideoLabel}>Video không hợp lệ</Text>
      </View>
    );
  }

  if (!shouldPlay) {
    return (
      <View style={[styles.postMediaVideoTile, styles.postMediaVideoPreview]}>
        <Ionicons name="play-circle" size={46} color="#ff4757" />
        <Text style={styles.postMediaVideoLabel}>Video</Text>
      </View>
    );
  }

  return <DetailInlineVideoActivePlayer url={url} shouldPlay={shouldPlay} />;
});

DetailInlineVideoPlayer.displayName = 'DetailInlineVideoPlayer';

export default function PostDetailScreen() {
  const router = useRouter();
  const isDetailFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { postId, source } = useLocalSearchParams<{ postId: string; source?: string }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const authUser = useAuthStore((state) => state.user);
  const updateFeedPost = useFeedStore((state) => state.updatePost);
  const removeFeedPost = useFeedStore((state) => state.removePost);
  const isFromNotification = source === 'notification';

  const handleBackNavigation = useCallback(() => {
    if (isFromNotification) {
      router.replace('/(tabs)/notifications');
      return;
    }

    // Fallback an toàn: nếu không có history (mở deeplink/QR/notification) thì về feed
    if (typeof (router as any).canGoBack === 'function' && (router as any).canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/feed');
    }
  }, [isFromNotification, router]);

  const [post, setPost] = useState<Post | null>(null);
  const [postLoading, setPostLoading] = useState(true);
  const [postError, setPostError] = useState<string | null>(null);

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsTotalPages, setCommentsTotalPages] = useState(1);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsLoadingMore, setCommentsLoadingMore] = useState(false);

  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [repliesByComment, setRepliesByComment] = useState<Record<string, CommentItem[]>>({});
  const [repliesLoading, setRepliesLoading] = useState<Record<string, boolean>>({});

  const [commentInput, setCommentInput] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [deletingCommentIds, setDeletingCommentIds] = useState<Record<string, boolean>>({});
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [showMediaViewer, setShowMediaViewer] = useState(false);
  const [viewerMediaIndex, setViewerMediaIndex] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [reactionPickerVisible, setReactionPickerVisible] = useState(false);
  const [reactionPickerPosition, setReactionPickerPosition] = useState<{ x: number; y: number; anchorBottomY?: number }>({
    x: 0,
    y: 0,
  });
  const [reactionPickerTarget, setReactionPickerTarget] = useState<{ commentId: string; parentId?: string } | null>(null);
  const [reactionDetailsVisible, setReactionDetailsVisible] = useState(false);
  const [reactionDetailsLoading, setReactionDetailsLoading] = useState(false);
  const [reactionDetailsTitle, setReactionDetailsTitle] = useState('Tương tác');
  const [reactionFilter, setReactionFilter] = useState<ReactionFilter>('ALL');
  const [reactionDetailsCounts, setReactionDetailsCounts] = useState<Record<ReactionType, number>>({
    LIKE: 0,
    LOVE: 0,
    HAHA: 0,
    WOW: 0,
    SAD: 0,
    ANGRY: 0,
  });
  const [reactionDetailsActors, setReactionDetailsActors] = useState<ReactionActor[]>([]);
  const [isPostReactionLoading, setIsPostReactionLoading] = useState(false);
  const parsedPostContentParts = useMemo(() => {
    const text = post?.content || '';
    if (!text) return [] as Array<{ value: string; isHashtag: boolean }>;

    return text.split(HASHTAG_PATTERN).filter(Boolean).map((value) => ({
      value,
      isHashtag: HASHTAG_TOKEN_PATTERN.test(value),
    }));
  }, [post?.content]);

  const handleHashtagPress = useCallback(
    (hashtag: string) => {
      const normalized = hashtag.trim();
      if (!normalized) return;

      router.push({
        pathname: '/(tabs)/feed/search',
        params: { q: normalized },
      } as any);
    },
    [router]
  );
  const isLongPressReactionRef = useRef(false);
  const mediaViewerListRef = useRef<FlatList<PostMediaItem>>(null);

  const canLoadMore = commentsPage < commentsTotalPages;
  // Keep media layout identical to feed PostItem.
  const mediaWidth = Dimensions.get('window').width;
  const mediaGap = 2;
  const mediaHalf = (mediaWidth - mediaGap) / 2;
  const displayedMedia = post?.media?.slice(0, 4) || [];
  const hiddenMediaCount = Math.max((post?.media?.length || 0) - 4, 0);
  const shouldAutoPlayInlineVideo = isDetailFocused && !showMediaViewer;

  const authorName = useMemo(() => {
    if (!post?.userId) return 'Người dùng';
    return `${post.userId.firstName ?? ''} ${post.userId.lastName ?? ''}`.trim() || 'Người dùng';
  }, [post]);

  const formattedPostTime = useMemo(() => {
    if (!post?.createdAt) return 'Vừa xong';
    try {
      return formatDistanceToNow(new Date(post.createdAt), {
        addSuffix: true,
        locale: vi,
      });
    } catch {
      return 'Vừa xong';
    }
  }, [post?.createdAt]);

  const isPostOwner = useMemo(() => {
    if (!post?.userId?._id || !authUser?._id) return false;
    return post.userId._id === authUser._id;
  }, [post?.userId?._id, authUser?._id]);

  const syncPostTopReactions = useCallback(async () => {
    if (!postId) return;

    try {
      const summary = await reactionService.getFactorReactionsSummary('POST', [postId]);
      const summaryItem = summary?.[postId];
      if (!summaryItem) return;

      setPost((prev) =>
        prev
          ? {
              ...prev,
              topReactions: Array.isArray(summaryItem.topReactions) ? summaryItem.topReactions : prev.topReactions,
              reactInfo: {
                isReact: !!summaryItem.userReaction,
                type: summaryItem.userReaction || null,
              },
            }
          : prev
      );
    } catch {
      // ignore summary sync errors
    }
  }, [postId]);

  const handlePostReactionPress = useCallback(
    async (targetPostId: string, type: ReactionType = 'LIKE', fromPicker: boolean = false) => {
      if (!post || targetPostId !== post._id || isPostReactionLoading) return;

      if (post.allowReactions === false) {
        appAlert('Thông báo', 'Bài viết này đã tắt tính năng bày tỏ cảm xúc.');
        return;
      }

      const currentIsReact = post.reactInfo?.isReact || false;
      const currentType = post.reactInfo?.type || null;
      const currentTotalReacts = post.totalReacts || 0;

      let nextIsReact = currentIsReact;
      let nextType = currentType;
      let nextTotalReacts = currentTotalReacts;

      if (fromPicker) {
        if (!currentIsReact) {
          nextIsReact = true;
          nextType = type;
          nextTotalReacts = currentTotalReacts + 1;
        } else if (currentType !== type) {
          nextIsReact = true;
          nextType = type;
          nextTotalReacts = currentTotalReacts;
        }
      } else {
        const toggledOn = !currentIsReact;
        nextIsReact = toggledOn;
        nextType = toggledOn ? 'LIKE' : null;
        nextTotalReacts = toggledOn ? currentTotalReacts + 1 : Math.max(currentTotalReacts - 1, 0);
      }

      setPost((prev) =>
        prev
          ? {
              ...prev,
              totalReacts: nextTotalReacts,
              reactInfo: {
                isReact: nextIsReact,
                type: nextType,
              },
            }
          : prev
      );
      setIsPostReactionLoading(true);

      try {
        const response = await reactionService.toggleReaction(post._id, type);
        const serverType = response?.reaction?.type || null;
        const serverAction = response?.action;
        const serverTotalReacts =
          typeof response?.totalReacts === 'number' ? response.totalReacts : nextTotalReacts;
        const serverReactInfo =
          serverAction === 'removed'
            ? { isReact: false, type: null }
            : { isReact: true, type: serverType || type };

        setPost((prev) =>
          prev
            ? {
                ...prev,
                totalReacts: serverTotalReacts,
                reactInfo: serverReactInfo,
              }
            : prev
        );

        const feedPost = useFeedStore.getState().posts.find((item) => item._id === post._id);
        if (feedPost) {
          updateFeedPost(post._id, {
            ...feedPost,
            totalReacts: serverTotalReacts,
            reactInfo: serverReactInfo,
          });
        }

        await syncPostTopReactions();
      } catch (error) {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                totalReacts: currentTotalReacts,
                reactInfo: {
                  isReact: currentIsReact,
                  type: currentType,
                },
              }
            : prev
        );
        console.error('[PostDetail] toggle post reaction error', error);
      } finally {
        setIsPostReactionLoading(false);
      }
    },
    [isPostReactionLoading, post, syncPostTopReactions, updateFeedPost]
  );

  const parseCommentResponse = (payload: any): CommentListResponse => {
    if (!payload) {
      return { data: [], pagination: { page: 1, limit: COMMENT_LIMIT, total: 0, totalPages: 1 } };
    }

    if (Array.isArray(payload)) {
      return {
        data: payload,
        pagination: {
          page: 1,
          limit: COMMENT_LIMIT,
          total: payload.length,
          totalPages: 1,
        },
      };
    }

    return {
      data: Array.isArray(payload.data) ? payload.data : [],
      pagination: payload.pagination ?? {
        page: 1,
        limit: COMMENT_LIMIT,
        total: 0,
        totalPages: 1,
      },
    };
  };

  const getCommentReactionVisual = (reactInfo?: { isReact: boolean; type?: ReactionType | null }) => {
    if (!reactInfo?.isReact || !reactInfo.type) {
      return { label: 'Thích', color: isDark ? '#999' : '#666' };
    }

    switch (reactInfo.type) {
      case 'LIKE':
        return { label: '👍 Thích', color: '#0084ff' };
      case 'LOVE':
        return { label: '❤️ Yêu thích', color: '#ff4757' };
      case 'HAHA':
        return { label: '😂 Cười', color: '#f39c12' };
      case 'WOW':
        return { label: '😮 Bất ngờ', color: '#f1c40f' };
      case 'SAD':
        return { label: '😢 Buồn', color: '#f5b041' };
      case 'ANGRY':
        return { label: '😠 Phẫn nộ', color: '#e74c3c' };
      default:
        return { label: 'Thích', color: isDark ? '#999' : '#666' };
    }
  };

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

  const normalizeReactionDetails = useCallback((payload: any, fallbackIdPrefix: string): ReactionDetailsPayload => {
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
        _id: item?._id || `${fallbackIdPrefix}-${index}`,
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
  }, []);

  const filteredReactionActors = useMemo(() => {
    if (reactionFilter === 'ALL') return reactionDetailsActors;
    return reactionDetailsActors.filter((actor) => actor.type === reactionFilter);
  }, [reactionDetailsActors, reactionFilter]);

  const totalReactionCount = useMemo(
    () => Object.values(reactionDetailsCounts).reduce((sum, n) => sum + (n || 0), 0),
    [reactionDetailsCounts]
  );

  const enrichCommentsWithReactionsSummary = useCallback(async (items: CommentItem[]) => {
    if (!items.length) return items;

    const commentIds = items.map((item) => item._id).filter(Boolean);
    if (!commentIds.length) return items;

    try {
      const summary = await reactionService.getCommentReactionsSummary(commentIds);

      return items.map((item) => {
        const summaryItem = summary?.[item._id];
        if (!summaryItem) return item;

        const topReactions = Array.isArray(summaryItem.topReactions) ? summaryItem.topReactions : [];
        const userReactionType = summaryItem.userReaction || null;

        return {
          ...item,
          topReactions,
          reactInfo: {
            isReact: !!userReactionType,
            type: userReactionType,
          },
        };
      });
    } catch {
      return items;
    }
  }, []);

  const enrichCommentsWithUserReaction = useCallback(async (items: CommentItem[]) => {
    return enrichCommentsWithReactionsSummary(items);
  }, [enrichCommentsWithReactionsSummary]);

  const updateCommentReactionState = useCallback(
    (
      commentId: string,
      patch: Partial<CommentItem>,
      parentId?: string
    ) => {
      if (parentId) {
        setRepliesByComment((prev) => {
          const nextReplies = (prev[parentId] || []).map((reply) =>
            reply._id === commentId ? { ...reply, ...patch } : reply
          );
          return { ...prev, [parentId]: nextReplies };
        });
        return;
      }

      setComments((prev) =>
        prev.map((comment) => (comment._id === commentId ? { ...comment, ...patch } : comment))
      );
    },
    []
  );

  const syncCommentReactionSummary = useCallback(
    async (commentId: string, parentId?: string) => {
      try {
        const summary = await reactionService.getCommentReactionsSummary([commentId]);
        const summaryItem = summary?.[commentId];
        if (!summaryItem) return;

        updateCommentReactionState(
          commentId,
          {
            topReactions: Array.isArray(summaryItem.topReactions) ? summaryItem.topReactions : [],
            reactInfo: {
              isReact: !!summaryItem.userReaction,
              type: summaryItem.userReaction || null,
            },
          },
          parentId
        );
      } catch {
        // ignore summary sync errors
      }
    },
    [updateCommentReactionState]
  );

  const openCommentReactionDetails = useCallback(async (comment: CommentItem, parentId?: string) => {
    setReactionDetailsVisible(true);
    setReactionDetailsLoading(true);
    setReactionFilter('ALL');
    setReactionDetailsTitle(`Tương tác (${comment.totalLikes || 0})`);

    try {
      const details = await reactionService.getCommentReactions(comment._id, 1, 50);
      const normalized = normalizeReactionDetails(details, `${comment._id}-reactor`);

      setReactionDetailsCounts(normalized.counts);
      setReactionDetailsActors(normalized.data);
      await syncCommentReactionSummary(comment._id, parentId);
    } catch {
      setReactionDetailsCounts({ LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 });
      setReactionDetailsActors([]);
    } finally {
      setReactionDetailsLoading(false);
    }
  }, [normalizeReactionDetails, syncCommentReactionSummary]);

  const openPostReactionDetails = useCallback(async () => {
    if (!post?._id) return;

    setReactionDetailsVisible(true);
    setReactionDetailsLoading(true);
    setReactionFilter('ALL');
    setReactionDetailsTitle(`Tương tác bài viết (${post.totalReacts || 0})`);

    try {
      const details = await reactionService.getPostReactions(post._id, 1, 80);
      const normalized = normalizeReactionDetails(details, `${post._id}-reactor`);

      setReactionDetailsCounts(normalized.counts);
      setReactionDetailsActors(normalized.data);
      await syncPostTopReactions();
    } catch {
      setReactionDetailsCounts({ LIKE: 0, LOVE: 0, HAHA: 0, WOW: 0, SAD: 0, ANGRY: 0 });
      setReactionDetailsActors([]);
    } finally {
      setReactionDetailsLoading(false);
    }
  }, [normalizeReactionDetails, post, syncPostTopReactions]);

  const getCurrentCommentByTarget = useCallback(
    (commentId: string, parentId?: string) => {
      if (parentId) {
        return (repliesByComment[parentId] || []).find((reply) => reply._id === commentId) || null;
      }
      return comments.find((comment) => comment._id === commentId) || null;
    },
    [comments, repliesByComment]
  );

  const handleToggleCommentReaction = useCallback(
    async (
      commentId: string,
      parentId?: string,
      type: ReactionType = 'LIKE',
      fromPicker: boolean = false
    ) => {
      const targetComment = getCurrentCommentByTarget(commentId, parentId);
      if (!targetComment) return;

      const currentIsReact = targetComment.reactInfo?.isReact || false;
      const currentType = targetComment.reactInfo?.type || null;
      const currentLikes = targetComment.totalLikes || 0;

      let nextIsReact = currentIsReact;
      let nextType = currentType;
      let nextTotalLikes = currentLikes;

      if (fromPicker) {
        if (!currentIsReact) {
          nextIsReact = true;
          nextType = type;
          nextTotalLikes = currentLikes + 1;
        } else if (currentType !== type) {
          nextIsReact = true;
          nextType = type;
          nextTotalLikes = currentLikes;
        }
      } else {
        const toggledOn = !currentIsReact;
        nextIsReact = toggledOn;
        nextType = toggledOn ? 'LIKE' : null;
        nextTotalLikes = toggledOn ? currentLikes + 1 : Math.max(currentLikes - 1, 0);
      }

      updateCommentReactionState(
        commentId,
        {
          totalLikes: nextTotalLikes,
          reactInfo: {
            isReact: nextIsReact,
            type: nextType,
          },
        },
        parentId
      );

      try {
        const response = await reactionService.toggleCommentReaction(commentId, type);
        const serverType = response?.reaction?.type || null;
        const serverAction = response?.action;

        updateCommentReactionState(
          commentId,
          {
            totalLikes:
              typeof response?.totalReacts === 'number'
                ? response.totalReacts
                : nextTotalLikes,
            reactInfo:
              serverAction === 'removed'
                ? { isReact: false, type: null }
                : { isReact: true, type: serverType || type },
          },
          parentId
        );
        await syncCommentReactionSummary(commentId, parentId);
      } catch (error) {
        updateCommentReactionState(
          commentId,
          {
            totalLikes: currentLikes,
            reactInfo: {
              isReact: currentIsReact,
              type: currentType,
            },
          },
          parentId
        );
        console.error('[PostDetail] toggle comment reaction error', error);
      }
    },
    [getCurrentCommentByTarget, syncCommentReactionSummary, updateCommentReactionState]
  );

  const loadPost = useCallback(async () => {
    if (!postId) return;
    setPostLoading(true);
    setPostError(null);

    try {
      const response = await postService.getOne(postId);
      setPost(response);
      const summary = await reactionService.getFactorReactionsSummary('POST', [postId]);
      const summaryItem = summary?.[postId];
      if (summaryItem) {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                topReactions: Array.isArray(summaryItem.topReactions) ? summaryItem.topReactions : prev.topReactions,
                reactInfo: {
                  isReact: !!summaryItem.userReaction,
                  type: summaryItem.userReaction || null,
                },
              }
            : prev
        );
      }
    } catch (error: any) {
      const message = error?.response?.data?.message || error?.message || 'Không tải được bài viết';
      setPostError(message);
    } finally {
      setPostLoading(false);
    }
  }, [postId]);

  const loadComments = useCallback(
    async (page: number, append = false) => {
      if (!postId) return;

      if (append) {
        setCommentsLoadingMore(true);
      } else {
        setCommentsLoading(true);
      }

      try {
        const raw = await commentService.getByPostId(postId, page, COMMENT_LIMIT);
        const parsed = parseCommentResponse(raw);
        const parsedWithReaction = await enrichCommentsWithUserReaction(parsed.data);
        const nextPage = parsed.pagination?.page ?? page;
        const nextTotalPages = parsed.pagination?.totalPages ?? 1;

        setComments((prev) => (append ? [...prev, ...parsedWithReaction] : parsedWithReaction));
        setCommentsPage(nextPage);
        setCommentsTotalPages(nextTotalPages);
      } catch (error) {
        console.error('[PostDetail] load comments error', error);
      } finally {
        setCommentsLoading(false);
        setCommentsLoadingMore(false);
      }
    },
    [enrichCommentsWithUserReaction, postId]
  );

  useEffect(() => {
    loadPost();
    loadComments(1, false);
  }, [loadPost, loadComments]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;

    setIsRefreshing(true);
    try {
      setExpandedReplies({});
      setRepliesByComment({});
      setRepliesLoading({});
      await Promise.all([loadPost(), loadComments(1, false)]);
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, loadComments, loadPost]);

  const handleLoadMoreComments = () => {
    if (commentsLoadingMore || !canLoadMore) return;
    loadComments(commentsPage + 1, true);
  };

  const formatTime = (date: string) => {
    try {
      return formatDistanceToNow(new Date(date), {
        addSuffix: true,
        locale: vi,
      });
    } catch {
      return 'Vừa xong';
    }
  };

  const getDisplayName = (user: UserRef) => {
    if (user?._id && authUser?._id && user._id === authUser._id) {
      return 'Bạn';
    }

    const fullName = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim();
    if (fullName) return fullName;
    if (user?.username) return user.username;
    return 'Người dùng';
  };

  const getMentionKey = (user?: UserRef) => {
    if (!user) return 'user';
    if (user.username && user.username.trim()) return user.username.trim();
    const fullName = `${user.firstName || ''}${user.lastName || ''}`.replace(/\s+/g, '');
    return fullName || 'user';
  };

  const normalizeMentionToken = (value: string) => value.replace(/^@/, '').replace(/\s+/g, '').toLowerCase();

  const getMentionKeysForUser = (user?: UserRef) => {
    if (!user) return [];

    const keys = new Set<string>();
    const username = (user.username || '').trim();
    const firstName = (user.firstName || '').trim();
    const lastName = (user.lastName || '').trim();

    if (username) keys.add(normalizeMentionToken(username));
    if (firstName || lastName) {
      keys.add(normalizeMentionToken(`${firstName}${lastName}`));
      keys.add(normalizeMentionToken(`${lastName}${firstName}`));
    }

    return Array.from(keys).filter(Boolean);
  };

  const mentionUserByKey = useMemo(() => {
    const map = new Map<string, UserRef>();

    const registerUser = (user?: UserRef) => {
      if (!user?._id) return;
      const keys = getMentionKeysForUser(user);
      keys.forEach((key) => {
        if (!map.has(key)) {
          map.set(key, user);
        }
      });
    };

    registerUser(post?.userId as unknown as UserRef | undefined);
    comments.forEach((comment) => {
      registerUser(comment.userId);
      (repliesByComment[comment._id] || []).forEach((reply) => registerUser(reply.userId));
    });

    return map;
  }, [comments, post?.userId, repliesByComment]);

  const userById = useMemo(() => {
    const map = new Map<string, UserRef>();

    const registerUser = (user?: UserRef) => {
      if (!user?._id) return;
      if (!map.has(user._id)) {
        map.set(user._id, user);
      }
    };

    registerUser(post?.userId as unknown as UserRef | undefined);
    comments.forEach((comment) => {
      registerUser(comment.userId);
      (repliesByComment[comment._id] || []).forEach((reply) => registerUser(reply.userId));
    });

    return map;
  }, [comments, post?.userId, repliesByComment]);

  const getInitials = (user?: UserRef) => {
    const first = user?.firstName?.trim() || '';
    const last = user?.lastName?.trim() || '';
    const initials = `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();

    if (initials.trim()) return initials;

    const username = user?.username?.trim() || 'U';
    return username.slice(0, 2).toUpperCase();
  };

  const isOwnComment = useCallback(
    (item: CommentItem) => !!authUser?._id && !!item.userId?._id && item.userId._id === authUser._id,
    [authUser?._id]
  );

  const handleDeleteComment = useCallback(
    async (commentId: string, parentCommentId?: string) => {
      if (!postId || deletingCommentIds[commentId]) return;

      const deletingTopLevelComment = !parentCommentId;
      const targetTopLevelComment = deletingTopLevelComment
        ? comments.find((comment) => comment._id === commentId)
        : null;
      const loadedRepliesCount = deletingTopLevelComment ? (repliesByComment[commentId] || []).length : 0;
      const totalRepliesCount = deletingTopLevelComment ? (targetTopLevelComment?.totalReplies || 0) : 0;
      const removedCommentsCount = parentCommentId
        ? 1
        : 1 + Math.max(loadedRepliesCount, totalRepliesCount);

      setDeletingCommentIds((prev) => ({ ...prev, [commentId]: true }));
      try {
        await commentService.delete(commentId);

        if (parentCommentId) {
          setRepliesByComment((prev) => ({
            ...prev,
            [parentCommentId]: (prev[parentCommentId] || []).filter((reply) => reply._id !== commentId),
          }));

          setComments((prev) =>
            prev.map((comment) =>
              comment._id === parentCommentId
                ? { ...comment, totalReplies: Math.max((comment.totalReplies || 1) - 1, 0) }
                : comment
            )
          );
        } else {
          setComments((prev) => prev.filter((comment) => comment._id !== commentId));
          setExpandedReplies((prev) => {
            const next = { ...prev };
            delete next[commentId];
            return next;
          });
          setRepliesByComment((prev) => {
            const next = { ...prev };
            delete next[commentId];
            return next;
          });
          setRepliesLoading((prev) => {
            const next = { ...prev };
            delete next[commentId];
            return next;
          });
        }

        setPost((prev) =>
          prev
            ? {
                ...prev,
                totalComments: Math.max((prev.totalComments || removedCommentsCount) - removedCommentsCount, 0),
              }
            : prev
        );

        const feedPost = useFeedStore.getState().posts.find((item) => item._id === postId);
        if (feedPost) {
          updateFeedPost(postId, {
            ...feedPost,
            totalComments: Math.max((feedPost.totalComments || removedCommentsCount) - removedCommentsCount, 0),
          });
        }

        if (replyTarget?.commentId === commentId) {
          setReplyTarget(null);
        }
      } catch (error: any) {
        const message = error?.response?.data?.message || error?.message || 'Không thể xóa bình luận lúc này.';
        appAlert('Lỗi', Array.isArray(message) ? message.join(', ') : message);
      } finally {
        setDeletingCommentIds((prev) => {
          const next = { ...prev };
          delete next[commentId];
          return next;
        });
      }
    },
    [comments, deletingCommentIds, postId, repliesByComment, replyTarget?.commentId, updateFeedPost]
  );

  const handleStartEditComment = useCallback((item: CommentItem, parentCommentId?: string) => {
    if (!isOwnComment(item) || item.isOptimistic || deletingCommentIds[item._id]) return;

    setReplyTarget(null);
    setEditTarget({ commentId: item._id, parentCommentId });
    setCommentInput((item.content || '').trim());
  }, [deletingCommentIds, isOwnComment]);

  const confirmDeleteComment = useCallback(
    (item: CommentItem, parentCommentId?: string) => {
      if (!isOwnComment(item) || item.isOptimistic || deletingCommentIds[item._id]) return;

      appAlert('Xoá bình luận', 'Bạn có chắc muốn xoá bình luận này?', [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Xoá',
          style: 'destructive',
          onPress: () => {
            void handleDeleteComment(item._id, parentCommentId);
          },
        },
      ]);
    },
    [deletingCommentIds, handleDeleteComment, isOwnComment]
  );

  const openCommentActions = useCallback(
    (item: CommentItem, parentCommentId?: string) => {
      if (!isOwnComment(item) || item.isOptimistic || deletingCommentIds[item._id]) return;

      appAlert('Tuỳ chọn bình luận', 'Chọn thao tác bạn muốn thực hiện:', [
        {
          text: 'Chỉnh sửa',
          onPress: () => handleStartEditComment(item, parentCommentId),
        },
        {
          text: 'Xoá',
          style: 'destructive',
          onPress: () => {
            confirmDeleteComment(item, parentCommentId);
          },
        },
        { text: 'Huỷ', style: 'cancel' },
      ]);
    },
    [confirmDeleteComment, deletingCommentIds, handleStartEditComment, isOwnComment]
  );

  const getAvatarUri = (user?: UserRef, size: number = 64) => {
    if (user?.avatar && user.avatar.trim()) {
      return user.avatar;
    }

    const seed = user?._id || user?.username || `${user?.firstName || ''}${user?.lastName || ''}` || 'user';
    return `https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(seed)}&size=${size}`;
  };

  const navigateToUserProfile = (userId?: string) => {
    if (!userId) return;
    if (authUser?._id && userId === authUser._id) {
      router.push('/(tabs)/profile' as any);
      return;
    }

    router.push({
      pathname: '/(tabs)/profile/[userId]',
      params: { userId, from: 'feed' },
    } as any);
  };

  const handleEditPost = () => {
    if (!post?._id) return;
    router.push(`/(tabs)/post/${post._id}/edit` as any);
  };

  const handleDeletePost = () => {
    if (!post?._id) return;

    appAlert(
      'Xoá bài viết',
      'Bạn có chắc muốn xoá bài viết này? Hành động này không thể được hoàn tác.',
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Xoá',
          style: 'destructive',
          onPress: async () => {
            try {
              await postService.delete(post._id);
              removeFeedPost(post._id);
              appAlert('Thành công', 'Bài viết đã được xoá.', [{ text: 'OK', onPress: () => router.back() }]);
            } catch (error: any) {
              const message = error?.response?.data?.message || 'Không thể xoá bài viết lúc này.';
              appAlert('Lỗi', Array.isArray(message) ? message.join(', ') : message);
            }
          },
        },
      ]
    );
  };

  const openPostActions = () => {
    if (!isPostOwner) {
      appAlert('Thông báo', 'Chỉ chủ bài viết mới có thể chỉnh sửa hoặc xoá bài viết này.');
      return;
    }

    appAlert('Tuỳ chọn bài viết', 'Chọn thao tác bạn muốn thực hiện:', [
      { text: 'Chỉnh sửa', onPress: handleEditPost },
      { text: 'Xoá bài viết', style: 'destructive', onPress: handleDeletePost },
      { text: 'Huỷ', style: 'cancel' },
    ]);
  };

  const formatVideoDuration = (duration?: number) => {
    if (!duration || Number.isNaN(duration)) return 'Video';
    const totalSeconds = Math.max(0, Math.floor(duration));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const openMediaViewer = (index: number) => {
    setViewerMediaIndex(index);
    setShowMediaViewer(true);
    requestAnimationFrame(() => {
      mediaViewerListRef.current?.scrollToIndex({ index, animated: false });
    });
  };

  const renderPostMediaTile = (
    item: PostMediaItem,
    index: number,
    width: number,
    height: number,
    showMoreOverlay: boolean = false
  ) => {
    const isVideo = item.mediaType === 'VIDEO';

    if (isVideo && !showMoreOverlay) {
      return (
        <View
          key={`post-detail-media-${index}`}
          style={[styles.postMediaTile, { width, height }]}
        >
          <View style={styles.postMediaVideoTile}>
            <DetailInlineVideoPlayer url={item.url} shouldPlay={shouldAutoPlayInlineVideo} />
          </View>

          <View style={styles.postVideoBadge}>
            <Ionicons name="videocam" size={12} color="#fff" />
            <Text style={styles.postVideoBadgeText}>{formatVideoDuration(item.duration)}</Text>
          </View>
        </View>
      );
    }

    return (
      <TouchableOpacity
        key={`post-detail-media-${index}`}
        activeOpacity={0.9}
        onPress={() => openMediaViewer(index)}
        style={[styles.postMediaTile, { width, height }]}
      >
        {isVideo ? (
          <View style={styles.postMediaVideoTile}>
            <DetailInlineVideoPlayer url={item.url} shouldPlay={shouldAutoPlayInlineVideo} />
          </View>
        ) : (
          <Image source={{ uri: item.url }} style={styles.postMediaImage} resizeMode="cover" />
        )}

        {isVideo && (
          <View style={styles.postVideoBadge}>
            <Ionicons name="videocam" size={12} color="#fff" />
            <Text style={styles.postVideoBadgeText}>{formatVideoDuration(item.duration)}</Text>
          </View>
        )}

        {showMoreOverlay && (
          <View style={styles.postMoreMediaOverlay}>
            <Text style={styles.postMoreMediaText}>+{hiddenMediaCount}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderPostMediaGrid = () => {
    const count = displayedMedia.length;
    if (!count) return null;

    if (count === 1) {
      return renderPostMediaTile(displayedMedia[0], 0, mediaWidth, 280);
    }

    if (count === 2) {
      return (
        <View style={styles.postMediaRow}>
          {renderPostMediaTile(displayedMedia[0], 0, mediaHalf, 220)}
          <View style={{ width: mediaGap }} />
          {renderPostMediaTile(displayedMedia[1], 1, mediaHalf, 220)}
        </View>
      );
    }

    if (count === 3) {
      return (
        <View style={styles.postMediaRow}>
          {renderPostMediaTile(displayedMedia[0], 0, mediaHalf, mediaHalf * 2 + mediaGap)}
          <View style={{ width: mediaGap }} />
          <View>
            {renderPostMediaTile(displayedMedia[1], 1, mediaHalf, mediaHalf)}
            <View style={{ height: mediaGap }} />
            {renderPostMediaTile(displayedMedia[2], 2, mediaHalf, mediaHalf)}
          </View>
        </View>
      );
    }

    return (
      <View>
        <View style={styles.postMediaRow}>
          {renderPostMediaTile(displayedMedia[0], 0, mediaHalf, mediaHalf)}
          <View style={{ width: mediaGap }} />
          {renderPostMediaTile(displayedMedia[1], 1, mediaHalf, mediaHalf)}
        </View>
        <View style={{ height: mediaGap }} />
        <View style={styles.postMediaRow}>
          {renderPostMediaTile(displayedMedia[2], 2, mediaHalf, mediaHalf)}
          <View style={{ width: mediaGap }} />
          {renderPostMediaTile(displayedMedia[3], 3, mediaHalf, mediaHalf, hiddenMediaCount > 0)}
        </View>
      </View>
    );
  };

  const renderViewerMediaItem = ({ item }: { item: PostMediaItem }) => {
    const isVideo = item.mediaType === 'VIDEO';

    return (
      <View style={[styles.viewerMediaSlide, { width: Dimensions.get('window').width }]}>
        {isVideo ? (
          <View style={styles.viewerVideoWrap}>
            {item.url ? (
              <DetailViewerVideoPlayer url={item.url} />
            ) : (
              <View style={styles.viewerVideoUnavailable}>
                <Text style={styles.viewerVideoHint}>Video không hợp lệ.</Text>
              </View>
            )}
          </View>
        ) : (
          <Image source={{ uri: item.url }} style={styles.viewerImage} resizeMode="contain" />
        )}
      </View>
    );
  };

  const renderAvatar = (user: UserRef | undefined, size: number, style?: any) => {
    if (user?.avatar && user.avatar.trim()) {
      return (
        <Image
          source={{ uri: user.avatar }}
          style={[{ width: size, height: size, borderRadius: size / 2 }, style]}
        />
      );
    }

    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: '#0084ff',
            alignItems: 'center',
            justifyContent: 'center',
          },
          style,
        ]}
      >
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: Math.max(10, Math.floor(size * 0.38)) }}>
          {getInitials(user)}
        </Text>
      </View>
    );
  };

  const resolveMentionUser = (item: CommentItem, mentionToken: string, fallbackMentionUser?: UserRef) => {
    if (item.mentionUserId) {
      const explicitUser = userById.get(item.mentionUserId);
      if (explicitUser) return explicitUser;

      if (authUser?._id && item.mentionUserId === authUser._id) {
        return {
          _id: authUser._id,
          firstName: authUser.firstName,
          lastName: authUser.lastName,
          username: authUser.username,
          avatar: authUser.avatar,
        };
      }
    }

    const key = normalizeMentionToken(mentionToken);
    return mentionUserByKey.get(key) || fallbackMentionUser;
  };

  const renderCommentContent = (item: CommentItem, fallbackMentionUser?: UserRef) => {
    const text = item.content || '';
    const match = text.match(/^@([^\s]+)\s+(.*)$/s);

    if (!match) {
      return <Text style={[styles.commentText, { color: isDark ? '#e2e2e2' : '#222' }]}>{text}</Text>;
    }

    const mentionToken = match[1];
    const remaining = match[2] || '';
    const mentionUser = resolveMentionUser(item, mentionToken, fallbackMentionUser);

    return (
      <Text style={[styles.commentText, { color: isDark ? '#e2e2e2' : '#222' }]}>
        <Text
          style={styles.mentionText}
          onPress={() => navigateToUserProfile(mentionUser?._id)}
        >
          @{mentionToken}
        </Text>
        {remaining ? ` ${remaining}` : ''}
      </Text>
    );
  };

  const handleToggleReplies = async (comment: CommentItem) => {
    const commentId = comment._id;
    const isExpanded = expandedReplies[commentId];

    if (isExpanded) {
      setExpandedReplies((prev) => ({ ...prev, [commentId]: false }));
      return;
    }

    setExpandedReplies((prev) => ({ ...prev, [commentId]: true }));

    if (repliesByComment[commentId]) {
      return;
    }

    setRepliesLoading((prev) => ({ ...prev, [commentId]: true }));
    try {
      const raw = await commentService.getReplies(commentId, 1, REPLY_LIMIT);
      const parsed = parseCommentResponse(raw);
      const parsedWithReaction = await enrichCommentsWithUserReaction(parsed.data);
      setRepliesByComment((prev) => ({ ...prev, [commentId]: parsedWithReaction }));
    } catch (error) {
      console.error('[PostDetail] load replies error', error);
      setRepliesByComment((prev) => ({ ...prev, [commentId]: [] }));
    } finally {
      setRepliesLoading((prev) => ({ ...prev, [commentId]: false }));
    }
  };

  const handleCreateComment = async () => {
    const content = commentInput.trim();
    if (!content || !postId || submittingComment) return;

    if (editTarget) {
      const { commentId, parentCommentId } = editTarget;
      const originalComment = getCurrentCommentByTarget(commentId, parentCommentId);
      if (!originalComment) {
        setEditTarget(null);
        setCommentInput('');
        return;
      }

      const previousContent = originalComment.content || '';
      setSubmittingComment(true);

      updateCommentReactionState(
        commentId,
        {
          content,
          isEdited: true as any,
        } as Partial<CommentItem>,
        parentCommentId
      );

      try {
        const updated = await commentService.update(commentId, { content });
        updateCommentReactionState(
          commentId,
          {
            ...updated,
            content: updated?.content ?? content,
            isEdited: true as any,
          } as Partial<CommentItem>,
          parentCommentId
        );

        setEditTarget(null);
        setCommentInput('');
      } catch (error: any) {
        updateCommentReactionState(
          commentId,
          {
            content: previousContent,
          },
          parentCommentId
        );

        const message = error?.response?.data?.message || error?.message || 'Không thể chỉnh sửa bình luận lúc này.';
        appAlert('Lỗi', Array.isArray(message) ? message.join(', ') : message);
      } finally {
        setSubmittingComment(false);
      }

      return;
    }

    const optimisticId = `temp-${Date.now()}`;
    const replyParentId = replyTarget?.commentId;
    const mentionPrefix = replyTarget ? `@${replyTarget.authorMention}` : '';
    const payloadContent = replyTarget
      ? content.startsWith(`${mentionPrefix} `) || content === mentionPrefix
        ? content
        : `${mentionPrefix} ${content}`
      : content;
    const optimisticComment: CommentItem = {
      _id: optimisticId,
      postId,
      parentId: replyParentId || null,
      mentionUserId: replyTarget?.authorId,
      userId: {
        _id: authUser?._id || 'me',
        firstName: authUser?.firstName,
        lastName: authUser?.lastName,
        username: authUser?.username,
        avatar: authUser?.avatar,
      },
      content: payloadContent,
      media: [],
      createdAt: new Date().toISOString(),
      totalReplies: 0,
      isOptimistic: true,
    };

    setSubmittingComment(true);
    setCommentInput('');
    setReplyTarget(null);

    if (replyParentId) {
      setExpandedReplies((prev) => ({ ...prev, [replyParentId]: true }));
      setRepliesByComment((prev) => ({
        ...prev,
        [replyParentId]: [...(prev[replyParentId] || []), optimisticComment],
      }));
      setComments((prev) =>
        prev.map((comment) =>
          comment._id === replyParentId
            ? { ...comment, totalReplies: (comment.totalReplies || 0) + 1 }
            : comment
        )
      );
    } else {
      setComments((prev) => [optimisticComment, ...prev]);
    }

    setPost((prev) =>
      prev
        ? {
            ...prev,
            totalComments: (prev.totalComments || 0) + 1,
          }
        : prev
    );

    const feedPost = useFeedStore.getState().posts.find((item) => item._id === postId);
    if (feedPost) {
      updateFeedPost(postId, {
        ...feedPost,
        totalComments: (feedPost.totalComments || 0) + 1,
      });
    }

    try {
      const created = await commentService.create({
        postId,
        parentId: replyParentId,
        content: payloadContent,
        media: [],
      });

      if (replyParentId) {
        setRepliesByComment((prev) => ({
          ...prev,
          [replyParentId]: (prev[replyParentId] || []).map((reply) =>
            reply._id === optimisticId
              ? {
                  ...created,
                  parentId: replyParentId,
                  mentionUserId: replyTarget?.authorId,
                  isOptimistic: false,
                  totalLikes: created?.totalLikes || 0,
                  reactInfo: { isReact: false, type: null },
                }
              : reply
          ),
        }));
      } else {
        setComments((prev) =>
          prev.map((comment) =>
            comment._id === optimisticId
              ? {
                  ...created,
                  isOptimistic: false,
                  totalLikes: created?.totalLikes || 0,
                  reactInfo: { isReact: false, type: null },
                }
              : comment
          )
        );
      }
    } catch (error) {
      if (replyParentId) {
        setRepliesByComment((prev) => ({
          ...prev,
          [replyParentId]: (prev[replyParentId] || []).filter((reply) => reply._id !== optimisticId),
        }));
        setComments((prev) =>
          prev.map((comment) =>
            comment._id === replyParentId
              ? { ...comment, totalReplies: Math.max((comment.totalReplies || 1) - 1, 0) }
              : comment
          )
        );
      } else {
        setComments((prev) => prev.filter((comment) => comment._id !== optimisticId));
      }

      setPost((prev) =>
        prev
          ? {
              ...prev,
              totalComments: Math.max((prev.totalComments || 1) - 1, 0),
            }
          : prev
      );

      const rollbackFeedPost = useFeedStore.getState().posts.find((item) => item._id === postId);
      if (rollbackFeedPost) {
        updateFeedPost(postId, {
          ...rollbackFeedPost,
          totalComments: Math.max((rollbackFeedPost.totalComments || 1) - 1, 0),
        });
      }

      setCommentInput(content);
      setReplyTarget(
        replyParentId
          ? {
              commentId: replyParentId,
              authorName: replyTarget?.authorName || 'người dùng',
              authorId: replyTarget?.authorId,
              authorMention: replyTarget?.authorMention || 'user',
            }
          : null
      );
      console.error('[PostDetail] create comment error', error);
    } finally {
      setSubmittingComment(false);
    }
  };

  const renderReplyItem = (parentCommentId: string) => ({ item }: { item: CommentItem }) => {
    const reactionVisual = getCommentReactionVisual(item.reactInfo);
    const parentComment = comments.find((comment) => comment._id === parentCommentId);

    return (
      <View style={styles.replyItemRow}>
        {renderAvatar(item.userId, 32, styles.replyAvatar)}
        <View style={styles.replyBody}>
          <TouchableOpacity
            activeOpacity={1}
            delayLongPress={280}
            onLongPress={() => openCommentActions(item, parentCommentId)}
            disabled={!isOwnComment(item) || !!item.isOptimistic || !!deletingCommentIds[item._id]}
            style={[styles.commentBubble, { backgroundColor: isDark ? '#2a2a2a' : '#f2f3f5' }]}
          >
            <TouchableOpacity
              onPress={() => navigateToUserProfile(item.userId?._id)}
            >
              <Text style={[styles.commentAuthor, styles.commentAuthorLink, { color: isDark ? '#fff' : '#000' }]}>{getDisplayName(item.userId)}</Text>
            </TouchableOpacity>
            {renderCommentContent(item, parentComment?.userId)}
          </TouchableOpacity>
          <View style={styles.commentMetaRow}>
            <Text style={[styles.commentMetaText, { color: isDark ? '#999' : '#777' }]}>{formatTime(item.createdAt)}</Text>
            <TouchableOpacity
              onPressIn={(event) => {
                isLongPressReactionRef.current = false;
                setReactionPickerPosition({
                  x: event.nativeEvent.pageX,
                  y: event.nativeEvent.pageY,
                  anchorBottomY: event.nativeEvent.pageY + 10,
                });
              }}
              onLongPress={() => {
                isLongPressReactionRef.current = true;
                setReactionPickerTarget({ commentId: item._id, parentId: parentCommentId });
                setReactionPickerVisible(true);
              }}
              onPress={() => {
                if (isLongPressReactionRef.current) return;
                handleToggleCommentReaction(item._id, parentCommentId, 'LIKE', false);
              }}
            >
              <Text style={[styles.commentMetaAction, { color: reactionVisual.color }]}>{reactionVisual.label}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openCommentReactionDetails(item, parentCommentId)}>
              <Text style={[styles.commentMetaText, styles.commentMetaCountLink, { color: isDark ? '#999' : '#777' }]}>{item.totalLikes || 0}</Text>
            </TouchableOpacity>
            <TouchableOpacity>
              <Text
                style={[styles.commentMetaAction, { color: isDark ? '#999' : '#666' }]}
                onPress={() =>
                  (setEditTarget(null),
                  setReplyTarget({
                    commentId: parentCommentId,
                    authorName: getDisplayName(item.userId),
                    authorId: item.userId?._id,
                    authorMention: getMentionKey(item.userId),
                  }))
                }
              >
                Trả lời
              </Text>
            </TouchableOpacity>
            {deletingCommentIds[item._id] && (
              <Text style={[styles.commentMetaText, { color: '#0084ff' }]}>Đang xóa...</Text>
            )}
          </View>
          {!!item.topReactions?.length && (
            <View style={styles.reactionSummaryRow}>
              {item.topReactions.map((reaction) => (
                <View key={`${item._id}-${reaction.type}`} style={[styles.reactionSummaryChip, { backgroundColor: isDark ? '#222' : '#eef2f7' }]}>
                  <Text style={styles.reactionSummaryEmoji}>{getReactionEmoji(reaction.type)}</Text>
                  <Text style={[styles.reactionSummaryCount, { color: isDark ? '#ddd' : '#333' }]}>{reaction.count}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderCommentItem = ({ item }: { item: CommentItem }) => {
    const hasReplies = (item.totalReplies || 0) > 0;
    const isRepliesExpanded = expandedReplies[item._id];
    const replies = repliesByComment[item._id] || [];
    const reactionVisual = getCommentReactionVisual(item.reactInfo);

    return (
      <View style={styles.commentItemContainer}>
        {renderAvatar(item.userId, 36, styles.commentAvatar)}
        <View style={styles.commentMainBody}>
          <TouchableOpacity
            activeOpacity={1}
            delayLongPress={280}
            onLongPress={() => openCommentActions(item)}
            disabled={!isOwnComment(item) || !!item.isOptimistic || !!deletingCommentIds[item._id]}
            style={[styles.commentBubble, { backgroundColor: isDark ? '#2f2f2f' : '#f2f3f5' }]}
          >
            <TouchableOpacity
              onPress={() => navigateToUserProfile(item.userId?._id)}
            >
              <Text style={[styles.commentAuthor, styles.commentAuthorLink, { color: isDark ? '#fff' : '#000' }]}>{getDisplayName(item.userId)}</Text>
            </TouchableOpacity>
            {renderCommentContent(item)}
          </TouchableOpacity>

          <View style={styles.commentMetaRow}>
            <Text style={[styles.commentMetaText, { color: isDark ? '#999' : '#777' }]}>{formatTime(item.createdAt)}</Text>
            <TouchableOpacity
              onPressIn={(event) => {
                isLongPressReactionRef.current = false;
                setReactionPickerPosition({
                  x: event.nativeEvent.pageX,
                  y: event.nativeEvent.pageY,
                  anchorBottomY: event.nativeEvent.pageY + 10,
                });
              }}
              onLongPress={() => {
                isLongPressReactionRef.current = true;
                setReactionPickerTarget({ commentId: item._id });
                setReactionPickerVisible(true);
              }}
              onPress={() => {
                if (isLongPressReactionRef.current) return;
                handleToggleCommentReaction(item._id, undefined, 'LIKE', false);
              }}
            >
              <Text style={[styles.commentMetaAction, { color: reactionVisual.color }]}>{reactionVisual.label}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openCommentReactionDetails(item)}>
              <Text style={[styles.commentMetaText, styles.commentMetaCountLink, { color: isDark ? '#999' : '#777' }]}>{item.totalLikes || 0}</Text>
            </TouchableOpacity>
            <TouchableOpacity>
              <Text
                style={[styles.commentMetaAction, { color: isDark ? '#999' : '#666' }]}
                onPress={() =>
                  (setEditTarget(null),
                  setReplyTarget({
                    commentId: item._id,
                    authorName: getDisplayName(item.userId),
                    authorId: item.userId?._id,
                    authorMention: getMentionKey(item.userId),
                  }))
                }
              >
                Trả lời
              </Text>
            </TouchableOpacity>
            {item.isOptimistic && (
              <Text style={[styles.commentMetaText, { color: '#0084ff' }]}>Đang gửi...</Text>
            )}
            {deletingCommentIds[item._id] && (
              <Text style={[styles.commentMetaText, { color: '#0084ff' }]}>Đang xóa...</Text>
            )}
          </View>

          {!!item.topReactions?.length && (
            <View style={styles.reactionSummaryRow}>
              {item.topReactions.map((reaction) => (
                <View key={`${item._id}-${reaction.type}`} style={[styles.reactionSummaryChip, { backgroundColor: isDark ? '#222' : '#eef2f7' }]}>
                  <Text style={styles.reactionSummaryEmoji}>{getReactionEmoji(reaction.type)}</Text>
                  <Text style={[styles.reactionSummaryCount, { color: isDark ? '#ddd' : '#333' }]}>{reaction.count}</Text>
                </View>
              ))}
            </View>
          )}

          {hasReplies && (
            <TouchableOpacity onPress={() => handleToggleReplies(item)} style={styles.viewRepliesButton}>
              <Text style={styles.viewRepliesText}>
                {isRepliesExpanded ? 'Ẩn phản hồi' : `Xem ${item.totalReplies} phản hồi`}
              </Text>
            </TouchableOpacity>
          )}

          {isRepliesExpanded && repliesLoading[item._id] && (
            <View style={styles.repliesLoadingContainer}>
              <ActivityIndicator size="small" color="#0084ff" />
            </View>
          )}

          {isRepliesExpanded && !repliesLoading[item._id] && replies.length > 0 && (
            <FlatList
              data={replies}
              keyExtractor={(reply) => reply._id}
              renderItem={renderReplyItem(item._id)}
              scrollEnabled={false}
            />
          )}
        </View>
      </View>
    );
  };

  const ListHeader = () => {
    if (!post) return null;

    return (
      <View style={styles.listHeaderContainer}>
      <PostItem
        post={post}
        shouldAutoPlay={shouldAutoPlayInlineVideo}
        onReactionPress={handlePostReactionPress}
        onCommentPress={() => {}}
        onPostDeleted={(deletedPostId) => {
          removeFeedPost(deletedPostId);
          router.replace('/(tabs)/feed' as any);
        }}
        onPostUpdated={(updatedPostId, updatedPost) => {
          if (updatedPostId !== post._id) return;
          setPost(updatedPost);
          updateFeedPost(updatedPostId, updatedPost);
        }}
        isLoadingReaction={isPostReactionLoading}
      />

      <Text style={[styles.commentsTitle, { color: isDark ? '#fff' : '#000' }]}>Bình luận</Text>
      </View>
    );
  };

  if (postLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}> 
        <View style={styles.loadingScreen}>
          <ActivityIndicator size="large" color="#0084ff" />
        </View>
      </SafeAreaView>
    );
  }

  if (postError || !post) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}> 
        <View style={styles.headerContainer}>
          <TouchableOpacity
            onPress={handleBackNavigation}
            style={styles.headerIconButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="chevron-back" size={28} color="#0084ff" />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>Bài viết</Text>
          <View style={{ width: 28 }} />
        </View>

        <View style={styles.errorContainer}>
          <Text style={[styles.errorText, { color: isDark ? '#ddd' : '#333' }]}>{postError || 'Không tìm thấy bài viết'}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <View style={[styles.headerContainer, { backgroundColor: isDark ? '#121212' : '#fff', borderBottomColor: isDark ? '#252525' : '#e7e7e7' }]}>
          <TouchableOpacity
            onPress={handleBackNavigation}
            style={styles.headerIconButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="chevron-back" size={28} color="#0084ff" />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>Bài viết</Text>
          <TouchableOpacity
            onPress={openPostActions}
            style={styles.headerIconButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="ellipsis-horizontal" size={22} color={isDark ? '#aaa' : '#666'} />
          </TouchableOpacity>
        </View>

        <FlatList
          data={comments}
          keyExtractor={(item) => item._id}
          renderItem={renderCommentItem}
          ListHeaderComponent={ListHeader}
          ListEmptyComponent={
            commentsLoading ? (
              <View style={styles.inlineLoadingContainer}>
                <ActivityIndicator size="small" color="#0084ff" />
              </View>
            ) : (
              <View style={styles.emptyCommentsContainer}>
                <Text style={[styles.emptyCommentsText, { color: isDark ? '#999' : '#666' }]}>Chưa có bình luận nào.</Text>
              </View>
            )
          }
          contentContainerStyle={styles.listContentContainer}
          onEndReached={handleLoadMoreComments}
          onEndReachedThreshold={0.3}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor="#0084ff"
              colors={['#0084ff']}
            />
          }
          ListFooterComponent={
            commentsLoadingMore ? (
              <View style={styles.inlineLoadingContainer}>
                <ActivityIndicator size="small" color="#0084ff" />
              </View>
            ) : null
          }
        />

        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: isDark ? '#121212' : '#fff',
              borderTopColor: isDark ? '#252525' : '#e7e7e7',
              paddingBottom: 8 + Math.max(insets.bottom, 0),
            },
          ]}
        >
          {replyTarget && (
            <View style={[styles.replyTargetBar, { backgroundColor: isDark ? '#1d2b36' : '#e8f3ff' }]}>
              {renderAvatar(comments.find((comment) => comment._id === replyTarget.commentId)?.userId, 24, styles.replyTargetAvatar)}
              <TouchableOpacity
                onPress={() => navigateToUserProfile(replyTarget.authorId)}
                style={styles.replyTargetNameButton}
              >
                <Text style={[styles.replyTargetText, { color: isDark ? '#8ac6ff' : '#0b66c3' }]}>
                  Đang trả lời @{replyTarget.authorMention}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setReplyTarget(null)}>
                <Ionicons name="close" size={16} color={isDark ? '#8ac6ff' : '#0b66c3'} />
              </TouchableOpacity>
            </View>
          )}
          {editTarget && (
            <View style={[styles.replyTargetBar, { backgroundColor: isDark ? '#2f2416' : '#fff4e5' }]}>
              <View style={styles.replyTargetNameButton}>
                <Text style={[styles.replyTargetText, { color: isDark ? '#ffd28a' : '#b45309' }]}>Đang chỉnh sửa bình luận</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setEditTarget(null);
                  setCommentInput('');
                }}
              >
                <Ionicons name="close" size={16} color={isDark ? '#ffd28a' : '#b45309'} />
              </TouchableOpacity>
            </View>
          )}
          <TextInput
            style={[styles.input, { backgroundColor: isDark ? '#232323' : '#f2f3f5', color: isDark ? '#fff' : '#000' }]}
            value={commentInput}
            onChangeText={setCommentInput}
            placeholder={editTarget ? 'Chỉnh sửa bình luận...' : replyTarget ? `Trả lời @${replyTarget.authorName}...` : 'Viết bình luận...'}
            placeholderTextColor={isDark ? '#777' : '#999'}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            onPress={handleCreateComment}
            disabled={!commentInput.trim() || submittingComment}
            style={styles.sendButton}
          >
            {submittingComment ? (
              <ActivityIndicator size="small" color="#0084ff" />
            ) : (
              <Ionicons
                name="send"
                size={22}
                color={commentInput.trim() ? '#0084ff' : isDark ? '#666' : '#bbb'}
              />
            )}
          </TouchableOpacity>
        </View>

        <HorizontalReactionPicker
          visible={reactionPickerVisible}
          position={reactionPickerPosition}
          userReactionType={
            reactionPickerTarget
              ? (getCurrentCommentByTarget(reactionPickerTarget.commentId, reactionPickerTarget.parentId)?.reactInfo?.type || null)
              : null
          }
          onSelectReaction={(type) => {
            if (!reactionPickerTarget) return;
            handleToggleCommentReaction(
              reactionPickerTarget.commentId,
              reactionPickerTarget.parentId,
              type,
              true
            );
            setReactionPickerVisible(false);
            setReactionPickerTarget(null);
          }}
          onRequestClose={() => {
            setReactionPickerVisible(false);
            setReactionPickerTarget(null);
          }}
        />

        <Modal visible={reactionDetailsVisible} transparent animationType="fade" onRequestClose={() => setReactionDetailsVisible(false)}>
          <View style={styles.reactionModalBackdrop}>
            <TouchableOpacity style={styles.reactionModalDismissArea} activeOpacity={1} onPress={() => setReactionDetailsVisible(false)} />
            <View style={[styles.reactionModalCard, { backgroundColor: isDark ? '#171717' : '#fff' }]}>
              <View style={styles.reactionModalHeader}>
                <Text style={[styles.reactionModalTitle, { color: isDark ? '#fff' : '#111' }]}>{reactionDetailsTitle}</Text>
                <TouchableOpacity onPress={() => setReactionDetailsVisible(false)}>
                  <Ionicons name="close" size={20} color={isDark ? '#bbb' : '#666'} />
                </TouchableOpacity>
              </View>

              <View style={styles.reactionCountsRow}>
                <TouchableOpacity
                  style={[
                    styles.reactionCountChip,
                    { backgroundColor: reactionFilter === 'ALL' ? '#0084ff' : isDark ? '#232323' : '#f0f2f5' },
                  ]}
                  onPress={() => setReactionFilter('ALL')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.reactionCountChipText, { color: reactionFilter === 'ALL' ? '#fff' : isDark ? '#ddd' : '#333' }]}>Tất cả {totalReactionCount}</Text>
                </TouchableOpacity>
                {(['LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'ANGRY'] as ReactionType[]).map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.reactionCountChip,
                      { backgroundColor: reactionFilter === type ? '#0084ff' : isDark ? '#232323' : '#f0f2f5' },
                    ]}
                    onPress={() => setReactionFilter(type)}
                    activeOpacity={0.8}
                  >
                    <Text>{getReactionEmoji(type)}</Text>
                    <Text style={[styles.reactionCountChipText, { color: reactionFilter === type ? '#fff' : isDark ? '#ddd' : '#333' }]}>{reactionDetailsCounts[type] || 0}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {reactionDetailsLoading ? (
                <View style={styles.reactionModalLoading}>
                  <ActivityIndicator size="small" color="#0084ff" />
                </View>
              ) : (
                <FlatList
                  data={filteredReactionActors}
                  keyExtractor={(item) => item._id}
                  ListEmptyComponent={<Text style={[styles.reactionModalEmptyText, { color: isDark ? '#aaa' : '#777' }]}>Không có dữ liệu cho loại reaction này.</Text>}
                  renderItem={({ item }) => (
                    <View style={styles.reactorRow}>
                      {renderAvatar(item.userId, 28, styles.reactorAvatar)}
                      <View style={styles.reactorInfo}>
                        <TouchableOpacity onPress={() => navigateToUserProfile(item.userId?._id)}>
                          <Text style={[styles.reactorName, styles.reactorNameLink, { color: isDark ? '#fff' : '#111' }]}>
                            {getDisplayName((item.userId || { _id: '' }) as UserRef)}
                          </Text>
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
              keyExtractor={(item, index) => `detail-viewer-${post._id}-${index}-${item.publicId || 'noid'}`}
              renderItem={renderViewerMediaItem}
              initialScrollIndex={viewerMediaIndex}
              onScrollToIndexFailed={() => {}}
              onMomentumScrollEnd={(event) => {
                const nextIndex = Math.round(event.nativeEvent.contentOffset.x / Dimensions.get('window').width);
                setViewerMediaIndex(nextIndex);
              }}
            />
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    minHeight: 52,
  },
  headerIconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  listContentContainer: {
    paddingBottom: 8,
  },
  listHeaderContainer: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 6,
  },
  commentsTitle: {
    marginTop: 10,
    marginBottom: 6,
    paddingHorizontal: 12,
    fontSize: 17,
    fontWeight: '700',
  },
  postMediaRow: {
    flexDirection: 'row',
    gap: 2,
  },
  postMediaTile: {
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  postMediaImage: {
    width: '100%',
    height: '100%',
  },
  postMediaVideoTile: {
    overflow: 'hidden',
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postMediaVideoPreview: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  postMediaVideoLabel: {
    marginTop: 6,
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  postMediaInlineVideo: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
  postVideoBadge: {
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
  postVideoBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  postMoreMediaOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postMoreMediaText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '800',
  },
  commentItemContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  commentAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: 8,
  },
  commentMainBody: {
    flex: 1,
    minWidth: 0,
  },
  commentBubble: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  commentAuthor: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 3,
  },
  commentAuthorLink: {
    textDecorationLine: 'underline',
  },
  commentText: {
    fontSize: 14,
    lineHeight: 20,
  },
  commentMetaRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  commentMetaText: {
    fontSize: 12,
  },
  commentMetaCountLink: {
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  reactionSummaryRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  reactionSummaryChip: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reactionSummaryEmoji: {
    fontSize: 12,
  },
  reactionSummaryCount: {
    fontSize: 11,
    fontWeight: '600',
  },
  mentionText: {
    color: '#0084ff',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  commentMetaAction: {
    fontSize: 12,
    fontWeight: '600',
  },
  viewRepliesButton: {
    marginTop: 8,
  },
  viewRepliesText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0084ff',
  },
  repliesLoadingContainer: {
    marginTop: 8,
    paddingLeft: 6,
  },
  replyItemRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: 4,
  },
  replyAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 8,
  },
  replyBody: {
    flex: 1,
    minWidth: 0,
  },
  inputContainer: {
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  replyTargetBar: {
    width: '100%',
    marginBottom: 8,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  replyTargetAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 8,
  },
  replyTargetNameButton: {
    flex: 1,
  },
  replyTargetText: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    paddingTop: Platform.OS === 'android' ? 0 : 10,
    paddingBottom: Platform.OS === 'android' ? 0 : 10,
    fontSize: 14,
    lineHeight: 20,
    minHeight: 44,
    maxHeight: 110,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  sendButton: {
    marginLeft: 8,
    padding: 8,
  },
  loadingScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineLoadingContainer: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCommentsContainer: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  emptyCommentsText: {
    fontSize: 14,
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  errorText: {
    fontSize: 15,
    textAlign: 'center',
  },
  reactionModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  reactionModalDismissArea: {
    flex: 1,
  },
  reactionModalCard: {
    minHeight: 260,
    maxHeight: '70%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 20,
  },
  reactionModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  reactionModalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  reactionCountsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  reactionCountChip: {
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reactionCountChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  reactionModalLoading: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  reactionModalEmptyText: {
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
  videoPlayerContainer: {
    width: '100%',
    height: '100%',
  },
  videoTapLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  videoReplayOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoReplayText: {
    marginTop: 8,
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
});
