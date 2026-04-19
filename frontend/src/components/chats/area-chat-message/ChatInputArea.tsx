import React, { RefObject } from "react";
import {
    Box,
    Typography,
    IconButton,
    TextField,
    Popover,
    Chip,
} from "@mui/material";
import InsertPhotoIcon from "@mui/icons-material/InsertPhoto";
import EmojiEmotionsIcon from "@mui/icons-material/EmojiEmotions";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import EditIcon from "@mui/icons-material/Edit";
import BoltIcon from "@mui/icons-material/Bolt";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import CloseIcon from "@mui/icons-material/Close";
import SendIcon from "@mui/icons-material/Send";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import Avatar from "@mui/material/Avatar";
import { RiRobot2Fill, RiFileList3Fill, RiTranslate } from "react-icons/ri";
import dynamic from "next/dynamic";
import { MessageResponse } from "@/types/chat";
import { ConversationResponseData } from "@/types/conversation";
import { normalizeAvatarUrl } from "@/utils/avatarFallback";
import { getAvatarFallback } from "@/utils/avatarFallback";
import Picker from '@emoji-mart/react';
import data from '@emoji-mart/data';
import { init } from 'emoji-mart';

init({ data });

const EMOJI_TAB_STYLES = {
    active: {
        flex: 1,
        py: 1.5,
        textAlign: 'center' as const,
        cursor: 'pointer',
        fontWeight: 700,
        color: '#0068ff',
        fontSize: 14,
        textTransform: 'uppercase' as const,
        borderBottom: '3px solid #0068ff',
        transition: 'all 0.2s',
        bgcolor: '#fff',
    },
    inactive: {
        flex: 1,
        py: 1.5,
        textAlign: 'center' as const,
        cursor: 'pointer',
        fontWeight: 500,
        color: '#7589a3',
        fontSize: 14,
        textTransform: 'uppercase' as const,
        borderBottom: '3px solid transparent',
        transition: 'all 0.2s',
        bgcolor: '#f8f9fa',
        '&:hover': { bgcolor: '#f3f4f6' },
    }
};

// Import ReactQuill dynamically to avoid SSR issues
const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });

interface ChatInputAreaProps {
    selectedConversation: ConversationResponseData;
    userId: string;
    displayName: string;
    isActiveMember: boolean;

    // Input refs
    messageInputRef: React.RefObject<HTMLTextAreaElement | null>;
    fileInputRef: React.RefObject<HTMLInputElement | null>;
    imageInputRef: React.RefObject<HTMLInputElement | null>;
    newMessageRef: React.MutableRefObject<string>;

    // State and handlers
    richTextMode: boolean;
    setRichTextMode: (val: boolean) => void;
    richTextContent: string;
    setRichTextContent: (val: string) => void;

    hasInput: boolean;
    setHasInput: (val: boolean) => void;

    editingMessageId: string | null;
    editContent: string;
    setEditContent: (val: string) => void;
    handleSaveEdit: () => void;
    handleCancelEdit: () => void;

    replyMsg: MessageResponse | null;
    handleCancelReply: () => void;
    resolveSenderId: (senderId: any) => string;

    handleSendMessage: () => void;
    handleFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
    handleMessageInputChange: (value: string, cursorPos?: number) => void;

    // Quick reaction
    quickReaction: string;
    isHoldingQuickReaction: boolean;
    quickReactionSize: number;
    MIN_EMOJI_SIZE: number;
    handleQuickReactionStart: (e: React.MouseEvent | React.TouchEvent) => void;
    handleQuickReactionEnd: () => void;

    // Popover states
    emojiPickerOpen: boolean;
    emojiPickerAnchor: HTMLElement | null;
    setEmojiPickerAnchor: (el: HTMLElement | null) => void;
    emojiPickerTab: 'STICKER' | 'EMOJI';
    setEmojiPickerTab: (tab: 'STICKER' | 'EMOJI') => void;

    mentionOpen: boolean;
    mentionAnchorEl: HTMLElement | null;
    setMentionOpen: (val: boolean) => void;
    setMentionAnchorEl: (el: HTMLElement | null) => void;
    filteredMentions: any[];
    handleMentionSelect: (mention: any) => void;

