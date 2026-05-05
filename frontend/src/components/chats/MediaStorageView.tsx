"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
    Box,
    Typography,
    Tabs,
    Tab,
    IconButton,
    TextField,
    InputAdornment,
    CircularProgress,
    Select,
    MenuItem,
    FormControl,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SearchIcon from "@mui/icons-material/Search";
import LinkIcon from "@mui/icons-material/Link";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import { chatService } from "@/services/chat.service";
import { MessageResponse } from "@/types/chat";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import LightboxZoom from "yet-another-react-lightbox/plugins/zoom";
import LightboxDownload from "yet-another-react-lightbox/plugins/download";

interface ConversationParticipant {
    leftAt?: Date | string | null;
    kickedAt?: Date | string | null;
    user: {
        _id: string;
        firstName?: string;
        lastName?: string;
        username?: string;
    };
}

interface MediaStorageViewProps {
    conversationId: string;
    initialTab?: number;
    participants?: ConversationParticipant[];
    onBack: () => void;
}

function getFileIconColor(fileName: string): string {
    const ext = fileName?.split(".").pop()?.toLowerCase() || "";
    if (["doc", "docx"].includes(ext)) return "#2b579a";
    if (["xls", "xlsx"].includes(ext)) return "#217346";
    if (["ppt", "pptx"].includes(ext)) return "#d24726";
    if (["pdf"].includes(ext)) return "#e41e3f";
    if (["zip", "rar", "7z"].includes(ext)) return "#f0ad4e";
    if (["env"].includes(ext)) return "#4b5563";
    if (["sql"].includes(ext)) return "#f59e0b";
    return "#65676b";
}

function getFileIcon(fileName: string): string {
    const ext = fileName?.split(".").pop()?.toLowerCase() || "";
    if (["doc", "docx"].includes(ext)) return "W";
    if (["xls", "xlsx"].includes(ext)) return "X";
    if (["ppt", "pptx"].includes(ext)) return "P";
    if (["pdf"].includes(ext)) return "PDF";
    if (["zip", "rar", "7z"].includes(ext)) return "ZIP";
    if (["env"].includes(ext)) return "ENV";
    if (["sql"].includes(ext)) return "SQL";
    return "FILE";
}

