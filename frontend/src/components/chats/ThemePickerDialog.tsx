"use client";
import React, { useState } from "react";
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  IconButton,
  Button,
  Paper,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CheckIcon from "@mui/icons-material/Check";
import AddIcon from "@mui/icons-material/Add";
import { CHAT_THEMES, ChatTheme, getThemeById } from "@/constants/chatThemes";
import { themeService } from "@/services/theme.service";
import CustomThemeCreator from "./CustomThemeCreator";

interface ThemePickerDialogProps {
  open: boolean;
  onClose: () => void;
  currentThemeId: string;
  onSelectTheme: (themeId: string) => void;
}

export default function ThemePickerDialog({
  open,
  onClose,
  currentThemeId,
  onSelectTheme,
}: ThemePickerDialogProps) {
  const [selectedThemeId, setSelectedThemeId] = useState(currentThemeId);
  const [themes, setThemes] = useState<ChatTheme[]>(CHAT_THEMES);
  const [creatorOpen, setCreatorOpen] = useState(false);

  React.useEffect(() => {
    if (open) {
      themeService.getAllAvailableThemes().then(fetchedThemes => {
        if (fetchedThemes && fetchedThemes.length > 0) {
          // Combine hardcoded themes with db themes
          // Avoid duplicates by preserving db themes priority if needed, or simply append them
          const combined = [...CHAT_THEMES, ...fetchedThemes];
          // Remove potential duplicates by ID if backend happened to mirror hardcoded IDs (unlikely, but safe)
          const uniqueThemes = Array.from(new Map(combined.map(item => [item.id, item])).values());
          setThemes(uniqueThemes);
        } else {
          setThemes(CHAT_THEMES);
        }
      });
    }
  }, [open]);

  const handleSelect = () => {
    onSelectTheme(selectedThemeId);
    onClose();
  };

  const selectedTheme = themes.find((t) => t.id === selectedThemeId) || CHAT_THEMES[0];

  // Sample chat messages for preview
  const previewMessages = [
    { isOwn: false, content: "Có rất nhiều chủ đề để bạn lựa chọn và những chủ đề này đến khác nhau đổi chuột." },
    { isOwn: true, content: "Tin nhắn mà bạn gửi cho người khác sẽ có màu này." },
    { isOwn: false, content: "Tin nhắn của bạn bè sẽ tương tự như thế này." },
    { isOwn: true, content: "Nhấp vào Chọn để chọn chủ đề này." },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 3,
          maxWidth: 680,
          overflow: "hidden",
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          position: "relative",
          borderBottom: "1px solid #e4e6eb",
          py: 2,
        }}
      >
        <Typography fontWeight={600} fontSize={18}>
          Xem trước và chọn chủ đề
        </Typography>
        <IconButton
          size="small"
          onClick={onClose}
          sx={{ position: "absolute", right: 16 }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ display: "flex", p: 0, height: 400 }}>
        {/* Theme List - Left Side */}
        <Box
          sx={{
            width: 260,
            borderRight: "1px solid #e4e6eb",
            overflow: "auto",
            py: 1,
          }}
        >
          {/* Create Custom Theme Button */}
          <Box
            onClick={() => setCreatorOpen(true)}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              px: 2,
              py: 1.5,
              cursor: "pointer",
              "&:hover": {
                bgcolor: "#f0f2f5",
              },
            }}
          >
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background: "#f0f2f5",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 20,
                border: "1px dashed #ccc",
              }}
            >
              <AddIcon color="action" />
            </Box>
            <Typography fontSize={14} fontWeight={500} color="#1877f2">
              Tạo chủ đề tùy chỉnh
            </Typography>
          </Box>

          {themes.map((theme) => (
            <Box
              key={theme.id}
              onClick={() => setSelectedThemeId(theme.id)}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                px: 2,
                py: 1.5,
                cursor: "pointer",
                bgcolor: selectedThemeId === theme.id ? "#e7f3ff" : "transparent",
                "&:hover": {
                  bgcolor: selectedThemeId === theme.id ? "#e7f3ff" : "#f0f2f5",
                },
                position: "relative",
              }}
            >
              {/* Theme Icon */}
              <Box
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: "50%",
                  background: theme.background,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 20,
                  border: "1px solid #e4e6eb",
                }}
              >
                {theme.icon}
              </Box>

              {/* Theme Name */}
              <Box sx={{ flex: 1 }}>
                <Typography fontSize={14} fontWeight={500} color="#050505">
                  {theme.name}
                </Typography>
              </Box>

              {/* Checkmark for selected theme */}
              {selectedThemeId === theme.id && (
                <CheckIcon sx={{ color: "#1877f2", fontSize: 20 }} />
              )}
            </Box>
          ))}
        </Box>

        {/* Preview - Right Side */}
        <Box
          sx={{
            flex: 1,
            background: selectedTheme.background,
            display: "flex",
            flexDirection: "column",
            p: 2,
            overflow: "auto",
          }}
        >
          {previewMessages.map((msg, index) => (
            <Box
              key={index}
              sx={{
                display: "flex",
                justifyContent: msg.isOwn ? "flex-end" : "flex-start",
                mb: 1,
              }}
            >
              <Paper
                elevation={0}
                sx={{
                  p: 1.5,
                  maxWidth: "70%",
                  borderRadius: 4,
                  bgcolor: msg.isOwn
                    ? '#dbf0ff'
                    : '#ffffff',
                  color: "#081c36",
                }}
              >
                <Typography fontSize={14}>{msg.content}</Typography>
              </Paper>
            </Box>
          ))}
        </Box>
      </DialogContent>

      <DialogActions sx={{ borderTop: "1px solid #e4e6eb", p: 2 }}>
        <Button
          onClick={onClose}
          variant="outlined"
          sx={{
            borderRadius: 2,
            textTransform: "none",
            color: "#050505",
            borderColor: "#ccc",
            "&:hover": {
              borderColor: "#999",
              bgcolor: "#f0f2f5",
            },
          }}
        >
          Hủy
        </Button>
        <Button
          onClick={handleSelect}
          variant="contained"
          sx={{
            borderRadius: 2,
            textTransform: "none",
            bgcolor: "#1877f2",
            "&:hover": {
              bgcolor: "#1565c0",
            },
          }}
        >
          Chọn
        </Button>
      </DialogActions>

      {/* Custom Theme Creator */}
      <CustomThemeCreator
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onThemeCreated={(newTheme) => {
          setThemes([newTheme, ...themes]);
          setSelectedThemeId(newTheme.id);
        }}
      />
    </Dialog>
  );
}
