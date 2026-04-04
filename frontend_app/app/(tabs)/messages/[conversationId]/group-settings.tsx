import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    useColorScheme,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function GroupSettingsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [highlightAdminMessages, setHighlightAdminMessages] = useState(true);
  const [showRecentMessagesForNewMembers, setShowRecentMessagesForNewMembers] = useState(true);

  const bgColor = isDark ? '#000' : '#f4f5f7';
  const sectionBg = isDark ? '#1a1a1a' : '#fff';
  const textColor = isDark ? '#fff' : '#1f1f1f';
  const subTextColor = isDark ? '#9aa0a6' : '#89939a';
  const borderColor = isDark ? '#333' : '#e8e8e8';

  const renderRow = (
    label: string,
    subLabel?: string,
    rightElement?: React.ReactNode,
    isDanger: boolean = false,
  ) => (
    <TouchableOpacity
      activeOpacity={0.75}
      style={[styles.row, { backgroundColor: sectionBg, borderBottomColor: borderColor }]}
      disabled={!rightElement}
    >
      <View style={styles.rowTextWrap}>
        <Text style={[styles.rowLabel, { color: isDanger ? '#f05f5f' : textColor }]}>{label}</Text>
        {subLabel ? <Text style={[styles.rowSubLabel, { color: subTextColor }]}>{subLabel}</Text> : null}
      </View>
      {rightElement}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBackButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Cài đặt nhóm</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.sectionTitleWrap}>
          <Text style={styles.sectionTitle}>Thiết lập tin nhắn</Text>
        </View>
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderRow(
            'Làm nổi tin nhắn từ trưởng và phó nhóm',
            undefined,
            <Switch value={highlightAdminMessages} onValueChange={setHighlightAdminMessages} />,
          )}
          {renderRow(
            'Thành viên mới xem được tin gửi gần đây',
            undefined,
            <Switch value={showRecentMessagesForNewMembers} onValueChange={setShowRecentMessagesForNewMembers} />,
          )}
        </View>

        <View style={styles.sectionTitleWrap}>
          <Text style={styles.sectionTitle}>Thành viên</Text>
        </View>
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderRow('Quản lý thành viên')}
          {renderRow('Duyệt thành viên', 'Đã tắt')}
        </View>

        <View style={styles.sectionTitleWrap}>
          <Text style={styles.sectionTitle}>Quyền của thành viên</Text>
        </View>
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderRow('Quyền sửa thông tin nhóm', 'Tất cả mọi người')}
          {renderRow('Quyền tạo ghi chú, nhắc hẹn', 'Tất cả mọi người')}
          {renderRow('Quyền tạo bình chọn', 'Tất cả mọi người')}
          {renderRow('Quyền ghim tin nhắn', 'Tất cả mọi người')}
          {renderRow('Quyền gửi tin nhắn', 'Tất cả mọi người')}
        </View>

        <View style={[styles.sectionBlock, { backgroundColor: sectionBg, marginTop: 8, marginBottom: 40 }]}>
          {renderRow('Giải tán nhóm', undefined, undefined, true)}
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
    backgroundColor: '#0a98f4',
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
  sectionTitleWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  sectionTitle: {
    fontSize: 37 / 3,
    fontWeight: '700',
    color: '#2f84b7',
  },
  sectionBlock: {
    paddingVertical: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowTextWrap: {
    flex: 1,
    paddingRight: 12,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '500',
  },
  rowSubLabel: {
    fontSize: 13,
    marginTop: 4,
  },
});
