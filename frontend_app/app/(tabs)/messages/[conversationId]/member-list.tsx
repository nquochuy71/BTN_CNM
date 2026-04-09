import { conversationService } from '@/src/services/conversationService';
import { chatSocket } from '@/src/socket/chat.socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { appAlert } from '@/src/utils/appAlertAdapter';

type ParticipantItem = {
  user: {
    _id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
  };
  isAdmin?: boolean;
  leftAt?: string | null;
  kickedAt?: string | null;
};

export default function MemberListScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams<any>();
  const { user } = useAuthStore();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [loading, setLoading] = useState(true);
  const [conversation, setConversation] = useState<any>(null);
  const [pendingMemberAction, setPendingMemberAction] = useState<string | null>(null);

  const currentUserId = String(user?._id || '');
  const creatorId = String(conversation?.creator?._id || conversation?.creator || '');
  const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);

  const me = conversation?.participants?.find(
    (p: ParticipantItem) => String(p?.user?._id || p?.user || '') === currentUserId
  );
  const isDeputy = Boolean(me?.isAdmin) && !isCreator;

  const activeParticipants = useMemo(() => {
    const list = Array.isArray(conversation?.participants) ? conversation.participants : [];

    const normalized = list
      .filter((p: ParticipantItem) => !p?.leftAt && !p?.kickedAt)
      .map((p: ParticipantItem) => {
        const userId = String(p?.user?._id || '');
        const isItemCreator = userId === creatorId;
        const roleWeight = isItemCreator ? 0 : p?.isAdmin ? 1 : 2;
        return { ...p, userId, isItemCreator, roleWeight };
      })
      .sort((a: any, b: any) => {
        if (a.roleWeight !== b.roleWeight) return a.roleWeight - b.roleWeight;
        const nameA = `${a?.user?.firstName || ''} ${a?.user?.lastName || ''}`.trim();
        const nameB = `${b?.user?.firstName || ''} ${b?.user?.lastName || ''}`.trim();
        return nameA.localeCompare(nameB);
      });

    return normalized;
  }, [conversation?.participants, creatorId]);

  const fetchConversation = async () => {
    if (!conversationId) return;

    try {
      setLoading(true);
      const res = await conversationService.getById(String(conversationId));
      const actual = res?.data ? res.data : res;
      setConversation(actual || null);
    } catch (error: any) {
      appAlert('Lỗi', error?.message || 'Không thể tải danh sách thành viên.');
      setConversation(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversation();
  }, [conversationId]);

  useEffect(() => {
    const applyIncomingConversation = (nextConversation: any) => {
      if (!nextConversation) return;
      const nextConversationId = String(nextConversation?._id || '');
      if (!nextConversationId || nextConversationId !== String(conversationId || '')) {
        return;
      }
      setConversation(nextConversation);
    };

    const handleMemberAdded = (payload: any) => applyIncomingConversation(payload?.conversation);
    const handleMemberRemoved = (payload: any) => applyIncomingConversation(payload?.conversation);
    const handleMemberLeft = (payload: any) => applyIncomingConversation(payload?.conversation);
    const handleAdminUpdated = (payload: any) => applyIncomingConversation(payload);
    const handleJoinApproved = (payload: any) => applyIncomingConversation(payload?.conversation);

    chatSocket.onConversationMemberAdded(handleMemberAdded);
    chatSocket.onConversationMemberRemoved(handleMemberRemoved);
    chatSocket.onConversationMemberLeft(handleMemberLeft);
    chatSocket.onConversationAdminUpdated(handleAdminUpdated);
    chatSocket.onGroupJoinApproved(handleJoinApproved);

    return () => {
      chatSocket.offConversationMemberAdded(handleMemberAdded);
      chatSocket.offConversationMemberRemoved(handleMemberRemoved);
      chatSocket.offConversationMemberLeft(handleMemberLeft);
      chatSocket.offConversationAdminUpdated(handleAdminUpdated);
      chatSocket.offGroupJoinApproved(handleJoinApproved);
    };
  }, [conversationId]);

  const canRemoveTarget = (targetUserId: string, targetIsAdmin: boolean, targetIsCreator: boolean) => {
    if (!targetUserId || targetUserId === currentUserId) return false;
    if (targetIsCreator) return false;

    if (isCreator) return true;
    if (isDeputy && !targetIsAdmin) return true;
    return false;
  };

  const canToggleAdmin = (targetUserId: string, targetIsCreator: boolean) => {
    if (!isCreator) return false;
    if (!targetUserId || targetUserId === currentUserId) return false;
    if (targetIsCreator) return false;
    return true;
  };

  const handleRemoveMember = (targetUserId: string, displayName: string) => {
    if (!conversationId || !targetUserId) return;

    setPendingMemberAction(targetUserId);
    chatSocket.removeMember(String(conversationId), targetUserId, (res: any) => {
      setPendingMemberAction(null);

      if (!res || res.success === false) {
        appAlert('Lỗi', res?.error || `Không thể xóa ${displayName} khỏi nhóm.`);
        return;
      }

      if (res?.conversation) {
        setConversation(res.conversation);
      }
    });
  };

  const handleToggleAdmin = (targetUserId: string, targetIsAdmin: boolean, displayName: string) => {
    if (!conversationId || !targetUserId) return;

    setPendingMemberAction(targetUserId);
    chatSocket.updateAdminStatus(String(conversationId), targetUserId, !targetIsAdmin, (res: any) => {
      setPendingMemberAction(null);

      if (!res || res.success === false) {
        appAlert(
          'Lỗi',
          res?.error ||
            (!targetIsAdmin
              ? `Không thể bổ nhiệm ${displayName} làm phó nhóm.`
              : `Không thể gỡ quyền phó nhóm của ${displayName}.`)
        );
        return;
      }

      if (res?.conversation) {
        setConversation(res.conversation);
      }
    });
  };

  const bgColor = isDark ? '#000' : '#fff';
  const cardBorder = isDark ? '#333' : '#e8e8e8';
  const primaryText = isDark ? '#fff' : '#111';
  const secondaryText = isDark ? '#9aa0a6' : '#6f6f6f';

  const openUserProfile = (targetUserId: string) => {
    if (!targetUserId) return;

    router.push({
      pathname: '/(tabs)/profile/[userId]',
      params: {
        userId: targetUserId,
        from: 'member-list',
        fromConversationId: String(conversationId || ''),
      },
    } as any);
  };

  const renderMemberItem = ({ item }: { item: any }) => {
    const userId = String(item?.userId || item?.user?._id || '');
    const firstName = item?.user?.firstName || '';
    const lastName = item?.user?.lastName || '';
    const fullName = `${firstName} ${lastName}`.trim() || item?.user?.username || 'Người dùng';
    const avatarUri =
      item?.user?.avatar ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=random`;

    const isItemCreator = Boolean(item?.isItemCreator);
    const isItemAdmin = Boolean(item?.isAdmin) && !isItemCreator;
    const isSelf = userId === currentUserId;
    const canRemove = canRemoveTarget(userId, Boolean(item?.isAdmin), isItemCreator);
    const canAdminToggle = canToggleAdmin(userId, isItemCreator);
    const isPending = pendingMemberAction === userId;

    const roleLabel = isItemCreator ? 'Trưởng nhóm' : isItemAdmin ? 'Phó nhóm' : 'Thành viên';

    return (
      <View style={[styles.memberRow, { borderBottomColor: cardBorder }]}> 
        <TouchableOpacity
          style={styles.memberMainTouchable}
          activeOpacity={0.72}
          onPress={() => openUserProfile(userId)}
        >
          <Image source={{ uri: avatarUri }} style={styles.avatar} />

          <View style={styles.memberInfo}>
            <Text style={[styles.memberName, { color: primaryText }]}>{fullName}</Text>
            <Text style={[styles.memberRole, { color: secondaryText }]}>
              {roleLabel}{isSelf ? ' • Bạn' : ''}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.memberActions}>
          {isPending ? <ActivityIndicator size="small" color="#0084ff" /> : null}

          {canAdminToggle && !isPending ? (
            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: isDark ? '#263446' : '#eaf4ff' }]}
              onPress={() => handleToggleAdmin(userId, Boolean(item?.isAdmin), fullName)}
            >
              <Text style={[styles.actionButtonText, { color: '#0084ff' }]}>
                {item?.isAdmin ? 'Bãi nhiệm' : 'Bổ nhiệm'}
              </Text>
            </TouchableOpacity>
          ) : null}

          {canRemove && !isPending ? (
            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: isDark ? '#422' : '#fdecea' }]}
              onPress={() => handleRemoveMember(userId, fullName)}
            >
              <Text style={[styles.actionButtonText, { color: '#e53935' }]}>Xóa</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]}>
      <View style={[styles.header, { borderBottomColor: cardBorder }]}> 
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={primaryText} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: primaryText }]}>Thành viên nhóm</Text>
        <View style={{ width: 36 }} />
      </View>

      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color="#0084ff" />
        </View>
      ) : (
        <FlatList
          data={activeParticipants}
          keyExtractor={(item: any) => String(item?.userId || item?.user?._id || Math.random())}
          renderItem={renderMemberItem}
          contentContainerStyle={activeParticipants.length === 0 ? styles.emptyWrap : undefined}
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: secondaryText }]}>Chưa có thành viên đang hoạt động.</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    height: 56,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  memberMainTouchable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '600',
  },
  memberRole: {
    marginTop: 2,
    fontSize: 12,
  },
  memberActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginLeft: 8,
  },
  actionButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyWrap: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 14,
  },
});
