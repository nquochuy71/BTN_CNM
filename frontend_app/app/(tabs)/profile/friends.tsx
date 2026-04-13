import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { relationshipService } from '@/src/services/relationshipService';
import { useAuthStore } from '@/src/store/useAuthStore';

type FriendUser = {
  _id: string;
  fullName: string;
  username: string;
  avatar?: string;
};

const normalizeParam = (value: string | string[] | undefined) => {
  if (Array.isArray(value)) {
    return value[0] || '';
  }
  return value || '';
};

const toInitials = (fullName: string, username: string) => {
  const source = (fullName || username || 'U').trim();
  const parts = source.split(' ').filter(Boolean);
  const first = parts[0]?.charAt(0) || source.charAt(0) || 'U';
  const second = parts[1]?.charAt(0) || source.charAt(1) || '';
  return `${first}${second}`.toUpperCase();
};

const normalizeFriendUser = (raw: any): FriendUser | null => {
  const id = String(raw?._id || raw?.id || '').trim();
  if (!id) {
    return null;
  }

  const fullName = [raw?.firstName, raw?.lastName].filter(Boolean).join(' ').trim();

  return {
    _id: id,
    fullName: fullName || raw?.fullName || raw?.fullname || raw?.username || 'Người dùng',
    username: raw?.username || 'unknown',
    avatar: raw?.avatar,
  };
};

const extractErrorMessage = (error: unknown, fallback: string) => {
  const maybeError = error as any;
  return maybeError?.response?.data?.message || maybeError?.message || fallback;
};

export default function ProfileFriendsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { user } = useAuthStore();
  const { userId, title } = useLocalSearchParams<{
    userId?: string | string[];
    title?: string | string[];
  }>();

  const currentUserId = user?._id || '';
  const targetUserId = useMemo(() => normalizeParam(userId), [userId]);
  const screenTitle = useMemo(() => normalizeParam(title) || 'Bạn bè', [title]);

  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [imageLoadErrors, setImageLoadErrors] = useState<Record<string, boolean>>({});

  const isOwnProfile = !targetUserId || targetUserId === 'me' || targetUserId === currentUserId;

  const loadFriends = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      try {
        if (mode === 'initial') {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        setErrorMessage(null);

        const response = isOwnProfile
          ? await relationshipService.getFriends()
          : await relationshipService.getFriendsByUserId(targetUserId);

        const rawItems = Array.isArray(response)
          ? response
          : Array.isArray((response as any)?.data)
            ? (response as any).data
            : [];

        const parsedItems = rawItems
          .map((item: unknown) => normalizeFriendUser(item))
          .filter(Boolean) as FriendUser[];

        setFriends(parsedItems);
        setImageLoadErrors({});
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, 'Không thể tải danh sách bạn bè.'));
      } finally {
        if (mode === 'initial') {
          setLoading(false);
        } else {
          setRefreshing(false);
        }
      }
    },
    [isOwnProfile, targetUserId]
  );

  useFocusEffect(
    useCallback(() => {
      void loadFriends('initial');
    }, [loadFriends])
  );

  const headerTitle = `${screenTitle} (${friends.length})`;

  const handleOpenProfile = useCallback(
    (friend: FriendUser) => {
      if (!friend?._id) {
        return;
      }

      if (friend._id === currentUserId) {
        router.push('/(tabs)/profile' as any);
        return;
      }

      router.push({
        pathname: '/(tabs)/profile/[userId]',
        params: {
          userId: friend._id,
          from: 'profile-friends',
        },
      } as any);
    },
    [currentUserId, router]
  );

  const renderItem = ({ item }: { item: FriendUser }) => {
    const initials = toInitials(item.fullName, item.username);
    const showFallback = !item.avatar || imageLoadErrors[item._id];

    return (
      <TouchableOpacity
        style={[styles.itemCard, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}
        activeOpacity={0.85}
        onPress={() => handleOpenProfile(item)}
      >
        {showFallback ? (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarFallbackText}>{initials || 'U'}</Text>
          </View>
        ) : (
          <Image
            source={{ uri: item.avatar }}
            style={styles.avatar}
            onError={() => setImageLoadErrors((prev) => ({ ...prev, [item._id]: true }))}
          />
        )}

        <View style={styles.nameWrap}>
          <Text style={[styles.fullName, { color: isDark ? '#e6edf6' : '#0f172a' }]} numberOfLines={1}>
            {item.fullName}
          </Text>
          <Text style={[styles.username, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
            @{item.username}
          </Text>
        </View>

        <Ionicons name="chevron-forward" size={18} color={isDark ? '#9fb0c2' : '#94a3b8'} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#070d15' : '#f3f7fc' }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#0d1623' : '#ffffff',
            borderBottomColor: isDark ? '#233043' : '#e7edf5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color={isDark ? '#e6edf6' : '#0f172a'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#e6edf6' : '#0f172a' }]} numberOfLines={1}>
          {headerTitle}
        </Text>
        <View style={styles.backButton} />
      </View>

      {errorMessage ? (
        <View style={[styles.errorBanner, { backgroundColor: isDark ? '#3f1d2e' : '#fee2e2' }]}>
          <Ionicons name="alert-circle" size={16} color={isDark ? '#fecdd3' : '#be123c'} />
          <Text style={[styles.errorText, { color: isDark ? '#fecdd3' : '#be123c' }]}>{errorMessage}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="small" color="#1e7bfd" />
          <Text style={[styles.centerText, { color: isDark ? '#c9d4df' : '#334155' }]}>Đang tải danh sách...</Text>
        </View>
      ) : (
        <FlatList
          data={friends}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          contentContainerStyle={[styles.listContent, friends.length === 0 && styles.emptyContent]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadFriends('refresh')}
              tintColor={isDark ? '#d7e0ea' : '#334155'}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerWrap}>
              <Ionicons name="people-outline" size={26} color={isDark ? '#94a3b8' : '#64748b'} />
              <Text style={[styles.centerText, { color: isDark ? '#c9d4df' : '#334155' }]}>Chưa có bạn bè nào.</Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
  },
  errorBanner: {
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 26,
    gap: 10,
  },
  emptyContent: {
    flexGrow: 1,
  },
  itemCard: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#dbe7f5',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e7bfd',
  },
  avatarFallbackText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  nameWrap: {
    flex: 1,
  },
  fullName: {
    fontSize: 14,
    fontWeight: '700',
  },
  username: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  centerText: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
});
