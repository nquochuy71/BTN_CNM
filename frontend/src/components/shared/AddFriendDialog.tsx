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
    Avatar,
    Button,
    CircularProgress,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import CheckIcon from "@mui/icons-material/Check";
import { useSocket } from "@/contexts/SocketContext";
import { useAuthStore } from "@/stores/useAuthStore";
import { accountService } from "@/services/account.service";
import { toast } from "sonner";

interface AccountItem {
    id?: string;
    _id?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
    isFriend?: boolean;
    isPending?: boolean;
}

interface AddFriendDialogProps {
    open: boolean;
    onClose: () => void;
    onFriendRequestSent?: (friendId: string) => void;
}

export default function AddFriendDialog({
    open,
    onClose,
    onFriendRequestSent,
}: AddFriendDialogProps) {
    const { socketRelationship } = useSocket();
    const { user } = useAuthStore();

    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState<AccountItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [sentRequests, setSentRequests] = useState<Set<string>>(new Set());

    useEffect(() => {
        if (!open) {
            setSearchQuery("");
            setSearchResults([]);
            setSentRequests(new Set());
        }
    }, [open]);

    useEffect(() => {
        if (!searchQuery.trim() || !user?.id) {
            setSearchResults([]);
            return;
        }

        const timer = setTimeout(async () => {
            setLoading(true);
            try {
                const res = await accountService.getAccountsByPage({
                    page: 1,
                    size: 20,
                    search: searchQuery.trim(),
                });
                setSearchResults(res.items || []);
            } catch {
                setSearchResults([]);
            } finally {
                setLoading(false);
            }
        }, 400);

        return () => clearTimeout(timer);
    }, [searchQuery, user?.id]);

    const handleSendFriendRequest = (friendId: string) => {
        if (!socketRelationship || !user?.id) return;

        socketRelationship.emit(
            "friend:request",
            { userId: user.id, friendId },
            (response: { success?: boolean; error?: string }) => {
                if (response?.success !== false) {
                    toast.success("Đã gửi lời mời kết bạn");
                    setSentRequests((prev) => new Set(prev).add(friendId));
                    onFriendRequestSent?.(friendId);
                } else {
                    toast.error(response?.error || "Không thể gửi lời mời");
                }
            }
        );
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle
                sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    pb: 1,
                }}
            >
                <Typography fontWeight={600} fontSize={18}>
                    Thêm bạn bè
                </Typography>
                <IconButton size="small" onClick={onClose}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>
            <DialogContent sx={{ pt: 0 }}>
                <Box sx={{ mt: 1 }}>
                    <TextField
                        fullWidth
                        placeholder="Tìm kiếm theo tên hoặc username..."
                        size="small"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        autoFocus
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon sx={{ color: "#9ca3af", fontSize: 18 }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{ mb: 2 }}
                    />

                    <List sx={{ maxHeight: 400, overflow: "auto" }}>
                        {loading ? (
                            <Box
                                sx={{
                                    display: "flex",
                                    justifyContent: "center",
                                    py: 3,
                                }}
                            >
                                <CircularProgress size={24} />
                            </Box>
                        ) : searchResults.length > 0 ? (
                            searchResults.map((account) => {
                                const accountId = account._id || account.id || "";
                                const isSent = sentRequests.has(accountId);
                                const fullName =
                                    `${account.firstName || ""} ${account.lastName || ""}`.trim() ||
                                    account.username ||
                                    "Unknown";

                                return (
                                    <ListItem
                                        key={accountId}
                                        sx={{
                                            borderRadius: 2,
                                            "&:hover": { bgcolor: "#f3f4f6" },
                                        }}
                                    >
                                        <ListItemAvatar>
                                            <Avatar src={account.avatar} />
                                        </ListItemAvatar>
                                        <ListItemText
                                            primary={fullName}
                                            secondary={account.username}
                                        />
                                        {isSent ? (
                                            <Button
                                                disabled
                                                startIcon={<CheckIcon />}
                                                sx={{ textTransform: "none", fontSize: 12 }}
                                            >
                                                Đã gửi
                                            </Button>
                                        ) : (
                                            <Button
                                                variant="contained"
                                                size="small"
                                                startIcon={<PersonAddIcon />}
                                                onClick={() => handleSendFriendRequest(accountId)}
                                                sx={{
                                                    textTransform: "none",
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                    borderRadius: 1.5,
                                                    bgcolor: "#1877f2",
                                                    "&:hover": { bgcolor: "#1565c0" },
                                                }}
                                            >
                                                Thêm bạn
                                            </Button>
                                        )}
                                    </ListItem>
                                );
                            })
                        ) : searchQuery.trim() ? (
                            <Typography
                                fontSize={13}
                                color="text.secondary"
                                sx={{ py: 3, textAlign: "center" }}
                            >
                                Không tìm thấy kết quả
                            </Typography>
                        ) : (
                            <Typography
                                fontSize={13}
                                color="text.secondary"
                                sx={{ py: 3, textAlign: "center" }}
                            >
                                Nhập tên hoặc username để tìm kiếm
                            </Typography>
                        )}
                    </List>
                </Box>
            </DialogContent>
        </Dialog>
    );
}
