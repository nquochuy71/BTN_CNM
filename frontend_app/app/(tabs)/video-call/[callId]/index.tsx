import { API_CONFIG } from '@/src/config/api.config';
import { userService } from '@/src/services/userService';
import { WebRTCService } from '@/src/services/webrtcService';
import { callSocket } from '@/src/socket/call.socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { CallLifecycle, CallRole, CallType } from '@/src/types/call';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Image,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const getRTCViewComponent = () => {
  try {
    return require('react-native-webrtc').RTCView as React.ComponentType<any>;
  } catch {
    return null;
  }
};

const RTCViewComponent = getRTCViewComponent();
const MEDIA_SETUP_TIMEOUT_MS = 20000;

const toSafeString = (value: string | string[] | undefined) => {
  if (!value) return '';
  return Array.isArray(value) ? value[0] || '' : value;
};

const formatDuration = (seconds: number) => {
  const safeSeconds = Math.max(0, seconds);
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
};

const createSignalTag = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const getStatusLabel = (status: CallLifecycle) => {
  switch (status) {
    case 'dialing':
      return 'Đang gọi...';
    case 'ringing':
      return 'Đang đổ chuông...';
    case 'connecting':
      return 'Đang kết nối...';
    case 'connected':
      return 'Đang trong cuộc gọi';
    case 'ended':
      return 'Cuộc gọi đã kết thúc';
    case 'failed':
      return 'Kết nối thất bại';
    default:
      return 'Đang khởi tạo...';
  }
};

type CallControlProps = {
  icon: string;
  label: string;
  onPress: () => void;
  danger?: boolean;
  active?: boolean;
};

const CallControlButton = ({ icon, label, onPress, danger, active }: CallControlProps) => {
  const backgroundColor = danger
    ? '#ef4444'
    : active
      ? '#1d4ed8'
      : 'rgba(255,255,255,0.18)';

  return (
    <TouchableOpacity style={styles.controlItem} onPress={onPress} activeOpacity={0.85}>
      <View style={[styles.controlCircle, { backgroundColor }]}>
        <Ionicons name={icon as any} size={22} color="#fff" />
      </View>
      <Text style={styles.controlLabel}>{label}</Text>
    </TouchableOpacity>
  );
};

