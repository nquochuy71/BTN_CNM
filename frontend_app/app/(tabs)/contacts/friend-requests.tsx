import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

interface FriendRequest {
  id: string;
  name: string;
  avatar: string;
  mutualFriends: number;
}

const MOCK_REQUESTS: FriendRequest[] = [
  { id: '1', name: 'Linh Phương', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Linh', mutualFriends: 5 },
  { id: '2', name: 'Hà Nội', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Hanoi', mutualFriends: 3 },
  { id: '3', name: 'Minh Hạo', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Minh', mutualFriends: 8 },
];

export default function FriendRequestsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [requests, setRequests] = useState(MOCK_REQUESTS);

  const handleAccept = (id: string) => {
    setRequests(requests.filter(r => r.id !== id));
  };

  const handleDecline = (id: string) => {
    setRequests(requests.filter(r => r.id !== id));
  };

  const renderRequestItem = ({ item }: { item: FriendRequest }) => (
    <View
      style={[
        styles.requestItem,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
    >
      <Image source={{ uri: item.avatar }} style={styles.avatar} />
      <View style={styles.requestInfo}>
        <Text style={[styles.requestName, { color: isDark ? '#fff' : '#000' }]}>
          {item.name}
        </Text>
        <Text style={[styles.mutualFriends, { color: isDark ? '#999' : '#666' }]}>
          {item.mutualFriends} bạn chung
        </Text>
      </View>
      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={[styles.acceptButton]}
          onPress={() => handleAccept(item.id)}
        >
          <Ionicons name="checkmark" size={18} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.declineButton, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}
          onPress={() => handleDecline(item.id)}
        >
          <Ionicons name="close" size={18} color={isDark ? '#fff' : '#000'} />
        </TouchableOpacity>
      </View>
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
          Lời mời kết bạn ({requests.length})
        </Text>
        <View style={{ width: 28 }} />
      </View>

      {requests.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="person-add" size={48} color={isDark ? '#666' : '#ccc'} />
          <Text style={[styles.emptyText, { color: isDark ? '#999' : '#666' }]}>
            Không có lời mời kết bạn
          </Text>
        </View>
      ) : (
        <FlatList
          data={requests}
          renderItem={renderRequestItem}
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
  requestItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  requestInfo: { flex: 1 },
  requestName: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  mutualFriends: { fontSize: 12 },
  actionButtons: { flexDirection: 'row', gap: 8 },
  acceptButton: {
    backgroundColor: '#0084ff',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  declineButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: { fontSize: 14, marginTop: 12 },
});
