import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function CreateGroupScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);

  const mockFriends = [
    { id: '1', name: 'An Nguyễn' },
    { id: '2', name: 'Minh Tú' },
    { id: '3', name: 'Hương Ly' },
    { id: '4', name: 'Ngọc Linh' },
    { id: '5', name: 'Việt Anh' },
  ];

  const toggleFriend = (id: string) => {
    setSelectedFriends(prev =>
      prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5', borderBottomColor: isDark ? '#333' : '#e5e5e5' },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>Tạo nhóm chat</Text>
        <TouchableOpacity disabled={selectedFriends.length === 0}>
          <Text style={[styles.createButton, { color: selectedFriends.length > 0 ? '#0084ff' : '#ccc' }]}>
            Tạo
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView>
        {/* Selected Friends */}
        {selectedFriends.length > 0 && (
          <View style={[styles.selectedContainer, { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' }]}>
            <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>
              Đã chọn ({selectedFriends.length})
            </Text>
            {mockFriends
              .filter(f => selectedFriends.includes(f.id))
              .map(friend => (
                <View key={friend.id} style={styles.selectedItem}>
                  <Text style={[styles.friendName, { color: isDark ? '#fff' : '#000' }]}>{friend.name}</Text>
                  <TouchableOpacity onPress={() => toggleFriend(friend.id)}>
                    <Ionicons name="close-circle" size={20} color="#0084ff" />
                  </TouchableOpacity>
                </View>
              ))}
          </View>
        )}

        {/* Friend List */}
        <View style={styles.friendsSection}>
          <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>Bạn bè</Text>
          {mockFriends.map(friend => (
            <TouchableOpacity
              key={friend.id}
              style={[
                styles.friendItem,
                { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
              ]}
              onPress={() => toggleFriend(friend.id)}
            >
              <View style={styles.checkbox}>
                {selectedFriends.includes(friend.id) && (
                  <Ionicons name="checkmark" size={16} color="#0084ff" />
                )}
              </View>
              <Text style={[styles.friendName, { color: isDark ? '#fff' : '#000' }]}>
                {friend.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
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
  createButton: { fontSize: 16, fontWeight: '600' },
  selectedContainer: { paddingHorizontal: 16, paddingVertical: 12 },
  selectedItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  friendsSection: { paddingHorizontal: 16, paddingVertical: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '600', marginBottom: 12 },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e5e5',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#0084ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  friendName: { fontSize: 15, fontWeight: '500' },
});
