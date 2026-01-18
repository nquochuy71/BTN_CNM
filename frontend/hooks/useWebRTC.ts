// ===== useWebRTC.ts =====
import { useRef, useState, useCallback } from "react";
// STUN + TURN servers - TURN cần thiết cho NAT traversal (one-way audio fix)
const ICE_SERVERS = {
    iceServers: [
        // STUN servers của Google
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
        { urls: "stun:stun.l.google.com:5349" },
        { urls: "stun:stun1.l.google.com:3478" },
        { urls: "stun:stun1.l.google.com:5349" },
        { urls: "stun:stun2.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:5349" },
        { urls: "stun:stun3.l.google.com:3478" },
        { urls: "stun:stun3.l.google.com:5349" },
        { urls: "stun:stun4.l.google.com:19302" },
        { urls: "stun:stun4.l.google.com:5349" },
    ],
};
export function useWebRTC() {
    // === STATE ===
    const [localStream, setLocalStream] = useState<MediaStream | null>(null);
    const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
    const [connectionState, setConnectionState] = useState<string>("new");

    // === REFS ===
    const peerConnection = useRef<RTCPeerConnection | null>(null);
    const localStreamRef = useRef<MediaStream | null>(null); // Ref để tránh stale closure
    // === 1. Lấy camera/microphone của user ===
    const startLocalStream = useCallback(async (video: boolean = true) => {
        try {
            // STEP 1: Request permission FIRST với basic constraints
            // Điều này đảm bảo browser hiển thị permission prompt
            const initialStream = await navigator.mediaDevices.getUserMedia({
                video: video
                    ? { width: { ideal: 1280 }, height: { ideal: 720 } }
                    : false,
                audio: true,
            });

            console.log("Permission granted! Initial stream:", initialStream);

            // STEP 2: Sau khi có permission, enumerate devices để tìm camera thật
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoDevices = devices.filter((d) => d.kind === "videoinput");
            console.log(
                "Available cameras:",
                videoDevices.map((d) => ({ label: d.label, id: d.deviceId })),
            );

            // Tìm camera thật (không chứa "OBS" hoặc "Virtual")
            const realCamera = videoDevices.find(
                (d) =>
                    !d.label.toLowerCase().includes("obs") &&
                    !d.label.toLowerCase().includes("virtual"),
            );

            // STEP 3: Nếu tìm thấy camera thật khác, switch sang camera đó
            let finalStream = initialStream;
            if (
                video &&
                realCamera &&
                initialStream.getVideoTracks()[0]?.label !== realCamera.label
            ) {
                console.log("Switching to real camera:", realCamera.label);
                // Dừng stream cũ
                initialStream.getTracks().forEach((track) => track.stop());

                // Lấy stream với camera thật
                finalStream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        deviceId: { exact: realCamera.deviceId },
                        width: { ideal: 1280 },
                        height: { ideal: 720 },
                    },
                    audio: true,
                });
            }

            // Log camera đang dùng
            const videoTrack = finalStream.getVideoTracks()[0];
            console.log("Video track label:", videoTrack?.label);
            console.log("Video track settings:", videoTrack?.getSettings());

            localStreamRef.current = finalStream; // Luôn update ref
            setLocalStream(finalStream);
            return finalStream;
        } catch (error) {
            console.error("Error accessing media devices:", error);
            throw error;
        }
    }, []);
    // === 2. Tạo RTCPeerConnection ===
    const createPeerConnection = useCallback(
        (onIceCandidate: (candidate: RTCIceCandidate) => void) => {
            // Tạo connection với STUN servers
            const pc = new RTCPeerConnection(ICE_SERVERS);
            // Event: Khi tìm được ICE candidate mới
            pc.onicecandidate = (event) => {
                if (event.candidate) {
                    console.log("New ICE candidate:", event.candidate);
                    onIceCandidate(event.candidate);
                }
            };
            // Event: Khi nhận được remote stream
            pc.ontrack = (event) => {
                console.log("Received remote track:", event.streams[0]);
                setRemoteStream(event.streams[0]);
            };
            // Event: Khi trạng thái kết nối thay đổi
            pc.onconnectionstatechange = () => {
                console.log("Connection state:", pc.connectionState);
                setConnectionState(pc.connectionState);
            };
            peerConnection.current = pc;
            return pc;
        },
        [],
    );
    // === 3. Thêm local stream vào connection ===
    const addLocalStream = useCallback((stream: MediaStream) => {
        if (!peerConnection.current) return;

        stream.getTracks().forEach((track) => {
            peerConnection.current!.addTrack(track, stream);
        });
    }, []);
    // === 4. Tạo Offer (Caller làm) ===
    const createOffer = useCallback(async () => {
        if (!peerConnection.current) throw new Error("No peer connection");

        const offer = await peerConnection.current.createOffer();
        await peerConnection.current.setLocalDescription(offer);

        console.log("Created offer:", offer);
        return offer;
    }, []);
    // === 5. Set Remote Offer và tạo Answer (Callee làm) ===
    const createAnswer = useCallback(
        async (offer: RTCSessionDescriptionInit) => {
            if (!peerConnection.current) throw new Error("No peer connection");

            // Set offer từ caller làm remote description
            await peerConnection.current.setRemoteDescription(offer);

            // Tạo answer
            const answer = await peerConnection.current.createAnswer();
            await peerConnection.current.setLocalDescription(answer);

            console.log("Created answer:", answer);
            return answer;
        },
        [],
    );
    // === 6. Set Answer (Caller làm sau khi nhận answer) ===
    const setRemoteAnswer = useCallback(
        async (answer: RTCSessionDescriptionInit) => {
            if (!peerConnection.current) throw new Error("No peer connection");

            await peerConnection.current.setRemoteDescription(answer);
            console.log("Remote answer set");
        },
        [],
    );
    // === 7. Thêm ICE Candidate từ remote ===
    const addIceCandidate = useCallback(
        async (candidate: RTCIceCandidateInit) => {
            if (!peerConnection.current) return;

            try {
                await peerConnection.current.addIceCandidate(candidate);
                console.log("Added ICE candidate");
            } catch (error) {
                console.error("Error adding ICE candidate:", error);
            }
        },
        [],
    );
    // === 8. Kết thúc cuộc gọi ===
    const endCall = useCallback(() => {
        // Dừng tất cả tracks
        localStream?.getTracks().forEach((track) => track.stop());
        remoteStream?.getTracks().forEach((track) => track.stop());

        // Đóng connection
        peerConnection.current?.close();
        peerConnection.current = null;

        setLocalStream(null);
        setRemoteStream(null);
        setConnectionState("closed");
    }, [localStream, remoteStream]);
    // === 9. Toggle Mute Mic ===
    const toggleMic = useCallback(() => {
        if (!localStream) return;

        const audioTrack = localStream.getAudioTracks()[0];
        if (audioTrack) {
            audioTrack.enabled = !audioTrack.enabled;
            return audioTrack.enabled;
        }
        return false;
    }, [localStream]);
    // === 10. Toggle Camera ===
    const toggleCamera = useCallback(() => {
        if (!localStream) return;

        const videoTrack = localStream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            return videoTrack.enabled;
        }
        return false;
    }, [localStream]);
    return {
        // State
        localStream,
        localStreamRef, // Ref để dùng trong closures
        remoteStream,
        connectionState,

        // Methods
        startLocalStream,
        createPeerConnection,
        addLocalStream,
        createOffer,
        createAnswer,
        setRemoteAnswer,
        addIceCandidate,
        endCall,
        toggleMic,
        toggleCamera,
    };
}