import { API_CONFIG } from '@/src/config/api.config';
import { WebRTCService } from '@/src/services/webrtcService';
import { callSocket } from '@/src/socket/call.socket';
import { CallLifecycle, CallRole, CallType } from '@/src/types/call';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

const getRTCViewComponent = () => {
  try {
    return require('react-native-webrtc').RTCView as React.ComponentType<any>;
  } catch {
    return null;
  }
};

const RTCViewComponent = getRTCViewComponent();

const toSafeString = (value: string | string[] | undefined) => {
  if (!value) return '';
  return Array.isArray(value) ? value[0] || '' : value;
};

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
};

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

export default function VideoCallScreen() {
  const router = useRouter();
  const rawParams = useLocalSearchParams<{
    callId?: string | string[];
    conversationId?: string | string[];
    peerUserId?: string | string[];
    role?: string | string[];
    callType?: string | string[];
    autoAnswer?: string | string[];
    displayName?: string | string[];
  }>();
  const callEngineRef = useRef(new WebRTCService());
  const isEndingRef = useRef(false);
  const hasConnectedRef = useRef(false);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const callId = toSafeString(rawParams.callId);
  const conversationId = toSafeString(rawParams.conversationId) || callId;
  const peerUserId = toSafeString(rawParams.peerUserId);
  const role = (toSafeString(rawParams.role) || 'caller') as CallRole;
  const callType = (toSafeString(rawParams.callType) === 'audio' ? 'audio' : 'video') as CallType;
  const autoAnswer = toSafeString(rawParams.autoAnswer) === '1';
  const displayName = toSafeString(rawParams.displayName) || 'Người dùng';

  const [localStream, setLocalStream] = useState<any>(null);
  const [remoteStream, setRemoteStream] = useState<any>(null);
  const [callStatus, setCallStatus] = useState<CallLifecycle>('connecting');
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(callType === 'audio');
  const [callSeconds, setCallSeconds] = useState(0);

  const localStreamURL = useMemo(() => localStream?.toURL() || '', [localStream]);
  const remoteStreamURL = useMemo(() => remoteStream?.toURL() || '', [remoteStream]);
  const callTime = useMemo(() => formatDuration(callSeconds), [callSeconds]);
  const statusLabel = useMemo(() => getStatusLabel(callStatus), [callStatus]);
  const RTCView = RTCViewComponent;

  const navigateBackToConversation = () => {
    if (conversationId) {
      router.replace(`/(tabs)/messages/${conversationId}` as any);
      return;
    }

    router.back();
  };

  const finalizeAndExit = (options?: { status?: CallLifecycle; showError?: string }) => {
    if (isEndingRef.current) return;

    isEndingRef.current = true;
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    setCallStatus(options?.status || 'ended');
    callEngineRef.current.cleanup();

    if (options?.showError) {
      appAlert('Cuộc gọi', options.showError);
    }

    setTimeout(() => {
      navigateBackToConversation();
    }, 150);
  };

  const handleLocalEndCall = () => {
    if (conversationId && peerUserId) {
      callSocket.emitEndCall({
        targetUserId: peerUserId,
        conversationId,
      });
    }

    finalizeAndExit({ status: 'ended' });
  };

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
      appAlert('Không hỗ trợ', 'WebRTC native chỉ chạy trên Android/iOS development build.');
      navigateBackToConversation();
      return;
    }

    if (!RTCViewComponent) {
      appAlert(
        'WebRTC chưa sẵn sàng',
        'Thiếu native module. Hãy build development client bằng expo run:android hoặc expo run:ios rồi mở lại app.'
      );
      navigateBackToConversation();
      return;
    }

    let mounted = true;

    const callEngine = callEngineRef.current;
    callEngine.setEventHandlers({
      onLocalStream: (stream) => {
        if (!mounted) return;
        setLocalStream(stream);
      },
      onRemoteStream: (stream) => {
        if (!mounted) return;
        setRemoteStream(stream);
      },
      onConnectionStateChange: (state) => {
        if (!mounted || isEndingRef.current) return;

        if (state === 'connected') {
          hasConnectedRef.current = true;
          if (ringTimeoutRef.current) {
            clearTimeout(ringTimeoutRef.current);
            ringTimeoutRef.current = null;
          }
          setCallStatus('connected');
          return;
        }

        if (state === 'failed') {
          finalizeAndExit({ status: 'failed', showError: 'Kết nối cuộc gọi thất bại.' });
          return;
        }

        if ((state === 'disconnected' || state === 'closed') && !hasConnectedRef.current) {
          return;
        }

        if (state === 'disconnected' || state === 'closed') {
          finalizeAndExit({ status: 'ended' });
        }
      },
      onIceCandidate: (candidate) => {
        if (!mounted || isEndingRef.current) return;
        callSocket.emitIceCandidate({
          targetUserId: peerUserId,
          conversationId,
          candidate,
        });
      },
    });

    const handleCallAnswered = async (data: { answererId: string; conversationId: string }) => {
      if (role !== 'caller') return;
      if (data.conversationId !== conversationId) return;
      if (data.answererId !== peerUserId) return;

      try {
        setCallStatus('connecting');
        if (ringTimeoutRef.current) {
          clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        const offer = await callEngine.createOffer();
        callSocket.emitOffer({
          targetUserId: peerUserId,
          conversationId,
          sdp: offer,
        });
      } catch {
        finalizeAndExit({ status: 'failed', showError: 'Không thể tạo offer cho cuộc gọi.' });
      }
    };

    const handleCallOffer = async (data: {
      callerId: string;
      conversationId: string;
      sdp: { type: string | null; sdp: string };
    }) => {
      if (role !== 'callee') return;
      if (data.conversationId !== conversationId) return;
      if (data.callerId !== peerUserId) return;

      try {
        setCallStatus('connecting');
        await callEngine.setRemoteDescription(data.sdp);
        const answerSdp = await callEngine.createAnswer();
        callSocket.emitAnswerSdp({
          targetUserId: peerUserId,
          conversationId,
          sdp: answerSdp,
        });
      } catch {
        finalizeAndExit({ status: 'failed', showError: 'Không thể xử lý offer từ người gọi.' });
      }
    };

    const handleCallAnswerSdp = async (data: {
      answererId: string;
      conversationId: string;
      sdp: { type: string | null; sdp: string };
    }) => {
      if (role !== 'caller') return;
      if (data.conversationId !== conversationId) return;
      if (data.answererId !== peerUserId) return;

      try {
        await callEngine.setRemoteDescription(data.sdp);
      } catch {
        finalizeAndExit({ status: 'failed', showError: 'Không thể xử lý answer từ người nhận.' });
      }
    };

    const handleCallIceCandidate = async (data: {
      senderId: string;
      conversationId: string;
      candidate: {
        candidate?: string;
        sdpMLineIndex?: number | null;
        sdpMid?: string | null;
      };
    }) => {
      if (data.conversationId !== conversationId) return;
      if (data.senderId !== peerUserId) return;

      try {
        await callEngine.addRemoteIceCandidate(data.candidate);
      } catch {
        finalizeAndExit({ status: 'failed', showError: 'Không thể thêm ICE candidate.' });
      }
    };

    const handleCallRejected = (data: {
      conversationId: string;
      reason?: 'busy' | 'declined' | 'timeout';
    }) => {
      if (data.conversationId !== conversationId) return;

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

    const handleCallEnded = (data: { conversationId: string }) => {
      if (data.conversationId !== conversationId) return;
      finalizeAndExit({ status: 'ended' });
    };

    callSocket.onCallAnswered(handleCallAnswered);
    callSocket.onCallOffer(handleCallOffer);
    callSocket.onCallAnswerSdp(handleCallAnswerSdp);
    callSocket.onCallIceCandidate(handleCallIceCandidate);
    callSocket.onCallRejected(handleCallRejected);
    callSocket.onCallEnded(handleCallEnded);

    const setupCall = async () => {
      try {
        hasConnectedRef.current = false;
        if (ringTimeoutRef.current) {
          clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        await callEngine.initialize(callType);
        if (!mounted) return;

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
              } else {
                setCallStatus('ringing');

                ringTimeoutRef.current = setTimeout(() => {
                  if (isEndingRef.current || hasConnectedRef.current) {
                    return;
                  }

                  callSocket.emitEndCall({
                    targetUserId: peerUserId,
                    conversationId,
                  });

                  finalizeAndExit({
                    status: 'ended',
                    showError: 'Người nhận không trả lời cuộc gọi.',
                  });
                }, API_CONFIG.CALL_RING_TIMEOUT_MS);
              }
            }
          );
          return;
        }

        if (role === 'callee' && autoAnswer) {
          setCallStatus('connecting');
          callSocket.emitAnswerCall(
            {
              callerId: peerUserId,
              conversationId,
            },
            (response) => {
              if (!response?.success) {
                finalizeAndExit({
                  status: 'failed',
                  showError: response?.error || 'Không thể chấp nhận cuộc gọi.',
                });
              }
            }
          );
        }
      } catch {
        finalizeAndExit({
          status: 'failed',
          showError: 'Không thể truy cập camera/microphone. Hãy cấp quyền và thử lại.',
        });
      }
    };

    setupCall();

    return () => {
      mounted = false;

      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }

      callSocket.offCallAnswered(handleCallAnswered);
      callSocket.offCallOffer(handleCallOffer);
      callSocket.offCallAnswerSdp(handleCallAnswerSdp);
      callSocket.offCallIceCandidate(handleCallIceCandidate);
      callSocket.offCallRejected(handleCallRejected);
      callSocket.offCallEnded(handleCallEnded);

      callEngine.cleanup();
    };
    // Keep this effect stable for one call session; handlers are manually cleaned up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAnswer, callType, conversationId, peerUserId, role]);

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

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.videoContainer}>
        <View style={styles.remoteVideo}>
          {callType === 'video' && remoteStreamURL && RTCView ? (
            <RTCView
              streamURL={remoteStreamURL}
              style={styles.remoteVideoStream}
              objectFit="cover"
            />
          ) : (
            <>
              <Ionicons name={callType === 'video' ? 'videocam' : 'call'} size={64} color="#0084ff" />
              <Text style={styles.callerName}>{displayName}</Text>
            </>
          )}
        </View>

        {callType === 'video' && localStreamURL && !isVideoOff && (
          <View style={styles.localVideo}>
            {RTCView ? (
              <RTCView
                streamURL={localStreamURL}
                style={styles.localVideoStream}
                objectFit="cover"
                mirror
              />
            ) : null}
          </View>
        )}
      </View>

      <View style={styles.callInfo}>
        <Text style={styles.callStatus}>{statusLabel}</Text>
        <Text style={styles.callTime}>{callTime}</Text>
      </View>

      <View style={styles.controlsContainer}>
        <TouchableOpacity
          style={[
            styles.controlButton,
            { backgroundColor: isMuted ? '#ff4757' : '#333' },
          ]}
          onPress={handleToggleMute}
        >
          <Ionicons name={isMuted ? 'mic-off' : 'mic'} size={28} color="#fff" />
        </TouchableOpacity>

        {callType === 'video' && (
          <TouchableOpacity
            style={[
              styles.controlButton,
              { backgroundColor: isVideoOff ? '#ff4757' : '#333' },
            ]}
            onPress={handleToggleVideo}
          >
            <Ionicons name={isVideoOff ? 'videocam-off' : 'videocam'} size={28} color="#fff" />
          </TouchableOpacity>
        )}

        {callType === 'video' && (
          <TouchableOpacity style={[styles.controlButton, { backgroundColor: '#333' }]} onPress={handleSwitchCamera}>
            <Ionicons name="camera-reverse" size={28} color="#fff" />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.controlButton, { backgroundColor: '#ff4757' }]}
          onPress={handleLocalEndCall}
        >
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  videoContainer: {
    flex: 1,
    backgroundColor: '#000',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  remoteVideo: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  remoteVideoStream: {
    width: '100%',
    height: '100%',
  },
  callerName: { color: '#fff', fontSize: 16, marginTop: 12 },
  localVideo: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 80,
    height: 100,
    backgroundColor: '#333',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  localVideoStream: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  callInfo: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  callStatus: {
    color: '#b0b0b0',
    fontSize: 13,
    marginBottom: 6,
  },
  callTime: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  controlsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    paddingBottom: 24,
    gap: 14,
  },
  controlButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
