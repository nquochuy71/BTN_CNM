import { conversationService } from '@/src/services/conversationService';
import { chatSocket } from '@/src/socket/chat.socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    useColorScheme,
    View,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

interface JoinRequest {
  user: {
    _id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
  };
  description?: string;
  requestedAt?: string;
}

export default function MemberRequestsScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams<any>();
  const { user } = useAuthStore();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchRequests = async () => {
    if (!conversationId) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const infoRes = await conversationService.getById(String(conversationId));
      const conversation = infoRes?.data ? infoRes.data : infoRes;

      const isGroup = Boolean(conversation?.isGroup || conversation?.type === 'GROUP');
      const currentUserId = String(user?._id || '');
      const creatorId = String(conversation?.creator?._id || conversation?.creator || '');
      const me = conversation?.participants?.find(
        (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
      );
      const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);
      const isDeputy = Boolean(me?.isAdmin) && !isCreator;
      const canManage = isGroup && (isCreator || isDeputy);

      setCanApprove(canManage);
      setRequireApproval(Boolean(conversation?.settings?.requireApproval));

      if (!canManage) {
        setRequests([]);
        return;
      }

      const res: any = await new Promise((resolve) => {
        chatSocket.getJoinRequests(String(conversationId), (result: any) => resolve(result));
      });

      if (!res || res.success === false) {
        throw new Error(res?.error || 'Không thể tải danh sách chờ duyệt');
      }

      setRequests(Array.isArray(res.joinRequests) ? res.joinRequests : []);
    } catch (error: any) {
      setErrorMessage(error?.message || 'Không thể tải danh sách chờ duyệt.');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchRequests();
    }, [conversationId])
  );

  useEffect(() => {
    const sameConversation = (id: string) => String(id || '') === String(conversationId || '');

    const handleJoinRequested = (data: any) => {
      if (!sameConversation(data?.conversationId) || !canApprove || !requireApproval) return;

      const requestUserId = String(data?.user?._id || '');
      if (!requestUserId) return;

      setRequests((prev) => {
        if (prev.some((item) => String(item?.user?._id || '') === requestUserId)) {
          return prev;
        }

        return [
          {
            user: data.user,
            description: data.description || '',
            requestedAt: data.requestedAt,
          },
          ...prev,
        ];
      });
    };

    const handleJoinApproved = (data: any) => {
      if (!sameConversation(data?.conversation?._id || data?.conversationId || conversationId)) return;

      const requestUserId = String(data?.requestUserId || '');
      if (!requestUserId) return;

      setRequests((prev) => prev.filter((item) => String(item?.user?._id || '') !== requestUserId));
    };

    const handleJoinRejected = (data: any) => {
      if (!sameConversation(data?.conversationId)) return;

      const requestUserId = String(data?.requestUserId || '');
      if (!requestUserId) return;

      setRequests((prev) => prev.filter((item) => String(item?.user?._id || '') !== requestUserId));
    };

    const handleSettingsUpdated = (data: any) => {
      const incomingConversation = data?.conversation;
      const incomingConversationId = String(incomingConversation?._id || data?.conversationId || '');

      if (!sameConversation(incomingConversationId)) return;

      if (incomingConversation) {
        setRequireApproval(Boolean(incomingConversation?.settings?.requireApproval));
        if (Array.isArray(incomingConversation?.joinRequests)) {
          setRequests(incomingConversation.joinRequests);
        }
      } else if (data?.settings && typeof data.settings === 'object') {
        if (data.settings.requireApproval !== undefined) {
          setRequireApproval(Boolean(data.settings.requireApproval));
        }
      }
    };

    chatSocket.onGroupJoinRequested(handleJoinRequested);
    chatSocket.onGroupJoinApproved(handleJoinApproved);
    chatSocket.onGroupJoinRejected(handleJoinRejected);
    chatSocket.onConversationSettingsUpdated(handleSettingsUpdated);

    return () => {
      chatSocket.offGroupJoinRequested(handleJoinRequested);
      chatSocket.offGroupJoinApproved(handleJoinApproved);
      chatSocket.offGroupJoinRejected(handleJoinRejected);
      chatSocket.offConversationSettingsUpdated(handleSettingsUpdated);
    };
  }, [conversationId, canApprove, requireApproval]);

  const handleApprove = async (requestUserId: string) => {
    if (!conversationId) return;
    setProcessingId(requestUserId);

    const res: any = await new Promise((resolve) => {
      chatSocket.approveJoinRequest(String(conversationId), requestUserId, (result: any) => resolve(result));
    });

    setProcessingId(null);

    if (!res || res.success === false) {
      appAlert('Lỗi', res?.error || 'Duyệt thành viên thất bại.');
      return;
    }

    setRequests((prev) => prev.filter((item) => String(item?.user?._id) !== String(requestUserId)));
  };

  const handleReject = async (requestUserId: string) => {
    if (!conversationId) return;
    setProcessingId(requestUserId);

    const res: any = await new Promise((resolve) => {
      chatSocket.rejectJoinRequest(String(conversationId), requestUserId, (result: any) => resolve(result));
    });

    setProcessingId(null);

    if (!res || res.success === false) {
      appAlert('Lỗi', res?.error || 'Từ chối yêu cầu thất bại.');
      return;
    }

    setRequests((prev) => prev.filter((item) => String(item?.user?._id) !== String(requestUserId)));
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      <View style={[styles.header, { borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={isDark ? '#fff' : '#000'} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#111' }]}>Duyệt thành viên</Text>
          {requests.length > 0 ? (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingBadgeText}>{requests.length > 99 ? '99+' : requests.length}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ width: 36 }} />
      </View>

      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color="#0084ff" />
          <Text style={[styles.emptyText, { color: isDark ? '#9aa0a6' : '#6f6f6f', marginTop: 10 }]}>Đang tải danh sách chờ duyệt...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centerWrap}>
          <Ionicons name="alert-circle-outline" size={26} color={isDark ? '#f6c26b' : '#d97706'} />
          <Text style={[styles.emptyText, { color: isDark ? '#f6c26b' : '#d97706', marginTop: 10 }]}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchRequests}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : !canApprove ? (
        <View style={styles.centerWrap}>
          <Text style={[styles.emptyText, { color: isDark ? '#9aa0a6' : '#6f6f6f' }]}>Chỉ trưởng nhóm hoặc phó nhóm mới có thể duyệt thành viên.</Text>
        </View>
      ) : !requireApproval ? (
        <View style={styles.centerWrap}>
          <Text style={[styles.emptyText, { color: isDark ? '#9aa0a6' : '#6f6f6f' }]}>Nhóm đang tắt duyệt thành viên.</Text>
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }}>
          {requests.map((item) => {
            const requestUserId = String(item?.user?._id || '');
            const fullName = `${item?.user?.firstName || ''} ${item?.user?.lastName || ''}`.trim() || item?.user?.username || 'Người dùng';
            const avatarUri = item?.user?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=random`;
            const isProcessing = processingId === requestUserId;

            return (
              <View key={requestUserId} style={[styles.requestCard, { borderBottomColor: isDark ? '#333' : '#eee' }]}> 
                <Image source={{ uri: avatarUri }} style={styles.avatar} />
                <View style={styles.requestInfo}>
                  <Text style={[styles.name, { color: isDark ? '#fff' : '#111' }]}>{fullName}</Text>
                  {item?.description ? (
                    <Text style={[styles.description, { color: isDark ? '#9aa0a6' : '#6f6f6f' }]} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.actionWrap}>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.approveButton, isProcessing && styles.disabledButton]}
                    onPress={() => handleApprove(requestUserId)}
                    disabled={isProcessing}
                  >
                    {isProcessing ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.actionText}>Duyệt</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.rejectButton, isProcessing && styles.disabledButton]}
                    onPress={() => handleReject(requestUserId)}
                    disabled={isProcessing}
                  >
                    <Text style={styles.actionText}>Từ chối</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}

          {requests.length === 0 ? (
            <View style={styles.emptyStateWrap}>
              <Ionicons name="checkmark-done-circle-outline" size={28} color={isDark ? '#74d38a' : '#2e7d32'} />
              <Text style={[styles.emptyText, { color: isDark ? '#9aa0a6' : '#6f6f6f' }]}>Không có yêu cầu nào đang chờ duyệt.</Text>
              <TouchableOpacity style={styles.retryButton} onPress={fetchRequests}>
                <Text style={styles.retryButtonText}>Làm mới</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </ScrollView>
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
    fontWeight: '600',
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pendingBadge: {
    marginLeft: 8,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#f44336',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  pendingBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  requestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  requestInfo: {
    flex: 1,
    marginRight: 10,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
  },
  description: {
    marginTop: 4,
    fontSize: 13,
  },
  actionWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    minWidth: 64,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    paddingHorizontal: 10,
  },
  approveButton: {
    backgroundColor: '#1f8bff',
  },
  rejectButton: {
    backgroundColor: '#f05f5f',
  },
  actionText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.65,
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 14,
    marginTop: 24,
  },
  emptyStateWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 24,
  },
  retryButton: {
    marginTop: 12,
    backgroundColor: '#0084ff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
});
