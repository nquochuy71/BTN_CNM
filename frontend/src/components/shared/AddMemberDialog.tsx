"use client";
import React, { useState, useMemo } from "react";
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
import { useSocket } from "@/contexts/SocketContext";
import { toast } from "sonner";

export interface MemberCandidate {
    _id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
}

interface AddMemberDialogProps {
    open: boolean;
    onClose: () => void;
    conversationId: string;
    friends: MemberCandidate[];
    loadingFriends?: boolean;
    onAdded?: () => void;
}

export default function AddMemberDialog({
    open,
    onClose,
    conversationId,
    friends,
    loadingFriends = false,
    onAdded,
}: AddMemberDialogProps) {
    const { socketChat } = useSocket();
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

    const [searchQuery, setSearchQuery] = useState("");
    const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
    const [isAdding, setIsAdding] = useState(false);

    const handleClose = () => {
        setSearchQuery("");
        setSelectedFriends([]);
        onClose();
    };

    const handleAdd = async () => {
        if (selectedFriends.length === 0 || !socketChat) return;
        setIsAdding(true);
        try {
            // Bulk: 1 socket call duy nhất, server xử lý O(1) DB queries
            const result = await new Promise<{
                success: boolean;
                error?: string;
                requireApproval?: boolean;
                addedUserIds?: string[];
                rejoinedUserIds?: string[];
                requestedCount?: number;
            }>((resolve) => {
                socketChat.emit(
                    "conversation:member:addBulk",
                    { conversationId, newUserIds: selectedFriends },
                    (response: { success: boolean; error?: string; requireApproval?: boolean; addedUserIds?: string[]; rejoinedUserIds?: string[]; requestedCount?: number }) => resolve(response)
                );
            });
            if (!result.success) {
                throw new Error(result.error || "Không thể thêm thành viên");
            }
            if (result.requireApproval) {
                toast.success(`Đã gửi ${result.requestedCount ?? selectedFriends.length} yêu cầu duyệt thành viên`);
            } else {
                const addedCount =
                    (result.addedUserIds?.length ?? 0) + (result.rejoinedUserIds?.length ?? 0);
                toast.success(`Đã thêm ${addedCount || selectedFriends.length} thành viên vào nhóm`);
            }
            onAdded?.();
            handleClose();
        } catch (error: unknown) {
            toast.error((error as Error)?.message || "Không thể thêm thành viên. Vui lòng thử lại.");
        } finally {
            setIsAdding(false);
        }
    };

    const toggleFriend = (id: string) => {
        setSelectedFriends((prev) =>
            prev.includes(id) ? prev.filter((fid) => fid !== id) : [...prev, id]
        );
    };

    const friendsWithHeaders = useMemo(() => {
        const query = searchQuery.toLowerCase();
        const filtered = friends.filter((f) => {
            const name = `${f.firstName || ""} ${f.lastName || ""}`.trim().toLowerCase();
            return name.includes(query) || f.username?.toLowerCase().includes(query);
        });

        filtered.sort((a, b) => {
            const nameA = `${a.firstName || ""} ${a.lastName || ""}`.trim().toLowerCase();
            const nameB = `${b.firstName || ""} ${b.lastName || ""}`.trim().toLowerCase();
            return nameA.localeCompare(nameB, "vi");
        });

        const result: Array<{ type: "header"; letter: string } | { type: "friend"; data: MemberCandidate }> = [];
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
    }, [friends, searchQuery]);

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
                    Thêm người vào nhóm
                </Typography>
                <IconButton size="small" onClick={handleClose} sx={{ color: "#65676b" }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ px: 3, pt: 2.5, pb: 0, flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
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
                        placeholder="Tìm kiếm bạn bè"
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
                            {searchQuery ? "Không tìm thấy kết quả" : "Không có bạn bè để thêm"}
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
                                    <Box>
                                        <Typography fontSize={14} fontWeight={isSelected ? 600 : 400} color="#081c36">
                                            {fullName}
                                        </Typography>
                                        {friend.username && (
                                            <Typography fontSize={12} color="#65676b">
                                                {friend.username}
                                            </Typography>
                                        )}
                                    </Box>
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
                    disabled={selectedFriends.length === 0 || isAdding}
                    onClick={handleAdd}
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
                    {isAdding ? <><CircularProgress size={14} sx={{ color: "white", mr: 0.5 }} />Đang thêm...</> : `Thêm ${selectedFriends.length} người`}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