    showAiHint: boolean;
    setShowAiHint: (val: boolean) => void;
    setMoreMenuAnchor: (el: HTMLElement | null) => void;

    // AI Mode props
    activeAiMode: {
        type: 'SUMMARY' | 'GUIDE' | 'TRANSLATE' | 'DEFAULT';
        label: string;
        color: string;
        icon: string;
        prefix: string;
    } | null;
    setActiveAiMode: (val: any) => void;
}

export const ChatInputArea: React.FC<ChatInputAreaProps> = ({
    selectedConversation,
    userId,
    displayName,
    isActiveMember,
    messageInputRef,
    fileInputRef,
    imageInputRef,
    newMessageRef,
    richTextMode,
    setRichTextMode,
    richTextContent,
    setRichTextContent,
    hasInput,
    setHasInput,
    editingMessageId,
    editContent,
    setEditContent,
    handleSaveEdit,
    handleCancelEdit,
    replyMsg,
    handleCancelReply,
    resolveSenderId,
    handleSendMessage,
    handleFileSelect,
    handleMessageInputChange,
    quickReaction,
    isHoldingQuickReaction,
    quickReactionSize,
    MIN_EMOJI_SIZE,
    handleQuickReactionStart,
    handleQuickReactionEnd,
    emojiPickerOpen,
    emojiPickerAnchor,
    setEmojiPickerAnchor,
    emojiPickerTab,
    setEmojiPickerTab,
    mentionOpen,
    mentionAnchorEl,
    setMentionOpen,
    setMentionAnchorEl,
    filteredMentions,
    handleMentionSelect,
    showAiHint,
    setShowAiHint,
    setMoreMenuAnchor,
    activeAiMode,
    setActiveAiMode,
}) => {
    if (!isActiveMember) {
        return (
            <Box
                sx={{
                    p: 2,
                    bgcolor: "#f8f9fa",
                    borderTop: "1px solid #e4e6eb",
                    textAlign: "center",
                }}
            >
                <Typography variant="body2" color="text.secondary">
                    Bạn không còn là thành viên của nhóm này
                </Typography>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                px: 2,
                py: 1,
                bgcolor: "#ffffff",
                borderTop: "1px solid #dce0e3",
            }}
        >
            {/* Input ẩn cho file và ảnh */}
            <input
                type="file"
                ref={fileInputRef}
                hidden
                multiple
                onChange={handleFileSelect}
            />
            <input
                type="file"
                ref={imageInputRef}
                hidden
                multiple
                accept="image/*,video/*"
                onChange={handleFileSelect}
            />

            {/* Edit mode header */}
            {editingMessageId && (
                <Box sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    bgcolor: '#eaf3ff',
                    borderRadius: 2,
                    px: 2,
                    py: 1,
                    mb: 1,
                }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <EditIcon sx={{ fontSize: 16, color: '#0068ff' }} />
                        <Typography fontSize={13} color="#0068ff" fontWeight={500}>
                            Chỉnh sửa tin nhắn
                        </Typography>
                    </Box>
                    <IconButton size="small" onClick={handleCancelEdit}>
                        <CloseIcon sx={{ fontSize: 16, color: '#5b6b7a' }} />
                    </IconButton>
                </Box>
            )}

            {/* Reply preview bar - Zalo style */}
            {replyMsg && !editingMessageId && (
                <Box sx={{
                    display: 'flex',
                    alignItems: 'stretch',
                    bgcolor: '#eaedf0',
                    borderRadius: '8px',
                    mb: 1,
                    overflow: 'hidden',
                    width: 'fit-content',
                    minWidth: 200,
                    maxWidth: '100%',
                }}>
                    {/* Blue left accent bar */}
                    <Box sx={{
                        width: 2,
                        minWidth: 2,
                        flexShrink: 0,
                        bgcolor: '#0068ff',
                    }} />
                    <Box sx={{ flex: 1, minWidth: 2, pl: 1, pr: 1.5, py: 0.75 }}>
                        <Typography fontSize={12} color="#0068ff" fontWeight={700} lineHeight={1.3}>
                            Trả lời {(() => {
                                const senderId = resolveSenderId(replyMsg.senderId);
                                if (senderId === userId) return 'chính mình';
                                const sender = selectedConversation.participants?.find(p => p.user._id === senderId);
                                return sender ? `${sender.user.firstName || ''} ${sender.user.lastName || ''}`.trim() || sender.user.username : '';
                            })()}
                        </Typography>
                        <Typography fontSize={13} color="#65676b" noWrap lineHeight={1.4} sx={{ mt: 0.25 }}>
                            {replyMsg.type === 'IMAGE' ? '📷 Hình ảnh' : replyMsg.type === 'VIDEO' ? '🎬 Video' : replyMsg.type === 'FILE' ? '📎 File' : replyMsg.type === 'POLL' ? '📊 Bình chọn' : (replyMsg.content?.replace(/<[^>]*>/g, '').slice(0, 80) || '')}
                        </Typography>
                    </Box>
                    <IconButton size="small" onClick={handleCancelReply} sx={{ alignSelf: 'center', mr: 0.5 }}>
                        <CloseIcon sx={{ fontSize: 16, color: '#5b6b7a' }} />
                    </IconButton>
                </Box>
            )}

            {/* Toolbar với các icon - Giống Zalo */}
            {!editingMessageId && (
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 0.5,
                        mb: 0.75,
                    }}
                >
                    <IconButton
                        size="small"
                        onClick={() => {
                            imageInputRef.current?.click();
                        }}
                        title="Gửi hình ảnh / video"
                        sx={{ color: "#7589a3", "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" }, borderRadius: 1, p: 0.75 }}
                    >
                        <InsertPhotoIcon sx={{ fontSize: 22 }} />
                    </IconButton>
                    <IconButton
                        size="small"
                        onClick={() => {
                            fileInputRef.current?.click();
                        }}
                        title="Đính kèm file"
                        sx={{ color: "#7589a3", "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" }, borderRadius: 1, p: 0.75 }}
                    >
                        <AttachFileIcon sx={{ fontSize: 22 }} />
                    </IconButton>
                    <IconButton
                        size="small"
                        onClick={() => {
                            setRichTextMode(!richTextMode);
                            if (!richTextMode) {
                                setRichTextContent(newMessageRef.current ? `<p>${newMessageRef.current}</p>` : "");
                            } else {
                                const plain = richTextContent.replace(/<[^>]*>/g, '').trim();
                                newMessageRef.current = plain;
                                setHasInput(plain.length > 0);
                                if (messageInputRef.current) messageInputRef.current.value = plain;
                            }
                        }}
                        title="Định dạng văn bản"
                        sx={{
                            color: richTextMode ? "#0068ff" : "#7589a3",
                            bgcolor: richTextMode ? "#eaf3ff" : "transparent",
                            "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                            borderRadius: 1,
                            p: 0.75,
                        }}
                    >
                        <EditIcon sx={{ fontSize: 22 }} />
                    </IconButton>
                    <IconButton
                        size="small"
                        title="Thao tác nhanh"
                        sx={{ color: "#7589a3", "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" }, borderRadius: 1, p: 0.75 }}
                    >
                        <BoltIcon sx={{ fontSize: 22 }} />
                    </IconButton>
                    <IconButton
                        size="small"
                        title="Thêm"
                        onClick={(e) => setMoreMenuAnchor(e.currentTarget)}
                        sx={{ color: "#7589a3", "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" }, borderRadius: 1, p: 0.75 }}
                    >
                        <MoreHorizIcon sx={{ fontSize: 22 }} />
                    </IconButton>
                </Box>
            )}

            {/* Input Field */}
            {richTextMode && !editingMessageId ? (
                /* Rich Text Editor Mode */
                <Box sx={{
                    border: '1px solid #dce0e3',
                    borderRadius: 2,
                    overflow: 'hidden',
                    '& .ql-toolbar': {
                        border: 'none',
                        borderBottom: '1px solid #e8ebed',
                        bgcolor: '#f8f9fa',
                        padding: '4px 8px',
                    },
                    '& .ql-container': {
                        border: 'none',
                        fontSize: 15,
                        minHeight: 80,
                        maxHeight: 200,
                    },
                    '& .ql-editor': {
                        minHeight: 80,
                        maxHeight: 200,
                        overflowY: 'auto',
                        padding: '8px 12px',
                        '&.ql-blank::before': {
                            color: '#9ca3af',
                            fontStyle: 'normal',
                        },
                    },
                    '& .ql-snow .ql-stroke': { stroke: '#5b6b7a' },
                    '& .ql-snow .ql-fill': { fill: '#5b6b7a' },
                    '& .ql-snow .ql-picker': { color: '#5b6b7a' },
                    '& .ql-snow button:hover .ql-stroke': { stroke: '#0068ff' },
                    '& .ql-snow button:hover .ql-fill': { fill: '#0068ff' },
                    '& .ql-snow button.ql-active .ql-stroke': { stroke: '#0068ff' },
                    '& .ql-snow button.ql-active .ql-fill': { fill: '#0068ff' },
                }}>
                    <ReactQuill
                        theme="snow"
                        value={richTextContent}
                        onChange={setRichTextContent}
                        placeholder={`Nhập tin nhắn tới ${selectedConversation.nickname || displayName}...`}
                        modules={{
                            toolbar: [
                                ['bold', 'italic', 'underline', 'strike'],
                                ['blockquote', 'code-block'],
                                [{ list: 'ordered' }, { list: 'bullet' }],
                                ['link'],
                                ['clean'],
                            ],
                        }}
                    />
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end', p: 0.75, gap: 0.5 }}>
                        <IconButton
                            size="small"
                            onClick={() => setEmojiPickerAnchor(document.querySelector('.ql-toolbar') as HTMLElement)}
                            sx={{ color: '#5b6b7a', '&:hover': { color: '#0068ff' } }}
                        >
                            <EmojiEmotionsIcon sx={{ fontSize: 20 }} />
                        </IconButton>
                        <IconButton
                            size="small"
                            onClick={handleSendMessage}
                            sx={{
                                color: '#0068ff',
                                '&:hover': { bgcolor: 'rgba(0, 104, 255, 0.08)' },
                            }}
                        >
                            <SendIcon sx={{ fontSize: 20 }} />
                        </IconButton>
                    </Box>
                </Box>
            ) : (
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        bgcolor: "#ffffff",
                        borderRadius: 2.5,
                        px: 1.5,
                        py: 0.5,
                        border: editingMessageId ? '2px solid #0068ff' : '1px solid #dce0e3',
                        transition: 'border-color 0.2s',
                        position: 'relative',
                        '&:focus-within': {
                            borderColor: '#0068ff',
                        },
                    }}
                >
                    <TextField
                        inputRef={messageInputRef}
                        fullWidth
                        multiline
                        maxRows={4}
                        placeholder={editingMessageId ? "Nhập nội dung mới..." : activeAiMode ? `Hỏi ${activeAiMode.label}...` : `Nhập @, tin nhắn tới ${selectedConversation.nickname || displayName}`}
                        {...(editingMessageId ? { value: editContent } : { defaultValue: newMessageRef.current })}
                        onChange={(e) => {
                            if (editingMessageId) {
                                setEditContent(e.target.value);
                            } else {
                                const cursorPos = e.target.selectionStart || e.target.value.length;
                                handleMessageInputChange(e.target.value, cursorPos);
                                setMentionAnchorEl(e.target);
                            }
                        }}
                        onKeyDown={(e) => {
                            if (mentionOpen && (e.key === 'Escape')) {
                                e.preventDefault();
                                setMentionOpen(false);
                                return;
                            }
                            // Detect backspace on empty input to remove AI mode
                            if (e.key === 'Backspace' && !newMessageRef.current && activeAiMode) {
                                setActiveAiMode(null);
                                e.preventDefault();
                                return;
                            }
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                if (mentionOpen) {
                                    if (filteredMentions.length > 0) {
                                        handleMentionSelect(filteredMentions[0]);
                                    }
                                    return;
                                }
                                if (editingMessageId) {
                                    handleSaveEdit();
                                } else {
                                    handleSendMessage();
                                }
                            }
                        }}
                        variant="standard"
                        InputProps={{
                            disableUnderline: true,
                            startAdornment: activeAiMode && (
                                <Box sx={{ mr: 1, display: 'flex', alignItems: 'center' }}>
                                    <Chip
                                        label={activeAiMode.label}
                                        icon={<span style={{ marginLeft: 6, display: 'flex', alignItems: 'center' }}>{activeAiMode.icon}</span>}
                                        onDelete={() => setActiveAiMode(null)}
                                        size="small"
                                        sx={{
                                            bgcolor: `${activeAiMode.color}15`,
                                            color: activeAiMode.color,
                                            fontWeight: 700,
                                            fontSize: 12,
                                            borderRadius: 1.5,
                                            border: `1px solid ${activeAiMode.color}40`,
                                            '& .MuiChip-deleteIcon': {
                                                color: activeAiMode.color,
                                                fontSize: 14,
                                                '&:hover': { color: activeAiMode.color },
                                            },
                                            '& .MuiChip-icon': {
                                                color: 'inherit',
                                                mr: -0.5,
                                            }
                                        }}
                                    />
                                </Box>
                            ),
                            sx: {
                                color: "#111827",
                                fontSize: "15px",
                                alignItems: "center", // Align chip and text
                                "& .MuiInputBase-input": {
                                    py: 0.5,
                                },
                                "&::placeholder": {
                                    color: "#9ca3af",
                                    opacity: 1,
                                },
                            },
                        }}
                    />
                    {/* Emoji Picker Button */}
                    {!editingMessageId && (
                        <IconButton
                            onClick={(e) => setEmojiPickerAnchor(e.currentTarget)}
                            size="small"
                            sx={{
                                color: "#5b6b7a",
                                width: 32,
                                height: 32,
                                "&:hover": { color: "#0068ff", bgcolor: "transparent" },
                                transition: 'color 0.15s',
                            }}
                        >
                            <EmojiEmotionsIcon sx={{ fontSize: 22 }} />
                        </IconButton>
                    )}
                    {/* Send Button hoặc Quick Reaction */}
                    {editingMessageId ? (
                        <IconButton onClick={handleSaveEdit} size="small" sx={{ color: "#0068ff" }}>
                            <CheckCircleIcon fontSize="small" />
                        </IconButton>
                    ) : hasInput ? (
                        <IconButton
                            onClick={handleSendMessage}
                            size="small"
                            sx={{
                                color: "#0068ff",
                                width: 32,
                                height: 32,
                                "&:hover": { bgcolor: "rgba(0, 104, 255, 0.08)" },
                            }}
                        >
                            <SendIcon sx={{ fontSize: 20 }} />
                        </IconButton>
                    ) : (
                        <IconButton
                            onMouseDown={handleQuickReactionStart}
                            onMouseUp={handleQuickReactionEnd}
                            onMouseLeave={handleQuickReactionEnd}
                            onTouchStart={handleQuickReactionStart}
                            onTouchEnd={handleQuickReactionEnd}
                            size="small"
                            sx={{
                                width: 36,
                                height: 36,
                                p: 0.5,
                                transition: isHoldingQuickReaction ? 'none' : 'all 0.2s ease',
                                transform: isHoldingQuickReaction ? `scale(${quickReactionSize / MIN_EMOJI_SIZE})` : 'scale(1)',
                                "&:hover": {
                                    bgcolor: "rgba(0,0,0,0.05)",
                                },
                            }}
                        >
                            <Box
                                sx={{
                                    fontSize: MIN_EMOJI_SIZE,
                                    lineHeight: 1,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    userSelect: 'none',
                                }}
                            >
                                {quickReaction}
                            </Box>
                        </IconButton>
                    )}
                </Box>
            )}

            {/* Emoji Picker Popover */}
            {/* Emoji Picker Popover */}
            <Popover
                open={emojiPickerOpen}
                anchorEl={emojiPickerAnchor}
                onClose={() => setEmojiPickerAnchor(null)}
                anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                sx={{
                    '& .MuiPaper-root': {
                        borderRadius: 3,
                        boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
                        overflow: 'hidden',
                        bgcolor: '#f0f2f5',
                    },
                }}
            >
                <Box
                    sx={{
                        width: { xs: 'min(100vw - 16px, 360px)', sm: 360, md: 370 },
                        height: { xs: 420, sm: 460, md: 500 },
                        display: 'flex',
                        flexDirection: 'column',
                        bgcolor: 'white',
                    }}
                >
                    <Box sx={{ display: 'flex', borderBottom: '1px solid #dce0e3' }}>
                        <Box
                            onClick={() => setEmojiPickerTab('STICKER')}
                            sx={emojiPickerTab === 'STICKER' ? EMOJI_TAB_STYLES.active : EMOJI_TAB_STYLES.inactive}
                        >
                            NHÃN DÁN
                        </Box>
                        <Box
                            onClick={() => setEmojiPickerTab('EMOJI')}
                            sx={emojiPickerTab === 'EMOJI' ? EMOJI_TAB_STYLES.active : EMOJI_TAB_STYLES.inactive}
                        >
                            BIỂU TƯỢNG
                        </Box>
                    </Box>

                    {emojiPickerTab === 'EMOJI' && (
                        <Box sx={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                            <Box sx={{
                                flex: 1, overflow: 'auto', p: 0,
                                padding: '0 4px',
                                display: 'flex',
                                justifyContent: 'center',
                                '& .emoji-mart': { bgcolor: 'transparent', border: 'none' },
                            }}>
                                <Picker
                                    data={data}
                                    onEmojiSelect={(emoji: { native: string }) => {
                                        if (editingMessageId) {
                                            setEditContent(editContent + emoji.native);
                                        } else {
                                            newMessageRef.current = newMessageRef.current + emoji.native;
                                            setHasInput(true);
                                            if (messageInputRef.current) messageInputRef.current.value = newMessageRef.current;
                                        }
                                    }}
                                    locale="vi" theme="light" previewPosition="none" skinTonePosition="none"
                                    perLine={8} emojiSize={36} emojiButtonSize={44} maxFrequentRows={0}
                                    navPosition="bottom" searchPosition="none" set="native"
                                />
                            </Box>
                        </Box>
                    )}
                    {emojiPickerTab === 'STICKER' && (
                        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280' }}>
                            <Typography>Nhãn dán sẽ được thêm sau</Typography>
                        </Box>
                    )}
                </Box>
            </Popover>

            {/* AI Command Popover - Multiple Modes */}
            <Popover
                open={showAiHint && !editingMessageId && !richTextMode}
                anchorEl={mentionAnchorEl}
                onClose={() => setShowAiHint(false)}
                anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                disableAutoFocus
                disableEnforceFocus
                PaperProps={{
                    sx: {
                        borderRadius: 3,
                        boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
                        width: { xs: 'min(100vw - 16px, 320px)', sm: 320 },
                        overflow: 'hidden',
                        bgcolor: 'rgba(255, 255, 255, 0.95)',
                        backdropFilter: 'blur(10px)',
                        border: '1px solid rgba(255, 255, 255, 0.3)',
                        p: 0.5,
                    },
                }}
            >
                <Box sx={{ p: 1, borderBottom: '1px solid #f0f2f5' }}>
                    <Typography fontSize={11} fontWeight={700} color="#65676b" sx={{ textTransform: 'uppercase', ml: 1 }}>
                        Social Chat AI
                    </Typography>
                </Box>
                {[
                    { mode: 'DEFAULT', prefix: '/ai ', label: 'Trợ lý đa năng', desc: 'Hỏi bất cứ điều gì', icon: <RiRobot2Fill size={18} />, avatarIcon: <RiRobot2Fill size={18} color="#fff" />, color: '#0068ff' },
                    { mode: 'SUMMARY', prefix: '/ai tóm tắt: ', label: 'Tóm tắt', desc: 'Tùy chọn khoảng thời gian để tóm tắt', icon: <RiFileList3Fill size={18} />, avatarIcon: <RiFileList3Fill size={18} color="#fff" />, color: '#10b981' },
                    { mode: 'TRANSLATE', prefix: '/ai dịch: ', label: 'Dịch thuật', desc: 'Dịch tin nhắn sang ngôn ngữ khác', icon: <RiTranslate size={18} />, avatarIcon: <RiTranslate size={18} color="#fff" />, color: '#8b5cf6' },
                ].map((item) => (
                    <Box
                        key={item.mode}
                        onClick={() => {
                            setActiveAiMode(item);
                            setShowAiHint(false);
                            // Clear the triggering '/'
                            newMessageRef.current = "";
                            setHasInput(false);
                            if (messageInputRef.current) {
                                messageInputRef.current.value = "";
                                messageInputRef.current.focus();
                            }
                        }}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1.5,
                            px: 1.5,
                            py: 1.25,
                            borderRadius: 2,
                            cursor: 'pointer',
                            '&:hover': { bgcolor: 'rgba(0, 104, 255, 0.08)' },
                            transition: 'all 0.2s',
                        }}
                    >
                        <Avatar
                            sx={{
                                width: 34,
                                height: 34,
                                bgcolor: item.color,
                                fontSize: 18,
                            }}
                        >
                            {item.avatarIcon}
                        </Avatar>
                        <Box>
                            <Typography fontSize={14} fontWeight={600} color="#050505">
                                {item.label}
                            </Typography>
                            <Typography fontSize={12} color="#65676b">
                                {item.desc}
                            </Typography>
                        </Box>
                    </Box>
                ))}
            </Popover>

            {/* @ Mention Popover */}
            <Popover
                open={mentionOpen && filteredMentions.length > 0 && !editingMessageId && !richTextMode}
                anchorEl={mentionAnchorEl}
                onClose={() => setMentionOpen(false)}
                anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                disableAutoFocus
                disableEnforceFocus
                PaperProps={{
                    sx: {
                        borderRadius: 3,
                        boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
                        maxHeight: 300,
                        width: { xs: 'min(100vw - 16px, 300px)', sm: 280 },
                        overflow: 'auto',
                        bgcolor: 'rgba(255, 255, 255, 0.9)',
                        backdropFilter: 'blur(10px)',
                        border: '1px solid rgba(255, 255, 255, 0.3)',
                        py: 0.5,
                    },
                }}
            >
                {filteredMentions.map((mention) => (
                    <Box
                        key={mention._id}
                        onClick={() => handleMentionSelect(mention)}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1.5,
                            px: 2,
                            py: 1.25,
                            cursor: 'pointer',
                            '&:hover': { bgcolor: 'rgba(0, 104, 255, 0.08)' },
                            transition: 'background 0.15s',
                        }}
                    >
                        {mention._id === 'ALL' ? (
                            <Avatar
                                sx={{
                                    width: 36,
                                    height: 36,
                                    bgcolor: '#0068ff',
                                    fontSize: 16,
                                    fontWeight: 700,
                                    boxShadow: '0 4px 10px rgba(0, 104, 255, 0.2)',
                                }}
                            >
                                @
                            </Avatar>
                        ) : (
                            (() => {
                                const mentionAvatar = normalizeAvatarUrl(mention.avatar);
                                const mentionFallback = getAvatarFallback({
                                    fullName: mention.name,
                                    username: mention._id,
                                    seed: mention._id,
                                });

                                return (
                                    <Avatar
                                        src={mentionAvatar || undefined}
                                        sx={{
                                            width: 36,
                                            height: 36,
                                            bgcolor: mentionAvatar ? 'transparent' : mentionFallback.backgroundColor,
                                            color: '#ffffff',
                                            fontWeight: 700,
                                            fontSize: 13,
                                            boxShadow: mentionAvatar ? 'none' : '0 4px 10px rgba(0,0,0,0.1)',
                                        }}
                                    >
                                        {!mentionAvatar && mentionFallback.initials}
                                    </Avatar>
                                );
                            })()
                        )}
                        <Box>
                            <Typography fontSize={14} fontWeight={600} color="#050505">
                                {mention._id === 'ALL' ? 'Thông báo cả nhóm' : mention.name}
                            </Typography>
                            {mention._id === 'ALL' ? (
                                <Typography fontSize={11} color="#0068ff" fontWeight={700}>@All</Typography>
                            ) : (
                                <Typography fontSize={11} color="#65676b">Thành viên</Typography>
                            )}
                        </Box>
                    </Box>
                ))}
            </Popover>
        </Box>
    );
};
