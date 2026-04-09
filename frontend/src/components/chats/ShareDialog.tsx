"use client";
import React, { useState, useEffect, useMemo } from "react";
import {
    Dialog,
    DialogContent,
    Box,
    Typography,
    IconButton,
    TextField,
    InputAdornment,
    Avatar,
    Button,
    Checkbox,
    Tabs,
    Tab,
    CircularProgress,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import PeopleIcon from "@mui/icons-material/People";
import { conversationService } from "@/services/conversation.service";
import { ConversationResponseData } from "@/types/conversation";
import { useSocket } from "@/contexts/SocketContext";
import { toast } from "sonner";

interface ShareDialogProps {
    open: boolean;
    onClose: () => void;
    /** The link URL to share */
    shareLink: string;
    /** Title for the share card */
    shareTitle: string;
    /** Description for the share card */
    shareDescription?: string;
    /** Current user ID */
    userId: string;
    /** Avatar URL for the card */
    shareAvatar?: string;
    /** Is this a group link? */
    isGroupLink?: boolean;
}

export default function ShareDialog({
    open,
    onClose,
    shareLink,
    shareTitle,
    shareDescription,
    userId,
    shareAvatar,
    isGroupLink,
}: ShareDialogProps) {
    const { socketChat } = useSocket();
    const [conversations, setConversations] = useState<ConversationResponseData[]>([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [tab, setTab] = useState(0);
    const [sending, setSending] = useState(false);

    useEffect(() => {
        if (!open) {
            setSearch("");
            setSelected(new Set());
            setTab(0);
            return;
        }
        loadConversations();
    }, [open]);

    const loadConversations = async () => {
        setLoading(true);
        try {
            const res = await conversationService.getAllConversations();
            setConversations(res.data || []);
        } catch {
            setConversations([]);
        } finally {
            setLoading(false);
        }
    };

    const filtered = useMemo(() => {
        let items = conversations;

        // Filter by tab
        if (tab === 1) {
            items = items.filter((c) => c.type === "GROUP");
        } else if (tab === 2) {
            items = items.filter((c) => c.type === "DIRECT");
        }

        // Filter by search
        if (search.trim()) {
            const q = search.toLowerCase();
            items = items.filter((c) => {
                const name = c.nickname || "";
                if (name.toLowerCase().includes(q)) return true;
                const partNames = c.participants
                    ?.map((p) => `${p.user.firstName || ""} ${p.user.lastName || ""}`.trim())
                    .join(" ")
                    .toLowerCase();
                return partNames?.includes(q);
            });
        }

        return items;
    }, [conversations, tab, search]);

    const getDisplayName = (c: ConversationResponseData) => {
        if (c.type === "ALONE") return "My Documents";
        if (c.nickname) return c.nickname;
        if (c.type === "GROUP") return "Nhóm chat";
        const other = c.participants?.find((p) => p.user._id !== userId);
        if (other) return `${other.user.firstName || ""} ${other.user.lastName || ""}`.trim() || other.user.username || "";
        return "Chat";
    };

    const getAvatar = (c: ConversationResponseData) => {
        if (c.avatar) return c.avatar;
        if (c.type === "DIRECT") {
            const other = c.participants?.find((p) => p.user._id !== userId);
            return other?.user.avatar;
        }
        return undefined;
    };

    const toggleSelect = (id: string) => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleShare = async () => {
        if (!socketChat || selected.size === 0) return;
        setSending(true);

        try {
            const content = isGroupLink
                ? `${shareTitle}\nBấm vào đây để tham gia nhóm\n${shareLink}`
                : shareLink;

            const messageType = isGroupLink ? "SHARE_GROUP" : "TEXT";
            const sentConversationIds: string[] = [];
            const failedConversationIds: string[] = [];

            for (const convId of selected) {
                const ack = await new Promise<{ success?: boolean; error?: string }>((resolve) => {
                    socketChat.emit(
                        "message",
                        {
                            conversationId: convId,
                            senderId: userId,
                            content,
                            type: messageType,
                        },
                        (response?: { success?: boolean; error?: string }) => {
                            resolve(response || { success: true });
                        }
                    );
                });

                if (ack.success === false) {
                    failedConversationIds.push(convId);
                    continue;
                }

                sentConversationIds.push(convId);
            }

            if (sentConversationIds.length > 0) {
                toast.success(`Đã chia sẻ đến ${sentConversationIds.length} cuộc trò chuyện`);
                onClose();
            }

            if (failedConversationIds.length > 0) {
                toast.error(`Không thể chia sẻ đến ${failedConversationIds.length} cuộc trò chuyện`);
            }
        } catch {
            toast.error("Chia sẻ thất bại");
        } finally {
            setSending(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth={false}
            PaperProps={{
                sx: {
                    width: 440,
                    height: 560,
                    maxHeight: "80vh",
                    borderRadius: 2,
                    overflow: "hidden",
                },
            }}
        >
            <DialogContent sx={{ p: 0, display: "flex", flexDirection: "column", height: "100%" }}>
                {/* Header */}
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1.5, borderBottom: "1px solid #e4e6eb" }}>
                    <Typography fontWeight={600} fontSize={16} color="#050505">
                        Chia sẻ
                    </Typography>
                    <IconButton size="small" onClick={onClose}>
                        <CloseIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                </Box>

                {/* Search */}
                <Box sx={{ px: 2, py: 1.5 }}>
                    <TextField
                        fullWidth
                        size="small"
                        placeholder="Tìm kiếm..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon sx={{ fontSize: 18, color: "#65676b" }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            "& .MuiOutlinedInput-root": {
                                borderRadius: 3,
                                bgcolor: "#f0f2f5",
                                "& fieldset": { border: "none" },
                                "&.Mui-focused fieldset": { border: "1px solid #0068ff" },
                            },
                        }}
                    />
                </Box>

                {/* Tabs */}
                <Box sx={{ px: 2 }}>
                    <Tabs
                        value={tab}
                        onChange={(_, v) => setTab(v)}
                        sx={{
                            minHeight: 32,
                            "& .MuiTab-root": {
                                minHeight: 32,
                                py: 0,
                                fontSize: 13,
                                fontWeight: 500,
                                textTransform: "none",
                                color: "#65676b",
                                "&.Mui-selected": { color: "#1877f2", fontWeight: 600 },
                            },
                            "& .MuiTabs-indicator": { height: 2, bgcolor: "#1877f2" },
                        }}
                    >
                        <Tab label="Gần đây" />
                        <Tab label="Nhóm trò chuyện" />
                        <Tab label="Bạn bè" />
                    </Tabs>
                </Box>

                {/* List */}
                <Box sx={{ flex: 1, overflow: "auto", px: 1 }}>
                    {loading ? (
                        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                            <CircularProgress size={24} />
                        </Box>
                    ) : filtered.length === 0 ? (
                        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                            <Typography fontSize={13} color="#65676b">Không tìm thấy kết quả</Typography>
                        </Box>
                    ) : (
                        filtered.map((c) => {
                            const name = getDisplayName(c);
                            const avatar = getAvatar(c);
                            const isChecked = selected.has(c._id);

                            return (
                                <Box
                                    key={c._id}
                                    onClick={() => toggleSelect(c._id)}
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 1.5,
                                        px: 1.5,
                                        py: 1,
                                        borderRadius: 1.5,
                                        cursor: "pointer",
                                        "&:hover": { bgcolor: "#f0f2f5" },
                                        transition: "background 0.15s",
                                    }}
                                >
                                    <Checkbox
                                        size="small"
                                        checked={isChecked}
                                        sx={{ p: 0, color: "#bcc0c4", "&.Mui-checked": { color: "#1877f2" } }}
                                    />
                                    {avatar ? (
                                        <Avatar src={avatar} sx={{ width: 40, height: 40 }} />
                                    ) : c.type === "GROUP" ? (
                                        <Avatar sx={{ width: 40, height: 40, bgcolor: "#e4e6eb" }}>
                                            <PeopleIcon sx={{ fontSize: 20, color: "#65676b" }} />
                                        </Avatar>
                                    ) : c.type === "ALONE" ? (
                                        <Avatar sx={{ width: 40, height: 40, bgcolor: "#e5efff" }}>
                                            <Box sx={{ fontSize: 18 }}>☁️</Box>
                                        </Avatar>
                                    ) : (
                                        <Avatar sx={{ width: 40, height: 40, bgcolor: "#e4e6eb" }} />
                                    )}
                                    <Typography fontSize={14} color="#050505" noWrap sx={{ flex: 1 }}>
                                        {name}
                                    </Typography>
                                    {c.type === "GROUP" && c.participants && (
                                        <Typography fontSize={11} color="#65676b">
                                            {c.participants.length}
                                        </Typography>
                                    )}
                                </Box>
                            );
                        })
                    )}
                </Box>

                {/* Footer */}
                <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1.5, px: 2, py: 1.5, borderTop: "1px solid #e4e6eb" }}>
                    <Button
                        variant="text"
                        onClick={onClose}
                        sx={{ color: "#050505", fontSize: 14, fontWeight: 500, textTransform: "none", borderRadius: 2, px: 3 }}
                    >
                        Hủy
                    </Button>
                    <Button
                        variant="contained"
                        disabled={selected.size === 0 || sending}
                        onClick={handleShare}
                        sx={{
                            bgcolor: "#1877f2",
                            fontSize: 14,
                            fontWeight: 600,
                            textTransform: "none",
                            borderRadius: 2,
                            px: 3,
                            "&:hover": { bgcolor: "#1565c0" },
                            "&.Mui-disabled": { bgcolor: "#bcc0c4" },
                        }}
                    >
                        {sending ? <CircularProgress size={18} sx={{ color: "white" }} /> : "Chia sẻ"}
                    </Button>
                </Box>
            </DialogContent>
        </Dialog>
    );
}
