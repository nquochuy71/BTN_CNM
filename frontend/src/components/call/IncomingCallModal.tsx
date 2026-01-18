import { Avatar, Box, Dialog, DialogContent, IconButton, Typography } from '@mui/material';
import React, { useEffect, useRef } from 'react'
import CallIcon from '@mui/icons-material/Call';
import CallEndIcon from '@mui/icons-material/CallEnd';
import VideocamIcon from '@mui/icons-material/Videocam';

interface IncomingCallModalProps {
  open: boolean;
  callerName: string;
  callerAvatar: string;
  callType: "video" | "audio";
  onAnswer: () => void;
  onReject: () => void;
}

function IncomingCallModal({
  open,
  callerName,
  callerAvatar,
  callType,
  onAnswer,
  onReject,
}: IncomingCallModalProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Play ringtone when modal opens
  useEffect(() => {
    if (open) {
      audioRef.current = new Audio('/call.mp3');
      audioRef.current.loop = true;
      audioRef.current.play().catch(err => console.error('Failed to play ringtone:', err));
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
    }

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [open]);

  return (
    <Dialog
      open={open}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: {
          bgcolor: "#1a1a2e",
          color: "white",
          borderRadius: 3,
        },
      }}
    >
      <DialogContent>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            py: 4,
            gap: 2,
          }}
        >
          {/* Avatar với animation */}
          <Box
            sx={{
              position: "relative",
              "&::before": {
                content: '""',
                position: "absolute",
                top: -15,
                left: -15,
                right: -15,
                bottom: -15,
                borderRadius: "50%",
                border: "4px solid #4CAF50",
                animation: "pulse 1.5s infinite",
              },
              "&::after": {
                content: '""',
                position: "absolute",
                top: -10,
                left: -10,
                right: -10,
                bottom: -10,
                borderRadius: "50%",
                border: "3px solid #4CAF50",
                animation: "pulse 1.5s infinite 0.5s",
              },
              "@keyframes pulse": {
                "0%": { transform: "scale(1)", opacity: 1 },
                "100%": { transform: "scale(1.4)", opacity: 0 },
              },
            }}
          >
            <Avatar
              src={callerAvatar}
              sx={{ width: 120, height: 120 }}
            />
          </Box>
          <Typography variant="h5" fontWeight={600}>
            {callerName}
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            {callType === "video" && <VideocamIcon sx={{ color: "#4CAF50" }} />}
            <Typography color="#4CAF50" fontSize={16} fontWeight={500}>
              {callType === "video" ? "Cuộc gọi video đến" : "Cuộc gọi thoại đến"}
            </Typography>
          </Box>
          {/* Buttons */}
          <Box sx={{ display: "flex", gap: 6, mt: 3 }}>
            {/* Từ chối */}
            <Box sx={{ textAlign: "center" }}>
              <IconButton
                onClick={onReject}
                sx={{
                  bgcolor: "#ff4444",
                  color: "white",
                  width: 64,
                  height: 64,
                  "&:hover": { bgcolor: "#cc0000" },
                }}
              >
                <CallEndIcon fontSize="large" />
              </IconButton>
              <Typography variant="body2" mt={1}>
                Từ chối
              </Typography>
            </Box>
            {/* Bắt máy */}
            <Box sx={{ textAlign: "center" }}>
              <IconButton
                onClick={onAnswer}
                sx={{
                  bgcolor: "#4CAF50",
                  color: "white",
                  width: 64,
                  height: 64,
                  "&:hover": { bgcolor: "#388E3C" },
                }}
              >
                <CallIcon fontSize="large" />
              </IconButton>
              <Typography variant="body2" mt={1}>
                Bắt máy
              </Typography>
            </Box>
          </Box>
        </Box>
      </DialogContent>
    </Dialog>
  );
}

export default IncomingCallModal