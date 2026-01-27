import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function SearchMessagesScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [searchText, setSearchText] = useState('');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <TextInput
          style={[
            styles.searchInput,
            { backgroundColor: isDark ? '#1a1a1a' : '#f0f0f0', color: isDark ? '#fff' : '#000' },
          ]}
          placeholder="Tìm kiếm tin nhắn..."
          placeholderTextColor={isDark ? '#666' : '#999'}
          value={searchText}
          onChangeText={setSearchText}
          autoFocus
        />
      </View>

      {/* Empty State */}
      <View style={styles.emptyState}>
        <Ionicons name="search" size={48} color={isDark ? '#666' : '#ccc'} />
        <Text style={[styles.emptyText, { color: isDark ? '#999' : '#666' }]}>
          Bắt đầu tìm kiếm
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  searchInput: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, marginLeft: 8 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 14, marginTop: 12 },
});
