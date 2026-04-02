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
} from "@mui/material";
import PeopleIcon from "@mui/icons-material/People";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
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

export default function JoinGroupPage() {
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
        loadGroupInfo();
    }, [shortId]);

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
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", bgcolor: "#f0f2f5" }}>
                <CircularProgress />
            </Box>
        );
    }

    if (error) {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", bgcolor: "#f0f2f5" }}>
                <Paper sx={{ p: 4, textAlign: "center", borderRadius: 3, maxWidth: 400 }}>
                    <Typography fontSize={18} fontWeight={600} color="error" sx={{ mb: 2 }}>
                        {error}
                    </Typography>
                    <Button variant="contained" onClick={() => router.push("/chat")} sx={{ bgcolor: "#0068ff", textTransform: "none" }}>
                        Về trang chủ
                    </Button>
                </Paper>
            </Box>
        );
    }

    if (success === "requested") {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", bgcolor: "#f0f2f5" }}>
                <Paper sx={{ p: 4, textAlign: "center", borderRadius: 3, maxWidth: 400 }}>
                    <CheckCircleIcon sx={{ fontSize: 56, color: "#4caf50", mb: 2 }} />
                    <Typography fontSize={18} fontWeight={600} color="#050505" sx={{ mb: 1 }}>
                        Đã gửi yêu cầu
                    </Typography>
                    <Typography fontSize={14} color="#65676b" sx={{ mb: 3 }}>
                        Yêu cầu tham gia nhóm của bạn đang chờ quản trị viên phê duyệt.
                    </Typography>
                    <Button variant="contained" onClick={() => router.push("/chat")} sx={{ bgcolor: "#0068ff", textTransform: "none", borderRadius: 2 }}>
                        Về trang chủ
                    </Button>
                </Paper>
            </Box>
        );
    }

    if (success === "joined") {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", bgcolor: "#f0f2f5" }}>
                <Paper sx={{ p: 4, textAlign: "center", borderRadius: 3, maxWidth: 400 }}>
                    <CheckCircleIcon sx={{ fontSize: 56, color: "#4caf50", mb: 2 }} />
                    <Typography fontSize={18} fontWeight={600} color="#050505" sx={{ mb: 1 }}>
                        Tham gia thành công!
                    </Typography>
                    <Typography fontSize={14} color="#65676b">
                        Đang chuyển hướng đến nhóm...
                    </Typography>
                </Paper>
            </Box>
        );
    }

    return (
        <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", bgcolor: "#f0f2f5" }}>
            <Paper
                sx={{
                    width: 400,
                    borderRadius: 3,
                    overflow: "hidden",
                    boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
                }}
            >
                {/* Header — gradient blue */}
                <Box
                    sx={{
                        background: "linear-gradient(135deg, #0068ff 0%, #0099ff 100%)",
                        py: 4,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 1.5,
                    }}
                >
                    {groupInfo?.avatar ? (
                        <Avatar src={groupInfo.avatar} sx={{ width: 72, height: 72, border: "3px solid white" }} />
                    ) : (
                        <Avatar sx={{ width: 72, height: 72, bgcolor: "rgba(255,255,255,0.2)", border: "3px solid white" }}>
                            <PeopleIcon sx={{ fontSize: 36, color: "white" }} />
                        </Avatar>
                    )}
                    <Typography fontSize={20} fontWeight={700} color="white">
                        {groupInfo?.nickname || "Nhóm chat"}
                    </Typography>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                        <PeopleIcon sx={{ fontSize: 16, color: "rgba(255,255,255,0.8)" }} />
                        <Typography fontSize={13} color="rgba(255,255,255,0.9)">
                            {groupInfo?.memberCount || 0} thành viên
                        </Typography>
                    </Box>
                </Box>

                {/* Members preview */}
                <Box sx={{ px: 3, py: 2, display: "flex", justifyContent: "center" }}>
                    <AvatarGroup max={5} sx={{ "& .MuiAvatar-root": { width: 36, height: 36, fontSize: 13, border: "2px solid white" } }}>
                        {groupInfo?.members.map((m) => (
                            <Avatar key={m._id} src={m.avatar} alt={`${m.firstName} ${m.lastName}`} />
                        ))}
                    </AvatarGroup>
                </Box>

                {/* Join form */}
                <Box sx={{ px: 3, pb: 3 }}>
                    {groupInfo?.requireApproval && (
                        <>
                            <Typography fontSize={13} color="#65676b" sx={{ mb: 1 }}>
                                Nhóm này yêu cầu phê duyệt. Hãy giới thiệu bản thân:
                            </Typography>
                            <TextField
                                fullWidth
                                multiline
                                minRows={2}
                                maxRows={4}
                                placeholder="Xin chào, mình muốn tham gia nhóm..."
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                sx={{
                                    mb: 2,
                                    "& .MuiOutlinedInput-root": {
                                        borderRadius: 2,
                                        fontSize: 14,
                                        "& fieldset": { borderColor: "#d1d5db" },
                                        "&.Mui-focused fieldset": { borderColor: "#0068ff" },
                                    },
                                }}
                            />
                        </>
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
                            borderRadius: 2,
                            py: 1.25,
                            "&:hover": { bgcolor: "#0055d4" },
                            "&.Mui-disabled": { bgcolor: "#bcc0c4" },
                        }}
                    >
                        {joining ? (
                            <CircularProgress size={20} sx={{ color: "white" }} />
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
