import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

interface Notification {
  id: string;
  type: 'friend-request' | 'like' | 'comment' | 'share';
  userAvatar: string;
  userName: string;
  action: string;
  timestamp: string;
  isRead: boolean;
}

const MOCK_NOTIFICATIONS: Notification[] = [
  {
    id: '1',
    type: 'friend-request',
    userAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User1',
    userName: 'An Nguyễn',
    action: 'đã gửi lời mời kết bạn',
    timestamp: '10 phút trước',
    isRead: false,
  },
  {
    id: '2',
    type: 'like',
    userAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User2',
    userName: 'Linh Phương',
    action: 'đã thích bài viết của bạn',
    timestamp: '1 giờ trước',
    isRead: false,
  },
  {
    id: '3',
    type: 'comment',
    userAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User3',
    userName: 'Trần Quốc Bảo',
    action: 'đã bình luận trên bài viết của bạn',
    timestamp: '2 giờ trước',
    isRead: true,
  },
  {
    id: '4',
    type: 'share',
    userAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User4',
    userName: 'Hà Nội',
    action: 'đã chia sẻ bài viết của bạn',
    timestamp: '1 ngày trước',
    isRead: true,
  },
];

export default function NotificationsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const getIcon = (type: string) => {
    switch (type) {
      case 'friend-request':
        return 'person-add';
      case 'like':
        return 'heart';
      case 'comment':
        return 'chatbubble';
      case 'share':
        return 'share-social';
      default:
        return 'notifications';
    }
  };

  const renderNotificationItem = ({ item }: { item: Notification }) => (
    <TouchableOpacity
      style={[
        styles.notificationItem,
        {
          backgroundColor: item.isRead
            ? isDark
              ? '#000'
              : '#fff'
            : isDark
              ? '#1a1a1a'
              : '#f5f5f5',
        },
      ]}
    >
      <Image source={{ uri: item.userAvatar }} style={styles.avatar} />
      <View style={styles.notificationContent}>
        <Text style={[styles.notificationText, { color: isDark ? '#fff' : '#000' }]}>
          <Text style={{ fontWeight: '600' }}>{item.userName}</Text> {item.action}
        </Text>
        <Text style={[styles.timestamp, { color: isDark ? '#999' : '#666' }]}>
          {item.timestamp}
        </Text>
      </View>
      <Ionicons
        name={getIcon(item.type)}
        size={20}
        color={item.isRead ? isDark ? '#666' : '#ccc' : '#0084ff'}
      />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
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
          Thông báo
        </Text>
        <TouchableOpacity>
          <Ionicons name="settings" size={24} color="#0084ff" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={MOCK_NOTIFICATIONS}
        renderItem={renderNotificationItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        scrollEnabled={false}
      />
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
  listContent: { paddingVertical: 8 },
  notificationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  notificationContent: { flex: 1 },
  notificationText: { fontSize: 14, lineHeight: 20 },
  timestamp: { fontSize: 12, marginTop: 4 },
});
