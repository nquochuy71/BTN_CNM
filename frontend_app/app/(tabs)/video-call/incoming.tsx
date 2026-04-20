import { API_CONFIG } from '@/src/config/api.config';
import { callToneService } from '@/src/services/callToneService';
import { conversationService } from '@/src/services/conversationService';
import { userService } from '@/src/services/userService';
import { callSocket } from '@/src/socket/call.socket';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const toSafeString = (value: string | string[] | undefined) => {
  if (!value) return '';
  return Array.isArray(value) ? value[0] || '' : value;
};

const INCOMING_RING_VIBRATION_MS = 800;
const INCOMING_RING_VIBRATION_REPEAT_MS = 1300;

export default function IncomingCallScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    callerId?: string | string[];
    conversationId?: string | string[];
    callType?: string | string[];
    sessionId?: string | string[];
    isGroupCall?: string | string[];
    displayName?: string | string[];
    avatar?: string | string[];
    _attempt?: string | string[];
  }>();
  const ringTimeoutMs = useMemo(() => {
    const configured = Number(API_CONFIG.CALL_RING_TIMEOUT_MS);
    if (!Number.isFinite(configured) || configured <= 0) {
      return 30000;
    }
    return configured;
  }, []);
  const initialCallerDisplayName = toSafeString(params.displayName) || 'Cuộc gọi đến';
  const initialCallerAvatar = toSafeString(params.avatar);
  const initialCallerSeed = encodeURIComponent(toSafeString(params.callerId) || 'caller');
  const [callerName, setCallerName] = useState(initialCallerDisplayName);
  const [callerAvatar, setCallerAvatar] = useState(
    initialCallerAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${initialCallerSeed}`
  );
  const [remainingSeconds, setRemainingSeconds] = useState(
    Math.ceil(ringTimeoutMs / 1000)
  );
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vibrationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasRespondedRef = useRef(false);

  const clearRingInterval = () => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
  };

  const clearVibrationLoop = () => {
    if (vibrationIntervalRef.current) {
      clearInterval(vibrationIntervalRef.current);
      vibrationIntervalRef.current = null;
    }

    Vibration.cancel();
  };

  const startVibrationLoop = () => {
    clearVibrationLoop();
    Vibration.vibrate(INCOMING_RING_VIBRATION_MS);
    vibrationIntervalRef.current = setInterval(() => {
      Vibration.vibrate(INCOMING_RING_VIBRATION_MS);
    }, INCOMING_RING_VIBRATION_REPEAT_MS);
  };

  const callerId = toSafeString(params.callerId);
  const conversationId = toSafeString(params.conversationId);
  const sessionId = toSafeString(params.sessionId);
  const isGroupCall = useMemo(() => {
    const raw = toSafeString(params.isGroupCall).toLowerCase();
    return raw === '1' || raw === 'true';
  }, [params.isGroupCall]);
  const attemptKey = toSafeString(params._attempt);
  const callType = useMemo(() => {
    const type = toSafeString(params.callType);
    return type === 'audio' ? 'audio' : 'video';
  }, [params.callType]);
  const incomingAttemptIdentity = useMemo(
    () => `${conversationId}:${callerId}:${sessionId}:${callType}:${attemptKey}`,
    [attemptKey, callType, callerId, conversationId, sessionId]
  );

  useEffect(() => {
    const fallbackName = toSafeString(params.displayName) || 'Cuộc gọi đến';
    const fallbackAvatar =
      toSafeString(params.avatar) ||
      `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(callerId || 'caller')}`;

    setCallerName(fallbackName);
    setCallerAvatar(fallbackAvatar);
  }, [callerId, incomingAttemptIdentity, params.avatar, params.displayName]);

  useEffect(() => {
    let mounted = true;

    if (!callerId) {
      return;
    }

    const fetchCallerProfile = async () => {
      try {
        const [profile, conversation] = await Promise.all([
          userService.getById(callerId),
          conversationId ? conversationService.getById(conversationId) : Promise.resolve(null),
        ]);
        if (!mounted) return;

        const participants = Array.isArray((conversation as any)?.participants)
          ? (conversation as any).participants
          : [];
        const participant = participants.find((p: any) => {
          const participantUserId = String(p?.user?._id || p?.user || '');
          return participantUserId === String(callerId);
        });
        const nickname = typeof participant?.nickname === 'string' ? participant.nickname.trim() : '';

        const fullName = `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim();
        setCallerName(nickname || fullName || profile?.fullname || profile?.username || 'Cuộc gọi đến');
        setCallerAvatar(profile?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${callerId}`);
      } catch {
        if (!mounted) return;
        setCallerName((prev) => prev || 'Cuộc gọi đến');
        setCallerAvatar(`https://api.dicebear.com/7.x/avataaars/svg?seed=${callerId}`);
      }
    };

    fetchCallerProfile();

    return () => {
      mounted = false;
    };
  }, [callerId, conversationId]);

  useEffect(() => {
    hasRespondedRef.current = false;
    setRemainingSeconds(Math.ceil(ringTimeoutMs / 1000));
    startVibrationLoop();
    void callToneService.playIncomingRingtone();

    const startedAt = Date.now();
    ringIntervalRef.current = setInterval(() => {
      if (hasRespondedRef.current) {
        return;
      }

      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, Math.ceil((ringTimeoutMs - elapsed) / 1000));
      setRemainingSeconds(remaining);
    }, 250);

    return () => {
      clearVibrationLoop();
      void callToneService.stopIncomingRingtone();
      clearRingInterval();
    };
  }, [incomingAttemptIdentity, ringTimeoutMs]);

  useEffect(() => {
    if (remainingSeconds > 0 || hasRespondedRef.current) {
      return;
    }

    hasRespondedRef.current = true;
    clearVibrationLoop();
    void callToneService.stopIncomingRingtone();
    clearRingInterval();

    if (callerId && conversationId) {
      callSocket.emitRejectCall({
        callerId,
        conversationId,
        sessionId: sessionId || undefined,
        reason: 'timeout',
      });
    }

    router.back();
  }, [callerId, conversationId, remainingSeconds, router, sessionId]);

  useEffect(() => {
    if (!conversationId) return;

    const handleCallEnded = (data: { conversationId: string; sessionId?: string }) => {
      if (!data?.conversationId || data.conversationId !== conversationId) return;
      if (sessionId && data?.sessionId && data.sessionId !== sessionId) return;
      if (sessionId && !data?.sessionId) return;
      if (hasRespondedRef.current) return;

      hasRespondedRef.current = true;
      clearVibrationLoop();
      void callToneService.stopIncomingRingtone();
      clearRingInterval();
      router.back();
    };

    const handleGroupCallEnded = (data: { conversationId?: string }) => {
      if (!data?.conversationId || data.conversationId !== conversationId) return;
      if (hasRespondedRef.current) return;

      hasRespondedRef.current = true;
      clearVibrationLoop();
      void callToneService.stopIncomingRingtone();
      clearRingInterval();
      router.back();
    };

    callSocket.onCallEnded(handleCallEnded);
    callSocket.onGroupCallEnded(handleGroupCallEnded);

    return () => {
      callSocket.offCallEnded(handleCallEnded);
      callSocket.offGroupCallEnded(handleGroupCallEnded);
    };
  }, [conversationId, router, sessionId]);

  const handleAccept = () => {
    hasRespondedRef.current = true;
    clearVibrationLoop();
    void callToneService.stopIncomingRingtone();
    clearRingInterval();

    if (!conversationId || !callerId) {
      appAlert('Không thể nhận cuộc gọi', 'Thiếu thông tin cuộc gọi.');
      router.back();
      return;
    }

    if (isGroupCall) {
      const query =
        `conversationId=${encodeURIComponent(conversationId)}` +
        `&role=callee` +
        `&autoAnswer=1` +
        `&callType=${encodeURIComponent(callType)}` +
        `&callerId=${encodeURIComponent(callerId)}` +
        `&displayName=${encodeURIComponent(callerName)}` +
        `&_attempt=${Date.now()}`;

      router.replace(`/(tabs)/video-call/group/${conversationId}?${query}` as any);
      return;
    }

    const query =
      `conversationId=${encodeURIComponent(conversationId)}` +
      `&peerUserId=${encodeURIComponent(callerId)}` +
      `&role=callee` +
      `&autoAnswer=1` +
      `&callType=${encodeURIComponent(callType)}` +
      (sessionId ? `&sessionId=${encodeURIComponent(sessionId)}` : '') +
      `&displayName=${encodeURIComponent(callerName)}` +
      `&_attempt=${Date.now()}`;

    router.replace(`/(tabs)/video-call/${conversationId}?${query}` as any);
  };

  const handleReject = () => {
    hasRespondedRef.current = true;
    clearVibrationLoop();
    void callToneService.stopIncomingRingtone();
    clearRingInterval();

    if (conversationId && callerId) {
      callSocket.emitRejectCall({
        callerId,
        conversationId,
        sessionId: sessionId || undefined,
        reason: 'declined',
      });
    }

    if (conversationId) {
      router.replace(`/(tabs)/messages/${conversationId}` as any);
      return;
    }

    router.back();
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.topIconButton} onPress={handleReject} activeOpacity={0.8}>
          <Ionicons name="chevron-back" size={26} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Cuộc gọi thoại</Text>
        <View style={styles.topIconButton}>
          <Ionicons name={callType === 'audio' ? 'call' : 'videocam'} size={20} color="#fff" />
        </View>
      </View>

      <View style={styles.callerInfoContainer}>
        <Image source={{ uri: callerAvatar }} style={styles.callerAvatar} />
        <Text style={styles.callerName}>{callerName}</Text>
        <Text style={styles.callTypeText}>
          {callType === 'audio'
            ? (isGroupCall ? 'Cuộc gọi thoại nhóm đến' : 'Cuộc gọi thoại đến')
            : (isGroupCall ? 'Cuộc gọi video nhóm đến' : 'Cuộc gọi video đến')}
        </Text>
      </View>

      <View style={styles.buttonsContainer}>
        <View style={styles.actionBlock}>
          <TouchableOpacity style={[styles.actionButton, styles.rejectButton]} onPress={handleReject}>
            <Ionicons name="call" size={30} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} />
          </TouchableOpacity>
          <Text style={styles.actionLabel}>Từ chối</Text>
        </View>

        <View style={styles.actionBlock}>
          <TouchableOpacity style={[styles.actionButton, styles.acceptButton]} onPress={handleAccept}>
            <Ionicons name="call" size={30} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.actionLabel}>Trả lời</Text>
        </View>
      </View>

      <View style={styles.infoContainer}>
        <Text style={styles.infoText}>
          Tự động từ chối sau {remainingSeconds}s
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1f6feb',
  },
  topBar: {
    height: 56,
    marginTop: 2,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(14, 90, 202, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  callerInfoContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callerAvatar: {
    width: 166,
    height: 166,
    borderRadius: 83,
    marginBottom: 18,
  },
  callerName: {
    color: '#ffffff',
    fontSize: 46,
    lineHeight: 52,
    fontWeight: '700',
    marginBottom: 10,
  },
  callTypeText: {
    color: '#dbeafe',
    fontSize: 18,
    fontWeight: '500',
  },
  buttonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 62,
    paddingBottom: 20,
  },
  actionBlock: {
    alignItems: 'center',
  },
  actionButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rejectButton: {
    backgroundColor: '#ef6c6c',
  },
  acceptButton: {
    backgroundColor: '#10b981',
  },
  actionLabel: {
    marginTop: 12,
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '500',
  },
  infoContainer: {
    alignItems: 'center',
    paddingBottom: 28,
  },
  infoText: {
    color: '#dbeafe',
    fontSize: 14,
    fontWeight: '500',
  },
});
