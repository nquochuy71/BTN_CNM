import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView, Platform, useColorScheme } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../../../src/store/useAuthStore';
import { SearchHeader } from '@/src/components/common/SearchHeader';

// Settings Menu Items
const MENUS = [
  {
    group: 1,
    items: [
      { id: 'zCloud', icon: 'cloud-outline', iconColor: '#0084ff', title: 'zCloud', subtitle: 'Không gian lưu trữ dữ liệu trên đám mây', hasChevron: true },
      { id: 'zStyle', icon: 'color-wand-outline', iconColor: '#0084ff', title: 'zStyle – Nổi bật trên Zalo', subtitle: 'Hình nền và nhạc cho cuộc gọi Zalo', hasChevron: true },
    ]
  },
  {
    group: 2,
    items: [
      { id: 'myDocs', icon: 'folder-outline', iconColor: '#0084ff', title: 'My Documents', subtitle: 'Lưu trữ các tin nhắn quan trọng', hasChevron: true },
      { id: 'data', icon: 'pie-chart-outline', iconColor: '#0084ff', title: 'Dữ liệu trên máy', subtitle: 'Quản lý dữ liệu Zalo của bạn', hasChevron: true },
      { id: 'qr', icon: 'qr-code-outline', iconColor: '#0084ff', title: 'Ví QR', subtitle: 'Lưu trữ và xuất trình các mã QR quan trọng', hasChevron: true },
    ]
  },
  {
    group: 3,
    items: [
      { id: 'security', icon: 'shield-checkmark-outline', iconColor: '#0084ff', title: 'Tài khoản và bảo mật', subtitle: undefined, hasChevron: true },
      { id: 'privacy', icon: 'lock-closed-outline', iconColor: '#0084ff', title: 'Quyền riêng tư', subtitle: undefined, hasChevron: true },
    ]
  }
];

export default function ProfileScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();
  const { logout, user } = useAuthStore();

  const handleLogout = () => {
    logout();
    router.replace('/(auth)/login');
  };

  const handleViewProfile = () => {
    // Navigate to current user's profile timeline
    router.push(`/(tabs)/user/${user?._id || 'me'}`);
  };

  const [searchText, setSearchText] = React.useState('');

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#f4f5f7' }]}>
      {/* Header */}
      <SearchHeader
        searchText={searchText}
        setSearchText={setSearchText}
        rightAction={
          <TouchableOpacity style={styles.settingsIcon} onPress={() => router.push('/(tabs)/profile/settings')}>
            <Ionicons name="settings-outline" size={24} color="#fff" />
          </TouchableOpacity>
        }
      />

      <ScrollView contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {/* User Info Section */}
        <TouchableOpacity 
          style={[styles.userInfoCard, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]} 
          activeOpacity={0.7}
          onPress={handleViewProfile}
        >
          <View style={styles.avatarContainer}>
            <Image 
              source={{ uri: (user as any)?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&fit=crop' }} 
              style={styles.avatar} 
            />
          </View>
          <View style={styles.userInfoText}>
            <Text style={[styles.userName, { color: isDark ? '#fff' : '#000' }]}>{user?.fullname || 'Đăng Khoa'}</Text>
            <Text style={[styles.userSub, { color: isDark ? '#aaa' : '#666' }]}>Xem trang cá nhân</Text>
          </View>
        </TouchableOpacity>

        {/* Settings Lists */}
        {MENUS.map((group, groupIdx) => (
          <View key={group.group} style={styles.groupContainer}>
            <View style={[styles.menuBlock, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
              {group.items.map((item, index) => (
                <TouchableOpacity key={item.id} style={styles.menuItem}>
                  <View style={styles.menuIconContainer}>
                    <Ionicons name={item.icon as any} size={24} color={item.iconColor} />
                  </View>
                  <View style={[styles.menuTextContainer, index < group.items.length - 1 && { borderBottomColor: isDark ? '#333' : '#f0f0f0', borderBottomWidth: 1 }]}>
                    <View style={styles.menuTitleBox}>
                      <Text style={[styles.menuTitle, { color: isDark ? '#fff' : '#000' }]}>{item.title}</Text>
                      {item.subtitle && <Text style={[styles.menuSubtitle, { color: isDark ? '#aaa' : '#777' }]}>{item.subtitle}</Text>}
                    </View>
                    {item.hasChevron && <Ionicons name="chevron-forward" size={20} color={isDark ? '#666' : '#ccc'} />}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}

        {/* Logout Button */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginRight: 16,
  },
  searchText: {
    color: '#fff',
    fontSize: 15,
    marginLeft: 8,
  },
  settingsIcon: {
    padding: 4,
  },
  contentContainer: {
    flexGrow: 1,
  },
  userInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    marginBottom: 8,
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 12,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  userInfoText: {
    flex: 1,
    justifyContent: 'center',
  },
  userName: {
    fontSize: 18,
    fontWeight: '500',
    marginBottom: 4,
  },
  userSub: {
    fontSize: 14,
  },
  groupContainer: {
    marginBottom: 8,
  },
  menuBlock: {
    paddingLeft: 16,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuIconContainer: {
    marginRight: 16,
    width: 24,
    alignItems: 'center',
  },
  menuTextContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingRight: 16,
  },
  menuTitleBox: {
    flex: 1,
    justifyContent: 'center',
  },
  menuTitle: {
    fontSize: 16,
  },
  menuSubtitle: {
    fontSize: 13,
    marginTop: 4,
  },
  logoutButton: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingVertical: 14,
    backgroundColor: '#fff',
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ffd6d6',
  },
  logoutText: {
    color: '#ff4d4f',
    fontSize: 16,
    fontWeight: '500',
  },
});
