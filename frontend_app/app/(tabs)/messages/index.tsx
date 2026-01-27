import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

interface Conversation {
  id: string;
  name: string;
  avatar: string;
  lastMessage: string;
  time: string;
  unread: number;
  isGroup?: boolean;
}

const MOCK_CONVERSATIONS: Conversation[] = [
  {
    id: '1',
    name: 'An Nguyễn',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=An',
    lastMessage: 'Chào bạn, dự thính lễ iPhone 16 thế nào?',
    time: '10:30',
    unread: 1,
  },
  {
    id: '2',
    name: 'Công ty - Dự án X',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Company',
    lastMessage: 'Linh Trần: Đã gửi file thêm tài liệu mới trong nhóm',
    time: 'Hôm qua',
    unread: 0,
    isGroup: true,
  },
  {
    id: '3',
    name: 'Minh Tú',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Minh',
    lastMessage: 'Tối nay đi café không ơi?',
    time: '9:15',
    unread: 0,
  },
];

export default function MessagesScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [searchText, setSearchText] = useState('');
  const [selectedTab, setSelectedTab] = useState<'all' | 'unread'>('all');

  const filteredConversations = selectedTab === 'unread'
    ? MOCK_CONVERSATIONS.filter(c => c.unread > 0)
    : MOCK_CONVERSATIONS;

  const renderConversationItem = ({ item }: { item: Conversation }) => (
    <TouchableOpacity
      style={[
        styles.conversationItem,
        { backgroundColor: isDark ? '#1a1a1a' : '#ffffff' },
      ]}
      activeOpacity={0.7}
      onPress={() => router.push(`/(tabs)/messages/${item.id}`)}
    >
      <View style={styles.avatarContainer}>
        <Image source={{ uri: item.avatar }} style={styles.avatar} />
        {item.unread > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadText}>
              {item.unread > 9 ? '9+' : item.unread}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.contentContainer}>
        <View style={styles.headerRow}>
          <Text
            style={[
              styles.name,
              { color: isDark ? '#fff' : '#000' },
              item.unread > 0 && styles.nameUnread,
            ]}
            numberOfLines={1}
          >
            {item.name}
          </Text>
          <Text style={[styles.time, { color: isDark ? '#999' : '#666' }]}>
            {item.time}
          </Text>
        </View>
        <Text style={[styles.message, { color: isDark ? '#ccc' : '#666' }]} numberOfLines={1}>
          {item.lastMessage}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: isDark ? '#0a0a0a' : '#f5f5f5' }]}>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>Tin nhắn</Text>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.push('/(tabs)/messages/create-group')}>
          <Ionicons name="people" size={24} color="#0084ff" />
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color="#999" style={styles.searchIcon} />
        <TextInput
          style={[
            styles.searchInput,
            { backgroundColor: isDark ? '#1a1a1a' : '#f0f0f0' },
            { color: isDark ? '#fff' : '#000' },
          ]}
          placeholder="Tìm bạn, tin nhắn..."
          placeholderTextColor={isDark ? '#666' : '#999'}
          value={searchText}
          onChangeText={setSearchText}
        />
      </View>

      {/* Tabs */}
      <View style={[styles.tabsContainer, { borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <TouchableOpacity
          style={[selectedTab === 'all' && styles.tabActive]}
          onPress={() => setSelectedTab('all')}
        >
          <Text
            style={[
              styles.tabText,
              { color: selectedTab === 'all' ? '#0084ff' : isDark ? '#999' : '#666' },
            ]}
          >
            Tất cả
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[selectedTab === 'unread' && styles.tabActive]}
          onPress={() => setSelectedTab('unread')}
        >
          <Text
            style={[
              styles.tabText,
              { color: selectedTab === 'unread' ? '#0084ff' : isDark ? '#999' : '#666' },
            ]}
          >
            Chưa đọc
          </Text>
        </TouchableOpacity>
      </View>

      {/* Conversation List */}
      <FlatList
        data={filteredConversations}
        renderItem={renderConversationItem}
        keyExtractor={(item) => item.id}
        ItemSeparatorComponent={() => (
          <View style={{ height: 1, backgroundColor: isDark ? '#1a1a1a' : '#e5e5e5' }} />
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="chat-outline" size={48} color={isDark ? '#666' : '#ccc'} />
            <Text style={{ color: isDark ? '#999' : '#666', marginTop: 8 }}>Không có tin nhắn</Text>
          </View>
        }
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
    borderBottomColor: '#e5e5e5',
  },
  headerTitle: { fontSize: 28, fontWeight: '700' },
  headerButton: { padding: 8 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 14 },
  tabsContainer: { flexDirection: 'row', borderBottomWidth: 1, paddingHorizontal: 16 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: '#0084ff' },
  tabText: { fontSize: 14, fontWeight: '500', paddingVertical: 12, marginRight: 24 },
  conversationItem: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8 },
  avatarContainer: { position: 'relative', marginRight: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  unreadBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    backgroundColor: '#0084ff',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  unreadText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  contentContainer: { flex: 1, justifyContent: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  name: { fontSize: 15, fontWeight: '500', flex: 1 },
  nameUnread: { fontWeight: '700' },
  message: { fontSize: 13 },
  time: { fontSize: 13, marginLeft: 8 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 40 },
});
