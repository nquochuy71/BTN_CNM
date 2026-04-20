import { API_CONFIG } from '@/src/config/api.config';
import { callToneService } from '@/src/services/callToneService';
import { conversationService } from '@/src/services/conversationService';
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
  InteractionManager,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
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
const REJECTED_BURST_DURATION_MS = 3000;
const OUTGOING_RING_VIBRATION_MS = 700;
const OUTGOING_RING_VIBRATION_REPEAT_MS = 1200;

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
    _attempt?: string | string[];
  }>();

  const callEngineRef = useRef(new WebRTCService());
  const isEndingRef = useRef(false);
  const hasConnectedRef = useRef(false);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forceExitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaSetupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preConnectDisconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const outgoingVibrationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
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
  /** Timestamp set when call:initiate is emitted; used to ignore stale rejects. */
  const initiatedAtRef = useRef<number>(0);

  const callId = toSafeString(rawParams.callId);
  const conversationId = toSafeString(rawParams.conversationId) || callId;
  const peerUserId = toSafeString(rawParams.peerUserId);
  const role = (toSafeString(rawParams.role) || 'caller') as CallRole;
  const callType = (toSafeString(rawParams.callType) === 'audio' ? 'audio' : 'video') as CallType;
  const autoAnswer = toSafeString(rawParams.autoAnswer) === '1';
  const routeSessionId = toSafeString(rawParams.sessionId);
  const initialDisplayName = toSafeString(rawParams.displayName) || 'Người dùng';
  const attemptKey = toSafeString(rawParams._attempt) || '';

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
  const [postCallStatusText, setPostCallStatusText] = useState('');

  const [isTransitionComplete, setIsTransitionComplete] = useState(false);

  useEffect(() => {
    const handle = InteractionManager.runAfterInteractions(() => {
      setIsTransitionComplete(true);
    });
    return () => handle.cancel();
  }, []);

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

  const stopOutgoingVibration = useCallback(() => {
    if (outgoingVibrationIntervalRef.current) {
      clearInterval(outgoingVibrationIntervalRef.current);
      outgoingVibrationIntervalRef.current = null;
    }

    Vibration.cancel();
  }, []);

  const startOutgoingVibration = useCallback(() => {
    stopOutgoingVibration();
    Vibration.vibrate(OUTGOING_RING_VIBRATION_MS);
    outgoingVibrationIntervalRef.current = setInterval(() => {
      Vibration.vibrate(OUTGOING_RING_VIBRATION_MS);
    }, OUTGOING_RING_VIBRATION_REPEAT_MS);
  }, [stopOutgoingVibration]);

  useEffect(() => {
    if (role !== 'caller') return;

    const shouldVibrate = callStatus === 'dialing' || callStatus === 'ringing';
    if (!shouldVibrate) {
      stopOutgoingVibration();
      void callToneService.stopOutgoingRingback();
      return;
    }

    startOutgoingVibration();
    void callToneService.playOutgoingRingback();
    const ringbackKeepAlive = setInterval(() => {
      void callToneService.playOutgoingRingback();
    }, 1200);

    return () => {
      clearInterval(ringbackKeepAlive);
      stopOutgoingVibration();
      void callToneService.stopOutgoingRingback();
    };
  }, [callStatus, role, startOutgoingVibration, stopOutgoingVibration]);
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

  const finalizeAndExit = useCallback((options?: {
    status?: CallLifecycle;
    showError?: string;
    force?: boolean;
    autoNavigate?: boolean;
    exitDelayMs?: number;
  }) => {
    if (isEndingRef.current && !options?.force) return;

    console.log('[CallScreen] finalizeAndExit called, status:', options?.status, 'force:', options?.force);

    isEndingRef.current = true;
    isPeerReadyRef.current = false;
    pendingOfferRef.current = null;
    clearAllTimers();
    setCallStatus(options?.status || 'ended');
    stopOutgoingVibration();
    void callToneService.stopOutgoingRingback();
    void callToneService.stopRejectedBurst();
    callEngineRef.current.cleanup();

    if (options?.showError) {
      appAlert('Cuộc gọi', options.showError);
    }

    // Clear any previous exit timeout to prevent stale navigations
    if (forceExitTimeoutRef.current) {
      clearTimeout(forceExitTimeoutRef.current);
      forceExitTimeoutRef.current = null;
    }

    if (options?.autoNavigate === false) {
      return;
    }

    forceExitTimeoutRef.current = setTimeout(() => {
      console.log('[CallScreen] Navigating back to conversation');
      navigateBackToConversation();
    }, options?.exitDelayMs ?? 500);
  }, [clearAllTimers, navigateBackToConversation, stopOutgoingVibration]);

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
      void callToneService.stopRejectedBurst();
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
    }

    finalizeAndExit({ status: 'ended' });
  }, [
    conversationId,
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
        const [profile, conversation] = await Promise.all([
          userService.getById(peerUserId),
          conversationId ? conversationService.getById(conversationId) : Promise.resolve(null),
        ]);
        if (!mounted) return;

        const participants = Array.isArray((conversation as any)?.participants)
          ? (conversation as any).participants
          : [];
        const participant = participants.find((p: any) => {
          const participantUserId = String(p?.user?._id || p?.user || '');
          return participantUserId === String(peerUserId);
        });
        const nickname = typeof participant?.nickname === 'string' ? participant.nickname.trim() : '';

        const fullName = `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim();
        setPeerName(nickname || fullName || profile?.fullname || profile?.username || initialDisplayName);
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
  }, [conversationId, initialDisplayName, peerUserId]);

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
    setPostCallStatusText('');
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

        if (callType === 'video') {
          const videoTrack = stream?.getVideoTracks?.()[0];
          if (videoTrack) {
            // Keep UI state aligned with the real track state and force camera on
            // for fresh call sessions where some devices start disabled.
            if (!videoTrack.enabled) {
              videoTrack.enabled = true;
            }
            setIsVideoOff(!videoTrack.enabled);
          }
        }

        setLocalStream(stream);
      },
      onRemoteStream: (stream) => {
        if (!mounted || isEndingRef.current) return;
        console.log('[CallScreen] Remote stream received, toURL:', stream?.toURL?.());

        const trackCount = Array.isArray(stream?.getTracks?.()) ? stream.getTracks().length : 0;

        // Attach stream immediately to avoid missing late-added tracks on some devices.
        setRemoteStream(stream);
        setRemoteTrackCount(trackCount);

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
        } catch {
          console.warn('[CallScreen] onIceCandidate emit failed');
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
        setCallStatus('connecting');
        armMediaSetupTimeout();
        await callEngine.setRemoteDescription(offerData.sdp);
        const answerSdp = await callEngine.createAnswer();
        const signalTag = getOutgoingSignalTag();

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
              finalizeAndExit({
                status: 'failed',
                showError: response?.error || 'Không thể gửi answer SDP.',
              });
            }
          }
        );
      } catch (err: any) {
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
              finalizeAndExit({
                status: 'failed',
                showError: response?.error || 'Không thể gửi offer cho người nhận.',
              });
            }
          }
        );
      } catch {
        finalizeAndExit({ status: 'failed', showError: 'Không thể tạo offer cho cuộc gọi.' });
      }
    };

    const handleCallOffer = async (data: {
      callerId: string;
      conversationId: string;
      sessionId?: string;
      sdp: { type: string | null; sdp: string };
    }) => {
      if (role !== 'callee') return;
      if (data.conversationId !== conversationId) return;
      if (data.callerId !== peerUserId) return;
      if (isEndingRef.current) return;
      if (!isMatchingSession(data.sessionId)) return;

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
      if (role !== 'caller') return;
      if (data.conversationId !== conversationId) return;
      if (data.answererId !== peerUserId) return;
      if (isEndingRef.current) return;
      if (!isMatchingSession(data.sessionId)) return;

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
      if (data.conversationId !== conversationId) return;
      if (data.senderId !== peerUserId) return;
      if (isEndingRef.current) return;
      if (!isMatchingSession(data.sessionId)) return;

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

      // ── Stale-reject guard ──
      // If this call attempt was initiated very recently (< 2s ago) and the
      // reject event does NOT carry a sessionId that matches ours, it is
      // almost certainly a left-over from the *previous* rejected call on
      // the same conversationId.  Discard it.
      const msSinceInitiate = Date.now() - initiatedAtRef.current;
      if (role === 'caller' && msSinceInitiate < 2000) {
        const ourSession = activeSessionIdRef.current;
        // If we already obtained a session and the reject carries a different
        // (or no) session, it's stale.
        if (ourSession && data.sessionId && data.sessionId !== ourSession) {
          console.log('[CallScreen] Ignored stale call:rejected (session mismatch)');
          return;
        }
        // If we haven't obtained a session yet (initiate hasn't acked) but
        // the reject also has no session, it's from the old call.
        if (!ourSession && !data.sessionId) {
          console.log('[CallScreen] Ignored stale call:rejected (no session, recent initiate)');
          return;
        }
      }

      if (!isMatchingSession(data.sessionId)) return;

      const messageByReason: Record<string, string> = {
        busy: 'Người nhận đang bận.',
        timeout: 'Người nhận không trả lời.',
        declined: 'Người nhận từ chối cuộc gọi',
      };

      const normalizedReason = data.reason || 'declined';
      const rejectionText = messageByReason[normalizedReason] || 'Cuộc gọi đã bị từ chối.';
      setPostCallStatusText(rejectionText);

      const shouldPlayDeclinedBurst = normalizedReason === 'declined';

      finalizeAndExit({
        status: 'ended',
        autoNavigate: !shouldPlayDeclinedBurst,
      });

      if (!shouldPlayDeclinedBurst) {
        return;
      }

      void callToneService.playRejectedBurst();
      if (forceExitTimeoutRef.current) {
        clearTimeout(forceExitTimeoutRef.current);
        forceExitTimeoutRef.current = null;
      }

      forceExitTimeoutRef.current = setTimeout(() => {
        void callToneService.stopRejectedBurst();
        navigateBackToConversation();
      }, REJECTED_BURST_DURATION_MS);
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
          initiatedAtRef.current = Date.now();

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
      void callToneService.stopRejectedBurst();
    };
  }, [
    adoptSessionId,
    alignActiveSignalTag,
    attemptKey,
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
    stopOutgoingVibration,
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

  const isPostCallStatus = Boolean(postCallStatusText.trim());
  const callTypeLabel = isVideoCall ? 'Cuộc gọi video' : 'Cuộc gọi thoại';
  const audioTopTitle = isPostCallStatus ? 'Zalo' : callTypeLabel;
  const audioStatusText = isPostCallStatus ? postCallStatusText : statusLabel;
  const audioTimerText = isConnected ? callTime : '';
  const videoStatusText = isConnected ? callTime : statusLabel;

  const renderAvatar = (size: number) => (
    <View style={[styles.avatarWrap, { width: size, height: size, borderRadius: size / 2 }]}>
      <Image source={{ uri: peerAvatar }} style={{ width: size, height: size, borderRadius: size / 2 }} />
    </View>
  );

  if (!isVideoCall) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient colors={['#2b7af5', '#1f6feb', '#1a62dc']} style={styles.audioGradient}>
          {remoteStreamURL && RTCView ? (
            <RTCView
              key={`audio-${remoteStreamURL}-${remoteTrackCount}`}
              streamURL={remoteStreamURL}
              style={styles.hiddenAudioStream}
              objectFit="cover"
              zOrder={0}
            />
          ) : null}

          <View style={styles.audioTopBar}>
            <TouchableOpacity style={styles.audioTopButton} onPress={navigateBackToConversation}>
              <Ionicons name="chevron-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.audioTopText}>{audioTopTitle}</Text>
            {isPostCallStatus ? (
              <View style={styles.audioTopButton}>
                <Ionicons name="videocam" size={20} color="#fff" />
              </View>
            ) : (
              <View style={styles.audioTopSpacer} />
            )}
          </View>

          <View style={styles.audioCenterBlock}>
            {renderAvatar(166)}
            <Text style={styles.audioName}>{peerName}</Text>
            <Text style={styles.audioStatus}>{audioStatusText}</Text>
            {audioTimerText ? <Text style={styles.audioTimer}>{audioTimerText}</Text> : null}
          </View>

          <View style={styles.audioControlsRow}>
            <CallControlButton
              icon={isSpeakerOn ? 'volume-high' : 'volume-mute'}
              label={isPostCallStatus ? 'Loa' : (isSpeakerOn ? 'Loa ngoài' : 'Tai nghe')}
              onPress={() => setIsSpeakerOn((prev) => !prev)}
              active={isSpeakerOn}
            />
            <CallControlButton icon="call" label="Kết thúc" onPress={handleLocalEndCall} danger />
            <CallControlButton
              icon={isMuted ? 'mic-off' : 'mic'}
              label={isPostCallStatus ? 'Mic' : (isMuted ? 'Bỏ tắt mic' : 'Tắt mic')}
              onPress={handleToggleMute}
              active={isMuted}
            />
          </View>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.videoRoot}>
        {remoteStream && remoteStreamURL && RTCView ? (
          <RTCView
            key={`remote-${remoteStreamURL}-${remoteTrackCount}`}
            streamURL={remoteStreamURL}
            style={styles.remoteVideoStream}
            objectFit="cover"
            zOrder={0}
          />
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
            <Text style={styles.videoStatusText}>{videoStatusText}</Text>
          </View>

          <TouchableOpacity style={styles.videoTopButton} onPress={handleSwitchCamera}>
            <Ionicons name="camera-reverse" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        {localStreamURL && isTransitionComplete && !isVideoOff && RTCView ? (
          <View style={styles.localPreviewWrap}>
            <RTCView
              streamURL={localStreamURL}
              style={styles.localPreviewStream}
              objectFit="cover"
              mirror
              zOrder={2}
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