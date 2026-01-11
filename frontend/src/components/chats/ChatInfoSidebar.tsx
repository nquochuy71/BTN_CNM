"use client";
import React, { useState } from "react";
import {
  Box,
  Avatar,
  Typography,
  IconButton,
  Collapse,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Dialog,
  DialogTitle,
  DialogContent,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import TuneIcon from "@mui/icons-material/Tune";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import SecurityIcon from "@mui/icons-material/Security";
import PaletteIcon from "@mui/icons-material/Palette";
import EmojiEmotionsIcon from "@mui/icons-material/EmojiEmotions";
import EditIcon from "@mui/icons-material/Edit";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";

interface SelectedConversation {
  _id: string;
  fullName: string;
  avatar: string;
  status: "online" | "offline";
  otherId: string;
  lastActive?: string;
  quickReaction?: string;
}

interface ChatInfoSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: SelectedConversation;
  currentQuickReaction: string;
  onQuickReactionChange: (emoji: string) => void;
}

// Popular emojis similar to Messenger
const EMOJI_GRID = [
  ["😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂"],
  ["🙂", "🙃", "😉", "😊", "😇", "🥰", "😍", "🤩"],
  ["😘", "😗", "☺️", "😚", "😙", "🥲", "😋", "😛"],
  ["😜", "🤪", "😝", "🤑", "🤗", "🤭", "🤫", "🤔"],
  ["🤐", "🤨", "😐", "😑", "😶", "😏", "😒", "🙄"],
  ["😬", "🤥", "😌", "😔", "😪", "🤤", "😴", "😷"],
  ["👍", "👎", "👊", "✊", "🤛", "🤜", "🤞", "✌️"],
  ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍"],
];

export default function ChatInfoSidebar({
  isOpen,
  onClose,
  conversation,
  currentQuickReaction,
  onQuickReactionChange,
}: ChatInfoSidebarProps) {
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);

  const handleEmojiSelect = (emoji: string) => {
    onQuickReactionChange(emoji);
    setEmojiPickerOpen(false);
  };

  if (!isOpen) return null;

  return (
    <>
      <Box
        sx={{
          width: 320,
          height: "100vh",
          bgcolor: "white",
          borderLeft: "1px solid #e4e6eb",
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
            justifyContent: "center",
            p: 2,
            borderBottom: "1px solid #e4e6eb",
            position: "relative",
          }}
        >
          <Typography fontWeight={600} fontSize={16}>
            Thông tin về cuộc trò chuyện
          </Typography>
          <IconButton
            size="small"
            onClick={onClose}
            sx={{ position: "absolute", right: 8 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {/* User Profile Section */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            py: 3,
            px: 2,
          }}
        >
          <Avatar
            src={conversation.avatar}
            sx={{ width: 80, height: 80, mb: 1.5 }}
          />
          <Typography fontWeight={600} fontSize={17} color="#050505">
            {conversation.fullName}
          </Typography>
        </Box>

        {/* Menu Items */}
        <Box sx={{ flex: 1, overflow: "auto", px: 1 }}>
          {/* Thông tin về đoạn chat */}
          <ListItemButton
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <InfoOutlinedIcon sx={{ color: "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="Thông tin về đoạn chat"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            <ChevronRightIcon sx={{ color: "#65676b" }} />
          </ListItemButton>

          {/* Tùy chỉnh đoạn chat - Collapsible */}
          <ListItemButton
            onClick={() => setCustomizeOpen(!customizeOpen)}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <TuneIcon sx={{ color: "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="Tùy chỉnh đoạn chat"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            {customizeOpen ? (
              <ExpandLessIcon sx={{ color: "#65676b" }} />
            ) : (
              <ExpandMoreIcon sx={{ color: "#65676b" }} />
            )}
          </ListItemButton>

          {/* Dropdown content */}
          <Collapse in={customizeOpen} timeout="auto" unmountOnExit>
            <List component="div" disablePadding sx={{ pl: 2 }}>
              {/* Đổi chủ đề */}
              <ListItemButton
                sx={{
                  borderRadius: 2,
                  py: 1,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <PaletteIcon
                    sx={{ color: "#1877f2", fontSize: 20 }}
                  />
                </ListItemIcon>
                <ListItemText
                  primary="Đổi chủ đề"
                  primaryTypographyProps={{ fontSize: 14 }}
                />
              </ListItemButton>

              {/* Thay đổi biểu tượng cảm xúc */}
              <ListItemButton
                onClick={() => setEmojiPickerOpen(true)}
                sx={{
                  borderRadius: 2,
                  py: 1,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <Box
                    sx={{
                      fontSize: 20,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {currentQuickReaction}
                  </Box>
                </ListItemIcon>
                <ListItemText
                  primary="Thay đổi biểu tượng cảm xúc"
                  primaryTypographyProps={{ fontSize: 14 }}
                />
              </ListItemButton>

              {/* Chỉnh sửa biệt danh */}
              <ListItemButton
                sx={{
                  borderRadius: 2,
                  py: 1,
                  "&:hover": { bgcolor: "#f0f2f5" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <Typography
                    sx={{
                      fontWeight: 600,
                      fontSize: 14,
                      color: "#050505",
                    }}
                  >
                    Aa
                  </Typography>
                </ListItemIcon>
                <ListItemText
                  primary="Chỉnh sửa biệt danh"
                  primaryTypographyProps={{ fontSize: 14 }}
                />
              </ListItemButton>
            </List>
          </Collapse>

          {/* File phương tiện & file */}
          <ListItemButton
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <PhotoLibraryIcon sx={{ color: "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="File phương tiện & file"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            <ChevronRightIcon sx={{ color: "#65676b" }} />
          </ListItemButton>

          {/* Quyền riêng tư và hỗ trợ */}
          <ListItemButton
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&:hover": { bgcolor: "#f0f2f5" },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <SecurityIcon sx={{ color: "#050505" }} />
            </ListItemIcon>
            <ListItemText
              primary="Quyền riêng tư và hỗ trợ"
              primaryTypographyProps={{ fontSize: 15 }}
            />
            <ChevronRightIcon sx={{ color: "#65676b" }} />
          </ListItemButton>
        </Box>
      </Box>

      {/* Emoji Picker Dialog */}
      <Dialog
        open={emojiPickerOpen}
        onClose={() => setEmojiPickerOpen(false)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 3,
            maxWidth: 400,
          },
        }}
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            pb: 1,
          }}
        >
          <Typography fontWeight={600} fontSize={18}>
            Biểu tượng cảm xúc
          </Typography>
          <IconButton
            size="small"
            onClick={() => setEmojiPickerOpen(false)}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ pt: 1 }}>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mb: 2 }}
          >
            Mặt cười và hình người
          </Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(8, 1fr)",
              gap: 0.5,
            }}
          >
            {EMOJI_GRID.flat().map((emoji, index) => (
              <IconButton
                key={index}
                onClick={() => handleEmojiSelect(emoji)}
                sx={{
                  fontSize: 24,
                  p: 1,
                  borderRadius: 2,
                  bgcolor:
                    currentQuickReaction === emoji
                      ? "#e7f3ff"
                      : "transparent",
                  border:
                    currentQuickReaction === emoji
                      ? "2px solid #1877f2"
                      : "2px solid transparent",
                  "&:hover": {
                    bgcolor: "#f0f2f5",
                  },
                }}
              >
                {emoji}
              </IconButton>
            ))}
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
}
