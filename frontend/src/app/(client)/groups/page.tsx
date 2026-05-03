"use client";
import React, { useEffect, useState, useCallback } from "react";
import {
  Box,
  Typography,
  Avatar,
  Button,
  CircularProgress,
  Paper,
  Chip,
  IconButton,
  Tooltip,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import GroupsIcon from "@mui/icons-material/Groups";
import RefreshIcon from "@mui/icons-material/Refresh";
import InboxIcon from "@mui/icons-material/MoveToInbox";
import { notificationService } from "@/services/notification.service";

interface GroupInvitation {
  _id: string;
  senderId?: {
    _id: string;
    firstName?: string;
    lastName?: string;
    avatar?: string;
  };
  content?: string;
  metadata?: {
    groupName?: string;
    groupAvatar?: string;
    groupId?: string;
  };
  actionStatus?: string;
  createdAt?: string;
}

export default function GroupsPage() {
  const [invitations, setInvitations] = useState<GroupInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  const fetchInvitations = useCallback(async () => {
    try {
      setLoading(true);
      const res = await notificationService.getNotifications(1, 50, undefined, "GROUP_INVITATION");
      const items = (res as any)?.notifications || (res as any)?.data || [];
      setInvitations(Array.isArray(items) ? items : []);
    } catch (err) {
      console.error("Failed to fetch group invitations:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvitations();
  }, [fetchInvitations]);

  const handleRespond = async (notificationId: string, action: "ACCEPT" | "REJECT") => {
    setProcessingIds((prev) => new Set(prev).add(notificationId));
    try {
      await notificationService.respondToGroupInvitation(notificationId, action);
      setInvitations((prev) =>
        prev.map((inv) =>
          inv._id === notificationId
            ? { ...inv, actionStatus: action === "ACCEPT" ? "ACCEPTED" : "REJECTED" }
            : inv
        )
      );
    } catch (err) {
      console.error("Failed to respond:", err);
    } finally {
      setProcessingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(notificationId);
        return copy;
      });
    }
  };

  const pendingInvitations = invitations.filter((inv) => inv.actionStatus === "PENDING");
  const resolvedInvitations = invitations.filter((inv) => inv.actionStatus !== "PENDING");

  const formatTime = (dateStr?: string) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60000) return "Vừa xong";
    if (diff < 3600000) return `${Math.floor(diff / 60000)} phút trước`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} giờ trước`;
    return `${Math.floor(diff / 86400000)} ngày trước`;
  };

  const getSenderName = (inv: GroupInvitation) => {
    const s = inv.senderId;
    if (!s) return "Ai đó";
    return `${s.lastName || ""} ${s.firstName || ""}`.trim() || "Ai đó";
  };

  return (
    <Box sx={{ maxWidth: 700, mx: "auto", py: 4, px: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <GroupsIcon sx={{ fontSize: 32, color: "#1877f2" }} />
          <Typography variant="h5" fontWeight={700}>
            Lời mời tham gia nhóm
          </Typography>
        </Box>
        <Tooltip title="Làm mới">
          <IconButton onClick={fetchInvitations} disabled={loading}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress />
        </Box>
      ) : invitations.length === 0 ? (
        <Paper
          sx={{
            py: 8,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 2,
            bgcolor: "#f9fafb",
            borderRadius: 3,
          }}
          elevation={0}
        >
          <InboxIcon sx={{ fontSize: 64, color: "#bdbdbd" }} />
          <Typography color="text.secondary" fontSize={16}>
            Không có lời mời nào
          </Typography>
        </Paper>
      ) : (
        <>
          {/* Pending */}
          {pendingInvitations.length > 0 && (
            <>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                Đang chờ ({pendingInvitations.length})
              </Typography>
              {pendingInvitations.map((inv) => (
                <Paper
                  key={inv._id}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                    p: 2,
                    mb: 1.5,
                    borderRadius: 2,
                    "&:hover": { bgcolor: "#f5f6f7" },
                  }}
                  elevation={0}
                  variant="outlined"
                >
                  <Avatar
                    src={inv.metadata?.groupAvatar || inv.senderId?.avatar}
                    sx={{ width: 52, height: 52 }}
                  >
                    <GroupsIcon />
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography fontWeight={600} fontSize={15}>
                      {inv.metadata?.groupName || "Nhóm chat"}
                    </Typography>
                    <Typography color="text.secondary" fontSize={13}>
                      {getSenderName(inv)} đã mời bạn · {formatTime(inv.createdAt)}
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", gap: 1 }}>
                    <Button
                      variant="contained"
                      size="small"
                      color="primary"
                      startIcon={
                        processingIds.has(inv._id) ? (
                          <CircularProgress size={14} color="inherit" />
                        ) : (
                          <CheckIcon />
                        )
                      }
                      disabled={processingIds.has(inv._id)}
                      onClick={() => handleRespond(inv._id, "ACCEPT")}
                      sx={{ borderRadius: 2, textTransform: "none", fontWeight: 600 }}
                    >
                      Chấp nhận
                    </Button>
                    <Button
                      variant="outlined"
                      size="small"
                      color="inherit"
                      startIcon={<CloseIcon />}
                      disabled={processingIds.has(inv._id)}
                      onClick={() => handleRespond(inv._id, "REJECT")}
                      sx={{ borderRadius: 2, textTransform: "none" }}
                    >
                      Từ chối
                    </Button>
                  </Box>
                </Paper>
              ))}
            </>
          )}

          {/* Resolved */}
          {resolvedInvitations.length > 0 && (
            <>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mt: 3, mb: 1 }}>
                Đã xử lý ({resolvedInvitations.length})
              </Typography>
              {resolvedInvitations.map((inv) => (
                <Paper
                  key={inv._id}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                    p: 2,
                    mb: 1,
                    borderRadius: 2,
                    opacity: 0.7,
                  }}
                  elevation={0}
                  variant="outlined"
                >
                  <Avatar
                    src={inv.metadata?.groupAvatar || inv.senderId?.avatar}
                    sx={{ width: 44, height: 44 }}
                  >
                    <GroupsIcon />
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography fontWeight={500} fontSize={14}>
                      {inv.metadata?.groupName || "Nhóm chat"}
                    </Typography>
                    <Typography color="text.secondary" fontSize={12}>
                      {getSenderName(inv)} · {formatTime(inv.createdAt)}
                    </Typography>
                  </Box>
                  <Chip
                    label={inv.actionStatus === "ACCEPTED" ? "Đã chấp nhận" : "Đã từ chối"}
                    size="small"
                    color={inv.actionStatus === "ACCEPTED" ? "success" : "default"}
                    variant="outlined"
                  />
                </Paper>
              ))}
            </>
          )}
        </>
      )}
    </Box>
  );
}
