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

interface Contact {
  id: string;
  name: string;
  avatar: string;
  isOnline: boolean;
}

const MOCK_CONTACTS: Contact[] = [
  { id: '1', name: 'An Nguyễn', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=An', isOnline: true },
  { id: '2', name: 'Linh Phương', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Linh', isOnline: true },
  { id: '3', name: 'Trần Quốc Bảo', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bao', isOnline: false },
  { id: '4', name: 'Nguyễn Bảo Long', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Long', isOnline: true },
];

export default function ContactsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [searchText, setSearchText] = useState('');

  const renderContactItem = ({ item }: { item: Contact }) => (
    <TouchableOpacity
      style={[
        styles.contactItem,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
      onPress={() => router.push(`/(tabs)/user/${item.id}`)}
    >
      <View style={styles.avatarContainer}>
        <Image source={{ uri: item.avatar }} style={styles.avatar} />
        {item.isOnline && <View style={styles.onlineIndicator} />}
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
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
          Bạn bè
        </Text>
        <View style={styles.headerButtons}>
          <TouchableOpacity onPress={() => router.push('/(tabs)/contacts/friend-requests')}>
            <Ionicons name="person-add" size={24} color="#0084ff" />
          </TouchableOpacity>
          <TouchableOpacity style={{ marginLeft: 12 }} onPress={() => router.push('/(tabs)/contacts/suggestions')}>
            <Ionicons name="star" size={24} color="#0084ff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Search */}
      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <View
          style={[
            styles.searchInput,
            { backgroundColor: isDark ? '#333' : '#fff' },
          ]}
        >
          <Ionicons name="search" size={18} color={isDark ? '#666' : '#999'} />
          <TextInput
            style={[styles.searchText, { color: isDark ? '#fff' : '#000' }]}
            placeholder="Tìm kiếm..."
            placeholderTextColor={isDark ? '#666' : '#999'}
            value={searchText}
            onChangeText={setSearchText}
          />
        </View>
      </View>

      {/* Contacts List */}
      <FlatList
        data={MOCK_CONTACTS}
        renderItem={renderContactItem}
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
