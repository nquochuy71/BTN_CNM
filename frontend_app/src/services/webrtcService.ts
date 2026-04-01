import { API_CONFIG } from '../config/api.config';
import { CallType } from '../types/call';

type MediaStreamLike = {
  getTracks: () => Array<{ stop: () => void }>;
  getAudioTracks: () => Array<{ enabled: boolean }>;
  getVideoTracks: () => Array<{ enabled: boolean; _switchCamera?: () => void }>;
  release?: (releaseTracks?: boolean) => void;
};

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
  onLocalStream?: (stream: MediaStreamLike) => void;
  onRemoteStream?: (stream: MediaStreamLike) => void;
  onConnectionStateChange?: (state: ConnectionState) => void;
  onIceCandidate?: (candidate: IceCandidatePayload) => void;
}

export class WebRTCService {
  private peerConnection: any | null = null;
  private localStream: MediaStreamLike | null = null;
  private remoteStream: MediaStreamLike | null = null;
  private handlers: WebRTCEventHandlers = {};
  private pendingRemoteCandidates: IceCandidatePayload[] = [];
  private remoteDescriptionSet = false;
  private readonly handleTrackEvent = (event: any) => {
    const [stream] = event.streams || [];
    if (stream) {
      this.remoteStream = stream;
      this.handlers.onRemoteStream?.(stream);
    }
  };

  private readonly handleIceCandidateEvent = (event: any) => {
    if (event.candidate) {
      const payload = event.candidate.toJSON ? event.candidate.toJSON() : event.candidate;
      this.handlers.onIceCandidate?.(payload);
    }
  };

  private readonly handleConnectionStateEvent = () => {
    const state = this.peerConnection?.connectionState as ConnectionState;
    if (!state) return;
    this.handlers.onConnectionStateChange?.(state);
  };

  setEventHandlers(handlers: WebRTCEventHandlers) {
    this.handlers = handlers;
  }

  async initialize(callType: CallType = 'video') {
    await this.createLocalStream(callType);
    this.createPeerConnection();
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

    const { RTCPeerConnection } = getWebRTCModule();

    this.peerConnection = new RTCPeerConnection({
      iceServers: API_CONFIG.WEBRTC_ICE_SERVERS,
    });

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        this.peerConnection?.addTrack(track, this.localStream as any);
      });
    }

    const peer = this.peerConnection as any;
    peer.ontrack = this.handleTrackEvent;
    peer.onicecandidate = this.handleIceCandidateEvent;
    peer.onconnectionstatechange = this.handleConnectionStateEvent;
  }

  async createOffer(): Promise<SessionDescriptionPayload> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection is not initialized');
    }

    const offer = await this.peerConnection.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: true,
    });

    await this.peerConnection.setLocalDescription(offer);

    return {
      type: offer.type,
      sdp: offer.sdp,
    };
  }

  async createAnswer(): Promise<SessionDescriptionPayload> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection is not initialized');
    }

    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);

    return {
      type: answer.type,
      sdp: answer.sdp,
    };
  }

  async setRemoteDescription(sdp: SessionDescriptionPayload) {
    if (!this.peerConnection) {
      throw new Error('PeerConnection is not initialized');
    }

    const { RTCSessionDescription } = getWebRTCModule();
    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(sdp));
    this.remoteDescriptionSet = true;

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

    const { RTCIceCandidate } = getWebRTCModule();
    await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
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
      const peer = this.peerConnection as any;
      peer.ontrack = null;
      peer.onicecandidate = null;
      peer.onconnectionstatechange = null;
      this.peerConnection.close();
      this.peerConnection = null;
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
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
