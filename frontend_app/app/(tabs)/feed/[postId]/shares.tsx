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
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

interface Share {
  id: string;
  userName: string;
  userAvatar: string;
  sharedTime: string;
  sharedTo: string;
}

const MOCK_SHARES: Share[] = [
  {
    id: '1',
    userName: 'An Nguyễn',
    userAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=An',
    sharedTime: '2 giờ trước',
    sharedTo: 'Bạn bè',
  },
  {
    id: '2',
    userName: 'Linh Phương',
    userAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Linh',
    sharedTime: '3 giờ trước',
    sharedTo: 'Công khai',
  },
];

export default function SharesScreen() {
  const router = useRouter();
  const { postId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const renderShareItem = ({ item }: { item: Share }) => (
    <View
      style={[
        styles.shareItem,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
    >
      <Image source={{ uri: item.userAvatar }} style={styles.userAvatar} />
      <View style={styles.shareInfo}>
        <Text style={[styles.userName, { color: isDark ? '#fff' : '#000' }]}>
          {item.userName}
        </Text>
        <Text style={[styles.shareDetails, { color: isDark ? '#999' : '#666' }]}>
          Đã chia sẻ đến {item.sharedTo} • {item.sharedTime}
        </Text>
      </View>
      <TouchableOpacity style={styles.viewButton}>
        <Ionicons name="arrow-forward" size={18} color="#0084ff" />
      </TouchableOpacity>
    </View>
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
          Chia sẻ ({MOCK_SHARES.length})
        </Text>
        <View style={{ width: 28 }} />
      </View>

      {/* Shares List */}
      {MOCK_SHARES.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="share-social" size={48} color={isDark ? '#666' : '#ccc'} />
          <Text style={[styles.emptyText, { color: isDark ? '#999' : '#666' }]}>
            Chưa có chia sẻ nào
          </Text>
        </View>
      ) : (
        <FlatList
          data={MOCK_SHARES}
          renderItem={renderShareItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          scrollEnabled={false}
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
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '600', flex: 1, textAlign: 'center' },
  listContent: { paddingHorizontal: 12, paddingVertical: 12 },
  shareItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  userAvatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  shareInfo: { flex: 1 },
  userName: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  shareDetails: { fontSize: 12 },
  viewButton: { padding: 8 },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: { fontSize: 14, marginTop: 12 },
});
