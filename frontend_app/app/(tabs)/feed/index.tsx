import React, { useEffect, useCallback, useRef, useState } from 'react';
import {
  FlatList,
  ViewToken,
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  useColorScheme,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useFeedStore } from '@/src/store/useFeedStore';
import { postService } from '@/src/services/postService';
import { reactionService } from '@/src/services/reactionService';
import { PostItem } from '@/src/components/feed/PostItem';
import { Post } from '@/src/types/post';
import { SearchHeader } from '@/src/components/common/SearchHeader';
import { reactionSocket, type ReactionUpdatePayload } from '@/src/socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { useNotificationStore } from '@/src/store/useNotificationStore';

const ITEMS_PER_PAGE = 10;

/**
 * Màn hình Explore / News Feed
 * - Load feed từ bạn bè
 * - Infinite scroll
 * - Pull-to-refresh
 * - Reaction / Comment interactions
 */
export default function FeedScreen() {
  const router = useRouter();
  const isFeedFocused = useIsFocused();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [searchText, setSearchText] = useState('');
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const currentUser = useAuthStore((state) => state.user);
  const unreadNotifications = useNotificationStore((state) => state.unreadCount);

  // Stores
  const {
    posts,
    currentPage,
    isLoading,
    isRefreshing,
    isLoadingMore,
    hasMore,
    error,
    setPosts,
    appendPosts,
    setLoading,
    setRefreshing,
    setLoadingMore,
    setError,
    setPageInfo,
    resetPagination,
    updatePost,
  } = useFeedStore();

  // Refs
  const isFirstLoad = useRef(true);
  const isFetchingRef = useRef(false);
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

  /**
   * Fetch feed từ backend
   */
  const loadFeed = useCallback(
    async (page: number, isRefresh: boolean = false) => {
      if (isFetchingRef.current) return;

      isFetchingRef.current = true;
      const setType = isRefresh ? setRefreshing : page === 1 ? setLoading : setLoadingMore;
      setType(true);

      try {
        setError(null);
        const response = await postService.getNewsFeed(page, ITEMS_PER_PAGE);

        if (page === 1 || isRefresh) {
          // First page or refresh
          setPosts(response.data);
        } else {
          // Append for pagination
          appendPosts(response.data);
        }

        setPageInfo(response.page, response.total, response.totalPages);
      } catch (err: any) {
        const errorMsg = err?.response?.data?.message || err?.message || 'Lỗi tải feed';
        setError(errorMsg);
        console.error('[Feed] Error loading posts:', err);
      } finally {
        setType(false);
        if (page === 1 && !isRefresh) {
          setIsBootstrapping(false);
        }
        isFetchingRef.current = false;
      }
    },
    [setPosts, appendPosts, setPageInfo, setLoading, setRefreshing, setLoadingMore, setError]
  );

  /**
   * Initial load
   */
  useEffect(() => {
    if (isFirstLoad.current) {
      isFirstLoad.current = false;
      loadFeed(1, false);
    }
  }, [loadFeed]);

  useEffect(() => {
    if (isFeedFocused) {
      setSearchText('');
    }
  }, [isFeedFocused]);

  const handleSubmitSearch = useCallback(
    (query: string) => {
      router.push({
        pathname: '/(tabs)/feed/search',
        params: { q: query.trim() },
      } as any);
    },
    [router]
  );

  const handleOpenNotifications = useCallback(() => {
    router.push('/(tabs)/notifications');
  }, [router]);

  const renderNotificationButton = (
    <TouchableOpacity style={styles.headerIconButton} onPress={handleOpenNotifications}>
      <View style={styles.notificationIconWrap}>
        <Ionicons name="notifications-outline" size={24} color="#fff" />
        {unreadNotifications > 0 && (
          <View style={styles.notificationBadge}>
            <Text style={styles.notificationBadgeText}>
              {unreadNotifications > 99 ? '99+' : unreadNotifications}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  /**
   * Subscribe all visible posts to realtime reaction updates
   */
  useEffect(() => {
    if (!currentUser || posts.length === 0) return;

    const subscribedPostIds: string[] = [];
    posts.forEach((post) => {
      if (!post._id) return;
      reactionSocket.subscribeToFactor(post._id, 'POST');
      subscribedPostIds.push(post._id);
    });

    return () => {
      subscribedPostIds.forEach((postId) => {
        reactionSocket.unsubscribeFromFactor(postId, 'POST');
      });
    };
  }, [posts, currentUser]);

  /**
   * Listen to realtime reaction updates and sync feed state
   */
  useEffect(() => {
    if (!currentUser) return;

    const handleReactionUpdate = (data: ReactionUpdatePayload) => {
      if (data.typeFactor !== 'POST') return;

      const postId = data.factorId || data.postId;
      if (!postId) return;

      const state = useFeedStore.getState();
      const postToUpdate = state.posts.find((post) => post._id === postId);
      if (!postToUpdate) return;

      let nextReactInfo = postToUpdate.reactInfo;
      if (data.userId === currentUser._id) {
        if (data.action === 'added' || data.action === 'updated') {
          nextReactInfo = { isReact: true, type: (data.type as Post['reactInfo']['type']) || 'LIKE' };
        } else if (data.action === 'removed') {
          nextReactInfo = { isReact: false, type: null };
        }
      }

      state.updatePost(postId, {
        ...postToUpdate,
        totalReacts: typeof data.totalReacts === 'number' ? data.totalReacts : postToUpdate.totalReacts,
        topReactions: data.topReactions || postToUpdate.topReactions,
        reactInfo: nextReactInfo,
      });
    };

    reactionSocket.onReactionUpdated(handleReactionUpdate);
    return () => {
      reactionSocket.offReactionUpdated(handleReactionUpdate);
    };
  }, [currentUser]);

  /**
   * Handle pull-to-refresh
   */
  const handleRefresh = useCallback(() => {
    resetPagination();
    loadFeed(1, true);
  }, [loadFeed, resetPagination]);

  /**
   * Handle infinite scroll (load more)
   */
  const handleLoadMore = useCallback(() => {
    if (!isLoadingMore && !isRefreshing && hasMore && currentPage < Number.MAX_SAFE_INTEGER) {
      loadFeed(currentPage + 1, false);
    }
  }, [isLoadingMore, isRefreshing, hasMore, currentPage, loadFeed]);

  /**
   * Handle reaction toggle
   */
  const handleReactionToggle = useCallback(
    async (postId: string, type: Post['reactInfo']['type'] = 'LIKE', fromPicker: boolean = false) => {
      if (!currentUser) return;

      try {
        const postToUpdate = posts.find((p) => p._id === postId);
        if (!postToUpdate) return;

        const currentIsReact = postToUpdate.reactInfo.isReact;
        const currentType = postToUpdate.reactInfo.type;

        let nextIsReact = currentIsReact;
        let nextType = currentType;
        let nextTotalReacts = postToUpdate.totalReacts;

        if (fromPicker) {
          if (!currentIsReact) {
            nextIsReact = true;
            nextType = type || 'LIKE';
            nextTotalReacts = postToUpdate.totalReacts + 1;
          } else if (currentType !== type) {
            nextIsReact = true;
            nextType = type || 'LIKE';
            nextTotalReacts = postToUpdate.totalReacts;
          } else {
            nextIsReact = true;
            nextType = type || 'LIKE';
            nextTotalReacts = postToUpdate.totalReacts;
          }
        } else {
          const toggledOn = !currentIsReact;
          nextIsReact = toggledOn;
          nextType = toggledOn ? 'LIKE' : null;
          nextTotalReacts = toggledOn
            ? postToUpdate.totalReacts + 1
            : Math.max(postToUpdate.totalReacts - 1, 0);
        }

        updatePost(postId, {
          ...postToUpdate,
          totalReacts: nextTotalReacts,
          reactInfo: {
            isReact: nextIsReact,
            type: nextType,
          },
        } as Post);

        const reactionType = (type || 'LIKE') as NonNullable<Post['reactInfo']['type']>;
        const emitted = reactionSocket.emitToggleReaction(postId, 'POST', reactionType);
        if (!emitted) {
          await reactionService.toggleReaction(postId, reactionType);
        }
      } catch (err) {
        console.error('[Feed] Error toggling reaction:', err);
      }
    },
    [posts, updatePost, currentUser]
  );

  /**
   * Handle comment press
   */
  const handleCommentPress = useCallback(
    (postId: string) => {
      router.push({
        pathname: '/(tabs)/feed/[postId]',
        params: { postId },
      } as any);
    },
    [router]
  );

  /**
   * Render empty state
   */
  const renderEmptyState = () => (
    <View style={[styles.emptyStateContainer, { backgroundColor: isDark ? '#000' : '#f5f5f5' }]}>
      <Ionicons name="document-text-outline" size={64} color={isDark ? '#666' : '#999'} />
      <Text style={[styles.emptyStateTitle, { color: isDark ? '#fff' : '#000' }]}>
        Chưa có bài viết
      </Text>
      <Text style={[styles.emptyStateSubtitle, { color: isDark ? '#aaa' : '#666' }]}>
        Hãy kết bạn để xem bài viết từ họ
      </Text>
      <TouchableOpacity
        style={styles.emptyStateButton}
        onPress={() => router.push('/(tabs)/profile')}
      >
        <Text style={styles.emptyStateButtonText}>Tìm bạn bè</Text>
      </TouchableOpacity>
    </View>
  );

  /**
   * Render loading state
   */
  if ((isLoading || isBootstrapping || isRefreshing) && posts.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
        <SearchHeader
          searchText={searchText}
          setSearchText={setSearchText}
          placeholder="Tìm bài viết, bạn bè..."
          enableDropdownSearch={false}
          onSubmitSearch={handleSubmitSearch}
          rightAction={
            <>
              {renderNotificationButton}
            </>
          }
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#ff4757" />
        </View>
      </View>
    );
  }

  /**
   * Main render
   */
  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      <SearchHeader
        searchText={searchText}
        setSearchText={setSearchText}
        placeholder="Tìm bài viết, bạn bè..."
        enableDropdownSearch={false}
        onSubmitSearch={handleSubmitSearch}
        rightAction={
          <>
            {renderNotificationButton}
          </>
        }
      />

      {/* Posts List */}
      {posts.length === 0 && !isLoading && !isRefreshing ? (
        renderEmptyState()
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item, index) => {
            // Use _id if available, otherwise fallback to index
            // Combine both to ensure absolute uniqueness
            if (item._id) {
              return `${item._id}-${index}`;
            }
            return `post-${index}`;
          }}
          renderItem={({ item }) => (
            <PostItem
              post={item}
              shouldAutoPlay={isFeedFocused && activePostId === item._id}
              onReactionPress={handleReactionToggle}
              onCommentPress={handleCommentPress}
            />
          )}
          onViewableItemsChanged={onViewableItemsChangedRef.current}
          viewabilityConfig={viewabilityConfigRef.current}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          ItemSeparatorComponent={() => (
            <View style={{ height: 8, backgroundColor: isDark ? '#000' : '#f4f5f7' }} />
          )}
          refreshControl={(
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor="#ff4757"
              colors={['#ff4757']}
            />
          )}
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.loadingMoreContainer}>
                <ActivityIndicator size="small" color="#ff4757" />
              </View>
            ) : null
          }
          style={{ backgroundColor: isDark ? '#000' : '#f4f5f7' }}
          contentContainerStyle={!posts.length ? { flex: 1 } : undefined}
        />
      )}

      {/* Error Toast */}
      {error && (
        <View style={[styles.errorContainer, { backgroundColor: '#f8d7da' }]}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerIconButton: {
    padding: 4,
  },
  notificationIconWrap: {
    position: 'relative',
  },
  notificationBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: '#ff3b30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingMoreContainer: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  searchStateText: {
    marginTop: 8,
    fontSize: 13,
    textAlign: 'center',
  },
  emptyStateContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
  },
  emptyStateButton: {
    backgroundColor: '#ff4757',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emptyStateButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  errorContainer: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#f5222d',
  },
  errorText: {
    color: '#721c24',
    fontSize: 13,
    fontWeight: '500',
  },
});
