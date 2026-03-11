/* eslint-disable react-hooks/set-state-in-effect */
import { Avatar, Box, Dialog, IconButton, Typography } from '@mui/material';
import React, { useEffect, useRef, useState } from 'react'
import MicIcon from '@mui/icons-material/Mic';
import MicOffIcon from '@mui/icons-material/MicOff';
import CallEndIcon from '@mui/icons-material/CallEnd';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff';

interface VideoCallDialogProps {
  open: boolean;
  onClose: () => void;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  connectionState: string
  calleeName: string;
  calleeAvatar: string;
  onEndCall: () => void;
  onToggleMic: () => boolean | undefined;
  onToggleCamera: () => boolean | undefined;
}

// Format time as MM:SS
const formatCallTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export default function VideoCallDialog({
  open,
  onClose,
  localStream,
  remoteStream,
  connectionState,
  calleeName,
  calleeAvatar,
  onEndCall,
  onToggleMic,
  onToggleCamera,
}: VideoCallDialogProps) {
  // Refs cho video elements
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isCameraOff, setIsCameraOff] = useState<boolean>(false);

  // Call timer
  const [callDuration, setCallDuration] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);

  // Start timer only when call is connected (callee accepted)
  useEffect(() => {
    if (open && connectionState === "connected") {
      // Only start timer when connected
      if (!startTimeRef.current) {
        startTimeRef.current = Date.now();
      }
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setCallDuration(elapsed);
      }, 1000);
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open, connectionState]);

  // Reset timer when dialog closes
  useEffect(() => {
    if (!open) {
      startTimeRef.current = 0;
      setCallDuration(0);
    }
  }, [open]);
  useEffect(() => {
    if (!localStream) return;
    if (isCameraOff) return; // Không cần attach stream khi camera tắt

    // Đợi React render xong để ref sẵn sàng
    const attachStream = () => {
      if (localVideoRef.current) {
        console.log('Setting local stream to video element:', localStream);
        localVideoRef.current.srcObject = localStream;
        // Đảm bảo video play (một số browser cần gọi thủ công)
        localVideoRef.current.play().catch(err => {
          console.log('Local video autoplay failed:', err);
        });
      } else {
        // Ref chưa sẵn sàng, thử lại sau frame tiếp theo
        console.log('Local stream not ready, retrying...', { hasRef: !!localVideoRef.current, hasStream: !!localStream });
        requestAnimationFrame(attachStream);
      }
    };

    requestAnimationFrame(attachStream);
  }, [localStream, isCameraOff]); // Thêm isCameraOff để re-attach khi bật lại camera

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      console.log('Setting remote stream to video element:', remoteStream);
      remoteVideoRef.current.srcObject = remoteStream;
      // Đảm bảo video play
      remoteVideoRef.current.play().catch(err => {
        console.log('Remote video autoplay failed:', err);
      });
    } else {
      console.log('Remote stream not ready:', { hasRef: !!remoteVideoRef.current, hasStream: !!remoteStream });
    }
  }, [remoteStream]);
  const handleToggleMic = () => {
    const result = onToggleMic();
    setIsMuted(!result);
  };
  const handleToggleCamera = () => {
    const result = onToggleCamera();
    setIsCameraOff(!result);
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth={false}
      fullScreen
      PaperProps={{
        sx: { bgcolor: "#1a1a2e", color: "white" },
      }}
    >
      <Box
        sx={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* Call Info Header - Top Center */}
        <Box
          sx={{
            position: "absolute",
            top: 20,
            left: "50%",
            transform: "translateX(-50%)",
            bgcolor: "rgba(0,0,0,0.6)",
            px: 3,
            py: 1.5,
            borderRadius: 3,
            textAlign: "center",
            backdropFilter: "blur(10px)",
            border: "1px solid rgba(255,255,255,0.1)",
          }}
        >
          <Typography variant="h6" fontWeight={600}>
            {calleeName}
          </Typography>
          <Typography variant="body2" color="#4CAF50" fontWeight={500}>
            {callDuration ? formatCallTime(callDuration) : "Đang gọi..."}
          </Typography>
          {connectionState !== "connected" && (
            <Typography variant="caption" color="gray">
              {connectionState === "connecting" ? "Đang kết nối..." : "Đang gọi..."}
            </Typography>
          )}
        </Box>

        {/* Remote Video - Full Screen */}
        {remoteStream ? (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ) : (
          // Hiển thị avatar khi chưa có video
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
            }}
          >
            <Avatar
              src={calleeAvatar}
              sx={{ width: 150, height: 150 }}
            />
            <Typography variant="h5">{calleeName}</Typography>
            <Typography color="gray">
              {connectionState === "connecting"
                ? "Đang kết nối..."
                : connectionState === "connected"
                  ? "Đã kết nối"
                  : "Đang gọi..."}
            </Typography>
          </Box>
        )}
        {/* Local Video - Picture-in-Picture như Messenger */}
        <Box
          sx={{
            position: "absolute",
            top: 20,
            right: 20,
            width: 200,
            height: 280,
            borderRadius: 3,
            overflow: "hidden",
            bgcolor: "#333",
            border: "3px solid rgba(255,255,255,0.3)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
          }}
        >
          {localStream && !isCameraOff ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted // Mute local để không bị echo
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: "scaleX(-1)", // Mirror effect
              }}
            />
          ) : (
            <Box
              sx={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor: "#1a1a2e",
              }}
            >
              <VideocamOffIcon sx={{ fontSize: 48, color: "#666" }} />
            </Box>
          )}
        </Box>
        {/* Controls */}
        <Box
          sx={{
            position: "absolute",
            bottom: 40,
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            gap: 3,
          }}
        >
          {/* Toggle Mic */}
          <IconButton
            onClick={handleToggleMic}
            sx={{
              bgcolor: isMuted ? "#ff4444" : "rgba(255,255,255,0.2)",
              color: "white",
              width: 56,
              height: 56,
              "&:hover": { bgcolor: isMuted ? "#cc0000" : "rgba(255,255,255,0.3)" },
            }}
          >
            {isMuted ? <MicOffIcon /> : <MicIcon />}
          </IconButton>
          {/* End Call */}
          <IconButton
            onClick={onEndCall}
            sx={{
              bgcolor: "#ff4444",
              color: "white",
              width: 56,
              height: 56,
              "&:hover": { bgcolor: "#cc0000" },
            }}
          >
            <CallEndIcon />
          </IconButton>
          {/* Toggle Camera */}
          <IconButton
            onClick={handleToggleCamera}
            sx={{
              bgcolor: isCameraOff ? "#ff4444" : "rgba(255,255,255,0.2)",
              color: "white",
              width: 56,
              height: 56,
              "&:hover": { bgcolor: isCameraOff ? "#cc0000" : "rgba(255,255,255,0.3)" },
            }}
          >
            {isCameraOff ? <VideocamOffIcon /> : <VideocamIcon />}
          </IconButton>
        </Box>
      </Box>
    </Dialog>
  );
}