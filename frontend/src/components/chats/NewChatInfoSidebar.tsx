"use client";
import React, { useState, useEffect, useRef, useMemo } from "react";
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
  Checkbox,
  Dialog,
  DialogContent,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import EditIcon from "@mui/icons-material/Edit";
import CheckIcon from "@mui/icons-material/Check";
import NotificationsOffIcon from "@mui/icons-material/NotificationsOff";
import NotificationsIcon from "@mui/icons-material/Notifications";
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
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import PersonRemoveIcon from "@mui/icons-material/PersonRemove";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import CloudQueueIcon from "@mui/icons-material/CloudQueue";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import ShareIcon from "@mui/icons-material/Share";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ScheduleIcon from "@mui/icons-material/Schedule";
import PaletteIcon from "@mui/icons-material/Palette";
import QrCodeIcon from "@mui/icons-material/QrCode";
import ThemePickerDialog from "./ThemePickerDialog";
import { useSocket } from "@/contexts/SocketContext";
import { chatService } from "@/services/chat.service";
import { uploadService } from "@/services/upload.service";
import { MessageResponse } from "@/types/chat";
import MediaStorageView from "./MediaStorageView";
import ShareDialog from "./ShareDialog";
import { ConversationParticipant, ConversationResponseData } from "@/types/conversation";
import { AccountType } from "@/types/account";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import LightboxZoom from "yet-another-react-lightbox/plugins/zoom";
import LightboxDownload from "yet-another-react-lightbox/plugins/download";
import { normalizeAvatarUrl, getAvatarFallback } from "@/utils/avatarFallback";
import { relationshipService } from "@/services/relationship.service";
import { useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "");

