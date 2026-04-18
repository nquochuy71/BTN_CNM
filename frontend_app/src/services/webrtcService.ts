import { API_CONFIG } from '../config/api.config';
import { CallType } from '../types/call';

const getWebRTCModule = () => {
  try {
    return require('react-native-webrtc');
  } catch {
    throw new Error('WebRTC native module not found. Please use development build and rebuild app.');
  }
};

type IceCandidatePayload = {
  candidate?: string;
  sdpMLineIndex?: number | null;
  sdpMid?: string | null;
};

type SessionDescriptionPayload = {
  type: string | null;
  sdp: string;
};

type ConnectionState = 'new' | 'connecting' | 'connected' | 'disconnected' | 'failed' | 'closed';

interface WebRTCEventHandlers {
  onLocalStream?: (stream: any) => void;
  onRemoteStream?: (stream: any) => void;
  onConnectionStateChange?: (state: ConnectionState) => void;
  onIceCandidate?: (candidate: IceCandidatePayload) => void;
}

export class WebRTCService {
  private peerConnection: any | null = null;
  private localStream: any | null = null;
  private remoteStream: any | null = null;
  private handlers: WebRTCEventHandlers = {};
  private pendingRemoteCandidates: IceCandidatePayload[] = [];
  private remoteDescriptionSet = false;
  private currentCallType: CallType = 'video';

  private updateRemoteStream(stream: any) {
    if (!stream) return;
    this.remoteStream = stream;
    this.handlers.onRemoteStream?.(stream);
  }

  private mapIceToConnectionState(iceState: string): ConnectionState | null {
    switch (iceState) {
      case 'connected':
      case 'completed':
        return 'connected';
      case 'failed':
        return 'failed';
      case 'disconnected':
        return 'disconnected';
      case 'closed':
        return 'closed';
      default:
        return null;
    }
  }

  setEventHandlers(handlers: WebRTCEventHandlers) {
    this.handlers = handlers;
  }

  async initialize(callType: CallType = 'video') {
    this.currentCallType = callType;
    await this.createLocalStream(callType);
    this.createPeerConnection();
  }

  private tryResolveRemoteStreamFromPeerConnection(pc: any): boolean {
    if (!pc) return false;

    const remoteStreams = pc.getRemoteStreams?.();
    if (remoteStreams && remoteStreams.length > 0) {
      this.updateRemoteStream(remoteStreams[0]);
      return true;
    }

    const receiverTracks = (pc.getReceivers?.() || [])
      .map((receiver: any) => receiver?.track)
      .filter((track: any) => track && track.readyState !== 'ended');

    if (receiverTracks.length === 0) {
      return false;
    }

    const { MediaStream } = getWebRTCModule();
    const stream = this.remoteStream || new MediaStream();
    const existingTrackIds = new Set((stream.getTracks?.() || []).map((track: any) => track?.id));

    for (const track of receiverTracks) {
      if (!existingTrackIds.has(track.id) && stream.addTrack) {
        stream.addTrack(track);
      }
    }

    this.updateRemoteStream(stream);
    return true;
  }

  private async createLocalStream(callType: CallType) {
    if (this.localStream) {
      this.handlers.onLocalStream?.(this.localStream);
      return;
    }

    const { mediaDevices } = getWebRTCModule();
    const stream = await mediaDevices.getUserMedia({
      audio: true,
      video:
        callType === 'video'
          ? {
              frameRate: 24,
              facingMode: 'user',
              width: 640,
              height: 480,
            }
          : false,
    });

    this.localStream = stream;
    this.handlers.onLocalStream?.(stream);
  }

