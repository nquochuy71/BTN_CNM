"use client";
import React, { useState, useEffect, useMemo } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Typography,
    IconButton,
    Box,
    TextField,
    Avatar,
    Button,
    Checkbox,
    CircularProgress,
    useMediaQuery,
    useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import { useSocket } from "@/contexts/SocketContext";
import { useAuthStore } from "@/stores/useAuthStore";
import { useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";
import { ConversationResponseData } from "@/types/conversation";
import { relationshipService } from "@/services/relationship.service";
import { uploadService } from "@/services/upload.service";
import { toast } from "sonner";

export interface FriendItem {
    _id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
}

interface CreateGroupDialogProps {
    open: boolean;
    onClose: () => void;
    onCreated?: (conversation: ConversationResponseData) => void;
}

export default function CreateGroupDialog({
    open,
    onClose,
    onCreated,
}: CreateGroupDialogProps) {
    const { socketChat } = useSocket();
    const { user } = useAuthStore();
    const queryClient = useQueryClient();
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

    const [groupName, setGroupName] = useState("");
    const [groupAvatar, setGroupAvatar] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
    const [friendsList, setFriendsList] = useState<FriendItem[]>([]);
    const [isCreating, setIsCreating] = useState(false);
    const [loadingFriends, setLoadingFriends] = useState(false);

    useEffect(() => {
        if (open && user?.id) {
            setLoadingFriends(true);
            relationshipService
                .getFriends()
                .then((res) => setFriendsList(res.data || []))
                .catch(() => { })
                .finally(() => setLoadingFriends(false));
        }
    }, [open, user?.id]);

    const handleClose = () => {
        setGroupName("");
        setGroupAvatar(null);
        setSearchQuery("");
        setSelectedFriends([]);
        onClose();
    };

    const handleCreate = async () => {
        if (selectedFriends.length < 2) return;
        if (!socketChat) {
            toast.error("Kết nối không ổn định. Vui lòng thử lại.");
            return;
        }
        setIsCreating(true);
        try {
            const result = await new Promise<{
                success: boolean;
                conversation?: ConversationResponseData;
                error?: string;
            }>((resolve) => {
                socketChat.emit(
                    "conversation:create-group",
                    {
                        memberIds: selectedFriends,
                        groupName: groupName || undefined,
                        avatar: groupAvatar || undefined,
                    },
                    (response: {
                        success: boolean;
                        conversation?: ConversationResponseData;
                        error?: string;
                    }) => resolve(response)
                );
            });

            if (result.success && result.conversation) {
                await queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                });
                onCreated?.(result.conversation);
                handleClose();
            } else {
                throw new Error(result.error || "Không thể tạo nhóm");
            }
        } catch (error: unknown) {
            toast.error(
                (error as Error)?.message || "Không thể tạo nhóm. Vui lòng thử lại."
            );
        } finally {
            setIsCreating(false);
        }
    };

    const toggleFriend = (id: string) => {
        setSelectedFriends((prev) =>
            prev.includes(id) ? prev.filter((fid) => fid !== id) : [...prev, id]
        );
    };

    // Alphabetically sorted + filtered friends with headers
    const friendsWithHeaders = useMemo(() => {
        const query = searchQuery.toLowerCase();
        const filtered = friendsList.filter((f) => {
            const name = `${f.firstName || ""} ${f.lastName || ""}`.trim().toLowerCase();
            return name.includes(query) || f.username?.toLowerCase().includes(query);
        });

        filtered.sort((a, b) => {
            const nameA = `${a.firstName || ""} ${a.lastName || ""}`.trim().toLowerCase();
            const nameB = `${b.firstName || ""} ${b.lastName || ""}`.trim().toLowerCase();
            return nameA.localeCompare(nameB, "vi");
        });

        const result: Array<{ type: "header"; letter: string } | { type: "friend"; data: FriendItem }> = [];
        let lastLetter = "";
        filtered.forEach((friend) => {
            const name = `${friend.firstName || ""} ${friend.lastName || ""}`.trim();
            const firstChar = name.charAt(0).toUpperCase();
            if (firstChar !== lastLetter) {
                lastLetter = firstChar;
                result.push({ type: "header", letter: firstChar });
            }
            result.push({ type: "friend", data: friend });
        });
        return result;
    }, [friendsList, searchQuery]);

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            maxWidth="sm"
            fullWidth
            fullScreen={isMobile}
            PaperProps={{
                sx: {
                    borderRadius: { xs: 0, sm: 3 },
                    height: { xs: "100dvh", sm: "auto" },
                    maxHeight: { xs: "100dvh", sm: "85vh" },
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                },
            }}
        >
            {/* Header */}
            <DialogTitle
                sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    pb: 1.5,
                    pt: 2,
                    px: 3,
                    borderBottom: "1px solid #e4e6eb",
                }}
            >
                <Typography fontWeight={700} fontSize={18} color="#081c36">
                    Tạo nhóm
                </Typography>
                <IconButton size="small" onClick={handleClose} sx={{ color: "#65676b" }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ px: 3, pt: 2.5, pb: 0, flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                {/* Group name + avatar */}
                <Box sx={{ display: "flex", gap: 2, mb: 2.5, alignItems: "center" }}>
                    <IconButton
                        component="label"
                        sx={{
                            width: 48,
                            height: 48,
                            borderRadius: "50%",
                            bgcolor: groupAvatar ? "transparent" : "#e7eaef",
                            flexShrink: 0,
                            "&:hover": { bgcolor: groupAvatar ? "transparent" : "#d8dce2" },
                        }}
                    >
                        {groupAvatar ? (
                            <Avatar src={groupAvatar} sx={{ width: 48, height: 48 }} />
                        ) : (
                            <PhotoCameraIcon sx={{ color: "#7589a3", fontSize: 22 }} />
                        )}
                        <input
                            type="file"
                            hidden
                            accept="image/*"
                            onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                    const uploadResult = await uploadService.uploadFile(file);
                                    setGroupAvatar(uploadResult.url);
                                } catch {
                                    toast.error("Upload ảnh thất bại");
                                }
                            }}
                        />
                    </IconButton>
                    <TextField
                        fullWidth
                        placeholder="Nhập tên nhóm..."
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        variant="standard"
                        InputProps={{
                            disableUnderline: false,
                            sx: { fontSize: 15, color: "#081c36", pb: 0.5 },
                        }}
                    />
                </Box>

                {/* Search */}
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        border: "1px solid #d4d7dc",
                        borderRadius: 6,
                        px: 1.5,
                        py: 0.5,
                        mb: 2,
                        "&:focus-within": { borderColor: "#0068ff" },
                        transition: "border-color 0.15s",
                    }}
                >
                    <SearchIcon sx={{ color: "#9ca3af", fontSize: 20 }} />
                    <TextField
                        fullWidth
                        placeholder="Nhập tên, số điện thoại, hoặc danh sách số điện thoại"
                        size="small"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        variant="standard"
                        InputProps={{
                            disableUnderline: true,
                            sx: { fontSize: 14, color: "#050505" },
                        }}
                    />
                </Box>

                {/* Friend list - scrollable */}
                <Box sx={{ flex: 1, overflow: "auto", mx: -1, px: 1 }}>
                    {loadingFriends ? (
                        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                            <CircularProgress size={28} />
                        </Box>
                    ) : friendsWithHeaders.length === 0 ? (
                        <Typography fontSize={14} color="#65676b" textAlign="center" sx={{ py: 6 }}>
                            {searchQuery ? "Không tìm thấy kết quả" : "Không có bạn bè"}
                        </Typography>
                    ) : (
                        friendsWithHeaders.map((item) => {
                            if (item.type === "header") {
                                return (
                                    <Typography
                                        key={`h-${item.letter}`}
                                        fontSize={13}
                                        fontWeight={700}
                                        color="#081c36"
                                        sx={{ mt: 2, mb: 0.5, px: 0.5 }}
                                    >
                                        {item.letter}
                                    </Typography>
                                );
                            }
                            const friend = item.data;
                            const fullName = `${friend.firstName || ""} ${friend.lastName || ""}`.trim() || friend.username || "";
                            const isSelected = selectedFriends.includes(friend._id);
                            return (
                                <Box
                                    key={friend._id}
                                    onClick={() => toggleFriend(friend._id)}
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 1.5,
                                        py: 1,
                                        px: 0.5,
                                        borderRadius: 2,
                                        cursor: "pointer",
                                        "&:hover": { bgcolor: "#f0f2f5" },
                                        transition: "all 0.1s",
                                    }}
                                >
                                    <Checkbox
                                        checked={isSelected}
                                        size="small"
                                        sx={{
                                            p: 0,
                                            color: "#d1d5db",
                                            "&.Mui-checked": { color: "#0068ff" },
                                        }}
                                    />
                                    <Avatar
                                        src={friend.avatar}
                                        sx={{
                                            width: 40,
                                            height: 40,
                                            bgcolor: "#e4e6eb",
                                            fontSize: 16,
                                            fontWeight: 600,
                                            color: "#65676b",
                                        }}
                                    >
                                        {fullName.charAt(0).toUpperCase()}
                                    </Avatar>
                                    <Typography fontSize={14} fontWeight={isSelected ? 600 : 400} color="#081c36">
                                        {fullName}
                                    </Typography>
                                </Box>
                            );
                        })
                    )}
                </Box>
            </DialogContent>

            {/* Footer */}
            <DialogActions
                sx={{
                    px: 3,
                    py: 1.5,
                    borderTop: "1px solid #e4e6eb",
                    gap: 1,
                }}
            >
                <Button
                    onClick={handleClose}
                    sx={{
                        color: "#081c36",
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: 13,
                        borderRadius: 1.5,
                        px: 2,
                        py: 0.6,
                        bgcolor: "#e4e6eb",
                        "&:hover": { bgcolor: "#d1d5db" },
                        minHeight: 0,
                    }}
                >
                    Hủy
                </Button>
                <Button
                    variant="contained"
                    disabled={selectedFriends.length < 2 || isCreating}
                    onClick={handleCreate}
                    sx={{
                        bgcolor: "#0068ff",
                        "&:hover": { bgcolor: "#0052cc" },
                        "&:disabled": { bgcolor: "#e4e6eb", color: "#bcc0c4" },
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: 13,
                        borderRadius: 1.5,
                        px: 2,
                        py: 0.6,
                        boxShadow: "none",
                        minHeight: 0,
                    }}
                >
                    {isCreating ? <><CircularProgress size={14} sx={{ color: "white", mr: 0.5 }} />Đang tạo...</> : "Tạo nhóm"}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
