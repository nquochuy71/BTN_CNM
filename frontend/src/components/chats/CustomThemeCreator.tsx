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
  Slider,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import data from '@emoji-mart/data';
import Picker from '@emoji-mart/react';
import DeleteIcon from "@mui/icons-material/Delete";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import GradientIcon from "@mui/icons-material/Gradient";
import PaletteIcon from "@mui/icons-material/Palette";
import ImageIcon from "@mui/icons-material/Image";
import { ChatTheme } from "@/constants/chatThemes";
import { themeService } from "@/services/theme.service";
import { mediaUploadService } from "@/services/media-upload.service";

interface CustomThemeCreatorProps {
  open: boolean;
  onClose: () => void;
  onThemeCreated: (theme: ChatTheme) => void;
}

const GRADIENT_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const ANGLE_LABELS: Record<number, string> = {
  0: '↑', 45: '↗', 90: '→', 135: '↘', 180: '↓', 225: '↙', 270: '←', 315: '↖',
};

const buildGradient = (angle: number, c1: string, c2: string, stop: number) =>
  `linear-gradient(${angle}deg, ${c1}, ${stop}%, ${c2})`;

export default function CustomThemeCreator({
  open,
  onClose,
  onThemeCreated,
}: CustomThemeCreatorProps) {
  const [name, setName] = useState("Theme của tôi");
  const [icon, setIcon] = useState("🎨");
  const [background, setBackground] = useState("#f0f2f5");
  const [bgType, setBgType] = useState<"color" | "gradient" | "image">("color");
  const [isUploading, setIsUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  // Gradient state
  const [gradientColor1, setGradientColor1] = useState("#667eea");
  const [gradientColor2, setGradientColor2] = useState("#764ba2");
  const [gradientAngle, setGradientAngle] = useState(135);
  const [gradientStop, setGradientStop] = useState(50);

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

    // Build gradient string if gradient mode
    if (bgType === 'gradient') {
      finalBackground = buildGradient(gradientAngle, gradientColor1, gradientColor2, gradientStop);
    }

    if (bgType === 'image' && pendingFile && !isUploaded) {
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
            <ToggleButton value="color"><PaletteIcon sx={{ mr: 0.5, fontSize: 18 }} />Đơn sắc</ToggleButton>
            <ToggleButton value="gradient"><GradientIcon sx={{ mr: 0.5, fontSize: 18 }} />Chuyển sắc</ToggleButton>
            <ToggleButton value="image"><ImageIcon sx={{ mr: 0.5, fontSize: 18 }} />Hình ảnh</ToggleButton>
          </ToggleButtonGroup>

          {/* === CHẾ ĐỘ ĐƠN SẮC === */}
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

          {/* === CHẾ ĐỘ CHUYỂN SẮC (GRADIENT) === */}
          {bgType === "gradient" && (
            <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* 2 Color pickers */}
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>Màu bắt đầu</Typography>
                  <input
                    type="color"
                    value={gradientColor1}
                    onChange={(e) => setGradientColor1(e.target.value)}
                    style={{ width: '100%', height: 40, border: '1px solid #ccc', borderRadius: 6, cursor: 'pointer', padding: 0 }}
                  />
                </Box>
                <Typography sx={{ mt: 2 }} color="text.disabled">→</Typography>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>Màu kết thúc</Typography>
                  <input
                    type="color"
                    value={gradientColor2}
                    onChange={(e) => setGradientColor2(e.target.value)}
                    style={{ width: '100%', height: 40, border: '1px solid #ccc', borderRadius: 6, cursor: 'pointer', padding: 0 }}
                  />
                </Box>
              </Box>

              {/* Tỉ lệ màu */}
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Tỉ lệ màu: {gradientStop}% — {100 - gradientStop}%
                </Typography>
                <Slider
                  value={gradientStop}
                  onChange={(_, val) => setGradientStop(val as number)}
                  min={10}
                  max={90}
                  valueLabelDisplay="auto"
                  valueLabelFormat={(v) => `${v}%`}
                  sx={{ mt: 0.5 }}
                />
              </Box>

              {/* Hướng đổ màu */}
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>Hướng đổ màu</Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  {GRADIENT_ANGLES.map((angle) => (
                    <Box
                      key={angle}
                      onClick={() => setGradientAngle(angle)}
                      sx={{
                        width: 44,
                        height: 44,
                        borderRadius: '10px',
                        background: buildGradient(angle, gradientColor1, gradientColor2, gradientStop),
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 16,
                        color: '#fff',
                        textShadow: '0 1px 3px rgba(0,0,0,0.4)',
                        border: gradientAngle === angle ? '3px solid #1877f2' : '2px solid #E2E8F0',
                        transition: 'all 0.15s ease',
                        transform: gradientAngle === angle ? 'scale(1.1)' : 'scale(1)',
                        boxShadow: gradientAngle === angle ? '0 0 0 3px rgba(24,119,242,0.2)' : 'none',
                        '&:hover': { transform: 'scale(1.08)' },
                      }}
                    >
                      {ANGLE_LABELS[angle]}
                    </Box>
                  ))}
                </Box>
              </Box>

              {/* Preview */}
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>Xem trước</Typography>
                <Box sx={{
                  width: '100%',
                  height: 70,
                  borderRadius: '12px',
                  background: buildGradient(gradientAngle, gradientColor1, gradientColor2, gradientStop),
                  boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                  border: '1px solid #E2E8F0',
                  transition: 'background 0.3s ease',
                }} />
                <Typography variant="caption" color="text.disabled" sx={{ mt: 0.5, display: 'block', fontSize: 11 }}>
                  {buildGradient(gradientAngle, gradientColor1, gradientColor2, gradientStop)}
                </Typography>
              </Box>
            </Box>
          )}

          {/* === CHẾ ĐỘ HÌNH ẢNH === */}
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
          disabled={loading || !name || (bgType === 'image' && !background && !pendingFile)}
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
