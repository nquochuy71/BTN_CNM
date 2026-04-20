"use client";
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
    Box,
    Typography,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Avatar,
    Button,
    CircularProgress,
    Chip,
    TextField,
    InputAdornment,
    IconButton,
    Menu,
    MenuItem,
} from "@mui/material";
import ContactsOutlinedIcon from "@mui/icons-material/ContactsOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import PersonAddOutlinedIcon from "@mui/icons-material/PersonAddOutlined";
import GroupAddOutlinedIcon from "@mui/icons-material/GroupAddOutlined";
import SearchIcon from "@mui/icons-material/Search";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import GroupsIcon from "@mui/icons-material/Groups";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import SwapVertIcon from "@mui/icons-material/SwapVert";
import FilterListIcon from "@mui/icons-material/FilterList";
import { useAuthStore } from "@/stores/useAuthStore";
import { useDisplayListFriends, useReceivedRequestFriends } from "@/queries/useRelationshipQueries";
import { useGetGroupConversations } from "@/queries/useConversationQueries";
import { useQueryClient } from "@tanstack/react-query";
import { useSocket } from "@/contexts/SocketContext";
import { FriendType } from "@/types/account";
import { APIResponse } from "@/types/common";
import { QUERY_KEYS } from "@/constants/query-keys";
import { ConversationResponseData } from "@/types/conversation";
import { toast } from "sonner";
import CreateGroupDialog from "@/components/shared/CreateGroupDialog";
import AddFriendDialog from "@/components/shared/AddFriendDialog";

const menuItems = [
    { id: 0, label: "Danh sách bạn bè", icon: <ContactsOutlinedIcon sx={{ fontSize: 20 }} /> },
    { id: 1, label: "Danh sách nhóm và cộng đồng", icon: <GroupsOutlinedIcon sx={{ fontSize: 20 }} /> },
    { id: 2, label: "Lời mời kết bạn", icon: <PersonAddOutlinedIcon sx={{ fontSize: 20 }} /> },
    { id: 3, label: "Lời mời vào nhóm và cộng đồng", icon: <GroupAddOutlinedIcon sx={{ fontSize: 20 }} /> },
];

interface ContactsSidebarProps {
    conversations: ConversationResponseData[];
    isLoadingConversations: boolean;
}

