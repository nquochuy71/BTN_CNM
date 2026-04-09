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
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

type GroupSettingsState = {
  onlyAdminCanChat: boolean;
  allowMembersToAdd: boolean;
  allowMembersToChangeName: boolean;
  allowMembersToPin: boolean;
  requireApproval: boolean;
};

type GroupSettingKey = keyof GroupSettingsState;

const DEFAULT_GROUP_SETTINGS: GroupSettingsState = {
  onlyAdminCanChat: false,
  allowMembersToAdd: true,
  allowMembersToChangeName: true,
  allowMembersToPin: true,
  requireApproval: false,
};

const SETTINGS_ROWS: Array<{ key: GroupSettingKey; label: string; subLabel: string }> = [
  {
    key: 'onlyAdminCanChat',
    label: 'Chỉ quản trị viên được nhắn tin',
    subLabel: 'Khi bật, thành viên thường không gửi được tin nhắn trong nhóm.',
  },
  {
    key: 'allowMembersToAdd',
    label: 'Cho phép thành viên thêm người',
    subLabel: 'Khi tắt, chỉ trưởng/phó nhóm mới có thể thêm thành viên.',
  },
  {
    key: 'allowMembersToChangeName',
    label: 'Cho phép đổi tên và ảnh nhóm',
    subLabel: 'Khi tắt, chỉ trưởng/phó nhóm mới chỉnh sửa tên hoặc ảnh nhóm.',
  },
  {
    key: 'allowMembersToPin',
    label: 'Cho phép ghim tin nhắn',
    subLabel: 'Khi tắt, chỉ trưởng/phó nhóm mới ghim hoặc bỏ ghim.',
  },
  {
    key: 'requireApproval',
    label: 'Duyệt thành viên trước khi vào nhóm',
    subLabel: 'Thành viên mới cần được duyệt trước khi tham gia nhóm.',
  },
];

function extractSettings(rawConversation: any): GroupSettingsState {
  const source = rawConversation?.settings || {};
  return {
    onlyAdminCanChat: Boolean(source.onlyAdminCanChat),
    allowMembersToAdd: source.allowMembersToAdd !== false,
    allowMembersToChangeName: source.allowMembersToChangeName !== false,
    allowMembersToPin: source.allowMembersToPin !== false,
    requireApproval: Boolean(source.requireApproval),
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
    if (isCreator) return 'Truong nhom';
    if (isDeputy) return 'Pho nhom';
    return 'Thanh vien';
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
      appAlert('Loi', error?.message || 'Khong the tai cai dat nhom.');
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
      appAlert('Khong co quyen', 'Chi truong nhom hoac pho nhom moi co the thay doi cai dat nay.');
      return;
    }

    const previousValue = settings[key];
    setSettings((prev) => ({ ...prev, [key]: nextValue }));
    updatePending(key, true);

    chatSocket.updateGroupSettings(String(conversationId), { [key]: nextValue }, (res: any) => {
      updatePending(key, false);

      if (!res || res.success === false) {
        setSettings((prev) => ({ ...prev, [key]: previousValue }));
        appAlert('Loi', res?.error || 'Cap nhat cai dat that bai.');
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
      appAlert('Duyet thanh vien', 'Nhom dang tat duyet thanh vien, khong co danh sach cho duyet.');
      return;
    }

    if (!canManageRequests) {
      appAlert('Khong co quyen', 'Chi truong nhom hoac pho nhom moi co the duyet thanh vien.');
      return;
    }

    router.push(`/(tabs)/messages/${conversationId}/member-requests` as any);
  };

  const openManageMembers = () => {
    if (!conversationId) return;

    if (!canManageMembers) {
      appAlert('Khong co quyen', 'Nhom dang tat quyen them thanh vien cho thanh vien thuong.');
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
        <Text style={styles.headerTitle}>Cai dat nhom</Text>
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
              <Text style={styles.sectionTitle}>Vai tro cua ban</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}> 
              <View style={[styles.row, { backgroundColor: sectionBg, borderBottomColor: borderColor }]}> 
                <View style={styles.rowTextWrap}>
                  <Text style={[styles.rowLabel, { color: textColor }]}>{roleLabel}</Text>
                  <Text style={[styles.rowSubLabel, { color: subTextColor }]}> 
                    {canManageSettings
                      ? 'Co the thay doi tat ca cai dat nhom.'
                      : 'Chi co the xem cai dat, khong the thay doi.'}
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
              <Text style={styles.sectionTitle}>Thiet lap nhom</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}> 
              {SETTINGS_ROWS.map((row) => renderToggleRow(row.key, row.label, row.subLabel))}
            </View>

            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionTitle}>Thanh vien</Text>
            </View>
            <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}> 
              {renderPressRow(
                'Quan ly thanh vien',
                canManageMembers
                  ? 'Mo man hinh them thanh vien vao nhom.'
                  : 'Nhom dang tat quyen them thanh vien cho ban.',
                openManageMembers
              )}
              {renderPressRow(
                'Duyet thanh vien',
                settings.requireApproval
                  ? `Dang bat${joinRequestCount > 0 ? ` (${joinRequestCount} cho duyet)` : ''}`
                  : 'Dang tat',
                openMemberRequests,
                !settings.requireApproval,
                joinRequestCount
              )}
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
});
