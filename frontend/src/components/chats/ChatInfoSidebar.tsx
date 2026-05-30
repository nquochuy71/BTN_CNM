"use client";
import React, { useState, useEffect } from "react";
import {
  Box,
  Avatar,
  Typography,
  IconButton,
  Collapse,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Dialog,
  DialogTitle,
  DialogContent,
  TextField,
  InputAdornment,
  Switch,
  Divider,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import TuneIcon from "@mui/icons-material/Tune";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import SecurityIcon from "@mui/icons-material/Security";
import PaletteIcon from "@mui/icons-material/Palette";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import EditIcon from "@mui/icons-material/Edit";
import CheckIcon from "@mui/icons-material/Check";
import NotificationsOffIcon from "@mui/icons-material/NotificationsOff";
import BlockIcon from "@mui/icons-material/Block";
import PushPinIcon from "@mui/icons-material/PushPin";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import SettingsIcon from "@mui/icons-material/Settings";
import { Socket } from "socket.io-client";
import BlockUserModal from "./BlockUserModal";
import ThemePickerDialog from "./ThemePickerDialog";
import { conversationService } from "@/services/conversation.service";
import { useRouter } from "next/navigation";
import { uploadService } from "@/services/upload.service";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import QrCodeIcon from "@mui/icons-material/QrCode";
import GroupInviteQRDialog from "./GroupInviteQRDialog";

interface SelectedConversation {
  _id: string;
  fullName: string;
  avatar: string;
  status: "online" | "offline";
  otherId: string;
  lastActive?: string;
  quickReaction?: string;
  nickname?: string;
  myNickname?: string;
  type?: "DIRECT" | "GROUP";
}

interface ParticipantNickname {
  oderId: string;
  fullName: string;
  avatar: string;
  nickname?: string;
}

interface ChatInfoSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: SelectedConversation;
  currentQuickReaction: string;
  onQuickReactionChange: (emoji: string) => void;
  currentTheme: string;
  onThemeChange: (themeId: string) => void;
  userId: string;
  userFullName: string;
  userAvatar: string;
  socketChat: Socket | null;
  socketRelationship?: Socket | null;
  isMuted?: boolean;
}

// Popular emojis similar to Messenger
const EMOJI_GRID = [
  ["😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂"],
  ["🙂", "🙃", "😉", "😊", "😇", "🥰", "😍", "🤩"],
  ["😘", "😗", "☺️", "😚", "😙", "🥲", "😋", "😛"],
  ["😜", "🤪", "😝", "🤑", "🤗", "🤭", "🤫", "🤔"],
  ["🤐", "🤨", "😐", "😑", "😶", "😏", "😒", "🙄"],
  ["😬", "🤥", "😌", "😔", "😪", "🤤", "😴", "😷"],
  ["👍", "👎", "👊", "✊", "🤛", "🤜", "🤞", "✌️"],
  ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍"],
];

