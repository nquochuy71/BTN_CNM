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

interface BlockedUser {
  id: string;
  name: string;
  avatar: string;
  blockedTime: string;
}

const MOCK_BLOCKED: BlockedUser[] = [
  { id: '1', name: 'Spam User 1', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Spam1', blockedTime: '1 tháng trước' },
  { id: '2', name: 'Spam User 2', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Spam2', blockedTime: '2 tháng trước' },
];

export default function BlockedScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const renderBlockedItem = ({ item }: { item: BlockedUser }) => (
    <View
      style={[
        styles.blockedItem,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
    >
      <Image source={{ uri: item.avatar }} style={styles.avatar} />
      <View style={styles.blockedInfo}>
        <Text style={[styles.blockedName, { color: isDark ? '#fff' : '#000' }]}>
          {item.name}
        </Text>
        <Text style={[styles.blockedTime, { color: isDark ? '#999' : '#666' }]}>
          Chặn {item.blockedTime}
        </Text>
      </View>
      <TouchableOpacity style={styles.unblockButton}>
        <Text style={styles.unblockText}>Bỏ chặn</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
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
          Người dùng bị chặn ({MOCK_BLOCKED.length})
        </Text>
        <View style={{ width: 28 }} />
      </View>

      <FlatList
        data={MOCK_BLOCKED}
        renderItem={renderBlockedItem}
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
  headerTitle: { fontSize: 18, fontWeight: '600', flex: 1, textAlign: 'center' },
  listContent: { paddingHorizontal: 12, paddingVertical: 12 },
  blockedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  blockedInfo: { flex: 1 },
  blockedName: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  blockedTime: { fontSize: 12 },
  unblockButton: { paddingHorizontal: 12, paddingVertical: 8 },
  unblockText: { color: '#0084ff', fontSize: 14, fontWeight: '600' },
});
