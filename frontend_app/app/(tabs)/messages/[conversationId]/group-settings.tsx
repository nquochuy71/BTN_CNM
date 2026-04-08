import { conversationService } from '@/src/services/conversationService';
import { chatSocket } from '@/src/socket/chat.socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    useColorScheme,
    View,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function GroupSettingsScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams<any>();
  const { user } = useAuthStore();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [loading, setLoading] = useState(true);
  const [conversation, setConversation] = useState<any>(null);
  const [highlightAdminMessages, setHighlightAdminMessages] = useState(true);
  const [showRecentMessagesForNewMembers, setShowRecentMessagesForNewMembers] = useState(true);
  const [approvalEnabled, setApprovalEnabled] = useState(false);
  const approvalRequestSeqRef = useRef(0);

  const currentUserId = String(user?._id || '');
  const creatorId = String(conversation?.creator?._id || conversation?.creator || '');
  const me = conversation?.participants?.find(
    (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
  );
  const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);
  const isDeputy = Boolean(me?.isAdmin) && !isCreator;
  const canManageApproval = Boolean(conversation && (isCreator || isDeputy));
  const requireApproval = Boolean(conversation?.settings?.requireApproval);
  const joinRequestCount = Array.isArray(conversation?.joinRequests) ? conversation.joinRequests.length : 0;

  useEffect(() => {
    setApprovalEnabled(requireApproval);
  }, [requireApproval, conversation?._id]);

  const fetchConversation = async () => {
    if (!conversationId) return;

    try {
      setLoading(true);
      const res = await conversationService.getById(String(conversationId));
      const actual = res?.data ? res.data : res;
      setConversation(actual || null);
    } catch (error: any) {
      appAlert('Lỗi', error?.message || 'Không thể tải cài đặt nhóm.');
      setConversation(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversation();
  }, [conversationId]);

  const handleToggleRequireApproval = (nextValue: boolean) => {
    if (!conversationId) return;

    if (!canManageApproval) {
      appAlert('Không có quyền', 'Chỉ trưởng nhóm hoặc phó nhóm mới có thể đổi cài đặt duyệt thành viên.');
      return;
    }

    const previousValue = approvalEnabled;
    setApprovalEnabled(nextValue);

    const requestSeq = ++approvalRequestSeqRef.current;
    chatSocket.updateGroupSettings(String(conversationId), { requireApproval: nextValue }, (res: any) => {
      if (requestSeq !== approvalRequestSeqRef.current) {
        return;
      }

      if (!res || res.success === false) {
        setApprovalEnabled(previousValue);
        appAlert('Lỗi', res?.error || 'Cập nhật cài đặt thất bại.');
        return;
      }

      setConversation((prev: any) => ({
        ...(prev || {}),
        ...(res?.conversation || {}),
        settings: {
          ...(prev?.settings || {}),
          ...(res?.conversation?.settings || {}),
          requireApproval: nextValue,
        },
      }));

      setApprovalEnabled(nextValue);
    });
  };

  const openMemberRequests = () => {
    if (!conversationId) return;

    if (!approvalEnabled) {
      appAlert('Duyệt thành viên', 'Nhóm đang tắt duyệt thành viên, không có danh sách chờ duyệt.');
      return;
    }

    if (!canManageApproval) {
      appAlert('Không có quyền', 'Chỉ trưởng nhóm hoặc phó nhóm mới có thể duyệt thành viên.');
      return;
    }

    router.push(`/(tabs)/messages/${conversationId}/member-requests` as any);
  };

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
    onPress?: () => void,
  ) => (
    <TouchableOpacity
      activeOpacity={0.75}
      style={[styles.row, { backgroundColor: sectionBg, borderBottomColor: borderColor }]}
      disabled={!rightElement && !onPress}
      onPress={onPress}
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
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color="#0084ff" />
          </View>
        ) : (
          <>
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
              {canManageApproval
                ? renderRow(
                    'Duyệt thành viên trước khi vào nhóm',
                    undefined,
                    <Switch
                      value={approvalEnabled}
                      onValueChange={handleToggleRequireApproval}
                      disabled={!canManageApproval}
                    />,
                  )
                : null}
            </View>

            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionTitle}>Thành viên</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              {renderRow('Quản lý thành viên')}
              {canManageApproval
                ? renderRow(
                    'Duyệt thành viên',
                    approvalEnabled ? `Đang bật${joinRequestCount > 0 ? ` (${joinRequestCount} chờ duyệt)` : ''}` : 'Đã tắt',
                    undefined,
                    false,
                    openMemberRequests
                  )
                : null}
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
          </>
        )}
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
  loadingWrap: {
    paddingTop: 48,
    alignItems: 'center',
    justifyContent: 'center',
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