  private createPeerConnection() {
    if (this.peerConnection) return;

    const { RTCPeerConnection, MediaStream } = getWebRTCModule();

    this.peerConnection = new RTCPeerConnection({
      iceServers: API_CONFIG.WEBRTC_ICE_SERVERS,
      sdpSemantics: 'unified-plan',
    });

    // ---- Add local tracks to peer connection ----
    // react-native-webrtc v124 ONLY has addTrack (no addStream)
    if (this.localStream) {
      const tracks = this.localStream.getTracks();
      console.log('[WebRTC] Adding', tracks.length, 'local tracks to PC');
      for (const track of tracks) {
        this.peerConnection.addTrack(track, this.localStream);
      }

      if (this.peerConnection.getSenders?.().length === 0 && this.peerConnection.addStream) {
        // Some native builds still behave better with Plan-B style stream attachment.
        this.peerConnection.addStream(this.localStream);
      }
    }

    const pc = this.peerConnection;
    let syntheticRemoteStream: any | null = null;

    const getOrCreateSyntheticRemoteStream = () => {
      if (!syntheticRemoteStream) {
        syntheticRemoteStream = new MediaStream();
      }
      return syntheticRemoteStream;
    };

    const applyRemoteStreamFallback = () => {
      if ((this as any).tryResolveRemoteStreamFromPeerConnection) {
        (this as any).tryResolveRemoteStreamFromPeerConnection(pc);
      } else {
        const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
        for (const transceiver of transceivers) {
          if (transceiver.receiver && transceiver.receiver.track) {
            // Found a track, but we'd need to bind it.
            // On RNWebRTC, we'll wait for the track event, unless we manually put it in synthetic stream.
          }
        }
      }
    };

    const handleTrack = (event: any) => {
      console.log('[WebRTC] track event:',
        'streams:', event.streams?.length,
        'track kind:', event.track?.kind,
        'track id:', event.track?.id
      );

      if (event.streams && event.streams.length > 0) {
        const stream = event.streams[0];
        console.log('[WebRTC] Got remote stream from event.streams[0],',
          'id:', stream?.id,
          'reactTag:', stream?._reactTag,
          'tracks:', stream?.getTracks?.()?.length,
          'toURL:', stream?.toURL?.()
        );
        this.updateRemoteStream(stream);
        return;
      }

      if (event.track) {
        const stream = this.remoteStream || getOrCreateSyntheticRemoteStream();
        const existingTrackIds = (stream?.getTracks?.() || []).map((track: any) => track?.id);
        if (!existingTrackIds.includes(event.track.id) && stream?.addTrack) {
          stream.addTrack(event.track);
        }

        this.updateRemoteStream(stream);
        return;
      }

      console.log('[WebRTC] track event had no streams, trying fallback getRemoteStreams()');
      applyRemoteStreamFallback();
    };

    const handleIceCandidate = (event: any) => {
      if (event.candidate) {
        const payload = event.candidate.toJSON ? event.candidate.toJSON() : event.candidate;
        this.handlers.onIceCandidate?.(payload);
      }
    };

    const handleConnectionState = () => {
      const state = pc.connectionState as ConnectionState;
      console.log('[WebRTC] connectionState:', state);

      if (state === 'connected') {
        applyRemoteStreamFallback();
      }

      if (state) {
        this.handlers.onConnectionStateChange?.(state);
      }
    };

    const handleIceConnectionState = () => {
      const iceState = pc.iceConnectionState as string;
      console.log('[WebRTC] iceConnectionState:', iceState);

      if (iceState === 'connected' || iceState === 'completed') {
        applyRemoteStreamFallback();
      }

      const mapped = this.mapIceToConnectionState(iceState);
      if (mapped) {
        this.handlers.onConnectionStateChange?.(mapped);
      }
    };

    if (typeof pc.addEventListener === 'function') {
      pc.addEventListener('track', handleTrack);
      pc.addEventListener('icecandidate', handleIceCandidate);
      pc.addEventListener('connectionstatechange', handleConnectionState);
      pc.addEventListener('iceconnectionstatechange', handleIceConnectionState);
    } else {
      // Fallback for environments exposing only on* handlers.
      pc.ontrack = handleTrack;
      pc.onicecandidate = handleIceCandidate;
      pc.onconnectionstatechange = handleConnectionState;
      pc.oniceconnectionstatechange = handleIceConnectionState;
    }

    // Legacy Plan-B compatibility path for some Android builds.
    pc.onaddstream = (event: any) => {
      console.log('[WebRTC] addstream event detected');
      if (event?.stream) {
        this.updateRemoteStream(event.stream);
      } else {
        applyRemoteStreamFallback();
      }
    };

    console.log('[WebRTC] PeerConnection created, ICE servers:', API_CONFIG.WEBRTC_ICE_SERVERS.length);
  }

