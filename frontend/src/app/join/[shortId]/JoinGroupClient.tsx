"use client";
import React, { useEffect, useState } from "react";
import {
    Box,
    Typography,
    Avatar,
    AvatarGroup,
    Button,
    TextField,
    CircularProgress,
    Paper,
    Chip,
} from "@mui/material";
import PeopleIcon from "@mui/icons-material/People";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import LockIcon from "@mui/icons-material/Lock";
import GroupsIcon from "@mui/icons-material/Groups";
import { useParams, useRouter } from "next/navigation";
import { conversationService } from "@/services/conversation.service";
import { toast } from "sonner";

interface GroupInfo {
    _id: string;
    nickname?: string;
    avatar?: string;
    memberCount: number;
    requireApproval: boolean;
    members: { _id: string; firstName: string; lastName: string; avatar?: string }[];
}

export default function JoinGroupClient() {
    const params = useParams();
    const router = useRouter();
    const shortId = params.shortId as string;

    const [groupInfo, setGroupInfo] = useState<GroupInfo | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [joining, setJoining] = useState(false);
    const [description, setDescription] = useState("");
    const [success, setSuccess] = useState<"joined" | "requested" | null>(null);

    useEffect(() => {
        if (!shortId) return;
        const loadGroupInfo = async () => {
            setLoading(true);
            try {
                const res = await conversationService.getGroupByInviteLink(shortId);
                setGroupInfo(res.data || res);
            } catch (err: any) {
                setError(err?.response?.data?.message || "Không tìm thấy nhóm");
            } finally {
                setLoading(false);
            }
        };
        loadGroupInfo();
    }, [shortId]);


    const handleJoin = async () => {
        if (!groupInfo) return;
        setJoining(true);
        try {
            const res = await conversationService.joinGroupByInviteLink(shortId, description || undefined);
            const data = res.data || res;
            if (data.requireApproval) {
                setSuccess("requested");
                toast.success("Đã gửi yêu cầu tham gia nhóm");
            } else {
                setSuccess("joined");
                toast.success("Đã tham gia nhóm thành công!");
                setTimeout(() => {
                    router.push(`/chat/${groupInfo._id}`);
                }, 1500);
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Không thể tham gia nhóm");
        } finally {
            setJoining(false);
        }
    };

    if (loading) {
        return (
            <Box sx={{
                display: "flex", justifyContent: "center", alignItems: "center",
                minHeight: "100vh",
                background: "linear-gradient(135deg, #e3f0ff 0%, #f0f2f5 50%, #e8f5e9 100%)",
            }}>
                <CircularProgress sx={{ color: "#0068ff" }} />
            </Box>
        );
    }

    if (error) {
        return (
            <Box sx={{
                display: "flex", justifyContent: "center", alignItems: "center",
                minHeight: "100vh",
                background: "linear-gradient(135deg, #e3f0ff 0%, #f0f2f5 50%, #e8f5e9 100%)",
            }}>
                <Paper sx={{ p: 5, textAlign: "center", borderRadius: 4, maxWidth: 420, boxShadow: "0 8px 32px rgba(0,0,0,0.1)" }}>
                    <Box sx={{ width: 64, height: 64, borderRadius: "50%", bgcolor: "#fef2f2", display: "flex", alignItems: "center", justifyContent: "center", mx: "auto", mb: 2 }}>
                        <GroupsIcon sx={{ fontSize: 32, color: "#e41e3f" }} />
                    </Box>
                    <Typography fontSize={18} fontWeight={700} color="#1a1a1a" sx={{ mb: 1 }}>
                        Không tìm thấy nhóm
                    </Typography>
                    <Typography fontSize={14} color="#65676b" sx={{ mb: 3 }}>
                        {error}
                    </Typography>
                    <Button
                        variant="contained"
                        onClick={() => router.push("/chat")}
                        sx={{ bgcolor: "#0068ff", textTransform: "none", borderRadius: 3, px: 4, py: 1.25, fontWeight: 600, "&:hover": { bgcolor: "#0055d4" } }}
                    >
                        Về trang chủ
                    </Button>
                </Paper>
            </Box>
        );
    }

    if (success === "requested") {
        return (
            <Box sx={{
                display: "flex", justifyContent: "center", alignItems: "center",
                minHeight: "100vh",
                background: "linear-gradient(135deg, #e3f0ff 0%, #f0f2f5 50%, #e8f5e9 100%)",
            }}>
                <Paper sx={{ p: 5, textAlign: "center", borderRadius: 4, maxWidth: 420, boxShadow: "0 8px 32px rgba(0,0,0,0.1)" }}>
                    <Box sx={{ width: 72, height: 72, borderRadius: "50%", bgcolor: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", mx: "auto", mb: 2 }}>
                        <CheckCircleIcon sx={{ fontSize: 40, color: "#22c55e" }} />
                    </Box>
                    <Typography fontSize={20} fontWeight={700} color="#1a1a1a" sx={{ mb: 1 }}>
                        Đã gửi yêu cầu
                    </Typography>
                    <Typography fontSize={14} color="#65676b" sx={{ mb: 3, lineHeight: 1.6 }}>
                        Yêu cầu tham gia nhóm <strong>{groupInfo?.nickname || "nhóm"}</strong> của bạn đang chờ quản trị viên phê duyệt.
                    </Typography>
                    <Button
                        variant="contained"
                        onClick={() => router.push("/chat")}
                        sx={{ bgcolor: "#0068ff", textTransform: "none", borderRadius: 3, px: 4, py: 1.25, fontWeight: 600, "&:hover": { bgcolor: "#0055d4" } }}
                    >
                        Về trang chủ
                    </Button>
                </Paper>
            </Box>
        );
    }

    if (success === "joined") {
        return (
            <Box sx={{
                display: "flex", justifyContent: "center", alignItems: "center",
                minHeight: "100vh",
                background: "linear-gradient(135deg, #e3f0ff 0%, #f0f2f5 50%, #e8f5e9 100%)",
            }}>
                <Paper sx={{ p: 5, textAlign: "center", borderRadius: 4, maxWidth: 420, boxShadow: "0 8px 32px rgba(0,0,0,0.1)" }}>
                    <Box sx={{ width: 72, height: 72, borderRadius: "50%", bgcolor: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", mx: "auto", mb: 2 }}>
                        <CheckCircleIcon sx={{ fontSize: 40, color: "#22c55e" }} />
                    </Box>
                    <Typography fontSize={20} fontWeight={700} color="#1a1a1a" sx={{ mb: 1 }}>
                        Tham gia thành công!
                    </Typography>
                    <Typography fontSize={14} color="#65676b">
                        Đang chuyển hướng đến nhóm...
                    </Typography>
                    <CircularProgress size={20} sx={{ mt: 2, color: "#0068ff" }} />
                </Paper>
            </Box>
        );
    }

    return (
        <Box sx={{
            display: "flex", justifyContent: "center", alignItems: "center",
            minHeight: "100vh",
            background: "linear-gradient(135deg, #e3f0ff 0%, #f0f2f5 50%, #e8f5e9 100%)",
        }}>
            <Paper
                sx={{
                    width: { xs: "90%", sm: 440 },
                    maxWidth: 440,
                    borderRadius: 4,
                    overflow: "hidden",
                    boxShadow: "0 8px 32px rgba(0,0,0,0.12)",
                }}
            >
                {/* Header */}
                <Box
                    sx={{
                        background: "linear-gradient(135deg, #0068ff 0%, #0099ff 50%, #00b4d8 100%)",
                        pt: 5,
                        pb: 4,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 1.5,
                        position: "relative",
                    }}
                >
                    <Box sx={{
                        position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
                        background: "radial-gradient(circle at 30% 20%, rgba(255,255,255,0.15) 0%, transparent 50%)",
                    }} />
                    {groupInfo?.avatar ? (
                        <Avatar src={groupInfo.avatar} sx={{ width: 80, height: 80, border: "4px solid rgba(255,255,255,0.9)", boxShadow: "0 4px 16px rgba(0,0,0,0.2)", zIndex: 1 }} />
                    ) : (
                        <Avatar sx={{ width: 80, height: 80, bgcolor: "rgba(255,255,255,0.2)", border: "4px solid rgba(255,255,255,0.9)", boxShadow: "0 4px 16px rgba(0,0,0,0.2)", zIndex: 1 }}>
                            <GroupsIcon sx={{ fontSize: 40, color: "white" }} />
                        </Avatar>
                    )}
                    <Typography fontSize={22} fontWeight={700} color="white" textAlign="center" sx={{ px: 3, zIndex: 1 }}>
                        {groupInfo?.nickname || "Nhóm chat"}
                    </Typography>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, zIndex: 1 }}>
                        <PeopleIcon sx={{ fontSize: 16, color: "rgba(255,255,255,0.85)" }} />
                        <Typography fontSize={13} color="rgba(255,255,255,0.95)" fontWeight={500}>
                            {groupInfo?.memberCount || 0} thành viên
                        </Typography>
                    </Box>
                    {groupInfo?.requireApproval && (
                        <Chip
                            icon={<LockIcon sx={{ fontSize: 14, color: "rgba(255,255,255,0.9) !important" }} />}
                            label="Yêu cầu phê duyệt"
                            size="small"
                            sx={{
                                bgcolor: "rgba(255,255,255,0.2)",
                                color: "white",
                                fontSize: 11,
                                fontWeight: 500,
                                height: 26,
                                zIndex: 1,
                                "& .MuiChip-icon": { ml: 0.5 },
                            }}
                        />
                    )}
                </Box>

                {/* Members preview */}
                <Box sx={{ px: 3, py: 2.5, display: "flex", justifyContent: "center", bgcolor: "#fafbfc" }}>
                    <AvatarGroup
                        max={5}
                        sx={{
                            "& .MuiAvatar-root": {
                                width: 40, height: 40, fontSize: 13,
                                border: "3px solid white",
                                boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                            },
                        }}
                    >
                        {groupInfo?.members.map((m) => (
                            <Avatar key={m._id} src={m.avatar} alt={`${m.firstName} ${m.lastName}`} />
                        ))}
                    </AvatarGroup>
                </Box>

                {/* Join form */}
                <Box sx={{ px: 3, pb: 3.5 }}>
                    {groupInfo?.requireApproval && (
                        <Box sx={{ mb: 2.5 }}>
                            <Typography fontSize={13} fontWeight={600} color="#374151" sx={{ mb: 1 }}>
                                Giới thiệu bản thân
                            </Typography>
                            <TextField
                                fullWidth
                                multiline
                                minRows={3}
                                maxRows={5}
                                placeholder="Xin chào, mình muốn tham gia nhóm..."
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                sx={{
                                    "& .MuiOutlinedInput-root": {
                                        borderRadius: 3,
                                        fontSize: 14,
                                        bgcolor: "#f9fafb",
                                        "& fieldset": { borderColor: "#e5e7eb" },
                                        "&:hover fieldset": { borderColor: "#9ca3af" },
                                        "&.Mui-focused fieldset": { borderColor: "#0068ff", borderWidth: 2 },
                                    },
                                }}
                            />
                        </Box>
                    )}

                    <Button
                        fullWidth
                        variant="contained"
                        size="large"
                        onClick={handleJoin}
                        disabled={joining}
                        sx={{
                            bgcolor: "#0068ff",
                            fontSize: 15,
                            fontWeight: 600,
                            textTransform: "none",
                            borderRadius: 3,
                            py: 1.5,
                            boxShadow: "0 4px 12px rgba(0, 104, 255, 0.3)",
                            "&:hover": { bgcolor: "#0055d4", boxShadow: "0 6px 16px rgba(0, 104, 255, 0.4)" },
                            "&.Mui-disabled": { bgcolor: "#bcc0c4", boxShadow: "none" },
                        }}
                    >
                        {joining ? (
                            <CircularProgress size={22} sx={{ color: "white" }} />
                        ) : groupInfo?.requireApproval ? (
                            "Gửi yêu cầu tham gia"
                        ) : (
                            "Tham gia nhóm"
                        )}
                    </Button>
                </Box>
            </Paper>
        </Box>
    );
}
