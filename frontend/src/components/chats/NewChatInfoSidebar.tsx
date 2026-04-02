"use client";
import React, { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  Box,
  Avatar,
  Typography,
  IconButton,
  Collapse,
  Button,
  Switch,
  Divider,
  TextField,
  CircularProgress,
  Menu,
  MenuItem,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import EditIcon from "@mui/icons-material/Edit";
import CheckIcon from "@mui/icons-material/Check";
import NotificationsOffIcon from "@mui/icons-material/NotificationsOff";
import NotificationsIcon from "@mui/icons-material/Notifications";
import PushPinIcon from "@mui/icons-material/PushPin";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import SettingsIcon from "@mui/icons-material/Settings";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import PeopleIcon from "@mui/icons-material/People";
import LinkIcon from "@mui/icons-material/Link";
import ReportIcon from "@mui/icons-material/Report";
import DeleteIcon from "@mui/icons-material/Delete";
import ExitToAppIcon from "@mui/icons-material/ExitToApp";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import PersonRemoveIcon from "@mui/icons-material/PersonRemove";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import DescriptionIcon from "@mui/icons-material/Description";
import CloudQueueIcon from "@mui/icons-material/CloudQueue";
import ScheduleIcon from "@mui/icons-material/Schedule";
import { useSocket } from "@/contexts/SocketContext";
import { chatService } from "@/services/chat.service";
import { uploadService } from "@/services/upload.service";
import { MessageResponse } from "@/types/chat";
import MediaStorageView from "./MediaStorageView";

interface ConversationParticipant {
  user: {
    _id: string;
    avatar?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
  };
  isAdmin?: boolean;
  joinedAt?: Date;
  nickname?: string;
  kickedAt?: Date;
  leftAt?: Date;
  isPinned?: boolean;
}

interface SelectedConversation {
  _id: string;
  fullName: string;
  avatar: string;
  status?: "online" | "offline";
  otherId?: string;
  lastActive?: string;
  nickname?: string;
  type?: "DIRECT" | "GROUP";
  participantsCount?: number;
  creator?: string;
  participants?: ConversationParticipant[];
  settings?: {
    allowMembersToAdd?: boolean;
    onlyAdminCanChat?: boolean;
    requireApproval?: boolean;
  };
  joinRequests?: Array<{
    user: {
      _id: string;
      firstName?: string;
      lastName?: string;
      username?: string;
      avatar?: string;
    };
    description?: string;
    requestedAt: Date;
  }>;
}

interface NewChatInfoSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: SelectedConversation;
  userId: string;
  isMuted?: boolean;
  isPinned?: boolean;
  onMuteToggle?: (muted: boolean) => void;
  onPinToggle?: (currentPinStatus: boolean) => void;
  onCreateGroup?: () => void;
  onAddMember?: () => void;
  onManageGroup?: () => void;
  onDeleteHistory?: () => void;
  onLeaveGroup?: () => void;
  onReport?: () => void;
}