export default function ContactsSidebar({
    conversations,
    isLoadingConversations,
}: ContactsSidebarProps) {
    const { user } = useAuthStore();
    const queryClient = useQueryClient();
    const { socketRelationship, socketChat } = useSocket();
    const [tabValue, setTabValue] = useState(0);
    const [searchQuery, setSearchQuery] = useState("");

    // Sort & filter state
    const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
    const [sortAnchor, setSortAnchor] = useState<HTMLElement | null>(null);
    const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
    // Group sort
    const [groupSortOrder, setGroupSortOrder] = useState<"name-asc" | "name-desc" | "recent" | "oldest">("recent");
    const [groupSortAnchor, setGroupSortAnchor] = useState<HTMLElement | null>(null);
    const [groupSearchQuery, setGroupSearchQuery] = useState("");

    // Debounced search for backend
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const searchTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const handleSearchChange = useCallback((value: string) => {
        setSearchQuery(value);
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        searchTimerRef.current = setTimeout(() => setDebouncedSearch(value), 300);
    }, []);

    // Debounced group search
    const [debouncedGroupSearch, setDebouncedGroupSearch] = useState("");
    const groupSearchTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const handleGroupSearchChange = useCallback((value: string) => {
        setGroupSearchQuery(value);
        if (groupSearchTimerRef.current) clearTimeout(groupSearchTimerRef.current);
        groupSearchTimerRef.current = setTimeout(() => setDebouncedGroupSearch(value), 300);
    }, []);

    // Debounced friend request search
    const [requestSearchQuery, setRequestSearchQuery] = useState("");
    const [debouncedRequestSearch, setDebouncedRequestSearch] = useState("");
    const [requestSortOrder, setRequestSortOrder] = useState<"recent" | "oldest" | "name-asc" | "name-desc">("recent");
    const [requestSortAnchor, setRequestSortAnchor] = useState<HTMLElement | null>(null);
    const requestSearchTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const handleRequestSearchChange = useCallback((value: string) => {
        setRequestSearchQuery(value);
        if (requestSearchTimerRef.current) clearTimeout(requestSearchTimerRef.current);
        requestSearchTimerRef.current = setTimeout(() => setDebouncedRequestSearch(value), 300);
    }, []);

    // Dialog states
    const [createGroupOpen, setCreateGroupOpen] = useState(false);
    const [addFriendOpen, setAddFriendOpen] = useState(false);

    const { data: listFriends, isLoading: isLoadingListFriends } =
        useDisplayListFriends(user?.id || "", { sort: sortOrder, search: debouncedSearch || undefined });

    const { data: groupConversationsData, isLoading: isLoadingGroups } =
        useGetGroupConversations({ sort: groupSortOrder, search: debouncedGroupSearch || undefined });

    const { data: receivedRequests, isLoading: isLoadingRequests } =
        useReceivedRequestFriends(user?.id || "", { sort: requestSortOrder, search: debouncedRequestSearch || undefined });

    const groupConversations = groupConversationsData?.data || [];

    useEffect(() => {
        if (!socketRelationship) return;
        const handleListFriendsUpdate = (data: FriendType[]) => {
            queryClient.setQueryData<APIResponse<FriendType[]>>(
                [QUERY_KEYS.FRIENDS, user?.id || ""],
                () => ({ ...data, data: [...data] })
            );
        };
        socketRelationship.on("friend:friends", handleListFriendsUpdate);
        return () => {
            socketRelationship.off("friend:friends", handleListFriendsUpdate);
        };
    }, [socketRelationship, user, queryClient]);

    // groupConversations now comes from backend via useGetGroupConversations

    const groupsWithPendingRequests = useMemo(() => {
        if (!conversations) return [];
        return conversations.filter(
            (conv) =>
                conv.type === "GROUP" &&
                conv.joinRequests &&
                conv.joinRequests.length > 0 &&
                conv.participants?.some(
                    (p) =>
                        p.user?._id === user?.id &&
                        (p.isAdmin || conv.creator === user?.id)
                )
        );
    }, [conversations, user]);

    const totalPendingRequests = useMemo(
        () =>
            groupsWithPendingRequests.reduce(
                (sum, g) => sum + (g.joinRequests?.length || 0),
                0
            ),
        [groupsWithPendingRequests]
    );

    const sortedFriendsWithHeaders = useMemo(() => {
        if (!listFriends?.data) return [];
        const friends = [...listFriends.data];

        // Data is already sorted/filtered by backend, just group by first letter
        const result: Array<
            { type: "header"; letter: string } | { type: "friend"; data: FriendType }
        > = [];
        let lastLetter = "";
        friends.forEach((friend) => {
            const name = `${friend.firstName || ""} ${friend.lastName || ""}`.trim();
            const firstChar = name.charAt(0).toUpperCase();
            if (firstChar !== lastLetter) {
                lastLetter = firstChar;
                result.push({ type: "header", letter: firstChar });
            }
            result.push({ type: "friend", data: friend });
        });
        return result;
    }, [listFriends]);

    const handleApproveJoinRequest = (conversationId: string, requestUserId: string) => {
        if (!socketChat) return;
        socketChat.emit(
            "group:approveJoin",
            { conversationId, requestUserId },
            (response: { success?: boolean; error?: string }) => {
                if (response?.success) {
                    toast.success("Đã duyệt yêu cầu tham gia");
                    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
                } else {
                    toast.error(response?.error || "Thao tác thất bại");
                }
            }
        );
    };

    const handleRejectJoinRequest = (conversationId: string, requestUserId: string) => {
        if (!socketChat) return;
        socketChat.emit(
            "group:rejectJoin",
            { conversationId, requestUserId },
            (response: { success?: boolean; error?: string }) => {
                if (response?.success) {
                    toast.success("Đã từ chối yêu cầu tham gia");
                    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
                } else {
                    toast.error(response?.error || "Thao tác thất bại");
                }
            }
        );
    };

    const tabTitles = ["Danh sách bạn bè", "Danh sách nhóm và cộng đồng", "Lời mời kết bạn", "Lời mời vào nhóm và cộng đồng"];

    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: { xs: "column", md: "row" },
                width: "100%",
                height: "100dvh",
                overflow: "hidden",
                flex: 1,
                minWidth: 0,
            }}
        >
            {/* === LEFT SIDEBAR MENU (like Zalo) === */}
            <Box
                sx={{
                    width: { xs: "100%", md: 300, lg: 320, xl: 340 },
                    height: { xs: "auto", md: "100dvh" },
                    maxHeight: { xs: 320, sm: 360, md: "none" },
                    bgcolor: "white",
                    borderRight: { xs: "none", md: "1px solid #e4e6eb" },
                    borderBottom: { xs: "1px solid #e4e6eb", md: "none" },
                    display: "flex",
                    flexDirection: "column",
                    flexShrink: 0,
                    overflow: "auto",
                }}
            >
                <Box sx={{ px: 2, pt: 1.5, pb: 1, display: "flex", alignItems: "center", gap: 1 }}>
                    <Box sx={{ flex: 1, display: "flex", alignItems: "center", gap: 1, bgcolor: "#f0f2f5", borderRadius: 2, px: 1.5, py: 0.75 }}>
                        <SearchIcon sx={{ color: "#9ca3af", fontSize: 18 }} />
                        <TextField
                            fullWidth
                            placeholder="Tìm kiếm"
                            size="small"
                            variant="standard"
                            InputProps={{
                                disableUnderline: true,
                                sx: { fontSize: 14, color: "#050505" },
                            }}
                        />
                    </Box>
                    <IconButton size="small" onClick={() => setAddFriendOpen(true)} sx={{ color: "#555e6d", "&:hover": { bgcolor: "#e5efff", color: "#0068ff" } }}>
                        <PersonAddOutlinedIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                    <IconButton size="small" onClick={() => setCreateGroupOpen(true)} sx={{ color: "#555e6d", "&:hover": { bgcolor: "#e5efff", color: "#0068ff" } }}>
                        <GroupAddOutlinedIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                </Box>

                <List sx={{ px: 1, py: 0.5, flex: 1 }}>
                    {menuItems.map((item) => (
                        <ListItemButton
                            key={item.id}
                            onClick={() => setTabValue(item.id)}
                            sx={{
                                borderRadius: 2,
                                mb: 0.5,
                                py: 1.25,
                                px: 1.5,
                                bgcolor: tabValue === item.id ? "#e5efff" : "transparent",
                                "&:hover": {
                                    bgcolor: tabValue === item.id ? "#e5efff" : "#f0f2f5",
                                },
                            }}
                        >
                            <ListItemIcon
                                sx={{
                                    minWidth: 36,
                                    color: tabValue === item.id ? "#0068ff" : "#555e6d",
                                    display: "flex",
                                    alignItems: "center",
                                }}
                            >
                                {item.icon}
                            </ListItemIcon>
                            <ListItemText
                                primary={
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                        {item.label}
                                        {item.id === 3 && totalPendingRequests > 0 && (
                                            <Chip
                                                label={totalPendingRequests}
                                                color="error"
                                                size="small"
                                                sx={{ height: 18, fontSize: 10, fontWeight: 600 }}
                                            />
                                        )}
                                    </Box>
                                }
                                primaryTypographyProps={{
                                    fontWeight: tabValue === item.id ? 600 : 400,
                                    fontSize: 14,
                                    color: tabValue === item.id ? "#0068ff" : "#081c36",
                                }}
                            />
                        </ListItemButton>
                    ))}
                </List>
            </Box>

            {/* === MAIN CONTENT AREA (full width like Zalo) === */}
            <Box
                sx={{
                    flex: 1,
                    minWidth: 0,
                    height: { xs: "auto", md: "100dvh" },
                    bgcolor: "#fff",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                }}
            >
                {/* Header */}
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        px: { xs: 2, sm: 2.5, md: 3 },
                        py: { xs: 1.5, md: 2 },
                        borderBottom: "1px solid #e4e6eb",
                        minHeight: 56,
                    }}
                >
                    <Box sx={{ color: "#555e6d", display: "flex", alignItems: "center" }}>
                        {menuItems[tabValue].icon}
                    </Box>
                    <Typography fontWeight={700} fontSize={17} color="#081c36">
                        {tabTitles[tabValue]}
                    </Typography>
                </Box>

                {/* Scrollable content */}
                <Box sx={{ flex: 1, overflow: "auto", px: { xs: 2, sm: 2.5, md: 3 }, py: { xs: 1.5, md: 2 } }}>
                    {/* Tab 0: Friends */}
                    {tabValue === 0 && (
                        <>
                            <Typography fontSize={14} fontWeight={600} color="#081c36" sx={{ mb: 2 }}>
                                Bạn bè ({listFriends?.data?.length || 0})
                            </Typography>
                            <Box sx={{ display: "flex", gap: 1.25, mb: 2.5, alignItems: "center", flexWrap: { xs: "wrap", md: "nowrap" } }}>
                                <TextField
                                    placeholder="Tìm bạn"
                                    size="small"
                                    value={searchQuery}
                                    onChange={(e) => handleSearchChange(e.target.value)}
                                    InputProps={{
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon sx={{ color: "#9ca3af", fontSize: 18 }} />
                                            </InputAdornment>
                                        ),
                                        sx: {
                                            borderRadius: 2,
                                            bgcolor: "#f0f2f5",
                                            fontSize: 13,
                                            "& .MuiOutlinedInput-notchedOutline": { border: "none" },
                                            flex: 1,
                                            minWidth: { xs: 0, sm: 200 },
                                        },
                                    }}
                                    inputProps={{ sx: { py: 0.85 } }}
                                    sx={{ flex: 1, minWidth: { xs: "100%", sm: 220 } }}
                                />
                                <Box
                                    onClick={(e) => setSortAnchor(e.currentTarget)}
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 0.5,
                                        color: sortOrder === "desc" ? "#0068ff" : "#555e6d",
                                        cursor: "pointer",
                                        border: sortOrder === "desc" ? "1px solid #0068ff" : "1px solid #e4e6eb",
                                        borderRadius: 2,
                                        px: 1.5,
                                        py: 0.75,
                                        "&:hover": { borderColor: "#0068ff", color: "#0068ff" },
                                        transition: "all 0.15s",
                                        flexShrink: 0,
                                        minWidth: { xs: "calc(50% - 6px)", sm: "auto" },
                                    }}
                                >
                                    <SwapVertIcon sx={{ fontSize: 18 }} />
                                    <Typography fontSize={13} fontWeight={500} noWrap>{sortOrder === "asc" ? "Tên (A-Z)" : "Tên (Z-A)"}</Typography>
                                    <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                                </Box>
                                <Box
                                    onClick={(e) => setFilterAnchor(e.currentTarget)}
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 0.5,
                                        color: "#555e6d",
                                        cursor: "pointer",
                                        border: "1px solid #e4e6eb",
                                        borderRadius: 2,
                                        px: 1.5,
                                        py: 0.75,
                                        "&:hover": { borderColor: "#0068ff", color: "#0068ff" },
                                        transition: "all 0.15s",
                                        flexShrink: 0,
                                        minWidth: { xs: "calc(50% - 6px)", sm: "auto" },
                                    }}
                                >
                                    <FilterListIcon sx={{ fontSize: 18 }} />
                                    <Typography fontSize={13} fontWeight={500} noWrap>Tất cả</Typography>
                                    <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                                </Box>

                                {/* Sort dropdown menu */}
                                <Menu
                                    anchorEl={sortAnchor}
                                    open={Boolean(sortAnchor)}
                                    onClose={() => setSortAnchor(null)}
                                    PaperProps={{ sx: { borderRadius: 2, boxShadow: "0 4px 16px rgba(0,0,0,0.1)", minWidth: 180 } }}
                                >
                                    <MenuItem
                                        selected={sortOrder === "asc"}
                                        onClick={() => { setSortOrder("asc"); setSortAnchor(null); }}
                                        sx={{ fontSize: 14, py: 1.25 }}
                                    >
                                        {sortOrder === "asc" && <Typography color="#0068ff" sx={{ mr: 1 }}>✓</Typography>}
                                        Tên (A-Z)
                                    </MenuItem>
                                    <MenuItem
                                        selected={sortOrder === "desc"}
                                        onClick={() => { setSortOrder("desc"); setSortAnchor(null); }}
                                        sx={{ fontSize: 14, py: 1.25 }}
                                    >
                                        {sortOrder === "desc" && <Typography color="#0068ff" sx={{ mr: 1 }}>✓</Typography>}
                                        Tên (Z-A)
                                    </MenuItem>
                                </Menu>

                                {/* Filter dropdown menu */}
                                <Menu
                                    anchorEl={filterAnchor}
                                    open={Boolean(filterAnchor)}
                                    onClose={() => setFilterAnchor(null)}
                                    PaperProps={{ sx: { borderRadius: 2, boxShadow: "0 4px 16px rgba(0,0,0,0.1)", minWidth: 160 } }}
                                >
                                    <MenuItem selected sx={{ fontSize: 14, py: 1.25 }}>
                                        <Typography color="#0068ff" sx={{ mr: 1 }}>✓</Typography>
                                        Tất cả
                                    </MenuItem>
                                </Menu>
                            </Box>

                            {isLoadingListFriends ? (
                                <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                                    <CircularProgress size={28} />
                                </Box>
                            ) : sortedFriendsWithHeaders.length > 0 ? (
                                sortedFriendsWithHeaders.map((item, idx) => {
                                    if (item.type === "header") {
                                        return (
                                            <Typography
                                                key={`h-${item.letter}`}
                                                sx={{
                                                    fontSize: 14,
                                                    fontWeight: 700,
                                                    color: "#081c36",
                                                    mt: idx > 0 ? 2.5 : 0,
                                                    mb: 1,
                                                }}
                                            >
                                                {item.letter}
                                            </Typography>
                                        );
                                    }
                                    const friend = item.data;
                                    const fullName = `${friend.firstName || ""} ${friend.lastName || ""}`.trim();
                                    return (
                                        <Box
                                            key={friend._id}
                                            sx={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 2,
                                                py: 1.25,
                                                px: 1,
                                                borderRadius: 2,
                                                cursor: "pointer",
                                                "&:hover": { bgcolor: "#f0f2f5" },
                                            }}
                                        >
                                            <Avatar src={friend.avatar} sx={{ width: 48, height: 48 }} />
                                            <Typography flex={1} fontSize={15} fontWeight={500} color="#081c36" noWrap>
                                                {fullName}
                                            </Typography>
                                            <IconButton size="small" sx={{ color: "#65676b" }}>
                                                <MoreHorizIcon sx={{ fontSize: 20 }} />
                                            </IconButton>
                                        </Box>
                                    );
                                })
                            ) : (
                                <Typography fontSize={14} color="#65676b" sx={{ py: 4, textAlign: "center" }}>
                                    Không có bạn bè nào
                                </Typography>
                            )}
                        </>
                    )}

                    {/* Tab 1: Groups */}
                    {tabValue === 1 && (
                        <>
                            <Typography fontSize={14} fontWeight={600} color="#081c36" sx={{ mb: 2 }}>
                                Nhóm và cộng đồng ({groupConversations.length})
                            </Typography>

                            {/* Search + Sort bar */}
                            <Box sx={{ display: "flex", gap: 1.25, mb: 2.5, alignItems: "center", flexWrap: { xs: "wrap", md: "nowrap" } }}>
                                <TextField
                                    placeholder="Tìm kiếm..."
                                    size="small"
                                    value={groupSearchQuery}
                                    onChange={(e) => handleGroupSearchChange(e.target.value)}
                                    InputProps={{
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon sx={{ color: "#9ca3af", fontSize: 18 }} />
                                            </InputAdornment>
                                        ),
                                        sx: {
                                            borderRadius: 2,
                                            bgcolor: "#f0f2f5",
                                            fontSize: 13,
                                            "& .MuiOutlinedInput-notchedOutline": { border: "none" },
                                        },
                                    }}
                                    inputProps={{ sx: { py: 0.85 } }}
                                    sx={{ flex: 1, minWidth: { xs: "100%", sm: 220 } }}
                                />
                                <Box
                                    onClick={(e) => setGroupSortAnchor(e.currentTarget)}
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 0.5,
                                        color: "#555e6d",
                                        cursor: "pointer",
                                        border: "1px solid #e4e6eb",
                                        borderRadius: 2,
                                        px: 1.5,
                                        py: 0.75,
                                        "&:hover": { borderColor: "#0068ff", color: "#0068ff" },
                                        transition: "all 0.15s",
                                        flexShrink: 0,
                                        minWidth: { xs: "calc(50% - 6px)", sm: "auto" },
                                    }}
                                >
                                    <SwapVertIcon sx={{ fontSize: 18 }} />
                                    <Typography fontSize={13} fontWeight={500} noWrap>
                                        {groupSortOrder === "name-asc" ? "Tên (A-Z)"
                                            : groupSortOrder === "name-desc" ? "Tên (Z-A)"
                                                : groupSortOrder === "oldest" ? "Hoạt động (cũ → mới)"
                                                    : "Hoạt động (mới → cũ)"}
                                    </Typography>
                                    <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                                </Box>
                                <Box
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 0.5,
                                        color: "#555e6d",
                                        cursor: "pointer",
                                        border: "1px solid #e4e6eb",
                                        borderRadius: 2,
                                        px: 1.5,
                                        py: 0.75,
                                        "&:hover": { borderColor: "#0068ff", color: "#0068ff" },
                                        transition: "all 0.15s",
                                        flexShrink: 0,
                                        minWidth: { xs: "calc(50% - 6px)", sm: "auto" },
                                    }}
                                >
                                    <FilterListIcon sx={{ fontSize: 18 }} />
                                    <Typography fontSize={13} fontWeight={500} noWrap>Tất cả</Typography>
                                    <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                                </Box>

                                {/* Group sort menu */}
                                <Menu
                                    anchorEl={groupSortAnchor}
                                    open={Boolean(groupSortAnchor)}
                                    onClose={() => setGroupSortAnchor(null)}
                                    PaperProps={{ sx: { borderRadius: 2, boxShadow: "0 4px 16px rgba(0,0,0,0.1)", minWidth: 200 } }}
                                >
                                    {([
                                        { value: "name-asc", label: "Tên (A-Z)" },
                                        { value: "name-desc", label: "Tên (Z-A)" },
                                        { value: "recent", label: "Hoạt động (mới → cũ)" },
                                        { value: "oldest", label: "Hoạt động (cũ → mới)" },
                                    ] as const).map((opt) => (
                                        <MenuItem
                                            key={opt.value}
                                            selected={groupSortOrder === opt.value}
                                            onClick={() => { setGroupSortOrder(opt.value); setGroupSortAnchor(null); }}
                                            sx={{ fontSize: 14, py: 1.25 }}
                                        >
                                            {groupSortOrder === opt.value && <Typography color="#0068ff" sx={{ mr: 1 }}>✓</Typography>}
                                            {opt.label}
                                        </MenuItem>
                                    ))}
                                </Menu>
                            </Box>

                            {isLoadingGroups ? (
                                <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                                    <CircularProgress size={28} />
                                </Box>
                            ) : groupConversations.length > 0 ? (
                                groupConversations.map((group) => {
                                    const activeMembers = group.participants?.filter((p) => !p.kickedAt && !p.leftAt) || [];
                                    return (
                                        <Box
                                            key={group._id}
                                            sx={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 2,
                                                py: 1.25,
                                                px: 1,
                                                borderRadius: 2,
                                                cursor: "pointer",
                                                "&:hover": { bgcolor: "#f0f2f5" },
                                            }}
                                        >
                                            <Avatar src={group.avatar} sx={{ width: 48, height: 48, bgcolor: "#e4e6eb" }}>
                                                <GroupsIcon sx={{ color: "#65676b", fontSize: 24 }} />
                                            </Avatar>
                                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                                <Typography fontSize={15} fontWeight={500} color="#081c36" noWrap>
                                                    {group.nickname || "Nhóm không tên"}
                                                </Typography>
                                                <Typography fontSize={13} color="#65676b">
                                                    {activeMembers.length} thành viên
                                                </Typography>
                                            </Box>
                                            <IconButton size="small" sx={{ color: "#65676b" }}>
                                                <MoreHorizIcon sx={{ fontSize: 20 }} />
                                            </IconButton>
                                        </Box>
                                    );
                                })
                            ) : (
                                <Typography fontSize={14} color="#65676b" sx={{ py: 4, textAlign: "center" }}>
                                    Bạn chưa tham gia nhóm nào
                                </Typography>
                            )}
                        </>
                    )}

                    {/* Tab 2: Friend requests */}
                    {tabValue === 2 && (
                        <>
                            <Typography fontSize={14} fontWeight={600} color="#081c36" sx={{ mb: 2 }}>
                                Lời mời kết bạn ({receivedRequests?.data?.length || 0})
                            </Typography>
                            <Box sx={{ display: "flex", gap: 1.25, mb: 2.5, alignItems: "center", flexWrap: { xs: "wrap", md: "nowrap" } }}>
                                <TextField
                                    placeholder="Tìm kiếm..."
                                    size="small"
                                    value={requestSearchQuery}
                                    onChange={(e) => handleRequestSearchChange(e.target.value)}
                                    InputProps={{
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon sx={{ color: "#9ca3af", fontSize: 18 }} />
                                            </InputAdornment>
                                        ),
                                        sx: {
                                            borderRadius: 2,
                                            bgcolor: "#f0f2f5",
                                            fontSize: 13,
                                            "& .MuiOutlinedInput-notchedOutline": { border: "none" },
                                        },
                                    }}
                                    inputProps={{ sx: { py: 0.85 } }}
                                    sx={{ flex: 1, minWidth: { xs: "100%", sm: 220 } }}
                                />
                                <Box
                                    onClick={(e) => setRequestSortAnchor(e.currentTarget)}
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 0.5,
                                        color: "#555e6d",
                                        cursor: "pointer",
                                        border: "1px solid #e4e6eb",
                                        borderRadius: 2,
                                        px: 1.5,
                                        py: 0.75,
                                        "&:hover": { borderColor: "#0068ff", color: "#0068ff" },
                                        transition: "all 0.15s",
                                        flexShrink: 0,
                                        minWidth: { xs: "100%", sm: "auto" },
                                    }}
                                >
                                    <SwapVertIcon sx={{ fontSize: 18 }} />
                                    <Typography fontSize={13} fontWeight={500} noWrap>
                                        {requestSortOrder === "name-asc" ? "Tên (A-Z)"
                                            : requestSortOrder === "name-desc" ? "Tên (Z-A)"
                                                : requestSortOrder === "oldest" ? "Cũ nhất"
                                                    : "Mới nhất"}
                                    </Typography>
                                    <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                                </Box>
                                <Menu
                                    anchorEl={requestSortAnchor}
                                    open={Boolean(requestSortAnchor)}
                                    onClose={() => setRequestSortAnchor(null)}
                                    PaperProps={{ sx: { borderRadius: 2, boxShadow: "0 4px 16px rgba(0,0,0,0.1)", minWidth: 200 } }}
                                >
                                    {([
                                        { value: "recent", label: "Mới nhất" },
                                        { value: "oldest", label: "Cũ nhất" },
                                        { value: "name-asc", label: "Tên (A-Z)" },
                                        { value: "name-desc", label: "Tên (Z-A)" },
                                    ] as const).map((opt) => (
                                        <MenuItem
                                            key={opt.value}
                                            selected={requestSortOrder === opt.value}
                                            onClick={() => { setRequestSortOrder(opt.value); setRequestSortAnchor(null); }}
                                            sx={{ fontSize: 14, py: 1.25 }}
                                        >
                                            {requestSortOrder === opt.value && <Typography color="#0068ff" sx={{ mr: 1 }}>✓</Typography>}
                                            {opt.label}
                                        </MenuItem>
                                    ))}
                                </Menu>
                            </Box>

                            {isLoadingRequests ? (
                                <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                                    <CircularProgress size={28} />
                                </Box>
                            ) : receivedRequests?.data && receivedRequests.data.length > 0 ? (
                                receivedRequests.data.map((request) => {
                                    const fullName = `${request.firstName || ""} ${request.lastName || ""}`.trim();
                                    return (
                                        <Box
                                            key={request._id}
                                            sx={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 2,
                                                py: 1.25,
                                                px: 1,
                                                borderRadius: 2,
                                                "&:hover": { bgcolor: "#f0f2f5" },
                                            }}
                                        >
                                            <Avatar src={request.avatar} sx={{ width: 48, height: 48 }} />
                                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                                <Typography fontSize={15} fontWeight={500} color="#081c36" noWrap>
                                                    {fullName}
                                                </Typography>
                                                {request.time && (
                                                    <Typography fontSize={12} color="#65676b">
                                                        {new Date(request.time).toLocaleDateString("vi-VN")}
                                                    </Typography>
                                                )}
                                            </Box>
                                            <Button
                                                size="small"
                                                variant="contained"
                                                onClick={() => {
                                                    if (!socketRelationship || !user) return;
                                                    socketRelationship.emit("relationship:accept", {
                                                        userId: user.id,
                                                        friendId: request._id,
                                                    });
                                                    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.RECEIVED_REQUEST_FRIENDS] });
                                                    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.FRIENDS] });
                                                }}
                                                sx={{ textTransform: "none", fontSize: 13, fontWeight: 600, borderRadius: 1.5, px: 2, boxShadow: "none" }}
                                            >
                                                Đồng ý
                                            </Button>
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                color="inherit"
                                                onClick={() => {
                                                    if (!socketRelationship || !user) return;
                                                    socketRelationship.emit("relationship:reject", {
                                                        userId: user.id,
                                                        friendId: request._id,
                                                    });
                                                    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.RECEIVED_REQUEST_FRIENDS] });
                                                }}
                                                sx={{ textTransform: "none", fontSize: 13, fontWeight: 600, borderRadius: 1.5, px: 2, borderColor: "#ccc" }}
                                            >
                                                Từ chối
                                            </Button>
                                        </Box>
                                    );
                                })
                            ) : (
                                <Typography fontSize={14} color="#65676b" sx={{ py: 4, textAlign: "center" }}>
                                    Không có lời mời kết bạn nào
                                </Typography>
                            )}
                        </>
                    )}

                    {/* Tab 3: Group join approvals */}
                    {tabValue === 3 && (
                        <>
                            {groupsWithPendingRequests.length > 0 ? (
                                groupsWithPendingRequests.map((group) => (
                                    <Box key={group._id} sx={{ mb: 3 }}>
                                        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.5 }}>
                                            <Avatar src={group.avatar} sx={{ width: 40, height: 40, bgcolor: "#e4e6eb" }}>
                                                <GroupsIcon sx={{ fontSize: 20, color: "#65676b" }} />
                                            </Avatar>
                                            <Typography fontSize={15} fontWeight={600} color="#081c36" flex={1} noWrap>
                                                {group.nickname || "Nhóm"}
                                            </Typography>
                                            <Chip
                                                label={`${group.joinRequests?.length || 0} yêu cầu`}
                                                size="small"
                                                color="warning"
                                                sx={{ height: 22, fontSize: 12 }}
                                            />
                                        </Box>
                                        {group.joinRequests?.map((req) => {
                                            const reqUser = req.user;
                                            const fullName =
                                                typeof reqUser === "object"
                                                    ? `${reqUser.firstName || ""} ${reqUser.lastName || ""}`.trim() || reqUser.username || "Unknown"
                                                    : "Unknown";
                                            const reqUserId = typeof reqUser === "object" ? reqUser._id : String(reqUser);
                                            return (
                                                <Box
                                                    key={reqUserId}
                                                    sx={{
                                                        display: "flex",
                                                        alignItems: "center",
                                                        gap: 2,
                                                        py: 1,
                                                        px: 1,
                                                        ml: 2,
                                                        borderRadius: 2,
                                                        "&:hover": { bgcolor: "#f0f2f5" },
                                                    }}
                                                >
                                                    <Avatar
                                                        src={typeof reqUser === "object" ? reqUser.avatar : undefined}
                                                        sx={{ width: 40, height: 40 }}
                                                    />
                                                    <Box flex={1} sx={{ minWidth: 0 }}>
                                                        <Typography fontSize={14} fontWeight={500} color="#081c36" noWrap>
                                                            {fullName}
                                                        </Typography>
                                                        {req.description && (
                                                            <Typography fontSize={12} color="#65676b" sx={{ mt: 0.25, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                                                                {req.description}
                                                            </Typography>
                                                        )}
                                                    </Box>
                                                    <Button
                                                        size="small"
                                                        variant="contained"
                                                        onClick={() => handleApproveJoinRequest(group._id, reqUserId)}
                                                        sx={{ textTransform: "none", fontSize: 13, fontWeight: 600, borderRadius: 1.5, px: 2, boxShadow: "none" }}
                                                    >
                                                        Duyệt
                                                    </Button>
                                                    <Button
                                                        size="small"
                                                        variant="outlined"
                                                        color="inherit"
                                                        onClick={() => handleRejectJoinRequest(group._id, reqUserId)}
                                                        sx={{ textTransform: "none", fontSize: 13, fontWeight: 600, borderRadius: 1.5, px: 2, borderColor: "#ccc" }}
                                                    >
                                                        Từ chối
                                                    </Button>
                                                </Box>
                                            );
                                        })}
                                    </Box>
                                ))
                            ) : (
                                <Typography fontSize={14} color="#65676b" sx={{ py: 4, textAlign: "center" }}>
                                    Không có lời mời nào cần duyệt
                                </Typography>
                            )}
                        </>
                    )}
                </Box>
            </Box>

            {/* Create Group Dialog */}
            <CreateGroupDialog
                open={createGroupOpen}
                onClose={() => setCreateGroupOpen(false)}
            />

            {/* Add Friend Dialog */}
            <AddFriendDialog
                open={addFriendOpen}
                onClose={() => setAddFriendOpen(false)}
            />
        </Box>
    );
}
