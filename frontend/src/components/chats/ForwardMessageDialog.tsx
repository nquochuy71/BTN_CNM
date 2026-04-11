"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogContent,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import GroupsIcon from "@mui/icons-material/Groups";
import { conversationService } from "@/services/conversation.service";
import { ConversationResponseData } from "@/types/conversation";
import { MessageResponse, SendMessagePayload } from "@/types/chat";
import { useSocket } from "@/contexts/SocketContext";
import { toast } from "sonner";

type ForwardableType =
  | "TEXT"
  | "IMAGE"
  | "VIDEO"
  | "FILE"
  | "EMOJI"
  | "SHARE_GROUP"
  | "POST";

const FORWARDABLE_TYPES = new Set<ForwardableType>([
  "TEXT",
  "IMAGE",
  "VIDEO",
  "FILE",
  "EMOJI",
  "SHARE_GROUP",
  "POST",
]);

interface ForwardMessageDialogProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  messageToForward: MessageResponse | null;
}

const resolveSenderId = (senderId: unknown): string => {
  if (!senderId) return "";
  if (typeof senderId === "string") return senderId;
  if (typeof senderId === "object" && senderId !== null) {
    const obj = senderId as { _id?: string; toString?: () => string };
    return obj._id?.toString() || obj.toString?.() || "";
  }
  return String(senderId);
};

const getDisplayName = (conversation: ConversationResponseData, userId: string): string => {
  if (conversation.type === "GROUP") {
    return conversation.nickname || "Nhóm chat";
  }

  const other = conversation.participants?.find((p) => p.user._id !== userId);
  if (!other) return "Đoạn chat";

  return (
    `${other.user.firstName || ""} ${other.user.lastName || ""}`.trim() ||
    other.user.username ||
    "Đoạn chat"
  );
};

const getDisplayAvatar = (
  conversation: ConversationResponseData,
  userId: string,
): string | undefined => {
  if (conversation.type === "GROUP") return conversation.avatar;
  const other = conversation.participants?.find((p) => p.user._id !== userId);
  return other?.user.avatar;
};