interface NewChatInfoSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: ConversationResponseData;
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
  onDissolveGroup?: () => void;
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

  const renderParticipantAvatar = (p: ConversationParticipant, posStyle: object) => {
    const avatarUrl = normalizeAvatarUrl(p.user.avatar);
    const fallbackName = `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() || p.user.username || 'User';
    const fb = getAvatarFallback({
      firstName: p.user.firstName,
      lastName: p.user.lastName,
      username: p.user.username,
      fullName: fallbackName,
      seed: p.user._id,
    });
    return (
      <Avatar
        key={p.user._id}
        src={avatarUrl || undefined}
        sx={{
          width: itemSize, height: itemSize,
          position: 'absolute', ...posStyle,
          border: '2px solid white', boxSizing: 'content-box',
          bgcolor: !avatarUrl ? fb.backgroundColor : undefined,
          fontSize: itemSize * 0.4, fontWeight: 700,
        }}
      >
        {!avatarUrl ? fb.initials : null}
      </Avatar>
    );
  };

  if (participants.length === 2) {
    const positions = [
      { top: 0, left: 0 },
      { bottom: 0, right: 0 },
    ];
    return (
      <Box sx={{ position: 'relative', width: size, height: size }}>
        {participants.map((p, idx) => renderParticipantAvatar(p, positions[idx]))}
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
        {participants.map((p, idx) => renderParticipantAvatar(p, positions[idx]))}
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
        {participants.map((p, idx) => renderParticipantAvatar(p, positions[idx]))}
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
      {participants.slice(0, 3).map((p, idx) => renderParticipantAvatar(p, positions[idx]))}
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
  onDeleteHistory,
  onLeaveGroup,
  onDissolveGroup,
  onReport,
}: NewChatInfoSidebarProps) {
  const { socketChat } = useSocket();
  const queryClient = useQueryClient();

  // Compute display name from ConversationResponseData
  const displayName = useMemo(() => {
    if (conversation.type === 'GROUP') return conversation.nickname || 'Nhóm chat';
    if (conversation.type === 'ALONE') return 'My Document';
    const other = conversation.participants?.find(p => p.user._id !== userId);
    const u = other?.user;
    return `${u?.firstName || ''} ${u?.lastName || ''}`.trim() || u?.username || '';
  }, [conversation.type, conversation.nickname, conversation.participants, userId]);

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
  }, [conversation._id, conversation.participants, userId, isPinned, localIsPinned]);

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
  const [customizeExpanded, setCustomizeExpanded] = useState(false);
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [joinRequestsExpanded, setJoinRequestsExpanded] = useState(true);
  const [membersExpanded, setMembersExpanded] = useState(true);
  const [hideChat, setHideChat] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [storageView, setStorageView] = useState<{ open: boolean; tab: number }>({ open: false, tab: 0 });
  const [manageGroupView, setManageGroupView] = useState(false);
  const [memberListView, setMemberListView] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [localJoinRequests, setLocalJoinRequests] = useState(conversation.joinRequests || []);

  // Nickname (biệt danh) for DM
  const [nicknameDialogOpen, setNicknameDialogOpen] = useState(false);
  const [nicknameTargetId, setNicknameTargetId] = useState<string | null>(null);
  const [nicknameInput, setNicknameInput] = useState("");

  const isGroup = conversation.type === "GROUP";

  const otherParticipant = useMemo(() => {
    if (isGroup) return null;
    return conversation.participants?.find(p => p.user._id !== userId)?.user || null;
  }, [conversation.participants, userId, isGroup]);

  const handleSaveNicknameDM = () => {
    if (!socketChat || !nicknameTargetId) return;
    socketChat.emit("conversation:changeNickname", {
      conversationId: conversation._id,
      targetUserId: nicknameTargetId,
      nickname: nicknameInput.trim(),
    });
    setNicknameDialogOpen(false);
    setNicknameTargetId(null);
    setNicknameInput("");
  };

  const handleThemeChange = (themeId: string) => {
    if (!socketChat) return;
    socketChat.emit("conversation:changeTheme", {
      conversationId: conversation._id,
      themeId,
    });
    setThemePickerOpen(false);
    toast.success("Đã áp dụng chủ đề mới");
  };

  // Sync join requests from prop
  useEffect(() => {
    setLocalJoinRequests(conversation.joinRequests || []);
  }, [conversation.joinRequests]);

  // Edit group name
  const [editingName, setEditingName] = useState(false);
  const [editedName, setEditedName] = useState(displayName);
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

  // Listen for join request events
  useEffect(() => {
    if (!socketChat) return;
    const handleJoinRequested = (data: { conversationId: string; user: AccountType; description?: string; requestedAt: Date }) => {
      if (data.conversationId === conversation._id) {
        setLocalJoinRequests(prev => [...prev, { user: data.user, description: data.description, requestedAt: data.requestedAt }]);
      }
    };
    const handleJoinApproved = (data: { conversation?: ConversationResponseData; requestUserId: string }) => {
      const convId = data.conversation?._id || conversation._id;
      if (String(convId) === conversation._id) {
        setLocalJoinRequests(prev => prev.filter(r => {
          const uid = typeof r.user === 'object' ? r.user._id : String(r.user);
          return uid !== data.requestUserId;
        }));
      }
    };
    const handleJoinRejected = (data: { conversationId: string; requestUserId: string }) => {
      if (data.conversationId === conversation._id) {
        setLocalJoinRequests(prev => prev.filter(r => {
          const uid = typeof r.user === 'object' ? r.user._id : String(r.user);
          return uid !== data.requestUserId;
        }));
      }
    };
    socketChat.on('group:joinRequested', handleJoinRequested);
    socketChat.on('group:joinApproved', handleJoinApproved);
    socketChat.on('group:joinRejected', handleJoinRejected);
    return () => {
      socketChat.off('group:joinRequested', handleJoinRequested);
      socketChat.off('group:joinApproved', handleJoinApproved);
      socketChat.off('group:joinRejected', handleJoinRejected);
    };
  }, [socketChat, conversation._id]);

  // Data states
  const [mediaMessages, setMediaMessages] = useState<MessageResponse[]>([]);
  const [fileMessages, setFileMessages] = useState<MessageResponse[]>([]);
  const [linkMessages, setLinkMessages] = useState<{ url: string; domain: string; date: string }[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);

  // Lightbox state for media preview
  const [lbOpen, setLbOpen] = useState(false);
  const [lbSlides, setLbSlides] = useState<{ src: string; download?: string }[]>([]);
  const [lbIndex, setLbIndex] = useState(0);

  // Join request detail modal
  const [selectedJoinRequest, setSelectedJoinRequest] = useState<{
    user: AccountType;
    description?: string;
    requestedAt?: Date;
  } | null>(null);

  // Member management
  const [memberMenuAnchor, setMemberMenuAnchor] = useState<HTMLElement | null>(null);
  const [selectedMember, setSelectedMember] = useState<ConversationParticipant | null>(null);
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [friendsLoaded, setFriendsLoaded] = useState(false);
  const [sentRequestIds, setSentRequestIds] = useState<Set<string>>(new Set());
  const [pendingFriendId, setPendingFriendId] = useState<string | null>(null);

  const isAlone = conversation.type === 'ALONE';
  const creatorId = useMemo(() => {
    const creator = conversation.creator;
    if (creator && typeof creator === 'object') {
      return String((creator as { _id?: string })._id || '');
    }

    return String(creator || '');
  }, [conversation.creator]);
  const isCreator = creatorId === String(userId);
  // Check if current user is admin (deputy)
  const myParticipant = (conversation.participants || []).find(
    (p) => p.user._id === userId
  );
  const isAdmin = isCreator || myParticipant?.isAdmin;

  const activeParticipants = (conversation.participants || []).filter(
    (p) => !p.kickedAt && !p.leftAt
  );

  useEffect(() => {
    if (!memberListView || !userId) return;

    let isMounted = true;
    relationshipService.getFriends()
      .then((response) => {
        if (!isMounted) return;
        const ids = new Set<string>();
        (response.data || []).forEach((friend: any) => {
          const friendId = String(friend?._id || friend?.id || friend?.user?._id || friend?.friendId?._id || '');
          if (friendId) ids.add(friendId);
        });
        setFriendIds(ids);
        setFriendsLoaded(true);
      })
      .catch(() => {
        if (!isMounted) return;
        setFriendsLoaded(true);
      });

    // Load lời mời đã gửi để hiển thị nút "Hủy lời mời" đúng trạng thái
    relationshipService.getSentFriendRequests()
      .then((response) => {
        if (!isMounted) return;
        const ids = new Set<string>();
        (response.data || []).forEach((req: any) => {
          const targetId = String(req?._id || req?.id || req?.user?._id || req?.friendId?._id || req?.friendId || '');
          if (targetId) ids.add(targetId);
        });
        setSentRequestIds(ids);
      })
      .catch(() => {
        // ignore
      });

    return () => {
      isMounted = false;
    };
  }, [memberListView, userId]);

  useEffect(() => {
    setEditedName(conversation.nickname || displayName);
  }, [conversation._id, conversation.nickname, displayName]);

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
    if (!socketChat || !editedName.trim() || editedName === displayName) {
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
          setEditedName(displayName);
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

  const handleTransferOwnership = (member: ConversationParticipant) => {
    if (!socketChat || !isCreator) {
      toast.error("Chỉ trưởng nhóm mới có thể chuyển quyền trưởng nhóm");
      setMemberMenuAnchor(null);
      setSelectedMember(null);
      return;
    }

    socketChat.emit(
      "conversation:owner:transfer",
      { conversationId: conversation._id, targetUserId: member.user._id },
      (response: { success: boolean; error?: string }) => {
        if (response?.success) {
          toast.success("Đã chuyển quyền trưởng nhóm");
          queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
        } else {
          toast.error(response?.error || "Không thể chuyển quyền trưởng nhóm");
        }
      }
    );
    setMemberMenuAnchor(null);
    setSelectedMember(null);
  };

  const handleAddFriend = async (member: ConversationParticipant) => {
    if (!userId || !member.user._id || pendingFriendId) return;

    setPendingFriendId(member.user._id);
    try {
      await relationshipService.addFriend(userId, member.user._id);
      setSentRequestIds((prev) => {
        const next = new Set(prev);
        next.add(member.user._id);
        return next;
      });
      toast.success("Đã gửi lời mời kết bạn");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Không thể gửi lời mời kết bạn");
    } finally {
      setPendingFriendId(null);
      setMemberMenuAnchor(null);
      setSelectedMember(null);
    }
  };

  const handleCancelFriendRequest = async (member: ConversationParticipant) => {
    if (!userId || !member.user._id || pendingFriendId) return;

    setPendingFriendId(member.user._id);
    try {
      await relationshipService.updateStatusRelationship(userId, member.user._id, 'CANCELED');
      setSentRequestIds((prev) => {
        const next = new Set(prev);
        next.delete(member.user._id);
        return next;
      });
      toast.success("Đã hủy lời mời kết bạn");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Không thể hủy lời mời kết bạn");
    } finally {
      setPendingFriendId(null);
    }
  };

  if (!isOpen) return null;

  // Show storage view when "Xem tất cả" is clicked
  if (storageView.open) {
    return (
      <Box
        sx={{
          width: 380,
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

  // Show manage group sub-page (Zalo style — full panel with back button)
  if (manageGroupView) {
    return (
      <Box
        sx={{
          width: 380,
          height: "100vh",
          bgcolor: "white",
          borderLeft: "1px solid #e4e6eb",
          display: "flex",
          flexDirection: "column",
          overflow: "auto",
        }}
      >
        {/* Header with back button */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            p: 2,
            borderBottom: "1px solid #e4e6eb",
            gap: 1,
          }}
        >
          <IconButton onClick={() => setManageGroupView(false)} sx={{ p: 0.5 }}>
            <ArrowBackIcon sx={{ fontSize: 20 }} />
          </IconButton>
          <Typography fontWeight={600} fontSize={16} color="#050505" sx={{ flex: 1, textAlign: "center", mr: 3.5 }}>
            Quản lý nhóm
          </Typography>
        </Box>

        {/* Member permissions section */}
        <Box sx={{ px: 2, pt: 2, pb: 1 }}>
          <Typography fontSize={13} fontWeight={600} color="#7589a3" sx={{ mb: 1.5 }}>
            Cho phép các thành viên trong nhóm:
          </Typography>

          {isAdmin ? (
            <>
              {/* Admin view — Checkboxes (like Zalo image 3) */}
              {[
                { label: "Thay đổi tên & ảnh đại diện của nhóm", key: "allowMembersToChangeName" as const, checked: conversation.settings?.allowMembersToChangeName ?? true },
                { label: "Ghim tin nhắn, ghi chú, bình chọn lên đầu hội thoại", key: "allowMembersToPin" as const, checked: conversation.settings?.allowMembersToPin ?? true },
                { label: "Tạo mới ghi chú, nhắc hẹn", key: "allowMembersToCreateNote" as const, checked: conversation.settings?.allowMembersToCreateNote ?? true },
                { label: "Tạo mới bình chọn", key: "allowMembersToCreatePoll" as const, checked: conversation.settings?.allowMembersToCreatePoll ?? true },
                { label: "Gửi tin nhắn", key: "onlyAdminCanChat" as const, checked: !(conversation.settings?.onlyAdminCanChat ?? false) },
              ].map((item) => (
                <Box key={item.label} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505" sx={{ pr: 1, flex: 1 }}>{item.label}</Typography>
                  <Checkbox size="small" disabled={settingsLoading}
                    checked={item.checked}
                    onChange={(e) => {
                      if (!socketChat || settingsLoading) return;
                      setSettingsLoading(true);
                      const settings = item.key === "onlyAdminCanChat"
                        ? { onlyAdminCanChat: !e.target.checked }
                        : { [item.key]: e.target.checked };
                      socketChat.emit("conversation:settings", { conversationId: conversation._id, settings },
                        (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success("Đã cập nhật") : toast.error(r?.error || "Thất bại"); });
                    }}
                    sx={{ p: 0.5, color: "#1a73e8", '&.Mui-checked': { color: "#1a73e8" } }}
                  />
                </Box>
              ))}
            </>
          ) : (
            <>
              {/* Non-admin view — read-only checkboxes */}
              {[
                { label: "Thay đổi tên & ảnh đại diện của nhóm", checked: conversation.settings?.allowMembersToChangeName ?? true },
                { label: "Ghim tin nhắn, ghi chú, bình chọn lên đầu hội thoại", checked: conversation.settings?.allowMembersToPin ?? true },
                { label: "Tạo mới ghi chú, nhắc hẹn", checked: conversation.settings?.allowMembersToCreateNote ?? true },
                { label: "Tạo mới bình chọn", checked: conversation.settings?.allowMembersToCreatePoll ?? true },
                { label: "Gửi tin nhắn", checked: !(conversation.settings?.onlyAdminCanChat ?? false) },
              ].map((item) => (
                <Box key={item.label} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                  <Typography fontSize={13} color="#050505" sx={{ pr: 1, flex: 1 }}>{item.label}</Typography>
                  <Checkbox size="small" checked={item.checked} disabled
                    sx={{ p: 0.5, '&.Mui-disabled': { color: item.checked ? '#1a73e8' : undefined } }}
                  />
                </Box>
              ))}
            </>
          )}
        </Box>

        <Divider />

        {/* Lower settings with Switches */}
        <Box sx={{ px: 2, py: 1 }}>
          {isAdmin ? (
            <>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                <Typography fontSize={13} color="#050505">Chế độ phê duyệt thành viên mới</Typography>
                <Switch size="small" disabled={settingsLoading}
                  checked={conversation.settings?.requireApproval ?? false}
                  onChange={(e) => {
                    if (!socketChat || settingsLoading) return;
                    setSettingsLoading(true);
                    socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { requireApproval: e.target.checked } },
                      (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success(e.target.checked ? "Đã bật chế độ duyệt thành viên" : "Đã tắt chế độ duyệt thành viên") : toast.error(r?.error || "Thất bại"); });
                  }}
                />
              </Box>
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
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                <Typography fontSize={13} color="#050505">Cho phép thành viên thêm người mới</Typography>
                <Switch size="small" disabled={settingsLoading}
                  checked={conversation.settings?.allowMembersToAdd ?? true}
                  onChange={(e) => {
                    if (!socketChat || settingsLoading) return;
                    setSettingsLoading(true);
                    socketChat.emit("conversation:settings", { conversationId: conversation._id, settings: { allowMembersToAdd: e.target.checked } },
                      (r: { success: boolean; error?: string }) => { setSettingsLoading(false); r?.success ? toast.success(e.target.checked ? "Đã cho phép thành viên thêm người mới" : "Đã tắt quyền thêm người của thành viên") : toast.error(r?.error || "Thất bại"); });
                  }}
                />
              </Box>
            </>
          ) : (
            <>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                <Typography fontSize={13} color="#050505">Chế độ phê duyệt thành viên mới</Typography>
                <Switch size="small" disabled checked={conversation.settings?.requireApproval ?? false} />
              </Box>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                <Typography fontSize={13} color="#050505">Đánh dấu tin nhắn từ trưởng/phó nhóm</Typography>
                <Switch size="small" disabled checked={conversation.settings?.markAdminMessages ?? false} />
              </Box>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
                <Typography fontSize={13} color="#050505">Cho phép thành viên mới đọc tin nhắn gần nhất</Typography>
                <Switch size="small" disabled checked={conversation.settings?.allowNewMembersToReadHistory ?? true} />
              </Box>
            </>
          )}
        </Box>
      </Box>
    );
  }

  // Show member list sub-page (Zalo style — image 3)
  if (memberListView) {
    return (
      <Box
        sx={{
          width: 380,
          height: "100vh",
          bgcolor: "white",
          borderLeft: "1px solid #e4e6eb",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            p: 2,
            borderBottom: "1px solid #e4e6eb",
            gap: 1,
          }}
        >
          <IconButton onClick={() => setMemberListView(false)} sx={{ p: 0.5 }}>
            <ArrowBackIcon sx={{ fontSize: 20 }} />
          </IconButton>
          <Typography fontWeight={600} fontSize={16} color="#050505" sx={{ flex: 1, textAlign: "center", mr: 3.5 }}>
            Thành viên
          </Typography>
        </Box>

        {/* Add member button */}
        <Box sx={{ px: 2, pt: 2, pb: 1 }}>
          <Button
            variant="outlined"
            fullWidth
            startIcon={<GroupAddIcon />}
            onClick={onAddMember}
            sx={{
              borderColor: "#1877f2",
              color: "#1877f2",
              borderRadius: 3,
              textTransform: "none",
              fontWeight: 600,
              fontSize: 13,
              py: 1,
              "&:hover": { borderColor: "#1877f2", bgcolor: "rgba(24,119,242,0.04)" },
            }}
          >
            Thêm thành viên
          </Button>
        </Box>

        {/* Member count + list */}
        <Box sx={{ px: 2, pt: 1, pb: 0.5, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography fontSize={13} fontWeight={600} color="#050505">
            Danh sách thành viên ({activeParticipants.length})
          </Typography>
        </Box>

        {/* Member list */}
        <Box sx={{ flex: 1, overflow: "auto", px: 1, pb: 2 }}>
          {activeParticipants.map((p) => {
            const fullName =
              `${p.user.firstName || ""} ${p.user.lastName || ""}`.trim() ||
              p.user.username ||
              "Unknown";
            const isMemberCreator = p.user._id === creatorId;
            const isMemberAdmin = p.isAdmin;
            const isMe = p.user._id === userId;
            const isFriend = friendsLoaded && friendIds.has(p.user._id);
            const hasSentRequest = sentRequestIds.has(p.user._id);
            const showAddFriendButton = !isMe && friendsLoaded && !isFriend && !hasSentRequest;
            const showCancelRequestButton = !isMe && hasSentRequest && !isFriend;
            // Kebab menu chỉ hiển thị cho admin/trưởng nhóm với quyền quản trị thật sự
            const canManageThisMember =
              !isMe && isAdmin && !isMemberCreator && (isCreator || !isMemberAdmin);

            return (
              <Box
                key={p.user._id}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                  px: 1,
                  py: 1,
                  borderRadius: 1.5,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <Box sx={{ position: "relative" }}>
                  {(() => {
                    const avatarUrl = normalizeAvatarUrl(p.user.avatar);
                    const fallbackName = `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() || p.user.username || 'User';
                    const fb = getAvatarFallback({
                      firstName: p.user.firstName,
                      lastName: p.user.lastName,
                      username: p.user.username,
                      fullName: fallbackName,
                      seed: p.user._id,
                    });
                    return (
                      <Avatar src={avatarUrl || undefined} sx={{ width: 40, height: 40, bgcolor: !avatarUrl ? fb.backgroundColor : undefined, color: '#ffffff', fontSize: 16, fontWeight: 700 }}>
                        {!avatarUrl ? fb.initials : null}
                      </Avatar>
                    );
                  })()}
                  {isMemberCreator && (
                    <Box
                      sx={{
                        position: "absolute",
                        bottom: -2,
                        right: -2,
                        width: 18,
                        height: 18,
                        borderRadius: "50%",
                        bgcolor: "#111827",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        border: "2px solid white",
                      }}
                    >
                      <VpnKeyIcon sx={{ fontSize: 10, color: "#facc15" }} />
                    </Box>
                  )}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography fontSize={14} fontWeight={isMemberCreator ? 600 : 400} color="#050505" noWrap>
                    {isMe ? "Bạn" : fullName}
                  </Typography>
                  {isMemberCreator && (
                    <Typography fontSize={11} color="#1877f2">Trưởng nhóm</Typography>
                  )}
                  {isMemberAdmin && !isMemberCreator && (
                    <Typography fontSize={11} color="#1877f2">Phó nhóm</Typography>
                  )}
                </Box>
                {showAddFriendButton && (
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={
                      pendingFriendId === p.user._id
                        ? <CircularProgress size={12} sx={{ color: "#1877f2" }} />
                        : <PersonAddIcon sx={{ fontSize: 16 }} />
                    }
                    disabled={pendingFriendId === p.user._id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddFriend(p);
                    }}
                    sx={{
                      textTransform: "none",
                      fontSize: 12,
                      fontWeight: 600,
                      px: 1.25,
                      py: 0.25,
                      minWidth: 0,
                      borderColor: "#1877f2",
                      color: "#1877f2",
                      "&:hover": { borderColor: "#1565d8", bgcolor: "#e7f0fd" },
                    }}
                  >
                    {pendingFriendId === p.user._id ? "Đang gửi" : "Kết bạn"}
                  </Button>
                )}
                {showCancelRequestButton && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="warning"
                    disabled={pendingFriendId === p.user._id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCancelFriendRequest(p);
                    }}
                    startIcon={
                      pendingFriendId === p.user._id ? (
                        <CircularProgress size={12} sx={{ color: "#d97706" }} />
                      ) : null
                    }
                    sx={{
                      textTransform: "none",
                      fontSize: 12,
                      fontWeight: 600,
                      px: 1.25,
                      py: 0.25,
                      minWidth: 0,
                      borderColor: "#f59e0b",
                      color: "#b45309",
                      "&:hover": { borderColor: "#d97706", bgcolor: "#fef3c7" },
                    }}
                  >
                    {pendingFriendId === p.user._id ? "Đang hủy" : "Hủy lời mời"}
                  </Button>
                )}
                {canManageThisMember && (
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
          })}
        </Box>

        {/* Context menu for member actions */}
        <Menu
          anchorEl={memberMenuAnchor}
          open={Boolean(memberMenuAnchor)}
          onClose={() => { setMemberMenuAnchor(null); setSelectedMember(null); }}
          PaperProps={{ sx: { borderRadius: 2, minWidth: 180 } }}
        >
          {isCreator && selectedMember && selectedMember.user._id !== creatorId && (
            <MenuItem onClick={() => selectedMember && handleTransferOwnership(selectedMember)}>
              <VpnKeyIcon sx={{ fontSize: 18, mr: 1, color: "#111827" }} />
              <Typography fontSize={13} color="#111827">Chuyển trưởng nhóm</Typography>
            </MenuItem>
          )}
          {isCreator && selectedMember && selectedMember.user._id !== creatorId && (
            <MenuItem onClick={() => selectedMember && handleToggleAdminStatus(selectedMember)}>
              <VpnKeyIcon sx={{ fontSize: 18, mr: 1, color: "#1877f2" }} />
              <Typography fontSize={13} color="#1877f2">
                {selectedMember?.isAdmin ? "Hủy bỏ phó nhóm" : "Bổ nhiệm phó nhóm"}
              </Typography>
            </MenuItem>
          )}
          {isAdmin && selectedMember && selectedMember.user._id !== creatorId &&
            (!selectedMember.isAdmin || isCreator) && (
              <MenuItem onClick={() => selectedMember && handleRemoveMember(selectedMember)}>
                <PersonRemoveIcon sx={{ fontSize: 18, mr: 1, color: "#e41e3f" }} />
                <Typography fontSize={13} color="#e41e3f">Xóa khỏi nhóm</Typography>
              </MenuItem>
            )}
        </Menu>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: 380,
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
              {(() => {
                const groupAvatarUrl = normalizeAvatarUrl(localAvatar);
                if (groupAvatarUrl) {
                  return (
                    <Avatar
                      src={groupAvatarUrl}
                      sx={{ width: 80, height: 80, bgcolor: "#e4e6eb", cursor: "pointer" }}
                      onClick={() => {
                        setLbSlides([{ src: groupAvatarUrl }]);
                        setLbIndex(0);
                        setLbOpen(true);
                      }}
                    />
                  );
                }

                if (conversation.participants && conversation.participants.length > 0) {
                  return <GroupAvatarComposite participants={conversation.participants} size={80} />;
                }

                return (
                  <Avatar sx={{ width: 80, height: 80, bgcolor: "#e4e6eb" }}>
                    <PeopleIcon sx={{ fontSize: 40, color: "#65676b" }} />
                  </Avatar>
                );
              })()}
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
          ) : (() => {
            const dmAvatarUrl = normalizeAvatarUrl(otherParticipant?.avatar || localAvatar);
            const dmFallbackName = displayName || conversation.nickname || 'User';
            const dmFb = getAvatarFallback({
              firstName: otherParticipant?.firstName,
              lastName: otherParticipant?.lastName,
              username: otherParticipant?.username,
              fullName: dmFallbackName,
              seed: otherParticipant?._id || conversation._id,
            });
            return (
              <Avatar
                src={dmAvatarUrl || undefined}
                sx={{
                  width: 80,
                  height: 80,
                  bgcolor: !dmAvatarUrl ? dmFb.backgroundColor : undefined,
                  color: "#ffffff",
                  mb: 2,
                  cursor: dmAvatarUrl ? "pointer" : "default",
                  fontSize: 32,
                  fontWeight: 700,
                }}
                onClick={() => {
                  if (dmAvatarUrl) {
                    setLbSlides([{ src: dmAvatarUrl }]);
                    setLbIndex(0);
                    setLbOpen(true);
                  }
                }}
              >
                {!dmAvatarUrl ? dmFb.initials : null}
              </Avatar>
            );
          })()}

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
                      setEditedName(displayName);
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
                    setEditedName(displayName);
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
                  {conversation.nickname || displayName}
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
              flexWrap: "wrap",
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
                      bgcolor: localIsPinned ? "#e4e6eb" : "transparent",
                      position: "relative",
                    }}
                  >
                    <PushPinOutlinedIcon sx={{ fontSize: 20 }} />
                    {localIsPinned && (
                      <Box sx={{
                        position: "absolute",
                        width: 22,
                        height: 2,
                        bgcolor: "#65676b",
                        transform: "rotate(-45deg)",
                        borderRadius: 1,
                      }} />
                    )}
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center" sx={{ whiteSpace: "pre-line" }}>
                    {localIsPinned ? "Bỏ ghim\nhội thoại" : "Ghim hội\nthoại"}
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
                    onClick={() => setManageGroupView(true)}
                    sx={{ width: 36, height: 36, color: "#65676b" }}
                  >
                    <SettingsIcon sx={{ fontSize: 20 }} />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Quản lý nhóm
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
                    onClick={() => setInviteDialogOpen(true)}
                    sx={{ width: 36, height: 36, color: "#65676b" }}
                  >
                    <QrCodeIcon sx={{ fontSize: 20 }} />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Liên kết mời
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
                      bgcolor: localIsPinned ? "#e4e6eb" : "transparent",
                      position: "relative",
                    }}
                  >
                    <PushPinOutlinedIcon sx={{ fontSize: 20 }} />
                    {localIsPinned && (
                      <Box sx={{
                        position: "absolute",
                        width: 22,
                        height: 2,
                        bgcolor: "#65676b",
                        transform: "rotate(-45deg)",
                        borderRadius: 1,
                      }} />
                    )}
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center" sx={{ whiteSpace: "pre-line" }}>
                    {localIsPinned ? "Bỏ ghim\nhội thoại" : "Ghim hội\nthoại"}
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
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <IconButton
                    onClick={() => {
                      setNicknameTargetId(null);
                      setNicknameInput("");
                      setNicknameDialogOpen(true);
                    }}
                    sx={{ width: 36, height: 36, color: "#65676b" }}
                  >
                    <EditIcon sx={{ fontSize: 20 }} />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Đổi biệt danh
                  </Typography>
                </Box>
              </>
            )}
          </Box>
        </Box >

        {/* My Document: Storage info */}
        {
          isAlone && (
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
          )
        }

        <Divider sx={{ my: 1 }} />

        {/* ========== GROUP: Members Section (compact — click to expand) ========== */}
        {
          isGroup && (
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
                  Thành viên nhóm
                </Typography>
                {membersExpanded ? (
                  <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
                ) : (
                  <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
                )}
              </Box>
              <Collapse in={membersExpanded}>
                <Box sx={{ px: 1.5, pb: 2 }}>
                  {/* Member count — click opens full member list */}
                  <Box
                    onClick={() => setMemberListView(true)}
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 1.5,
                      px: 1.5,
                      py: 1.25,
                      borderRadius: 2,
                      cursor: "pointer",
                      "&:hover": { bgcolor: "#f0f2f5" },
                    }}
                  >
                    <PeopleIcon sx={{ fontSize: 20, color: "#65676b" }} />
                    <Typography fontSize={14} color="#050505" sx={{ flex: 1 }}>
                      {activeParticipants.length} thành viên
                    </Typography>
                    <ChevronRightIcon sx={{ fontSize: 18, color: "#65676b" }} />
                  </Box>

                  {/* Group invite link */}
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 1.5,
                      px: 1.5,
                      py: 1.25,
                      mt: 1.5,
                      mx: 0.5,
                      borderRadius: 2,
                      bgcolor: "#f7f8fa",
                      border: "1px solid #e4e6eb",
                    }}
                  >
                    <LinkIcon sx={{ fontSize: 16, color: "#0068ff", flexShrink: 0 }} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography
                        fontSize={12}
                        color="#0068ff"
                        noWrap
                        title={`${APP_URL}/join/${conversation._id?.slice(-8)}`}
                        sx={{ fontWeight: 500 }}
                      >
                        {`${APP_URL}/join/${conversation._id?.slice(-8)}`}
                      </Typography>
                    </Box>
                    <IconButton
                      size="small"
                      onClick={() => {
                        const link = `${APP_URL}/join/${conversation._id?.slice(-8)}`;
                        navigator.clipboard.writeText(link);
                        toast.success("Đã sao chép link");
                      }}
                      title="Sao chép link"
                      sx={{ p: 0.5, flexShrink: 0, color: "#65676b", "&:hover": { color: "#0068ff", bgcolor: "#e8f4fd" } }}
                    >
                      <ContentCopyIcon sx={{ fontSize: 15 }} />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => setShareDialogOpen(true)}
                      title="Chia sẻ link"
                      sx={{ p: 0.5, flexShrink: 0, color: "#65676b", "&:hover": { color: "#0068ff", bgcolor: "#e8f4fd" } }}
                    >
                      <ShareIcon sx={{ fontSize: 15 }} />
                    </IconButton>
                  </Box>
                </Box>
              </Collapse>

              <Divider sx={{ my: 1 }} />
            </>
          )
        }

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
                    {mediaMessages
                      .flatMap((msg, msgIdx) => (msg.attachments || []).map((att, attIdx) => ({ ...att, msgId: msg._id, msgIdx, attIdx })))
                      .slice(0, 9)
                      .map((attachment, flatIdx) => {
                        if (!attachment) return null;
                        return (
                          <Box
                            key={`${attachment.msgId}-${attachment.attIdx}`}
                            onClick={() => {
                              if (attachment.mediaType === 'IMAGE') {
                                const imageSlides = mediaMessages
                                  .flatMap(m => m.attachments || [])
                                  .filter(a => a.mediaType === 'IMAGE')
                                  .map(a => ({ src: a.url, download: a.url }));
                                setLbSlides(imageSlides);
                                setLbIndex(Math.min(flatIdx, imageSlides.length - 1));
                                setLbOpen(true);
                              }
                            }}
                            sx={{
                              aspectRatio: "1",
                              borderRadius: 1,
                              overflow: "hidden",
                              cursor: attachment.mediaType === 'IMAGE' ? "pointer" : "default",
                              bgcolor: "#e4e6eb",
                              '&:hover': attachment.mediaType === 'IMAGE' ? { opacity: 0.85 } : {},
                              transition: 'opacity 0.15s',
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
                  {fileMessages
                    .flatMap((msg) => (msg.attachments || []).map((att, attIdx) => ({ ...att, msgId: msg._id, attIdx, createdAt: msg.createdAt })))
                    .slice(0, 5)
                    .map((att) => {
                      if (!att) return null;
                      const ext = att.fileName?.split(".").pop()?.toUpperCase() || "FILE";
                      return (
                        <Box
                          key={`${att.msgId}-file-${att.attIdx}`}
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
                                {new Date(att.createdAt).toLocaleDateString("vi-VN")}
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

        {/* ========== Customize Section ========== */}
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
            onClick={() => setCustomizeExpanded(!customizeExpanded)}
          >
            <Typography fontSize={14} fontWeight={600} color="#050505">
              Tùy chỉnh cá nhân / nhóm
            </Typography>
            {customizeExpanded ? (
              <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
            ) : (
              <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
            )}
          </Box>
          <Collapse in={customizeExpanded}>
            <Box sx={{ px: 2, pb: 1.5 }}>
              <MenuItem
                onClick={() => setThemePickerOpen(true)}
                sx={{
                  borderRadius: 2,
                  py: 1,
                  px: 1,
                  mb: 0.5,
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <PaletteIcon sx={{ fontSize: 20, color: "#1877f2" }} />
                <Typography fontSize={14} color="#050505">
                  Đổi chủ đề
                </Typography>
              </MenuItem>
            </Box>
          </Collapse>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* ========== Join Requests (Yêu cầu tham gia nhóm) ========== */}
        {
          isGroup && isAdmin && conversation.settings?.requireApproval && (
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
                    {localJoinRequests.length > 0 && (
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
                        {localJoinRequests.length}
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
                  <Box sx={{ px: 1.5, pb: 1.5 }}>
                    {localJoinRequests.length === 0 ? (
                      <Typography fontSize={13} color="#9ca3af" sx={{ py: 2, textAlign: "center" }}>
                        Không có yêu cầu nào
                      </Typography>
                    ) : (
                      localJoinRequests.map((request) => {
                        const reqUser = request.user;
                        const reqName = reqUser
                          ? `${reqUser.firstName || ""} ${reqUser.lastName || ""}`.trim() || reqUser.username || "Ai đó"
                          : "Ai đó";
                        const reqUserId = typeof reqUser === 'object' ? reqUser._id : String(reqUser);
                        return (
                          <Box
                            key={reqUserId}
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1.5,
                              p: 1.5,
                              mb: 0.75,
                              borderRadius: 2,
                              bgcolor: "#f8f9fa",
                              border: "1px solid #e9ecef",
                              cursor: "pointer",
                              transition: "all 0.15s",
                              "&:hover": { bgcolor: "#e8f4fd", borderColor: "#b3d9f7" },
                              "&:last-child": { mb: 0 },
                            }}
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            onClick={() => setSelectedJoinRequest(request as any)}
                          >
                            <Avatar
                              src={typeof reqUser === 'object' ? reqUser.avatar : undefined}
                              sx={{ width: 40, height: 40, border: "2px solid white", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}
                            />
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography fontSize={13} fontWeight={600} color="#1a1a1a" noWrap>
                                {reqName}
                              </Typography>
                              {request.description && (
                                <Typography fontSize={12} color="#65676b" noWrap title={request.description}>
                                  {request.description}
                                </Typography>
                              )}
                              {request.requestedAt && (
                                <Typography fontSize={11} color="#9ca3af">
                                  {new Date(request.requestedAt).toLocaleDateString("vi-VN")}
                                </Typography>
                              )}
                            </Box>
                            <ChevronRightIcon sx={{ fontSize: 18, color: "#9ca3af" }} />
                          </Box>
                        );
                      })
                    )}
                  </Box>
                </Collapse>

                {/* Join Request Detail Dialog */}
                <Dialog
                  open={!!selectedJoinRequest}
                  onClose={() => setSelectedJoinRequest(null)}
                  maxWidth={false}
                  PaperProps={{
                    sx: {
                      width: 380,
                      borderRadius: 3,
                      overflow: "hidden",
                    },
                  }}
                >
                  {selectedJoinRequest && (() => {
                    const reqUser = selectedJoinRequest.user;
                    const reqName = reqUser
                      ? `${reqUser.firstName || ""} ${reqUser.lastName || ""}`.trim() || reqUser.username || "Ai đó"
                      : "Ai đó";
                    const reqUserId = typeof reqUser === 'object' ? reqUser._id : String(reqUser);
                    return (
                      <DialogContent sx={{ p: 0 }}>
                        {/* Header */}
                        <Box sx={{
                          display: "flex", alignItems: "center", justifyContent: "space-between",
                          px: 2, py: 1.5, borderBottom: "1px solid #e4e6eb",
                        }}>
                          <Typography fontSize={16} fontWeight={600} color="#1a1a1a">
                            Yêu cầu tham gia
                          </Typography>
                          <IconButton size="small" onClick={() => setSelectedJoinRequest(null)}>
                            <CloseIcon sx={{ fontSize: 18 }} />
                          </IconButton>
                        </Box>

                        {/* User Info */}
                        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 3, px: 2 }}>
                          <Avatar
                            src={typeof reqUser === 'object' ? reqUser.avatar : undefined}
                            sx={{ width: 72, height: 72, mb: 1.5, border: "3px solid #e4e6eb" }}
                          />
                          <Typography fontSize={18} fontWeight={700} color="#1a1a1a">
                            {reqName}
                          </Typography>
                          {typeof reqUser === 'object' && reqUser.username && (
                            <Typography fontSize={13} color="#65676b">
                              @{reqUser.username}
                            </Typography>
                          )}
                          {selectedJoinRequest.requestedAt && (
                            <Typography fontSize={12} color="#9ca3af" sx={{ mt: 0.5 }}>
                              Yêu cầu lúc {new Date(selectedJoinRequest.requestedAt).toLocaleString("vi-VN")}
                            </Typography>
                          )}
                        </Box>

                        {/* Description */}
                        {selectedJoinRequest.description && (
                          <Box sx={{ px: 2.5, pb: 2 }}>
                            <Typography fontSize={12} fontWeight={600} color="#65676b" sx={{ mb: 0.75 }}>
                              Lời nhắn
                            </Typography>
                            <Box sx={{
                              bgcolor: "#f0f2f5",
                              borderRadius: 2,
                              p: 2,
                              borderLeft: "3px solid #0068ff",
                            }}>
                              <Typography fontSize={14} color="#1a1a1a" sx={{ lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                                {selectedJoinRequest.description}
                              </Typography>
                            </Box>
                          </Box>
                        )}

                        {/* Action Buttons */}
                        <Box sx={{ display: "flex", gap: 1.5, px: 2.5, pb: 2.5 }}>
                          <Button
                            fullWidth
                            variant="outlined"
                            onClick={() => {
                              if (!socketChat) return;
                              socketChat.emit(
                                "group:rejectJoin",
                                { conversationId: conversation._id, requestUserId: reqUserId },
                                (response: { success: boolean; error?: string }) => {
                                  if (response?.success) {
                                    toast.success(`Đã từ chối ${reqName}`);
                                    setLocalJoinRequests(prev => prev.filter(r => {
                                      const uid = typeof r.user === 'object' ? r.user._id : String(r.user);
                                      return uid !== reqUserId;
                                    }));
                                    setSelectedJoinRequest(null);
                                  } else {
                                    toast.error(response?.error || "Thao tác thất bại");
                                  }
                                }
                              );
                            }}
                            sx={{
                              py: 1.25,
                              fontSize: 14,
                              fontWeight: 600,
                              borderRadius: 2,
                              color: "#65676b",
                              borderColor: "#d1d5db",
                              textTransform: "none",
                              "&:hover": { bgcolor: "#f0f2f5", borderColor: "#c4c4c4" },
                            }}
                          >
                            Từ chối
                          </Button>
                          <Button
                            fullWidth
                            variant="contained"
                            onClick={() => {
                              if (!socketChat) return;
                              socketChat.emit(
                                "group:approveJoin",
                                { conversationId: conversation._id, requestUserId: reqUserId },
                                (response: { success: boolean; error?: string }) => {
                                  if (response?.success) {
                                    toast.success(`Đã duyệt ${reqName} vào nhóm`);
                                    setLocalJoinRequests(prev => prev.filter(r => {
                                      const uid = typeof r.user === 'object' ? r.user._id : String(r.user);
                                      return uid !== reqUserId;
                                    }));
                                    setSelectedJoinRequest(null);
                                  } else {
                                    toast.error(response?.error || "Thao tác thất bại");
                                  }
                                }
                              );
                            }}
                            sx={{
                              py: 1.25,
                              fontSize: 14,
                              fontWeight: 600,
                              borderRadius: 2,
                              bgcolor: "#0068ff",
                              textTransform: "none",
                              "&:hover": { bgcolor: "#0055d4" },
                            }}
                          >
                            Duyệt
                          </Button>
                        </Box>
                      </DialogContent>
                    );
                  })()}
                </Dialog>
              </Box>
              <Divider sx={{ my: 1 }} />
            </>
          )
        }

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
            <>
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
              {isCreator && (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    py: 1.5,
                    cursor: "pointer",
                    "&:hover": { bgcolor: "#f0f2f5" },
                  }}
                  onClick={onDissolveGroup}
                >
                  <DeleteIcon sx={{ fontSize: 20, color: "#e41e3f" }} />
                  <Typography fontSize={14} fontWeight={600} color="#050505">
                    Giải tán nhóm
                  </Typography>
                </Box>
              )}
            </>
          )}
        </Box>
      </Box>

      {/* Share Dialog */}
      <ShareDialog
        open={shareDialogOpen}
        onClose={() => setShareDialogOpen(false)}
        shareLink={`${APP_URL}/join/${conversation._id?.slice(-8)}`}
        shareTitle={displayName}
        shareDescription="Bấm vào đây để tham gia nhóm"
        userId={userId}
        shareAvatar={conversation.avatar}
        isGroupLink={isGroup}
      />

      {/* Image Lightbox */}
      <Lightbox
        open={lbOpen}
        close={() => setLbOpen(false)}
        slides={lbSlides}
        index={lbIndex}
        plugins={[LightboxZoom, LightboxDownload]}
        zoom={{ maxZoomPixelRatio: 5, scrollToZoom: true }}
        on={{ view: ({ index }) => setLbIndex(index) }}
        styles={{ container: { backgroundColor: "rgba(0,0,0,0.92)" } }}
      />

      {/* Nickname (biệt danh) Dialog for DM */}
      <Dialog
        open={nicknameDialogOpen}
        onClose={() => setNicknameDialogOpen(false)}
        maxWidth={false}
        PaperProps={{ sx: { width: 380, borderRadius: 2, p: 2.5 } }}
      >
        <Typography fontSize={16} fontWeight={600} mb={2}>
          Đổi biệt danh
        </Typography>
        {/* Target selection */}
        {[
          { id: otherParticipant?._id || "", label: otherParticipant ? `${otherParticipant.firstName || ""} ${otherParticipant.lastName || ""}`.trim() || otherParticipant.username || "Đối phương" : "Đối phương" },
          { id: userId, label: "Chính mình" },
        ].map((opt) => (
          <Box
            key={opt.id}
            onClick={() => {
              setNicknameTargetId(opt.id);
              setNicknameInput("");
            }}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              px: 1.5,
              py: 1,
              mb: 0.5,
              borderRadius: 1.5,
              cursor: "pointer",
              border: nicknameTargetId === opt.id ? "1.5px solid #1d4ed8" : "1.5px solid transparent",
              bgcolor: nicknameTargetId === opt.id ? "#e5efff" : "#f5f5f5",
              "&:hover": { bgcolor: nicknameTargetId === opt.id ? "#e5efff" : "#eee" },
            }}
          >
            <Box sx={{ width: 18, height: 18, borderRadius: "50%", border: nicknameTargetId === opt.id ? "5px solid #1d4ed8" : "2px solid #999" }} />
            <Typography fontSize={14}>{opt.label}</Typography>
          </Box>
        ))}
        {nicknameTargetId && (
          <TextField
            fullWidth
            size="small"
            placeholder="Nhập biệt danh"
            value={nicknameInput}
            onChange={(e) => setNicknameInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSaveNicknameDM(); }}
            sx={{ mt: 1.5 }}
            autoFocus
          />
        )}
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 2 }}>
          <Button onClick={() => setNicknameDialogOpen(false)} sx={{ color: "#65676b" }}>
            Hủy
          </Button>
          <Button
            variant="contained"
            disabled={!nicknameTargetId}
            onClick={handleSaveNicknameDM}
            sx={{ bgcolor: "#0084ff", "&:hover": { bgcolor: "#006fd6" } }}
          >
            Lưu
          </Button>
        </Box>
      </Dialog>

      {/* Theme Picker Dialog */}
      <ThemePickerDialog
        open={themePickerOpen}
        onClose={() => setThemePickerOpen(false)}
        currentThemeId={conversation.theme || "default"}
        onSelectTheme={handleThemeChange}
      />

      {/* Invite Link Dialog */}
      <Dialog
        open={inviteDialogOpen}
        onClose={() => setInviteDialogOpen(false)}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { borderRadius: 2, p: 2 } }}
      >
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
          <Typography fontSize={16} fontWeight={600}>
            Liên kết mời tham gia
          </Typography>
          <IconButton size="small" onClick={() => setInviteDialogOpen(false)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
          <img 
            src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(`${APP_URL}/join/${conversation._id?.slice(-8)}`)}`} 
            alt="QR Code" 
            style={{ width: 160, height: 160 }} 
          />
          <Typography fontSize={13} color="#65676b" textAlign="center">
            Quét mã QR hoặc chia sẻ liên kết để mời mọi người tham gia nhóm
          </Typography>
          <Box sx={{ width: "100%", display: "flex", gap: 1, mt: 1 }}>
            <Button
              variant="outlined"
              fullWidth
              startIcon={<ContentCopyIcon />}
              onClick={() => {
                const link = `${APP_URL}/join/${conversation._id?.slice(-8)}`;
                navigator.clipboard.writeText(link);
                toast.success("Đã sao chép liên kết");
                setInviteDialogOpen(false);
              }}
              sx={{ textTransform: "none", borderRadius: 2, fontWeight: 600 }}
            >
              Sao chép
            </Button>
            <Button
              variant="contained"
              fullWidth
              startIcon={<ShareIcon />}
              onClick={() => {
                setInviteDialogOpen(false);
                setShareDialogOpen(true);
              }}
              sx={{ textTransform: "none", borderRadius: 2, fontWeight: 600, bgcolor: "#0068ff" }}
            >
              Chia sẻ
            </Button>
          </Box>
        </Box>
      </Dialog>
    </Box>
  );
}
