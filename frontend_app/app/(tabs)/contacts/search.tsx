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

interface User {
  id: string;
  name: string;
  avatar: string;
  isFriend?: boolean;
}

const MOCK_USERS: User[] = [
  { id: '1', name: 'Trần Quốc Bảo', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bao' },
  { id: '2', name: 'Nguyễn Bảo Long', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Long' },
  { id: '3', name: 'Linh Phương', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Linh' },
];

export default function ContactSearchScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [searchText, setSearchText] = useState('');
  const [results, setResults] = useState(MOCK_USERS);

  const handleSearch = (text: string) => {
    setSearchText(text);
    if (text.trim()) {
      const filtered = MOCK_USERS.filter(user =>
        user.name.toLowerCase().includes(text.toLowerCase())
      );
      setResults(filtered);
    } else {
      setResults(MOCK_USERS);
    }
  };

  const renderUserItem = ({ item }: { item: User }) => (
    <TouchableOpacity
      style={[
        styles.userItem,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
      onPress={() => router.push({
        pathname: `/(tabs)/profile/${item.id}`,
        params: { 
          initialStatus: item.isFriend ? 'FRIEND' : 'NONE',
          initialName: item.name,
          initialAvatar: item.avatar
        }
      } as any)}
    >
      <Image source={{ uri: item.avatar }} style={styles.avatar} />
      <View style={styles.userInfo}>
        <Text style={[styles.userName, { color: isDark ? '#fff' : '#000' }]}>
          {item.name}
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
          styles.searchHeader,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={{ padding: 8 }}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <View
          style={[
            styles.searchInput,
            { backgroundColor: isDark ? '#333' : '#fff' },
          ]}
        >
          <Ionicons name="search" size={18} color={isDark ? '#666' : '#999'} />
          <TextInput
            style={[styles.searchText, { color: isDark ? '#fff' : '#000' }]}
            placeholder="Tìm kiếm bạn bè..."
            placeholderTextColor={isDark ? '#666' : '#999'}
            value={searchText}
            onChangeText={handleSearch}
          />
        </View>
      </View>

      {results.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="search" size={48} color={isDark ? '#666' : '#ccc'} />
          <Text style={[styles.emptyText, { color: isDark ? '#999' : '#666' }]}>
            Không tìm thấy người dùng
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          renderItem={renderUserItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  searchInput: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
  },
  searchText: { flex: 1, marginLeft: 8, fontSize: 14 },
  listContent: { paddingHorizontal: 12, paddingVertical: 12 },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  userInfo: { flex: 1 },
  userName: { fontSize: 15, fontWeight: '600' },
  addButton: { padding: 8 },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: { fontSize: 14, marginTop: 12 },
});
