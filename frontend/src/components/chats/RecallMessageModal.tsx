"use client";
import React, { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  IconButton,
  Button,
  Radio,
  RadioGroup,
  FormControlLabel,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { Socket } from "socket.io-client";

export type RecallType = "SELF" | "EVERYONE";

interface RecallMessageModalProps {
  open: boolean;
  onClose: () => void;
  messageId: string;
  conversationId: string;
  isSender: boolean; // Có phải người gửi tin nhắn không
  socketChat: Socket | null;
}

export default function RecallMessageModal({
  open,
  onClose,
  messageId,
  conversationId,
  isSender,
  socketChat,
}: RecallMessageModalProps) {
  const [recallType, setRecallType] = useState<RecallType>("SELF");
  const [isLoading, setIsLoading] = useState(false);

  const handleClose = () => {
    setRecallType("SELF");
    onClose();
  };

  const handleRecall = async () => {
    if (!socketChat) return;

    setIsLoading(true);
    try {
      socketChat.emit("message:recall", {
        messageId,
        conversationId,
        recallType,
      });

      setTimeout(() => {
        setIsLoading(false);
        handleClose();
      }, 300);
    } catch (error) {
      console.error("Failed to recall message:", error);
      setIsLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2,
          maxWidth: 400,
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          position: "relative",
          pb: 1,
          pt: 2,
        }}
      >
        <Typography fontWeight={600} fontSize={18}>
          Bạn muốn gỡ tin nhắn này ở đâu?
        </Typography>
        <IconButton
          size="small"
          onClick={handleClose}
          sx={{ position: "absolute", right: 8, top: 8 }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: 1, pb: 2 }}>
        <RadioGroup
          value={recallType}
          onChange={(e) => setRecallType(e.target.value as RecallType)}
        >
          {/* Option 1: Thu hồi phía mình */}
          <Box
            onClick={() => setRecallType("SELF")}
            sx={{
              border:
                recallType === "SELF"
                  ? "2px solid #1877f2"
                  : "1px solid #dadde1",
              borderRadius: 2,
              p: 2,
              mb: 1.5,
              cursor: "pointer",
              bgcolor: recallType === "SELF" ? "#e7f3ff" : "transparent",
              "&:hover": { bgcolor: recallType === "SELF" ? "#e7f3ff" : "#f5f5f5" },
            }}
          >
            <FormControlLabel
              value="SELF"
              control={
                <Radio
                  sx={{
                    color: "#65676b",
                    "&.Mui-checked": { color: "#1877f2" },
                  }}
                />
              }
              label={
                <Box>
                  <Typography fontWeight={600} fontSize={15}>
                    Gỡ ở phía bạn
                  </Typography>
                  <Typography fontSize={13} color="#65676b">
                    Tin nhắn này sẽ bị gỡ với bạn. Những người khác trong đoạn
                    chat vẫn có thể xem được.
                  </Typography>
                </Box>
              }
              sx={{ alignItems: "flex-start", m: 0, width: "100%" }}
            />
          </Box>

          {/* Option 2: Thu hồi với mọi người (chỉ người gửi mới được) */}
          <Box
            onClick={() => isSender && setRecallType("EVERYONE")}
            sx={{
              border:
                recallType === "EVERYONE"
                  ? "2px solid #1877f2"
                  : "1px solid #dadde1",
              borderRadius: 2,
              p: 2,
              cursor: isSender ? "pointer" : "not-allowed",
              opacity: isSender ? 1 : 0.5,
              bgcolor: recallType === "EVERYONE" ? "#e7f3ff" : "transparent",
              "&:hover": {
                bgcolor:
                  isSender && recallType !== "EVERYONE" ? "#f5f5f5" : undefined,
              },
            }}
          >
            <FormControlLabel
              value="EVERYONE"
              disabled={!isSender}
              control={
                <Radio
                  sx={{
                    color: "#65676b",
                    "&.Mui-checked": { color: "#1877f2" },
                  }}
                />
              }
              label={
                <Box>
                  <Typography
                    fontWeight={600}
                    fontSize={15}
                    color={isSender ? "inherit" : "#65676b"}
                  >
                    Thu hồi với mọi người
                  </Typography>
                  <Typography fontSize={13} color="#65676b">
                    {isSender
                      ? "Tin nhắn này sẽ bị thu hồi với tất cả mọi người trong đoạn chat. Họ vẫn có thể thấy là bạn đã thu hồi tin nhắn."
                      : "Chỉ người gửi mới có thể thu hồi tin nhắn với mọi người."}
                  </Typography>
                </Box>
              }
              sx={{ alignItems: "flex-start", m: 0, width: "100%" }}
            />
          </Box>
        </RadioGroup>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
        <Button
          onClick={handleClose}
          variant="outlined"
          sx={{
            flex: 1,
            borderRadius: 2,
            textTransform: "none",
            fontWeight: 600,
            color: "#050505",
            borderColor: "#dadde1",
            "&:hover": { bgcolor: "#f0f2f5", borderColor: "#dadde1" },
          }}
        >
          Hủy
        </Button>
        <Button
          onClick={handleRecall}
          variant="contained"
          disabled={isLoading}
          sx={{
            flex: 1,
            borderRadius: 2,
            textTransform: "none",
            fontWeight: 600,
            bgcolor: "#1877f2",
            "&:hover": { bgcolor: "#166fe5" },
          }}
        >
          {isLoading ? "Đang xử lý..." : "Gỡ"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
