"use client";
import React, { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  IconButton,
  Button,
  TextField,
  Box,
  ToggleButtonGroup,
  ToggleButton,
  CircularProgress,
  Popover,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import data from '@emoji-mart/data';
import Picker from '@emoji-mart/react';
import DeleteIcon from "@mui/icons-material/Delete";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import { ChatTheme } from "@/constants/chatThemes";
import { themeService } from "@/services/theme.service";
import { mediaUploadService } from "@/services/media-upload.service";

interface CustomThemeCreatorProps {
  open: boolean;
  onClose: () => void;
  onThemeCreated: (theme: ChatTheme) => void;
}

export default function CustomThemeCreator({
  open,
  onClose,
  onThemeCreated,
}: CustomThemeCreatorProps) {
  const [name, setName] = useState("Theme của tôi");
  const [icon, setIcon] = useState("🎨");
  const [background, setBackground] = useState("#f0f2f5");
  const [bgType, setBgType] = useState<"color" | "css" | "image">("color");
  const [isUploading, setIsUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  // New state for staging and preview
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [isUploaded, setIsUploaded] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleIconClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };
  const handleEmojiSelect = (emoji: any) => {
    setIcon(emoji.native);
    setAnchorEl(null);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Reset previous state
    if (localPreview) URL.revokeObjectURL(localPreview);
    
    setPendingFile(file);
    setLocalPreview(URL.createObjectURL(file));
    setIsUploaded(false);
    setUploadError(null);
  };


  const handleRemoveFile = () => {
    if (localPreview) URL.revokeObjectURL(localPreview);
    setPendingFile(null);
    setLocalPreview(null);
    setIsUploaded(false);
    setUploadError(null);
    if (bgType === 'image') setBackground("#f0f2f5");
  };

  const handleSave = async () => {
    setLoading(true);
    setUploadError(null);
    
    let finalBackground = background;

    if (pendingFile && !isUploaded) {
      try {
        const result = await mediaUploadService.uploadFile(pendingFile, "background");
        finalBackground = `url('${result.url}')`;
        setBackground(finalBackground);
        setIsUploaded(true);
      } catch (error: any) {
        console.error("Auto-upload error", error);
        setUploadError(error.message || "Không thể tải ảnh lên hệ thống.");
        setLoading(false);
        return;
      }
    }

    try {
      const newTheme = await themeService.createCustomTheme({
        name,
        icon,
        background: finalBackground,
      });
      if (newTheme) {
        onThemeCreated(newTheme);
        onClose();
      } else {
        alert('Không thể tạo chủ đề');
      }
    } catch (err) {
      alert('Có lỗi xảy ra khi lưu chủ đề');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          position: "relative",
          borderBottom: "1px solid #e4e6eb",
        }}
      >
        <Typography fontWeight={600} fontSize={18}>
          Tạo chủ đề tùy chỉnh
        </Typography>
        <IconButton size="small" onClick={onClose} sx={{ position: "absolute", right: 16 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          <TextField
            label="Tên chủ đề"
            value={name}
            onChange={(e) => setName(e.target.value)}
            fullWidth
            size="small"
          />
          <Box sx={{ mb: 1 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Biểu tượng (Emoji)</Typography>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Button
                variant="outlined"
                onClick={handleIconClick}
                sx={{
                  minWidth: 60,
                  height: 60,
                  fontSize: 32,
                  p: 0,
                  borderRadius: 2,
                  borderColor: '#e4e6eb',
                  bgcolor: '#f8f9fa'
                }}
              >
                {icon}
              </Button>
              <Typography variant="body2" color="text.secondary">
                Nhấn vào nút bên cạnh để đổi biểu tượng
              </Typography>
            </Box>
          </Box>
          <Popover
            open={Boolean(anchorEl)}
            anchorEl={anchorEl}
            onClose={() => setAnchorEl(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
          >
            <Picker data={data} onEmojiSelect={handleEmojiSelect} theme="light" />
          </Popover>
          <Typography variant="subtitle2" sx={{ mt: 1 }}>Chế độ tùy chỉnh nền</Typography>
          <ToggleButtonGroup
            value={bgType}
            exclusive
            onChange={(e, val) => val && setBgType(val)}
            size="small"
            fullWidth
            color="primary"
          >
            <ToggleButton value="color">Bảng màu (HEX)</ToggleButton>
            <ToggleButton value="image">Tải ảnh (S3)</ToggleButton>
          </ToggleButtonGroup>

          {bgType === "color" && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, mt: 1 }}>
              <input
                type="color"
                value={background.startsWith("#") ? background.substring(0, 7) : "#f0f2f5"}
                onChange={(e) => setBackground(e.target.value)}
                style={{
                  width: 50,
                  height: 50,
                  padding: 0,
                  border: "1px solid #ccc",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              />
              <Box>
                <Typography variant="body2" fontWeight={500}>Chọn màu chủ đạo</Typography>
              </Box>
            </Box>
          )}


          {bgType === "image" && (
            <Box
              sx={{
                border: "2px dashed",
                borderColor: isUploaded ? "success.light" : "#e4e6eb",
                p: pendingFile ? 2 : 4,
                borderRadius: 3,
                textAlign: "center",
                bgcolor: "#f9fafb",
                transition: "all 0.3s ease",
                "&:hover": {
                  borderColor: "primary.main",
                  bgcolor: "#f0f7ff",
                },
              }}
            >
              {!pendingFile ? (
                <Box component="label" sx={{ cursor: 'pointer', display: 'block' }}>
                  <CloudUploadIcon sx={{ fontSize: 48, color: "text.disabled", mb: 1 }} />
                  <Typography variant="body2" fontWeight={500} gutterBottom>
                    Kéo thả hoặc nhấn để chọn ảnh
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Hỗ trợ JPG, PNG, WEBP (Tối đa 10MB)
                  </Typography>
                  <input type="file" hidden accept="image/*" onChange={handleFileChange} />
                </Box>
              ) : (
                <Box>
                  {/* Preview Image */}
                  <Box
                    sx={{
                      position: "relative",
                      width: "100%",
                      height: 180,
                      borderRadius: 2,
                      overflow: "hidden",
                      mb: 2,
                      boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                    }}
                  >
                    <img
                      src={localPreview || ""}
                      alt="Preview"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <Box
                      sx={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        bgcolor: "rgba(0,0,0,0.3)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: 0,
                        transition: "opacity 0.2s",
                        "&:hover": { opacity: 1 },
                      }}
                    >
                      <IconButton
                        onClick={handleRemoveFile}
                        sx={{ bgcolor: "white", "&:hover": { bgcolor: "#fee2e2", color: "error.main" } }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Box>
                  </Box>

                  {/* Status & Actions */}
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <Typography variant="body2" noWrap sx={{ maxWidth: 200, fontWeight: 500 }}>
                        {pendingFile.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {(pendingFile.size / 1024).toFixed(1)} KB
                      </Typography>
                    </Box>

                    {uploadError && (
                      <Box sx={{ display: "flex", alignItems: "center", color: "error.main", gap: 0.5, bgcolor: "#fef2f2", p: 1, borderRadius: 1 }}>
                        <ErrorIcon fontSize="small" />
                        <Typography variant="caption">{uploadError}</Typography>
                      </Box>
                    )}
                    
                    <Button
                      variant="text"
                      size="small"
                      color="inherit"
                      onClick={handleRemoveFile}
                      startIcon={<DeleteIcon />}
                    >
                      Chọn ảnh khác
                    </Button>
                  </Box>
                </Box>
              )}
            </Box>
          )}

          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            Bằng việc nhấn lưu, chủ đề sẽ được hệ thống mã hóa và lưu trữ lên bộ nhớ S3.
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions sx={{ borderTop: "1px solid #e4e6eb", p: 2 }}>
        <Button onClick={onClose} variant="outlined" color="inherit">
          Hủy
        </Button>
        <Button 
          onClick={handleSave} 
          variant="contained" 
          disabled={loading || !name || (!background && !pendingFile)}
        >
          {loading ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CircularProgress size={16} color="inherit" />
              <span>{pendingFile && !isUploaded ? 'Đang tải ảnh...' : 'Đang lưu...'}</span>
            </Box>
          ) : 'Lưu Chủ Đề'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
