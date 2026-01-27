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

interface SentRequest {
  id: string;
  name: string;
  avatar: string;
  sentTime: string;
}

const MOCK_SENT_REQUESTS: SentRequest[] = [
  { id: '1', name: 'Trần Quốc Bảo', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bao', sentTime: '2 ngày trước' },
  { id: '2', name: 'Nguyễn Bảo Long', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Long', sentTime: '1 tuần trước' },
];

export default function SentRequestsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const renderRequestItem = ({ item }: { item: SentRequest }) => (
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
        <Text style={[styles.sentTime, { color: isDark ? '#999' : '#666' }]}>
          Đã gửi {item.sentTime}
        </Text>
      </View>
      <TouchableOpacity style={styles.cancelButton}>
        <Text style={styles.cancelText}>Hủy</Text>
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
          Lời mời đã gửi ({MOCK_SENT_REQUESTS.length})
        </Text>
        <View style={{ width: 28 }} />
      </View>

      <FlatList
        data={MOCK_SENT_REQUESTS}
        renderItem={renderRequestItem}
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
  sentTime: { fontSize: 12 },
  cancelButton: { paddingHorizontal: 12, paddingVertical: 8 },
  cancelText: { color: '#0084ff', fontSize: 14, fontWeight: '600' },
});
