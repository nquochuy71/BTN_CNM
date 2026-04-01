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

interface Suggestion {
  id: string;
  name: string;
  avatar: string;
  mutualFriends: number;
}

const MOCK_SUGGESTIONS: Suggestion[] = [
  { id: '1', name: 'Phạm Anh', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Anh', mutualFriends: 12 },
  { id: '2', name: 'Đỗ Văn A', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=VanA', mutualFriends: 8 },
  { id: '3', name: 'Hoàng Minh', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Minh', mutualFriends: 5 },
];

export default function SuggestionsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const renderSuggestionItem = ({ item }: { item: Suggestion }) => (
    <TouchableOpacity
      style={[
        styles.suggestionItem,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
      onPress={() => router.push({
        pathname: `/(tabs)/profile/${item.id}`,
        params: { 
          initialStatus: 'NONE',
          initialName: item.name,
          initialAvatar: item.avatar
        }
      } as any)}
    >
      <Image source={{ uri: item.avatar }} style={styles.avatar} />
      <View style={styles.suggestionInfo}>
        <Text style={[styles.suggestionName, { color: isDark ? '#fff' : '#000' }]}>
          {item.name}
        </Text>
        <Text style={[styles.mutualFriends, { color: isDark ? '#999' : '#666' }]}>
          {item.mutualFriends} bạn chung
        </Text>
      </View>
      <TouchableOpacity style={styles.addButton}>
        <Ionicons name="person-add" size={20} color="#0084ff" />
      </TouchableOpacity>
    </TouchableOpacity>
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
          Gợi ý kết bạn
        </Text>
        <View style={{ width: 28 }} />
      </View>

      <FlatList
        data={MOCK_SUGGESTIONS}
        renderItem={renderSuggestionItem}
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
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  suggestionInfo: { flex: 1 },
  suggestionName: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  mutualFriends: { fontSize: 12 },
  addButton: { padding: 8 },
});
