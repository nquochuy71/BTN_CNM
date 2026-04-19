import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  ViewToken,
  useColorScheme,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/src/store/useAuthStore';
import { postService } from '@/src/services/postService';
import { reactionService } from '@/src/services/reactionService';
import { accountService } from '@/src/services/accountService';
import { relationshipService } from '@/src/services/relationshipService';
import { Post } from '@/src/types/post';
import { PostItem } from '@/src/components/feed/PostItem';

const ITEMS_PER_PAGE = 10;
type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

const NATURE_COVER_IMAGES: string[] = [];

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

const pickNatureCover = (_seedValue: unknown) => {
  return '';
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

export default function ProfileScreen() {
  const router = useRouter();
  const isProfileFocused = useIsFocused();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { user } = useAuthStore();

  const [profileData, setProfileData] = useState<any | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(1);
  const [totalPosts, setTotalPosts] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [friendsCount, setFriendsCount] = useState(0);
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [isAvatarLoadFailed, setIsAvatarLoadFailed] = useState(false);
  const [isCoverLoadFailed, setIsCoverLoadFailed] = useState(false);
  const [isCoverUnavailable, setIsCoverUnavailable] = useState(false);
  const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);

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
  const userId = user?._id;
  const profileUser = profileData || user;

  const displayName = useMemo(() => {
    const fromFirstLast = [profileUser?.firstName, profileUser?.lastName].filter(Boolean).join(' ').trim();
    return fromFirstLast || profileUser?.fullname || 'Người dùng';
  }, [profileUser?.firstName, profileUser?.fullname, profileUser?.lastName]);

  const username = profileUser?.username ? `@${profileUser.username}` : '@unknown';
  const isVerified =
    !!(profileUser as any)?.isVerified ||
    !!(profileUser as any)?.mfaSetupCompleted ||
    !!(profileUser as any)?.mfaEmailVerified ||
    !!(profileUser as any)?.mfaTotpEnabled ||
    !!(profileUser as any)?.mfaRsaEnabled;
  const bio = (profileUser as any)?.bio;
  const avatar = resolveAvatarUrl(profileUser?.avatar);
  const hasAvatar = !!avatar;
  const fallbackCover = useMemo(
    () => pickNatureCover(profileUser?._id || profileUser?.username || displayName),
    [displayName, profileUser?._id, profileUser?.username]
  );
  const cover = useMemo(() => {
    const primary = resolveCoverUrl((profileUser as any)?.background);
    if (primary) return primary;

    const secondary = resolveCoverUrl((profileUser as any)?.cover);
    if (secondary) return secondary;

    const tertiary = resolveCoverUrl((profileUser as any)?.banner);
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

  const loadProfile = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {
      const profile = await accountService.getProfile();
      setProfileData(profile);
      useAuthStore.setState((state) => ({
        user: state.user ? ({ ...state.user, ...profile } as any) : state.user,
      }));
    } catch {
      // Keep existing store data when profile API is temporarily unavailable.
    }
  }, [userId]);

  const loadFriendsCount = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {
      const response = await relationshipService.getFriends();
      const items = Array.isArray(response)
        ? response
        : Array.isArray((response as any)?.data)
          ? (response as any).data
          : [];
      setFriendsCount(items.length);
    } catch {
      // Keep the previous friend count when endpoint is temporarily unavailable.
    }
  }, [userId]);

  const loadPosts = useCallback(
    async (nextPage: number, mode: 'initial' | 'refresh' | 'more' = 'initial') => {
      if (!userId || isFetchingRef.current) {
        return;
      }

      isFetchingRef.current = true;

      if (mode === 'initial') {
        setLoadingInitial(true);
      } else if (mode === 'refresh') {
        setRefreshing(true);
      } else {
        setLoadingMore(true);
      }

      try {
        setError(null);
        const response = await postService.getByUserId(userId, nextPage, ITEMS_PER_PAGE);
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
      } catch (err: any) {
        const errorMessage = err?.response?.data?.message || err?.message || 'Không thể tải bài viết.';
        setError(errorMessage);
      } finally {
        if (mode === 'initial') {
          setLoadingInitial(false);
        } else if (mode === 'refresh') {
          setRefreshing(false);
        } else {
          setLoadingMore(false);
        }

        isFetchingRef.current = false;
      }
    },
    [userId]
  );

  React.useEffect(() => {
    if (!userId) {
      return;
    }

    void loadPosts(1, 'initial');
  }, [loadPosts, userId]);

  React.useEffect(() => {
    setIsAvatarLoadFailed(false);
  }, [avatar]);

  React.useEffect(() => {
    setIsCoverLoadFailed(false);
    setIsCoverUnavailable(false);
  }, [cover]);

  useFocusEffect(
    useCallback(() => {
      void Promise.all([loadProfile(), loadFriendsCount()]);
    }, [loadFriendsCount, loadProfile])
  );

  const handleRefresh = useCallback(() => {
    void Promise.all([loadProfile(), loadFriendsCount(), loadPosts(1, 'refresh')]);
  }, [loadFriendsCount, loadProfile, loadPosts]);

  const handleLoadMore = useCallback(() => {
    if (!hasMore || loadingMore || loadingInitial) {
      return;
    }

    void loadPosts(page + 1, 'more');
  }, [hasMore, loadPosts, loadingInitial, loadingMore, page]);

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
        console.error('[Profile] Error toggling reaction:', error);
        void loadPosts(1, 'refresh');
      }
    },
    [loadPosts]
  );

  const handleShareProfile = useCallback(async () => {
    try {
      await Share.share({
        message: `Xem trang cá nhân của ${displayName} (${username}) trên ứng dụng Zalo clone!`,
      });
    } catch {
      // Ignore share cancellation and transient platform errors.
    }
  }, [displayName, username]);

  const handleOpenFriends = useCallback(() => {
    if (!userId) {
      return;
    }

    router.push({
      pathname: '/(tabs)/profile/friends',
      params: {
        userId,
        title: 'Bạn bè',
      },
    } as any);
  }, [router, userId]);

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

  const postCount = totalPosts || posts.length;

  const renderHeader = () => {
    const resolvedCover = isCoverLoadFailed ? fallbackCover : cover;
    const hasCover = !!resolvedCover;

    return (
      <View style={styles.profileHeaderWrap}>
        <View style={styles.coverWrap}>
          {!hasCover || isCoverUnavailable ? (
            <View style={styles.coverImageFallback}>
              <Ionicons name="image-outline" size={28} color="#ffffff" />
              <Text style={styles.coverFallbackText}>{hasCover ? 'Không tải được ảnh bìa' : ''}</Text>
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
              style={[styles.coverActionBtn, { backgroundColor: 'rgba(15,23,32,0.28)' }]}
              onPress={() => router.push('/(tabs)/profile/edit')}
              activeOpacity={0.85}
            >
              <Ionicons name="create-outline" size={18} color="#ffffff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.coverActionBtn, { backgroundColor: 'rgba(15,23,32,0.28)' }]}
              onPress={() => router.push('/(tabs)/profile/settings')}
              activeOpacity={0.85}
            >
              <Ionicons name="settings-outline" size={18} color="#ffffff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.coverActionBtn, { backgroundColor: 'rgba(15,23,32,0.28)' }]}
              onPress={handleShareProfile}
              activeOpacity={0.85}
            >
              <Ionicons name="share-social-outline" size={18} color="#ffffff" />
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
          </View>
        </View>
      </View>
    );
  };

  const renderFooter = () => {
    if (!loadingMore) {
      return <View style={styles.footerSpacing} />;
    }

    return (
      <View style={styles.loadMoreWrap}>
        <ActivityIndicator size="small" color="#1e7bfd" />
      </View>
    );
  };

  if (!userId) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0f16' : '#f4f7fb' }]}>
        <View style={styles.centerMessageWrap}>
          <Text style={[styles.centerMessageText, { color: isDark ? '#d7e0ea' : '#334155' }]}>
            Không tìm thấy thông tin người dùng. Vui lòng đăng nhập lại.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0f16' : '#f4f7fb' }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={isDark ? '#0a0f16' : '#f4f7fb'} />
      <FlatList
        data={posts}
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
          loadingInitial ? (
            <View style={styles.centerMessageWrap}>
              <ActivityIndicator size="small" color="#1e7bfd" />
            </View>
          ) : error ? (
            <View style={styles.centerMessageWrap}>
              <Text style={[styles.errorText, { color: isDark ? '#fda4af' : '#e11d48' }]}>{error}</Text>
              <TouchableOpacity style={styles.retryButton} onPress={() => void loadPosts(1, 'initial')}>
                <Text style={styles.retryButtonText}>Thử lại</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.centerMessageWrap}>
              <Text style={[styles.centerMessageText, { color: isDark ? '#d7e0ea' : '#334155' }]}>
                Bạn chưa có bài viết nào.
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
    marginBottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#64748b',
    gap: 6,
  },
  coverActionsRow: {
    position: 'absolute',
    right: 12,
    top: 12,
    flexDirection: 'row',
    gap: 8,
  },
  coverActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverFallbackText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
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
