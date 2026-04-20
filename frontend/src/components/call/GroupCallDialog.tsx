/* eslint-disable react-hooks/exhaustive-deps */
"use client";
import { Avatar, Box, Dialog, IconButton, Typography, Tooltip } from '@mui/material';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import MicIcon from '@mui/icons-material/Mic';
import MicOffIcon from '@mui/icons-material/MicOff';
import CallEndIcon from '@mui/icons-material/CallEnd';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff';
import ExitToAppIcon from '@mui/icons-material/ExitToApp';
import { Socket } from 'socket.io-client';

// STUN servers for NAT traversal
const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

interface Participant {
  _id: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  avatar?: string;
}

interface GroupCallDialogProps {
  open: boolean;
  onClose: () => void;
  socketCall: Socket;
  localStream: MediaStream | null;
  conversationId: string;
  userId: string;
  isInitiator: boolean;
  participants: Participant[]; // All group members info for display
  groupName: string;
  groupAvatar?: string;
  callType: 'video' | 'audio';
  answerTime?: number; // Synced call start time from backend
}

// Format time as MM:SS
const formatCallTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export default function GroupCallDialog({
  open,
  onClose,
  socketCall,
  localStream,
  conversationId,
  userId,
  isInitiator,
  participants,
  groupName,
  groupAvatar,
  callType,
  answerTime: initialAnswerTime,
}: GroupCallDialogProps) {
  // Peer connections: userId -> RTCPeerConnection
  const peerConnections = useRef<Map<string, RTCPeerConnection>>(new Map());
  // Remote streams: userId -> MediaStream
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());
  // Connected peers
  const [connectedPeers, setConnectedPeers] = useState<Set<string>>(new Set());

  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  // Call timer
  const [callDuration, setCallDuration] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const answerTimeRef = useRef<number>(initialAnswerTime || 0);

  // Local video ref
  const localVideoRef = useRef<HTMLVideoElement>(null);
  // Remote video refs
  const remoteVideoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  // Track active peers for cleanup
  const activePeersRef = useRef<Set<string>>(new Set());
  // Queue ICE candidates that arrive before remote description is set
  const pendingIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  // Get participant info by userId
  const getParticipantInfo = useCallback((uid: string): Participant => {
    return participants.find(p => p._id === uid) || { _id: uid, username: 'Unknown' };
  }, [participants]);

  const getDisplayName = useCallback((uid: string): string => {
    const p = getParticipantInfo(uid);
    if (p.firstName || p.lastName) {
      return `${p.firstName || ''} ${p.lastName || ''}`.trim();
    }
    return p.username || 'Unknown';
  }, [getParticipantInfo]);

  const queuePendingIceCandidate = useCallback((peerUserId: string, candidate: RTCIceCandidateInit) => {
    const existing = pendingIceCandidatesRef.current.get(peerUserId) || [];
    existing.push(candidate);
    pendingIceCandidatesRef.current.set(peerUserId, existing);
  }, []);

  const flushPendingIceCandidates = useCallback(async (peerUserId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceCandidatesRef.current.get(peerUserId) || [];
    if (!queued.length) return;

    pendingIceCandidatesRef.current.set(peerUserId, []);

    for (const candidatePayload of queued) {
      if (!candidatePayload?.candidate) continue;

      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidatePayload));
      } catch (error) {
        console.warn(`[GroupCall] Failed to flush ICE candidate for ${peerUserId}:`, error);
      }
    }
  }, []);

  // Create peer connection for a specific user
  const createPeerForUser = useCallback((targetUserId: string): RTCPeerConnection => {
    const existing = peerConnections.current.get(targetUserId);
    if (existing && existing.connectionState !== 'closed') {
      return existing;
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);

    // Add local tracks
    if (localStream) {
      localStream.getTracks().forEach(track => {
        pc.addTrack(track, localStream);
      });
    }

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socketCall.emit('group-call:relay', {
          targetUserId,
          conversationId,
          type: 'ice-candidate',
          payload: event.candidate.toJSON(),
        });
      }
    };

    // Handle remote stream
    pc.ontrack = (event) => {
      const incomingStream = event.streams?.[0];
      console.log(`[GroupCall] Received track from ${targetUserId}`, incomingStream);

      if (incomingStream) {
        setRemoteStreams(prev => {
          const newMap = new Map(prev);
          newMap.set(targetUserId, incomingStream);
          return newMap;
        });
        return;
      }

      if (!event.track) return;

      setRemoteStreams(prev => {
        const newMap = new Map(prev);
        const existingStream = newMap.get(targetUserId) || new MediaStream();
        const existingTrackIds = new Set((existingStream.getTracks() || []).map(track => track.id));
        if (!existingTrackIds.has(event.track.id)) {
          existingStream.addTrack(event.track);
        }
        newMap.set(targetUserId, existingStream);
        return newMap;
      });
    };

    // Handle connection state changes
    pc.onconnectionstatechange = () => {
      console.log(`[GroupCall] Connection to ${targetUserId}: ${pc.connectionState}`);
      if (pc.connectionState === 'connected') {
        setConnectedPeers(prev => new Set([...prev, targetUserId]));
        // Start timer on first connection
        if (!answerTimeRef.current) {
          answerTimeRef.current = Date.now();
        }
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        setConnectedPeers(prev => {
          const next = new Set(prev);
          next.delete(targetUserId);
          return next;
        });
      }
    };

    peerConnections.current.set(targetUserId, pc);
    activePeersRef.current.add(targetUserId);
    return pc;
  }, [localStream, socketCall, conversationId]);

  // Send offer to a specific user
  // To avoid glare (both peers creating offers), only the peer with smaller userId creates the offer
  const sendOfferTo = useCallback(async (targetUserId: string) => {
    // Only create offer if my userId is smaller (consistent rule to prevent glare)
    if (userId >= targetUserId) {
      console.log(`[GroupCall] Skipping offer to ${targetUserId} (waiting for their offer)`);
      // Still create peer connection to be ready for incoming offer
      createPeerForUser(targetUserId);
      return;
    }

    const pc = createPeerForUser(targetUserId);
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketCall.emit('group-call:relay', {
        targetUserId,
        conversationId,
        type: 'offer',
        payload: offer,
      });
      console.log(`[GroupCall] Sent offer to ${targetUserId}`);
    } catch (error) {
      console.error(`[GroupCall] Error creating offer for ${targetUserId}:`, error);
    }
  }, [createPeerForUser, socketCall, conversationId, userId]);

  // Handle incoming relay message
  const handleRelay = useCallback(async (data: { fromUserId: string; conversationId: string; type: string; payload: any }) => {
    if (data.conversationId !== conversationId) return;
    const { fromUserId, type, payload } = data;
    const shouldCreateOffer = userId < fromUserId;

    if (type === 'offer') {
      console.log(`[GroupCall] Received offer from ${fromUserId}`);
      const pc = createPeerForUser(fromUserId);
      try {
        if (pc.signalingState === 'have-local-offer' && shouldCreateOffer) {
          // Keep local-offer side unchanged to avoid glare deadlock.
          return;
        }

        if (pc.signalingState !== 'stable' && !shouldCreateOffer) {
          await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit).catch(() => undefined);
        }

        await pc.setRemoteDescription(new RTCSessionDescription(payload));
        await flushPendingIceCandidates(fromUserId, pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socketCall.emit('group-call:relay', {
          targetUserId: fromUserId,
          conversationId,
          type: 'answer',
          payload: answer,
        });
        console.log(`[GroupCall] Sent answer to ${fromUserId}`);
      } catch (error) {
        console.error(`[GroupCall] Error handling offer from ${fromUserId}:`, error);
      }
    } else if (type === 'answer') {
      console.log(`[GroupCall] Received answer from ${fromUserId}`);
      const pc = peerConnections.current.get(fromUserId);
      if (pc) {
        try {
          // Only set answer if we're in the correct state (have-local-offer)
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload));
            await flushPendingIceCandidates(fromUserId, pc);
            console.log(`[GroupCall] Set answer from ${fromUserId}, state: ${pc.signalingState}`);
          } else {
            console.warn(`[GroupCall] Ignoring answer from ${fromUserId}, wrong state: ${pc.signalingState}`);
          }
        } catch (error) {
          console.error(`[GroupCall] Error setting answer from ${fromUserId}:`, error);
        }
      }
    } else if (type === 'ice-candidate') {
      const pc = peerConnections.current.get(fromUserId);
      if (pc) {
        if (!payload?.candidate) return;

        try {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(payload));
          } else {
            queuePendingIceCandidate(fromUserId, payload);
          }
        } catch (error) {
          queuePendingIceCandidate(fromUserId, payload);
          console.error(`[GroupCall] Error adding ICE from ${fromUserId}:`, error);
        }
      }
    }
  }, [conversationId, createPeerForUser, flushPendingIceCandidates, queuePendingIceCandidate, socketCall, userId]);

  // Handle new peer joining
  const handleNewPeer = useCallback((data: { conversationId: string; userId: string }) => {
    if (data.conversationId !== conversationId) return;
    console.log(`[GroupCall] New peer joined: ${data.userId}`);
    // Create offer to the new peer
    sendOfferTo(data.userId);
  }, [conversationId, sendOfferTo]);

  // Handle peer leaving
  const handlePeerLeft = useCallback((data: { conversationId: string; userId: string }) => {
    if (data.conversationId !== conversationId) return;
    console.log(`[GroupCall] Peer left: ${data.userId}`);

    // Close and cleanup peer connection
    const pc = peerConnections.current.get(data.userId);
    if (pc) {
      pc.close();
      peerConnections.current.delete(data.userId);
    }
    pendingIceCandidatesRef.current.delete(data.userId);
    activePeersRef.current.delete(data.userId);

    setRemoteStreams(prev => {
      const newMap = new Map(prev);
      newMap.delete(data.userId);
      return newMap;
    });
    setConnectedPeers(prev => {
      const next = new Set(prev);
      next.delete(data.userId);
      return next;
    });
  }, [conversationId]);

  // Handle call ended by initiator
  const handleCallEnded = useCallback((data: { conversationId: string; endedBy: string }) => {
    if (data.conversationId !== conversationId) return;
    console.log(`[GroupCall] Call ended by ${data.endedBy}`);
    cleanupAndClose();
  }, [conversationId]);

  // Handle existing participants when joining
  const handleExistingParticipants = useCallback((data: { conversationId: string; participants: string[]; answerTime?: number }) => {
    if (data.conversationId !== conversationId) return;
    console.log(`[GroupCall] Existing participants:`, data.participants);

    if (data.answerTime) {
      answerTimeRef.current = data.answerTime;
    }

    // Send offer to each existing participant
    for (const existingUserId of data.participants) {
      if (existingUserId !== userId) {
        sendOfferTo(existingUserId);
      }
    }
  }, [conversationId, userId, sendOfferTo]);

  // Cleanup all peer connections
  const cleanupAllPeers = useCallback(() => {
    peerConnections.current.forEach((pc) => {
      pc.close();
    });
    peerConnections.current.clear();
    pendingIceCandidatesRef.current.clear();
    activePeersRef.current.clear();
    setRemoteStreams(new Map());
    setConnectedPeers(new Set());
  }, []);

  // Cleanup and close dialog
  const cleanupAndClose = useCallback(() => {
    cleanupAllPeers();
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    answerTimeRef.current = 0;
    setCallDuration(0);
    onClose();
  }, [cleanupAllPeers, onClose]);

  // Register socket listeners
  useEffect(() => {
    if (!open || !socketCall) return;

    socketCall.on('group-call:relay', handleRelay);
    socketCall.on('group-call:new-peer', handleNewPeer);
    socketCall.on('group-call:peer-left', handlePeerLeft);
    socketCall.on('group-call:ended', handleCallEnded);
    socketCall.on('group-call:existing-participants', handleExistingParticipants);

    return () => {
      socketCall.off('group-call:relay', handleRelay);
      socketCall.off('group-call:new-peer', handleNewPeer);
      socketCall.off('group-call:peer-left', handlePeerLeft);
      socketCall.off('group-call:ended', handleCallEnded);
      socketCall.off('group-call:existing-participants', handleExistingParticipants);
    };
  }, [open, socketCall, handleRelay, handleNewPeer, handlePeerLeft, handleCallEnded, handleExistingParticipants]);

  // Note: call:answer is emitted by the parent page (handleAnswerCall)
  // GroupCallDialog only handles signaling relay events

  // Set local video
  useEffect(() => {
    if (!localStream || !open || isCameraOff) return;
    const attach = () => {
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStream;
        localVideoRef.current.play().catch(() => { });
      } else {
        requestAnimationFrame(attach);
      }
    };
    requestAnimationFrame(attach);
  }, [localStream, open, isCameraOff]);

  // Attach remote streams to video elements
  useEffect(() => {
    remoteStreams.forEach((stream, peerId) => {
      const videoEl = remoteVideoRefs.current.get(peerId);
      if (videoEl && videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
        videoEl.play().catch(() => { });
      }
    });
  }, [remoteStreams]);

  // Call timer
  useEffect(() => {
    if (!open) return;
    if (connectedPeers.size > 0 || answerTimeRef.current) {
      if (!answerTimeRef.current) {
        answerTimeRef.current = Date.now();
      }
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - answerTimeRef.current) / 1000);
        setCallDuration(elapsed);
      }, 1000);
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open, connectedPeers.size]);

  // Reset when closed
  useEffect(() => {
    if (!open) {
      cleanupAllPeers();
      answerTimeRef.current = 0;
      setCallDuration(0);
      setIsMuted(false);
      setIsCameraOff(false);
    }
  }, [open, cleanupAllPeers]);

  // End call (only initiator can end for everyone)
  const handleEndCallForAll = () => {
    socketCall.emit('call:end', {
      targetUserId: '', // not needed for group
      conversationId,
    });
    cleanupAndClose();
  };

  // Leave call (non-initiator or anyone wanting to leave)
  const handleLeaveCall = () => {
    socketCall.emit('group-call:leave', { conversationId });
    cleanupAndClose();
  };

  const handleToggleMic = () => {
    if (!localStream) return;
    const audioTrack = localStream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setIsMuted(!audioTrack.enabled);
    }
  };

  const handleToggleCamera = () => {
    if (!localStream) return;
    const videoTrack = localStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsCameraOff(!videoTrack.enabled);
    }
  };

  // Build the list of active video tiles
  const activePeerIds = Array.from(remoteStreams.keys());
  const totalTiles = activePeerIds.length + 1; // +1 for local

  // Grid layout: adapt columns based on number of participants
  const getGridCols = (count: number) => {
    if (count <= 1) return 1;
    if (count <= 4) return 2;
    if (count <= 9) return 3;
    return 4;
  };

  const gridCols = getGridCols(totalTiles);

  return (
    <Dialog
      open={open}
      maxWidth={false}
      fullScreen
      PaperProps={{ sx: { bgcolor: '#1a1a2e', color: 'white' } }}
    >
      <Box sx={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            py: 1.5,
            px: 3,
            bgcolor: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(10px)',
            zIndex: 10,
          }}
        >
          {groupAvatar && <Avatar src={groupAvatar} sx={{ width: 36, height: 36 }} />}
          <Box sx={{ textAlign: 'center' }}>
            <Typography variant="subtitle1" fontWeight={600}>
              {groupName}
            </Typography>
            <Typography variant="caption" color="#4CAF50">
              {callDuration > 0 ? formatCallTime(callDuration) : `${connectedPeers.size + 1} người tham gia`}
            </Typography>
          </Box>
        </Box>

        {/* Video Grid */}
        <Box
          sx={{
            flex: 1,
            display: 'grid',
            gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
            gap: 0.5,
            p: 0.5,
            overflow: 'hidden',
          }}
        >
          {/* Local video (self) */}
          <Box
            sx={{
              position: 'relative',
              bgcolor: '#111',
              borderRadius: 2,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 0,
            }}
          >
            {localStream && !isCameraOff ? (
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transform: 'scaleX(-1)',
                }}
              />
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                <Avatar
                  src={getParticipantInfo(userId).avatar}
                  sx={{ width: 80, height: 80 }}
                />
                {isCameraOff && (
                  <VideocamOffIcon sx={{ fontSize: 24, color: '#666' }} />
                )}
              </Box>
            )}
            <Box
              sx={{
                position: 'absolute',
                bottom: 8,
                left: 8,
                bgcolor: 'rgba(0,0,0,0.6)',
                px: 1.5,
                py: 0.5,
                borderRadius: 1,
              }}
            >
              <Typography variant="caption" fontWeight={500}>
                Bạn {isInitiator ? '(Host)' : ''}
              </Typography>
            </Box>
            {isMuted && (
              <Box
                sx={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  bgcolor: '#ff4444',
                  borderRadius: '50%',
                  width: 28,
                  height: 28,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MicOffIcon sx={{ fontSize: 16 }} />
              </Box>
            )}
          </Box>

          {/* Remote videos */}
          {activePeerIds.map((peerId) => {
            const peerInfo = getParticipantInfo(peerId);
            const stream = remoteStreams.get(peerId);
            const hasVideo = stream?.getVideoTracks().some(t => t.enabled);

            return (
              <Box
                key={peerId}
                sx={{
                  position: 'relative',
                  bgcolor: '#111',
                  borderRadius: 2,
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: 0,
                }}
              >
                {stream && hasVideo ? (
                  <video
                    ref={(el) => {
                      if (el) remoteVideoRefs.current.set(peerId, el);
                    }}
                    autoPlay
                    playsInline
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                    <Avatar
                      src={peerInfo.avatar}
                      sx={{ width: 80, height: 80 }}
                    />
                  </Box>
                )}
                <Box
                  sx={{
                    position: 'absolute',
                    bottom: 8,
                    left: 8,
                    bgcolor: 'rgba(0,0,0,0.6)',
                    px: 1.5,
                    py: 0.5,
                    borderRadius: 1,
                  }}
                >
                  <Typography variant="caption" fontWeight={500}>
                    {getDisplayName(peerId)}
                  </Typography>
                </Box>
              </Box>
            );
          })}

          {/* Placeholder tiles for participants not yet connected */}
          {participants
            .filter(p => p._id !== userId && !remoteStreams.has(p._id))
            .slice(0, connectedPeers.size === 0 ? 8 : 0) // Show placeholders only when waiting
            .map((p) => (
              <Box
                key={p._id}
                sx={{
                  position: 'relative',
                  bgcolor: '#1a1a2e',
                  borderRadius: 2,
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(255,255,255,0.1)',
                  minHeight: 0,
                }}
              >
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, opacity: 0.5 }}>
                  <Avatar src={p.avatar} sx={{ width: 60, height: 60 }} />
                  <Typography variant="caption" color="gray">
                    Đang chờ...
                  </Typography>
                </Box>
              </Box>
            ))}
        </Box>

        {/* Controls */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            py: 2,
            bgcolor: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(10px)',
          }}
        >
          {/* Toggle Mic */}
          <Tooltip title={isMuted ? 'Bật mic' : 'Tắt mic'}>
            <IconButton
              onClick={handleToggleMic}
              sx={{
                bgcolor: isMuted ? '#ff4444' : 'rgba(255,255,255,0.2)',
                color: 'white',
                width: 56,
                height: 56,
                '&:hover': { bgcolor: isMuted ? '#cc0000' : 'rgba(255,255,255,0.3)' },
              }}
            >
              {isMuted ? <MicOffIcon /> : <MicIcon />}
            </IconButton>
          </Tooltip>

          {/* Toggle Camera */}
          <Tooltip title={isCameraOff ? 'Bật camera' : 'Tắt camera'}>
            <IconButton
              onClick={handleToggleCamera}
              sx={{
                bgcolor: isCameraOff ? '#ff4444' : 'rgba(255,255,255,0.2)',
                color: 'white',
                width: 56,
                height: 56,
                '&:hover': { bgcolor: isCameraOff ? '#cc0000' : 'rgba(255,255,255,0.3)' },
              }}
            >
              {isCameraOff ? <VideocamOffIcon /> : <VideocamIcon />}
            </IconButton>
          </Tooltip>

          {/* End Call / Leave Call */}
          {isInitiator ? (
            <Tooltip title="Kết thúc cuộc gọi cho tất cả">
              <IconButton
                onClick={handleEndCallForAll}
                sx={{
                  bgcolor: '#ff4444',
                  color: 'white',
                  width: 56,
                  height: 56,
                  '&:hover': { bgcolor: '#cc0000' },
                }}
              >
                <CallEndIcon />
              </IconButton>
            </Tooltip>
          ) : (
            <Tooltip title="Rời cuộc gọi">
              <IconButton
                onClick={handleLeaveCall}
                sx={{
                  bgcolor: '#ff4444',
                  color: 'white',
                  width: 56,
                  height: 56,
                  '&:hover': { bgcolor: '#cc0000' },
                }}
              >
                <ExitToAppIcon />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      </Box>
    </Dialog>
  );
}
