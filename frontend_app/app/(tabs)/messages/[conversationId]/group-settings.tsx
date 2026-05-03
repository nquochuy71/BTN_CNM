import { conversationService } from '@/src/services/conversationService';
import { chatSocket } from '@/src/socket/chat.socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
  Image,
  Linking,
  Share,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

type GroupSettingsState = {
  onlyAdminCanChat: boolean;
  allowMembersToAdd: boolean;
  allowMembersToChangeName: boolean;
  allowMembersToPin: boolean;
  allowMembersToCreateNote: boolean;
  allowMembersToCreatePoll: boolean;
  requireApproval: boolean;
  markAdminMessages: boolean;
  allowNewMembersToReadHistory: boolean;
};

type GroupSettingKey = keyof GroupSettingsState;

const DEFAULT_GROUP_SETTINGS: GroupSettingsState = {
  onlyAdminCanChat: false,
  allowMembersToAdd: true,
  allowMembersToChangeName: true,
  allowMembersToPin: true,
  allowMembersToCreateNote: true,
  allowMembersToCreatePoll: true,
  requireApproval: false,
  markAdminMessages: false,
  allowNewMembersToReadHistory: true,
};

const MEMBER_PERMISSION_ROWS: Array<{ key: GroupSettingKey; label: string; subLabel: string }> = [
  {
    key: 'allowMembersToChangeName',
    label: 'Thay đổi tên & ảnh đại diện của nhóm',
    subLabel: 'Khi tắt, chỉ trưởng/phó nhóm mới chỉnh sửa tên hoặc ảnh nhóm.',
  },
  {
    key: 'allowMembersToPin',
    label: 'Ghim tin nhắn, ghi chú, bình chọn',
    subLabel: 'Khi tắt, chỉ trưởng/phó nhóm mới ghim hoặc bỏ ghim.',
  },
  {
    key: 'allowMembersToCreateNote',
    label: 'Tạo mới ghi chú, nhắc hẹn',
    subLabel: 'Khi tắt, chỉ trưởng/phó nhóm mới tạo ghi chú.',
  },
  {
    key: 'allowMembersToCreatePoll',
    label: 'Tạo mới bình chọn',
    subLabel: 'Khi tắt, chỉ trưởng/phó nhóm mới tạo bình chọn.',
  },
  {
    key: 'onlyAdminCanChat',
    label: 'Chỉ quản trị viên được nhắn tin',
    subLabel: 'Khi bật, thành viên thường không gửi được tin nhắn trong nhóm.',
  },
];

const OTHER_SETTINGS_ROWS: Array<{ key: GroupSettingKey; label: string; subLabel: string }> = [
  {
    key: 'requireApproval',
    label: 'Chế độ phê duyệt thành viên mới',
    subLabel: 'Thành viên mới cần được duyệt trước khi tham gia nhóm.',
  },
  {
    key: 'markAdminMessages',
    label: 'Đánh dấu tin nhắn từ trưởng/phó nhóm',
    subLabel: 'Tin nhắn từ trưởng/phó nhóm sẽ được đánh dấu nổi bật.',
  },
  {
    key: 'allowNewMembersToReadHistory',
    label: 'Cho phép thành viên mới đọc tin nhắn gần nhất',
    subLabel: 'Khi tắt, thành viên mới chỉ thấy tin nhắn từ lúc tham gia.',
  },
  {
    key: 'allowMembersToAdd',
    label: 'Cho phép thành viên thêm người mới',
    subLabel: 'Khi tắt, chỉ trưởng/phó nhóm mới có thể thêm thành viên.',
  },
];

function extractSettings(rawConversation: any): GroupSettingsState {
  const source = rawConversation?.settings || {};
  return {
    onlyAdminCanChat: Boolean(source.onlyAdminCanChat),
    allowMembersToAdd: source.allowMembersToAdd !== false,
    allowMembersToChangeName: source.allowMembersToChangeName !== false,
    allowMembersToPin: source.allowMembersToPin !== false,
    allowMembersToCreateNote: source.allowMembersToCreateNote !== false,
    allowMembersToCreatePoll: source.allowMembersToCreatePoll !== false,
    requireApproval: Boolean(source.requireApproval),
    markAdminMessages: Boolean(source.markAdminMessages),
    allowNewMembersToReadHistory: source.allowNewMembersToReadHistory !== false,
  };
}

