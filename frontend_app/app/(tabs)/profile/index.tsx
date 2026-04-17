import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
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
import { accountService } from '@/src/services/accountService';
import { relationshipService } from '@/src/services/relationshipService';
import { Post } from '@/src/types/post';
import { PostItem } from '@/src/components/feed/PostItem';

const ITEMS_PER_PAGE = 10;

type ProfileTab = 'posts' | 'saved' | 'interactions';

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
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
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

  const followersCount = getStatNumber(
    (profileUser as any)?.followersCount,
    (profileUser as any)?.totalFollowers,
    (profileUser as any)?.followers?.length
  );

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
      if (!userId || isFetchingRef.current || activeTab !== 'posts') {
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
    [activeTab, userId]
  );

  React.useEffect(() => {
    if (!userId || activeTab !== 'posts') {
      return;
    }

    void loadPosts(1, 'initial');
  }, [activeTab, loadPosts, userId]);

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
    if (!hasMore || loadingMore || loadingInitial || activeTab !== 'posts') {
      return;
    }

    void loadPosts(page + 1, 'more');
  }, [activeTab, hasMore, loadPosts, loadingInitial, loadingMore, page]);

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

  const postCount = totalPosts || posts.length;

  const renderTabs = () => {
    const tabs: Array<{ key: ProfileTab; label: string; disabled?: boolean }> = [
      { key: 'posts', label: 'Bài viết' },
      { key: 'saved', label: 'Lưu', disabled: true },
      { key: 'interactions', label: 'Tương tác', disabled: true },
    ];

    return (
      <View style={styles.tabsContainer}>
        {tabs.map((tab) => {
          const isActive = tab.key === activeTab;

          return (
            <TouchableOpacity
              key={tab.key}
              activeOpacity={0.8}
              disabled={tab.disabled}
              onPress={() => setActiveTab(tab.key)}
              style={[
                styles.tabButton,
                isActive && styles.tabButtonActive,
                tab.disabled && styles.tabButtonDisabled,
              ]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  { color: isDark ? '#b8c2cc' : '#5a6673' },
                  isActive && styles.tabLabelActive,
                  tab.disabled && styles.tabLabelDisabled,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderHeader = () => {
    const resolvedCover = isCoverLoadFailed ? fallbackCover : cover;
    const hasCover = !!resolvedCover;

    return (
      <View style={styles.profileHeaderWrap}>
        {!hasCover || isCoverUnavailable ? (
          <View style={styles.coverImageFallback}>
            <Ionicons name="image-outline" size={28} color="#ffffff" />
            <Text style={styles.coverFallbackText}>{hasCover ? 'Không tải được ảnh bìa' : ''}</Text>
          </View>
        ) : (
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
        )}

        {hasAvatar && !isAvatarLoadFailed ? (
          <Image
            source={{ uri: avatar }}
            style={styles.avatar}
            onError={() => setIsAvatarLoadFailed(true)}
          />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarFallbackText}>{profileInitials}</Text>
          </View>
        )}

        <Text style={[styles.nameText, { color: isDark ? '#f1f5f9' : '#0f1720' }]}>{displayName}</Text>
        <Text style={[styles.usernameText, { color: isDark ? '#8fa3b8' : '#64748b' }]}>{username}</Text>

        {bio ? <Text style={[styles.bioText, { color: isDark ? '#d7e0ea' : '#334155' }]}>{bio}</Text> : null}

        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: isDark ? '#f1f5f9' : '#0f1720' }]}>{followersCount}</Text>
            <Text style={[styles.statLabel, { color: isDark ? '#8fa3b8' : '#64748b' }]}>Followers</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: isDark ? '#27313d' : '#e2e8f0' }]} />
          <TouchableOpacity style={styles.statItem} onPress={handleOpenFriends} activeOpacity={0.8}>
            <Text style={[styles.statValue, { color: isDark ? '#f1f5f9' : '#0f1720' }]}>{friendsCount}</Text>
            <Text style={[styles.statLabel, { color: isDark ? '#8fa3b8' : '#64748b' }]}>Bạn bè</Text>
          </TouchableOpacity>
          <View style={[styles.statDivider, { backgroundColor: isDark ? '#27313d' : '#e2e8f0' }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: isDark ? '#f1f5f9' : '#0f1720' }]}>{postCount}</Text>
            <Text style={[styles.statLabel, { color: isDark ? '#8fa3b8' : '#64748b' }]}>Bài viết</Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.primaryAction}
            onPress={() => router.push('/(tabs)/profile/edit')}
            activeOpacity={0.85}
          >
            <Ionicons name="create-outline" size={18} color="#ffffff" />
            <Text style={styles.primaryActionText}>Chỉnh sửa hồ sơ</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.iconAction, { borderColor: isDark ? '#334155' : '#cbd5e1' }]}
            onPress={() => router.push('/(tabs)/profile/settings')}
            activeOpacity={0.85}
          >
            <Ionicons name="settings-outline" size={20} color={isDark ? '#e2e8f0' : '#1e293b'} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.iconAction, { borderColor: isDark ? '#334155' : '#cbd5e1' }]}
            onPress={handleShareProfile}
            activeOpacity={0.85}
          >
            <Ionicons name="share-social-outline" size={20} color={isDark ? '#e2e8f0' : '#1e293b'} />
          </TouchableOpacity>
        </View>

        {renderTabs()}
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
        data={posts}
        keyExtractor={(item, index) => `${item._id}-${index}`}
        renderItem={({ item }) => (
          <PostItem
            post={item}
            shouldAutoPlay={isProfileFocused && activePostId === item._id}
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
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
  },
  coverImage: {
    width: '100%',
    height: 170,
    borderRadius: 16,
    marginBottom: 0,
  },
  coverImageFallback: {
    width: '100%',
    height: 170,
    borderRadius: 16,
    marginBottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#64748b',
    gap: 6,
  },
  coverFallbackText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  avatar: {
    width: 106,
    height: 106,
    borderRadius: 53,
    alignSelf: 'center',
    marginTop: -38,
    marginBottom: 12,
    borderWidth: 4,
    borderColor: '#ffffff',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e7bfd',
  },
  avatarFallbackText: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  nameText: {
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
  },
  usernameText: {
    textAlign: 'center',
    marginTop: 4,
    fontSize: 14,
    fontWeight: '600',
  },
  bioText: {
    textAlign: 'center',
    marginTop: 10,
    fontSize: 14,
    lineHeight: 20,
  },
  statsRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 32,
    marginHorizontal: 2,
  },
  actionsRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  primaryAction: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#1e7bfd',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryActionText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  iconAction: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsContainer: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#dbe7f5',
  },
  tabButtonActive: {
    backgroundColor: '#1e7bfd',
  },
  tabButtonDisabled: {
    opacity: 0.5,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  tabLabelActive: {
    color: '#ffffff',
  },
  tabLabelDisabled: {
    color: '#90a4b8',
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
});
