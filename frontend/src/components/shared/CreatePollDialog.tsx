"use client";
import React, { useState } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    Typography,
    IconButton,
    Box,
    TextField,
    Button,
    Switch,
    FormControlLabel,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import PollIcon from "@mui/icons-material/Poll";
import { useSocket } from "@/contexts/SocketContext";
import { toast } from "sonner";

interface CreatePollDialogProps {
    open: boolean;
    onClose: () => void;
    conversationId: string;
}

export default function CreatePollDialog({
    open,
    onClose,
    conversationId,
}: CreatePollDialogProps) {
    const { socketChat } = useSocket();
    const [question, setQuestion] = useState("");
    const [options, setOptions] = useState(["", ""]);
    const [allowMultiple, setAllowMultiple] = useState(false);
    const [isCreating, setIsCreating] = useState(false);

    const handleClose = () => {
        setQuestion("");
        setOptions(["", ""]);
        setAllowMultiple(false);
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

        setIsCreating(true);
        try {
            const result = await new Promise<{ success: boolean; error?: string }>(
                (resolve) => {
                    socketChat.emit(
                        "poll:create",
                        {
                            conversationId,
                            question: trimmedQuestion,
                            options: trimmedOptions,
                            allowMultiple,
                        },
                        (response: { success: boolean; error?: string }) =>
                            resolve(response)
                    );
                }
            );

            if (result.success) {
                toast.success("Đã tạo bình chọn");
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
        <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
            <DialogTitle
                sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    pb: 1,
                    borderBottom: "1px solid #e4e6eb",
                }}
            >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <PollIcon sx={{ color: "#0068ff" }} />
                    <Typography fontWeight={600} fontSize={18}>
                        Tạo bình chọn
                    </Typography>
                </Box>
                <IconButton size="small" onClick={handleClose}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>
            <DialogContent sx={{ pt: 2.5 }}>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
                    <TextField
                        fullWidth
                        label="Câu hỏi bình chọn"
                        placeholder="Nhập câu hỏi..."
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        multiline
                        maxRows={3}
                        autoFocus
                    />

                    <Box>
                        <Typography fontSize={14} fontWeight={600} color="#081c36" sx={{ mb: 1.5 }}>
                            Các lựa chọn
                        </Typography>
                        {options.map((option, index) => (
                            <Box
                                key={index}
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 1,
                                    mb: 1.5,
                                }}
                            >
                                <Box
                                    sx={{
                                        width: 24,
                                        height: 24,
                                        borderRadius: "50%",
                                        border: "2px solid #d1d5db",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        flexShrink: 0,
                                    }}
                                >
                                    <Typography fontSize={12} color="#65676b">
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
                                        },
                                    }}
                                />
                                {options.length > 2 && (
                                    <IconButton
                                        size="small"
                                        onClick={() => handleRemoveOption(index)}
                                        sx={{ color: "#ef4444" }}
                                    >
                                        <DeleteOutlineIcon sx={{ fontSize: 20 }} />
                                    </IconButton>
                                )}
                            </Box>
                        ))}

                        {options.length < 10 && (
                            <Button
                                startIcon={<AddIcon />}
                                onClick={handleAddOption}
                                sx={{
                                    textTransform: "none",
                                    color: "#0068ff",
                                    fontWeight: 500,
                                    fontSize: 14,
                                    mt: 0.5,
                                }}
                            >
                                Thêm lựa chọn
                            </Button>
                        )}
                    </Box>

                    <FormControlLabel
                        control={
                            <Switch
                                checked={allowMultiple}
                                onChange={(e) => setAllowMultiple(e.target.checked)}
                                color="primary"
                            />
                        }
                        label={
                            <Typography fontSize={14} color="#081c36">
                                Cho phép chọn nhiều đáp án
                            </Typography>
                        }
                    />

                    <Box
                        sx={{
                            display: "flex",
                            justifyContent: "flex-end",
                            gap: 1,
                            pt: 1,
                            borderTop: "1px solid #e4e6eb",
                        }}
                    >
                        <Button
                            onClick={handleClose}
                            sx={{ color: "#65676b", textTransform: "none", fontWeight: 600 }}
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
                                "&:disabled": { bgcolor: "#e4e6eb", color: "#bcc0c4" },
                                textTransform: "none",
                                fontWeight: 600,
                                borderRadius: 2,
                                px: 3,
                            }}
                        >
                            {isCreating ? "Đang tạo..." : "Tạo bình chọn"}
                        </Button>
                    </Box>
                </Box>
            </DialogContent>
        </Dialog>
    );
}
