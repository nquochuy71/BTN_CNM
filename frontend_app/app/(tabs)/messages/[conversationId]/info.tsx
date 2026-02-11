import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function ChatInfoScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      <ScrollView>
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
            Thông tin
          </Text>
          <View style={{ width: 28 }} />
        </View>

        {/* Profile Section */}
        <View style={[styles.profileSection, { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' }]}>
          <Image
            source={{ uri: 'https://api.dicebear.com/7.x/avataaars/svg?seed=An' }}
            style={styles.profileImage}
          />
          <Text style={[styles.profileName, { color: isDark ? '#fff' : '#000' }]}>
            An Nguyễn
          </Text>
          <Text style={[styles.profileStatus, { color: isDark ? '#999' : '#666' }]}>
            Đang hoạt động
          </Text>
        </View>

        {/* Options */}
        <View style={styles.optionsSection}>
          {[
            { icon: 'images', label: 'Hình ảnh & video', badge: '45' },
            { icon: 'document-text', label: 'Tệp', badge: '12' },
            { icon: 'share-social', label: 'Đã chia sẻ' },
            { icon: 'notifications', label: 'Tắt thông báo' },
          ].map((option, i) => (
            <TouchableOpacity
              key={i}
              style={[
                styles.optionItem,
                { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
              ]}
            >
              <View style={styles.optionContent}>
                <Ionicons name={option.icon as any} size={20} color="#0084ff" style={{ marginRight: 12 }} />
                <Text style={[styles.optionLabel, { color: isDark ? '#fff' : '#000' }]}>
                  {option.label}
                </Text>
              </View>
              {option.badge && (
                <Text style={[styles.optionBadge, { color: isDark ? '#999' : '#666' }]}>
                  {option.badge}
                </Text>
              )}
              <Ionicons name="chevron-forward" size={18} color={isDark ? '#666' : '#ccc'} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Danger Zone */}
        <View style={styles.dangerZone}>
          <TouchableOpacity style={styles.dangerButton}>
            <Ionicons name="trash" size={20} color="#ff4757" style={{ marginRight: 12 }} />
            <Text style={styles.dangerText}>Xóa cuộc hội thoại</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.dangerButton}>
            <Ionicons name="ban" size={20} color="#ff4757" style={{ marginRight: 12 }} />
            <Text style={styles.dangerText}>Chặn người dùng</Text>
          </TouchableOpacity>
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
  profileSection: { alignItems: 'center', paddingVertical: 24 },
  profileImage: { width: 80, height: 80, borderRadius: 40, marginBottom: 12 },
  profileName: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  profileStatus: { fontSize: 13 },
  optionsSection: { paddingVertical: 12, paddingHorizontal: 12 },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  optionContent: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  optionLabel: { fontSize: 15, fontWeight: '500' },
  optionBadge: { fontSize: 13, marginRight: 8 },
  dangerZone: { paddingHorizontal: 12, paddingVertical: 12, marginTop: 12 },
  dangerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 8,
    backgroundColor: '#ffe6e6',
  },
  dangerText: { fontSize: 15, fontWeight: '500', color: '#ff4757' },
});
