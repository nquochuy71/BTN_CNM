import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SearchHeader } from '@/src/components/common/SearchHeader';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';
import { useAuthStore } from '../../../src/store/useAuthStore';

export default function ProfileScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { logout } = useAuthStore();
  const [searchText, setSearchText] = useState('');

  const handleLogout = () => {
    logout();
    router.replace('/(auth)/login');
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      <SearchHeader
        searchText={searchText}
        setSearchText={setSearchText}
        rightAction={
          <TouchableOpacity onPress={() => router.push('/(tabs)/profile/settings')}>
            <Ionicons name="settings-outline" size={24} color="#fff" />
          </TouchableOpacity>
        }
      />
      <ScrollView contentContainerStyle={styles.content}>
        {/* Profile Header */}
        <View
          style={[
            styles.profileHeader,
            { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
          ]}
        >
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1495462310493-b6fef2ff216f?w=400&h=200&fit=crop' }}
            style={styles.coverPhoto}
          />
          <View style={styles.profileInfoContainer}>
            <Image
              source={{ uri: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User' }}
              style={styles.profileImage}
            />
            <View style={styles.profileInfo}>
              <Text style={[styles.profileName, { color: isDark ? '#fff' : '#000' }]}>
                Tên của bạn
              </Text>
              <Text style={[styles.profileStatus, { color: isDark ? '#999' : '#666' }]}>
                Đang hoạt động
              </Text>
            </View>
          </View>
        </View>

        {/* Stats */}
        <View
          style={[
            styles.statsContainer,
            { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
          ]}
        >
          {[
            { label: 'Bạn bè', value: '256' },
            { label: 'Bài viết', value: '48' },
            { label: 'Ảnh', value: '123' },
          ].map((stat, i) => (
            <View key={i} style={styles.statItem}>
              <Text style={[styles.statValue, { color: '#0084ff' }]}>{stat.value}</Text>
              <Text style={[styles.statLabel, { color: isDark ? '#999' : '#666' }]}>
                {stat.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => router.push('/(tabs)/profile/edit')}
          >
            <Ionicons name="pencil" size={18} color="#fff" />
            <Text style={styles.buttonText}>Chỉnh sửa</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryButton, { backgroundColor: isDark ? '#333' : '#e5e5e5' }]}
            onPress={() => router.push('/(tabs)/notifications')}
          >
            <Ionicons name="notifications" size={18} color={isDark ? '#999' : '#666'} />
            <Text style={[styles.buttonText, { color: isDark ? '#999' : '#666' }]}>
              Thông báo
            </Text>
          </TouchableOpacity>
        </View>

        {/* Menu Items */}
        <View
          style={[
            styles.menuSection,
            { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
          ]}
        >
          {[
            { icon: 'bookmark', label: 'Đã lưu' },
            { icon: 'image', label: 'Ảnh của tôi' },
            { icon: 'heart', label: 'Yêu thích' },
            { icon: 'settings', label: 'Cài đặt', action: 'settings' },
            { icon: 'lock-closed', label: 'Quyền riêng tư', action: 'privacy' },
            { icon: 'help-circle', label: 'Trợ giúp' },
          ].map((item, index) => (
            <TouchableOpacity
              key={index}
              style={[
                styles.menuItem,
                {
                  borderBottomColor: isDark ? '#333' : '#f0f0f0',
                  borderBottomWidth: index < 5 ? 1 : 0,
                },
              ]}
              onPress={() => {
                if (item.action === 'settings') {
                  router.push('/(tabs)/profile/settings');
                } else if (item.action === 'privacy') {
                  router.push('/(tabs)/profile/privacy');
                }
              }}
            >
              <Ionicons name={item.icon as any} size={20} color="#0084ff" style={{ marginRight: 12 }} />
              <Text style={[styles.menuLabel, { color: isDark ? '#fff' : '#000' }]}>
                {item.label}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={isDark ? '#666' : '#ccc'} style={{ marginLeft: 'auto' }} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Logout Button */}
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <Ionicons name="log-out" size={20} color="#ff4757" />
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingVertical: 12 },
  profileHeader: { paddingBottom: 12 },
  coverPhoto: { width: '100%', height: 150 },
  profileInfoContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    marginTop: -40,
    marginBottom: 12,
  },
  profileImage: { width: 80, height: 80, borderRadius: 40, borderWidth: 3, borderColor: '#fff', marginRight: 12 },
  profileInfo: { flex: 1, marginBottom: 8 },
  profileName: { fontSize: 18, fontWeight: '700', marginBottom: 2 },
  profileStatus: { fontSize: 12 },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 16,
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: 8,
  },
  statItem: { alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  statLabel: { fontSize: 12 },
  actionButtons: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    marginBottom: 12,
    gap: 8,
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0084ff',
    paddingVertical: 10,
    borderRadius: 6,
    gap: 6,
  },
  secondaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 6,
    gap: 6,
  },
  buttonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  menuSection: { marginHorizontal: 12, marginBottom: 12, borderRadius: 8, overflow: 'hidden' },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  menuLabel: { fontSize: 14, fontWeight: '500' },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 12,
    marginBottom: 24,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#ffe6e6',
  },
  logoutText: { color: '#ff4757', fontSize: 14, fontWeight: '600', marginLeft: 8 },
});
