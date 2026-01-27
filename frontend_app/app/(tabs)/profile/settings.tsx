import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

interface Setting {
  icon: string;
  label: string;
  hasToggle?: boolean;
  isEnabled?: boolean;
}

export default function SettingsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const settings: Setting[] = [
    { icon: 'notifications', label: 'Thông báo', hasToggle: true, isEnabled: true },
    { icon: 'volume-high', label: 'Âm thanh', hasToggle: true, isEnabled: true },
    { icon: 'moon', label: 'Chế độ tối', hasToggle: true, isEnabled: isDark },
    { icon: 'lock-closed', label: 'Bảo mật', hasToggle: false },
  ];

  const renderSettingItem = (setting: Setting, index: number) => (
    <TouchableOpacity
      key={index}
      style={[
        styles.settingItem,
        {
          backgroundColor: isDark ? '#1a1a1a' : '#fff',
          borderBottomColor: isDark ? '#333' : '#f0f0f0',
          borderBottomWidth: index < settings.length - 1 ? 1 : 0,
        },
      ]}
    >
      <View style={styles.settingContent}>
        <Ionicons name={setting.icon as any} size={20} color="#0084ff" style={{ marginRight: 12 }} />
        <Text style={[styles.settingLabel, { color: isDark ? '#fff' : '#000' }]}>
          {setting.label}
        </Text>
      </View>
      {setting.hasToggle ? (
        <Switch value={setting.isEnabled} />
      ) : (
        <Ionicons name="chevron-forward" size={18} color={isDark ? '#666' : '#ccc'} />
      )}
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
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
          Cài đặt
        </Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* General Settings */}
        <Text style={[styles.sectionTitle, { color: isDark ? '#999' : '#666' }]}>
          CÀI ĐẶT CHUNG
        </Text>
        <View
          style={[
            styles.settingsGroup,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          {settings.map((setting, index) => renderSettingItem(setting, index))}
        </View>

        {/* Privacy Settings */}
        <Text style={[styles.sectionTitle, { color: isDark ? '#999' : '#666' }]}>
          QUYỀN RIÊNG TƯ
        </Text>
        <View
          style={[
            styles.settingsGroup,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          {[
            { icon: 'eye', label: 'Ai có thể xem trang của bạn' },
            { icon: 'mail', label: 'Ai có thể gửi lời mời kết bạn' },
            { icon: 'chatbubble', label: 'Ai có thể nhắn tin cho bạn' },
          ].map((item, index) => (
            <TouchableOpacity
              key={index}
              style={[
                styles.settingItem,
                {
                  backgroundColor: isDark ? '#1a1a1a' : '#fff',
                  borderBottomColor: isDark ? '#333' : '#f0f0f0',
                  borderBottomWidth: index < 2 ? 1 : 0,
                },
              ]}
            >
              <View style={styles.settingContent}>
                <Ionicons name={item.icon as any} size={20} color="#0084ff" style={{ marginRight: 12 }} />
                <Text style={[styles.settingLabel, { color: isDark ? '#fff' : '#000' }]}>
                  {item.label}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={isDark ? '#666' : '#ccc'} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Account Settings */}
        <Text style={[styles.sectionTitle, { color: isDark ? '#999' : '#666' }]}>
          TÀI KHOẢN
        </Text>
        <View
          style={[
            styles.settingsGroup,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          {[
            { icon: 'log-out', label: 'Đăng xuất', color: '#ff4757' },
            { icon: 'trash', label: 'Xóa tài khoản', color: '#ff4757' },
          ].map((item, index) => (
            <TouchableOpacity
              key={index}
              style={[
                styles.settingItem,
                {
                  backgroundColor: isDark ? '#1a1a1a' : '#fff',
                  borderBottomColor: isDark ? '#333' : '#f0f0f0',
                  borderBottomWidth: index < 1 ? 1 : 0,
                },
              ]}
            >
              <View style={styles.settingContent}>
                <Ionicons name={item.icon as any} size={20} color={item.color} style={{ marginRight: 12 }} />
                <Text style={[styles.settingLabel, { color: item.color }]}>
                  {item.label}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* App Info */}
        <View style={styles.appInfo}>
          <Text style={[styles.appVersion, { color: isDark ? '#999' : '#666' }]}>
            Phiên bản: 1.0.0
          </Text>
          <Text style={[styles.appInfo, { color: isDark ? '#666' : '#999', marginTop: 4 }]}>
            © 2024 Zalo Clone. Tất cả quyền được bảo lưu.
          </Text>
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
  content: { paddingVertical: 12 },
  sectionTitle: { fontSize: 13, fontWeight: '600', paddingHorizontal: 16, marginBottom: 8, marginTop: 12 },
  settingsGroup: { marginHorizontal: 12, marginBottom: 12, borderRadius: 8, overflow: 'hidden' },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  settingContent: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  settingLabel: { fontSize: 14, fontWeight: '500' },
  appInfo: { paddingHorizontal: 16, paddingVertical: 24, alignItems: 'center' },
  appVersion: { fontSize: 13 },
});