function getFileIconColor(fileName: string): string {
  const ext = fileName?.split(".").pop()?.toLowerCase() || "";
  if (["doc", "docx"].includes(ext)) return "#2b579a";
  if (["xls", "xlsx"].includes(ext)) return "#217346";
  if (["ppt", "pptx"].includes(ext)) return "#d24726";
  if (["pdf"].includes(ext)) return "#e41e3f";
  if (["zip", "rar", "7z"].includes(ext)) return "#f0ad4e";
  return "#65676b";
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function extractLinks(content: string): string[] {
  const urlRegex = /(https?:\/\/[^\s]+)/gi;
  return content?.match(urlRegex) || [];
}

// Composite avatar for groups without a custom avatar
const GroupAvatarComposite = ({ participants, size = 80 }: {
  participants: ConversationParticipant[];
  size?: number;
}) => {
  const itemSize = size / 2 - 2;

  if (participants.length === 2) {
    const positions = [
      { top: 0, left: 0 },
      { bottom: 0, right: 0 },
    ];
    return (
      <Box sx={{ position: 'relative', width: size, height: size }}>
        {participants.map((p, idx) => (
          <Avatar
            key={p.user._id}
            src={p.user.avatar}
            sx={{
              width: itemSize, height: itemSize,
              position: 'absolute', ...positions[idx],
              border: '2px solid white', boxSizing: 'content-box',
            }}
          />
        ))}
      </Box>
    );
  }

  if (participants.length === 3) {
    const positions = [
      { top: 0, left: '50%', transform: 'translateX(-50%)' },
      { bottom: 0, left: 0 },
      { bottom: 0, right: 0 },
    ];
    return (
      <Box sx={{ position: 'relative', width: size, height: size }}>
        {participants.map((p, idx) => (
          <Avatar
            key={p.user._id}
            src={p.user.avatar}
            sx={{
              width: itemSize, height: itemSize,
              position: 'absolute', ...positions[idx],
              border: '2px solid white', boxSizing: 'content-box',
            }}
          />
        ))}
      </Box>
    );
  }

  if (participants.length === 4) {
    const positions = [
      { top: 0, left: 0 },
      { top: 0, right: 0 },
      { bottom: 0, left: 0 },
      { bottom: 0, right: 0 },
    ];
    return (
      <Box sx={{ position: 'relative', width: size, height: size }}>
        {participants.map((p, idx) => (
          <Avatar
            key={p.user._id}
            src={p.user.avatar}
            sx={{
              width: itemSize, height: itemSize,
              position: 'absolute', ...positions[idx],
              border: '2px solid white', boxSizing: 'content-box',
            }}
          />
        ))}
      </Box>
    );
  }

  // 5+ participants: 3 avatars + count
  const positions = [
    { top: 0, left: 0 },
    { top: 0, right: 0 },
    { bottom: 0, left: 0 },
    { bottom: 0, right: 0 },
  ];
  const remaining = participants.length - 3;
  return (
    <Box sx={{ position: 'relative', width: size, height: size }}>
      {participants.slice(0, 3).map((p, idx) => (
        <Avatar
          key={p.user._id}
          src={p.user.avatar}
          sx={{
            width: itemSize, height: itemSize,
            position: 'absolute', ...positions[idx],
            border: '2px solid white', boxSizing: 'content-box',
          }}
        />
      ))}
      <Box
        sx={{
          position: 'absolute', ...positions[3],
          width: itemSize, height: itemSize,
          borderRadius: '50%', bgcolor: '#e4e6eb',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: '2px solid white', boxSizing: 'content-box',
          fontSize: itemSize * 0.4, fontWeight: 600, color: '#050505',
        }}
      >
        +{remaining}
      </Box>
    </Box>
  );
};

export default function NewChatInfoSidebar({
  isOpen,
  onClose,
  conversation,
  userId,
  isMuted = false,
  isPinned = false,
  onMuteToggle,
  onPinToggle,
  onCreateGroup,
  onAddMember,
  onManageGroup,
  onDeleteHistory,
  onLeaveGroup,
  onReport,
}: NewChatInfoSidebarProps) {
  const { socketChat } = useSocket();

  // Use local state for pin — sync from server data
  const [localIsPinned, setLocalIsPinned] = useState(() => {
    const participantPinned = conversation.participants?.find(p => p.user._id === userId)?.isPinned;
    return participantPinned ?? isPinned ?? false;
  });
  const [debounceTimeout, setDebounceTimeout] = useState<NodeJS.Timeout | null>(null);

  // Always sync when conversation changes or participants update  
  useEffect(() => {
    const pinned = conversation.participants?.find(p => p.user._id === userId)?.isPinned ?? isPinned ?? false;
    if (localIsPinned !== pinned) {
      setLocalIsPinned(pinned);
    }
  }, [conversation._id, conversation.participants, userId, isPinned]);

  // Listen for socket events to update pin status immediately
  useEffect(() => {
    if (!socketChat) return;

    const handlePinned = (data: { conversationId: string; isPinned: boolean; userId?: string }) => {
      // Only process if this event is for current user or no userId specified
      if (data.userId && data.userId !== userId) {
        return;
      }

      if (data.conversationId === conversation._id) {
        setLocalIsPinned(data.isPinned);
      }
    };

    socketChat.on('conversation:pinned', handlePinned);

    return () => {
      socketChat.off('conversation:pinned', handlePinned);
    };
  }, [socketChat, conversation._id, userId]);

  // Wrap onPinToggle - with debounce to prevent double clicks
  const handleLocalPinToggle = () => {
    if (debounceTimeout) {
      clearTimeout(debounceTimeout);
    }

    const timeout = setTimeout(() => {
      if (onPinToggle) {
        onPinToggle(localIsPinned); // Pass current pin status
      }
      setDebounceTimeout(null);
    }, 300);

    setDebounceTimeout(timeout);
  };

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (debounceTimeout) {
        clearTimeout(debounceTimeout);
      }
    };
  }, [debounceTimeout]);

  const [photosExpanded, setPhotosExpanded] = useState(true);
  const [filesExpanded, setFilesExpanded] = useState(true);
  const [linksExpanded, setLinksExpanded] = useState(true);
  const [securityExpanded, setSecurityExpanded] = useState(false);
  const [joinRequestsExpanded, setJoinRequestsExpanded] = useState(true);
  const [membersExpanded, setMembersExpanded] = useState(true);
  const [hideChat, setHideChat] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [storageView, setStorageView] = useState<{ open: boolean; tab: number }>({ open: false, tab: 0 });

  // Edit group name
  const [editingName, setEditingName] = useState(false);
  const [editedName, setEditedName] = useState(conversation.fullName);
  const [isSavingName, setIsSavingName] = useState(false);

  // Edit group avatar
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [localAvatar, setLocalAvatar] = useState(conversation.avatar);

  // Sync avatar from props
  useEffect(() => {
    setLocalAvatar(conversation.avatar);
  }, [conversation.avatar]);

  // Listen for avatar update socket events
  useEffect(() => {
    if (!socketChat) return;
    const handleAvatarUpdated = (data: { conversation: { _id: string; avatar?: string }; updatedBy: string }) => {
      if (String(data.conversation?._id) === conversation._id) {
        setLocalAvatar(data.conversation.avatar);
      }
    };
    socketChat.on('conversation:avatar:updated', handleAvatarUpdated);
    return () => {
      socketChat.off('conversation:avatar:updated', handleAvatarUpdated);
    };
  }, [socketChat, conversation._id]);

  // Data states
  const [mediaMessages, setMediaMessages] = useState<MessageResponse[]>([]);
  const [fileMessages, setFileMessages] = useState<MessageResponse[]>([]);
  const [linkMessages, setLinkMessages] = useState<{ url: string; domain: string; date: string }[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);

  // Member management
  const [memberMenuAnchor, setMemberMenuAnchor] = useState<HTMLElement | null>(null);
  const [selectedMember, setSelectedMember] = useState<ConversationParticipant | null>(null);

  const isGroup = conversation.type === "GROUP";
  const isAlone = conversation.fullName === "My Document";
  const isCreator = conversation.creator === userId;
  // Check if current user is admin (deputy)
  const myParticipant = (conversation.participants || []).find(
    (p) => p.user._id === userId
  );
  const isAdmin = isCreator || myParticipant?.isAdmin;

  const activeParticipants = (conversation.participants || []).filter(
    (p) => !p.kickedAt && !p.leftAt
  );

  useEffect(() => {
    setEditedName(conversation.nickname || conversation.fullName);
  }, [conversation._id, conversation.nickname, conversation.fullName]);

  useEffect(() => {
    if (!isOpen) return;
    loadMedia();
    loadFiles();
    loadLinks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, conversation._id]);

  const loadMedia = async () => {
    setLoadingMedia(true);
    try {
      const res = await chatService.getMediaMessages(conversation._id, 1, 9);
      setMediaMessages(res.data || []);
    } catch {
      /* ignore */
    } finally {
      setLoadingMedia(false);
    }
  };

  const loadFiles = async () => {
    setLoadingFiles(true);
    try {
      const res = await chatService.getFileMessages(conversation._id, 1, 10);
      setFileMessages(res.data || []);
    } catch {
      /* ignore */
    } finally {
      setLoadingFiles(false);
    }
  };

  const loadLinks = async () => {
    try {
      const res = await chatService.getLinkMessages(conversation._id, 1, 5);
      const links: { url: string; domain: string; date: string }[] = [];
      (res.data || []).forEach((msg: MessageResponse) => {
        const urls = extractLinks(msg.content || "");
        urls.forEach((url) => {
          try {
            const domain = new URL(url).hostname;
            links.push({ url, domain, date: new Date(msg.createdAt).toLocaleDateString("vi-VN") });
          } catch {
            /* skip */
          }
        });
      });
      setLinkMessages(links);
    } catch {
      /* ignore */
    }
  };

  const handleSaveGroupName = () => {
    if (!socketChat || !editedName.trim() || editedName === conversation.fullName) {
      setEditingName(false);
      return;
    }
    setIsSavingName(true);
    socketChat.emit(
      "conversation:name",
      { conversationId: conversation._id, name: editedName.trim() },
      (response: { success: boolean; error?: string }) => {
        setIsSavingName(false);
        setEditingName(false);
        if (response?.success) {
          toast.success("Đã đổi tên nhóm");
        } else {
          toast.error(response?.error || "Không thể đổi tên nhóm");
          setEditedName(conversation.fullName);
        }
      }
    );
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      console.log("No file selected");
      return;
    }
    if (!socketChat) {
      console.log("No socket connection");
      toast.error("Không có kết nối, vui lòng thử lại");
      return;
    }
    setIsUploadingAvatar(true);
    try {
      console.log("Uploading avatar file:", file.name);
      const uploadResult = await uploadService.uploadFile(file);
      console.log("Upload result:", uploadResult);

      socketChat.emit(
        "conversation:avatar",
        { conversationId: conversation._id, avatar: uploadResult.url },
        (response: { success: boolean; error?: string }) => {
          console.log("Socket response:", response);
          setIsUploadingAvatar(false);
          if (response?.success) {
            toast.success("Đã đổi ảnh đại diện nhóm");
            // Update local avatar immediately from upload URL
            setLocalAvatar(uploadResult.url);
          } else {
            toast.error(response?.error || "Không thể đổi ảnh đại diện");
          }
        }
      );

      // Set timeout in case callback doesn't fire
      setTimeout(() => {
        setIsUploadingAvatar(false);
      }, 5000);
    } catch (error) {
      console.error("Avatar upload error:", error);
      setIsUploadingAvatar(false);
      toast.error("Upload ảnh thất bại");
    }
    if (avatarInputRef.current) avatarInputRef.current.value = "";
  };

  const handleRemoveMember = (member: ConversationParticipant) => {
    if (!socketChat) return;

    // Deputy không thể kick deputy khác
    if (!isCreator && member.isAdmin) {
      toast.error("Phó nhóm không thể xóa phó nhóm khác");
      setMemberMenuAnchor(null);
      setSelectedMember(null);
      return;
    }

    socketChat.emit(
      "conversation:member:remove",
      { conversationId: conversation._id, targetUserId: member.user._id },
      (response: { success: boolean; error?: string }) => {
        if (response?.success) {
          toast.success(
            `Đã xóa ${member.user.firstName || member.user.username} khỏi nhóm`
          );
        } else {
          toast.error(response?.error || "Không thể xóa thành viên");
        }
      }
    );
    setMemberMenuAnchor(null);
    setSelectedMember(null);
  };

  const handleToggleAdminStatus = (member: ConversationParticipant) => {
    if (!socketChat || !isCreator) {
      toast.error("Chỉ nhóm trưởng mới có thể bổ nhiệm/hủy bỏ phó nhóm");
      setMemberMenuAnchor(null);
      setSelectedMember(null);
      return;
    }

    socketChat.emit(
      "conversation:admin",
      { conversationId: conversation._id, targetUserId: member.user._id, isAdmin: !member.isAdmin },
      (response: { success: boolean; error?: string }) => {
        if (response?.success) {
          toast.success(member.isAdmin ? "Đã hủy bỏ phó nhóm" : "Đã bổ nhiệm làm phó nhóm");
        } else {
          toast.error(response?.error || "Thao tác thất bại");
        }
      }
    );
    setMemberMenuAnchor(null);
    setSelectedMember(null);
  };

  if (!isOpen) return null;

  // Show storage view when "Xem tất cả" is clicked
  if (storageView.open) {
    return (
      <Box
        sx={{
          width: 320,
          height: "100vh",
          bgcolor: "white",
          borderLeft: "1px solid #e4e6eb",
        }}
      >
        <MediaStorageView
          conversationId={conversation._id}
          initialTab={storageView.tab}
          participants={activeParticipants}
          onBack={() => setStorageView({ open: false, tab: 0 })}
        />
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: 320,
        height: "100vh",
        bgcolor: "white",
        borderLeft: "1px solid #e4e6eb",
        display: "flex",
        flexDirection: "column",
        overflow: "auto",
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
        <Typography fontWeight={600} fontSize={16} color="#050505">
          {isAlone ? "Thông tin hội thoại" : isGroup ? "Thông tin nhóm" : "Thông tin hội thoại"}
        </Typography>
        <IconButton
          size="small"
          onClick={onClose}
          sx={{ position: "absolute", right: 8, color: "#65676b" }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, overflow: "auto", pb: 2 }}>
        {/* Avatar Section */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            pt: 3,
            pb: 2,
          }}
        >
          {isAlone ? (
            <Avatar sx={{ width: 80, height: 80, bgcolor: '#e5efff', mb: 2 }}>
              <CloudQueueIcon sx={{ fontSize: 40, color: '#1d4ed8' }} />
            </Avatar>
          ) : isGroup ? (
            <Box sx={{ position: "relative", mb: 2 }}>
              {localAvatar ? (
                <Avatar
                  src={localAvatar}
                  sx={{ width: 80, height: 80, bgcolor: "#e4e6eb" }}
                />
              ) : conversation.participants && conversation.participants.length > 0 ? (
                <GroupAvatarComposite participants={conversation.participants} size={80} />
              ) : (
                <Avatar sx={{ width: 80, height: 80, bgcolor: "#e4e6eb" }}>
                  <PeopleIcon sx={{ fontSize: 40, color: "#65676b" }} />
                </Avatar>
              )}
              <IconButton
                size="small"
                onClick={() => avatarInputRef.current?.click()}
                disabled={isUploadingAvatar}
                sx={{
                  position: "absolute",
                  bottom: -4,
                  right: -4,
                  width: 28,
                  height: 28,
                  bgcolor: "#e4e6eb",
                  border: "2px solid white",
                  "&:hover": { bgcolor: "#d4d6db" },
                }}
              >
                {isUploadingAvatar ? (
                  <CircularProgress size={14} />
                ) : (
                  <PhotoCameraIcon sx={{ fontSize: 14, color: "#050505" }} />
                )}
              </IconButton>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleAvatarChange}
              />
            </Box>
          ) : (
            <Avatar
              src={localAvatar}
              sx={{ width: 80, height: 80, bgcolor: "#e4e6eb", mb: 2 }}
            />
          )}

          {/* Name with Edit */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              mb: 2,
              px: 2,
              width: "100%",
            }}
          >
            {editingName && isGroup ? (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  width: "100%",
                  justifyContent: "center",
                }}
              >
                <TextField
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveGroupName();
                    if (e.key === "Escape") {
                      setEditingName(false);
                      setEditedName(conversation.fullName);
                    }
                  }}
                  autoFocus
                  size="small"
                  sx={{ flex: 1, maxWidth: 200 }}
                  inputProps={{
                    style: { textAlign: "center", fontSize: 16, fontWeight: 600 },
                  }}
                />
                <IconButton
                  size="small"
                  onClick={handleSaveGroupName}
                  disabled={isSavingName}
                >
                  {isSavingName ? (
                    <CircularProgress size={16} />
                  ) : (
                    <CheckIcon sx={{ fontSize: 18, color: "#1877f2" }} />
                  )}
                </IconButton>
                <IconButton
                  size="small"
                  onClick={() => {
                    setEditingName(false);
                    setEditedName(conversation.fullName);
                  }}
                >
                  <CloseIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Box>
            ) : (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  justifyContent: "center",
                  width: "100%",
                }}
              >
                <Typography
                  fontSize={20}
                  fontWeight={600}
                  color="#050505"
                  textAlign="center"
                >
                  {conversation.nickname || conversation.fullName}
                </Typography>
                {isGroup && (
                  <IconButton
                    size="small"
                    onClick={() => setEditingName(true)}
                    sx={{ color: "#65676b", p: 0.5 }}
                  >
                    <EditIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                )}
              </Box>
            )}
          </Box>

          {/* Quick Action Buttons */}
          <Box
            sx={{
              display: "flex",
              gap: 2,
              justifyContent: "center",
              width: "100%",
              px: 2,
              mb: 2,
            }}
          >
            {isAlone ? null : isGroup ? (
              <>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <IconButton
                    onClick={() => onMuteToggle && onMuteToggle(!isMuted)}
                    sx={{
                      width: 36,
                      height: 36,
                      bgcolor: isMuted ? "#e4e6eb" : "transparent",
                      color: "#65676b",
                    }}
                  >
                    {isMuted ? <NotificationsOffIcon sx={{ fontSize: 20 }} /> : <NotificationsIcon sx={{ fontSize: 20 }} />}
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    {isMuted ? "Bật thông báo" : "Tắt thông báo"}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <IconButton
                    onClick={handleLocalPinToggle}
                    sx={{
                      width: 36,
                      height: 36,
                      color: "#65676b",
                      bgcolor: localIsPinned ? "#e7f3ff" : "transparent",
                    }}
                  >
                    {localIsPinned ? <PushPinIcon sx={{ fontSize: 20 }} /> : <PushPinOutlinedIcon sx={{ fontSize: 20 }} />}
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    {localIsPinned ? "Bỏ ghim" : "Ghim hội thoại"}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <IconButton
                    onClick={onAddMember}
                    sx={{ width: 36, height: 36, color: "#65676b" }}
                  >
                    <GroupAddIcon sx={{ fontSize: 20 }} />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Thêm thành viên
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <IconButton
                    onClick={onManageGroup}
                    sx={{ width: 36, height: 36, color: "#65676b" }}
                  >
                    <SettingsIcon sx={{ fontSize: 20 }} />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Quản lý nhóm
                  </Typography>
                </Box>
              </>
            ) : (
              <>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <IconButton
                    onClick={() => onMuteToggle && onMuteToggle(!isMuted)}
                    sx={{
                      width: 36,
                      height: 36,
                      bgcolor: isMuted ? "#e4e6eb" : "transparent",
                      color: "#65676b",
                    }}
                  >
                    {isMuted ? <NotificationsOffIcon sx={{ fontSize: 20 }} /> : <NotificationsIcon sx={{ fontSize: 20 }} />}
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    {isMuted ? "Bật thông báo" : "Tắt thông báo"}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <IconButton
                    onClick={handleLocalPinToggle}
                    sx={{
                      width: 36,
                      height: 36,
                      color: "#65676b",
                      bgcolor: localIsPinned ? "#e7f3ff" : "transparent",
                    }}
                  >
                    {localIsPinned ? <PushPinIcon sx={{ fontSize: 20 }} /> : <PushPinOutlinedIcon sx={{ fontSize: 20 }} />}
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    {localIsPinned ? "Bỏ ghim" : "Ghim hội thoại"}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <IconButton
                    onClick={onCreateGroup}
                    sx={{ width: 36, height: 36, color: "#65676b" }}
                  >
                    <GroupAddIcon sx={{ fontSize: 20 }} />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Tạo nhóm trò chuyện
                  </Typography>
                </Box>
              </>
            )}
          </Box>
        </Box>

        {/* My Document: Storage info */}
        {isAlone && (
          <>
            <Divider sx={{ my: 1 }} />
            <Box sx={{ px: 2, py: 1.5 }}>
              <Typography fontSize={14} fontWeight={600} color="#050505" sx={{ mb: 1 }}>
                My Documents
              </Typography>
              <Typography fontSize={12} color="#65676b" sx={{ mb: 1.5 }}>
                Lưu trữ và truy cập nhanh những nội dung quan trọng của bạn ngay trên Zalo
              </Typography>
            </Box>
            <Divider sx={{ my: 1 }} />
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                px: 2,
                py: 1.5,
                cursor: "pointer",
                "&:hover": { bgcolor: "#f0f2f5" },
              }}
            >
              <ScheduleIcon sx={{ fontSize: 20, color: "#65676b" }} />
              <Typography fontSize={14} color="#050505">
                Danh sách nhắc hẹn
              </Typography>
            </Box>
          </>
        )}

        <Divider sx={{ my: 1 }} />

        {/* ========== GROUP: Members Section ========== */}
        {isGroup && (
          <>
            <Box
              sx={{
                px: 2,
                py: 1.5,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                cursor: "pointer",
                "&:hover": { bgcolor: "#f0f2f5" },
              }}
              onClick={() => setMembersExpanded(!membersExpanded)}
            >
              <Typography fontSize={14} fontWeight={600} color="#050505">
                Thành viên nhóm ({activeParticipants.length || conversation.participantsCount || 0})
              </Typography>
              {membersExpanded ? (
                <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
              ) : (
                <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
              )}
            </Box>
            <Collapse in={membersExpanded}>
              <Box sx={{ px: 1, pb: 1.5 }}>
                {activeParticipants.length > 0 ? (
                  activeParticipants.map((p) => {
                    const fullName =
                      `${p.user.firstName || ""} ${p.user.lastName || ""}`.trim() ||
                      p.user.username ||
                      "Unknown";
                    const isCreator = p.user._id === conversation.creator;
                    const isMemberAdmin = p.isAdmin;
                    const isMe = p.user._id === userId;

                    return (
                      <Box
                        key={p.user._id}
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1.5,
                          px: 1,
                          py: 0.75,
                          borderRadius: 1,
                          "&:hover": { bgcolor: "#f0f2f5" },
                        }}
                      >
                        <Box sx={{ position: "relative" }}>
                          <Avatar src={p.user.avatar} sx={{ width: 36, height: 36 }} />
                          {isCreator && (
                            <Box
                              sx={{
                                position: "absolute",
                                bottom: -2,
                                right: -2,
                                width: 16,
                                height: 16,
                                borderRadius: "50%",
                                bgcolor: "#111827",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                border: "2px solid white",
                              }}
                            >
                              <VpnKeyIcon sx={{ fontSize: 9, color: "#facc15" }} />
                            </Box>
                          )}
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography
                            fontSize={13}
                            fontWeight={isCreator ? 600 : 400}
                            color="#050505"
                            noWrap
                          >
                            {fullName} {isMe && "(Bạn)"}
                          </Typography>
                          {p.nickname && (
                            <Typography fontSize={11} color="#65676b" noWrap>
                              Biệt danh: {p.nickname}
                            </Typography>
                          )}
                          {isCreator && (
                            <Typography fontSize={11} color="#1877f2">
                              Trưởng nhóm
                            </Typography>
                          )}
                          {isMemberAdmin && !isCreator && (
                            <Typography fontSize={11} color="#1877f2">
                              Phó nhóm
                            </Typography>
                          )}
                        </Box>
                        {isAdmin && !isMe && (
                          <IconButton
                            size="small"
                            onClick={(e) => {
                              setMemberMenuAnchor(e.currentTarget);
                              setSelectedMember(p);
                            }}
                            sx={{ p: 0.5 }}
                          >
                            <MoreVertIcon sx={{ fontSize: 16, color: "#65676b" }} />
                          </IconButton>
                        )}
                      </Box>
                    );
                  })
                ) : (
                  <Box sx={{ px: 1, py: 1 }}>
                    <Typography fontSize={13} color="#65676b">
                      {conversation.participantsCount || 0} thành viên
                    </Typography>
                  </Box>
                )}
                <Box
                  onClick={onAddMember}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    px: 1,
                    py: 0.75,
                    borderRadius: 1,
                    cursor: "pointer",
                    "&:hover": { bgcolor: "#f0f2f5" },
                  }}
                >
                  <Avatar sx={{ width: 36, height: 36, bgcolor: "#e4e6eb" }}>
                    <GroupAddIcon sx={{ fontSize: 18, color: "#1877f2" }} />
                  </Avatar>
                  <Typography fontSize={13} color="#1877f2" fontWeight={500}>
                    Thêm thành viên
                  </Typography>
                </Box>
              </Box>
            </Collapse>

            <Menu
              anchorEl={memberMenuAnchor}
              open={Boolean(memberMenuAnchor)}
              onClose={() => {
                setMemberMenuAnchor(null);
                setSelectedMember(null);
              }}
              PaperProps={{ sx: { borderRadius: 2, minWidth: 180 } }}
            >
              {/* Bổ nhiệm/Hủy bỏ phó nhóm - chỉ creator thấy */}
              {isCreator && selectedMember && selectedMember.user._id !== conversation.creator && (
                <MenuItem onClick={() => selectedMember && handleToggleAdminStatus(selectedMember)}>
                  <VpnKeyIcon sx={{ fontSize: 18, mr: 1, color: "#1877f2" }} />
                  <Typography fontSize={13} color="#1877f2">
                    {selectedMember.isAdmin ? "Hủy bỏ phó nhóm" : "Bổ nhiệm phó nhóm"}
                  </Typography>
                </MenuItem>
              )}
              {/* Xóa khỏi nhóm - admin có thể kick, nhưng deputy chỉ kick được member thường */}
              {selectedMember && selectedMember.user._id !== conversation.creator && (
                // Deputy không thể kick deputy khác
                (!selectedMember.isAdmin || isCreator) && (
                  <MenuItem
                    onClick={() => selectedMember && handleRemoveMember(selectedMember)}
                  >
                    <PersonRemoveIcon sx={{ fontSize: 18, mr: 1, color: "#e41e3f" }} />
                    <Typography fontSize={13} color="#e41e3f">
                      Xóa khỏi nhóm
                    </Typography>
                  </MenuItem>
                )
              )}
            </Menu>

            <Divider sx={{ my: 1 }} />
          </>
        )}

        {/* ========== Photos/Videos Section ========== */}
        <Box>
          <Box
            sx={{
              px: 2,
              py: 1.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              cursor: "pointer",
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
            onClick={() => setPhotosExpanded(!photosExpanded)}
          >
            <Typography fontSize={14} fontWeight={600} color="#050505">
              Ảnh/Video
            </Typography>
            {photosExpanded ? (
              <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
            ) : (
              <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
            )}
          </Box>
          <Collapse in={photosExpanded}>
            <Box sx={{ px: 2, pb: 2 }}>
              {loadingMedia ? (
                <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                  <CircularProgress size={20} />
                </Box>
              ) : mediaMessages.length > 0 ? (
                <>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: 1,
                      mb: 1.5,
                    }}
                  >
                    {mediaMessages.slice(0, 9).map((msg) => {
                      const attachment = msg.attachments?.[0];
                      if (!attachment) return null;
                      return (
                        <Box
                          key={msg._id}
                          sx={{
                            aspectRatio: "1",
                            borderRadius: 1,
                            overflow: "hidden",
                            cursor: "pointer",
                            bgcolor: "#e4e6eb",
                          }}
                        >
                          {attachment.mediaType === "VIDEO" ? (
                            <video
                              src={attachment.url}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                              }}
                            />
                          ) : (
                            <img
                              src={attachment.url}
                              alt={attachment.fileName}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                              }}
                              loading="lazy"
                            />
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                  <Button
                    fullWidth
                    variant="outlined"
                    onClick={() => setStorageView({ open: true, tab: 0 })}
                    sx={{
                      borderColor: "#e4e6eb",
                      color: "#050505",
                      textTransform: "none",
                      fontWeight: 500,
                      py: 1,
                    }}
                  >
                    Xem tất cả
                  </Button>
                </>
              ) : (
                <Typography
                  fontSize={13}
                  color="#65676b"
                  textAlign="center"
                  sx={{ py: 1 }}
                >
                  Chưa có ảnh/video được chia sẻ
                </Typography>
              )}
            </Box>
          </Collapse>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* ========== Files Section ========== */}
        <Box>
          <Box
            sx={{
              px: 2,
              py: 1.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              cursor: "pointer",
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
            onClick={() => setFilesExpanded(!filesExpanded)}
          >
            <Typography fontSize={14} fontWeight={600} color="#050505">
              File
            </Typography>
            {filesExpanded ? (
              <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
            ) : (
              <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
            )}
          </Box>
          <Collapse in={filesExpanded}>
            <Box sx={{ px: 2, pb: 1.5 }}>
              {loadingFiles ? (
                <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                  <CircularProgress size={20} />
                </Box>
              ) : fileMessages.length > 0 ? (
                <>
                  {fileMessages.slice(0, 5).map((msg) => {
                    const att = msg.attachments?.[0];
                    if (!att) return null;
                    const ext = att.fileName?.split(".").pop()?.toUpperCase() || "FILE";
                    return (
                      <Box
                        key={msg._id}
                        component="a"
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1.5,
                          py: 1,
                          textDecoration: "none",
                          borderRadius: 1,
                          px: 0.5,
                          "&:hover": { bgcolor: "#f0f2f5" },
                        }}
                      >
                        <Box
                          sx={{
                            width: 40,
                            height: 40,
                            borderRadius: 1.5,
                            bgcolor: getFileIconColor(att.fileName) + "18",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Typography fontSize={10} fontWeight={700} color={getFileIconColor(att.fileName)}>
                            {ext.length > 4 ? ext.substring(0, 4) : ext}
                          </Typography>
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography
                            fontSize={13}
                            fontWeight={500}
                            color="#050505"
                            noWrap
                          >
                            {att.fileName || "File"}
                          </Typography>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <Typography fontSize={11} color="#65676b">
                              {formatFileSize(att.fileSize)}
                            </Typography>
                            <AccessTimeIcon sx={{ fontSize: 12, color: "#65676b" }} />
                            <Typography fontSize={11} color="#65676b">
                              {new Date(msg.createdAt).toLocaleDateString("vi-VN")}
                            </Typography>
                          </Box>
                        </Box>
                      </Box>
                    );
                  })}
                  <Button
                    fullWidth
                    variant="outlined"
                    onClick={() => setStorageView({ open: true, tab: 1 })}
                    sx={{
                      borderColor: "#e4e6eb",
                      color: "#050505",
                      textTransform: "none",
                      fontWeight: 500,
                      py: 1,
                      mt: 1,
                    }}
                  >
                    Xem tất cả
                  </Button>
                </>
              ) : (
                <Typography
                  fontSize={13}
                  color="#65676b"
                  textAlign="center"
                  sx={{ py: 1 }}
                >
                  Chưa có file được chia sẻ
                </Typography>
              )}
            </Box>
          </Collapse>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* ========== Links Section ========== */}
        <Box>
          <Box
            sx={{
              px: 2,
              py: 1.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              cursor: "pointer",
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
            onClick={() => setLinksExpanded(!linksExpanded)}
          >
            <Typography fontSize={14} fontWeight={600} color="#050505">
              Link
            </Typography>
            {linksExpanded ? (
              <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
            ) : (
              <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
            )}
          </Box>
          <Collapse in={linksExpanded}>
            <Box sx={{ px: 2, pb: 1.5 }}>
              {linkMessages.length > 0 ? (
                <>
                  {linkMessages.slice(0, 5).map((link, idx) => (
                    <Box
                      key={idx}
                      component="a"
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1.5,
                        py: 1,
                        textDecoration: "none",
                        borderRadius: 1,
                        px: 0.5,
                        "&:hover": { bgcolor: "#f0f2f5" },
                      }}
                    >
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: 1,
                          bgcolor: "#e8f0fe",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <LinkIcon sx={{ fontSize: 20, color: "#1877f2" }} />
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography
                          fontSize={13}
                          fontWeight={500}
                          color="#050505"
                          noWrap
                        >
                          {link.url.length > 40
                            ? link.url.substring(0, 40) + "..."
                            : link.url}
                        </Typography>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                          <Typography fontSize={11} color="#1877f2">
                            {link.domain}
                          </Typography>
                          <Typography fontSize={11} color="#65676b">
                            {link.date}
                          </Typography>
                        </Box>
                      </Box>
                    </Box>
                  ))}
                  <Button
                    fullWidth
                    variant="outlined"
                    onClick={() => setStorageView({ open: true, tab: 2 })}
                    sx={{
                      borderColor: "#e4e6eb",
                      color: "#050505",
                      textTransform: "none",
                      fontWeight: 500,
                      py: 1,
                      mt: 1,
                    }}
                  >
                    Xem tất cả
                  </Button>
                </>
              ) : (
                <Typography
                  fontSize={13}
                  color="#65676b"
                  textAlign="center"
                  sx={{ py: 1 }}
                >
                  Chưa có link được chia sẻ
                </Typography>
              )}
            </Box>
          </Collapse>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* ========== Group Settings (Quản lý nhóm - Zalo style) ========== */}
        {isGroup && isAdmin && (
          <>
            <Box>
              <Box sx={{ px: 2, py: 1.5 }}>
                <Typography fontSize={14} fontWeight={600} color="#050505">
                  Quản lý nhóm
                </Typography>
                <Typography fontSize={11} color="#7589a3" sx={{ mt: 0.5, display: "flex", alignItems: "center", gap: 0.5 }}>
                  🔒 Tính năng chỉ dành cho quản trị viên
                </Typography>
              </Box>

              {/* Member permissions section */}
              <Box sx={{ px: 2, pb: 1 }}>
                <Typography fontSize={12} fontWeight={600} color="#7589a3" sx={{ mb: 1 }}>
                  Cho phép các thành viên trong nhóm:
                </Typography>

                {/* allowMembersToChangeName */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Thay đổi tên & ảnh đại diện của nhóm</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={conversation.settings?.allowMembersToChangeName ?? true}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { allowMembersToChangeName: e.target.checked } },
                        (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success("Đã cập nhật") : toast.error(r?.error || "Thất bại"); });
                    }}
                  />
                </Box>

                {/* allowMembersToPin */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Ghim tin nhắn, ghi chú, bình chọn lên đầu hội thoại</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={conversation.settings?.allowMembersToPin ?? true}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { allowMembersToPin: e.target.checked } },
                        (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success("Đã cập nhật") : toast.error(r?.error || "Thất bại"); });
                    }}
                  />
                </Box>

                {/* allowMembersToCreateNote */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Tạo mới ghi chú, nhắc hẹn</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={conversation.settings?.allowMembersToCreateNote ?? true}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { allowMembersToCreateNote: e.target.checked } },
                        (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success("Đã cập nhật") : toast.error(r?.error || "Thất bại"); });
                    }}
                  />
                </Box>

                {/* allowMembersToCreatePoll */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Tạo mới bình chọn</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={conversation.settings?.allowMembersToCreatePoll ?? true}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { allowMembersToCreatePoll: e.target.checked } },
                        (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success("Đã cập nhật") : toast.error(r?.error || "Thất bại"); });
                    }}
                  />
                </Box>

                {/* onlyAdminCanChat (Gửi tin nhắn) */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Gửi tin nhắn</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={!(conversation.settings?.onlyAdminCanChat ?? false)}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { onlyAdminCanChat: !e.target.checked } },
                        (r: { success: boolean; error?: string }) => {
                          setSettingsLoading(false);
                          r?.success ? toast.success(!e.target.checked ? "Đã bật chế độ chỉ quản trị viên được nhắn tin" : "Đã tắt chế độ chỉ quản trị viên được nhắn tin") : toast.error(r?.error || "Thất bại");
                        });
                    }}
                  />
                </Box>
              </Box>

              {/* Approval, Admin marking, History settings */}
              <Divider sx={{ mx: 2 }} />
              <Box sx={{ px: 2, py: 1 }}>
                {/* requireApproval */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Chế độ phê duyệt thành viên mới</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={conversation.settings?.requireApproval ?? false}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { requireApproval: e.target.checked } },
                        (r: { success: boolean; error?: string }) => {
                          setSettingsLoading(false);
                          r?.success ? toast.success(e.target.checked ? "Đã bật chế độ duyệt thành viên" : "Đã tắt chế độ duyệt thành viên") : toast.error(r?.error || "Thất bại");
                        });
                    }}
                  />
                </Box>

                {/* markAdminMessages */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Đánh dấu tin nhắn từ trưởng/phó nhóm</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={conversation.settings?.markAdminMessages ?? false}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { markAdminMessages: e.target.checked } },
                        (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success("Đã cập nhật") : toast.error(r?.error || "Thất bại"); });
                    }}
                  />
                </Box>

                {/* allowNewMembersToReadHistory */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Cho phép thành viên mới đọc tin nhắn gần nhất</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={conversation.settings?.allowNewMembersToReadHistory ?? true}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { allowNewMembersToReadHistory: e.target.checked } },
                        (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success("Đã cập nhật") : toast.error(r?.error || "Thất bại"); });
                    }}
                  />
                </Box>

                {/* allowMembersToAdd */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505">Cho phép thành viên thêm người mới</Typography>
                  <Switch size="small" disabled={settingsLoading}
                    checked={conversation.settings?.allowMembersToAdd ?? true}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { allowMembersToAdd: e.target.checked } },
                        (r: { success: boolean; error?: string }) => {
                          setSettingsLoading(false);
                          r?.success ? toast.success(e.target.checked ? "Đã cho phép thành viên thêm người mới" : "Đã tắt quyền thêm người của thành viên") : toast.error(r?.error || "Thất bại");
                        });
                    }}
                  />
                </Box>
              </Box>
            </Box>
            <Divider sx={{ my: 1 }} />
          </>
        )}

        {/* ========== Join Requests (Yêu cầu tham gia nhóm) ========== */}
        {isGroup && isAdmin && conversation.settings?.requireApproval && (
          <>
            <Box>
              <Box
                sx={{
                  px: 2,
                  py: 1.5,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  cursor: "pointer",
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
                onClick={() => setJoinRequestsExpanded(!joinRequestsExpanded)}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <Typography fontSize={14} fontWeight={600} color="#050505">
                    Yêu cầu tham gia
                  </Typography>
                  {(conversation.joinRequests?.length ?? 0) > 0 && (
                    <Box
                      sx={{
                        bgcolor: "#e74c3c",
                        color: "white",
                        borderRadius: "50%",
                        width: 20,
                        height: 20,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {conversation.joinRequests?.length}
                    </Box>
                  )}
                </Box>
                {joinRequestsExpanded ? (
                  <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
                ) : (
                  <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
                )}
              </Box>
              <Collapse in={joinRequestsExpanded}>
                <Box sx={{ px: 2, pb: 1.5 }}>
                  {(!conversation.joinRequests || conversation.joinRequests.length === 0) ? (
                    <Typography fontSize={13} color="#9ca3af" sx={{ py: 1, textAlign: "center" }}>
                      Không có yêu cầu nào
                    </Typography>
                  ) : (
                    conversation.joinRequests.map((request) => {
                      const reqUser = request.user;
                      const reqName = reqUser
                        ? `${reqUser.firstName || ""} ${reqUser.lastName || ""}`.trim() || reqUser.username || "Ai đó"
                        : "Ai đó";
                      return (
                        <Box
                          key={typeof reqUser === 'object' ? reqUser._id : String(reqUser)}
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1.5,
                            py: 1,
                            borderBottom: "1px solid #f0f2f5",
                            "&:last-child": { borderBottom: "none" },
                          }}
                        >
                          <Avatar
                            src={typeof reqUser === 'object' ? reqUser.avatar : undefined}
                            sx={{ width: 36, height: 36 }}
                          />
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography fontSize={13} fontWeight={600} color="#050505" noWrap>
                              {reqName}
                            </Typography>
                            {request.description && (
                              <Typography fontSize={12} color="#65676b" noWrap>
                                {request.description}
                              </Typography>
                            )}
                          </Box>
                          <Box sx={{ display: "flex", gap: 0.5 }}>
                            <Button
                              size="small"
                              variant="contained"
                              onClick={() => {
                                if (!socketChat) return;
                                const reqUserId = typeof reqUser === 'object' ? reqUser._id : String(reqUser);
                                socketChat.emit(
                                  "group:approveJoin",
                                  {
                                    conversationId: conversation._id,
                                    requestUserId: reqUserId,
                                  },
                                  (response: { success: boolean; error?: string }) => {
                                    if (response?.success) {
                                      toast.success(`Đã duyệt ${reqName} vào nhóm`);
                                    } else {
                                      toast.error(response?.error || "Thao tác thất bại");
                                    }
                                  }
                                );
                              }}
                              sx={{
                                minWidth: 0,
                                px: 1.5,
                                py: 0.5,
                                fontSize: 12,
                                borderRadius: 1.5,
                                bgcolor: "#0068ff",
                                textTransform: "none",
                                "&:hover": { bgcolor: "#0055d4" },
                              }}
                            >
                              Duyệt
                            </Button>
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => {
                                if (!socketChat) return;
                                const reqUserId = typeof reqUser === 'object' ? reqUser._id : String(reqUser);
                                socketChat.emit(
                                  "group:rejectJoin",
                                  {
                                    conversationId: conversation._id,
                                    requestUserId: reqUserId,
                                  },
                                  (response: { success: boolean; error?: string }) => {
                                    if (response?.success) {
                                      toast.success(`Đã từ chối ${reqName}`);
                                    } else {
                                      toast.error(response?.error || "Thao tác thất bại");
                                    }
                                  }
                                );
                              }}
                              sx={{
                                minWidth: 0,
                                px: 1.5,
                                py: 0.5,
                                fontSize: 12,
                                borderRadius: 1.5,
                                color: "#65676b",
                                borderColor: "#d1d5db",
                                textTransform: "none",
                                "&:hover": { bgcolor: "#f0f2f5", borderColor: "#c4c4c4" },
                              }}
                            >
                              Từ chối
                            </Button>
                          </Box>
                        </Box>
                      );
                    })
                  )}
                </Box>
              </Collapse>
            </Box>
            <Divider sx={{ my: 1 }} />
          </>
        )}

        {/* ========== Security Settings ========== */}
        <Box>
          <Box
            sx={{
              px: 2,
              py: 1.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              cursor: "pointer",
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
            onClick={() => setSecurityExpanded(!securityExpanded)}
          >
            <Typography fontSize={14} fontWeight={600} color="#050505">
              Thiết lập bảo mật
            </Typography>
            {securityExpanded ? (
              <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
            ) : (
              <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
            )}
          </Box>
          <Collapse in={securityExpanded}>
            <Box sx={{ px: 2, pb: 1.5 }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 1.5,
                  py: 1.5,
                }}
              >
                <AccessTimeIcon
                  sx={{ fontSize: 20, color: "#65676b", mt: 0.5 }}
                />
                <Box sx={{ flex: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Typography fontSize={14} color="#65676b">
                      Tin nhắn tự xóa
                    </Typography>
                    <IconButton size="small" sx={{ p: 0, color: "#65676b" }}>
                      <HelpOutlineIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Box>
                  <Typography fontSize={12} color="#65676b" sx={{ mt: 0.5 }}>
                    {isGroup
                      ? "Chỉ dành cho trưởng hoặc phó nhóm"
                      : "Không bao giờ"}
                  </Typography>
                </Box>
              </Box>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  py: 1.5,
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <VisibilityOffIcon sx={{ fontSize: 20, color: "#65676b" }} />
                  <Typography fontSize={14} color="#050505">
                    Ẩn trò chuyện
                  </Typography>
                </Box>
                <Switch
                  checked={hideChat}
                  onChange={(e) => setHideChat(e.target.checked)}
                  size="small"
                />
              </Box>
            </Box>
          </Collapse>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* ========== Action Buttons ========== */}
        <Box sx={{ px: 2 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              py: 1.5,
              cursor: "pointer",
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
            onClick={onReport}
          >
            <ReportIcon sx={{ fontSize: 20, color: "#e41e3f" }} />
            <Typography fontSize={14} fontWeight={600} color="#050505">
              Báo xấu
            </Typography>
          </Box>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              py: 1.5,
              cursor: "pointer",
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
            onClick={onDeleteHistory}
          >
            <DeleteIcon sx={{ fontSize: 20, color: "#e41e3f" }} />
            <Typography fontSize={14} fontWeight={600} color="#e41e3f">
              Xoá lịch sử trò chuyện
            </Typography>
          </Box>
          {isGroup && (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                py: 1.5,
                cursor: "pointer",
                "&:hover": { bgcolor: "#f0f2f5" },
              }}
              onClick={onLeaveGroup}
            >
              <ExitToAppIcon sx={{ fontSize: 20, color: "#e41e3f" }} />
              <Typography fontSize={14} fontWeight={600} color="#050505">
                Rời nhóm
              </Typography>
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}