export default function ChatInfoSidebar({
  isOpen,
  onClose,
  conversation,
  currentQuickReaction,
  onQuickReactionChange,
  currentTheme,
  onThemeChange,
  userId,
  userFullName,
  userAvatar,
  socketChat,
  socketRelationship,
  isMuted: initialMuted = false,
}: ChatInfoSidebarProps) {
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [nicknameDialogOpen, setNicknameDialogOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editNicknameValue, setEditNicknameValue] = useState("");
  const [isMuted, setIsMuted] = useState(initialMuted);
  const [isEditingGroupName, setIsEditingGroupName] = useState(false);
  const [groupNameValue, setGroupNameValue] = useState(conversation.nickname || "");
  const [qrDialogOpen, setQrDialogOpen] = useState(false);

  // Nicknames state (initialized from props, updated via socket)
  const [nicknames, setNicknames] = useState<Record<string, string>>({});

  // Initialize nicknames from conversation prop
  useEffect(() => {
    const newNicknames: Record<string, string> = {};

    // Other user's nickname
    if (conversation.nickname) {
      newNicknames[conversation.otherId] = conversation.nickname;
    }

    // My nickname
    if (conversation.myNickname) {
      newNicknames[userId] = conversation.myNickname;
    }

    if (Object.keys(newNicknames).length > 0) {
      setNicknames((prev) => ({
        ...prev,
        ...newNicknames,
      }));
    }
  }, [conversation.otherId, conversation.nickname, conversation.myNickname, userId]);

  // Create participants list
  const participants: ParticipantNickname[] = [
    {
      oderId: userId,
      fullName: userFullName,
      avatar: userAvatar,
      nickname: nicknames[userId],
    },
    {
      oderId: conversation.otherId,
      fullName: conversation.fullName,
      avatar: conversation.avatar,
      nickname: nicknames[conversation.otherId],
    },
  ];

  // Listen for nickname updates
  useEffect(() => {
    if (!socketChat) return;

    const handleNicknameUpdated = (data: {
      conversationId: string;
      targetUserId: string;
      nickname: string;
    }) => {
      if (data.conversationId === conversation._id) {
        setNicknames((prev) => ({
          ...prev,
          [data.targetUserId]: data.nickname,
        }));
      }
    };

    socketChat.on("conversation:nicknameUpdated", handleNicknameUpdated);

    return () => {
      socketChat.off("conversation:nicknameUpdated", handleNicknameUpdated);
    };
  }, [socketChat, conversation._id]);

  const handleEmojiSelect = (emoji: string) => {
    onQuickReactionChange(emoji);
    setEmojiPickerOpen(false);
  };

  const handleMuteToggle = () => {
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    if (socketChat) {
      socketChat.emit("conversation:mute", {
        conversationId: conversation._id,
        isMuted: newMuted,
      });
    }
  };

  const handleStartEdit = (participantId: string, currentNickname?: string) => {
    setEditingUserId(participantId);
    setEditNicknameValue(currentNickname || "");
  };

  const handleCancelEdit = () => {
    setEditingUserId(null);
    setEditNicknameValue("");
  };

  const handleSaveNickname = () => {
    if (!socketChat || !editingUserId) return;

    socketChat.emit("conversation:changeNickname", {
      conversationId: conversation._id,
      targetUserId: editingUserId,
      nickname: editNicknameValue.trim(),
    });

    // Optimistically update local state
    setNicknames((prev) => ({
      ...prev,
      [editingUserId]: editNicknameValue.trim(),
    }));

    handleCancelEdit();
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleSaveNickname();
    } else if (e.key === "Escape") {
      handleCancelEdit();
    }
  };

  const router = useRouter();
  const handleSaveGroupName = () => {
    if (!groupNameValue.trim()) {
      alert("Tên nhóm không được để trống");
      return;
    }
    if (!socketChat) {
      alert("Không có kết nối. Vui lòng thử lại.");
      return;
    }
    socketChat.emit(
      "conversation:name",
      { conversationId: conversation._id, name: groupNameValue.trim() },
      (response: { success: boolean; error?: string }) => {
        if (response?.success) {
          setIsEditingGroupName(false);
        } else {
          alert(response?.error || "Không thể đổi tên nhóm. Vui lòng thử lại.");
        }
      }
    );
  };

  const handleLeaveGroup = () => {
    if (conversation.type !== "GROUP" || !socketChat) return;
    if (typeof window !== "undefined") {
      const confirmLeave = window.confirm("Bạn có chắc chắn muốn rời nhóm này?");
      if (!confirmLeave) return;
    }

    socketChat.emit(
      "conversation:leave",
      { conversationId: conversation._id },
      (res: { success: boolean; error?: string }) => {
        if (!res || !res.success) {
          alert(res?.error || "Không thể rời nhóm. Vui lòng thử lại.");
          return;
        }
        router.push("/chat");
        router.refresh();
        onClose();
      }
    );
  };

  const handleDeleteConversation = async () => {
    if (!socketChat) return;
    if (typeof window !== "undefined") {
      const confirmDelete = window.confirm(
        "Xóa lịch sử trò chuyện sẽ xóa toàn bộ tin nhắn cũ cho bạn. Bạn có chắc chắn?"
      );
      if (!confirmDelete) return;
    }

    socketChat.emit(
      "conversation:deleteHistory",
      { conversationId: conversation._id },
      (res: { success: boolean; error?: string }) => {
        if (!res || !res.success) {
          alert(res?.error || "Không thể xóa lịch sử trò chuyện. Vui lòng thử lại.");
          return;
        }
        onClose();
      }
    );
  };

  if (!isOpen) return null;

  // Debug: log conversation type
  console.log("ChatInfoSidebar - conversation.type:", conversation.type, "conversation:", conversation);

  return (
    <>
      <Box
        sx={{
          width: 320,
          height: "100vh",
          bgcolor: "white",
          borderLeft: "1px solid #e4e6eb",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 2,
            borderBottom: "1px solid #e4e6eb",
            position: "relative",
          }}
        >
          <Typography fontWeight={600} fontSize={16}>
            {conversation.type === "GROUP" ? "Thông tin nhóm" : "Thông tin hội thoại"}
          </Typography>
          <IconButton
            size="small"
            onClick={onClose}
            sx={{ position: "absolute", right: 8 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {/* User Profile Section */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            py: 3,
            px: 2,
          }}
        >
          <Box sx={{ position: 'relative' }}>
            <Avatar
              src={conversation.avatar}
              sx={{ width: 80, height: 80, mb: 1.5 }}
            />
            {conversation.type === "GROUP" && (
              <IconButton
                sx={{
                  position: 'absolute',
                  bottom: 8,
                  right: 0,
                  bgcolor: '#1877f2',
                  color: 'white',
                  width: 32,
                  height: 32,
                  '&:hover': { bgcolor: '#1565c0' },
                }}
                component="label"
              >
                <PhotoCameraIcon fontSize="small" />
                <input
                  type="file"
                  hidden
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file || !socketChat) return;
                    try {
                      const uploadResult = await uploadService.uploadFile(file);
                      socketChat.emit(
                        "conversation:avatar",
                        { conversationId: conversation._id, avatar: uploadResult.url },
                        (response: { success: boolean; error?: string }) => {
                          if (!response?.success) {
                            alert(response?.error || "Không thể đổi hình nhóm. Vui lòng thử lại.");
                          }
                        }
                      );
                    } catch (error: unknown) {
                      console.error("Failed to update group avatar:", error);
                      const errMsg = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
                      alert(errMsg || "Không thể đổi hình nhóm. Vui lòng thử lại.");
                    }
                  }}
                />
              </IconButton>
            )}
          </Box>
          {conversation.type === "GROUP" ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%', justifyContent: 'center' }}>
              {isEditingGroupName ? (
                <>
                  <TextField
                    value={groupNameValue}
                    onChange={(e) => setGroupNameValue(e.target.value)}
                    size="small"
                    autoFocus
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') {
                        handleSaveGroupName();
                      } else if (e.key === 'Escape') {
                        setIsEditingGroupName(false);
                        setGroupNameValue(conversation.nickname || "");
                      }
                    }}
                    sx={{ flex: 1, maxWidth: 200 }}
                  />
                  <IconButton
                    size="small"
                    onClick={handleSaveGroupName}
                    sx={{ color: '#1877f2' }}
                  >
                    <CheckIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    onClick={() => {
                      setIsEditingGroupName(false);
                      setGroupNameValue(conversation.nickname || "");
                    }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </>
              ) : (
                <>
                  <Typography fontWeight={600} fontSize={17} color="#050505">
                    {conversation.nickname || conversation.fullName}
                  </Typography>
                  <IconButton
                    size="small"
                    onClick={() => setIsEditingGroupName(true)}
                    sx={{ color: '#65676b' }}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                </>
              )}
            </Box>
          ) : (
            <>
              <Typography fontWeight={600} fontSize={17} color="#050505">
                {nicknames[conversation.otherId] || conversation.fullName}
              </Typography>
              {nicknames[conversation.otherId] && (
                <Typography fontSize={13} color="#65676b">
                  {conversation.fullName}
                </Typography>
              )}
            </>
          )}
        </Box>

        {/* Hàng nút hành động trên đầu (giống Zalo) */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-around",
            px: 2,
            pb: 2,
          }}
        >
          {conversation.type === "GROUP" ? (
            <>
              {/* Bật / Tắt thông báo */}
              <Box
                sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}
                onClick={handleMuteToggle}
              >
                <IconButton
                  sx={{
                    bgcolor: "#f0f2f5",
                    "&:hover": { bgcolor: "#e4e6eb" },
                  }}
                >
                  <NotificationsOffIcon sx={{ color: "#050505" }} />
                </IconButton>
                <Typography fontSize={12}>
                  {isMuted ? "Bật thông báo" : "Tắt thông báo"}
                </Typography>
              </Box>

              {/* Ghim hội thoại - placeholder */}
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                <IconButton
                  sx={{
                    bgcolor: "#f0f2f5",
                    "&:hover": { bgcolor: "#e4e6eb" },
                  }}
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      window.alert("Chức năng ghim hội thoại sẽ được bổ sung sau.");
                    }
                  }}
                >
                  <PushPinIcon sx={{ color: "#050505" }} />
                </IconButton>
                <Typography fontSize={12}>Ghim hội thoại</Typography>
              </Box>

              {/* Thêm thành viên - placeholder */}
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                <IconButton
                  sx={{
                    bgcolor: "#f0f2f5",
                    "&:hover": { bgcolor: "#e4e6eb" },
                  }}
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      window.alert("Chức năng thêm thành viên sẽ được bổ sung sau.");
                    }
                  }}
                >
                  <GroupAddIcon sx={{ color: "#050505" }} />
                </IconButton>
                <Typography fontSize={12}>Thêm thành viên</Typography>
              </Box>

              {/* Quản lý nhóm / QR */}
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                <IconButton
                  sx={{
                    bgcolor: "#f0f2f5",
                    "&:hover": { bgcolor: "#e4e6eb" },
                  }}
                  onClick={() => setQrDialogOpen(true)}
                >
                  <QrCodeIcon sx={{ color: "#050505" }} />
                </IconButton>
                <Typography fontSize={12}>Link tham gia</Typography>
              </Box>
            </>
          ) : (
            <>
              {/* Tắt / Bật thông báo cho chat đơn */}
              <Box
                sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}
                onClick={handleMuteToggle}
              >
                <IconButton
                  sx={{
                    bgcolor: "#f0f2f5",
                    "&:hover": { bgcolor: "#e4e6eb" },
                  }}
                >
                  <NotificationsOffIcon sx={{ color: "#050505" }} />
                </IconButton>
                <Typography fontSize={12}>
                  {isMuted ? "Bật thông báo" : "Tắt thông báo"}
                </Typography>
              </Box>

              {/* Ghim hội thoại - placeholder */}
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                <IconButton
                  sx={{
                    bgcolor: "#f0f2f5",
                    "&:hover": { bgcolor: "#e4e6eb" },
                  }}
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      window.alert("Chức năng ghim hội thoại sẽ được bổ sung sau.");
                    }
                  }}
                >
                  <PushPinIcon sx={{ color: "#050505" }} />
                </IconButton>
                <Typography fontSize={12}>Ghim hội thoại</Typography>
              </Box>

              {/* Tạo nhóm trò chuyện - placeholder */}
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                <IconButton
                  sx={{
                    bgcolor: "#f0f2f5",
                    "&:hover": { bgcolor: "#e4e6eb" },
                  }}
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      window.alert("Chức năng tạo nhóm trò chuyện sẽ được bổ sung sau.");
                    }
                  }}
                >
                  <GroupAddIcon sx={{ color: "#050505" }} />
                </IconButton>
                <Typography fontSize={12}>Tạo nhóm trò chuyện</Typography>
              </Box>
            </>
          )}
        </Box>

        {/* Menu Items */}
        <Box sx={{ flex: 1, overflow: "auto", px: 1 }}>
          {/* Thông tin về đoạn chat */}
          <ListItemButton
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <InfoOutlinedIcon sx={{ color: "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="Thông tin về đoạn chat"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            <ChevronRightIcon sx={{ color: "#65676b" }} />
          </ListItemButton>

          {/* Tùy chỉnh đoạn chat - Collapsible */}
          <ListItemButton
            onClick={() => setCustomizeOpen(!customizeOpen)}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <TuneIcon sx={{ color: "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="Tùy chỉnh đoạn chat"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            {customizeOpen ? (
              <ExpandLessIcon sx={{ color: "#65676b" }} />
            ) : (
              <ExpandMoreIcon sx={{ color: "#65676b" }} />
            )}
          </ListItemButton>

          {/* Dropdown content */}
          <Collapse in={customizeOpen} timeout="auto" unmountOnExit>
            <List component="div" disablePadding sx={{ pl: 2 }}>
              {/* Đổi chủ đề */}
              <ListItemButton
                onClick={() => setThemePickerOpen(true)}
                sx={{
                  borderRadius: 2,
                  py: 1,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <PaletteIcon sx={{ color: "#1877f2", fontSize: 20 }} />
                </ListItemIcon>
                <ListItemText
                  primary="Đổi chủ đề"
                  primaryTypographyProps={{ fontSize: 14 }}
                />
              </ListItemButton>

              {/* Thay đổi biểu tượng cảm xúc */}
              <ListItemButton
                onClick={() => setEmojiPickerOpen(true)}
                sx={{
                  borderRadius: 2,
                  py: 1,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <Box
                    sx={{
                      fontSize: 20,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {currentQuickReaction}
                  </Box>
                </ListItemIcon>
                <ListItemText
                  primary="Thay đổi biểu tượng cảm xúc"
                  primaryTypographyProps={{ fontSize: 14 }}
                />
              </ListItemButton>

              {/* Chỉnh sửa biệt danh */}
              <ListItemButton
                onClick={() => setNicknameDialogOpen(true)}
                sx={{
                  borderRadius: 2,
                  py: 1,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <Typography
                    sx={{
                      fontWeight: 600,
                      fontSize: 14,
                      color: "#050505",
                    }}
                  >
                    Aa
                  </Typography>
                </ListItemIcon>
                <ListItemText
                  primary="Chỉnh sửa biệt danh"
                  primaryTypographyProps={{ fontSize: 14 }}
                />
              </ListItemButton>
            </List>
          </Collapse>

          {/* File phương tiện & file */}
          <ListItemButton
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <PhotoLibraryIcon sx={{ color: "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="File phương tiện & file"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            <ChevronRightIcon sx={{ color: "#65676b" }} />
          </ListItemButton>

          {/* Tắt thông báo */}
          <ListItemButton
            onClick={handleMuteToggle}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <NotificationsOffIcon sx={{ color: isMuted ? "#1877f2" : "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="Tắt thông báo"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            <Switch
              checked={isMuted}
              size="small"
              sx={{
                "& .MuiSwitch-switchBase.Mui-checked": {
                  color: "#1877f2",
                },
                "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": {
                  backgroundColor: "#1877f2",
                },
              }}
            />
          </ListItemButton>

          {/* Quyền riêng tư và hỗ trợ - Collapsible */}
          <ListItemButton
            onClick={() => setPrivacyOpen(!privacyOpen)}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <SecurityIcon sx={{ color: "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="Quyền riêng tư và hỗ trợ"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            {privacyOpen ? (
              <ExpandLessIcon sx={{ color: "#65676b" }} />
            ) : (
              <ExpandMoreIcon sx={{ color: "#65676b" }} />
            )}
          </ListItemButton>

          {/* Privacy Dropdown content */}
          <Collapse in={privacyOpen} timeout="auto" unmountOnExit>
            <List component="div" disablePadding sx={{ pl: 2 }}>
              {/* Chặn */}
              <ListItemButton
                onClick={() => setBlockModalOpen(true)}
                sx={{
                  borderRadius: 2,
                  py: 1,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <BlockIcon sx={{ color: "#050505", fontSize: 20 }} />
                </ListItemIcon>
                <ListItemText
                  primary="Chặn"
                  primaryTypographyProps={{ fontSize: 14 }}
                />
              </ListItemButton>

              {/* Rời nhóm (chỉ cho nhóm) */}
              {conversation.type === "GROUP" && (
                <ListItemButton
                  onClick={handleLeaveGroup}
                  sx={{
                    borderRadius: 2,
                    py: 1,
                    "&:hover": { bgcolor: "#fee2e2" },
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    <Typography
                      sx={{
                        fontWeight: 600,
                        fontSize: 14,
                        color: "#b91c1c",
                      }}
                    >
                      ⬅
                    </Typography>
                  </ListItemIcon>
                  <ListItemText
                    primary="Rời nhóm"
                    primaryTypographyProps={{ fontSize: 14, color: "#b91c1c" }}
                  />
                </ListItemButton>
              )}

              {/* Xóa lịch sử trò chuyện */}
              <ListItemButton
                onClick={handleDeleteConversation}
                sx={{
                  borderRadius: 2,
                  py: 1,
                  "&:hover": { bgcolor: "#fee2e2" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <Typography
                    sx={{
                      fontWeight: 600,
                      fontSize: 14,
                      color: "#b91c1c",
                    }}
                  >
                    🗑
                  </Typography>
                </ListItemIcon>
                <ListItemText
                  primary="Xóa lịch sử trò chuyện"
                  primaryTypographyProps={{ fontSize: 14, color: "#b91c1c" }}
                />
              </ListItemButton>
            </List>
          </Collapse>
        </Box>
      </Box>

      {/* Emoji Picker Dialog */}
      <Dialog
        open={emojiPickerOpen}
        onClose={() => setEmojiPickerOpen(false)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 3,
            maxWidth: "600px",
          },
        }}
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            pb: 1,
            bgcolor: "white"
          }}
        >
          <Typography fontWeight={600} fontSize={18}>
            Biểu tượng cảm xúc
          </Typography>
          <IconButton size="small" onClick={() => setEmojiPickerOpen(false)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ pt: 1, bgcolor: "white" }}>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Mặt cười và hình người
          </Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(8, 1fr)",
              gap: 0.5,
            }}
          >
            {EMOJI_GRID.flat().map((emoji, index) => (
              <IconButton
                key={index}
                onClick={() => handleEmojiSelect(emoji)}
                sx={{
                  fontSize: 24,
                  p: 1,
                  borderRadius: 2,
                  color: "white",
                  bgcolor:
                    currentQuickReaction === emoji ? "rgba(196, 196, 196, 0.4 )" : "transparent",
                  // border:
                  //   currentQuickReaction === emoji
                  //     ? "2px solid #1877f2"
                  //     : "2px solid transparent",
                  "&:hover": {
                    bgcolor: "rgba(196, 196, 196, 0.4 )",
                  },
                }}
              >
                {emoji}
              </IconButton>
            ))}
          </Box>
        </DialogContent>
      </Dialog>

      {/* Nickname Dialog */}
      <Dialog
        open={nicknameDialogOpen}
        onClose={() => {
          setNicknameDialogOpen(false);
          handleCancelEdit();
        }}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 3,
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
          }}
        >
          <Typography fontWeight={600} fontSize={18}>
            Biệt danh
          </Typography>
          <IconButton
            size="small"
            onClick={() => {
              setNicknameDialogOpen(false);
              handleCancelEdit();
            }}
            sx={{ position: "absolute", right: 8 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ pt: 1 }}>
          {participants.map((participant) => (
            <Box
              key={participant.oderId}
              sx={{
                display: "flex",
                alignItems: "center",
                py: 1.5,
                gap: 1.5,
              }}
            >
              <Avatar
                src={participant.avatar}
                sx={{ width: 40, height: 40 }}
              />

              {editingUserId === participant.oderId ? (
                // Edit mode
                <Box
                  sx={{
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <TextField
                    fullWidth
                    variant="outlined"
                    size="small"
                    value={editNicknameValue}
                    onChange={(e) => setEditNicknameValue(e.target.value)}
                    onKeyDown={handleKeyPress}
                    autoFocus
                    placeholder={participant.fullName}
                    sx={{
                      "& .MuiOutlinedInput-root": {
                        borderRadius: 2,
                        bgcolor: "#f0f2f5",
                        "& fieldset": {
                          border: "none",
                        },
                        "&:hover fieldset": {
                          border: "none",
                        },
                        "&.Mui-focused fieldset": {
                          border: "2px solid #1877f2",
                        },
                      },
                    }}
                  />
                  <IconButton
                    size="small"
                    onClick={handleSaveNickname}
                    sx={{ ml: 1, color: "#65676b" }}
                  >
                    <CheckIcon fontSize="small" />
                  </IconButton>
                </Box>
              ) : (
                // Display mode
                <>
                  <Box sx={{ flex: 1 }}>
                    <Typography fontWeight={600} fontSize={15} color="#050505">
                      {participant.nickname || participant.fullName}
                    </Typography>
                    <Typography fontSize={13} color="#65676b">
                      {participant.nickname
                        ? participant.fullName
                        : "Đặt biệt danh"}
                    </Typography>
                  </Box>
                  <IconButton
                    size="small"
                    onClick={() =>
                      handleStartEdit(participant.oderId, participant.nickname)
                    }
                    sx={{ color: "#65676b" }}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                </>
              )}
            </Box>
          ))}
        </DialogContent>
      </Dialog>

      {/* Block User Modal */}
      <BlockUserModal
        open={blockModalOpen}
        onClose={() => setBlockModalOpen(false)}
        targetUserName={nicknames[conversation.otherId] || conversation.fullName}
        targetUserId={conversation.otherId}
        currentUserId={userId}
        socketRelationship={socketRelationship || null}
      />

      {/* Theme Picker Dialog */}
      <ThemePickerDialog
        open={themePickerOpen}
        onClose={() => setThemePickerOpen(false)}
        currentThemeId={currentTheme}
        onSelectTheme={onThemeChange}
      />

      {/* Group QR Invite Dialog */}
      {conversation.type === "GROUP" && (
        <GroupInviteQRDialog
          open={qrDialogOpen}
          onClose={() => setQrDialogOpen(false)}
          conversationId={conversation._id}
          groupName={conversation.nickname || conversation.fullName}
        />
      )}
    </>
  );
}
