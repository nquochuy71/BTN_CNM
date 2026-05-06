import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { useNotificationStore, type PostReactionNotification } from '@/src/store/useNotificationStore';

function getRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();

  if (Number.isNaN(diffMs) || diffMs < 0) return 'Vừa xong';

  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;

  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const notifications = useNotificationStore((state) => state.notifications);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const removeNotification = useNotificationStore((state) => state.removeNotification);
  const markAsRead = useNotificationStore((state) => state.markAsRead);
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead);

  // Tự động đánh dấu tất cả thông báo là đã đọc khi vào màn hình
  useFocusEffect(
    React.useCallback(() => {
      const timer = setTimeout(() => {
        markAllAsRead();
      }, 800);
      return () => clearTimeout(timer);
    }, [markAllAsRead])
  );

  const getReactionIcon = (reactionType: PostReactionNotification['reactionType']) => {
    if (reactionType === 'LOVE') return '❤️';
    if (reactionType === 'HAHA') return '😂';
    if (reactionType === 'WOW') return '😮';
    if (reactionType === 'SAD') return '😢';
    if (reactionType === 'ANGRY') return '😠';
    return '👍';
  };

  const getReactionLabel = (reactionType: PostReactionNotification['reactionType']) => {
    if (reactionType === 'LOVE') return 'Yêu thích';
    if (reactionType === 'HAHA') return 'Haha';
    if (reactionType === 'WOW') return 'Bất ngờ';
    if (reactionType === 'SAD') return 'Buồn';
    if (reactionType === 'ANGRY') return 'Phẫn nộ';
    return 'Thích';
  };

  const getInitials = (fullName?: string) => {
    const normalized = (fullName || '').trim();
    if (!normalized) return 'ND';

    const parts = normalized.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }

    return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
  };

  const getReactionText = (reactionType: PostReactionNotification['reactionType']) => {
    return `đã thả cảm xúc ${getReactionLabel(reactionType)} với bài viết của bạn`;
  };

  const handleDeleteNotification = (item: PostReactionNotification) => {
    appAlert('Xóa thông báo', 'Bạn có chắc muốn xóa thông báo này?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: () => removeNotification(item.id),
      },
    ]);
  };

  const handlePressNotification = (item: PostReactionNotification) => {
    if (!item.isRead) {
      markAsRead(item.id);
    }

    router.push({
      pathname: '/(tabs)/feed/[postId]',
      params: { postId: item.postId, source: 'notification' },
    } as any);
  };

  const handleBackPress = () => {
    router.replace('/(tabs)/feed');
  };

  const renderRightActions = (item: PostReactionNotification) => (
    <TouchableOpacity
      style={[styles.swipeDeleteAction, { backgroundColor: isDark ? '#3a1b1f' : '#ffe9eb' }]}
      onPress={() => handleDeleteNotification(item)}
      activeOpacity={0.8}
    >
      <Ionicons name="trash-outline" size={18} color={isDark ? '#ff8b94' : '#c9212b'} />
      <Text style={[styles.swipeDeleteText, { color: isDark ? '#ff9ba3' : '#c9212b' }]}>Xóa</Text>
    </TouchableOpacity>
  );

  const renderNotificationItem = ({ item }: { item: PostReactionNotification }) => (
    <Swipeable
      overshootRight={false}
      renderRightActions={() => renderRightActions(item)}
      rightThreshold={28}
    >
      <TouchableOpacity
        onPress={() => handlePressNotification(item)}
        style={[
          styles.notificationItem,
          {
            backgroundColor: item.isRead
              ? isDark
                ? '#141414'
                : '#fff'
              : isDark
                ? '#1a2230'
                : '#edf4ff',
          },
        ]}
      >
        {item.actorAvatar ? (
          <Image source={{ uri: item.actorAvatar }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.fallbackAvatar, { backgroundColor: isDark ? '#333' : '#ddd' }]}>
            <Text style={[styles.avatarInitials, { color: isDark ? '#f5f5f5' : '#444' }]}>{getInitials(item.actorName)}</Text>
          </View>
        )}
        <View style={styles.notificationContent}>
          <Text style={[styles.notificationText, { color: isDark ? '#fff' : '#000' }]}>
            <Text style={{ fontWeight: '600' }}>{item.actorName}</Text> {getReactionText(item.reactionType)}
          </Text>
          <Text style={[styles.timestamp, { color: isDark ? '#999' : '#666' }]}>
            {getRelativeTime(item.createdAt)}
          </Text>
        </View>
        <View style={styles.rightColumn}>
          {!item.isRead && <View style={styles.unreadDot} />}
        </View>
      </TouchableOpacity>
    </Swipeable>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0a0a' : '#f4f6fb' }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#171717' : '#fff',
          },
        ]}
      >
        <TouchableOpacity onPress={handleBackPress}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
          Thông báo
        </Text>
        <TouchableOpacity disabled={unreadCount === 0} onPress={markAllAsRead}>
          <Text style={[styles.readAllText, { color: unreadCount === 0 ? (isDark ? '#666' : '#999') : '#0084ff' }]}>
            Đọc hết
          </Text>
        </TouchableOpacity>
      </View>

      {notifications.length > 0 && (
        <View style={[styles.summaryRow, { backgroundColor: isDark ? '#121212' : '#fff' }]}>
          <Text style={[styles.summaryText, { color: isDark ? '#ddd' : '#333' }]}>
            {unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : 'Tất cả thông báo đã đọc'}
          </Text>
        </View>
      )}

      {notifications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="notifications-off-outline" size={52} color={isDark ? '#777' : '#999'} />
          <Text style={[styles.emptyText, { color: isDark ? '#ddd' : '#444' }]}>Chưa có thông báo nào</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          renderItem={renderNotificationItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}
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
  },
  headerTitle: { fontSize: 18, fontWeight: '600' },
  readAllText: {
    fontWeight: '700',
    fontSize: 13,
  },
  summaryRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '500',
  },
  listContent: { paddingVertical: 8, paddingHorizontal: 12 },
  notificationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 10,
    marginBottom: 6,
  },
  fallbackAvatar: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  avatarInitials: {
    fontSize: 14,
    fontWeight: '700',
  },
  notificationContent: { flex: 1 },
  notificationText: { fontSize: 14, lineHeight: 20 },
  timestamp: { fontSize: 12, marginTop: 4 },
  rightColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    width: 16,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ff3b30',
  },
  swipeDeleteAction: {
    width: 72,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 6,
    borderRadius: 10,
  },
  swipeDeleteText: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 15,
    fontWeight: '500',
    marginTop: 10,
  },
});
