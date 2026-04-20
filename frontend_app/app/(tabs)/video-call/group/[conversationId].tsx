import { API_CONFIG } from '@/src/config/api.config';
import { conversationService } from '@/src/services/conversationService';
import { callSocket } from '@/src/socket/call.socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { CallRole, CallType, GroupCallRelayPayload, GroupCallRelayType } from '@/src/types/call';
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

const getWebRTCModule = () => {
    try {
        return require('react-native-webrtc');
    } catch {
        return null;
    }
};

const getRTCViewComponent = () => {
    const mod = getWebRTCModule();
    return mod?.RTCView ? (mod.RTCView as React.ComponentType<any>) : null;
};

type PeerTile = {
    userId: string;
    stream: any;
};

type PeerProfileMap = Record<string, { name: string; avatar: string }>;

const RTCViewComponent = getRTCViewComponent();

const DEFAULT_STATUS_BY_ROLE: Record<CallRole, string> = {
    caller: 'Đang gọi nhóm...',
    callee: 'Đang tham gia cuộc gọi...',
};

const CHAT_AVATAR = (seed: string) =>
    `https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(seed || 'user')}`;

export default function GroupVideoCallScreen() {
    const router = useRouter();
    const { user } = useAuthStore();
    const params = useLocalSearchParams<{
        conversationId?: string | string[];
        role?: string | string[];
        callerId?: string | string[];
        callType?: string | string[];
        autoAnswer?: string | string[];
        displayName?: string | string[];
    }>();

    const conversationId = toSafeString(params.conversationId);
    const role = (toSafeString(params.role) || 'caller') as CallRole;
    const callerId = toSafeString(params.callerId);
    const callType = (toSafeString(params.callType) === 'audio' ? 'audio' : 'video') as CallType;
    const autoAnswer = toSafeString(params.autoAnswer) === '1';
    const routeDisplayName = toSafeString(params.displayName);
    const currentUserId = String(user?._id || '');

    const isInitiator = role === 'caller';
    const isVideoCall = callType === 'video';
    const RTCView = RTCViewComponent;

    const peerConnectionsRef = useRef<Map<string, any>>(new Map());
    const remoteStreamsRef = useRef<Map<string, any>>(new Map());
    const pendingIceCandidatesRef = useRef<Map<string, any[]>>(new Map());
    const localStreamRef = useRef<any>(null);
    const hasSentTerminateSignalRef = useRef(false);
    const callStartedAtRef = useRef(0);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const [localStream, setLocalStream] = useState<any>(null);
    const [remoteTiles, setRemoteTiles] = useState<PeerTile[]>([]);
    const [connectedPeers, setConnectedPeers] = useState<Set<string>>(new Set());
    const [peerProfiles, setPeerProfiles] = useState<PeerProfileMap>({});
    const [groupName, setGroupName] = useState(routeDisplayName || 'Nhóm chat');
    const [isMuted, setIsMuted] = useState(false);
    const [isVideoOff, setIsVideoOff] = useState(callType === 'audio');
    const [isSpeakerOn, setIsSpeakerOn] = useState(true);
    const [statusText, setStatusText] = useState(DEFAULT_STATUS_BY_ROLE[role] || 'Đang kết nối...');
    const [callSeconds, setCallSeconds] = useState(0);

    const localStreamURL = useMemo(() => localStream?.toURL?.() || '', [localStream]);

    const goBackToConversation = useCallback(() => {
        if (conversationId) {
            router.replace(`/(tabs)/messages/${conversationId}` as any);
            return;
        }

        router.back();
    }, [conversationId, router]);

    const syncRemoteTiles = useCallback(() => {
        const tiles = Array.from(remoteStreamsRef.current.entries()).map(([userId, stream]) => ({
            userId,
            stream,
        }));
        setRemoteTiles(tiles);
    }, []);

    const stopTimer = useCallback(() => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    const startTimer = useCallback((startAt: number) => {
        if (!startAt) return;

        callStartedAtRef.current = startAt;
        setCallSeconds(Math.max(0, Math.floor((Date.now() - startAt) / 1000)));
        stopTimer();

        timerRef.current = setInterval(() => {
            setCallSeconds(Math.max(0, Math.floor((Date.now() - startAt) / 1000)));
        }, 1000);
    }, [stopTimer]);

    const stopLocalStream = useCallback(() => {
        if (!localStreamRef.current) return;

        try {
            localStreamRef.current.getTracks?.().forEach((track: any) => track.stop?.());
            localStreamRef.current.release?.(true);
        } catch {
            // Ignore cleanup errors.
        }

        localStreamRef.current = null;
        setLocalStream(null);
    }, []);

    const removePeerConnection = useCallback((peerUserId: string) => {
        const pc = peerConnectionsRef.current.get(peerUserId);
        if (pc) {
            try {
                pc.ontrack = null;
                pc.onicecandidate = null;
                pc.onconnectionstatechange = null;
                pc.oniceconnectionstatechange = null;
                pc.close();
            } catch {
                // Ignore connection cleanup errors.
            }
        }

        peerConnectionsRef.current.delete(peerUserId);
        pendingIceCandidatesRef.current.delete(peerUserId);
        remoteStreamsRef.current.delete(peerUserId);

        setConnectedPeers((prev) => {
            if (!prev.has(peerUserId)) return prev;
            const next = new Set(prev);
            next.delete(peerUserId);
            return next;
        });

        syncRemoteTiles();
    }, [syncRemoteTiles]);

    const closeAllPeerConnections = useCallback(() => {
        Array.from(peerConnectionsRef.current.keys()).forEach((peerUserId) => {
            removePeerConnection(peerUserId);
        });
    }, [removePeerConnection]);

    const shouldInitiateOfferForPeer = useCallback((peerUserId: string) => {
        if (!currentUserId || !peerUserId) return false;
        return String(currentUserId) < String(peerUserId);
    }, [currentUserId]);

    const ensureCallSocketReady = useCallback(async () => {
        if (callSocket.isConnected()) return true;
        if (!currentUserId) return false;

        try {
            const token = await SecureStore.getItemAsync('access_token');
            callSocket.connect(currentUserId, token || '');
        } catch {
            // Ignore token errors and re-check connection below.
        }

        for (let attempt = 0; attempt < 12; attempt += 1) {
            if (callSocket.isConnected()) return true;
            await new Promise((resolve) => setTimeout(resolve, 150));
        }

        return callSocket.isConnected();
    }, [currentUserId]);

    const relayToPeer = useCallback((targetUserId: string, type: GroupCallRelayType, payload: any) => {
        callSocket.emitGroupCallRelay({
            targetUserId,
            conversationId,
            type,
            payload,
        });
    }, [conversationId]);

    const setRemoteStreamForPeer = useCallback((peerUserId: string, stream: any) => {
        remoteStreamsRef.current.set(peerUserId, stream);
        syncRemoteTiles();
    }, [syncRemoteTiles]);

    const queuePendingIceCandidate = useCallback((peerUserId: string, candidate: any) => {
        const existing = pendingIceCandidatesRef.current.get(peerUserId) || [];
        existing.push(candidate);
        pendingIceCandidatesRef.current.set(peerUserId, existing);
    }, []);

    const flushPendingIceCandidates = useCallback(async (peerUserId: string, pc: any, webRtcModule: any) => {
        const queued = pendingIceCandidatesRef.current.get(peerUserId) || [];
        if (!queued.length) return;

        pendingIceCandidatesRef.current.set(peerUserId, []);

        for (const candidatePayload of queued) {
            if (!candidatePayload?.candidate) continue;

            try {
                await pc.addIceCandidate(new webRtcModule.RTCIceCandidate(candidatePayload));
            } catch {
                // Ignore malformed ICE candidates.
            }
        }
    }, []);

    const createPeerConnection = useCallback((peerUserId: string, webRtcModule: any) => {
        const existing = peerConnectionsRef.current.get(peerUserId);
        if (existing && existing.connectionState !== 'closed') {
            return existing;
        }

        const pc = new webRtcModule.RTCPeerConnection({
            iceServers: API_CONFIG.WEBRTC_ICE_SERVERS,
            sdpSemantics: 'unified-plan',
        });

        const stream = localStreamRef.current;
        if (stream) {
            stream.getTracks?.().forEach((track: any) => {
                pc.addTrack(track, stream);
            });
        }

        pc.onicecandidate = (event: any) => {
            if (!event?.candidate) return;
            const payload = event.candidate.toJSON ? event.candidate.toJSON() : event.candidate;
            relayToPeer(peerUserId, 'ice-candidate', payload);
        };

        pc.ontrack = (event: any) => {
            const incomingStream = event?.streams?.[0];
            if (incomingStream) {
                setRemoteStreamForPeer(peerUserId, incomingStream);
                return;
            }

            if (!event?.track) return;

            const existingStream = remoteStreamsRef.current.get(peerUserId) || new webRtcModule.MediaStream();
            const existingTrackIds = new Set((existingStream.getTracks?.() || []).map((track: any) => track?.id));
            if (!existingTrackIds.has(event.track.id)) {
                existingStream.addTrack?.(event.track);
            }

            setRemoteStreamForPeer(peerUserId, existingStream);
        };

        pc.onconnectionstatechange = () => {
            const state = pc.connectionState as string;

            if (state === 'connected') {
                setConnectedPeers((prev) => {
                    if (prev.has(peerUserId)) return prev;
                    const next = new Set(prev);
                    next.add(peerUserId);
                    return next;
                });

                if (!callStartedAtRef.current) {
                    startTimer(Date.now());
                }

                setStatusText('Đang trong cuộc gọi');
                return;
            }

            if (state === 'failed' || state === 'closed') {
                removePeerConnection(peerUserId);
                return;
            }

            if (state === 'disconnected') {
                setConnectedPeers((prev) => {
                    if (!prev.has(peerUserId)) return prev;
                    const next = new Set(prev);
                    next.delete(peerUserId);
                    return next;
                });
            }
        };

        peerConnectionsRef.current.set(peerUserId, pc);
        return pc;
    }, [relayToPeer, removePeerConnection, setRemoteStreamForPeer, startTimer]);

    const sendOfferToPeer = useCallback(async (peerUserId: string, webRtcModule: any) => {
        if (!peerUserId || peerUserId === currentUserId) return;

        const pc = createPeerConnection(peerUserId, webRtcModule);

        if (!shouldInitiateOfferForPeer(peerUserId)) {
            return;
        }

        try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            relayToPeer(peerUserId, 'offer', offer);
        } catch (error) {
            console.warn('[GroupCall] Failed to send offer:', error);
        }
    }, [createPeerConnection, currentUserId, relayToPeer, shouldInitiateOfferForPeer]);

    const handleGroupRelay = useCallback(async (payload: GroupCallRelayPayload) => {
        if (payload?.conversationId !== conversationId) return;

        const fromUserId = String(payload?.fromUserId || '');
        if (!fromUserId || fromUserId === currentUserId) return;

        const webRtcModule = getWebRTCModule();
        if (!webRtcModule) return;

        const pc = createPeerConnection(fromUserId, webRtcModule);

        if (payload.type === 'offer') {
            try {
                if (pc.signalingState === 'have-local-offer' && shouldInitiateOfferForPeer(fromUserId)) {
                    return;
                }

                if (pc.signalingState !== 'stable' && !shouldInitiateOfferForPeer(fromUserId)) {
                    await pc.setLocalDescription({ type: 'rollback' } as any).catch(() => undefined);
                }

                await pc.setRemoteDescription(new webRtcModule.RTCSessionDescription(payload.payload));
                await flushPendingIceCandidates(fromUserId, pc, webRtcModule);

                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                relayToPeer(fromUserId, 'answer', answer);
            } catch (error) {
                console.warn('[GroupCall] Failed to handle offer:', error);
            }
            return;
        }

        if (payload.type === 'answer') {
            try {
                if (pc.signalingState === 'have-local-offer') {
                    await pc.setRemoteDescription(new webRtcModule.RTCSessionDescription(payload.payload));
                    await flushPendingIceCandidates(fromUserId, pc, webRtcModule);
                }
            } catch (error) {
                console.warn('[GroupCall] Failed to handle answer:', error);
            }
            return;
        }

        if (payload.type === 'ice-candidate') {
            if (!payload.payload?.candidate) return;

            try {
                if (pc.remoteDescription && pc.remoteDescription.type) {
                    await pc.addIceCandidate(new webRtcModule.RTCIceCandidate(payload.payload));
                } else {
                    queuePendingIceCandidate(fromUserId, payload.payload);
                }
            } catch {
                queuePendingIceCandidate(fromUserId, payload.payload);
            }
        }
    }, [conversationId, createPeerConnection, currentUserId, flushPendingIceCandidates, queuePendingIceCandidate, relayToPeer, shouldInitiateOfferForPeer]);

    const handleExistingParticipants = useCallback((payload: { conversationId: string; participants: string[]; answerTime?: number }) => {
        if (payload?.conversationId !== conversationId) return;

        const webRtcModule = getWebRTCModule();
        if (!webRtcModule) return;

        if (payload.answerTime && Number(payload.answerTime) > 0) {
            startTimer(Number(payload.answerTime));
            setStatusText('Đang trong cuộc gọi');
        }

        payload.participants
            .filter((participantId) => participantId && participantId !== currentUserId)
            .forEach((participantId) => {
                void sendOfferToPeer(participantId, webRtcModule);
            });
    }, [conversationId, currentUserId, sendOfferToPeer, startTimer]);

    const handleNewPeer = useCallback((payload: { conversationId: string; userId: string }) => {
        if (payload?.conversationId !== conversationId) return;

        const peerUserId = String(payload?.userId || '');
        if (!peerUserId || peerUserId === currentUserId) return;

        const webRtcModule = getWebRTCModule();
        if (!webRtcModule) return;

        void sendOfferToPeer(peerUserId, webRtcModule);
    }, [conversationId, currentUserId, sendOfferToPeer]);

    const handlePeerLeft = useCallback((payload: { conversationId: string; userId: string }) => {
        if (payload?.conversationId !== conversationId) return;
        const peerUserId = String(payload?.userId || '');
        if (!peerUserId) return;

        removePeerConnection(peerUserId);
    }, [conversationId, removePeerConnection]);

    const cleanupResources = useCallback(() => {
        stopTimer();
        closeAllPeerConnections();
        stopLocalStream();
        remoteStreamsRef.current.clear();
        pendingIceCandidatesRef.current.clear();
        callStartedAtRef.current = 0;
        setCallSeconds(0);
        setConnectedPeers(new Set());
        setRemoteTiles([]);
    }, [closeAllPeerConnections, stopLocalStream, stopTimer]);

    const sendTerminateSignal = useCallback(() => {
        if (hasSentTerminateSignalRef.current || !conversationId) {
            return;
        }

        hasSentTerminateSignalRef.current = true;

        if (isInitiator) {
            callSocket.emitEndCall({
                targetUserId: '',
                conversationId,
                reason: 'hangup',
            });
            return;
        }

        callSocket.emitGroupCallLeave({ conversationId });
    }, [conversationId, isInitiator]);

    const leaveGroupCall = useCallback(() => {
        sendTerminateSignal();
        cleanupResources();
        goBackToConversation();
    }, [cleanupResources, goBackToConversation, sendTerminateSignal]);

    const handleGroupEnded = useCallback((payload: { conversationId?: string }) => {
        if (payload?.conversationId && payload.conversationId !== conversationId) return;

        cleanupResources();
        goBackToConversation();
    }, [cleanupResources, conversationId, goBackToConversation]);

    const getPeerName = useCallback((peerUserId: string) => {
        if (!peerUserId) return 'Thành viên';
        if (peerUserId === currentUserId) return 'Bạn';
        return peerProfiles[peerUserId]?.name || 'Thành viên';
    }, [currentUserId, peerProfiles]);

    const getPeerAvatar = useCallback((peerUserId: string) => {
        if (!peerUserId) return CHAT_AVATAR('member');
        return peerProfiles[peerUserId]?.avatar || CHAT_AVATAR(peerUserId);
    }, [peerProfiles]);

    useEffect(() => {
        let mounted = true;

        if (!conversationId) {
            appAlert('Không thể gọi', 'Thiếu conversationId.');
            goBackToConversation();
            return;
        }

        if (Platform.OS === 'web') {
            appAlert('Không hỗ trợ', 'Gọi nhóm chỉ hỗ trợ Android/iOS build native.');
            goBackToConversation();
            return;
        }

        if (!RTCView || !getWebRTCModule()) {
            appAlert(
                'WebRTC chưa sẵn sàng',
                'Thiếu native module. Hãy build lại ứng dụng bằng expo run:android hoặc expo run:ios.'
            );
            goBackToConversation();
            return;
        }

        const initialize = async () => {
            const socketReady = await ensureCallSocketReady();
            if (!socketReady) {
                appAlert('Không thể gọi', 'Kết nối socket cuộc gọi chưa sẵn sàng.');
                goBackToConversation();
                return;
            }

            const webRtcModule = getWebRTCModule();
            if (!webRtcModule) {
                appAlert('Không thể gọi', 'WebRTC module chưa sẵn sàng.');
                goBackToConversation();
                return;
            }

            try {
                const stream = await webRtcModule.mediaDevices.getUserMedia({
                    audio: true,
                    video: callType === 'video'
                        ? {
                            facingMode: 'user',
                            width: 640,
                            height: 480,
                            frameRate: 24,
                        }
                        : false,
                });

                if (!mounted) {
                    stream.getTracks?.().forEach((track: any) => track.stop?.());
                    return;
                }

                localStreamRef.current = stream;
                setLocalStream(stream);
                setIsVideoOff(callType === 'audio');
            } catch {
                appAlert('Không thể gọi', 'Không thể truy cập camera hoặc microphone.');
                goBackToConversation();
                return;
            }

            if (isInitiator) {
                setStatusText('Đang chờ thành viên tham gia...');
                callSocket.emitInitiateCall(
                    {
                        targetUserId: '',
                        conversationId,
                        callType,
                    },
                    (response) => {
                        if (!response?.success) {
                            appAlert('Không thể gọi', response?.error || 'Không thể khởi tạo cuộc gọi nhóm.');
                            leaveGroupCall();
                        }
                    }
                );
                return;
            }

            if (!autoAnswer) {
                return;
            }

            if (!callerId) {
                appAlert('Không thể vào cuộc gọi', 'Thiếu thông tin người gọi nhóm.');
                leaveGroupCall();
                return;
            }

            callSocket.emitAnswerCall(
                {
                    callerId,
                    conversationId,
                },
                (response) => {
                    if (!response?.success) {
                        appAlert('Không thể vào cuộc gọi', response?.error || 'Không thể tham gia cuộc gọi nhóm.');
                        leaveGroupCall();
                    }
                }
            );
        };

        callSocket.onGroupCallExistingParticipants(handleExistingParticipants);
        callSocket.onGroupCallNewPeer(handleNewPeer);
        callSocket.onGroupCallRelay(handleGroupRelay);
        callSocket.onGroupCallPeerLeft(handlePeerLeft);
        callSocket.onGroupCallEnded(handleGroupEnded);

        void initialize();

        return () => {
            mounted = false;
            callSocket.offGroupCallExistingParticipants(handleExistingParticipants);
            callSocket.offGroupCallNewPeer(handleNewPeer);
            callSocket.offGroupCallRelay(handleGroupRelay);
            callSocket.offGroupCallPeerLeft(handlePeerLeft);
            callSocket.offGroupCallEnded(handleGroupEnded);

            sendTerminateSignal();
            cleanupResources();
        };
    }, [
        RTCView,
        autoAnswer,
        callType,
        callerId,
        cleanupResources,
        conversationId,
        ensureCallSocketReady,
        goBackToConversation,
        handleExistingParticipants,
        handleGroupEnded,
        handleGroupRelay,
        handleNewPeer,
        handlePeerLeft,
        isInitiator,
        leaveGroupCall,
        sendTerminateSignal,
    ]);

    useEffect(() => {
        if (!conversationId) return;

        let mounted = true;

        const hydrateConversationMeta = async () => {
            try {
                const response = await conversationService.getById(conversationId);
                if (!mounted) return;

                const conversation = response?.data || response;
                const participants = Array.isArray(conversation?.participants)
                    ? conversation.participants
                    : [];

                const profileMap: PeerProfileMap = {};

                participants.forEach((participant: any, index: number) => {
                    const rawUser = participant?.user;
                    const userId = String(rawUser?._id || rawUser || '');
                    if (!userId) return;

                    const fullName = `${rawUser?.firstName || ''} ${rawUser?.lastName || ''}`.trim();
                    const nickName = typeof participant?.nickname === 'string' ? participant.nickname.trim() : '';

                    profileMap[userId] = {
                        name: nickName || fullName || rawUser?.username || `Thành viên ${index + 1}`,
                        avatar: rawUser?.avatar || CHAT_AVATAR(userId),
                    };
                });

                setPeerProfiles(profileMap);

                const groupDisplayName = String(
                    conversation?.nickname || conversation?.name || routeDisplayName || 'Nhóm chat'
                ).trim();

                if (groupDisplayName) {
                    setGroupName(groupDisplayName);
                }
            } catch {
                // Ignore metadata errors.
            }
        };

        void hydrateConversationMeta();

        return () => {
            mounted = false;
        };
    }, [conversationId, routeDisplayName]);

    const toggleMute = () => {
        const stream = localStreamRef.current;
        const track = stream?.getAudioTracks?.()[0];
        if (!track) return;

        track.enabled = !track.enabled;
        setIsMuted(!track.enabled);
    };

    const toggleVideo = () => {
        const stream = localStreamRef.current;
        const track = stream?.getVideoTracks?.()[0];
        if (!track) return;

        track.enabled = !track.enabled;
        setIsVideoOff(!track.enabled);
    };

    const switchCamera = () => {
        const stream = localStreamRef.current;
        const track = stream?.getVideoTracks?.()[0];
        if (track?._switchCamera) {
            track._switchCamera();
        }
    };

    const participantCount = connectedPeers.size + 1;
    const timerText = callStartedAtRef.current ? formatDuration(callSeconds) : '';
    const headerSubText = timerText || `${participantCount} người tham gia`;
    const localVideoVisible = isVideoCall && localStreamURL && !isVideoOff && !!RTCView;

    const renderRemoteTile = (tile: PeerTile, index: number) => {
        const peerName = getPeerName(tile.userId);
        const peerAvatar = getPeerAvatar(tile.userId);
        const streamURL = tile.stream?.toURL?.() || '';
        const showStream = Boolean(isVideoCall && streamURL && RTCView);

        return (
            <View
                key={`${tile.userId}-${index}`}
                style={[
                    styles.remoteTile,
                    remoteTiles.length <= 1 ? styles.remoteTileSingle : styles.remoteTileGrid,
                ]}
            >
                {showStream && RTCView ? (
                    <RTCView
                        streamURL={streamURL}
                        style={styles.remoteVideo}
                        objectFit="cover"
                        zOrder={0}
                    />
                ) : (
                    <View style={styles.avatarFallbackWrap}>
                        <Image source={{ uri: peerAvatar }} style={styles.remoteAvatarFallback} />
                    </View>
                )}

                <View style={styles.remoteBadge}>
                    <Text style={styles.remoteBadgeText} numberOfLines={1}>{peerName}</Text>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <LinearGradient colors={['#0b1220', '#111827', '#020617']} style={styles.gradientBg}>
                <View style={styles.topBar}>
                    <TouchableOpacity style={styles.topButton} onPress={leaveGroupCall}>
                        <Ionicons name="chevron-back" size={22} color="#fff" />
                    </TouchableOpacity>

                    <View style={styles.topCenter}>
                        <Text style={styles.topTitle} numberOfLines={1}>{groupName}</Text>
                        <Text style={styles.topSubtitle}>{headerSubText}</Text>
                    </View>

                    {isVideoCall ? (
                        <TouchableOpacity style={styles.topButton} onPress={switchCamera}>
                            <Ionicons name="camera-reverse" size={20} color="#fff" />
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.topButton} />
                    )}
                </View>

                <View style={styles.body}>
                    {remoteTiles.length > 0 ? (
                        <View style={styles.remoteGrid}>{remoteTiles.map(renderRemoteTile)}</View>
                    ) : (
                        <View style={styles.waitingContainer}>
                            <Image source={{ uri: getPeerAvatar(currentUserId) }} style={styles.waitingAvatar} />
                            <Text style={styles.waitingTitle}>{statusText}</Text>
                            <Text style={styles.waitingHint}>Mời thành viên vào cuộc gọi nhóm...</Text>
                        </View>
                    )}

                    {localVideoVisible && RTCView ? (
                        <View style={styles.localPreviewWrap}>
                            <RTCView
                                streamURL={localStreamURL}
                                style={styles.localPreviewVideo}
                                objectFit="cover"
                                mirror
                                zOrder={2}
                            />
                        </View>
                    ) : isVideoCall ? (
                        <View style={styles.localPreviewMuted}>
                            <Ionicons name="videocam-off" size={16} color="#fff" />
                        </View>
                    ) : null}
                </View>

                <View style={styles.bottomDock}>
                    <TouchableOpacity
                        style={[styles.controlButton, isMuted && styles.controlButtonActive]}
                        onPress={toggleMute}
                    >
                        <Ionicons name={isMuted ? 'mic-off' : 'mic'} size={20} color="#fff" />
                        <Text style={styles.controlText}>{isMuted ? 'Mở mic' : 'Tắt mic'}</Text>
                    </TouchableOpacity>

                    {isVideoCall ? (
                        <TouchableOpacity
                            style={[styles.controlButton, isVideoOff && styles.controlButtonActive]}
                            onPress={toggleVideo}
                        >
                            <Ionicons name={isVideoOff ? 'videocam-off' : 'videocam'} size={20} color="#fff" />
                            <Text style={styles.controlText}>{isVideoOff ? 'Mở cam' : 'Tắt cam'}</Text>
                        </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                        style={[styles.controlButton, isSpeakerOn && styles.controlButtonActive]}
                        onPress={() => setIsSpeakerOn((prev) => !prev)}
                    >
                        <Ionicons name={isSpeakerOn ? 'volume-high' : 'volume-mute'} size={20} color="#fff" />
                        <Text style={styles.controlText}>{isSpeakerOn ? 'Loa ngoài' : 'Tai nghe'}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={[styles.controlButton, styles.endButton]} onPress={leaveGroupCall}>
                        <Ionicons name="call" size={20} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} />
                        <Text style={styles.controlText}>{isInitiator ? 'Kết thúc' : 'Rời cuộc gọi'}</Text>
                    </TouchableOpacity>
                </View>
            </LinearGradient>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000',
    },
    gradientBg: {
        flex: 1,
    },
    topBar: {
        height: 58,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        marginTop: 4,
    },
    topButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(15,23,42,0.62)',
    },
    topCenter: {
        flex: 1,
        alignItems: 'center',
        marginHorizontal: 8,
    },
    topTitle: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
        maxWidth: '100%',
    },
    topSubtitle: {
        marginTop: 2,
        color: '#bfdbfe',
        fontSize: 12,
        fontWeight: '500',
    },
    body: {
        flex: 1,
        paddingHorizontal: 8,
        paddingTop: 8,
    },
    waitingContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    waitingAvatar: {
        width: 90,
        height: 90,
        borderRadius: 45,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.38)',
    },
    waitingTitle: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '700',
    },
    waitingHint: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '500',
    },
    remoteGrid: {
        flex: 1,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignContent: 'flex-start',
        gap: 8,
    },
    remoteTile: {
        borderRadius: 14,
        overflow: 'hidden',
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.32)',
        position: 'relative',
    },
    remoteTileSingle: {
        width: '100%',
        height: '100%',
    },
    remoteTileGrid: {
        width: '48%',
        height: 190,
    },
    remoteVideo: {
        width: '100%',
        height: '100%',
    },
    avatarFallbackWrap: {
        width: '100%',
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
    },
    remoteAvatarFallback: {
        width: 76,
        height: 76,
        borderRadius: 38,
    },
    remoteBadge: {
        position: 'absolute',
        left: 8,
        bottom: 8,
        backgroundColor: 'rgba(0,0,0,0.54)',
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: 4,
        maxWidth: '85%',
    },
    remoteBadgeText: {
        color: '#fff',
        fontSize: 11,
        fontWeight: '600',
    },
    localPreviewWrap: {
        position: 'absolute',
        right: 16,
        top: 14,
        width: 96,
        height: 142,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.4)',
        overflow: 'hidden',
        backgroundColor: '#020617',
    },
    localPreviewVideo: {
        width: '100%',
        height: '100%',
    },
    localPreviewMuted: {
        position: 'absolute',
        right: 16,
        top: 16,
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(2,6,23,0.75)',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.44)',
    },
    bottomDock: {
        marginHorizontal: 10,
        marginBottom: 12,
        borderRadius: 24,
        backgroundColor: 'rgba(2,6,23,0.72)',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.24)',
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    controlButton: {
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 72,
        gap: 6,
        borderRadius: 16,
        paddingHorizontal: 8,
        paddingVertical: 8,
        backgroundColor: 'rgba(255,255,255,0.14)',
    },
    controlButtonActive: {
        backgroundColor: '#1d4ed8',
    },
    endButton: {
        backgroundColor: '#ef4444',
    },
    controlText: {
        color: '#e2e8f0',
        fontSize: 11,
        fontWeight: '600',
    },
});
