"use client";
import React, { useState, useCallback, useRef, useEffect } from "react";
import {
    Box,
    Typography,
    TextField,
    IconButton,
    Avatar,
    CircularProgress,
    Select,
    MenuItem,
    InputAdornment,
    Popover,
    Chip,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import CalendarTodayIcon from "@mui/icons-material/CalendarToday";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { chatService } from "@/services/chat.service";
import { MessageResponse } from "@/types/chat";

interface Participant {
    user: {
        _id: string;
        avatar?: string;
        firstName?: string;
        lastName?: string;
        username?: string;
    };
}

interface SearchMessagesProps {
    isOpen: boolean;
    onClose: () => void;
    conversationId: string;
    participants?: Participant[];
    onMessageClick?: (messageId: string) => void;
}

function formatRelativeTime(date: Date): string {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 60) return `${minutes} phút`;
    if (hours < 24) return `${hours} giờ`;
    if (days < 7) return `${days} ngày`;
    return date.toLocaleDateString("vi-VN");
}

function highlightText(text: string, query: string): React.ReactNode {
    if (!query.trim()) return text;
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escapedQuery})`, "gi"));
    return parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
            <span key={i} style={{ color: "#0068ff", fontWeight: 600 }}>
                {part}
            </span>
        ) : (
            part
        )
    );
}

export default function SearchMessages({
    isOpen,
    onClose,
    conversationId,
    participants,
    onMessageClick,
}: SearchMessagesProps) {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<MessageResponse[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedSender, setSelectedSender] = useState<string>("");
    const [selectedDate, setSelectedDate] = useState<string>("");
    const [hasSearched, setHasSearched] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const [senderAnchor, setSenderAnchor] = useState<HTMLElement | null>(null);
    const [senderSearch, setSenderSearch] = useState("");

    useEffect(() => {
        if (isOpen && inputRef.current) {
            setTimeout(() => inputRef.current?.focus(), 100);
        }
    }, [isOpen]);

    // Reset on close
    useEffect(() => {
        if (!isOpen) {
            setQuery("");
            setResults([]);
            setSelectedSender("");
            setSelectedDate("");
            setHasSearched(false);
        }
    }, [isOpen]);

    const doSearch = useCallback(
        async (searchQuery: string, senderId: string, dateFilter: string) => {
            if (!searchQuery.trim()) {
                setResults([]);
                setHasSearched(false);
                return;
            }

            setLoading(true);
            setHasSearched(true);
            try {
                const filters: { senderId?: string; startDate?: string; endDate?: string } = {};
                if (senderId) filters.senderId = senderId;
                if (dateFilter) {
                    const now = new Date();
                    if (dateFilter === "today") {
                        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                        filters.startDate = start.toISOString();
                    } else if (dateFilter === "week") {
                        const start = new Date(now.getTime() - 7 * 86400000);
                        filters.startDate = start.toISOString();
                    } else if (dateFilter === "month") {
                        const start = new Date(now.getTime() - 30 * 86400000);
                        filters.startDate = start.toISOString();
                    }
                }

                const res = await chatService.searchMessages(
                    conversationId,
                    searchQuery,
                    filters,
                    1,
                    50
                );
                setResults(res.data || []);
            } catch {
                setResults([]);
            } finally {
                setLoading(false);
            }
        },
        [conversationId]
    );

    const handleQueryChange = (value: string) => {
        setQuery(value);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") {
            e.preventDefault();
            doSearch(query, selectedSender, selectedDate);
        }
    };

    const handleSenderChange = (value: string) => {
        setSelectedSender(value);
        if (query.trim() && hasSearched) {
            doSearch(query, value, selectedDate);
        }
    };

    const handleDateChange = (value: string) => {
        setSelectedDate(value);
        if (query.trim() && hasSearched) {
            doSearch(query, selectedSender, value);
        }
    };

    const handleClear = () => {
        setQuery("");
        setResults([]);
        setHasSearched(false);
        inputRef.current?.focus();
    };

    if (!isOpen) return null;

    return (
        <Box
            sx={{
                width: { xs: "100vw", sm: 360, md: 360, lg: 380, xl: 380 },
                maxWidth: "100vw",
                height: "100dvh",
                bgcolor: "white",
                borderLeft: { xs: "none", md: "1px solid #e4e6eb" },
                display: "flex",
                flexDirection: "column",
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
                    Tìm kiếm trong trò chuyện
                </Typography>
                <IconButton
                    size="small"
                    onClick={onClose}
                    sx={{ position: "absolute", right: 8, color: "#65676b" }}
                >
                    <CloseIcon fontSize="small" />
                </IconButton>
            </Box>

            {/* Search Input */}
            <Box sx={{ px: 2, pt: 2, pb: 1 }}>
                <TextField
                    inputRef={inputRef}
                    fullWidth
                    size="small"
                    placeholder="Nhập từ khóa để tìm kiếm"
                    value={query}
                    onChange={(e) => handleQueryChange(e.target.value)}
                    onKeyDown={handleKeyDown}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchIcon sx={{ fontSize: 20, color: "#65676b" }} />
                            </InputAdornment>
                        ),
                        endAdornment: query ? (
                            <InputAdornment position="end">
                                <Typography
                                    onClick={handleClear}
                                    sx={{
                                        cursor: "pointer",
                                        color: "#0068ff",
                                        fontSize: 13,
                                        fontWeight: 500,
                                        "&:hover": { textDecoration: "underline" },
                                    }}
                                >
                                    Xóa
                                </Typography>
                            </InputAdornment>
                        ) : null,
                    }}
                    sx={{
                        "& .MuiOutlinedInput-root": {
                            borderRadius: 3,
                            bgcolor: "#f0f2f5",
                            "& fieldset": { border: "none" },
                            "&:hover fieldset": { border: "none" },
                            "&.Mui-focused fieldset": { border: "1px solid #0068ff" },
                        },
                    }}
                />
            </Box>

            {/* Filters — Zalo style */}
            <Box sx={{ px: 2, pb: 1.5, display: "flex", gap: 1, alignItems: "center" }}>
                <Typography fontSize={12} color="#65676b" sx={{ flexShrink: 0 }}>
                    Lọc theo:
                </Typography>

                {/* Sender filter — Popover with search */}
                <Chip
                    icon={<PersonOutlineIcon sx={{ fontSize: 14 }} />}
                    label={selectedSender
                        ? (() => {
                            const p = participants?.find(pp => pp.user._id === selectedSender);
                            return p ? `${p.user.firstName || ""} ${p.user.lastName || ""}`.trim() || p.user.username : "Người gửi";
                        })()
                        : "Người gửi"}
                    deleteIcon={<ExpandMoreIcon sx={{ fontSize: 16 }} />}
                    onDelete={(e: React.SyntheticEvent) => setSenderAnchor(e.currentTarget as HTMLElement)}
                    onClick={(e) => setSenderAnchor(e.currentTarget)}
                    variant={selectedSender ? "filled" : "outlined"}
                    size="small"
                    sx={{
                        height: 28,
                        fontSize: 12,
                        borderRadius: 3,
                        bgcolor: selectedSender ? "#e7f3ff" : "#f0f2f5",
                        borderColor: selectedSender ? "#1877f2" : "transparent",
                        color: selectedSender ? "#1877f2" : "#050505",
                        "& .MuiChip-icon": { color: selectedSender ? "#1877f2" : "#65676b" },
                    }}
                />
                <Popover
                    open={Boolean(senderAnchor)}
                    anchorEl={senderAnchor}
                    onClose={() => { setSenderAnchor(null); setSenderSearch(""); }}
                    anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
                    transformOrigin={{ vertical: "top", horizontal: "left" }}
                    PaperProps={{ sx: { borderRadius: 2, width: 220, mt: 0.5, boxShadow: "0 4px 16px rgba(0,0,0,0.12)" } }}
                >
                    <Box sx={{ p: 1.5 }}>
                        <TextField
                            size="small"
                            fullWidth
                            placeholder="Tìm kiếm"
                            value={senderSearch}
                            onChange={(e) => setSenderSearch(e.target.value)}
                            autoFocus
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon sx={{ fontSize: 16, color: "#65676b" }} />
                                    </InputAdornment>
                                ),
                            }}
                            sx={{
                                mb: 1,
                                "& .MuiOutlinedInput-root": {
                                    borderRadius: 2,
                                    bgcolor: "#f0f2f5",
                                    height: 32,
                                    "& fieldset": { border: "none" },
                                    "&.Mui-focused fieldset": { border: "1px solid #0068ff" },
                                },
                                "& .MuiInputBase-input": { fontSize: 13, py: 0.5 },
                            }}
                        />
                        {/* All option */}
                        {!senderSearch && (
                            <Box
                                onClick={() => { handleSenderChange(""); setSenderAnchor(null); setSenderSearch(""); }}
                                sx={{
                                    display: "flex", alignItems: "center", gap: 1, px: 1, py: 0.75, borderRadius: 1,
                                    cursor: "pointer", "&:hover": { bgcolor: "#f0f2f5" },
                                    bgcolor: !selectedSender ? "#e7f3ff" : "transparent",
                                }}
                            >
                                <Typography fontSize={13} color={!selectedSender ? "#1877f2" : "#050505"}>Tất cả</Typography>
                            </Box>
                        )}
                        {participants
                            ?.filter(p => {
                                if (!senderSearch) return true;
                                const name = `${p.user.firstName || ""} ${p.user.lastName || ""}`.trim().toLowerCase();
                                return name.includes(senderSearch.toLowerCase()) || (p.user.username || "").toLowerCase().includes(senderSearch.toLowerCase());
                            })
                            .map(p => {
                                const name = `${p.user.firstName || ""} ${p.user.lastName || ""}`.trim() || p.user.username || "User";
                                return (
                                    <Box
                                        key={p.user._id}
                                        onClick={() => { handleSenderChange(p.user._id); setSenderAnchor(null); setSenderSearch(""); }}
                                        sx={{
                                            display: "flex", alignItems: "center", gap: 1, px: 1, py: 0.75, borderRadius: 1,
                                            cursor: "pointer", "&:hover": { bgcolor: "#f0f2f5" },
                                            bgcolor: selectedSender === p.user._id ? "#e7f3ff" : "transparent",
                                        }}
                                    >
                                        <Avatar src={p.user.avatar} sx={{ width: 28, height: 28 }} />
                                        <Typography fontSize={13} color={selectedSender === p.user._id ? "#1877f2" : "#050505"}>
                                            {name}
                                        </Typography>
                                    </Box>
                                );
                            })}
                    </Box>
                </Popover>

                {/* Date filter */}
                <Select
                    size="small"
                    value={selectedDate}
                    onChange={(e) => handleDateChange(e.target.value)}
                    displayEmpty
                    renderValue={(v) => (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <CalendarTodayIcon sx={{ fontSize: 14, color: v ? "#1877f2" : "#65676b" }} />
                            <Typography fontSize={12} color={v ? "#1877f2" : "#050505"}>
                                {v === "today" ? "Hôm nay" : v === "week" ? "7 ngày" : v === "month" ? "30 ngày" : "Ngày gửi"}
                            </Typography>
                        </Box>
                    )}
                    sx={{
                        fontSize: 12,
                        height: 28,
                        borderRadius: 3,
                        bgcolor: selectedDate ? "#e7f3ff" : "#f0f2f5",
                        "& .MuiOutlinedInput-notchedOutline": { border: selectedDate ? "1px solid #1877f2" : "none" },
                        "& .MuiSelect-select": { py: 0.5, px: 1 },
                    }}
                >
                    <MenuItem value="">
                        <Typography fontSize={12}>Tất cả</Typography>
                    </MenuItem>
                    <MenuItem value="today">
                        <Typography fontSize={12}>Hôm nay</Typography>
                    </MenuItem>
                    <MenuItem value="week">
                        <Typography fontSize={12}>7 ngày qua</Typography>
                    </MenuItem>
                    <MenuItem value="month">
                        <Typography fontSize={12}>30 ngày qua</Typography>
                    </MenuItem>
                </Select>
            </Box>

            {/* Results */}
            <Box sx={{ flex: 1, overflow: "auto" }}>
                {loading ? (
                    <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                        <CircularProgress size={24} />
                    </Box>
                ) : hasSearched && results.length === 0 ? (
                    <Box
                        sx={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            py: 6,
                            px: 3,
                        }}
                    >
                        <SearchIcon sx={{ fontSize: 60, color: "#d1d5db", mb: 2 }} />
                        <Typography fontSize={13} color="#65676b" textAlign="center">
                            Không tìm thấy kết quả cho &ldquo;{query}&rdquo;
                        </Typography>
                    </Box>
                ) : !hasSearched ? (
                    <Box
                        sx={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            py: 6,
                            px: 3,
                        }}
                    >
                        <Box
                            sx={{
                                width: 80,
                                height: 80,
                                borderRadius: "50%",
                                bgcolor: "#f0f2f5",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                mb: 2,
                            }}
                        >
                            <SearchIcon sx={{ fontSize: 36, color: "#bcc0c4" }} />
                        </Box>
                        <Typography fontSize={13} color="#65676b" textAlign="center">
                            Hãy nhập từ khóa để bắt đầu tìm kiếm tin nhắn và file trong trò chuyện
                        </Typography>
                    </Box>
                ) : (
                    <Box>
                        <Box sx={{ px: 2, py: 1 }}>
                            <Typography fontSize={13} fontWeight={600} color="#050505">
                                Tin nhắn
                            </Typography>
                        </Box>
                        {results.map((msg) => {
                            // senderId may be populated as object {_id, firstName, lastName, avatar, username} or a plain string
                            const senderId = typeof msg.senderId === 'object' && msg.senderId !== null
                                ? (msg.senderId as { _id?: string })._id
                                : msg.senderId?.toString();
                            const populatedSender = typeof msg.senderId === 'object' && msg.senderId !== null
                                ? msg.senderId as { _id?: string; firstName?: string; lastName?: string; avatar?: string; username?: string }
                                : null;
                            const sender = participants?.find(
                                (p) => p.user._id === senderId
                            );
                            const senderName = sender
                                ? `${sender.user.firstName || ""} ${sender.user.lastName || ""}`.trim() || sender.user.username
                                : populatedSender
                                    ? `${populatedSender.firstName || ""} ${populatedSender.lastName || ""}`.trim() || populatedSender.username || "Unknown"
                                    : "Unknown";
                            const senderAvatar = sender?.user.avatar || populatedSender?.avatar;

                            return (
                                <Box
                                    key={msg._id}
                                    onClick={() => onMessageClick?.(msg._id)}
                                    sx={{
                                        display: "flex",
                                        alignItems: "flex-start",
                                        gap: 1.5,
                                        px: 2,
                                        py: 1.25,
                                        cursor: "pointer",
                                        "&:hover": { bgcolor: "#f0f2f5" },
                                        transition: "background 0.15s",
                                    }}
                                >
                                    <Avatar
                                        src={senderAvatar}
                                        sx={{ width: 36, height: 36, flexShrink: 0 }}
                                    />
                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                        <Box
                                            sx={{
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                gap: 1,
                                            }}
                                        >
                                            <Typography
                                                fontSize={13}
                                                fontWeight={600}
                                                color="#050505"
                                                noWrap
                                            >
                                                {senderName}
                                            </Typography>
                                            <Typography
                                                fontSize={11}
                                                color="#65676b"
                                                sx={{ flexShrink: 0 }}
                                            >
                                                {formatRelativeTime(new Date(msg.createdAt))}
                                            </Typography>
                                        </Box>
                                        <Typography
                                            fontSize={13}
                                            color="#65676b"
                                            sx={{
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                display: "-webkit-box",
                                                WebkitLineClamp: 2,
                                                WebkitBoxOrient: "vertical",
                                            }}
                                        >
                                            {highlightText(msg.content || "", query)}
                                        </Typography>
                                    </Box>
                                </Box>
                            );
                        })}
                    </Box>
                )}
            </Box>
        </Box>
    );
}