export default function ForwardMessageDialog({
  open,
  onClose,
  userId,
  messageToForward,
}: ForwardMessageDialogProps) {
  const { socketChat } = useSocket();
  const [conversations, setConversations] = useState<ConversationResponseData[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingConversationId, setSendingConversationId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sentConversationIds, setSentConversationIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSentConversationIds(new Set());
      return;
    }

    const loadConversations = async () => {
      setLoading(true);
      try {
        const res = await conversationService.getAllConversations();
        const items = (res.data || []).filter(
          (conv) => conv.type !== "ALONE" && conv.type !== "CHATBOT",
        );
        setConversations(items);
      } catch {
        setConversations([]);
      } finally {
        setLoading(false);
      }
    };

    loadConversations();
  }, [open]);

  const filteredConversations = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return conversations;

    return conversations.filter((conversation) => {
      const name = getDisplayName(conversation, userId).toLowerCase();
      if (name.includes(keyword)) return true;

      const participantsText = (conversation.participants || [])
        .map(
          (p) =>
            `${p.user.firstName || ""} ${p.user.lastName || ""} ${p.user.username || ""}`,
        )
        .join(" ")
        .toLowerCase();
      return participantsText.includes(keyword);
    });
  }, [conversations, search, userId]);

  const recentPeople = useMemo(
    () => filteredConversations.filter((conv) => conv.type === "DIRECT"),
    [filteredConversations],
  );

  const groups = useMemo(
    () => filteredConversations.filter((conv) => conv.type === "GROUP"),
    [filteredConversations],
  );

  const buildPayload = (
    targetConversationId: string,
    sourceMessage: MessageResponse,
  ): SendMessagePayload => {
    const sourceType = sourceMessage.type;
    const fallbackByType: Record<string, string> = {
      IMAGE: "📷 Hình ảnh",
      VIDEO: "🎬 Video",
      FILE: "📎 File",
      EMOJI: sourceMessage.content || "👍",
      SHARE_GROUP: sourceMessage.content || "Đã chia sẻ link nhóm",
      POST: "Đã chia sẻ bài viết",
    };
    const fallbackContent =
      sourceMessage.content?.trim() || fallbackByType[sourceType] || "Tin nhắn được chuyển tiếp";

    let resolvedType: SendMessagePayload["type"] = "TEXT";
    if (FORWARDABLE_TYPES.has(sourceType as ForwardableType)) {
      resolvedType = sourceType as SendMessagePayload["type"];
    }

    const payload: SendMessagePayload = {
      conversationId: targetConversationId,
      senderId: userId,
      type: resolvedType,
      content: fallbackContent,
      attachments: sourceMessage.attachments?.map((attachment) => ({ ...attachment })),
      isForwarded: true,
      originalSenderId: resolveSenderId(sourceMessage.senderId),
      originalMessageId: sourceMessage._id,
    };

    if (resolvedType === "POST" && sourceMessage.postId) {
      if (typeof sourceMessage.postId === "string") {
        payload.postId = sourceMessage.postId;
      } else if (typeof sourceMessage.postId === "object" && sourceMessage.postId !== null) {
        const postObject = sourceMessage.postId as { _id?: string; toString?: () => string };
        payload.postId = postObject._id || postObject.toString?.();
      }
    }

    if (resolvedType === "EMOJI" && sourceMessage.emojiSize) {
      payload.emojiSize = sourceMessage.emojiSize;
    }

    return payload;
  };

  const handleForward = async (conversationId: string) => {
    if (!socketChat || !messageToForward || sendingConversationId) return;

    setSendingConversationId(conversationId);
    try {
      const payload = buildPayload(conversationId, messageToForward);

      const ack = await new Promise<{ success?: boolean; error?: string }>((resolve) => {
        socketChat.emit("message", payload, (response?: { success?: boolean; error?: string }) => {
          resolve(response || { success: true });
        });
      });

      if (ack.success === false) {
        toast.error(ack.error || "Không thể chuyển tiếp tin nhắn");
        return;
      }

      setSentConversationIds((prev) => {
        const next = new Set(prev);
        next.add(conversationId);
        return next;
      });

      toast.success("Đã chuyển tiếp tin nhắn");
    } catch {
      toast.error("Không thể chuyển tiếp tin nhắn");
    } finally {
      setSendingConversationId(null);
    }
  };

  const renderConversationRow = (conversation: ConversationResponseData) => {
    const name = getDisplayName(conversation, userId);
    const avatar = getDisplayAvatar(conversation, userId);
    const isSending = sendingConversationId === conversation._id;
    const isSent = sentConversationIds.has(conversation._id);

    return (
      <Box
        key={conversation._id}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.25,
          px: 2,
          py: 1,
          borderRadius: 1.5,
          "&:hover": { bgcolor: "#f0f2f5" },
        }}
      >
        {avatar ? (
          <Avatar src={avatar} sx={{ width: 40, height: 40 }} />
        ) : conversation.type === "GROUP" ? (
          <Avatar sx={{ width: 40, height: 40, bgcolor: "#e4e6eb", color: "#65676b" }}>
            <GroupsIcon sx={{ fontSize: 20 }} />
          </Avatar>
        ) : (
          <Avatar sx={{ width: 40, height: 40 }} />
        )}

        <Typography fontSize={14} color="#141414" noWrap sx={{ flex: 1 }}>
          {name}
        </Typography>

        <Button
          variant="contained"
          size="small"
          disabled={isSending || isSent}
          onClick={() => handleForward(conversation._id)}
          sx={{
            minWidth: 52,
            textTransform: "none",
            borderRadius: 2,
            px: 1.8,
            py: 0.4,
            fontWeight: 600,
            fontSize: 13,
            bgcolor: "#dbeafe",
            color: "#0b69ff",
            boxShadow: "none",
            "&:hover": {
              bgcolor: "#bfdbfe",
              boxShadow: "none",
            },
            "&.Mui-disabled": {
              bgcolor: "#e5e7eb",
              color: "#9ca3af",
            },
          }}
        >
          {isSending ? <CircularProgress size={14} sx={{ color: "#0b69ff" }} /> : isSent ? "Đã gửi" : "Gửi"}
        </Button>
      </Box>
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth={false}
      PaperProps={{
        sx: {
          width: 540,
          maxWidth: "95vw",
          height: 680,
          maxHeight: "90vh",
          borderRadius: 3,
          overflow: "hidden",
        },
      }}
    >
      <DialogContent sx={{ p: 0, display: "flex", flexDirection: "column", height: "100%" }}>
        <Box
          sx={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderBottom: "1px solid #e4e6eb",
            px: 2,
            py: 1.8,
          }}
        >
          <Typography fontWeight={700} fontSize={18} color="#111827">
            Chuyển tiếp
          </Typography>
          <IconButton
            size="small"
            onClick={onClose}
            sx={{
              position: "absolute",
              right: 12,
              top: "50%",
              transform: "translateY(-50%)",
              bgcolor: "#e5e7eb",
              "&:hover": { bgcolor: "#d1d5db" },
            }}
          >
            <CloseIcon sx={{ fontSize: 22, color: "#111827" }} />
          </IconButton>
        </Box>

        <Box sx={{ px: 2, py: 1.8, borderBottom: "1px solid #f0f2f5" }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Tìm kiếm người và nhóm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: "#6b7280" }} />
                </InputAdornment>
              ),
            }}
            sx={{
              "& .MuiOutlinedInput-root": {
                borderRadius: 5,
                bgcolor: "#f3f4f6",
                "& fieldset": { border: "none" },
              },
            }}
          />
        </Box>

        <Box sx={{ flex: 1, overflowY: "auto", px: 1, py: 1 }}>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
              <CircularProgress size={26} />
            </Box>
          ) : (
            <>
              <Box sx={{ px: 1.5, py: 0.5 }}>
                <Typography fontWeight={700} fontSize={17} color="#111827">
                  Mới đây
                </Typography>
              </Box>
              {recentPeople.length === 0 ? (
                <Typography fontSize={13} color="#6b7280" sx={{ px: 2, py: 1 }}>
                  Không có người dùng phù hợp
                </Typography>
              ) : (
                recentPeople.map(renderConversationRow)
              )}

              <Box sx={{ px: 1.5, py: 0.5, mt: 1 }}>
                <Typography fontWeight={700} fontSize={17} color="#111827">
                  Nhóm
                </Typography>
              </Box>
              {groups.length === 0 ? (
                <Typography fontSize={13} color="#6b7280" sx={{ px: 2, py: 1 }}>
                  Không có nhóm phù hợp
                </Typography>
              ) : (
                groups.map(renderConversationRow)
              )}
            </>
          )}
        </Box>
      </DialogContent>
    </Dialog>
  );
}
