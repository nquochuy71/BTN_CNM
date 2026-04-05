import React from "react";
import { Box, Typography, IconButton, TextField, Popover, Avatar } from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import CloseIcon from "@mui/icons-material/Close";
import InsertPhotoIcon from "@mui/icons-material/InsertPhoto";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import BoltIcon from "@mui/icons-material/Bolt";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import EmojiEmotionsIcon from "@mui/icons-material/EmojiEmotions";
import SendIcon from "@mui/icons-material/Send";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import dynamic from "next/dynamic";
import data from '@emoji-mart/data';
import Picker from '@emoji-mart/react';
import { MessageResponse } from "@/types/chat";
import { ConversationResponseData } from "@/types/conversation";

const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });

export interface MentionUser {
    _id: string;
    name: string;
    avatar?: string;
}

export interface ChatInputAreaProps {
    isActiveMember: boolean;
    selectedConversation: ConversationResponseData;
    displayName: string;
    userId: string;
    
    fileInputRef: React.RefObject<HTMLInputElement | null>;
    imageInputRef: React.RefObject<HTMLInputElement | null>;
    handleFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
    
    editingMessageId: string | null;
    editContent: string;
    setEditContent: React.Dispatch<React.SetStateAction<string>>;
    handleCancelEdit: () => void;
    handleSaveEdit: () => void;
    
    replyMsg: MessageResponse | null;
    handleCancelReply: () => void;
    
    richTextMode: boolean;
    setRichTextMode: React.Dispatch<React.SetStateAction<boolean>>;
    richTextContent: string;
    setRichTextContent: React.Dispatch<React.SetStateAction<string>>;
    newMessage: string;
    setNewMessage: React.Dispatch<React.SetStateAction<string>>;
    
    messageInputRef: React.RefObject<HTMLInputElement | null>;
    handleMessageInputChange: (value: string, cursorPos: number) => void;
    
    setMoreMenuAnchor: (target: HTMLElement | null) => void;
    
    emojiPickerAnchor: HTMLElement | null;
    setEmojiPickerAnchor: (target: HTMLElement | null) => void;
    emojiPickerOpen: boolean;
    emojiPickerTab: 'STICKER' | 'EMOJI';
    setEmojiPickerTab: React.Dispatch<React.SetStateAction<'STICKER' | 'EMOJI'>>;
    
    handleSendMessage: () => void;
    
    isHoldingQuickReaction: boolean;
    quickReactionSize: number;
    MIN_EMOJI_SIZE: number;
    quickReaction: string;
    handleQuickReactionStart: (e?: any) => void;
    handleQuickReactionEnd: (e?: any) => void;
    
    mentionOpen: boolean;
    setMentionOpen: React.Dispatch<React.SetStateAction<boolean>>;
    mentionAnchorEl: HTMLElement | null;
    setMentionAnchorEl: React.Dispatch<React.SetStateAction<HTMLElement | null>>;
    filteredMentions: MentionUser[];
    handleMentionSelect: (mention: MentionUser) => void;
}

