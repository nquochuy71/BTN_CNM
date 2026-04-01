"use client";
import React, { useState, useEffect } from "react";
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
    CircularProgress,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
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
    phone?: string;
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
                setSearchResults(
                    (res.items || []).filter(
                        (item: AccountItem) => (item._id || item.id) !== user?.id
                    )
                );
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
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="xs"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: 3,
                    maxHeight: "80vh",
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
                    Thêm bạn
                </Typography>
                <IconButton size="small" onClick={onClose} sx={{ color: "#65676b" }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ px: 3, pt: 2, pb: 1 }}>
                {/* Phone/Search input with country code */}
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2.5 }}>
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 0.5,
                            px: 1,
                            py: 0.5,
                            borderBottom: "1px solid #d1d5db",
                            flexShrink: 0,
                        }}
                    >
                        <Typography fontSize={20}>🇻🇳</Typography>
                        <Typography fontSize={14} color="#081c36" fontWeight={500}>
                            (+84)
                        </Typography>
                        <Typography fontSize={12} color="#9ca3af">▾</Typography>
                    </Box>
                    <TextField
                        fullWidth
                        placeholder="Số điện thoại"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        autoFocus
                        variant="standard"
                        InputProps={{
                            disableUnderline: false,
                            sx: { fontSize: 15, color: "#081c36" },
                        }}
                    />
                </Box>

                {/* Results */}
                <Box sx={{ maxHeight: 380, overflow: "auto" }}>
                    {loading ? (
                        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                            <CircularProgress size={24} />
                        </Box>
                    ) : searchResults.length > 0 ? (
                        <>
                            <Typography fontSize={13} fontWeight={600} color="#65676b" sx={{ mb: 1.5 }}>
                                Kết quả tìm kiếm
                            </Typography>
                            {searchResults.map((account) => {
                                const accountId = account._id || account.id || "";
                                const isSent = sentRequests.has(accountId);
                                const fullName =
                                    `${account.firstName || ""} ${account.lastName || ""}`.trim() ||
                                    account.username ||
                                    "Unknown";

                                return (
                                    <Box
                                        key={accountId}
                                        sx={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 1.5,
                                            py: 1.25,
                                            px: 0.5,
                                            borderRadius: 2,
                                            "&:hover": { bgcolor: "#f0f2f5" },
                                        }}
                                    >
                                        <Avatar
                                            src={account.avatar}
                                            sx={{ width: 44, height: 44 }}
                                        />
                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                            <Typography fontSize={14} fontWeight={600} color="#081c36" noWrap>
                                                {fullName}
                                            </Typography>
                                            {account.phone && (
                                                <Typography fontSize={12} color="#65676b">
                                                    {account.phone}
                                                </Typography>
                                            )}
                                        </Box>
                                        {isSent ? (
                                            <Button
                                                disabled
                                                size="small"
                                                variant="outlined"
                                                sx={{
                                                    textTransform: "none",
                                                    fontSize: 13,
                                                    fontWeight: 600,
                                                    borderRadius: 2,
                                                    borderColor: "#d1d5db",
                                                    color: "#65676b",
                                                    px: 2,
                                                }}
                                            >
                                                Đã gửi
                                            </Button>
                                        ) : (
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                onClick={() => handleSendFriendRequest(accountId)}
                                                sx={{
                                                    textTransform: "none",
                                                    fontSize: 13,
                                                    fontWeight: 600,
                                                    borderRadius: 2,
                                                    borderColor: "#0068ff",
                                                    color: "#0068ff",
                                                    px: 2,
                                                    "&:hover": {
                                                        bgcolor: "#e5efff",
                                                        borderColor: "#0068ff",
                                                    },
                                                }}
                                            >
                                                Kết bạn
                                            </Button>
                                        )}
                                    </Box>
                                );
                            })}
                        </>
                    ) : searchQuery.trim() ? (
                        <Typography fontSize={14} color="#65676b" textAlign="center" sx={{ py: 4 }}>
                            Không tìm thấy kết quả
                        </Typography>
                    ) : (
                        <Typography fontSize={14} color="#65676b" textAlign="center" sx={{ py: 4 }}>
                            Nhập số điện thoại hoặc tên để tìm kiếm
                        </Typography>
                    )}
                </Box>
            </DialogContent>

            {/* Footer */}
            <DialogActions
                sx={{
                    px: 3,
                    py: 2,
                    borderTop: "1px solid #e4e6eb",
                    gap: 1,
                }}
            >
                <Button
                    onClick={onClose}
                    sx={{
                        color: "#081c36",
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: 14,
                        borderRadius: 2,
                        px: 3,
                        py: 1,
                        bgcolor: "#e4e6eb",
                        "&:hover": { bgcolor: "#d1d5db" },
                    }}
                >
                    Hủy
                </Button>
                <Button
                    variant="contained"
                    disabled={!searchQuery.trim()}
                    onClick={() => {
                        if (searchQuery.trim()) {
                            // Trigger search immediately
                        }
                    }}
                    sx={{
                        bgcolor: "#0068ff",
                        "&:hover": { bgcolor: "#0052cc" },
                        "&:disabled": { bgcolor: "#e4e6eb", color: "#bcc0c4" },
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: 14,
                        borderRadius: 2,
                        px: 3,
                        py: 1,
                        boxShadow: "none",
                    }}
                >
                    Tìm kiếm
                </Button>
            </DialogActions>
        </Dialog>
    );
}
