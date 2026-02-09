"use client";
import React, { useState } from "react";
import {
  Box,
  Avatar,
  Typography,
  IconButton,
  Collapse,
  Button,
  Switch,
  Divider,
  Grid,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import EditIcon from "@mui/icons-material/Edit";
import NotificationsOffIcon from "@mui/icons-material/NotificationsOff";
import PushPinIcon from "@mui/icons-material/PushPin";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import SettingsIcon from "@mui/icons-material/Settings";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import PeopleIcon from "@mui/icons-material/People";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import FolderIcon from "@mui/icons-material/Folder";
import LinkIcon from "@mui/icons-material/Link";
import SecurityIcon from "@mui/icons-material/Security";
import ReportIcon from "@mui/icons-material/Report";
import DeleteIcon from "@mui/icons-material/Delete";
import ExitToAppIcon from "@mui/icons-material/ExitToApp";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import NoteIcon from "@mui/icons-material/Note";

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
}

interface NewChatInfoSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: SelectedConversation;
  userId: string;
  isMuted?: boolean;
  onMuteToggle?: (muted: boolean) => void;
  onPinToggle?: () => void;
  onCreateGroup?: () => void;
  onAddMember?: () => void;
  onManageGroup?: () => void;
  onDeleteHistory?: () => void;
  onLeaveGroup?: () => void;
  onReport?: () => void;
}

