import React, { useState } from 'react';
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

interface PrivacySetting {
  label: string;
  value: 'everyone' | 'friends' | 'private';
}

export default function PrivacyScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [profileVisibility, setProfileVisibility] = useState<PrivacySetting['value']>('friends');
  const [postVisibility, setPostVisibility] = useState<PrivacySetting['value']>('friends');
  const [onlineStatus, setOnlineStatus] = useState(true);
  const [readReceipts, setReadReceipts] = useState(true);

  const PrivacyOption = ({
    icon,
    title,
    value,
    currentValue,
    onSelect,
  }: {
    icon: string;
    title: string;
    value: PrivacySetting['value'];
    currentValue: PrivacySetting['value'];
    onSelect: (value: PrivacySetting['value']) => void;
  }) => (
    <TouchableOpacity
      style={[
        styles.privacyOption,
        { backgroundColor: isDark ? '#333' : '#f5f5f5' },
        currentValue === value && { backgroundColor: '#0084ff20' },
      ]}
      onPress={() => onSelect(value)}
    >
      <Ionicons
        name={currentValue === value ? 'radio-button-on' : 'radio-button-off'}
        size={20}
        color={currentValue === value ? '#0084ff' : isDark ? '#666' : '#ccc'}
      />
      <Text style={[styles.privacyLabel, { color: isDark ? '#fff' : '#000' }]}>
        {title}
      </Text>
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
          Quyền riêng tư
        </Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Profile Visibility */}
        <View
          style={[
            styles.section,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>
            Ai có thể xem trang của bạn?
          </Text>
          <PrivacyOption
            icon="globe"
            title="Công khai - Ai cũng có thể xem"
            value="everyone"
            currentValue={profileVisibility}
            onSelect={setProfileVisibility}
          />
          <PrivacyOption
            icon="people"
            title="Bạn bè - Chỉ bạn bè có thể xem"
            value="friends"
            currentValue={profileVisibility}
            onSelect={setProfileVisibility}
          />
          <PrivacyOption
            icon="lock-closed"
            title="Riêng tư - Chỉ bạn có thể xem"
            value="private"
            currentValue={profileVisibility}
            onSelect={setProfileVisibility}
          />
        </View>

        {/* Post Visibility */}
        <View
          style={[
            styles.section,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>
            Ai có thể xem bài viết của bạn?
          </Text>
          <PrivacyOption
            icon="globe"
            title="Công khai"
            value="everyone"
            currentValue={postVisibility}
            onSelect={setPostVisibility}
          />
          <PrivacyOption
            icon="people"
            title="Bạn bè"
            value="friends"
            currentValue={postVisibility}
            onSelect={setPostVisibility}
          />
          <PrivacyOption
            icon="lock-closed"
            title="Riêng tư"
            value="private"
            currentValue={postVisibility}
            onSelect={setPostVisibility}
          />
        </View>

        {/* Online Status */}
        <View
          style={[
            styles.section,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          <View style={styles.toggleSetting}>
            <View>
              <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>
                Trạng thái hoạt động
              </Text>
              <Text style={[styles.settingDescription, { color: isDark ? '#999' : '#666' }]}>
                Hiển thị khi bạn đang hoạt động
              </Text>
            </View>
            <Switch value={onlineStatus} onValueChange={setOnlineStatus} />
          </View>
        </View>

        {/* Read Receipts */}
        <View
          style={[
            styles.section,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          <View style={styles.toggleSetting}>
            <View>
              <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>
                Xác nhận đã đọc
              </Text>
              <Text style={[styles.settingDescription, { color: isDark ? '#999' : '#666' }]}>
                Cho phép mọi người biết bạn đã đọc tin nhắn
              </Text>
            </View>
            <Switch value={readReceipts} onValueChange={setReadReceipts} />
          </View>
        </View>

        {/* Blocked Users */}
        <TouchableOpacity
          style={[
            styles.section,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          <View style={styles.blockedUsersItem}>
            <View>
              <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>
                Người dùng bị chặn
              </Text>
              <Text style={[styles.settingDescription, { color: isDark ? '#999' : '#666' }]}>
                Quản lý danh sách chặn của bạn
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={isDark ? '#666' : '#ccc'} />
          </View>
        </TouchableOpacity>

        {/* Two-Factor Auth */}
        <View
          style={[
            styles.section,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          <View style={styles.toggleSetting}>
            <View>
              <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>
                Xác thực hai yếu tố
              </Text>
              <Text style={[styles.settingDescription, { color: isDark ? '#999' : '#666' }]}>
                Bảo vệ tài khoản của bạn bằng xác thực hai yếu tố
              </Text>
            </View>
            <Switch value={false} />
          </View>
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
  section: { marginHorizontal: 12, marginBottom: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '600', marginBottom: 12 },
  settingDescription: { fontSize: 12, marginTop: 4 },
  privacyOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderRadius: 6,
  },
  privacyLabel: { fontSize: 14, marginLeft: 12 },
  toggleSetting: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  blockedUsersItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
