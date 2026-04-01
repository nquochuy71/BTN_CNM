import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewToken,
  useColorScheme,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SearchHeader } from '@/src/components/common/SearchHeader';
import { PostItem } from '@/src/components/feed/PostItem';
import { hashtagService } from '@/src/services/hashtagService';
import { postService } from '@/src/services/postService';
import { reactionService } from '@/src/services/reactionService';
import { Post } from '@/src/types/post';

export default function FeedSearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const isFocused = useIsFocused();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const initialQuery = useMemo(() => {
    const raw = typeof params.q === 'string' ? params.q : '';
    return raw.trim();
  }, [params.q]);

  const [searchText, setSearchText] = useState(initialQuery);
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<Post[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchedHashtag, setSearchedHashtag] = useState('');
  const [activePostId, setActivePostId] = useState<string | null>(null);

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

  const executeHashtagSearch = useCallback(async (query: string) => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setResults([]);
      setSearchedHashtag('');
      setSearchError(null);
      return;
    }

    const normalizedTag = trimmedQuery.replace(/^#/, '').trim().toLowerCase();
    if (!normalizedTag) return;

    setIsLoading(true);
    setSearchError(null);

    try {
      const suggestions = await hashtagService.searchHashtags(normalizedTag, 8);

      const matchedSuggestion = suggestions.find((item) => {
        const candidate = (item.tagLowercase || item.tag || '').replace(/^#/, '').toLowerCase();
        return candidate === normalizedTag;
      });

      const selectedTag = (matchedSuggestion || suggestions[0])?.tag?.replace(/^#/, '') || normalizedTag;
      setSearchedHashtag(`#${selectedTag}`);

      const postsPayload = await hashtagService.getPostsByHashtag(selectedTag, 1, 20);
      if (!postsPayload.postIds.length) {
        setResults([]);
        return;
      }

      const detailResults = await Promise.allSettled(
        postsPayload.postIds.map((postId) => postService.getOne(postId))
      );

      const resolvedPosts = detailResults
        .filter((item): item is PromiseFulfilledResult<Post> => item.status === 'fulfilled')
        .map((item) => item.value)
        .filter((post): post is Post => !!post && !!post._id);

      const postIds = resolvedPosts.map((post) => post._id).filter(Boolean);
      const reactionSummary = postIds.length
        ? await reactionService.getFactorReactionsSummary('POST', postIds)
        : {};

      const normalizedPosts = resolvedPosts.map((post) => {
        const summaryItem = reactionSummary?.[post._id];
        if (!summaryItem) {
          return {
            ...post,
            reactInfo: post.reactInfo || { isReact: false, type: null },
          } as Post;
        }

        return {
          ...post,
          topReactions: Array.isArray(summaryItem.topReactions) ? summaryItem.topReactions : post.topReactions,
          totalReacts: typeof summaryItem.totalReacts === 'number' ? summaryItem.totalReacts : post.totalReacts,
          reactInfo: {
            isReact: !!summaryItem.userReaction,
            type: summaryItem.userReaction || null,
          },
        } as Post;
      });

      setResults(normalizedPosts);
    } catch (err: any) {
      const errorMsg = err?.response?.data?.message || err?.message || 'Không thể tìm kiếm hashtag lúc này';
      setSearchError(errorMsg);
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialQuery) return;
    void executeHashtagSearch(initialQuery);
  }, [initialQuery, executeHashtagSearch]);

  const handleSubmitSearch = useCallback((query: string) => {
    setSearchText(query);
    void executeHashtagSearch(query);
  }, [executeHashtagSearch]);

  const handleReactionToggle = useCallback(
    async (postId: string, type: Post['reactInfo']['type'] = 'LIKE', fromPicker: boolean = false) => {
      const target = results.find((post) => post._id === postId);
      if (!target) return;

      const currentInfo = target.reactInfo || { isReact: false, type: null };
      const currentIsReact = currentInfo.isReact;
      const currentType = currentInfo.type;

      let nextIsReact = currentIsReact;
      let nextType = currentType;
      let nextTotalReacts = target.totalReacts;

      if (fromPicker) {
        if (!currentIsReact) {
          nextIsReact = true;
          nextType = type || 'LIKE';
          nextTotalReacts = target.totalReacts + 1;
        } else if (currentType !== type) {
          nextIsReact = true;
          nextType = type || 'LIKE';
        }
      } else {
        const toggledOn = !currentIsReact;
        nextIsReact = toggledOn;
        nextType = toggledOn ? 'LIKE' : null;
        nextTotalReacts = toggledOn ? target.totalReacts + 1 : Math.max(target.totalReacts - 1, 0);
      }

      setResults((prev) =>
        prev.map((post) => {
          if (post._id !== postId) return post;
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

      try {
        const reactionType = (type || 'LIKE') as NonNullable<Post['reactInfo']['type']>;
        await reactionService.toggleReaction(postId, reactionType);
      } catch {
        // Keep optimistic result; can be reconciled on next fetch.
      }
    },
    [results]
  );

  const handleCommentPress = useCallback(
    (postId: string) => {
      router.push({
        pathname: '/(tabs)/feed/[postId]',
        params: { postId },
      } as any);
    },
    [router]
  );

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      <SearchHeader
        searchText={searchText}
        setSearchText={setSearchText}
        placeholder="Tìm bài viết theo hashtag..."
        enableDropdownSearch={false}
        onSubmitSearch={handleSubmitSearch}
        rightAction={
          <TouchableOpacity style={styles.headerIconButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
        }
      />

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#ff4757" />
          <Text style={[styles.helperText, { color: isDark ? '#bbb' : '#666' }]}>Đang tìm bài viết theo hashtag...</Text>
        </View>
      ) : results.length === 0 ? (
        <View style={styles.emptyStateContainer}>
          <Ionicons name="search-outline" size={54} color={isDark ? '#666' : '#999'} />
          <Text style={[styles.emptyStateTitle, { color: isDark ? '#fff' : '#111' }]}>Không có bài viết phù hợp</Text>
          <Text style={[styles.emptyStateSubtitle, { color: isDark ? '#aaa' : '#666' }]}>Không tìm thấy kết quả cho {searchedHashtag || searchText}</Text>
          {!!searchError && <Text style={styles.errorText}>{searchError}</Text>}
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item, index) => `${item._id || 'post'}-${index}`}
          onViewableItemsChanged={onViewableItemsChangedRef.current}
          viewabilityConfig={viewabilityConfigRef.current}
          ItemSeparatorComponent={() => (
            <View style={{ height: 8, backgroundColor: isDark ? '#000' : '#f4f5f7' }} />
          )}
          renderItem={({ item }) => (
            <PostItem
              post={item}
              shouldAutoPlay={isFocused && activePostId === item._id}
              onReactionPress={handleReactionToggle}
              onCommentPress={handleCommentPress}
            />
          )}
          style={{ backgroundColor: isDark ? '#000' : '#f4f5f7' }}
        />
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  helperText: {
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
    marginBottom: 12,
  },
  errorText: {
    color: '#f87171',
    fontSize: 13,
    textAlign: 'center',
  },
});