export default function NewChatInfoSidebar({
  isOpen,
  onClose,
  conversation,
  userId,
  isMuted = false,
  onMuteToggle,
  onPinToggle,
  onCreateGroup,
  onAddMember,
  onManageGroup,
  onDeleteHistory,
  onLeaveGroup,
  onReport,
}: NewChatInfoSidebarProps) {
  const [photosExpanded, setPhotosExpanded] = useState(true);
  const [filesExpanded, setFilesExpanded] = useState(true);
  const [linksExpanded, setLinksExpanded] = useState(true);
  const [securityExpanded, setSecurityExpanded] = useState(true);
  const [membersExpanded, setMembersExpanded] = useState(true);
  const [feedExpanded, setFeedExpanded] = useState(true);
  const [hideChat, setHideChat] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [editedName, setEditedName] = useState(conversation.fullName);

  const isGroup = conversation.type === "GROUP";
  const isAdmin = conversation.creator === userId;

  if (!isOpen) return null;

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
          {isGroup ? "Thông tin nhóm" : "Thông tin hội thoại"}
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
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", pt: 3, pb: 2 }}>
          {isGroup ? (
            <Box sx={{ position: "relative", mb: 2 }}>
              <Avatar
                src={conversation.avatar}
                sx={{
                  width: 80,
                  height: 80,
                  bgcolor: "#e4e6eb",
                }}
              >
                {!conversation.avatar && (
                  <PeopleIcon sx={{ fontSize: 40, color: "#65676b" }} />
                )}
              </Avatar>
              {conversation.participantsCount && (
                <Box
                  sx={{
                    position: "absolute",
                    bottom: -4,
                    right: -4,
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    bgcolor: "#e4e6eb",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "2px solid white",
                  }}
                >
                  <Typography fontSize={12} fontWeight={600} color="#050505">
                    {conversation.participantsCount}
                  </Typography>
                </Box>
              )}
            </Box>
          ) : (
            <Avatar
              src={conversation.avatar}
              sx={{
                width: 80,
                height: 80,
                bgcolor: "#e4e6eb",
                mb: 2,
              }}
            />
          )}

          {/* Name with Edit */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
            {editingName ? (
              <>
                <Typography
                  component="input"
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  onBlur={() => setEditingName(false)}
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      setEditingName(false);
                    }
                  }}
                  sx={{
                    fontSize: 20,
                    fontWeight: 600,
                    color: "#050505",
                    border: "none",
                    outline: "none",
                    textAlign: "center",
                    bgcolor: "transparent",
                  }}
                />
              </>
            ) : (
              <>
                <Typography fontSize={20} fontWeight={600} color="#050505">
                  {conversation.nickname || conversation.fullName}
                </Typography>
                <IconButton
                  size="small"
                  onClick={() => setEditingName(true)}
                  sx={{ color: "#65676b", p: 0.5 }}
                >
                  <EditIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </>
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
            {isGroup ? (
              <>
                <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                  <IconButton
                    onClick={() => onMuteToggle && onMuteToggle(!isMuted)}
                    sx={{
                      width: 48,
                      height: 48,
                      bgcolor: isMuted ? "#e4e6eb" : "transparent",
                      color: "#1877f2",
                    }}
                  >
                    <NotificationsOffIcon />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    {isMuted ? "Bật thông báo" : "Tắt thông báo"}
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                  <IconButton
                    onClick={onPinToggle}
                    sx={{ width: 48, height: 48, color: "#1877f2" }}
                  >
                    <PushPinIcon />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Ghim hội thoại
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                  <IconButton
                    onClick={onAddMember}
                    sx={{ width: 48, height: 48, color: "#1877f2" }}
                  >
                    <GroupAddIcon />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Thêm thành viên
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                  <IconButton
                    onClick={onManageGroup}
                    sx={{ width: 48, height: 48, color: "#1877f2" }}
                  >
                    <SettingsIcon />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Quản lý nhóm
                  </Typography>
                </Box>
              </>
            ) : (
              <>
                <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                  <IconButton
                    onClick={() => onMuteToggle && onMuteToggle(!isMuted)}
                    sx={{
                      width: 48,
                      height: 48,
                      bgcolor: isMuted ? "#e4e6eb" : "transparent",
                      color: "#1877f2",
                    }}
                  >
                    <NotificationsOffIcon />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Tắt thông báo
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                  <IconButton
                    onClick={onPinToggle}
                    sx={{ width: 48, height: 48, color: "#1877f2" }}
                  >
                    <PushPinIcon />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Ghim hội thoại
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                  <IconButton
                    onClick={onCreateGroup}
                    sx={{ width: 48, height: 48, color: "#1877f2" }}
                  >
                    <GroupAddIcon />
                  </IconButton>
                  <Typography fontSize={11} color="#65676b" textAlign="center">
                    Tạo nhóm trò chuyện
                  </Typography>
                </Box>
              </>
            )}
          </Box>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* Reminders & Mutual Groups (for DIRECT chat) */}
        {!isGroup && (
          <>
            <Box
              sx={{
                px: 2,
                py: 1.5,
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                cursor: "pointer",
                "&:hover": { bgcolor: "#f0f2f5" },
              }}
            >
              <AccessTimeIcon sx={{ fontSize: 20, color: "#65676b" }} />
              <Typography fontSize={14} fontWeight={600} color="#050505">
                Danh sách nhắc hẹn
              </Typography>
            </Box>
            <Box
              sx={{
                px: 2,
                py: 1.5,
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                cursor: "pointer",
                "&:hover": { bgcolor: "#f0f2f5" },
              }}
            >
              <PeopleIcon sx={{ fontSize: 20, color: "#65676b" }} />
              <Typography fontSize={14} fontWeight={600} color="#050505">
                17 nhóm chung
              </Typography>
            </Box>
            <Divider sx={{ my: 1 }} />
          </>
        )}

        {/* Group Members (for GROUP chat) */}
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
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <Typography fontSize={14} fontWeight={600} color="#050505">
                  Thành viên nhóm
                </Typography>
              </Box>
              {membersExpanded ? (
                <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
              ) : (
                <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
              )}
            </Box>
            <Collapse in={membersExpanded}>
              <Box sx={{ px: 2, pb: 1.5 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <PeopleIcon sx={{ fontSize: 20, color: "#65676b" }} />
                  <Typography fontSize={14} color="#65676b">
                    {conversation.participantsCount || 0} thành viên
                  </Typography>
                </Box>
              </Box>
            </Collapse>
            <Divider sx={{ my: 1 }} />
          </>
        )}

        {/* Group Feed (for GROUP chat) */}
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
              onClick={() => setFeedExpanded(!feedExpanded)}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <Typography fontSize={14} fontWeight={600} color="#050505">
                  Bảng tin nhóm
                </Typography>
              </Box>
              {feedExpanded ? (
                <ExpandLessIcon sx={{ fontSize: 20, color: "#65676b" }} />
              ) : (
                <ExpandMoreIcon sx={{ fontSize: 20, color: "#65676b" }} />
              )}
            </Box>
            <Collapse in={feedExpanded}>
              <Box sx={{ px: 2, pb: 1.5 }}>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    py: 1,
                    cursor: "pointer",
                    "&:hover": { bgcolor: "#f0f2f5" },
                  }}
                >
                  <AccessTimeIcon sx={{ fontSize: 20, color: "#65676b" }} />
                  <Typography fontSize={14} color="#65676b">
                    Danh sách nhắc hẹn
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    py: 1,
                    cursor: "pointer",
                    "&:hover": { bgcolor: "#f0f2f5" },
                  }}
                >
                  <NoteIcon sx={{ fontSize: 20, color: "#65676b" }} />
                  <Typography fontSize={14} color="#65676b">
                    Ghi chú, ghim, bình chọn
                  </Typography>
                </Box>
              </Box>
            </Collapse>
            <Divider sx={{ my: 1 }} />
          </>
        )}

        {/* Photos/Videos Section */}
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
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 1, mb: 1.5 }}>
                {[1, 2, 3, 4, 5, 6].map((item) => (
                  <Box
                    key={item}
                    sx={{
                      aspectRatio: "1",
                      bgcolor: "#e4e6eb",
                      borderRadius: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                    }}
                  >
                    <PhotoLibraryIcon sx={{ fontSize: 24, color: "#65676b" }} />
                  </Box>
                ))}
              </Box>
              <Button
                fullWidth
                variant="outlined"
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
            </Box>
          </Collapse>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* Files Section */}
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
              <Typography fontSize={14} color="#65676b" textAlign="center">
                Chưa có File được chia sẻ từ sau 18/1/2026
              </Typography>
            </Box>
          </Collapse>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* Links Section */}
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
              <Typography fontSize={14} color="#65676b" textAlign="center">
                Chưa có Link được chia sẻ từ sau 18/1/2026
              </Typography>
            </Box>
          </Collapse>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* Security Settings */}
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
              {/* Auto-delete messages */}
              <Box
                sx={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 1.5,
                  py: 1.5,
                }}
              >
                <AccessTimeIcon sx={{ fontSize: 20, color: "#65676b", mt: 0.5 }} />
                <Box sx={{ flex: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Typography fontSize={14} color="#65676b">
                      Tin nhắn tự xóa
                    </Typography>
                    <IconButton size="small" sx={{ p: 0, color: "#65676b" }}>
                      <HelpOutlineIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Box>
                  {isGroup && (
                    <Typography fontSize={12} color="#65676b" sx={{ mt: 0.5 }}>
                      Chỉ dành cho trưởng hoặc phó nhóm
                    </Typography>
                  )}
                  {!isGroup && (
                    <Typography fontSize={12} color="#65676b" sx={{ mt: 0.5 }}>
                      Không bao giờ
                    </Typography>
                  )}
                </Box>
              </Box>

              {/* Hide chat */}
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

        {/* Action Buttons */}
        <Box sx={{ px: 2 }}>
          {/* Report */}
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

          {/* Delete history */}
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

          {/* Leave group (only for groups) */}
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
