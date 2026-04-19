import { conversationService, GroupInvitePreviewResponse } from '@/src/services/conversationService';
import { emitConversationCreated } from '@/src/socket/message-emitter';
import { useAuthStore } from '@/src/store/useAuthStore';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { normalizeInviteShortId } from '@/src/utils/groupInviteLink';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type JoinState = 'idle' | 'loading' | 'not-found' | 'already-member' | 'join-success' | 'request-sent';

export default function JoinGroupByInviteScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const { user } = useAuthStore();
  const isDark = colorScheme === 'dark';
  const { shortId: shortIdParam } = useLocalSearchParams<{ shortId?: string | string[] }>();

  const shortId = useMemo(
    () => normalizeInviteShortId(Array.isArray(shortIdParam) ? shortIdParam[0] : shortIdParam || ''),
    [shortIdParam]
  );

  const [groupInfo, setGroupInfo] = useState<GroupInvitePreviewResponse | null>(null);
  const [state, setState] = useState<JoinState>('loading');
  const [isSubmitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const openConversation = useCallback((conversationId?: string) => {
    const nextConversationId = String(conversationId || groupInfo?.conversationId || groupInfo?._id || '').trim();
    if (!nextConversationId) {
      appAlert('Lỗi', 'Không tìm thấy cuộc trò chuyện để mở.');
      return;
    }

    router.replace({
      pathname: '/(tabs)/messages/[conversationId]',
      params: {
        conversationId: nextConversationId,
        isGroup: 'true',
      },
    } as any);
  }, [groupInfo?._id, groupInfo?.conversationId, router]);

  const loadPreview = useCallback(async () => {
    if (!shortId) {
      setErrorMessage('Link mời không hợp lệ.');
      setState('not-found');
      return;
    }

    setState('loading');
    setErrorMessage('');

    try {
      const response = await conversationService.getGroupByInviteLink(shortId);
      setGroupInfo(response);
      setState(response.alreadyMember ? 'already-member' : 'idle');
    } catch (error: any) {
      const message = error?.response?.data?.message || error?.message || 'Không tìm thấy nhóm.';
      setErrorMessage(String(message));
      setState('not-found');
    }
  }, [shortId]);

  useFocusEffect(
    useCallback(() => {
      loadPreview();
    }, [loadPreview])
  );

  const handleJoin = async () => {
    if (!shortId || !groupInfo || isSubmitting) return;

    setSubmitting(true);
    try {
      const response = await conversationService.joinGroupByInviteLink(shortId, 'Tham gia qua link nhóm');
      const conversationId = response.conversationId || groupInfo.conversationId || groupInfo._id;

      if (response.requireApproval || response.status === 'request-sent' || response.requestSent) {
        setState('request-sent');
        return;
      }

      if (response.result && typeof response.result === 'object' && response.result._id) {
        emitConversationCreated({
          ...response.result,
          isGroup: response.result.type === 'GROUP',
          name: response.result.name || response.result.nickname || groupInfo.nickname || 'Nhóm',
        });
      }

      setState('join-success');
      openConversation(conversationId);
    } catch (error: any) {
      const message = String(error?.response?.data?.message || error?.message || 'Không thể tham gia nhóm.');
      if (message.toLowerCase().includes('đã là thành viên') || message.toLowerCase().includes('thanh vien')) {
        setState('already-member');
        return;
      }

      appAlert('Không thể tham gia', message);
    } finally {
      setSubmitting(false);
    }
  };

  const backgroundColor = isDark ? '#000' : '#f5f7fb';
  const cardColor = isDark ? '#16181d' : '#fff';
  const titleColor = isDark ? '#fff' : '#111';
  const mutedColor = isDark ? '#9aa0a6' : '#606770';

  const members = Array.isArray(groupInfo?.members) ? groupInfo!.members : [];
  const groupName = groupInfo?.nickname || 'Nhóm chat';
  const canRequestApproval = Boolean(groupInfo?.requireApproval);

  if (state === 'loading') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]}> 
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color="#0084ff" />
          <Text style={[styles.helperText, { color: mutedColor, marginTop: 12 }]}>Đang tải thông tin nhóm...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (state === 'not-found') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]}> 
        <View style={styles.centerWrap}>
          <Ionicons name="alert-circle-outline" size={36} color="#e04141" />
          <Text style={[styles.title, { color: titleColor, marginTop: 10 }]}>Không tìm thấy nhóm</Text>
          <Text style={[styles.helperText, { color: mutedColor, textAlign: 'center' }]}>{errorMessage || 'Link mời không còn hợp lệ.'}</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => router.replace('/(tabs)/messages')}>
            <Text style={styles.primaryButtonText}>Về danh sách tin nhắn</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]}> 
      <View style={[styles.card, { backgroundColor: cardColor }]}> 
        <View style={styles.avatarWrap}>
          {groupInfo?.avatar ? (
            <Image source={{ uri: groupInfo.avatar }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Ionicons name="people" size={26} color="#fff" />
            </View>
          )}
        </View>

        <Text style={[styles.title, { color: titleColor }]} numberOfLines={2}>{groupName}</Text>
        <Text style={[styles.helperText, { color: mutedColor }]}>
          {groupInfo?.memberCount || 0} thành viên
        </Text>

        <View style={styles.memberRow}>
          {members.slice(0, 5).map((member, index) => {
            const fullName = `${member.firstName || ''} ${member.lastName || ''}`.trim() || `Member ${index + 1}`;
            const key = String(member._id || `${fullName}-${index}`);
            return member.avatar ? (
              <Image key={key} source={{ uri: member.avatar }} style={styles.memberAvatar} />
            ) : (
              <View key={key} style={styles.memberFallback}>
                <Text style={styles.memberFallbackText}>{fullName.charAt(0).toUpperCase()}</Text>
              </View>
            );
          })}
        </View>

        {state === 'already-member' ? (
          <View style={styles.stateCard}>
            <Ionicons name="checkmark-circle" size={20} color="#22c55e" />
            <Text style={[styles.stateText, { color: titleColor }]}>Bạn đã là thành viên của nhóm này.</Text>
          </View>
        ) : null}

        {state === 'request-sent' ? (
          <View style={styles.stateCard}>
            <Ionicons name="time-outline" size={20} color="#f59e0b" />
            <Text style={[styles.stateText, { color: titleColor }]}>Đã gửi yêu cầu tham gia. Chờ quản trị viên duyệt.</Text>
          </View>
        ) : null}

        {state === 'join-success' ? (
          <View style={styles.stateCard}>
            <Ionicons name="checkmark-done-circle" size={20} color="#22c55e" />
            <Text style={[styles.stateText, { color: titleColor }]}>Tham gia nhóm thành công.</Text>
          </View>
        ) : null}

        {state === 'idle' ? (
          <Text style={[styles.helperText, { color: mutedColor, textAlign: 'center', marginTop: 8 }]}> 
            {canRequestApproval
              ? 'Nhóm yêu cầu duyệt thành viên trước khi tham gia.'
              : 'Bạn có thể tham gia ngay vào cuộc trò chuyện này.'}
          </Text>
        ) : null}

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => router.replace('/(tabs)/messages')}
            disabled={isSubmitting}
          >
            <Text style={styles.secondaryButtonText}>Để sau</Text>
          </TouchableOpacity>

          {state === 'already-member' ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => openConversation(groupInfo?.conversationId || groupInfo?._id)}
            >
              <Text style={styles.primaryButtonText}>Mở cuộc trò chuyện</Text>
            </TouchableOpacity>
          ) : state === 'request-sent' ? (
            <TouchableOpacity style={styles.primaryButton} onPress={() => router.replace('/(tabs)/messages')}>
              <Text style={styles.primaryButtonText}>Xong</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.primaryButton, isSubmitting && styles.disabledButton]}
              onPress={handleJoin}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.primaryButtonText}>{canRequestApproval ? 'Gửi yêu cầu' : 'Tham gia nhóm'}</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {!!user?._id ? null : (
        <Text style={[styles.helperText, { color: mutedColor, textAlign: 'center', marginTop: 10 }]}>Vui lòng đăng nhập để tham gia nhóm.</Text>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  centerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  avatarWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 86,
    height: 86,
    borderRadius: 43,
  },
  avatarFallback: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: '#0084ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  helperText: {
    fontSize: 14,
    lineHeight: 20,
  },
  memberRow: {
    marginTop: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  memberAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  memberFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0084ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberFallbackText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  stateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,132,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
  stateText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  actionRow: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: '#0084ff',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#c6d0df',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  secondaryButtonText: {
    color: '#4b5563',
    fontSize: 15,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.7,
  },
});