export default function GroupSettingsScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams<any>();
  const { user } = useAuthStore();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [loading, setLoading] = useState(true);
  const [conversation, setConversation] = useState<any>(null);
  const [settings, setSettings] = useState<GroupSettingsState>(DEFAULT_GROUP_SETTINGS);
  const [pendingByKey, setPendingByKey] = useState<Partial<Record<GroupSettingKey, boolean>>>({});

  const currentUserId = String(user?._id || '');
  const creatorId = String(conversation?.creator?._id || conversation?.creator || '');
  const me = conversation?.participants?.find(
    (participant: any) => String(participant?.user?._id || participant?.user || '') === currentUserId
  );

  const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);
  const isDeputy = Boolean(me?.isAdmin) && !isCreator;
  const canManageSettings = Boolean(isCreator || isDeputy);
  const canManageRequests = canManageSettings;
  const canManageMembers = canManageSettings || settings.allowMembersToAdd;

  const roleLabel = useMemo(() => {
    if (isCreator) return 'Trưởng nhóm';
    if (isDeputy) return 'Phó nhóm';
    return 'Thành viên';
  }, [isCreator, isDeputy]);

  const joinRequestCount = Array.isArray(conversation?.joinRequests) ? conversation.joinRequests.length : 0;

  const fetchConversation = async () => {
    if (!conversationId) return;

    try {
      setLoading(true);
      const res = await conversationService.getById(String(conversationId));
      const actual = res?.data ? res.data : res;
      setConversation(actual || null);
      setSettings(extractSettings(actual));
    } catch (error: any) {
      appAlert('Lỗi', error?.message || 'Không thể tải cài đặt nhóm.');
      setConversation(null);
      setSettings(DEFAULT_GROUP_SETTINGS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversation();
  }, [conversationId]);

  useEffect(() => {
    const handleSettingsUpdated = (data: any) => {
      const incomingConversation = data?.conversation;
      const incomingConversationId = String(incomingConversation?._id || data?.conversationId || '');

      if (!incomingConversationId || incomingConversationId !== String(conversationId || '')) {
        return;
      }

      if (incomingConversation) {
        setConversation(incomingConversation);
        setSettings(extractSettings(incomingConversation));
      } else if (data?.settings && typeof data.settings === 'object') {
        setSettings((prev) => ({ ...prev, ...data.settings }));
      }
    };

    chatSocket.onConversationSettingsUpdated(handleSettingsUpdated);
    return () => {
      chatSocket.offConversationSettingsUpdated(handleSettingsUpdated);
    };
  }, [conversationId]);

  useEffect(() => {
    const applyIncomingConversation = (incomingConversation: any) => {
      const incomingConversationId = String(incomingConversation?._id || '');
      if (!incomingConversationId || incomingConversationId !== String(conversationId || '')) {
        return;
      }

      setConversation(incomingConversation);
      setSettings(extractSettings(incomingConversation));
    };

    const handleJoinRequested = (data: any) => {
      const dataConversationId = String(data?.conversationId || '');
      if (!dataConversationId || dataConversationId !== String(conversationId || '')) {
        return;
      }

      setConversation((prev: any) => {
        if (!prev) return prev;

        const requestUserId = String(data?.user?._id || '');
        const currentRequests = Array.isArray(prev.joinRequests) ? prev.joinRequests : [];
        if (requestUserId && currentRequests.some((item: any) => String(item?.user?._id || item?.user || '') === requestUserId)) {
          return prev;
        }

        return {
          ...prev,
          joinRequests: [...currentRequests, {
            user: data?.user,
            description: data?.description || '',
            requestedAt: data?.requestedAt || new Date().toISOString(),
          }],
        };
      });
    };

    const handleJoinApproved = (data: any) => {
      if (data?.conversation) {
        applyIncomingConversation(data.conversation);
        return;
      }

      const requestUserId = String(data?.requestUserId || '');
      if (!requestUserId) return;

      setConversation((prev: any) => {
        if (!prev) return prev;
        const currentRequests = Array.isArray(prev.joinRequests) ? prev.joinRequests : [];
        return {
          ...prev,
          joinRequests: currentRequests.filter(
            (item: any) => String(item?.user?._id || item?.user || '') !== requestUserId
          ),
        };
      });
    };

    const handleJoinRejected = (data: any) => {
      const dataConversationId = String(data?.conversationId || '');
      if (!dataConversationId || dataConversationId !== String(conversationId || '')) {
        return;
      }

      const requestUserId = String(data?.requestUserId || '');
      if (!requestUserId) return;

      setConversation((prev: any) => {
        if (!prev) return prev;
        const currentRequests = Array.isArray(prev.joinRequests) ? prev.joinRequests : [];
        return {
          ...prev,
          joinRequests: currentRequests.filter(
            (item: any) => String(item?.user?._id || item?.user || '') !== requestUserId
          ),
        };
      });
    };

    chatSocket.onGroupJoinRequested(handleJoinRequested);
    chatSocket.onGroupJoinApproved(handleJoinApproved);
    chatSocket.onGroupJoinRejected(handleJoinRejected);

    return () => {
      chatSocket.offGroupJoinRequested(handleJoinRequested);
      chatSocket.offGroupJoinApproved(handleJoinApproved);
      chatSocket.offGroupJoinRejected(handleJoinRejected);
    };
  }, [conversationId]);

  const updatePending = (key: GroupSettingKey, value: boolean) => {
    setPendingByKey((prev) => ({ ...prev, [key]: value }));
  };

  const handleToggleSetting = (key: GroupSettingKey, nextValue: boolean) => {
    if (!conversationId) return;

    if (!canManageSettings) {
      appAlert('Không có quyền', 'Chỉ trưởng nhóm hoặc phó nhóm mới có thể thay đổi cài đặt này.');
      return;
    }

    const previousValue = settings[key];
    setSettings((prev) => ({ ...prev, [key]: nextValue }));
    updatePending(key, true);

    chatSocket.updateGroupSettings(String(conversationId), { [key]: nextValue }, (res: any) => {
      updatePending(key, false);

      if (!res || res.success === false) {
        setSettings((prev) => ({ ...prev, [key]: previousValue }));
        appAlert('Lỗi', res?.error || 'Cập nhật cài đặt thất bại.');
        return;
      }

      if (res?.conversation) {
        setConversation(res.conversation);
        setSettings(extractSettings(res.conversation));
      } else {
        setSettings((prev) => ({ ...prev, [key]: nextValue }));
      }
    });
  };

  const openMemberRequests = () => {
    if (!conversationId) return;

    if (!settings.requireApproval) {
      appAlert('Duyệt thành viên', 'Nhóm đang tắt duyệt thành viên, không có danh sách chờ duyệt.');
      return;
    }

    if (!canManageRequests) {
      appAlert('Không có quyền', 'Chỉ trưởng nhóm hoặc phó nhóm mới có thể duyệt thành viên.');
      return;
    }

    router.push(`/(tabs)/messages/${conversationId}/member-requests` as any);
  };

  const openManageMembers = () => {
    if (!conversationId) return;

    if (!canManageMembers) {
      appAlert('Không có quyền', 'Nhóm đang tắt quyền thêm thành viên cho thành viên thường.');
      return;
    }

    router.push(`/(tabs)/messages/${conversationId}/add-member` as any);
  };

  const bgColor = isDark ? '#000' : '#f4f5f7';
  const sectionBg = isDark ? '#1a1a1a' : '#fff';
  const textColor = isDark ? '#fff' : '#1f1f1f';
  const subTextColor = isDark ? '#9aa0a6' : '#89939a';
  const borderColor = isDark ? '#333' : '#e8e8e8';

  const renderToggleRow = (key: GroupSettingKey, label: string, subLabel: string) => {
    const isPending = Boolean(pendingByKey[key]);
    return (
      <View key={key} style={[styles.row, { backgroundColor: sectionBg, borderBottomColor: borderColor }]}>
        <View style={styles.rowTextWrap}>
          <Text style={[styles.rowLabel, { color: textColor }]}>{label}</Text>
          <Text style={[styles.rowSubLabel, { color: subTextColor }]}>{subLabel}</Text>
        </View>
        {isPending ? (
          <ActivityIndicator size="small" color="#0084ff" />
        ) : (
          <Switch
            value={settings[key]}
            onValueChange={(next) => handleToggleSetting(key, next)}
            disabled={!canManageSettings || isPending}
          />
        )}
      </View>
    );
  };

  const renderPressRow = (
    label: string,
    subLabel: string,
    onPress?: () => void,
    disabled: boolean = false,
    badgeCount?: number
  ) => (
    <TouchableOpacity
      activeOpacity={0.75}
      style={[styles.row, { backgroundColor: sectionBg, borderBottomColor: borderColor }]}
      onPress={onPress}
      disabled={disabled}
    >
      <View style={styles.rowTextWrap}>
        <Text style={[styles.rowLabel, { color: textColor }]}>{label}</Text>
        <Text style={[styles.rowSubLabel, { color: subTextColor }]}>{subLabel}</Text>
      </View>
      <View style={styles.rowRightWrap}>
        {badgeCount && badgeCount > 0 ? (
          <View style={styles.requestBadge}>
            <Text style={styles.requestBadgeText}>{badgeCount > 99 ? '99+' : badgeCount}</Text>
          </View>
        ) : null}
        <Ionicons name="chevron-forward" size={18} color={subTextColor} />
      </View>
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
              <Text style={styles.sectionTitle}>Vai trò của bạn</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              <View style={[styles.row, { backgroundColor: sectionBg, borderBottomColor: borderColor }]}>
                <View style={styles.rowTextWrap}>
                  <Text style={[styles.rowLabel, { color: textColor }]}>{roleLabel}</Text>
                  <Text style={[styles.rowSubLabel, { color: subTextColor }]}>
                    {canManageSettings
                      ? 'Có thể thay đổi tất cả cài đặt nhóm.'
                      : 'Chỉ có thể xem cài đặt, không thể thay đổi.'}
                  </Text>
                </View>
                <Ionicons
                  name={canManageSettings ? 'shield-checkmark-outline' : 'person-outline'}
                  size={18}
                  color={subTextColor}
                />
              </View>
            </View>

            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionTitle}>Cho phép các thành viên trong nhóm</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              {MEMBER_PERMISSION_ROWS.map((row) => renderToggleRow(row.key, row.label, row.subLabel))}
            </View>

            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionTitle}>Thiết lập khác</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              {OTHER_SETTINGS_ROWS.map((row) => renderToggleRow(row.key, row.label, row.subLabel))}
            </View>

            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionTitle}>Thành viên</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
              {renderPressRow(
                'Quản lý thành viên',
                canManageMembers
                  ? 'Mở màn hình thêm thành viên vào nhóm.'
                  : 'Nhóm đang tắt quyền thêm thành viên cho bạn.',
                openManageMembers
              )}
              {renderPressRow(
                'Duyệt thành viên',
                settings.requireApproval
                  ? `Đang bật${joinRequestCount > 0 ? ` (${joinRequestCount} chờ duyệt)` : ''}`
                  : 'Đang tắt',
                openMemberRequests,
                !settings.requireApproval,
                joinRequestCount
              )}
            </View>

            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionTitle}>Liên kết mời tham gia</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg, alignItems: 'center', paddingVertical: 16 }]}>
              <Image
                source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(`${process.env.EXPO_PUBLIC_WEB_URL || 'https://localhost:3000'}/join/${String(conversationId).slice(-8)}`)}` }}
                style={{ width: 160, height: 160, marginBottom: 12 }}
                resizeMode="contain"
              />
              <Text style={[styles.rowSubLabel, { color: subTextColor, textAlign: 'center', marginBottom: 8 }]}>
                Quét mã QR hoặc chia sẻ liên kết để mời mọi người tham gia nhóm
              </Text>
              <TouchableOpacity
                activeOpacity={0.75}
                style={[styles.qrCopyBtn]}
                onPress={async () => {
                  const url = `${process.env.EXPO_PUBLIC_WEB_URL || 'https://localhost:3000'}/join/${String(conversationId).slice(-8)}`;
                  try {
                    await Share.share({
                      message: `Tham gia nhóm: ${url}`,
                      url: url,
                    });
                  } catch {
                    appAlert('Lỗi', 'Không thể chia sẻ liên kết');
                  }
                }}
              >
                <Ionicons name="share-social-outline" size={16} color="#0084ff" />
                <Text style={styles.qrCopyBtnText}>Chia sẻ liên kết</Text>
              </TouchableOpacity>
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
    paddingTop: 12,
    paddingBottom: 6,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2f84b7',
    textTransform: 'uppercase',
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
  rowRightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  requestBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#f44336',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    marginRight: 8,
  },
  requestBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  qrCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#0084ff',
  },
  qrCopyBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0084ff',
  },
});
