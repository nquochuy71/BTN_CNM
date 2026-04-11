import { API_CONFIG } from '@/src/config/api.config';
import { userService } from '@/src/services/userService';
import { callSocket } from '@/src/socket/call.socket';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

const toSafeString = (value: string | string[] | undefined) => {
  if (!value) return '';
  return Array.isArray(value) ? value[0] || '' : value;
};

export default function IncomingCallScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    callerId?: string | string[];
    conversationId?: string | string[];
    callType?: string | string[];
  }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [callerName, setCallerName] = useState('Cuộc gọi đến');
  const [callerAvatar, setCallerAvatar] = useState('https://api.dicebear.com/7.x/avataaars/svg?seed=caller');
  const [remainingSeconds, setRemainingSeconds] = useState(
    Math.ceil(API_CONFIG.CALL_RING_TIMEOUT_MS / 1000)
  );

  const callerId = toSafeString(params.callerId);
  const conversationId = toSafeString(params.conversationId);
  const callType = useMemo(() => {
    const type = toSafeString(params.callType);
    return type === 'audio' ? 'audio' : 'video';
  }, [params.callType]);

  useEffect(() => {
    let mounted = true;

    if (!callerId) {
      setIsLoadingProfile(false);
      return;
    }

    const fetchCallerProfile = async () => {
      try {
        const profile = await userService.getById(callerId);
        if (!mounted) return;

        const fullName = `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim();
        setCallerName(fullName || profile?.fullname || profile?.username || 'Cuộc gọi đến');
        setCallerAvatar(profile?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${callerId}`);
      } catch {
        if (!mounted) return;
        setCallerName('Cuộc gọi đến');
        setCallerAvatar(`https://api.dicebear.com/7.x/avataaars/svg?seed=${callerId}`);
      } finally {
        if (mounted) {
          setIsLoadingProfile(false);
        }
      }
    };

    fetchCallerProfile();

    return () => {
      mounted = false;
    };
  }, [callerId]);

  useEffect(() => {
    if (!callerId || !conversationId) {
      return;
    }

    const startedAt = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, Math.ceil((API_CONFIG.CALL_RING_TIMEOUT_MS - elapsed) / 1000));
      setRemainingSeconds(remaining);

      if (remaining <= 0) {
        clearInterval(interval);
        callSocket.emitRejectCall({
          callerId,
          conversationId,
          reason: 'timeout',
        });
        router.back();
      }
    }, 500);

    return () => {
      clearInterval(interval);
    };
  }, [callerId, conversationId, router]);

  const handleAccept = () => {
    if (!conversationId || !callerId) {
      appAlert('Không thể nhận cuộc gọi', 'Thiếu thông tin cuộc gọi.');
      router.back();
      return;
    }

    const query =
      `conversationId=${encodeURIComponent(conversationId)}` +
      `&peerUserId=${encodeURIComponent(callerId)}` +
      `&role=callee` +
      `&autoAnswer=1` +
      `&callType=${encodeURIComponent(callType)}` +
      `&displayName=${encodeURIComponent(callerName)}`;

    router.replace(`/(tabs)/video-call/${conversationId}?${query}` as any);
  };

  const handleReject = () => {
    if (conversationId && callerId) {
      callSocket.emitRejectCall({
        callerId,
        conversationId,
        reason: 'declined',
      });
    }

    router.back();
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Caller Info */}
      <View style={styles.callerInfoContainer}>
        {isLoadingProfile ? (
          <ActivityIndicator color="#0084ff" size="small" />
        ) : (
          <>
            <Image source={{ uri: callerAvatar }} style={styles.callerAvatar} />
            <Text style={[styles.callerName, { color: isDark ? '#fff' : '#000' }]}>{callerName}</Text>
            <Text style={[styles.callTypeText, { color: isDark ? '#999' : '#666' }]}>
              {callType === 'video' ? 'Cuộc gọi video' : 'Cuộc gọi thoại'}
            </Text>
          </>
        )}
      </View>

      {/* Call Buttons */}
      <View style={styles.buttonsContainer}>
        <TouchableOpacity
          style={[
            styles.actionButton,
            {
              backgroundColor: isDark ? '#ff4757' : '#ff4757',
            },
          ]}
          onPress={handleReject}
        >
          <Ionicons name="close" size={32} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionButton,
            {
              backgroundColor: isDark ? '#0084ff' : '#0084ff',
            },
          ]}
          onPress={handleAccept}
        >
          <Ionicons name="videocam" size={32} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Bottom Info */}
      <View style={styles.infoContainer}>
        <Text style={[styles.infoText, { color: isDark ? '#999' : '#666' }]}>
          Nhấn để chấp nhận hoặc từ chối ({remainingSeconds}s)
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  callerInfoContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callerAvatar: { width: 120, height: 120, borderRadius: 60, marginBottom: 20 },
  callerName: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  callTypeText: { fontSize: 14 },
  buttonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 32,
  },
  actionButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoContainer: {
    alignItems: 'center',
    paddingBottom: 24,
  },
  infoText: { fontSize: 13 },
});
