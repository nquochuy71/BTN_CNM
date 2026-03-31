"use client";
import React, { useState, useEffect } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    Typography,
    IconButton,
    Box,
    TextField,
    InputAdornment,
    List,
    ListItem,
    ListItemAvatar,
    ListItemText,
    Checkbox,
    Avatar,
    Button,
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

    const filteredFriends = friendsList.filter((friend) => {
        const name =
            `${friend.firstName || ""} ${friend.lastName || ""}`.trim() ||
            friend.username ||
            "";
        const query = searchQuery.toLowerCase();
        return (
            name.toLowerCase().includes(query) ||
            friend.username?.toLowerCase().includes(query)
        );
    });

    return (
        <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
            <DialogTitle
                sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    pb: 1,
                }}
            >
                <Typography fontWeight={600} fontSize={18}>
                    Tạo nhóm
                </Typography>
                <IconButton size="small" onClick={handleClose}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>
            <DialogContent sx={{ pt: 0 }}>
                <Box sx={{ mt: 1 }}>
                    <Box sx={{ display: "flex", gap: 2, mb: 2, alignItems: "center" }}>
                        <IconButton
                            component="label"
                            sx={{
                                width: 56,
                                height: 56,
                                borderRadius: "50%",
                                bgcolor: "#e4e6eb",
                                border: "2px solid #e4e6eb",
                                "&:hover": { bgcolor: "#d1d5db" },
                            }}
                        >
                            {groupAvatar ? (
                                <Avatar src={groupAvatar} sx={{ width: 52, height: 52 }} />
                            ) : (
                                <PhotoCameraIcon sx={{ color: "#65676b" }} />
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
                            size="small"
                        />
                    </Box>

                    <TextField
                        fullWidth
                        placeholder="Nhập tên, số điện thoại, hoặc danh sách số điện thoại"
                        size="small"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon sx={{ color: "#9ca3af", fontSize: 18 }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{ mb: 2 }}
                    />

                    <Typography
                        variant="subtitle2"
                        sx={{ mb: 1, color: "#4b5563", fontWeight: 600 }}
                    >
                        Trò chuyện gần đây
                    </Typography>
                    <List sx={{ maxHeight: 320, overflow: "auto" }}>
                        {loadingFriends ? (
                            <Typography
                                fontSize={13}
                                color="text.secondary"
                                sx={{ py: 2, textAlign: "center" }}
                            >
                                Đang tải...
                            </Typography>
                        ) : (
                            filteredFriends.map((friend) => (
                                <ListItem
                                    key={friend._id}
                                    sx={{
                                        cursor: "pointer",
                                        borderRadius: 2,
                                        "&:hover": { bgcolor: "#f3f4f6" },
                                    }}
                                    onClick={() => {
                                        setSelectedFriends((prev) =>
                                            prev.includes(friend._id)
                                                ? prev.filter((id) => id !== friend._id)
                                                : [...prev, friend._id]
                                        );
                                    }}
                                >
                                    <Checkbox
                                        checked={selectedFriends.includes(friend._id)}
                                        sx={{ mr: 1 }}
                                    />
                                    <ListItemAvatar>
                                        <Avatar src={friend.avatar} />
                                    </ListItemAvatar>
                                    <ListItemText
                                        primary={
                                            `${friend.firstName || ""} ${friend.lastName || ""}`.trim() ||
                                            friend.username
                                        }
                                        secondary={friend.username}
                                    />
                                </ListItem>
                            ))
                        )}
                    </List>

                    <Box
                        sx={{
                            display: "flex",
                            justifyContent: "flex-end",
                            gap: 1,
                            pt: 2,
                            borderTop: "1px solid #e4e6eb",
                        }}
                    >
                        <Button onClick={handleClose} sx={{ color: "#65676b" }}>
                            Hủy
                        </Button>
                        <Button
                            variant="contained"
                            disabled={selectedFriends.length < 2 || isCreating}
                            onClick={handleCreate}
                            sx={{
                                bgcolor: "#1877f2",
                                "&:hover": { bgcolor: "#1565c0" },
                                "&:disabled": { bgcolor: "#e4e6eb", color: "#bcc0c4" },
                            }}
                        >
                            {isCreating
                                ? "Đang tạo..."
                                : `Tạo nhóm (${selectedFriends.length})`}
                        </Button>
                    </Box>
                </Box>
            </DialogContent>
        </Dialog>
    );
}