function formatFileSize(bytes?: number): string {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function groupByDate(messages: MessageResponse[]): { label: string; items: MessageResponse[] }[] {
    const groups: Record<string, MessageResponse[]> = {};
    messages.forEach((msg) => {
        const d = new Date(msg.createdAt);
        const label = `Ngày ${String(d.getDate()).padStart(2, "0")} Tháng ${d.getMonth() + 1}`;
        if (!groups[label]) groups[label] = [];
        groups[label].push(msg);
    });
    return Object.entries(groups).map(([label, items]) => ({ label, items }));
}

function extractLinks(content: string): string[] {
    const urlRegex = /(https?:\/\/[^\s<>"')]+)/gi;
    return content?.match(urlRegex) || [];
}

const filterSelectSx = {
    height: 32,
    fontSize: 13,
    borderRadius: 4,
    bgcolor: "#f0f2f5",
    "& .MuiOutlinedInput-notchedOutline": { border: "none" },
    "& .MuiSelect-select": { py: 0.5, px: 1.5 },
};

export default function MediaStorageView({
    conversationId,
    initialTab = 0,
    participants = [],
    onBack,
}: MediaStorageViewProps) {
    const [activeTab, setActiveTab] = useState(initialTab);
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState<MessageResponse[]>([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);

    // Lightbox state
    const [lbOpen, setLbOpen] = useState(false);
    const [lbSlides, setLbSlides] = useState<{ src: string; download?: string }[]>([]);
    const [lbIndex, setLbIndex] = useState(0);

    // Filters
    const [senderId, setSenderId] = useState<string>("");
    const [dateFilter, setDateFilter] = useState<string>("");
    const [fileSearch, setFileSearch] = useState<string>("");
    const [linkSearch, setLinkSearch] = useState<string>("");
    const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const activeParticipants = participants.filter((participant) => {
        return participant?.user?._id && !participant.leftAt && !participant.kickedAt;
    });

    const getParticipantName = (participant: ConversationParticipant) => {
        return `${participant.user.firstName || ""} ${participant.user.lastName || ""}`.trim()
            || participant.user.username
            || participant.user._id;
    };

    const fetchData = useCallback(async (p: number, reset = false) => {
        setLoading(true);
        try {
            const filters: { senderId?: string; startDate?: string; endDate?: string; search?: string } = {};
            if (senderId) filters.senderId = senderId;
            if (dateFilter) {
                const now = new Date();
                const start = new Date(now);
                if (dateFilter === "7d") start.setDate(now.getDate() - 7);
                else if (dateFilter === "30d") start.setDate(now.getDate() - 30);
                else if (dateFilter === "90d") start.setDate(now.getDate() - 90);
                filters.startDate = start.toISOString();
                filters.endDate = now.toISOString();
            }

            let res;
            if (activeTab === 0) {
                res = await chatService.getMediaMessages(conversationId, p, 30, filters);
            } else if (activeTab === 1) {
                if (fileSearch) filters.search = fileSearch;
                res = await chatService.getFileMessages(conversationId, p, 20, filters);
            } else {
                if (linkSearch) filters.search = linkSearch;
                res = await chatService.getLinkMessages(conversationId, p, 20, filters);
            }

            const items = res.data || [];
            setData(prev => reset ? items : [...prev, ...items]);
            setHasMore(res.pagination?.hasMore ?? false);
            setPage(p);
        } catch {
            /* ignore */
        } finally {
            setLoading(false);
        }
    }, [conversationId, activeTab, senderId, dateFilter, fileSearch, linkSearch]);

    useEffect(() => {
        setData([]);
        setPage(1);
        setHasMore(true);
        fetchData(1, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab, senderId, dateFilter]);

    // Debounce file/link search
    useEffect(() => {
        if (activeTab !== 1 && activeTab !== 2) return;
        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        searchDebounceRef.current = setTimeout(() => {
            setData([]);
            setPage(1);
            fetchData(1, true);
        }, 400);
        return () => {
            if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fileSearch, linkSearch, activeTab]);

    const loadMore = () => {
        if (!loading && hasMore) {
            fetchData(page + 1);
        }
    };

    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        if (el.scrollHeight - el.scrollTop - el.clientHeight < 100) {
            loadMore();
        }
    };

    const grouped = groupByDate(data);

    return (
        <>
            <Box sx={{ width: "100%", height: "100vh", display: "flex", flexDirection: "column", bgcolor: "white" }}>
                {/* Header */}
                <Box sx={{ display: "flex", alignItems: "center", px: 1, py: 1.5, borderBottom: "1px solid #e4e6eb" }}>
                    <IconButton onClick={onBack} size="small">
                        <ArrowBackIcon sx={{ fontSize: 22, color: "#050505" }} />
                    </IconButton>
                    <Typography fontSize={16} fontWeight={700} color="#050505" sx={{ flex: 1, textAlign: "center" }}>
                        Kho lưu trữ
                    </Typography>
                    <Box sx={{ width: 34 }} />
                </Box>

                {/* Tabs */}
                <Tabs
                    value={activeTab}
                    onChange={(_, v) => { setActiveTab(v); setSenderId(""); setDateFilter(""); setFileSearch(""); setLinkSearch(""); }}
                    variant="fullWidth"
                    sx={{
                        borderBottom: "1px solid #e4e6eb",
                        minHeight: 40,
                        "& .MuiTab-root": {
                            textTransform: "none",
                            fontWeight: 600,
                            fontSize: 13,
                            minHeight: 40,
                            color: "#65676b",
                            "&.Mui-selected": { color: "#0068ff" },
                        },
                        "& .MuiTabs-indicator": { backgroundColor: "#0068ff", height: 2 },
                    }}
                >
                    <Tab label="Ảnh/Video" />
                    <Tab label="Files" />
                    <Tab label="Links" />
                </Tabs>

                {/* Filters */}
                <Box sx={{ px: 2, py: 1.5, display: "flex", flexWrap: "wrap", gap: 1, borderBottom: "1px solid #f0f2f5" }}>
                    {(activeTab === 1 || activeTab === 2) && (
                        <TextField
                            placeholder={activeTab === 1 ? "Tìm kiếm file" : "Tìm kiếm link"}
                            size="small"
                            fullWidth
                            value={activeTab === 1 ? fileSearch : linkSearch}
                            onChange={(e) => activeTab === 1 ? setFileSearch(e.target.value) : setLinkSearch(e.target.value)}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon sx={{ fontSize: 18, color: "#65676b" }} />
                                    </InputAdornment>
                                ),
                            }}
                            sx={{
                                mb: 1,
                                "& .MuiOutlinedInput-root": {
                                    borderRadius: 4,
                                    bgcolor: "#f0f2f5",
                                    "& fieldset": { border: "none" },
                                    fontSize: 13,
                                    height: 36,
                                },
                            }}
                        />
                    )}
                    <FormControl size="small">
                        <Select
                            value={senderId}
                            onChange={(e) => setSenderId(e.target.value)}
                            displayEmpty
                            sx={filterSelectSx}
                        >
                            <MenuItem value="">Người gửi</MenuItem>
                            {activeParticipants.map((p) => (
                                <MenuItem key={p.user._id} value={p.user._id}>
                                    {getParticipantName(p)}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <FormControl size="small">
                        <Select
                            value={dateFilter}
                            onChange={(e) => setDateFilter(e.target.value)}
                            displayEmpty
                            sx={filterSelectSx}
                        >
                            <MenuItem value="">Ngày gửi</MenuItem>
                            <MenuItem value="7d">7 ngày qua</MenuItem>
                            <MenuItem value="30d">30 ngày qua</MenuItem>
                            <MenuItem value="90d">90 ngày qua</MenuItem>
                        </Select>
                    </FormControl>
                </Box>

                {/* Content */}
                <Box sx={{ flex: 1, overflow: "auto", px: 2, py: 1 }} onScroll={handleScroll}>
                    {loading && data.length === 0 ? (
                        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                            <CircularProgress size={28} />
                        </Box>
                    ) : data.length === 0 ? (
                        <Typography fontSize={13} color="#65676b" textAlign="center" sx={{ py: 4 }}>
                            {activeTab === 0 ? "Chưa có ảnh/video" : activeTab === 1 ? "Chưa có file" : "Chưa có link"}
                        </Typography>
                    ) : (
                        <>
                            {/* Tab 0: Media grid grouped by date */}
                            {activeTab === 0 && grouped.map((group) => (
                                <Box key={group.label} sx={{ mb: 2 }}>
                                    <Typography fontSize={13} fontWeight={600} color="#050505" sx={{ mb: 1 }}>
                                        {group.label}
                                    </Typography>
                                    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 0.5 }}>
                                        {group.items.flatMap((msg) => (msg.attachments || []).map((att, attIdx) => ({ ...att, msgId: msg._id, attIdx }))).map((att) => {
                                            if (!att) return null;
                                            return (
                                                <Box
                                                    key={`${att.msgId}-${att.attIdx}`}
                                                    sx={{
                                                        aspectRatio: "1",
                                                        borderRadius: 1,
                                                        overflow: "hidden",
                                                        cursor: "pointer",
                                                        bgcolor: "#e4e6eb",
                                                        '&:hover': { opacity: 0.85 },
                                                        transition: 'opacity 0.15s',
                                                    }}
                                                    onClick={() => {
                                                        if (att.mediaType === 'IMAGE') {
                                                            const allImages = data
                                                                .flatMap(m => (m.attachments || []).filter(a => a.mediaType === 'IMAGE').map(a => ({ src: a.url, download: a.url })));
                                                            const clickedSrc = att.url;
                                                            const idx = allImages.findIndex(s => s.src === clickedSrc);
                                                            setLbSlides(allImages);
                                                            setLbIndex(Math.max(0, idx));
                                                            setLbOpen(true);
                                                        } else {
                                                            window.open(att.url, '_blank', 'noopener');
                                                        }
                                                    }}
                                                >
                                                    {att.mediaType === "VIDEO" ? (
                                                        <video
                                                            src={att.url}
                                                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                                        />
                                                    ) : (
                                                        <img
                                                            src={att.url}
                                                            alt={att.fileName}
                                                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                                            loading="lazy"
                                                        />
                                                    )}
                                                </Box>
                                            );
                                        })}
                                    </Box>
                                </Box>
                            ))}

                            {/* Tab 1: Files list grouped by date */}
                            {activeTab === 1 && grouped.map((group) => (
                                <Box key={group.label} sx={{ mb: 2 }}>
                                    <Typography fontSize={13} fontWeight={600} color="#050505" sx={{ mb: 1 }}>
                                        {group.label}
                                    </Typography>
                                    {group.items.flatMap((msg) => (msg.attachments || []).map((att, attIdx) => ({ ...att, msgId: msg._id, attIdx, createdAt: msg.createdAt }))).map((att) => {
                                        if (!att) return null;
                                        const ext = getFileIcon(att.fileName);
                                        return (
                                            <Box
                                                key={`${att.msgId}-file-${att.attIdx}`}
                                                component="a"
                                                href={att.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                sx={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: 1.5,
                                                    py: 1.5,
                                                    textDecoration: "none",
                                                    borderBottom: "1px solid #f0f2f5",
                                                    "&:hover": { bgcolor: "#f8f9fa" },
                                                }}
                                            >
                                                <Box
                                                    sx={{
                                                        width: 44,
                                                        height: 44,
                                                        borderRadius: 1.5,
                                                        bgcolor: getFileIconColor(att.fileName) + "18",
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    <Typography fontSize={11} fontWeight={700} color={getFileIconColor(att.fileName)}>
                                                        {ext}
                                                    </Typography>
                                                </Box>
                                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                                    <Typography fontSize={13} fontWeight={500} color="#050505" noWrap>
                                                        {att.fileName || "File"}
                                                    </Typography>
                                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.3 }}>
                                                        <Typography fontSize={11} color="#65676b">
                                                            {formatFileSize(att.fileSize)}
                                                        </Typography>
                                                        <AccessTimeIcon sx={{ fontSize: 12, color: "#65676b" }} />
                                                        <Typography fontSize={11} color="#65676b">
                                                            Tải về để xem lâu dài
                                                        </Typography>
                                                    </Box>
                                                </Box>
                                                <Typography fontSize={11} color="#65676b" flexShrink={0}>
                                                    {new Date(att.createdAt).toLocaleDateString("vi-VN")}
                                                </Typography>
                                            </Box>
                                        );
                                    })}
                                </Box>
                            ))}

                            {/* Tab 2: Links list grouped by date */}
                            {activeTab === 2 && grouped.map((group) => (
                                <Box key={group.label} sx={{ mb: 2 }}>
                                    <Typography fontSize={13} fontWeight={600} color="#050505" sx={{ mb: 1 }}>
                                        {group.label}
                                    </Typography>
                                    {group.items.map((msg) => {
                                        const urls = extractLinks(msg.content || "");
                                        return urls.map((url, idx) => {
                                            let domain = url;
                                            try { domain = new URL(url).hostname; } catch { /* ignore */ }
                                            return (
                                                <Box
                                                    key={`${msg._id}-${idx}`}
                                                    component="a"
                                                    href={url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    sx={{
                                                        display: "flex",
                                                        alignItems: "center",
                                                        gap: 1.5,
                                                        py: 1.5,
                                                        textDecoration: "none",
                                                        borderBottom: "1px solid #f0f2f5",
                                                        "&:hover": { bgcolor: "#f8f9fa" },
                                                    }}
                                                >
                                                    <Box
                                                        sx={{
                                                            width: 44,
                                                            height: 44,
                                                            borderRadius: 1.5,
                                                            bgcolor: "#e8f0fe",
                                                            display: "flex",
                                                            alignItems: "center",
                                                            justifyContent: "center",
                                                            flexShrink: 0,
                                                        }}
                                                    >
                                                        <LinkIcon sx={{ fontSize: 22, color: "#1877f2" }} />
                                                    </Box>
                                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                                        <Typography fontSize={13} fontWeight={500} color="#050505" noWrap>
                                                            {url.length > 50 ? url.substring(0, 50) + "..." : url}
                                                        </Typography>
                                                        <Typography fontSize={11} color="#1877f2">
                                                            {domain}
                                                        </Typography>
                                                    </Box>
                                                    <Typography fontSize={11} color="#65676b" flexShrink={0}>
                                                        {new Date(msg.createdAt).toLocaleDateString("vi-VN")}
                                                    </Typography>
                                                </Box>
                                            );
                                        });
                                    })}
                                </Box>
                            ))}

                            {loading && (
                                <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                                    <CircularProgress size={20} />
                                </Box>
                            )}
                        </>
                    )}
                </Box>
            </Box>

            {/* Image Lightbox */}
            <Lightbox
                open={lbOpen}
                close={() => setLbOpen(false)}
                slides={lbSlides}
                index={lbIndex}
                plugins={[LightboxZoom, LightboxDownload]}
                zoom={{ maxZoomPixelRatio: 5, scrollToZoom: true }}
                on={{ view: ({ index }) => setLbIndex(index) }}
                styles={{ container: { backgroundColor: "rgba(0,0,0,0.92)" } }}
            />
        </>
    );
}