export default function VideoCallScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const rawParams = useLocalSearchParams<{
    callId?: string | string[];
    conversationId?: string | string[];
    peerUserId?: string | string[];
    role?: string | string[];
    callType?: string | string[];
    autoAnswer?: string | string[];
    sessionId?: string | string[];
    displayName?: string | string[];
  }>();

  const callEngineRef = useRef(new WebRTCService());
  const isEndingRef = useRef(false);
  const hasConnectedRef = useRef(false);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forceExitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaSetupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preConnectDisconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPeerReadyRef = useRef(false);
  const hasRemoteMediaRef = useRef(false);
  const activeSessionIdRef = useRef('');
  const callStatusRef = useRef<CallLifecycle>('connecting');
  const pendingOfferRef = useRef<{
    callerId: string;
    conversationId: string;
    sessionId?: string;
    sdp: { type: string | null; sdp: string };
  } | null>(null);
  const localSignalTagRef = useRef(createSignalTag());
  const activeSignalTagRef = useRef('');

  const callId = toSafeString(rawParams.callId);
  const conversationId = toSafeString(rawParams.conversationId) || callId;
  const peerUserId = toSafeString(rawParams.peerUserId);
  const role = (toSafeString(rawParams.role) || 'caller') as CallRole;
  const callType = (toSafeString(rawParams.callType) === 'audio' ? 'audio' : 'video') as CallType;
  const autoAnswer = toSafeString(rawParams.autoAnswer) === '1';
  const routeSessionId = toSafeString(rawParams.sessionId);
  const initialDisplayName = toSafeString(rawParams.displayName) || 'Người dùng';

  const [localStream, setLocalStream] = useState<any>(null);
  const [remoteStream, setRemoteStream] = useState<any>(null);
  const [remoteTrackCount, setRemoteTrackCount] = useState<number>(0);
  const [callStatus, setCallStatus] = useState<CallLifecycle>(role === 'caller' ? 'dialing' : 'connecting');
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(callType === 'audio');
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [callSeconds, setCallSeconds] = useState(0);
  const [peerName, setPeerName] = useState(initialDisplayName);
  const [peerAvatar, setPeerAvatar] = useState(
    `https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(peerUserId || initialDisplayName)}`
  );

  const localStreamURL = useMemo(() => localStream?.toURL() || '', [localStream]);
  const remoteStreamURL = useMemo(() => remoteStream?.toURL() || '', [remoteStream]);
  const callTime = useMemo(() => formatDuration(callSeconds), [callSeconds]);
  const statusLabel = useMemo(() => getStatusLabel(callStatus), [callStatus]);
  const RTCView = RTCViewComponent;
  const isVideoCall = callType === 'video';
  const isConnected = callStatus === 'connected';

  useEffect(() => {
    callStatusRef.current = callStatus;
  }, [callStatus]);

  const getActiveSessionId = useCallback(() => {
    const value = activeSessionIdRef.current;
    return value ? value : undefined;
  }, []);

  const adoptSessionId = useCallback((sessionId?: string) => {
    if (sessionId) {
      activeSessionIdRef.current = sessionId;
    }
  }, []);

  const isMatchingSession = useCallback((sessionId?: string) => {
    const activeSessionId = activeSessionIdRef.current;
    if (!activeSessionId) return true;
    // Backward compatibility: backend may not emit sessionId.
    if (!sessionId) return true;
    return sessionId === activeSessionId;
  }, []);

  const getSignalTagFromSdp = useCallback((sdp: any): string | undefined => {
    const signalTag = typeof sdp?.signalTag === 'string' ? sdp.signalTag.trim() : '';
    return signalTag || undefined;
  }, []);

  const getSignalTagFromCandidate = useCallback((candidate: any): string | undefined => {
    const signalTag = typeof candidate?.signalTag === 'string' ? candidate.signalTag.trim() : '';
    return signalTag || undefined;
  }, []);

  const alignActiveSignalTag = useCallback((incomingTag?: string) => {
    if (!incomingTag) return true;

    const currentTag = activeSignalTagRef.current;
    if (!currentTag) {
      activeSignalTagRef.current = incomingTag;
      return true;
    }

    if (currentTag !== incomingTag) {
      // Keep call alive even when tags differ; backend does not enforce signal tags.
      activeSignalTagRef.current = incomingTag;
    }

    return true;
  }, []);

  const getOutgoingSignalTag = useCallback(() => {
    if (activeSignalTagRef.current) {
      return activeSignalTagRef.current;
    }

    activeSignalTagRef.current = localSignalTagRef.current;
    return activeSignalTagRef.current;
  }, []);

  const navigateBackToConversation = useCallback(() => {
    if (conversationId) {
      router.replace(`/(tabs)/messages/${conversationId}` as any);
      return;
    }

    router.back();
  }, [conversationId, router]);

  const clearAllTimers = useCallback(() => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }

    if (forceExitTimeoutRef.current) {
      clearTimeout(forceExitTimeoutRef.current);
      forceExitTimeoutRef.current = null;
    }

    if (mediaSetupTimeoutRef.current) {
      clearTimeout(mediaSetupTimeoutRef.current);
      mediaSetupTimeoutRef.current = null;
    }

    if (preConnectDisconnectTimeoutRef.current) {
      clearTimeout(preConnectDisconnectTimeoutRef.current);
      preConnectDisconnectTimeoutRef.current = null;
    }
  }, []);

  const finalizeAndExit = useCallback((options?: { status?: CallLifecycle; showError?: string; force?: boolean }) => {
    if (isEndingRef.current && !options?.force) return;

    console.log('[CallScreen] finalizeAndExit called, status:', options?.status, 'force:', options?.force);

    isEndingRef.current = true;
    isPeerReadyRef.current = false;
    pendingOfferRef.current = null;
    clearAllTimers();
    setCallStatus(options?.status || 'ended');
    callEngineRef.current.cleanup();

    if (options?.showError) {
      appAlert('Cuộc gọi', options.showError);
    }

    // Clear any previous exit timeout to prevent stale navigations
    if (forceExitTimeoutRef.current) {
      clearTimeout(forceExitTimeoutRef.current);
      forceExitTimeoutRef.current = null;
    }

    forceExitTimeoutRef.current = setTimeout(() => {
      console.log('[CallScreen] Navigating back to conversation');
      navigateBackToConversation();
    }, 500);
  }, [clearAllTimers, navigateBackToConversation]);

  const ensureCallSocketReady = useCallback(async () => {
    if (callSocket.isConnected()) return true;
    if (!user?._id) return false;

    try {
      const token = await SecureStore.getItemAsync('access_token');
      callSocket.connect(String(user._id), token || '');
    } catch {
      // Ignore and re-check readiness below.
    }

    for (let attempt = 0; attempt < 12; attempt += 1) {
      if (callSocket.isConnected()) return true;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }

    return callSocket.isConnected();
  }, [user?._id]);

  const armMediaSetupTimeout = useCallback(() => {
    if (mediaSetupTimeoutRef.current) {
      clearTimeout(mediaSetupTimeoutRef.current);
      mediaSetupTimeoutRef.current = null;
    }

    mediaSetupTimeoutRef.current = setTimeout(() => {
      if (isEndingRef.current || hasRemoteMediaRef.current) {
        return;
      }

      if (conversationId && peerUserId) {
        callSocket.emitEndCall({
          targetUserId: peerUserId,
          conversationId,
          sessionId: getActiveSessionId(),
          reason: 'timeout',
        });
      }

      finalizeAndExit({
        status: 'failed',
        showError: 'Không thiết lập được âm thanh/hình ảnh trong thời gian chờ.',
      });
    }, MEDIA_SETUP_TIMEOUT_MS);
  }, [conversationId, finalizeAndExit, getActiveSessionId, peerUserId]);

  const handleLocalEndCall = useCallback(() => {
    if (isEndingRef.current) {
      navigateBackToConversation();
      return;
    }

    if (conversationId && peerUserId) {
      const payload = {
        targetUserId: peerUserId,
        conversationId,
        sessionId: getActiveSessionId(),
        reason: 'hangup' as const,
      };

      const sendEndSignal = () => {
        callSocket.emitEndCall(payload, (response) => {
          if (!response?.success) {
            console.warn('[CallScreen] call:end ack unsuccessful');
          }
        });
      };

      sendEndSignal();
      setTimeout(sendEndSignal, 250);
      setTimeout(sendEndSignal, 900);

      if (!callSocket.isConnected()) {
        void ensureCallSocketReady().then((ready) => {
          if (ready) {
            sendEndSignal();
          }
        });
      }
    }

    finalizeAndExit({ status: 'ended' });
  }, [
    conversationId,
    ensureCallSocketReady,
    finalizeAndExit,
    getActiveSessionId,
    navigateBackToConversation,
    peerUserId,
  ]);

  useEffect(() => {
    let mounted = true;

    if (!peerUserId) return;

    const fetchPeerProfile = async () => {
      try {
        const profile = await userService.getById(peerUserId);
        if (!mounted) return;

        const fullName = `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim();
        setPeerName(fullName || profile?.fullname || profile?.username || initialDisplayName);
        setPeerAvatar(profile?.avatar || `https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(peerUserId)}`);
      } catch {
        if (!mounted) return;
        setPeerName(initialDisplayName);
        setPeerAvatar(`https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(peerUserId)}`);
      }
    };

    void fetchPeerProfile();

    return () => {
      mounted = false;
    };
  }, [initialDisplayName, peerUserId]);

  useEffect(() => {
    if (callStatus !== 'connected') return;

    const timer = setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [callStatus]);

  useEffect(() => {
    if (!conversationId || !peerUserId) {
      appAlert('Không thể gọi', 'Thiếu thông tin cuộc gọi.');
      navigateBackToConversation();
      return;
    }

    if (Platform.OS === 'web') {
      appAlert('Không hỗ trợ', 'Tính năng gọi chỉ hỗ trợ Android/iOS build native.');
      navigateBackToConversation();
      return;
    }

    if (!RTCViewComponent) {
      appAlert(
        'WebRTC chưa sẵn sàng',
        'Thiếu native module. Hãy build lại ứng dụng bằng expo run:android hoặc expo run:ios.'
      );
      navigateBackToConversation();
      return;
    }

    let mounted = true;
    isEndingRef.current = false;
    isPeerReadyRef.current = false;
    hasRemoteMediaRef.current = false;
    hasConnectedRef.current = false;
    activeSessionIdRef.current = routeSessionId || '';
    localSignalTagRef.current = createSignalTag();
    activeSignalTagRef.current = '';
    pendingOfferRef.current = null;
    setCallSeconds(0);
    setLocalStream(null);
    setRemoteStream(null);
    setRemoteTrackCount(0);
    setIsMuted(false);
    setIsVideoOff(callType === 'audio');
    callStatusRef.current = role === 'caller' ? 'dialing' : 'connecting';
    setCallStatus(role === 'caller' ? 'dialing' : 'connecting');

    const callEngine = callEngineRef.current;

    callEngine.setEventHandlers({
      onLocalStream: (stream) => {
        if (!mounted || isEndingRef.current) return;
        setLocalStream(stream);
      },
      onRemoteStream: (stream) => {
        if (!mounted || isEndingRef.current) return;
        console.log('[CallScreen] Remote stream received, toURL:', stream?.toURL?.());

        const trackCount = Array.isArray(stream?.getTracks?.()) ? stream.getTracks().length : 0;
        if (trackCount <= 0) {
          return;
        }

        hasRemoteMediaRef.current = true;
        hasConnectedRef.current = true;
        if (mediaSetupTimeoutRef.current) {
          clearTimeout(mediaSetupTimeoutRef.current);
          mediaSetupTimeoutRef.current = null;
        }
        if (preConnectDisconnectTimeoutRef.current) {
          clearTimeout(preConnectDisconnectTimeoutRef.current);
          preConnectDisconnectTimeoutRef.current = null;
        }
        setRemoteStream(stream);
        setRemoteTrackCount(trackCount);
        setCallStatus('connected');
      },
      onConnectionStateChange: (state) => {
        if (!mounted || isEndingRef.current) return;
        console.log('[CallScreen] Connection state changed:', state);

        if (state === 'connected') {
          hasConnectedRef.current = true;
          if (ringTimeoutRef.current) {
            clearTimeout(ringTimeoutRef.current);
            ringTimeoutRef.current = null;
          }
          if (preConnectDisconnectTimeoutRef.current) {
            clearTimeout(preConnectDisconnectTimeoutRef.current);
            preConnectDisconnectTimeoutRef.current = null;
          }

          // Some devices report connected before firing ontrack.
          const recoveredRemoteStream = callEngine.getRemoteStream();
          const recoveredTrackCount = Array.isArray(recoveredRemoteStream?.getTracks?.())
            ? recoveredRemoteStream.getTracks().length
            : 0;

          if (recoveredTrackCount > 0) {
            hasRemoteMediaRef.current = true;
            setRemoteStream(recoveredRemoteStream);
            setRemoteTrackCount(recoveredTrackCount);
            if (mediaSetupTimeoutRef.current) {
              clearTimeout(mediaSetupTimeoutRef.current);
              mediaSetupTimeoutRef.current = null;
            }
            setCallStatus('connected');
          } else {
            setCallStatus('connecting');
            armMediaSetupTimeout();
          }
          return;
        }

        if (state === 'failed') {
          finalizeAndExit({ status: 'failed', showError: 'Kết nối cuộc gọi thất bại.' });
          return;
        }

        if (state === 'disconnected' || state === 'closed') {
          if (hasRemoteMediaRef.current) {
            finalizeAndExit({ status: 'ended' });
            return;
          }

          // Peer may have disconnected before remote stream arrived (e.g. caller
          // hung up right after answer). Wait briefly then exit.
          if (preConnectDisconnectTimeoutRef.current) {
            clearTimeout(preConnectDisconnectTimeoutRef.current);
          }

          preConnectDisconnectTimeoutRef.current = setTimeout(() => {
            if (!mounted || isEndingRef.current) return;
            finalizeAndExit({ status: 'ended' });
          }, 1800);
        }
      },
      onIceCandidate: (candidate) => {
        if (!mounted || isEndingRef.current) return;

        try {
          const signalTag = getOutgoingSignalTag();
          callSocket.emitIceCandidate({
            targetUserId: peerUserId,
            conversationId,
            sessionId: getActiveSessionId(),
            candidate: {
              ...candidate,
              signalTag,
            } as any,
          });
        } catch (err: any) {
          callSocket.socket?.emit('call:error:log', { error: 'onIceCandidate failed: ' + (err.message || err.toString()) });
        }
      },
    });

    const processCallOffer = async (offerData: {
      callerId: string;
      conversationId: string;
      sessionId?: string;
      sdp: { type: string | null; sdp: string };
    }) => {
      if (isEndingRef.current) return;
      if (!isMatchingSession(offerData.sessionId)) return;

      const offerSignalTag = getSignalTagFromSdp(offerData.sdp);
      if (!alignActiveSignalTag(offerSignalTag)) {
        console.warn('[CallScreen] Ignored stale offer signalTag', offerSignalTag);
        return;
      }

      adoptSessionId(offerData.sessionId);

      try {
        callSocket.socket?.emit('call:info:log', { msg: 'Starting processCallOffer' });
        setCallStatus('connecting');
        armMediaSetupTimeout();

        callSocket.socket?.emit('call:info:log', { msg: 'About to setRemoteDescription' });
        await callEngine.setRemoteDescription(offerData.sdp);

        callSocket.socket?.emit('call:info:log', { msg: 'About to createAnswer' });
        const answerSdp = await callEngine.createAnswer();
        const signalTag = getOutgoingSignalTag();

        callSocket.socket?.emit('call:info:log', { msg: 'About to emitAnswerSdp' });
        callSocket.emitAnswerSdp(
          {
            targetUserId: peerUserId,
            conversationId,
            sessionId: getActiveSessionId(),
            sdp: {
              ...answerSdp,
              signalTag,
            } as any,
          },
          (response) => {
            if (!response?.success && !isEndingRef.current) {
              callSocket.socket?.emit('call:error:log', { error: 'Emit answer failed: ' + response?.error });
              finalizeAndExit({
                status: 'failed',
                showError: response?.error || 'Không thể gửi answer SDP.',
              });
            }
          }
        );
      } catch (err: any) {
        callSocket.socket?.emit('call:error:log', { error: 'Process Call Offer failed: ' + (err.message || err.toString()) });
        finalizeAndExit({ status: 'failed', showError: 'Không thể xử lý offer.' });
      }
    };

    const handleCallAnswered = async (data: {
      answererId: string;
      conversationId: string;
      sessionId?: string;
    }) => {
      if (role !== 'caller') return;
      if (data.conversationId !== conversationId) return;
      if (data.answererId !== peerUserId) return;
      if (isEndingRef.current) return;
      if (!isMatchingSession(data.sessionId)) return;

      adoptSessionId(data.sessionId);

      try {
        setCallStatus('connecting');
        armMediaSetupTimeout();
        if (ringTimeoutRef.current) {
          clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }

        const offer = await callEngine.createOffer();
        const signalTag = getOutgoingSignalTag();
        callSocket.emitOffer(
          {
            targetUserId: peerUserId,
            conversationId,
            sessionId: getActiveSessionId(),
            sdp: {
              ...offer,
              signalTag,
            } as any,
          },
          (response) => {
            if (!response?.success && !isEndingRef.current) {
              callSocket.socket?.emit('call:error:log', { error: 'Emit offer failed: ' + response?.error });
              finalizeAndExit({
                status: 'failed',
                showError: response?.error || 'Không thể gửi offer cho người nhận.',
              });
            }
          }
        );
      } catch (err: any) {
        callSocket.socket?.emit('call:error:log', { error: 'handleCallAnswered failed: ' + (err.message || err.toString()) });
        finalizeAndExit({ status: 'failed', showError: 'Không thể tạo offer cho cuộc gọi.' });
      }
    };

    const handleCallOffer = async (data: {
      callerId: string;
      conversationId: string;
      sessionId?: string;
      sdp: { type: string | null; sdp: string };
    }) => {
      callSocket.socket?.emit('call:info:log', { msg: 'handleCallOffer triggered!' });
      if (role !== 'callee') { callSocket.socket?.emit('call:error:log', { error: 'handleCallOffer dropped: role not callee' }); return; }
      if (data.conversationId !== conversationId) { callSocket.socket?.emit('call:error:log', { error: 'handleCallOffer dropped: conversationId mismatch' }); return; }
      if (data.callerId !== peerUserId) { callSocket.socket?.emit('call:error:log', { error: `handleCallOffer dropped: callerId mismatch. Expected ${peerUserId}, got ${data.callerId}` }); return; }
      if (isEndingRef.current) return;
      if (!isMatchingSession(data.sessionId)) { callSocket.socket?.emit('call:error:log', { error: 'handleCallOffer dropped: session mismatch' }); return; }

      const offerSignalTag = getSignalTagFromSdp(data.sdp);
      if (!alignActiveSignalTag(offerSignalTag)) {
        console.warn('[CallScreen] Ignored stale call:offer signalTag', offerSignalTag);
        return;
      }

      adoptSessionId(data.sessionId);

      if (!isPeerReadyRef.current) {
        pendingOfferRef.current = data;
        return;
      }

      try {
        await processCallOffer(data);
      } catch {
        finalizeAndExit({ status: 'failed', showError: 'Không thể xử lý offer từ người gọi.' });
      }
    };

    const handleCallAnswerSdp = async (data: {
      answererId: string;
      conversationId: string;
      sessionId?: string;
      sdp: { type: string | null; sdp: string };
    }) => {
      if (role !== 'caller') { callSocket.socket?.emit('call:error:log', { error: 'handleCallAnswerSdp dropped: role not caller' }); return; }
      if (data.conversationId !== conversationId) { callSocket.socket?.emit('call:error:log', { error: 'handleCallAnswerSdp dropped: conversation mismatch' }); return; }
      if (data.answererId !== peerUserId) { callSocket.socket?.emit('call:error:log', { error: `handleCallAnswerSdp dropped: answererId mismatch. Expected ${peerUserId}, got ${data.answererId}` }); return; }
      if (isEndingRef.current) return;
      if (!isMatchingSession(data.sessionId)) { callSocket.socket?.emit('call:error:log', { error: 'handleCallAnswerSdp dropped: session mismatch' }); return; }

      const answerSignalTag = getSignalTagFromSdp(data.sdp);
      if (!alignActiveSignalTag(answerSignalTag)) {
        console.warn('[CallScreen] Ignored stale call:answer-sdp signalTag', answerSignalTag);
        return;
      }

      adoptSessionId(data.sessionId);

      try {
        await callEngine.setRemoteDescription(data.sdp);
        armMediaSetupTimeout();
      } catch {
        finalizeAndExit({ status: 'failed', showError: 'Không thể xử lý answer từ người nhận.' });
      }
    };

    const handleCallIceCandidate = async (data: {
      senderId: string;
      conversationId: string;
      sessionId?: string;
      candidate: {
        candidate?: string;
        sdpMLineIndex?: number | null;
        sdpMid?: string | null;
      };
    }) => {
      if (data.conversationId !== conversationId) { callSocket.socket?.emit('call:error:log', { error: 'handleCallIceCandidate dropped: conversation mismatch' }); return; }
      if (data.senderId !== peerUserId) { callSocket.socket?.emit('call:error:log', { error: `handleCallIceCandidate dropped: senderId mismatch. Expected ${peerUserId}, got ${data.senderId}` }); return; }
      if (isEndingRef.current) return;
      if (!isMatchingSession(data.sessionId)) { callSocket.socket?.emit('call:error:log', { error: 'handleCallIceCandidate dropped: session mismatch' }); return; }

      const candidateSignalTag = getSignalTagFromCandidate(data.candidate);
      if (!alignActiveSignalTag(candidateSignalTag)) {
        console.warn('[CallScreen] Ignored stale ICE signalTag', candidateSignalTag);
        return;
      }

      try {
        await callEngine.addRemoteIceCandidate(data.candidate);
      } catch {
        console.warn('[CallScreen] Failed to add remote ICE candidate');
      }
    };

    const handleCallRejected = (data: {
      conversationId: string;
      sessionId?: string;
      reason?: 'busy' | 'declined' | 'timeout';
    }) => {
      if (data.conversationId !== conversationId) return;
      if (isEndingRef.current) return;

      // Ignore late reject events from a previous attempt while a new caller
      // flow is still establishing and has not received a session yet.
      if (
        role === 'caller' &&
        callStatusRef.current === 'dialing' &&
        !data.sessionId
      ) {
        return;
      }

      if (!isMatchingSession(data.sessionId)) return;

      const messageByReason: Record<string, string> = {
        busy: 'Người nhận đang bận.',
        timeout: 'Người nhận không trả lời.',
        declined: 'Người nhận đã từ chối cuộc gọi.',
      };

      finalizeAndExit({
        status: 'ended',
        showError: messageByReason[data.reason || 'declined'] || 'Cuộc gọi đã bị từ chối.',
      });
    };

    const handleCallEnded = (data: { conversationId?: string; sessionId?: string }) => {
      if (data?.conversationId && data.conversationId !== conversationId) return;
      if (!isMatchingSession(data?.sessionId)) return;

      if (role === 'caller') {
        const currentState = callStatusRef.current;
        if (currentState === 'dialing' || currentState === 'ringing') {
          return;
        }
      }

      console.log('[CallScreen] Received call:ended from peer');
      finalizeAndExit({ status: 'ended', force: true });
    };

    callSocket.onCallAnswered(handleCallAnswered);
    callSocket.onCallOffer(handleCallOffer);
    callSocket.onCallAnswerSdp(handleCallAnswerSdp);
    callSocket.onCallIceCandidate(handleCallIceCandidate);
    callSocket.onCallRejected(handleCallRejected);
    callSocket.onCallEnded(handleCallEnded);

    const setupCall = async () => {
      try {
        const socketReady = await ensureCallSocketReady();
        if (!socketReady) {
          finalizeAndExit({
            status: 'failed',
            showError: 'Kênh gọi chưa sẵn sàng. Vui lòng thử lại.',
          });
          return;
        }

        await callEngine.initialize(callType);
        isPeerReadyRef.current = true;
        if (!mounted || isEndingRef.current) return;

        if (role === 'callee' && autoAnswer) {
          setCallStatus('connecting');

          const answerAccepted = await new Promise<boolean>((resolve) => {
            callSocket.emitAnswerCall(
              {
                callerId: peerUserId,
                conversationId,
                sessionId: getActiveSessionId(),
              },
              (response) => {
                if (!response?.success) {
                  finalizeAndExit({
                    status: 'failed',
                    showError: response?.error || 'Không thể chấp nhận cuộc gọi.',
                  });
                  resolve(false);
                  return;
                }

                resolve(true);
              }
            );
          });

          if (!answerAccepted || isEndingRef.current) {
            return;
          }
        }

        if (pendingOfferRef.current) {
          const queuedOffer = pendingOfferRef.current;
          pendingOfferRef.current = null;

          try {
            await processCallOffer(queuedOffer);
          } catch {
            finalizeAndExit({ status: 'failed', showError: 'Không thể xử lý offer đã chờ.' });
            return;
          }
        }

        if (role === 'caller') {
          setCallStatus('dialing');

          callSocket.emitInitiateCall(
            {
              targetUserId: peerUserId,
              conversationId,
              callType,
            },
            (response) => {
              if (!response?.success) {
                finalizeAndExit({
                  status: 'failed',
                  showError: response?.error || 'Không thể khởi tạo cuộc gọi.',
                });
                return;
              }

              adoptSessionId(response.sessionId);

              if (isEndingRef.current) {
                return;
              }

              setCallStatus('ringing');
              ringTimeoutRef.current = setTimeout(() => {
                if (isEndingRef.current || hasConnectedRef.current) {
                  return;
                }

                callSocket.emitEndCall({
                  targetUserId: peerUserId,
                  conversationId,
                  sessionId: getActiveSessionId(),
                  reason: 'timeout',
                });

                finalizeAndExit({
                  status: 'ended',
                  showError: 'Người nhận không trả lời cuộc gọi.',
                });
              }, API_CONFIG.CALL_RING_TIMEOUT_MS);
            }
          );
          return;
        }
      } catch {
        if (role === 'callee' && autoAnswer && conversationId && peerUserId && !isEndingRef.current) {
          callSocket.emitRejectCall({
            callerId: peerUserId,
            conversationId,
            sessionId: getActiveSessionId(),
            reason: 'declined',
          });
        }

        finalizeAndExit({
          status: 'failed',
          showError: 'Không thể truy cập camera hoặc microphone. Hãy cấp quyền rồi thử lại.',
        });
      }
    };

    void setupCall();

    return () => {
      mounted = false;
      clearAllTimers();
      isPeerReadyRef.current = false;
      pendingOfferRef.current = null;

      callSocket.offCallAnswered(handleCallAnswered);
      callSocket.offCallOffer(handleCallOffer);
      callSocket.offCallAnswerSdp(handleCallAnswerSdp);
      callSocket.offCallIceCandidate(handleCallIceCandidate);
      callSocket.offCallRejected(handleCallRejected);
      callSocket.offCallEnded(handleCallEnded);

      callEngine.cleanup();
    };
  }, [
    adoptSessionId,
    alignActiveSignalTag,
    autoAnswer,
    armMediaSetupTimeout,
    callType,
    clearAllTimers,
    conversationId,
    ensureCallSocketReady,
    finalizeAndExit,
    getActiveSessionId,
    getOutgoingSignalTag,
    getSignalTagFromCandidate,
    getSignalTagFromSdp,
    isMatchingSession,
    navigateBackToConversation,
    peerUserId,
    routeSessionId,
    role,
  ]);

  const handleToggleMute = () => {
    const muted = callEngineRef.current.toggleAudio();
    setIsMuted(muted);
  };

  const handleToggleVideo = () => {
    const videoOff = callEngineRef.current.toggleVideo();
    setIsVideoOff(videoOff);
  };

  const handleSwitchCamera = () => {
    callEngineRef.current.switchCamera();
  };

  const callTypeLabel = isVideoCall ? 'Cuộc gọi video' : 'Cuộc gọi thoại';
  const displaySecondaryText = isConnected ? callTime : statusLabel;

  const renderAvatar = (size: number) => (
    <View style={[styles.avatarWrap, { width: size, height: size, borderRadius: size / 2 }]}>
      <Image source={{ uri: peerAvatar }} style={{ width: size, height: size, borderRadius: size / 2 }} />
    </View>
  );

  if (!isVideoCall) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient colors={['#12233d', '#0f3b75', '#0a1630']} style={styles.audioGradient}>
          {remoteStreamURL && RTCView ? (
            <RTCView key={`audio-${remoteStreamURL}-${remoteTrackCount}`} streamURL={remoteStreamURL} style={styles.hiddenAudioStream} objectFit="cover" />
          ) : null}

          <View style={styles.audioTopBar}>
            <TouchableOpacity style={styles.audioTopButton} onPress={navigateBackToConversation}>
              <Ionicons name="chevron-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.audioTopText}>{callTypeLabel}</Text>
            <View style={styles.audioTopSpacer} />
          </View>

          <View style={styles.audioCenterBlock}>
            <View style={styles.audioPulseOuter} />
            <View style={styles.audioPulseInner} />
            {renderAvatar(116)}
            <Text style={styles.audioName}>{peerName}</Text>
            <Text style={styles.audioStatus}>{statusLabel}</Text>
            <Text style={styles.audioTimer}>{displaySecondaryText}</Text>
          </View>

          <View style={styles.audioControlsRow}>
            <CallControlButton
              icon={isMuted ? 'mic-off' : 'mic'}
              label={isMuted ? 'Bỏ tắt mic' : 'Tắt mic'}
              onPress={handleToggleMute}
              active={isMuted}
            />
            <CallControlButton
              icon={isSpeakerOn ? 'volume-high' : 'volume-mute'}
              label={isSpeakerOn ? 'Loa ngoài' : 'Tai nghe'}
              onPress={() => setIsSpeakerOn((prev) => !prev)}
              active={isSpeakerOn}
            />
            <CallControlButton icon="call" label="Kết thúc" onPress={handleLocalEndCall} danger />
          </View>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.videoRoot}>
        {remoteStream && remoteStreamURL && RTCView ? (
          <RTCView key={`remote-${remoteStreamURL}-${remoteTrackCount}`} streamURL={remoteStreamURL} style={styles.remoteVideoStream} objectFit="cover" />
        ) : (
          <LinearGradient colors={['#0f172a', '#111827', '#020617']} style={styles.videoPlaceholder}>
            {renderAvatar(92)}
            <Text style={styles.videoPlaceholderName}>{peerName}</Text>
            <Text style={styles.videoPlaceholderStatus}>{statusLabel}</Text>
            {!isConnected ? <Text style={styles.videoPlaceholderStatus}>{callTypeLabel}</Text> : null}
          </LinearGradient>
        )}

        <View style={styles.videoTopBar}>
          <TouchableOpacity style={styles.videoTopButton} onPress={navigateBackToConversation}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>

          <View style={styles.videoStatusPill}>
            <Text style={styles.videoStatusText}>{displaySecondaryText}</Text>
          </View>

          <TouchableOpacity style={styles.videoTopButton} onPress={handleSwitchCamera}>
            <Ionicons name="camera-reverse" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        {localStreamURL && !isVideoOff && RTCView ? (
          <View style={styles.localPreviewWrap}>
            <RTCView
              streamURL={localStreamURL}
              style={styles.localPreviewStream}
              objectFit="cover"
              mirror
            />
          </View>
        ) : (
          <View style={styles.localPreviewMuted}>
            <Ionicons name="videocam-off" size={16} color="#fff" />
          </View>
        )}

        <View style={styles.videoBottomDock}>
          <CallControlButton
            icon={isVideoOff ? 'videocam-off' : 'videocam'}
            label={isVideoOff ? 'Mở cam' : 'Tắt cam'}
            onPress={handleToggleVideo}
            active={isVideoOff}
          />
          <CallControlButton
            icon={isMuted ? 'mic-off' : 'mic'}
            label={isMuted ? 'Mở mic' : 'Tắt mic'}
            onPress={handleToggleMute}
            active={isMuted}
          />
          <CallControlButton icon="call" label="Kết thúc" onPress={handleLocalEndCall} danger />
          <CallControlButton
            icon={isSpeakerOn ? 'volume-high' : 'volume-mute'}
            label={isSpeakerOn ? 'Loa ngoài' : 'Tai nghe'}
            onPress={() => setIsSpeakerOn((prev) => !prev)}
            active={isSpeakerOn}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  avatarWrap: {
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
    overflow: 'hidden',
    backgroundColor: '#1f2937',
  },
  controlItem: {
    alignItems: 'center',
    gap: 8,
  },
  controlCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlLabel: {
    color: '#e2e8f0',
    fontSize: 11,
    fontWeight: '600',
  },
  audioGradient: {
    flex: 1,
    paddingHorizontal: 24,
    paddingBottom: 28,
  },
  hiddenAudioStream: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  audioTopBar: {
    height: 54,
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  audioTopButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioTopText: {
    color: '#dbeafe',
    fontSize: 14,
    fontWeight: '600',
  },
  audioTopSpacer: {
    width: 38,
    height: 38,
  },
  audioCenterBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  audioPulseOuter: {
    position: 'absolute',
    width: 290,
    height: 290,
    borderRadius: 145,
    backgroundColor: 'rgba(59,130,246,0.18)',
  },
  audioPulseInner: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(56,189,248,0.17)',
  },
  audioName: {
    marginTop: 10,
    color: '#fff',
    fontSize: 24,
    fontWeight: '700',
  },
  audioStatus: {
    color: '#bfdbfe',
    fontSize: 14,
    fontWeight: '500',
  },
  audioTimer: {
    color: '#f8fafc',
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 4,
  },
  audioControlsRow: {
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    gap: 12,
  },
  videoRoot: {
    flex: 1,
    backgroundColor: '#000',
    position: 'relative',
  },
  remoteVideoStream: {
    width: '100%',
    height: '100%',
  },
  videoPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  videoPlaceholderName: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 4,
  },
  videoPlaceholderStatus: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '500',
  },
  videoTopBar: {
    position: 'absolute',
    top: 16,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  videoTopButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(15,23,42,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoStatusPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(15,23,42,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.35)',
  },
  videoStatusText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '600',
  },
  localPreviewWrap: {
    position: 'absolute',
    top: 72,
    right: 12,
    width: 98,
    height: 146,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.36)',
    backgroundColor: '#111827',
  },
  localPreviewStream: {
    width: '100%',
    height: '100%',
  },
  localPreviewMuted: {
    position: 'absolute',
    top: 72,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(15,23,42,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.4)',
  },
  videoBottomDock: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 14,
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderRadius: 24,
    backgroundColor: 'rgba(2,6,23,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.24)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});