import { relationshipService } from '@/src/services/relationshipService';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Contact } from '@/src/types/contact';

// Sẽ tách Component Item để tối ưu render
const ContactItem = React.memo(({ item, isDark, onPress }: { item: Contact, isDark: boolean, onPress: () => void }) => (
  <TouchableOpacity
    style={[styles.contactItem, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}
    onPress={onPress}
  >
    <View style={styles.avatarContainer}>
      <Image source={{ uri: item.avatar }} style={styles.avatar} />
      {item.isOnline && (
        <View style={[styles.onlineIndicator, { borderColor: isDark ? '#1a1a1a' : '#fff' }]} />
      )}
    </View>
    <View style={styles.contactInfo}>
      <Text style={[styles.contactName, { color: isDark ? '#fff' : '#000' }]}>
        {item.name}
      </Text>
      <Text style={[styles.onlineStatus, { color: isDark ? '#999' : '#666' }]}>
        {item.isOnline ? 'Đang hoạt động' : 'Ngoại tuyến'}
      </Text>
    </View>
    <TouchableOpacity style={styles.callButton}>
      <Ionicons name="call" size={20} color="#0084ff" />
    </TouchableOpacity>
  </TouchableOpacity>
));

export default function ContactsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [searchText, setSearchText] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchFriends = async () => {
    try {
      setLoading(true);
      const data = await relationshipService.getFriends();
      if (Array.isArray(data)) {
        const formattedContacts: Contact[] = data.map((friend: any) => ({
          id: friend._id,
          name: `${friend.lastName || ''} ${friend.firstName || ''}`.trim() || friend.username || 'Unknown',
          avatar: friend.avatar || `https://ui-avatars.com/api/?name=${friend.username}&background=random`,
          isOnline: friend.isActive || false,
        }));
        setContacts(formattedContacts);
      }
    } catch (error) {
      console.error('Failed to fetch contacts:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFriends();
  }, []);

  // Logic tìm kiếm thực tế
  const filteredContacts = useMemo(() => {
    return contacts.filter(c => c.name.toLowerCase().includes(searchText.toLowerCase()));
  }, [searchText, contacts]);

  const renderItem = useCallback(({ item }: { item: Contact }) => (
    <ContactItem
      item={item}
      isDark={isDark}
      onPress={() => router.push(`/(tabs)/user/${item.id}`)}
    />
  ), [isDark]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header & Search giữ nguyên logic cũ nhưng cập nhật style đồng nhất */}
      <View style={[styles.header, { backgroundColor: isDark ? '#000' : '#fff', borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>Bạn bè</Text>
        {/* ... Buttons ... */}
      </View>

      <View style={styles.searchContainer}>
        <View style={[styles.searchInput, { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' }]}>
          <Ionicons name="search" size={18} color="#666" />
          <TextInput
            style={[styles.searchText, { color: isDark ? '#fff' : '#000' }]}
            placeholder="Tìm kiếm..."
            placeholderTextColor="#666"
            value={searchText}
            onChangeText={setSearchText}
          />
        </View>
      </View>

      {loading && contacts.length === 0 ? (
        <ActivityIndicator style={{ marginTop: 20 }} color="#0084ff" />
      ) : (
        <FlatList
          data={filteredContacts}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          onRefresh={fetchFriends}
          refreshing={loading}
          ListEmptyComponent={<Text style={{ textAlign: 'center', marginTop: 20, color: '#666' }}>Không tìm thấy kết quả</Text>}
        />
      )}
    </SafeAreaView>
  );
}

// Styles giữ nguyên, chỉ cần sửa lại màu sắc onlineIndicator như đã nói ở trên.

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
  headerTitle: { fontSize: 18, fontWeight: '700' },
  headerButtons: { flexDirection: 'row' },
  searchContainer: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  searchInput: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  searchText: { flex: 1, marginLeft: 8, fontSize: 14 },
  listContent: { paddingHorizontal: 12, paddingVertical: 8 },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  avatarContainer: { position: 'relative', marginRight: 12 },
  avatar: { width: 50, height: 50, borderRadius: 25 },
  onlineIndicator: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#31a24c',
    borderWidth: 2,
    borderColor: '#fff',
  },
  contactInfo: { flex: 1 },
  contactName: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  onlineStatus: { fontSize: 12 },
  callButton: { padding: 8 },
});