  async createOffer(): Promise<SessionDescriptionPayload> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection is not initialized');
    }

    const offer = await this.peerConnection.createOffer();

    await this.peerConnection.setLocalDescription(offer);
    console.log('[WebRTC] Offer created, type:', offer.type);

    return {
      type: offer.type,
      sdp: offer.sdp,
    };
  }

  async createAnswer(): Promise<SessionDescriptionPayload> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection is not initialized');
    }

    console.log('[WebRTC] Creating answer...');
    try {
      const answer = await this.peerConnection.createAnswer();
      console.log('[WebRTC] Answer created, setting local description...');
      await this.peerConnection.setLocalDescription(answer);
      console.log('[WebRTC] Answer created, type:', answer.type);

      return {
        type: answer.type,
        sdp: answer.sdp,
      };
    } catch (err: any) {
      console.error('[WebRTC] Error in createAnswer:', err);
      // We don't have direct socket access here easily without cyclic imports,
      // so throw the error up to the UI to handle it.
      throw err;
    }
  }

  async setRemoteDescription(sdp: SessionDescriptionPayload) {
    if (!this.peerConnection) {
      throw new Error('PeerConnection is not initialized');
    }

    const { RTCSessionDescription } = getWebRTCModule();
    const normalizedSdp = {
      type: sdp?.type,
      sdp: sdp?.sdp,
    };

    console.log('[WebRTC] Setting remote description, type:', normalizedSdp.type);

    try {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(normalizedSdp));
      this.remoteDescriptionSet = true;
    } catch (err: any) {
      console.error('[WebRTC] Error in setRemoteDescription:', err);
      throw err;
    }

    console.log('[WebRTC] Remote description set. Processing', this.pendingRemoteCandidates.length, 'pending ICE candidates');

    if (this.pendingRemoteCandidates.length > 0) {
      const candidates = [...this.pendingRemoteCandidates];
      this.pendingRemoteCandidates = [];

      for (const candidate of candidates) {
        await this.addRemoteIceCandidate(candidate);
      }
    }
  }

  async addRemoteIceCandidate(candidate: IceCandidatePayload) {
    if (!this.peerConnection) {
      return;
    }

    if (!this.remoteDescriptionSet) {
      this.pendingRemoteCandidates.push(candidate);
      return;
    }

    if (!candidate?.candidate) {
      return;
    }

    const normalizedCandidate = {
      candidate: candidate?.candidate,
      sdpMLineIndex: candidate?.sdpMLineIndex,
      sdpMid: candidate?.sdpMid,
      usernameFragment: (candidate as any)?.usernameFragment,
    };

    const { RTCIceCandidate } = getWebRTCModule();
    await this.peerConnection.addIceCandidate(new RTCIceCandidate(normalizedCandidate));
  }

  toggleAudio(): boolean {
    if (!this.localStream) return false;

    const track = this.localStream.getAudioTracks()[0];
    if (!track) return false;

    track.enabled = !track.enabled;
    return !track.enabled;
  }

  toggleVideo(): boolean {
    if (!this.localStream) return false;

    const track = this.localStream.getVideoTracks()[0];
    if (!track) return false;

    track.enabled = !track.enabled;
    return !track.enabled;
  }

  switchCamera() {
    const track = this.localStream?.getVideoTracks()[0];
    if (track?._switchCamera) {
      track._switchCamera();
    }
  }

  getLocalStream() {
    return this.localStream;
  }

  getRemoteStream() {
    return this.remoteStream;
  }

  cleanup() {
    if (this.peerConnection) {
      const pc = this.peerConnection as any;
      pc.ontrack = null;
      pc.onaddstream = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.oniceconnectionstatechange = null;
      this.peerConnection.close();
      this.peerConnection = null;
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach((track: any) => track.stop());
      this.localStream.release?.(true);
      this.localStream = null;
    }

    if (this.remoteStream) {
      this.remoteStream.release?.();
      this.remoteStream = null;
    }

    this.pendingRemoteCandidates = [];
    this.remoteDescriptionSet = false;
    this.handlers = {};
  }
}