export function ChatInputArea(props: ChatInputAreaProps) {
    const {
        isActiveMember, selectedConversation, displayName, userId,
        fileInputRef, imageInputRef, handleFileSelect,
        editingMessageId, editContent, setEditContent, handleCancelEdit, handleSaveEdit,
        replyMsg, handleCancelReply,
        richTextMode, setRichTextMode, richTextContent, setRichTextContent, newMessage, setNewMessage,
        messageInputRef, handleMessageInputChange,
        setMoreMenuAnchor,
        emojiPickerAnchor, setEmojiPickerAnchor, emojiPickerOpen, emojiPickerTab, setEmojiPickerTab,
        handleSendMessage,
        isHoldingQuickReaction, quickReactionSize, MIN_EMOJI_SIZE, quickReaction, handleQuickReactionStart, handleQuickReactionEnd,
        mentionOpen, setMentionOpen, mentionAnchorEl, setMentionAnchorEl, filteredMentions, handleMentionSelect
    } = props;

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
        <React.Fragment>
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

                {/* Reply preview bar */}
                {replyMsg && !editingMessageId && (
                    <Box sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        bgcolor: '#f0f2f5',
                        borderRadius: 2,
                        px: 2,
                        py: 1,
                        mb: 1,
                        borderLeft: '3px solid #0068ff',
                    }}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography fontSize={12} color="#0068ff" fontWeight={600}>
                                Trả lời {(() => {
                                    const senderId = typeof replyMsg.senderId === 'object' ? replyMsg.senderId._id : replyMsg.senderId;
                                    if (senderId === userId) return 'chính mình';
                                    const sender = selectedConversation.participants?.find(p => p.user._id === senderId?.toString());
                                    return sender ? `${sender.user.firstName || ''} ${sender.user.lastName || ''}`.trim() || sender.user.username : '';
                                })()}
                            </Typography>
                            <Typography fontSize={12} color="#65676b" noWrap>
                                {replyMsg.type === 'IMAGE' ? '📷 Hình ảnh' : replyMsg.type === 'VIDEO' ? '🎬 Video' : replyMsg.type === 'FILE' ? '📎 File' : replyMsg.type === 'POLL' ? '📊 Bình chọn' : (replyMsg.content?.replace(/<[^>]*>/g, '').slice(0, 80) || '')}
                            </Typography>
                        </Box>
                        <IconButton size="small" onClick={handleCancelReply}>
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
                                    setRichTextContent(newMessage ? `<p>${newMessage}</p>` : "");
                                } else {
                                    const plain = richTextContent.replace(/<[^>]*>/g, '').trim();
                                    setNewMessage(plain);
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
                            placeholder={editingMessageId ? "Nhập nội dung mới..." : `Nhập @, tin nhắn tới ${selectedConversation.nickname || displayName}`}
                            value={editingMessageId ? editContent : newMessage}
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
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    if (mentionOpen) {
                                        // Select first mention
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
                                sx: {
                                    color: "#111827",
                                    fontSize: "15px",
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
                        ) : newMessage.trim() ? (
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
                            // Quick Reaction Button - Hold để phóng to và gửi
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
            </Box>

            {/* Emoji Picker Popover - Giống Zalo */}
            <Popover
                open={emojiPickerOpen}
                anchorEl={emojiPickerAnchor}
                onClose={() => setEmojiPickerAnchor(null)}
                anchorOrigin={{
                    vertical: 'top',
                    horizontal: 'right',
                }}
                transformOrigin={{
                    vertical: 'bottom',
                    horizontal: 'right',
                }}
                sx={{
                    '& .MuiPaper-root': {
                        borderRadius: 3,
                        boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                        overflow: 'hidden',
                        bgcolor: '#f0f2f5',
                    },
                }}
            >
                <Box sx={{ width: 400, height: 500, display: 'flex', flexDirection: 'column', bgcolor: 'white' }}>
                    {/* Tabs STICKER / EMOJI - Giống Zalo */}
                    <Box sx={{ display: 'flex', borderBottom: '1px solid #e4e6eb', bgcolor: 'white' }}>
                        <Box
                            onClick={() => setEmojiPickerTab('STICKER')}
                            sx={{
                                flex: 1,
                                py: 1.5,
                                textAlign: 'center',
                                cursor: 'pointer',
                                fontWeight: emojiPickerTab === 'STICKER' ? 700 : 500,
                                color: emojiPickerTab === 'STICKER' ? '#1d4ed8' : '#6b7280',
                                fontSize: 14,
                                textTransform: 'uppercase',
                                borderBottom: emojiPickerTab === 'STICKER' ? '3px solid #1d4ed8' : '3px solid transparent',
                                '&:hover': {
                                    bgcolor: '#f3f4f6',
                                },
                            }}
                        >
                            STICKER
                        </Box>
                        <Box
                            onClick={() => setEmojiPickerTab('EMOJI')}
                            sx={{
                                flex: 1,
                                py: 1.5,
                                textAlign: 'center',
                                cursor: 'pointer',
                                fontWeight: emojiPickerTab === 'EMOJI' ? 700 : 500,
                                color: emojiPickerTab === 'EMOJI' ? '#1d4ed8' : '#6b7280',
                                fontSize: 14,
                                textTransform: 'uppercase',
                                borderBottom: emojiPickerTab === 'EMOJI' ? '3px solid #1d4ed8' : '3px solid transparent',
                                '&:hover': {
                                    bgcolor: '#f3f4f6',
                                },
                            }}
                        >
                            EMOJI
                        </Box>
                    </Box>

                    {/* Emoji Picker Content */}
                    {emojiPickerTab === 'EMOJI' && (
                        <Box sx={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', bgcolor: '#ffffff' }}>
                            <Box
                                sx={{
                                    flex: 1,
                                    overflow: 'hidden',
                                    display: 'flex',
                                    alignItems: 'stretch',
                                    '& em-emoji-picker': {
                                        display: 'block !important',
                                        width: '100% !important',
                                        height: '100% !important',
                                        '--border-radius': '0px',
                                        '--color-border': 'transparent',
                                    },
                                }}
                            >
                                <Picker
                                    data={data}
                                    onEmojiSelect={(emoji: { native: string }) => {
                                        if (editingMessageId) {
                                            setEditContent(prev => prev + emoji.native);
                                        } else {
                                            setNewMessage(prev => prev + emoji.native);
                                        }
                                    }}
                                    ref={(el: any) => {
                                        if (el) {
                                            const inject = () => {
                                                const pickerNode = el.tagName === 'EM-EMOJI-PICKER' ? el : el.querySelector('em-emoji-picker');
                                                if (pickerNode && pickerNode.shadowRoot) {
                                                    const shadow = pickerNode.shadowRoot;
                                                    if (!shadow.querySelector('#zstyle-super')) {
                                                        const s = document.createElement('style');
                                                        s.id = 'zstyle-super';
                                                        // Bắn thẳng css này vào lõi của Emoji-mart!
                                                        s.innerHTML = `
                                                            #root {
                                                                border: none !important;
                                                                box-shadow: none !important;
                                                                border-radius: 0 !important;
                                                                width: 100% !important;
                                                                min-width: 0 !important;
                                                                box-sizing: border-box !important;
                                                            }
                                                            div[style*="width"] {
                                                                width: 100% !important;
                                                                min-width: 0 !important;
                                                            }
                                                            .scroll {
                                                                overflow-x: hidden !important; 
                                                            }
                                                            nav {
                                                                overflow-x: hidden !important;
                                                                border-bottom: none !important;
                                                            }
                                                        `;
                                                        shadow.appendChild(s);
                                                        return true; // Thành công
                                                    }
                                                    return true;
                                                }
                                                return false;
                                            };
                                            
                                            // Chạy ngay lần 1
                                            if (!inject()) {
                                                // Nếu lưới DOM của emoji-mart chưa kip thả xuống, ta dùng MutationObserver để "đợi" và gắn ngay khi DOM thay đổi
                                                const observer = new MutationObserver((mutations, obs) => {
                                                    if (inject()) {
                                                        obs.disconnect(); // Ngắt theo dõi khi đã tiêm thành công CSS
                                                    }
                                                });
                                                observer.observe(el, { childList: true, subtree: true });
                                            }
                                        }
                                    }}
                                    locale="vi"
                                    theme="light"
                                    previewPosition="none"
                                    skinTonePosition="none"
                                    perLine={8}
                                    emojiSize={32}
                                    emojiButtonSize={40}
                                    maxFrequentRows={0}
                                    navPosition="bottom"
                                    searchPosition="none"
                                    style={{ width: '100%', height: '100%', border: 'none', boxShadow: 'none' }}
                                    set="native"
                                />
                            </Box>
                        </Box>
                    )}

                    {/* Sticker Tab - Placeholder */}
                    {emojiPickerTab === 'STICKER' && (
                        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280' }}>
                            <Typography>Sticker sẽ được thêm sau</Typography>
                        </Box>
                    )}
                </Box>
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
                        boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                        maxHeight: 300,
                        width: 280,
                        overflow: 'auto',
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
                            py: 1,
                            cursor: 'pointer',
                            '&:hover': { bgcolor: '#e7f3ff' },
                            transition: 'background 0.1s',
                        }}
                    >
                        {mention._id === 'ALL' ? (
                            <Box sx={{
                                width: 36, height: 36, borderRadius: '50%',
                                bgcolor: '#0068ff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>
                                <Typography sx={{ color: 'white', fontWeight: 700, fontSize: 14 }}>@</Typography>
                            </Box>
                        ) : (
                            <Avatar src={mention.avatar} sx={{ width: 36, height: 36 }} />
                        )}
                        <Box>
                            <Typography fontSize={14} fontWeight={500} color="#050505">
                                {mention._id === 'ALL' ? 'Báo cho cả nhóm' : mention.name}
                            </Typography>
                            {mention._id === 'ALL' && (
                                <Typography fontSize={12} color="#0068ff" fontWeight={500}>@All</Typography>
                            )}
                        </Box>
                    </Box>
                ))}
            </Popover>
        </React.Fragment>
    );
}
