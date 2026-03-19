import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  Switch,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function ChatInfoScreen() {
  const router = useRouter();
  const { conversationId, name, avatar } = useLocalSearchParams<any>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const defaultName = name || 'Quốc Huy';
  const defaultAvatar = avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=Huy';

  const [isPinned, setIsPinned] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [isCallNotifEnabled, setIsCallNotifEnabled] = useState(true);

  // Colors
  const bgColor = isDark ? '#000' : '#f4f5f7';
  const sectionBg = isDark ? '#1a1a1a' : '#fff';
  const textColor = isDark ? '#fff' : '#000';
  const subTextColor = isDark ? '#aaa' : '#888';
  const separatorColor = isDark ? '#333' : '#e5e5e5';

  const renderOption = (
    icon: string, 
    label: string, 
    onPress?: () => void, 
    isDanger: boolean = false, 
    rightElement?: React.ReactNode,
    subLabel?: string
  ) => (
    <TouchableOpacity 
      style={[styles.optionItem, { backgroundColor: sectionBg, borderBottomColor: separatorColor }]} 
      onPress={onPress}
      disabled={!onPress && !rightElement}
      activeOpacity={0.7}
    >
      <Ionicons name={icon as any} size={24} color={isDanger ? '#ff3b30' : (isDark ? '#aaa' : '#666')} style={styles.optionIcon} />
      <View style={styles.optionTextContainer}>
        <Text style={[styles.optionLabel, { color: isDanger ? '#ff3b30' : textColor }]}>{label}</Text>
        {subLabel && <Text style={[styles.optionSubLabel, { color: subTextColor }]}>{subLabel}</Text>}
      </View>
      {rightElement ? rightElement : (
        !isDanger && <Ionicons name="chevron-forward" size={20} color={subTextColor} />
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: '#0084ff' }]}>
        <TouchableOpacity style={styles.headerBackButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tùy chọn</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Profile Section */}
        <View style={[styles.profileSection, { backgroundColor: sectionBg }]}>
          <Image source={{ uri: defaultAvatar }} style={styles.profileImage} />
          <Text style={[styles.profileName, { color: textColor }]}>{defaultName}</Text>
          
          {/* Quick Actions */}
          <View style={styles.quickActionsContainer}>
            <TouchableOpacity style={styles.quickActionItem}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="search-outline" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Tìm{'\n'}tin nhắn</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.quickActionItem}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="person-outline" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Trang{'\n'}cá nhân</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.quickActionItem}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="color-palette-outline" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Đổi{'\n'}hình nền</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.quickActionItem}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="notifications-outline" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Tắt{'\n'}thông báo</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 1: Naming & Diary */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderOption('pencil-outline', 'Đổi tên gợi nhớ', () => {})}
          {renderOption('time-outline', 'Nhật ký chung', () => {})}
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 2: Media & Files */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          <TouchableOpacity style={[styles.optionItem, { borderBottomWidth: 0, justifyContent: 'space-between' }]} onPress={() => {}}>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <Ionicons name="image-outline" size={24} color={isDark ? '#aaa' : '#666'} style={styles.optionIcon} />
              <Text style={[styles.optionLabel, { color: textColor }]}>Ảnh, file, link</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={subTextColor} />
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mediaPreviewContainer}>
            {[1, 2, 3, 4].map((item) => (
              <View key={item} style={[styles.mediaPlaceholder, { backgroundColor: isDark ? '#333' : '#e0e0e0' }]}>
                <Ionicons name="image" size={24} color={isDark ? '#666' : '#aaa'} />
              </View>
            ))}
            <TouchableOpacity style={[styles.mediaMoreButton, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
              <Ionicons name="arrow-forward" size={24} color="#0084ff" />
            </TouchableOpacity>
          </ScrollView>
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 3: Groups */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderOption('people-outline', `Tạo nhóm với ${defaultName}`, () => {})}
          {renderOption('person-add-outline', `Thêm ${defaultName} vào nhóm`, () => {})}
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 4: Settings & Preferences */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderOption('albums-outline', 'Mục hiển thị', () => {}, false, undefined, 'Ưu tiên')}
          {renderOption('pin-outline', 'Ghim trò chuyện', undefined, false, 
            <Switch value={isPinned} onValueChange={setIsPinned} />
          )}
          {renderOption('eye-off-outline', 'Ẩn trò chuyện', undefined, false, 
            <Switch value={isHidden} onValueChange={setIsHidden} />
          )}
          {renderOption('call-outline', 'Báo cuộc gọi đến', undefined, false, 
            <Switch value={isCallNotifEnabled} onValueChange={setIsCallNotifEnabled} />
          )}
          {renderOption('settings-outline', 'Cài đặt cá nhân', () => {})}
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 5: Danger Zone */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg, marginBottom: 40 }]}>
          {renderOption('warning-outline', 'Báo xấu', () => {})}
          {renderOption('ban-outline', 'Quản lý chặn', () => {})}
          {renderOption('pie-chart-outline', 'Dung lượng trò chuyện', () => {})}
          {renderOption('trash-outline', 'Xóa lịch sử trò chuyện', () => {}, true)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  headerBackButton: {
    padding: 8,
    width: 44,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  profileSection: {
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 20,
  },
  profileImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
    marginBottom: 12,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 20,
  },
  quickActionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    width: '100%',
    paddingHorizontal: 20,
  },
  quickActionItem: {
    alignItems: 'center',
    width: 70,
  },
  quickActionIconBg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickActionText: {
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
  },
  sectionSpacing: {
    height: 8,
  },
  sectionBlock: {
    paddingVertical: 0,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionIcon: {
    width: 38,
  },
  optionTextContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  optionLabel: {
    fontSize: 16,
  },
  optionSubLabel: {
    fontSize: 13,
    marginTop: 2,
  },
  mediaPreviewContainer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    flexDirection: 'row',
  },
  mediaPlaceholder: {
    width: 65,
    height: 65,
    borderRadius: 8,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaMoreButton: {
    width: 65,
    height: 65,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
