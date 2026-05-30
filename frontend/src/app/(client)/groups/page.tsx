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
  Alert,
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
  isRead?: boolean;
  readAt?: string;
  createdAt?: string;
}

export default function GroupsPage() {
  const [invitations, setInvitations] = useState<GroupInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  const fetchInvitations = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await notificationService.getNotifications(1, 50, undefined, "GROUP_INVITATION");
      const items = (res as any)?.notifications || (res as any)?.data || [];
      const nextInvitations = Array.isArray(items) ? items : [];
      setInvitations(nextInvitations);

      const unreadIds = nextInvitations
        .filter((item: GroupInvitation) => !item.isRead && !item.readAt)
        .map((item: GroupInvitation) => item._id)
        .filter(Boolean);
      if (unreadIds.length > 0) {
        Promise.allSettled(unreadIds.map((id: string) => notificationService.markAsRead(id))).catch(() => undefined);
      }
    } catch (err) {
      console.error("Failed to fetch group invitations:", err);
      setError("Không tải được lời mời nhóm. Vui lòng thử lại.");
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
      await notificationService.markAsRead(notificationId).catch(() => undefined);
      setInvitations((prev) =>
        prev.map((inv) =>
          inv._id === notificationId
            ? { ...inv, actionStatus: action === "ACCEPT" ? "ACCEPTED" : "REJECTED", isRead: true, readAt: new Date().toISOString() }
            : inv
        )
      );
    } catch (err) {
      console.error("Failed to respond:", err);
      setError("Không xử lý được lời mời. Vui lòng thử lại.");
    } finally {
      setProcessingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(notificationId);
        return copy;
      });
    }
  };

  const getStatus = (inv: GroupInvitation) => {
    const status = String(inv.actionStatus || "PENDING").toUpperCase();
    return status === "ACCEPTED" || status === "REJECTED" ? status : "PENDING";
  };

  const pendingInvitations = invitations.filter((inv) => getStatus(inv) === "PENDING");
  const resolvedInvitations = invitations.filter((inv) => getStatus(inv) !== "PENDING");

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
    return `${s.firstName || ""} ${s.lastName || ""}`.trim() || "Ai đó";
  };

  return (
    <Box sx={{ maxWidth: 860, mx: "auto", py: { xs: 2, md: 4 }, px: { xs: 2, md: 3 } }}>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: 2, mb: 3 }}>
        <Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 0.75 }}>
            <GroupsIcon sx={{ fontSize: 30, color: "#1877f2" }} />
            <Typography variant="h5" fontWeight={700}>
              Lời mời tham gia nhóm
            </Typography>
          </Box>
          <Typography fontSize={14} color="text.secondary">
            {pendingInvitations.length} lời mời đang chờ, {resolvedInvitations.length} lời mời đã xử lý
          </Typography>
        </Box>
        <Tooltip title="Làm mới">
          <IconButton onClick={fetchInvitations} disabled={loading}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError("")}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: "flex", gap: 1, mb: 3, flexWrap: "wrap" }}>
        <Chip label={`Đang chờ ${pendingInvitations.length}`} color="primary" variant={pendingInvitations.length ? "filled" : "outlined"} />
        <Chip label={`Đã xử lý ${resolvedInvitations.length}`} variant="outlined" />
        <Chip label={`Tổng ${invitations.length}`} variant="outlined" />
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
            borderRadius: 2,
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
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.25 }}>
                Đang chờ ({pendingInvitations.length})
              </Typography>
              {pendingInvitations.map((inv) => (
                <Paper
                  key={inv._id}
                  sx={{
                    display: "flex",
                    gap: 2,
                    p: { xs: 1.5, sm: 2 },
                    mb: 1.5,
                    borderRadius: 2,
                    borderColor: "#dbeafe",
                    "&:hover": { bgcolor: "#f5f6f7" },
                    flexDirection: { xs: "column", sm: "row" },
                    alignItems: { xs: "stretch", sm: "center" },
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
                  <Box sx={{ display: "flex", gap: 1, justifyContent: { xs: "flex-end", sm: "initial" }, flexWrap: "wrap" }}>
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
                    gap: 2,
                    p: { xs: 1.5, sm: 2 },
                    mb: 1,
                    borderRadius: 2,
                    opacity: 0.7,
                    flexDirection: { xs: "column", sm: "row" },
                    alignItems: { xs: "stretch", sm: "center" },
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
                    label={getStatus(inv) === "ACCEPTED" ? "Đã chấp nhận" : "Đã từ chối"}
                    size="small"
                    color={getStatus(inv) === "ACCEPTED" ? "success" : "default"}
                    variant="outlined"
                    sx={{ alignSelf: { xs: "flex-start", sm: "center" } }}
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
