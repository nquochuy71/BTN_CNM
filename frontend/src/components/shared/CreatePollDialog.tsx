"use client";
import React, { useState } from "react";
import {
    Dialog,
    Box,
    TextField,
    Button,
    Switch,
    FormControlLabel,
    Typography,
    IconButton,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import PollIcon from "@mui/icons-material/Poll";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import { useSocket } from "@/contexts/SocketContext";
import { toast } from "sonner";
import { MessageResponse } from "@/types/chat";

interface CreatePollDialogProps {
    open: boolean;
    onClose: () => void;
    conversationId: string;
    onCreated?: (message: MessageResponse) => void;
}

export default function CreatePollDialog({
    open,
    onClose,
    conversationId,
    onCreated,
}: CreatePollDialogProps) {
    const { socketChat } = useSocket();
    const [question, setQuestion] = useState("");
    const [options, setOptions] = useState(["", ""]);
    const [allowMultiple, setAllowMultiple] = useState(false);
    const [hasDeadline, setHasDeadline] = useState(false);
    const [deadlineDate, setDeadlineDate] = useState("");
    const [deadlineTime, setDeadlineTime] = useState("");
    const [isCreating, setIsCreating] = useState(false);

    const handleClose = () => {
        setQuestion("");
        setOptions(["", ""]);
        setAllowMultiple(false);
        setHasDeadline(false);
        setDeadlineDate("");
        setDeadlineTime("");
        onClose();
    };

    const handleAddOption = () => {
        if (options.length < 10) {
            setOptions([...options, ""]);
        }
    };

    const handleRemoveOption = (index: number) => {
        if (options.length > 2) {
            setOptions(options.filter((_, i) => i !== index));
        }
    };

    const handleOptionChange = (index: number, value: string) => {
        const newOptions = [...options];
        newOptions[index] = value;
        setOptions(newOptions);
    };

    const handleCreate = async () => {
        const trimmedQuestion = question.trim();
        const trimmedOptions = options.map((o) => o.trim()).filter((o) => o);

        if (!trimmedQuestion) {
            toast.error("Vui lòng nhập câu hỏi");
            return;
        }
        if (trimmedOptions.length < 2) {
            toast.error("Cần ít nhất 2 lựa chọn");
            return;
        }
        if (!socketChat) {
            toast.error("Kết nối không ổn định");
            return;
        }

        let closedAt: string | undefined;
        if (hasDeadline && deadlineDate && deadlineTime) {
            const deadline = new Date(`${deadlineDate}T${deadlineTime}`);
            if (deadline <= new Date()) {
                toast.error("Thời gian đóng phải sau thời điểm hiện tại");
                return;
            }
            closedAt = deadline.toISOString();
        }

        setIsCreating(true);
        try {
            const result = await new Promise<{ success: boolean; error?: string; message?: MessageResponse }>(
                (resolve) => {
                    socketChat.emit(
                        "poll:create",
                        {
                            conversationId,
                            question: trimmedQuestion,
                            options: trimmedOptions,
                            allowMultiple,
                            closedAt,
                        },
                        (response: { success: boolean; error?: string; message?: MessageResponse }) =>
                            resolve(response)
                    );
                }
            );

            if (result.success) {
                toast.success("Đã tạo bình chọn");
                if (result.message && onCreated) {
                    onCreated(result.message);
                }
                handleClose();
            } else {
                toast.error(result.error || "Không thể tạo bình chọn");
            }
        } catch {
            toast.error("Không thể tạo bình chọn");
        } finally {
            setIsCreating(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            maxWidth="sm"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: 3,
                    overflow: "hidden",
                    maxWidth: 440,
                },
            }}
        >
            {/* Header */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    px: 2.5,
                    py: 1.75,
                    borderBottom: "1px solid #e4e6eb",
                    bgcolor: "#fff",
                }}
            >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <PollIcon sx={{ color: "#0068ff", fontSize: 22 }} />
                    <Typography fontWeight={700} fontSize={17} color="#081c36">
                        Tạo bình chọn
                    </Typography>
                </Box>
                <IconButton size="small" onClick={handleClose} sx={{ color: "#65676b" }}>
                    <CloseIcon fontSize="small" />
                </IconButton>
            </Box>

            {/* Content */}
            <Box sx={{ px: 2.5, py: 2.5, display: "flex", flexDirection: "column", gap: 2 }}>
                {/* Question */}
                <TextField
                    fullWidth
                    placeholder="Câu hỏi bình chọn"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    multiline
                    maxRows={3}
                    autoFocus
                    variant="outlined"
                    sx={{
                        "& .MuiOutlinedInput-root": {
                            borderRadius: 2,
                            fontSize: 14,
                            bgcolor: "#f0f2f5",
                            "& fieldset": { borderColor: "transparent" },
                            "&:hover fieldset": { borderColor: "#d1d5db" },
                            "&.Mui-focused fieldset": { borderColor: "#0068ff" },
                        },
                    }}
                />

                {/* Options */}
                <Box>
                    <Typography fontSize={13} fontWeight={600} color="#081c36" sx={{ mb: 1.5 }}>
                        Các lựa chọn
                    </Typography>
                    {options.map((option, index) => (
                        <Box
                            key={index}
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                                mb: 1.25,
                            }}
                        >
                            <Box
                                sx={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: "50%",
                                    border: "2px solid #d1d5db",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    flexShrink: 0,
                                }}
                            >
                                <Typography fontSize={11} color="#65676b" fontWeight={600}>
                                    {index + 1}
                                </Typography>
                            </Box>
                            <TextField
                                fullWidth
                                size="small"
                                placeholder={`Lựa chọn ${index + 1}`}
                                value={option}
                                onChange={(e) => handleOptionChange(index, e.target.value)}
                                sx={{
                                    "& .MuiOutlinedInput-root": {
                                        borderRadius: 2,
                                        fontSize: 14,
                                        bgcolor: "#f0f2f5",
                                        "& fieldset": { borderColor: "transparent" },
                                        "&:hover fieldset": { borderColor: "#d1d5db" },
                                        "&.Mui-focused fieldset": { borderColor: "#0068ff" },
                                    },
                                }}
                            />
                            {options.length > 2 && (
                                <IconButton
                                    size="small"
                                    onClick={() => handleRemoveOption(index)}
                                    sx={{
                                        color: "#9ca3af",
                                        "&:hover": { color: "#ef4444", bgcolor: "#fef2f2" },
                                    }}
                                >
                                    <DeleteOutlineIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                            )}
                        </Box>
                    ))}

                    {options.length < 10 && (
                        <Button
                            startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                            onClick={handleAddOption}
                            sx={{
                                textTransform: "none",
                                color: "#0068ff",
                                fontWeight: 500,
                                fontSize: 13,
                                mt: 0.5,
                                px: 1,
                                borderRadius: 2,
                                "&:hover": { bgcolor: "#e7f3ff" },
                            }}
                        >
                            Thêm lựa chọn
                        </Button>
                    )}
                </Box>

                {/* Settings */}
                <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
                    <FormControlLabel
                        control={
                            <Switch
                                checked={allowMultiple}
                                onChange={(e) => setAllowMultiple(e.target.checked)}
                                size="small"
                                sx={{
                                    "& .MuiSwitch-switchBase.Mui-checked": { color: "#0068ff" },
                                    "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": { bgcolor: "#0068ff" },
                                }}
                            />
                        }
                        label={
                            <Typography fontSize={13} color="#081c36">
                                Cho phép chọn nhiều đáp án
                            </Typography>
                        }
                        sx={{ ml: 0 }}
                    />

                    <FormControlLabel
                        control={
                            <Switch
                                checked={hasDeadline}
                                onChange={(e) => setHasDeadline(e.target.checked)}
                                size="small"
                                sx={{
                                    "& .MuiSwitch-switchBase.Mui-checked": { color: "#0068ff" },
                                    "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": { bgcolor: "#0068ff" },
                                }}
                            />
                        }
                        label={
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                <AccessTimeIcon sx={{ fontSize: 16, color: "#65676b" }} />
                                <Typography fontSize={13} color="#081c36">
                                    Thời gian đóng bình chọn
                                </Typography>
                            </Box>
                        }
                        sx={{ ml: 0 }}
                    />

                    {hasDeadline && (
                        <Box sx={{ display: "flex", gap: 1, pl: 5, mt: 0.5 }}>
                            <TextField
                                type="date"
                                size="small"
                                value={deadlineDate}
                                onChange={(e) => setDeadlineDate(e.target.value)}
                                sx={{
                                    flex: 1,
                                    "& .MuiOutlinedInput-root": {
                                        borderRadius: 2,
                                        fontSize: 13,
                                        "& fieldset": { borderColor: "#d1d5db" },
                                    },
                                }}
                                inputProps={{
                                    min: new Date().toISOString().split("T")[0],
                                }}
                            />
                            <TextField
                                type="time"
                                size="small"
                                value={deadlineTime}
                                onChange={(e) => setDeadlineTime(e.target.value)}
                                sx={{
                                    width: 120,
                                    "& .MuiOutlinedInput-root": {
                                        borderRadius: 2,
                                        fontSize: 13,
                                        "& fieldset": { borderColor: "#d1d5db" },
                                    },
                                }}
                            />
                        </Box>
                    )}
                </Box>
            </Box>

            {/* Footer */}
            <Box
                sx={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: 1,
                    px: 2.5,
                    py: 1.75,
                    borderTop: "1px solid #e4e6eb",
                    bgcolor: "#fafbfc",
                }}
            >
                <Button
                    onClick={handleClose}
                    sx={{
                        color: "#65676b",
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: 13,
                        borderRadius: 2,
                        px: 2.5,
                        "&:hover": { bgcolor: "#f0f2f5" },
                    }}
                >
                    Hủy
                </Button>
                <Button
                    variant="contained"
                    disabled={
                        !question.trim() ||
                        options.filter((o) => o.trim()).length < 2 ||
                        isCreating
                    }
                    onClick={handleCreate}
                    sx={{
                        bgcolor: "#0068ff",
                        "&:hover": { bgcolor: "#0052cc" },
                        "&.Mui-disabled": { bgcolor: "#e4e6eb", color: "#bcc0c4" },
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: 13,
                        borderRadius: 2,
                        px: 3,
                        boxShadow: "none",
                    }}
                >
                    {isCreating ? "Đang tạo..." : "Tạo bình chọn"}
                </Button>
            </Box>
        </Dialog>
    );
}
