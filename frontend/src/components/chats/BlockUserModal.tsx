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
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import BlockIcon from "@mui/icons-material/Block";
import MessageIcon from "@mui/icons-material/Message";
import FacebookIcon from "@mui/icons-material/Facebook";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { Socket } from "socket.io-client";

export type BlockType = "MESSAGE_ONLY" | "FULL_BLOCK";

interface BlockUserModalProps {
  open: boolean;
  onClose: () => void;
  targetUserName: string;
  targetUserId: string;
  currentUserId: string;
  socketRelationship: Socket | null;
}

type ModalStep = "choose" | "confirm_message" | "confirm_facebook";

export default function BlockUserModal({
  open,
  onClose,
  targetUserName,
  targetUserId,
  currentUserId,
  socketRelationship,
}: BlockUserModalProps) {
  const [step, setStep] = useState<ModalStep>("choose");
  const [isLoading, setIsLoading] = useState(false);

  const handleClose = () => {
    setStep("choose");
    onClose();
  };

  const handleSelectBlockType = (type: BlockType) => {
    if (type === "MESSAGE_ONLY") {
      setStep("confirm_message");
    } else {
      setStep("confirm_facebook");
    }
  };

  const handleConfirmBlock = async (blockType: BlockType) => {
    if (!socketRelationship) return;

    setIsLoading(true);
    try {
      socketRelationship.emit("user:block", {
        userId: currentUserId,
        blockedUserId: targetUserId,
        blockType: blockType,
      });

      // Đóng modal sau khi block thành công
      setTimeout(() => {
        setIsLoading(false);
        handleClose();
      }, 500);
    } catch (error) {
      console.error("Failed to block user:", error);
      setIsLoading(false);
    }
  };

  // Modal 1: Choose block type
  const renderChooseModal = () => (
    <Dialog
      open={open && step === "choose"}
      onClose={handleClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2,
          maxWidth: 450,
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
        <Typography fontWeight={600} fontSize={20}>
          Chặn {targetUserName}
        </Typography>
        <IconButton
          size="small"
          onClick={handleClose}
          sx={{ position: "absolute", right: 8, top: 8 }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: 0, pb: 2 }}>
        <List sx={{ py: 0 }}>
          {/* Option 1: Block messages only */}
          <ListItemButton
            onClick={() => handleSelectBlockType("MESSAGE_ONLY")}
            sx={{
              borderRadius: 2,
              mb: 1,
              border: "1px solid #e4e6eb",
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 48 }}>
              <Box
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  bgcolor: "#e4e6eb",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MessageIcon sx={{ color: "#050505" }} />
              </Box>
            </ListItemIcon>
            <ListItemText
              primary={
                <Typography fontWeight={600} fontSize={15}>
                  Chặn tin nhắn và cuộc gọi
                </Typography>
              }
              secondary={
                <Typography fontSize={13} color="#65676b" sx={{ mt: 0.5 }}>
                  • Tài khoản của bạn sẽ không nhận được tin nhắn hoặc cuộc gọi
                  từ tài khoản của Họ.
                  <br />
                  • Tài khoản này sẽ không bị chặn trên Facebook. Bạn vẫn có thể
                  xem viết, bình luận và danh sách cái tài liên Facebook.
                  <br />• Nếu tham gia cùng nhóm hoặc phòng họp mặt, bạn và tài
                  khoản này vẫn có thể nhìn thấy công nhau trò chuyện với nhau.
                </Typography>
              }
            />
            <ChevronRightIcon sx={{ color: "#65676b" }} />
          </ListItemButton>

          {/* Option 2: Full block (Facebook style) */}
          <ListItemButton
            onClick={() => handleSelectBlockType("FULL_BLOCK")}
            sx={{
              borderRadius: 2,
              border: "1px solid #e4e6eb",
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 48 }}>
              <Box
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  bgcolor: "#e4e6eb",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <FacebookIcon sx={{ color: "#050505" }} />
              </Box>
            </ListItemIcon>
            <ListItemText
              primary={
                <Typography fontWeight={600} fontSize={15}>
                  Chặn trên Facebook
                </Typography>
              }
              secondary={
                <Typography fontSize={13} color="#65676b" sx={{ mt: 0.5 }}>
                  • Nếu các bạn là bạn bè, việc chặn Họ cũng sẽ hủy kết bạn với
                  Họ.
                  <br />• Tin nhắn và cuộc gọi của Họ cũng sẽ bị chặn.
                </Typography>
              }
            />
            <ChevronRightIcon sx={{ color: "#65676b" }} />
          </ListItemButton>
        </List>

        <Typography
          sx={{
            textAlign: "center",
            mt: 2,
            color: "#1877f2",
            fontSize: 14,
            cursor: "pointer",
            "&:hover": { textDecoration: "underline" },
          }}
        >
          Tìm hiểu thêm về tính năng chặn
        </Typography>
      </DialogContent>
    </Dialog>
  );

  // Modal 2: Confirm block messages
  const renderConfirmMessageModal = () => (
    <Dialog
      open={open && step === "confirm_message"}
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
        <Typography fontWeight={600} fontSize={20}>
          Block {targetUserName}?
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
        <Typography textAlign="center" color="#65676b" fontSize={15}>
          Bạn sẽ không nhận được tin nhắn hay cuộc gọi của họ trên Messenger.
        </Typography>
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
          onClick={() => handleConfirmBlock("MESSAGE_ONLY")}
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
          {isLoading ? "Đang chặn..." : "Chặn"}
        </Button>
      </DialogActions>
    </Dialog>
  );

  // Modal 3: Confirm full block (Facebook)
  const renderConfirmFacebookModal = () => (
    <Dialog
      open={open && step === "confirm_facebook"}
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
        <Typography fontWeight={600} fontSize={20}>
          Chặn trên Facebook?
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
        <Typography textAlign="center" color="#65676b" fontSize={15}>
          Bạn và {targetUserName} sẽ không phải là bạn bè trên Facebook. Tin
          nhắn và cuộc gọi của {targetUserName} cũng sẽ bị chặn.
        </Typography>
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
          onClick={() => handleConfirmBlock("FULL_BLOCK")}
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
          {isLoading ? "Đang chặn..." : "Chặn"}
        </Button>
      </DialogActions>
    </Dialog>
  );

  return (
    <>
      {renderChooseModal()}
      {renderConfirmMessageModal()}
      {renderConfirmFacebookModal()}
    </>
  );
}
