import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  TextInput,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

import { commentService } from '@/src/services/commentService';
import { reactionService } from '@/src/services/reactionService';
import { useAuthStore } from '@/src/store/useAuthStore';

type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

type UserRef = {
  _id: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  avatar?: string;
};

interface CommentItem {
  _id: string;
  postId: string;
  parentId?: string | null;
  userId: UserRef;
  content?: string;
  createdAt: string;
  totalReplies?: number;
  totalLikes?: number;
  reactInfo?: {
    isReact: boolean;
    type?: ReactionType | null;
  };
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface CommentListResponse {
  data: CommentItem[];
  pagination?: Pagination;
}

const COMMENT_LIMIT = 10;
const REPLY_LIMIT = 5;

export default function CommentsScreen() {
  const router = useRouter();
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const authUser = useAuthStore((state) => state.user);

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsTotalPages, setCommentsTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{ commentId: string; authorName: string } | null>(null);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [repliesByComment, setRepliesByComment] = useState<Record<string, CommentItem[]>>({});
  const [repliesLoading, setRepliesLoading] = useState<Record<string, boolean>>({});

  const canLoadMore = commentsPage < commentsTotalPages;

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

  const formatName = (user?: UserRef) => {
    if (!user) return 'Người dùng';
    return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.username || 'Người dùng';
  };

  const formatCommentTime = (iso?: string) => {
    if (!iso) return 'Vừa xong';
    try {
      return formatDistanceToNow(new Date(iso), {
        addSuffix: true,
        locale: vi,
      });
    } catch {
      return 'Vừa xong';
    }
  };

  const loadComments = useCallback(
    async (page: number, options?: { replace?: boolean }) => {
      if (!postId) return;

      if (page === 1 && options?.replace) {
        setIsLoading(true);
      } else {
        setIsLoadingMore(true);
      }

      try {
        const payload = await commentService.getByPostId(postId, page, COMMENT_LIMIT);
        const parsed = parseCommentResponse(payload);
        const nextData = parsed.data ?? [];

        setComments((prev) => (page === 1 ? nextData : [...prev, ...nextData]));
        setCommentsPage(parsed.pagination?.page ?? page);
        setCommentsTotalPages(parsed.pagination?.totalPages ?? 1);
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
        setIsRefreshing(false);
      }
    },
    [postId]
  );

  const loadReplies = useCallback(async (commentId: string) => {
    if (repliesByComment[commentId]?.length) {
      setExpandedReplies((prev) => ({ ...prev, [commentId]: !prev[commentId] }));
      return;
    }

    setRepliesLoading((prev) => ({ ...prev, [commentId]: true }));
    try {
      const payload = await commentService.getReplies(commentId, 1, REPLY_LIMIT);
      const parsed = parseCommentResponse(payload);
      setRepliesByComment((prev) => ({ ...prev, [commentId]: parsed.data ?? [] }));
      setExpandedReplies((prev) => ({ ...prev, [commentId]: true }));
    } finally {
      setRepliesLoading((prev) => ({ ...prev, [commentId]: false }));
    }
  }, [repliesByComment]);

  React.useEffect(() => {
    loadComments(1, { replace: true });
  }, [loadComments]);

  const handlePostComment = async () => {
    if (!postId || !commentText.trim() || isSubmitting) return;

    const content = commentText.trim();
    const parentId = replyTarget?.commentId;

    setIsSubmitting(true);
    try {
      const payload = await commentService.create({
        postId,
        content,
        parentId,
        media: [],
      });

      const created = (payload?.data ? payload.data : payload) as CommentItem;

      if (parentId) {
        setRepliesByComment((prev) => {
          const replies = prev[parentId] ?? [];
          return { ...prev, [parentId]: [created, ...replies] };
        });

        setComments((prev) =>
          prev.map((item) =>
            item._id === parentId
              ? { ...item, totalReplies: (item.totalReplies ?? 0) + 1 }
              : item
          )
        );
        setExpandedReplies((prev) => ({ ...prev, [parentId]: true }));
      } else {
        setComments((prev) => [created, ...prev]);
      }

      setCommentText('');
      setReplyTarget(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLikeComment = async (commentId: string, parentId?: string) => {
    const updateItem = (item: CommentItem) => {
      const isLiked = item.reactInfo?.isReact && item.reactInfo?.type === 'LIKE';
      return {
        ...item,
        totalLikes: Math.max(0, (item.totalLikes ?? 0) + (isLiked ? -1 : 1)),
        reactInfo: isLiked
          ? { isReact: false, type: null }
          : { isReact: true, type: 'LIKE' as ReactionType },
      };
    };

    if (parentId) {
      setRepliesByComment((prev) => ({
        ...prev,
        [parentId]: (prev[parentId] ?? []).map((item) => (item._id === commentId ? updateItem(item) : item)),
      }));
    } else {
      setComments((prev) => prev.map((item) => (item._id === commentId ? updateItem(item) : item)));
    }

    await reactionService.toggleCommentReaction(commentId, 'LIKE');
  };

  const onRefresh = () => {
    setIsRefreshing(true);
    setExpandedReplies({});
    setRepliesByComment({});
    loadComments(1, { replace: true });
  };

  const avatarFallback = useMemo(
    () => (authUser?.username ? `https://api.dicebear.com/7.x/avataaars/svg?seed=${authUser.username}` : 'https://api.dicebear.com/7.x/avataaars/svg?seed=User'),
    [authUser?.username]
  );

  const renderSingleComment = (item: CommentItem, options?: { isReply?: boolean; parentId?: string }) => (
    <View style={styles.commentContainer}>
      <Image
        source={{ uri: item.userId?.avatar || avatarFallback }}
        style={[styles.commentAvatar, options?.isReply && styles.replyAvatar]}
      />
      <View style={styles.commentContent}>
        <View
          style={[
            styles.commentBubble,
            { backgroundColor: isDark ? '#333' : '#f0f0f0' },
          ]}
        >
          <Text style={[styles.commentAuthor, { color: isDark ? '#fff' : '#000' }]}>
            {formatName(item.userId)}
          </Text>
          <Text style={[styles.commentText, { color: isDark ? '#ddd' : '#333' }]}>
            {item.content}
          </Text>
        </View>
        <View style={styles.commentMeta}>
          <Text style={[styles.commentTime, { color: isDark ? '#999' : '#666' }]}>
            {formatCommentTime(item.createdAt)}
          </Text>
          <TouchableOpacity onPress={() => handleLikeComment(item._id, options?.parentId)}>
            <Text
              style={[
                styles.commentLike,
                {
                  color: item.reactInfo?.isReact ? '#ff4757' : isDark ? '#999' : '#666',
                },
              ]}
            >
              {item.reactInfo?.isReact ? '💕' : '👍'} {item.totalLikes ?? 0}
            </Text>
          </TouchableOpacity>
          {!options?.isReply && (
            <TouchableOpacity
              onPress={() =>
                setReplyTarget({
                  commentId: item._id,
                  authorName: formatName(item.userId),
                })
              }
            >
              <Text style={[styles.commentReply, { color: isDark ? '#999' : '#666' }]}>Trả lời</Text>
            </TouchableOpacity>
          )}
        </View>

        {!options?.isReply && (item.totalReplies ?? 0) > 0 && (
          <TouchableOpacity style={styles.replyToggle} onPress={() => loadReplies(item._id)}>
            <Text style={[styles.replyToggleText, { color: '#0084ff' }]}>
              {expandedReplies[item._id]
                ? 'Ẩn phản hồi'
                : `Xem ${(item.totalReplies ?? 0).toString()} phản hồi`}
            </Text>
          </TouchableOpacity>
        )}

        {!options?.isReply && repliesLoading[item._id] && (
          <ActivityIndicator size="small" color="#0084ff" style={{ marginTop: 8 }} />
        )}

        {!options?.isReply && expandedReplies[item._id] && (repliesByComment[item._id] ?? []).length > 0 && (
          <View style={styles.repliesWrap}>
            {(repliesByComment[item._id] ?? []).map((reply) => (
              <View key={reply._id}>{renderSingleComment(reply, { isReply: true, parentId: item._id })}</View>
            ))}
          </View>
        )}
      </View>
    </View>
  );

  const renderCommentItem = ({ item }: { item: CommentItem }) => renderSingleComment(item);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]} edges={["top"]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
          Bình luận
        </Text>
        <View style={{ width: 28 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color="#0084ff" />
          </View>
        ) : (
          <FlatList
            data={comments}
            renderItem={renderCommentItem}
            keyExtractor={(item) => item._id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={onRefresh}
                tintColor={isDark ? '#fff' : '#000'}
              />
            }
            onEndReachedThreshold={0.4}
            onEndReached={() => {
              if (canLoadMore && !isLoadingMore) {
                loadComments(commentsPage + 1);
              }
            }}
            ListFooterComponent={
              isLoadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color="#0084ff" />
                </View>
              ) : null
            }
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text style={[styles.emptyText, { color: isDark ? '#aaa' : '#666' }]}>Chưa có bình luận nào</Text>
              </View>
            }
          />
        )}

        {replyTarget && (
          <View style={[styles.replyHint, { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' }]}>
            <Text style={{ color: isDark ? '#ddd' : '#444' }}>Đang trả lời {replyTarget.authorName}</Text>
            <TouchableOpacity onPress={() => setReplyTarget(null)}>
              <Ionicons name="close" size={18} color={isDark ? '#aaa' : '#666'} />
            </TouchableOpacity>
          </View>
        )}

        {/* Comment Input */}
        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
              borderTopColor: isDark ? '#333' : '#e5e5e5',
            },
          ]}
        >
          <Image
            source={{ uri: authUser?.avatar || avatarFallback }}
            style={styles.inputAvatar}
          />
          <View
            style={[
              styles.inputField,
              { backgroundColor: isDark ? '#333' : '#fff' },
            ]}
          >
            <TextInput
              style={[styles.inputText, { color: isDark ? '#fff' : '#000' }]}
              placeholder={replyTarget ? `Trả lời ${replyTarget.authorName}...` : 'Viết bình luận...'}
              placeholderTextColor={isDark ? '#666' : '#999'}
              value={commentText}
              onChangeText={setCommentText}
              multiline
            />
          </View>
          <TouchableOpacity onPress={handlePostComment} disabled={!commentText.trim() || isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#0084ff" />
            ) : (
              <Ionicons
                name="send"
                size={20}
                color={commentText.trim() ? '#0084ff' : isDark ? '#666' : '#ccc'}
              />
            )}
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '600' },
  listContent: { paddingHorizontal: 12, paddingVertical: 12 },
  commentContainer: { flexDirection: 'row', marginBottom: 16, paddingHorizontal: 4 },
  commentAvatar: { width: 36, height: 36, borderRadius: 18, marginRight: 8 },
  replyAvatar: { width: 30, height: 30, borderRadius: 15 },
  commentContent: { flex: 1 },
  commentBubble: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  commentAuthor: { fontSize: 13, fontWeight: '600', marginBottom: 2 },
  commentText: { fontSize: 13 },
  commentMeta: { flexDirection: 'row', marginTop: 4, alignItems: 'center' },
  commentTime: { fontSize: 11, marginRight: 8 },
  commentLike: { fontSize: 11, marginRight: 10 },
  commentReply: { fontSize: 11 },
  replyToggle: { marginTop: 6 },
  replyToggleText: { fontSize: 12, fontWeight: '500' },
  repliesWrap: { marginTop: 10, paddingLeft: 8, borderLeftWidth: 1, borderLeftColor: '#d6e8ff' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  footerLoader: { paddingVertical: 10 },
  emptyWrap: { paddingVertical: 24, alignItems: 'center' },
  emptyText: { fontSize: 14 },
  replyHint: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  inputAvatar: { width: 36, height: 36, borderRadius: 18, marginRight: 8 },
  inputField: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, marginRight: 8 },
  inputText: { fontSize: 14, maxHeight: 100 },
});
