"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
    Box,
    Paper,
    Avatar,
    Typography,
    IconButton,
    TextField,
    Badge,
    CircularProgress,
    Dialog,
    DialogTitle,
    DialogContent,
    Tabs,
    Tab,
    List,
    ListItem,
    ListItemAvatar,
    ListItemText,
    Menu,
    MenuItem,
    Button,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import DoneIcon from "@mui/icons-material/Done";
import ScheduleIcon from "@mui/icons-material/Schedule";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ForwardIcon from "@mui/icons-material/Forward";
import PushPinIcon from "@mui/icons-material/PushPin";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import CloseIcon from "@mui/icons-material/Close";
import SendIcon from "@mui/icons-material/Send";
import VideocamIcon from "@mui/icons-material/Videocam";
import PhoneIcon from "@mui/icons-material/Phone";
import { EditMessagePayload, EmotionType, MessageEditedEvent, MessageReactedEvent, ReactMessagePayload } from "@/types/chat";
import { Popover } from "@mui/material";
import InsertPhotoIcon from "@mui/icons-material/InsertPhoto";
import EmojiEmotionsIcon from "@mui/icons-material/EmojiEmotions";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import ReplyIcon from "@mui/icons-material/Reply";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import GroupAddOutlinedIcon from "@mui/icons-material/GroupAddOutlined";
import LockIcon from "@mui/icons-material/Lock";
import SearchIcon from "@mui/icons-material/Search";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import BoltIcon from "@mui/icons-material/Bolt";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import CloudQueueIcon from "@mui/icons-material/CloudQueue";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import PeopleIcon from "@mui/icons-material/People";
import GroupsIcon from "@mui/icons-material/Groups";
import FolderIcon from "@mui/icons-material/Folder";
import ViewModuleIcon from "@mui/icons-material/ViewModule";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import DescriptionIcon from "@mui/icons-material/Description";
import ImageIcon from "@mui/icons-material/Image";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFile";
import { useChatByConversationId } from "@/queries/useChatQueries";

import data from '@emoji-mart/data';
import Picker from '@emoji-mart/react';
import { MessageResponse, SendMessagePayload } from "@/types/chat";
import { formatTime } from "@/utils/formatDate";
import { useSocket } from "@/contexts/SocketContext";
import { useQueryClient, InfiniteData } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';
import { MessagesResponse, chatService } from "@/services/chat.service";
import { useOnlineStatusStore, formatLastActiveDetailed } from "@/stores/useOnlineStatusStore";
import NewChatInfoSidebar from "./NewChatInfoSidebar";
import { getThemeById } from "@/constants/chatThemes";
import { uploadService } from "@/services/upload.service";
import { relationshipService } from "@/services/relationship.service";
import { ConversationResponseData } from "@/types/conversation";
import { useRouter } from "next/navigation";
import RecallMessageModal, { RecallType } from "./RecallMessageModal";
import Image from "next/image";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Download from "yet-another-react-lightbox/plugins/download";
import Counter from "yet-another-react-lightbox/plugins/counter";
import "yet-another-react-lightbox/plugins/counter.css";
import dynamic from "next/dynamic";
import DOMPurify from "dompurify";
import CreatePollDialog from "@/components/shared/CreatePollDialog";
import CreateGroupDialog from "@/components/shared/CreateGroupDialog";
import PollIcon from "@mui/icons-material/Poll";
import SearchMessages from "./SearchMessages";
import AddMemberDialog from "@/components/shared/AddMemberDialog";
import ForwardMessageDialog from "./ForwardMessageDialog";
import { getAvatarFallback, normalizeAvatarUrl } from "@/utils/avatarFallback";

const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });


const EMOJI_MAP: Record<EmotionType, string> = {
    LIKE: '👍',
    LOVE: '❤️',
    FUNNY: '😆',
    SAD: '😢',
    ANGRY: '😠',
    WOW: '😮',
};
const EMOJI_LIST: EmotionType[] = ['LIKE', 'LOVE', 'FUNNY', 'SAD', 'ANGRY', 'WOW'];

// Helper function để format file size
const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

// Helper function để fix URL cho raw files từ Cloudinary
const fixCloudinaryRawUrl = (url: string): string => {
    // Nếu URL là từ Cloudinary và chưa có fl_attachment, thêm vào
    if (url.includes('cloudinary.com') && url.includes('/raw/upload/') && !url.includes('fl_attachment')) {
        return url.replace('/upload/', '/upload/fl_attachment/');
    }
    return url;
};

// Helper function để download file với tên tùy chỉnh
const downloadFileWithCustomName = async (url: string, fileName: string) => {
    try {
        // Fix URL nếu cần
        const fixedUrl = fixCloudinaryRawUrl(url);

        // Fetch file
        const response = await fetch(fixedUrl);
        console.log("responseee", response);

        const blob = await response.blob();
        console.log("response after blob", blob);

        // Tạo download link
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = decodeURIComponent(fileName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        // Cleanup
        window.URL.revokeObjectURL(blobUrl);
    } catch (error) {
        console.error('Download failed:', error);
        // Fallback to window.open
        window.open(fixCloudinaryRawUrl(url), '_blank', 'noopener,noreferrer');
    }
};

// Helper function để lấy file icon dựa trên extension
const getFileIcon = (fileName: string, mediaType?: string) => {
    const extension = fileName.split('.').pop()?.toLowerCase();

    if (mediaType === 'IMAGE') {
        return <ImageIcon sx={{ fontSize: 32, color: '#1877f2' }} />;
    }

    switch (extension) {
        case 'pdf':
            return <PictureAsPdfIcon sx={{ fontSize: 32, color: '#dc2626' }} />;
        case 'doc':
        case 'docx':
            return <DescriptionIcon sx={{ fontSize: 32, color: '#2563eb' }} />;
        case 'csv':
        case 'xls':
        case 'xlsx':
            return <DescriptionIcon sx={{ fontSize: 32, color: '#16a34a' }} />;
        default:
            return <InsertDriveFileIcon sx={{ fontSize: 32, color: '#6b7280' }} />;
    }
};

// Helper component để render avatar nhóm tổng hợp
const getParticipantAvatarData = (participant: {
    user: {
        _id: string;
        avatar?: string;
        firstName?: string;
        lastName?: string;
        username?: string;
    };
}) => {
    const avatar = normalizeAvatarUrl(participant.user.avatar);
    const fallback = getAvatarFallback({
        firstName: participant.user.firstName,
        lastName: participant.user.lastName,
        username: participant.user.username,
        seed: participant.user._id,
    });

    return { avatar, fallback };
};

const GroupAvatarComposite = ({ participants, size = 40 }: {
    participants: Array<{
        user: {
            _id: string;
            avatar?: string;
            firstName?: string;
            lastName?: string;
            username?: string;
        };
    }>;
    size?: number;
}) => {
    // Hiển thị TẤT CẢ thành viên (bao gồm cả user)
    const allParticipants = participants;
    const itemSize = size / 2 - 2;

    // 2 người: 2 góc
    if (allParticipants.length === 2) {
        const positions = [
            { top: 0, left: 0 },
            { bottom: 0, right: 0 },
        ];
        return (
            <Box sx={{ position: 'relative', width: size, height: size }}>
                {allParticipants.map((p, idx) => {
                    const { avatar, fallback } = getParticipantAvatarData(p);

                    return (
                        <Avatar
                            key={p.user._id}
                            src={avatar || undefined}
                            sx={{
                                width: itemSize,
                                height: itemSize,
                                position: 'absolute',
                                ...positions[idx],
                                border: '2px solid white',
                                boxSizing: 'content-box',
                                bgcolor: avatar ? 'transparent' : fallback.backgroundColor,
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: itemSize * 0.45,
                            }}
                        >
                            {!avatar && fallback.initials}
                        </Avatar>
                    );
                })}
            </Box>
        );
    }

    // 3 người: 3 góc tam giác
    if (allParticipants.length === 3) {
        const positions = [
            { top: 0, left: '50%', transform: 'translateX(-50%)' },
            { bottom: 0, left: 0 },
            { bottom: 0, right: 0 },
        ];
        return (
            <Box sx={{ position: 'relative', width: size, height: size }}>
                {allParticipants.map((p, idx) => {
                    const { avatar, fallback } = getParticipantAvatarData(p);

                    return (
                        <Avatar
                            key={p.user._id}
                            src={avatar || undefined}
                            sx={{
                                width: itemSize,
                                height: itemSize,
                                position: 'absolute',
                                ...positions[idx],
                                border: '2px solid white',
                                boxSizing: 'content-box',
                                bgcolor: avatar ? 'transparent' : fallback.backgroundColor,
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: itemSize * 0.45,
                            }}
                        >
                            {!avatar && fallback.initials}
                        </Avatar>
                    );
                })}
            </Box>
        );
    }

    // 4 người: 4 góc, đủ 4 avatar
    if (allParticipants.length === 4) {
        const positions = [
            { top: 0, left: 0 },
            { top: 0, right: 0 },
            { bottom: 0, left: 0 },
            { bottom: 0, right: 0 },
        ];
        return (
            <Box sx={{ position: 'relative', width: size, height: size }}>
                {allParticipants.map((p, idx) => {
                    const { avatar, fallback } = getParticipantAvatarData(p);

                    return (
                        <Avatar
                            key={p.user._id}
                            src={avatar || undefined}
                            sx={{
                                width: itemSize,
                                height: itemSize,
                                position: 'absolute',
                                ...positions[idx],
                                border: '2px solid white',
                                boxSizing: 'content-box',
                                bgcolor: avatar ? 'transparent' : fallback.backgroundColor,
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: itemSize * 0.45,
                            }}
                        >
                            {!avatar && fallback.initials}
                        </Avatar>
                    );
                })}
            </Box>
        );
    }

    // 5+ người: 4 góc, 3 avatar + số còn lại
    const positions = [
        { top: 0, left: 0 },
        { top: 0, right: 0 },
        { bottom: 0, left: 0 },
        { bottom: 0, right: 0 },
    ];
    const remaining = allParticipants.length - 3;

    return (
        <Box sx={{ position: 'relative', width: size, height: size }}>
            {allParticipants.slice(0, 3).map((p, idx) => {
                const { avatar, fallback } = getParticipantAvatarData(p);

                return (
                    <Avatar
                        key={p.user._id}
                        src={avatar || undefined}
                        sx={{
                            width: itemSize,
                            height: itemSize,
                            position: 'absolute',
                            ...positions[idx],
                            border: '2px solid white',
                            boxSizing: 'content-box',
                            bgcolor: avatar ? 'transparent' : fallback.backgroundColor,
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: itemSize * 0.45,
                        }}
                    >
                        {!avatar && fallback.initials}
                    </Avatar>
                );
            })}
            {/* Góc thứ 4: số còn lại */}
            <Box
                sx={{
                    position: 'absolute',
                    ...positions[3],
                    width: itemSize,
                    height: itemSize,
                    borderRadius: '50%',
                    bgcolor: '#e4e6eb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid white',
                    boxSizing: 'content-box',
                    fontSize: itemSize * 0.5,
                    fontWeight: 600,
                    color: '#050505',
                }}
            >
                +{remaining}
            </Box>
        </Box>
    );
};
export enum MessageType {
    TEXT = 'TEXT',
    IMAGE = 'IMAGE',
    VIDEO = 'VIDEO',
    FILE = 'FILE',
    SYSTEM = 'SYSTEM',
    POST = 'POST',
    STORY_REPLY = 'STORY_REPLY',
    CHATBOT = 'CHATBOT',
    CALL = 'CALL',
    POLL = 'POLL',
    EMOJI = 'EMOJI',
    SHARE_GROUP = 'SHARE_GROUP',
}

export enum CallStatus {
    MISSED = 'MISSED',
    CANCELLED = 'CANCELLED',
    REJECTED = 'REJECTED',
    ENDED = 'ENDED',
}

// Small helper component to render join group URL messages as Zalo-style cards
function JoinGroupCard({ link }: { link: string }) {
    return (
        <Paper
            onClick={() => window.open(link, '_blank', 'noopener')}
            sx={{ width: 300, borderRadius: 3, overflow: 'hidden', cursor: 'pointer', boxShadow: '0 2px 12px rgba(0,0,0,0.14)', '&:hover': { boxShadow: '0 4px 20px rgba(0,0,0,0.2)' }, transition: 'box-shadow 0.2s' }}
        >
            <Box sx={{ background: 'linear-gradient(135deg, #0068ff 0%, #00c6ff 100%)', display: 'flex', alignItems: 'center', gap: 2, px: 2.5, py: 2.5 }}>
                <Box sx={{ width: 56, height: 56, borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <GroupsIcon sx={{ color: 'white', fontSize: 32 }} />
                </Box>
                <Box sx={{ minWidth: 2 }}>
                    <Typography fontSize={16} fontWeight={700} color="white" sx={{ wordBreak: 'break-word', lineHeight: 1.3 }}>Nhóm</Typography>
                    <Typography fontSize={13} color="rgba(255,255,255,0.85)" sx={{ mt: 0.5 }}>Bấm vào đây để tham gia nhóm</Typography>
                </Box>
            </Box>
            <Box sx={{ bgcolor: '#f0f4ff', px: 2, py: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography fontSize={14} fontWeight={600} color="#0068ff">Tham gia nhóm</Typography>
            </Box>
        </Paper>
    );
}

export default function AreaChatMessages({ selectedConversation, userId, onVideoCall }: {
    selectedConversation: ConversationResponseData,
    userId: string,
    onVideoCall: () => void;
}) {
    const { socketChat } = useSocket();

    // Computed helpers from ConversationResponseData
    const otherParticipant = useMemo(() =>
        selectedConversation.participants.find(p => p.user._id !== userId),
        [selectedConversation.participants, userId]
    );
    const displayName = useMemo(() => {
        if (selectedConversation.type === 'GROUP') return selectedConversation.nickname || 'Nhóm chat';
        if (selectedConversation.type === 'ALONE') return 'My Document';
        const u = otherParticipant?.user;
        return `${u?.firstName || ''} ${u?.lastName || ''}`.trim() || u?.username || '';
    }, [selectedConversation.type, selectedConversation.nickname, otherParticipant]);
    const otherId = otherParticipant?.user._id || '';
    const displayAvatar = useMemo(() => {
        if (selectedConversation.type === 'ALONE') return '';
        if (selectedConversation.type === 'GROUP') return normalizeAvatarUrl(selectedConversation.avatar);
        const u = otherParticipant?.user;
        return normalizeAvatarUrl(u?.avatar);
    }, [selectedConversation.type, selectedConversation.avatar, otherParticipant]);

    const directFallbackAvatar = useMemo(
        () => getAvatarFallback({
            firstName: otherParticipant?.user?.firstName,
            lastName: otherParticipant?.user?.lastName,
            username: otherParticipant?.user?.username,
            seed: otherParticipant?.user?._id,
        }),
        [otherParticipant],
    );

    const groupHeaderAvatar = useMemo(
        () => normalizeAvatarUrl(selectedConversation.avatar),
        [selectedConversation.avatar],
    );

    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
    const [editContent, setEditContent] = useState<string>('');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [quickReaction, setQuickReaction] = useState(selectedConversation.quickReaction || '👍');
    const [chatThemeId, setChatThemeId] = useState(selectedConversation.theme || 'default');
    const chatTheme = getThemeById(chatThemeId);
    const [reactionAnchor, setReactionAnchor] = useState<{
        element: HTMLElement | null;
        messageId: string | null;
    }>({ element: null, messageId: null });

    // State cho modal danh sách người react
    const [reactionDetailOpen, setReactionDetailOpen] = useState(false);
    const [selectedMessageReactions, setSelectedMessageReactions] = useState<{
        messageId: string;
        emotions: { userId: string; emotionType: EmotionType }[];
    } | null>(null);
    const [activeTab, setActiveTab] = useState<'ALL' | EmotionType>('ALL');
    const fileInputRef = useRef<HTMLInputElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    // State cho emoji picker
    const [emojiPickerAnchor, setEmojiPickerAnchor] = useState<HTMLElement | null>(null);
    const emojiPickerOpen = Boolean(emojiPickerAnchor);
    const [emojiPickerTab, setEmojiPickerTab] = useState<'STICKER' | 'EMOJI'>('EMOJI');
    // State cho emoji picker cho reaction
    const [reactionEmojiPickerOpen, setReactionEmojiPickerOpen] = useState(false);
    // State cho dialog thêm bạn vào nhóm
    const [addMemberDialogOpen, setAddMemberDialogOpen] = useState(false);
    const [friendsList, setFriendsList] = useState<{ _id: string; avatar?: string; firstName?: string; lastName?: string; username: string }[]>([]);
    // State cho dialog tạo nhóm
    const [createGroupDialogOpen, setCreateGroupDialogOpen] = useState(false);
    const router = useRouter();
    // State cho menu 3 chấm
    const [menuAnchor, setMenuAnchor] = useState<{
        element: HTMLElement | null;
        message: MessageResponse | null;
    }>({ element: null, message: null });

    // State cho recall message modal
    const [recallMessageModalOpen, setRecallMessageModalOpen] = useState(false);
    const [recallMessageId, setRecallMessageId] = useState<string | null>(null);
    const [recallMessageSenderId, setRecallMessageSenderId] = useState<string | null>(null);
    const [forwardDialogOpen, setForwardDialogOpen] = useState(false);
    const [forwardMessage, setForwardMessage] = useState<MessageResponse | null>(null);

    // State for confirm dialogs (leave group / delete history)
    const [leaveGroupDialogOpen, setLeaveGroupDialogOpen] = useState(false);
    const [deleteHistoryDialogOpen, setDeleteHistoryDialogOpen] = useState(false);
    const [isLeavingGroup, setIsLeavingGroup] = useState(false);
    const [isDeletingHistory, setIsDeletingHistory] = useState(false);

    // State cho lightbox
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [lightboxImages, setLightboxImages] = useState<{ src: string }[]>([]);
    const [lightboxIndex, setLightboxIndex] = useState(0);

    // State for highlighted search message
    const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

    // Track when menu was opened to check message edit/delete eligibility
    const [menuOpenTime, setMenuOpenTime] = useState<number>(0);

    // State for pinned message
    const [pinnedMessage, setPinnedMessage] = useState<MessageResponse | null>(null);
    const [isPinning, setIsPinning] = useState(false);
    const [pinMenuAnchor, setPinMenuAnchor] = useState<HTMLElement | null>(null);

    // Poll state
    const [createPollDialogOpen, setCreatePollDialogOpen] = useState(false);

    // Toolbar "..." more menu
    const [moreMenuAnchor, setMoreMenuAnchor] = useState<HTMLElement | null>(null);

    // Track if we jumped to a search result (showing historical messages, not latest)


    const queryClient = useQueryClient();
    const virtuosoRef = useRef<VirtuosoHandle>(null);
    const isAtBottomRef = useRef(true);

    // State for quick reaction button press-hold
    const [quickReactionSize, setQuickReactionSize] = useState(24);
    const [isHoldingQuickReaction, setIsHoldingQuickReaction] = useState(false);
    const isHoldingQuickReactionRef = useRef(false); // Ref to avoid stale closure
    const quickReactionIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const quickReactionStartTimeRef = useRef<number>(0);
    // FIFO queue of pending optimistic temp IDs for own messages
    const pendingOptimisticIdsRef = useRef<string[]>([]);
    const MIN_EMOJI_SIZE = 24;
    const MAX_EMOJI_SIZE = 64;

    // Get real-time online status - just read from store
    const onlineUsers = useOnlineStatusStore(state => state.onlineUsers);

    const {
        data: chatData,
        fetchPreviousPage,
        hasPreviousPage,
        isFetchingPreviousPage,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading
    } = useChatByConversationId(selectedConversation._id);

    const [newMessage, setNewMessage] = useState("");
    const [richTextMode, setRichTextMode] = useState(false);
    const [richTextContent, setRichTextContent] = useState("");
    const [replyMsg, setReplyMsg] = useState<MessageResponse | null>(null);

    // @ Mention state
    const [mentionOpen, setMentionOpen] = useState(false);
    const [mentionFilter, setMentionFilter] = useState("");
    const [mentionAnchorEl, setMentionAnchorEl] = useState<HTMLElement | null>(null);
    const [mentionCursorPos, setMentionCursorPos] = useState(0);
    const messageInputRef = useRef<HTMLInputElement>(null);
    // Track active mentions in the message: { _id, name, displayText }
    const mentionsRef = useRef<Array<{ _id: string; name: string; displayText: string }>>([]);

    // Get active participants for mention (excluding self)
    const mentionParticipants = useMemo(() => {
        if (selectedConversation.type !== 'GROUP') return [];
        return (selectedConversation.participants || [])
            .filter(p => p.user._id !== userId && !p.kickedAt && !p.leftAt)
            .map(p => ({
                _id: p.user._id,
                name: `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() || p.user.username || 'User',
                avatar: p.user.avatar,
            }));
    }, [selectedConversation.participants, selectedConversation.type, userId]);

    // Filter mention results
    const filteredMentions = useMemo(() => {
        const query = mentionFilter.toLowerCase();
        const results = mentionParticipants.filter(p =>
            p.name.toLowerCase().includes(query)
        );
        // Add @All option at top
        if ('all'.includes(query) || 'tất cả'.includes(query)) {
            results.unshift({ _id: 'ALL', name: '@All', avatar: undefined });
        }
        return results;
    }, [mentionFilter, mentionParticipants]);

    const handleMentionSelect = useCallback((mention: { _id: string; name: string }) => {
        // Find the @ symbol position and replace @filter with @Name
        const beforeAt = newMessage.slice(0, mentionCursorPos);
        const lastAtIndex = beforeAt.lastIndexOf('@');
        if (lastAtIndex === -1) return;

        const displayText = mention._id === 'ALL' ? '@All' : `@${mention.name}`;
        const before = newMessage.slice(0, lastAtIndex);
        const after = newMessage.slice(mentionCursorPos);
        const updated = before + displayText + ' ' + after;

        // Track this mention for encoding when sending
        mentionsRef.current.push({
            _id: mention._id,
            name: mention.name,
            displayText,
        });

        setNewMessage(updated);
        setMentionOpen(false);
        setMentionFilter("");

        // Focus back to input
        setTimeout(() => {
            messageInputRef.current?.focus();
        }, 50);
    }, [newMessage, mentionCursorPos]);

    const handleMessageInputChange = useCallback((value: string, cursorPos?: number) => {
        setNewMessage(value);
        const pos = cursorPos ?? value.length;
        setMentionCursorPos(pos);

        // Check if we should show mention popup
        if (selectedConversation.type === 'GROUP') {
            const textBeforeCursor = value.slice(0, pos);
            const lastAtIndex = textBeforeCursor.lastIndexOf('@');
            if (lastAtIndex !== -1) {
                const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
                // Only show if @ is at start or preceded by space, and no space in filter
                const charBeforeAt = lastAtIndex > 0 ? value[lastAtIndex - 1] : ' ';
                if ((charBeforeAt === ' ' || charBeforeAt === '\n' || lastAtIndex === 0) && !textAfterAt.includes(' ')) {
                    setMentionFilter(textAfterAt);
                    setMentionOpen(true);
                    return;
                }
            }
        }
        setMentionOpen(false);
        setMentionFilter("");
    }, [selectedConversation.type]);

    // Encode mentions in message content: replace @DisplayName with @[userId:displayName]
    const encodeMentions = useCallback((text: string) => {
        let encoded = text;
        // Sort mentions by displayText length descending to avoid partial replacements
        const sorted = [...mentionsRef.current].sort((a, b) => b.displayText.length - a.displayText.length);
        for (const m of sorted) {
            const encoded_mention = m._id === 'ALL'
                ? '@[ALL:All]'
                : `@[${m._id}:${m.name}]`;
            // Replace all occurrences of the displayText
            encoded = encoded.split(m.displayText).join(encoded_mention);
        }
        mentionsRef.current = [];
        return encoded;
    }, []);

    // Real-time status from store
    const otherUserStatus = useMemo(() => {
        const storeStatus = onlineUsers[otherId];
        if (storeStatus) {
            return {
                isOnline: storeStatus.isOnline,
                lastActive: storeStatus.lastActive
            };
        }
        const otherUser = otherParticipant?.user;
        return {
            isOnline: otherUser?.status === 'ACTIVE',
            lastActive: otherUser?.lastActive
        };
    }, [onlineUsers, otherId, otherParticipant]);

    // Status display text
    const statusText = useMemo(() => {
        if (otherUserStatus.isOnline) {
            return 'Đang hoạt động';
        }
        return formatLastActiveDetailed(otherUserStatus.lastActive);
    }, [otherUserStatus]);

    const resolveSenderId = useCallback((senderId: unknown): string => {
        if (!senderId) return '';
        if (typeof senderId === 'string') return senderId;
        if (typeof senderId === 'object' && senderId !== null) {
            const senderObj = senderId as { _id?: string; toString?: () => string };
            return senderObj._id?.toString() || senderObj.toString?.() || '';
        }
        return String(senderId);
    }, []);

    const getSenderDisplayName = useCallback((senderId: unknown): string => {
        const senderIdStr = resolveSenderId(senderId);
        if (!senderIdStr) return 'Ai đó';
        if (senderIdStr === userId) return 'Bạn';

        const sender = selectedConversation.participants?.find(
            (participant) => participant.user._id === senderIdStr
        );

        if (sender?.user) {
            return `${sender.user.firstName || ''} ${sender.user.lastName || ''}`.trim()
                || sender.user.username
                || 'Ai đó';
        }

        return displayName || 'Ai đó';
    }, [resolveSenderId, userId, selectedConversation.participants, displayName]);

    const getForwardedLabel = useCallback((message: MessageResponse): string => {
        const originalSenderId = (message as any).originalSenderId;
        if (originalSenderId) {
            const origId = typeof originalSenderId === 'object' ? originalSenderId._id : originalSenderId;
            if (origId === userId) return 'Chuyển tiếp từ bạn';
            if (typeof originalSenderId === 'object' && originalSenderId.firstName) {
                return `Chuyển tiếp từ ${originalSenderId.firstName} ${originalSenderId.lastName || ''}`.trim();
            }
            const origName = getSenderDisplayName(origId);
            if (origName && origName !== 'Bạn') return `Chuyển tiếp từ ${origName}`;
        }
        const senderName = getSenderDisplayName(message.senderId);
        if (senderName === 'Bạn') return 'Bạn đã chuyển tiếp 1 tin nhắn';
        return `${senderName} đã chuyển tiếp 1 tin nhắn`;
    }, [getSenderDisplayName, userId]);

    const getMessageAvatarData = useCallback((senderId: string) => {
        if (selectedConversation.type !== 'GROUP') {
            return {
                avatarUrl: displayAvatar,
                fallback: directFallbackAvatar,
            };
        }

        const sender = selectedConversation.participants?.find((participant) => participant.user._id === senderId)?.user;
        const avatarUrl = normalizeAvatarUrl(sender?.avatar);
        const fallback = getAvatarFallback({
            firstName: sender?.firstName,
            lastName: sender?.lastName,
            username: sender?.username,
            seed: sender?._id || senderId || selectedConversation._id,
        });

        return { avatarUrl, fallback };
    }, [selectedConversation.type, selectedConversation.participants, selectedConversation._id, displayAvatar, directFallbackAvatar]);

    // Check if user is still active member of the group (not kicked/left)
    const isActiveMember = useMemo(() => {
        if (selectedConversation.type !== 'GROUP') return true;
        const myParticipant = selectedConversation.participants?.find(
            p => p.user._id === userId
        );
        if (!myParticipant) return false;
        return !myParticipant.leftAt && !myParticipant.kickedAt;
    }, [selectedConversation.type, selectedConversation.participants, userId]);

    // Check if user is the group creator
    const isGroupCreator = useMemo(() => {
        return selectedConversation.type === 'GROUP' && selectedConversation.creator === userId;
    }, [selectedConversation.type, selectedConversation.creator, userId]);

    // Flatten all pages into single array of messages
    const pages = chatData?.pages;
    const allMessages = useMemo(() => {
        if (!pages) return [];
        const messages: MessageResponse[] = [];
        pages.forEach(page => {
            messages.push(...page.data);
        });
        return messages;
    }, [pages]);

    // Find the absolute last message sent by the current user to display their read/delivered status
    const lastOwnMessageId = useMemo(() => {
        if (!allMessages || allMessages.length === 0) return null;
        for (let i = allMessages.length - 1; i >= 0; i--) {
            const m = allMessages[i];
            const sId = resolveSenderId(m.senderId);
            if (sId === userId) return m._id;
        }
        return null;
    }, [allMessages, userId, resolveSenderId]);    // Calculate firstItemIndex for Virtuoso's prepended items support
    // When pages are prepended (older messages), firstItemIndex decreases
    const firstItemIndex = useMemo(() => {
        if (!chatData?.pageParams || chatData.pageParams.length <= 1) return 10000;
        // Find the index of the initial page (pageParam === undefined)
        const initialPageIdx = chatData.pageParams.findIndex(p => p === undefined);
        if (initialPageIdx <= 0) return 10000;
        // Count messages in all prepended pages (before initial page)
        const totalPrepended = chatData.pages
            .slice(0, initialPageIdx)
            .reduce((sum, page) => sum + page.data.length, 0);
        return 10000 - totalPrepended;
    }, [chatData?.pages, chatData?.pageParams]);

    // Scroll to bottom after initial data loads (ensures poll and latest messages are visible)
    const hasScrolledRef = useRef(false);
    useEffect(() => {
        if (!isLoading && allMessages.length > 0 && !hasScrolledRef.current) {
            hasScrolledRef.current = true;
            // Use requestAnimationFrame to ensure Virtuoso has rendered items
            requestAnimationFrame(() => {
                setTimeout(() => {
                    virtuosoRef.current?.scrollToIndex({ index: 'LAST', behavior: 'auto' });
                }, 100);
            });
        }
    }, [isLoading, allMessages.length]);

    // Handle search result click — scroll to message and highlight
    // Uses getMessagesAround to load messages centered on the target for free scrolling
    const pendingScrollRef = useRef<string | null>(null);

    const handleSearchMessageClick = useCallback(async (messageId: string) => {
        // First check if already loaded
        const index = allMessages.findIndex(m => m._id === messageId);
        if (index !== -1) {
            virtuosoRef.current?.scrollToIndex({ index, behavior: 'auto', align: 'center' });
            setHighlightedMessageId(messageId);
            setTimeout(() => setHighlightedMessageId(null), 2500);
            return;
        }

        // Not loaded — fetch messages around the target
        try {
            const result = await chatService.getMessagesAround(
                selectedConversation._id,
                messageId,
                40
            );

            if (!result?.data?.length) {
                toast.error("Không tìm thấy tin nhắn trong lịch sử");
                return;
            }

            // Replace the query data with centered messages
            // Include hasMoreAfter so bi-directional pagination works
            const aroundPage: MessagesResponse = {
                data: result.data,
                pagination: {
                    page: 1,
                    limit: result.data.length,
                    total: result.pagination.total,
                    hasMore: result.pagination.hasMoreBefore,
                    hasMoreAfter: result.pagination.hasMoreAfter,
                },
            };

            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                {
                    pages: [aroundPage],
                    pageParams: [undefined], // initial page param
                }
            );

            // Set pending scroll to fire once new data renders
            pendingScrollRef.current = messageId;
        } catch {
            toast.error("Không thể tải tin nhắn");
        }
    }, [allMessages, selectedConversation._id, queryClient]);

    // Watch for pending scroll target in loaded messages
    useEffect(() => {
        const pendingId = pendingScrollRef.current;
        if (!pendingId) return;
        const index = allMessages.findIndex(m => m._id === pendingId);
        if (index !== -1) {
            // Found the message — scroll to it
            pendingScrollRef.current = null;
            setTimeout(() => {
                virtuosoRef.current?.scrollToIndex({ index, behavior: 'auto', align: 'center' });
                setHighlightedMessageId(pendingId);
                setTimeout(() => setHighlightedMessageId(null), 2500);
            }, 100);
        }
    }, [allMessages]);

    // Reset scroll flag when conversation changes
    useEffect(() => {
        hasScrolledRef.current = false;
        pendingOptimisticIdsRef.current = [];
    }, [selectedConversation._id]);

    type MessageEmitAck = {
        success?: boolean;
        error?: string;
        onlyAdminCanChat?: boolean;
        isBlocked?: boolean;
    };

    const removeOptimisticMessageById = useCallback((tempId: string) => {
        // Remove from FIFO queue as well
        pendingOptimisticIdsRef.current = pendingOptimisticIdsRef.current.filter(id => id !== tempId);
        queryClient.setQueryData<InfiniteData<MessagesResponse>>(
            [QUERY_KEYS.CHATS, selectedConversation._id],
            (oldData) => {
                if (!oldData) return oldData;
                return {
                    ...oldData,
                    pages: oldData.pages.map((page) => ({
                        ...page,
                        data: page.data.filter((m) => m._id !== tempId),
                    })),
                };
            }
        );
    }, [queryClient, selectedConversation._id]);

    const emitMessageWithAck = useCallback(
        (payload: SendMessagePayload, onRejected?: (error: string) => void) => {
            if (!socketChat) return;

            socketChat.emit("message", payload, (ack?: MessageEmitAck) => {
                if (ack?.success === false) {
                    const errorMessage = ack.error || "Không thể gửi tin nhắn";
                    if (onRejected) {
                        onRejected(errorMessage);
                        return;
                    }
                    toast.error(errorMessage);
                }
            });
        },
        [socketChat]
    );

    /**
     * Handle chọn file / hình ảnh từ input.
     * Yêu cầu: chọn xong là gửi luôn, không cần bấm nút gửi nữa.
     */
    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;

        if (!socketChat || !files || files.length === 0) return;

        try {
            const fileArray = Array.from(files);

            // Reset input so same file can be selected again (AFTER copying FileList)
            e.target.value = '';

            // Determine message type from first file
            const firstFile = fileArray[0];
            const isImage = firstFile.type.startsWith('image/');
            const isVideo = firstFile.type.startsWith('video/');
            const placeholderType = isImage ? 'IMAGE' : isVideo ? 'VIDEO' : 'FILE';

            // Create optimistic placeholder message with local file previews
            const tempId = `temp_upload_${Date.now()}`;
            const placeholderAttachments = fileArray.map((f) => ({
                url: f.type.startsWith('image/') ? URL.createObjectURL(f) : '',
                fileName: f.name,
                fileSize: f.size,
                mediaType: (f.type.startsWith('image/') ? 'IMAGE' : f.type.startsWith('video/') ? 'VIDEO' : 'RAW') as 'IMAGE' | 'VIDEO' | 'RAW',
            }));

            const placeholderMsg: MessageResponse = {
                _id: tempId,
                conversationId: selectedConversation._id,
                senderId: userId,
                type: placeholderType,
                content: placeholderType === 'IMAGE' ? '📷 Đang tải ảnh...' : placeholderType === 'VIDEO' ? '🎬 Đang tải video...' : '📎 Đang tải file...',
                attachments: placeholderAttachments,
                status: 'SENT',
                createdAt: new Date(),
                _isUploading: true,
            } as MessageResponse & { _isUploading?: boolean };

            // Inject placeholder into chat cache
            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const newPages = [...oldData.pages];
                    const lastIndex = newPages.length - 1;
                    newPages[lastIndex] = {
                        ...newPages[lastIndex],
                        data: [...newPages[lastIndex].data, placeholderMsg],
                    };
                    return { ...oldData, pages: newPages };
                }
            );

            // Scroll to bottom to show placeholder
            setTimeout(() => {
                virtuosoRef.current?.scrollToIndex({ index: 'LAST', behavior: 'auto' });
            }, 50);

            // Upload files to Cloudinary
            const uploadResults = await uploadService.uploadMultiple(fileArray);

            if (!uploadResults || uploadResults.length === 0) {
                // Remove placeholder on failure
                queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                    [QUERY_KEYS.CHATS, selectedConversation._id],
                    (oldData) => {
                        if (!oldData) return oldData;
                        return {
                            ...oldData,
                            pages: oldData.pages.map(page => ({
                                ...page,
                                data: page.data.filter(m => m._id !== tempId),
                            })),
                        };
                    }
                );
                toast.error('Upload thất bại');
                return;
            }

            // Remove placeholder from cache (server message will arrive via socket)
            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) return oldData;
                    return {
                        ...oldData,
                        pages: oldData.pages.map(page => ({
                            ...page,
                            data: page.data.filter(m => m._id !== tempId),
                        })),
                    };
                }
            );

            // Determine type from upload results
            const firstMediaType = uploadResults[0]?.mediaType;
            const messageType = firstMediaType === "IMAGE" ? "IMAGE" : firstMediaType === "VIDEO" ? "VIDEO" : "FILE";

            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type: messageType,
                content: newMessage || (messageType === "IMAGE" ? "📷 Hình ảnh" : messageType === "VIDEO" ? "🎬 Video" : "📎 File đính kèm"),
                attachments: uploadResults
                    .filter((r) => r && r.url)
                    .map((r) => ({
                        url: r.url,
                        fileName: r.fileName,
                        fileSize: r.fileSize,
                        mediaType: r.mediaType,
                    })),
            };

            emitMessageWithAck(payload, (errorMessage) => {
                toast.error(errorMessage);
            });
            setNewMessage("");

            // Revoke object URLs to free memory
            placeholderAttachments.forEach(a => {
                if (a.url.startsWith('blob:')) URL.revokeObjectURL(a.url);
            });
        } catch (error) {
            console.error("Upload failed:", error);
            toast.error('Upload thất bại, vui lòng thử lại');
        }
    };

    // Join conversation room and mark as read
    useEffect(() => {
        if (!socketChat || !selectedConversation._id) return;

        socketChat.emit("room", { conversationId: selectedConversation._id });

        // Mark conversation as read when opening
        socketChat.emit("conversation:markRead", { conversationId: selectedConversation._id });

        return () => {
            // No leave event in backend, just clean up
        };
    }, [socketChat, selectedConversation._id]);

    // Sync state when switching conversations
    useEffect(() => {
        const setUpSettings = () => {
            setQuickReaction(selectedConversation.quickReaction || '👍');
        };
        setUpSettings();
    }, [selectedConversation._id, selectedConversation.theme, selectedConversation.quickReaction]);

    // Fetch pinned message when conversation changes
    useEffect(() => {
        const fetchPinnedMessage = async () => {
            if (!socketChat || !selectedConversation._id) return;

            // Try to get from conversation data first
            if (selectedConversation.pinnedMessage) {
                // Need to fetch the full message data
                socketChat.emit(
                    "conversation:getPinnedMessage",
                    { conversationId: selectedConversation._id },
                    (response: { success: boolean; pinnedMessage?: MessageResponse }) => {
                        if (response.success && response.pinnedMessage) {
                            setPinnedMessage(response.pinnedMessage);
                        } else {
                            setPinnedMessage(null);
                        }
                    }
                );
            } else {
                setPinnedMessage(null);
            }
        };

        fetchPinnedMessage();
    }, [socketChat, selectedConversation._id, selectedConversation.pinnedMessage]);

    const handleCloseReactions = () => {
        setReactionAnchor({ element: null, messageId: null });
    };
    const handleReact = (emotionType: EmotionType | string) => {
        if (!socketChat || !reactionAnchor.messageId) return;
        const payload: ReactMessagePayload = {
            messageId: reactionAnchor.messageId,
            conversationId: selectedConversation._id,
            emotionType: typeof emotionType === 'string' ? emotionType : emotionType,
        };
        socketChat.emit('message:react', payload);
        handleCloseReactions();
        setReactionEmojiPickerOpen(false);
    }
    const handleMessageReacted = useCallback((data: MessageReactedEvent) => {
        queryClient.setQueryData<InfiniteData<MessagesResponse>>(
            [QUERY_KEYS.CHATS, selectedConversation._id],
            (oldData) => {
                if (!oldData) return oldData;
                const newPages = oldData.pages.map((page) => ({
                    ...page,
                    data: page.data.map((msg) =>
                        msg._id === data.messageId
                            ? { ...msg, emotions: data.emotions }
                            : msg
                    ),
                }));
                return { ...oldData, pages: newPages };
            }
        );
    }, [queryClient, selectedConversation._id]);

    const handleMessageEdited = useCallback((data: MessageEditedEvent) => {
        queryClient.setQueryData<InfiniteData<MessagesResponse>>(
            [QUERY_KEYS.CHATS, selectedConversation._id],
            (oldData) => {
                if (!oldData) return oldData;
                const newPages = oldData.pages.map((page) => ({
                    ...page,
                    data: page.data.map((msg) =>
                        msg._id === data.messageId
                            ? { ...msg, content: data.content, isEdited: true }
                            : msg
                    ),
                }));
                return { ...oldData, pages: newPages };
            }
        );
    }, [queryClient, selectedConversation._id]);

    const handleOpenReactions = (event: React.MouseEvent<HTMLElement>, messageId: string) => {
        setReactionAnchor({ element: event.currentTarget, messageId });
    };

    // Handlers cho modal chi tiết reactions
    const handleOpenReactionDetail = (message: MessageResponse) => {
        if (message.emotions && message.emotions.length > 0) {
            setSelectedMessageReactions({
                messageId: message._id,
                emotions: message.emotions,
            });
            setActiveTab('ALL');
            setReactionDetailOpen(true);
        }
    };

    const handleCloseReactionDetail = () => {
        setReactionDetailOpen(false);
        setSelectedMessageReactions(null);
    };

    // Handler để gỡ reaction
    const handleUnreact = (messageId: string) => {
        if (!socketChat) return;
        socketChat.emit('message:unreact', {
            messageId,
            conversationId: selectedConversation._id,
        });
        handleCloseReactionDetail();
    };
    // Listen for new messages
    useEffect(() => {
        if (!socketChat) return;

        const handleNewMessage = (msg: MessageResponse) => {
            // Only add if message belongs to this conversation
            if (msg.conversationId?.toString() !== selectedConversation._id) return;

            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) {
                        // Mark conversation as read since user is actively viewing the empty/fresh chat
                        socketChat.emit("conversation:markRead", { conversationId: selectedConversation._id });
                        return {
                            pages: [{ data: [msg], pagination: { page: 1, limit: 15, total: 1, hasMore: false, hasMoreAfter: false } }],
                            pageParams: [undefined],
                        };
                    }

                    // Check if message already exists (prevent duplicates)
                    const messageExists = oldData.pages.some(page =>
                        page.data.some(m => m._id === msg._id)
                    );
                    if (messageExists) return oldData;

                    const lastPage = oldData.pages[oldData.pages.length - 1];
                    // If we are currently deep in history (hasMoreAfter is true),
                    // appending a real-time message will break the forward pagination cursor.
                    // We simply ignore it here. It will be loaded when the user scrubs to bottom.
                    if (lastPage.pagination && lastPage.pagination.hasMoreAfter) {
                        return oldData;
                    }

                    // Mark conversation as read because user is viewing the latest messages
                    socketChat.emit("conversation:markRead", { conversationId: selectedConversation._id });

                    // If this is our own message, remove the oldest pending optimistic (temp_*) message (FIFO)
                    const isSelf = resolveSenderId(msg.senderId) === userId;
                    let pages = oldData.pages;
                    if (isSelf) {
                        const nextTempId = pendingOptimisticIdsRef.current.length > 0
                            ? pendingOptimisticIdsRef.current.shift()
                            : undefined;
                        if (nextTempId) {
                            pages = pages.map(page => ({
                                ...page,
                                data: page.data.filter(m => m._id !== nextTempId),
                            }));
                        }
                    }

                    // Add real message to the LAST page
                    const newPages = [...pages];
                    const lastIndex = newPages.length - 1;
                    newPages[lastIndex] = {
                        ...newPages[lastIndex],
                        data: [...newPages[lastIndex].data, msg],
                    };
                    return { ...oldData, pages: newPages };
                }
            );
            // followOutput handles auto-scroll when user is at bottom
        };

        // Listen for quick reaction updates
        const handleQuickReactionUpdated = (data: { conversationId: string; quickReactionEmoji: string }) => {
            if (data.conversationId === selectedConversation._id) {
                setQuickReaction(data.quickReactionEmoji);
            }
        };

        // Listen for theme updates
        const handleThemeUpdated = (data: { conversationId: string; themeId: string }) => {
            if (data.conversationId === selectedConversation._id) {
                setChatThemeId(data.themeId);
            }
        };

        // Listen for member added
        const handleMemberAdded = () => {
            console.log('👥 Member added to conversation');
            // System message will be received via message:new event
            // Conversation data will be updated by parent component
        };

        // Listen for message recalled
        const handleMessageRecalled = (data: { messageId: string; conversationId: string; recallType: RecallType }) => {
            if (data.conversationId === selectedConversation._id) {
                queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                    [QUERY_KEYS.CHATS, selectedConversation._id],
                    (oldData) => {
                        if (!oldData) return oldData;
                        return {
                            ...oldData,
                            pages: oldData.pages.map((page) => ({
                                ...page,
                                data: page.data.map((msg) =>
                                    msg._id === data.messageId
                                        ? {
                                            ...msg,
                                            isRecalled: true,
                                            recallType: data.recallType,
                                            content: data.recallType === 'EVERYONE' ? 'Tin nhắn đã bị thu hồi' : msg.content,
                                        }
                                        : msg
                                ),
                            })),
                        };
                    }
                );
            }
        };

        // Listen for message hidden (SELF recall)
        const handleMessageHidden = (data: { messageId: string; recallType: RecallType; hiddenFor: string }) => {
            if (data.hiddenFor === userId) {
                queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                    [QUERY_KEYS.CHATS, selectedConversation._id],
                    (oldData) => {
                        if (!oldData) return oldData;
                        return {
                            ...oldData,
                            pages: oldData.pages.map((page) => ({
                                ...page,
                                data: page.data.map((msg) =>
                                    msg._id === data.messageId
                                        ? {
                                            ...msg,
                                            isRecalled: true,
                                            recallType: 'SELF',
                                        }
                                        : msg
                                ),
                            })),
                        };
                    }
                );
            }
        };

        // Handle message pinned
        const handleMessagePinned = (data: {
            conversationId: string;
            pinnedMessage: MessageResponse;
            pinnedBy: string;
            pinnedAt: Date;
        }) => {
            if (data.conversationId === selectedConversation._id) {
                setPinnedMessage(data.pinnedMessage);
            }
        };

        // Handle message unpinned
        const handleMessageUnpinned = (data: { conversationId: string }) => {
            if (data.conversationId === selectedConversation._id) {
                setPinnedMessage(null);
            }
        };

        socketChat.on("message:new", handleNewMessage);
        socketChat.on("message:reacted", handleMessageReacted);
        socketChat.on("message:edited", handleMessageEdited);
        socketChat.on("message:recalled", handleMessageRecalled);
        socketChat.on("message:hidden", handleMessageHidden);
        socketChat.on("conversation:quickReactionUpdated", handleQuickReactionUpdated);
        socketChat.on("conversation:themeUpdated", handleThemeUpdated);
        socketChat.on("conversation:member:added", handleMemberAdded);
        socketChat.on("message:pinned", handleMessagePinned);
        socketChat.on("message:unpinned", handleMessageUnpinned);

        // Poll update handler — update poll data in-place (position already handled by optimistic update)
        const handlePollUpdated = (updatedMessage: MessageResponse) => {
            if (updatedMessage.conversationId?.toString() !== selectedConversation._id) return;
            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (old) => {
                    if (!old) return old;
                    const pageIdx = old.pages.findIndex(p => p.data.some(m => m._id === updatedMessage._id));
                    if (pageIdx === -1) return old;
                    const newPages = [...old.pages];
                    newPages[pageIdx] = {
                        ...newPages[pageIdx],
                        data: newPages[pageIdx].data.map(msg =>
                            msg._id === updatedMessage._id
                                ? { ...updatedMessage, createdAt: msg.createdAt }
                                : msg
                        ),
                    };
                    return { ...old, pages: newPages };
                }
            );
        };
        socketChat.on("poll:updated", handlePollUpdated);

        // Mention notification handler
        const handleMentionNotification = (data: {
            conversationId: string;
            senderName: string;
            conversationName: string;
            content: string;
            isGroup: boolean;
        }) => {
            // Show toast notification for mentions
            const mentionContent = data.content.replace(/@\[([^\]:]+):([^\]]+)\]/g, '@$2');
            const truncated = mentionContent.length > 60 ? mentionContent.slice(0, 60) + '...' : mentionContent;
            const title = data.isGroup
                ? `${data.senderName} đã nhắc bạn trong ${data.conversationName}`
                : `${data.senderName} đã nhắc bạn`;
            toast.info(title, { description: truncated, duration: 5000 });
        };
        socketChat.on("mention:new", handleMentionNotification);

        // Handle message read status updated (someone read our messages)
        const handleReadStatusUpdated = (data: {
            conversationId: string;
            readByUserId: string;
            lastReadMessageId?: string;
        }) => {
            if (data.conversationId !== selectedConversation._id) return;
            // Update all own messages from SENT/DELIVERED → READ
            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) return oldData;
                    return {
                        ...oldData,
                        pages: oldData.pages.map((page) => ({
                            ...page,
                            data: page.data.map((msg) => {
                                const sId = resolveSenderId(msg.senderId);
                                if (sId === userId && (msg.status === 'SENT' || msg.status === 'DELIVERED')) {
                                    return { ...msg, status: 'READ' };
                                }
                                return msg;
                            }),
                        })),
                    };
                }
            );
        };
        socketChat.on("message:read:updated", handleReadStatusUpdated);

        // Handle individual message status update (DELIVERED/READ)
        const handleMessageStatusUpdated = (data: {
            messageId: string;
            conversationId: string;
            status: string;
        }) => {
            if (data.conversationId !== selectedConversation._id) return;
            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) return oldData;
                    return {
                        ...oldData,
                        pages: oldData.pages.map((page) => ({
                            ...page,
                            data: page.data.map((msg) => {
                                if (msg._id !== data.messageId) return msg;

                                const nextStatus =
                                    data.status === 'SENT' || data.status === 'DELIVERED' || data.status === 'READ'
                                        ? data.status
                                        : msg.status;

                                return { ...msg, status: nextStatus };
                            }),
                        })),
                    };
                }
            );
        };
        socketChat.on("message:status:updated", handleMessageStatusUpdated);

        // Mark messages as read when opening conversation
        chatService.markAsRead(selectedConversation._id).catch(() => { /* silent */ });

        return () => {
            socketChat.off("message:new", handleNewMessage);
            socketChat.off("message:reacted", handleMessageReacted);
            socketChat.off("message:edited", handleMessageEdited);
            socketChat.off("message:recalled", handleMessageRecalled);
            socketChat.off("message:hidden", handleMessageHidden);
            socketChat.off("conversation:quickReactionUpdated", handleQuickReactionUpdated);
            socketChat.off("conversation:themeUpdated", handleThemeUpdated);
            socketChat.off("conversation:member:added", handleMemberAdded);
            socketChat.off("message:pinned", handleMessagePinned);
            socketChat.off("message:unpinned", handleMessageUnpinned);
            socketChat.off("poll:updated", handlePollUpdated);
            socketChat.off("mention:new", handleMentionNotification);
            socketChat.off("message:read:updated", handleReadStatusUpdated);
            socketChat.off("message:status:updated", handleMessageStatusUpdated);
        };
    }, [socketChat, selectedConversation._id, queryClient, handleMessageReacted, handleMessageEdited, userId, resolveSenderId]);

    // Load more messages when scrolling to top (older messages)
    const handleStartReached = useCallback(() => {
        if (hasPreviousPage && !isFetchingPreviousPage) {
            fetchPreviousPage();
        }
    }, [hasPreviousPage, isFetchingPreviousPage, fetchPreviousPage]);

    // Load more messages when scrolling to bottom (newer messages - after search jump)
    const handleEndReached = useCallback(() => {
        if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
        }
    }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

    const handleSendMessage = () => {
        // Check if only admin can chat is enabled for groups
        if (selectedConversation.type === "GROUP" && selectedConversation.settings?.onlyAdminCanChat) {
            const isCreator = selectedConversation.creator === userId;
            const myParticipant = selectedConversation.participants?.find(p => p.user._id === userId);
            const isAdmin = isCreator || myParticipant?.isAdmin;
            if (!isAdmin) {
                toast.error("Chỉ quản trị viên mới được nhắn tin trong nhóm này");
                return;
            }
        }

        const addOptimisticMessage = (content: string, replyToMsg?: MessageResponse | null) => {
            const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const tempMsg: MessageResponse = {
                _id: tempId,
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'TEXT',
                content,
                createdAt: new Date(),
                ...(replyToMsg ? { replyTo: replyToMsg } : {}),
            };
            pendingOptimisticIdsRef.current.push(tempId);
            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) {
                        return {
                            pages: [{ data: [tempMsg], pagination: { page: 1, limit: 15, total: 1, hasMore: false } }],
                            pageParams: [undefined],
                        };
                    }
                    const newPages = [...oldData.pages];
                    const lastIndex = newPages.length - 1;
                    newPages[lastIndex] = {
                        ...newPages[lastIndex],
                        data: [...newPages[lastIndex].data, tempMsg],
                    };
                    return { ...oldData, pages: newPages };
                }
            );
            setTimeout(() => {
                virtuosoRef.current?.scrollToIndex({ index: 'LAST', behavior: 'auto' });
            }, 50);

            return tempId;
        };

        // Rich text mode: strip HTML to check if there's real content, send as HTML
        if (richTextMode) {
            const stripped = richTextContent.replace(/<[^>]*>/g, '').trim();
            if (stripped && socketChat) {
                const currentReplyMsg = replyMsg;
                const payload: SendMessagePayload = {
                    conversationId: selectedConversation._id,
                    senderId: userId,
                    type: 'TEXT',
                    content: richTextContent,
                    replyTo: currentReplyMsg?._id,
                };
                const tempId = addOptimisticMessage(richTextContent, currentReplyMsg);
                emitMessageWithAck(payload, (errorMessage) => {
                    removeOptimisticMessageById(tempId);
                    toast.error(errorMessage);
                });
                setRichTextContent("");
                setReplyMsg(null);
            }
            return;
        }

        if (newMessage.trim() && socketChat) {
            const currentReplyMsg = replyMsg;
            const encodedContent = encodeMentions(newMessage);
            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'TEXT',
                content: encodedContent,
                replyTo: currentReplyMsg?._id,
            };
            const tempId = addOptimisticMessage(encodedContent, currentReplyMsg);
            emitMessageWithAck(payload, (errorMessage) => {
                removeOptimisticMessageById(tempId);
                toast.error(errorMessage);
            });
            setNewMessage("");
            setReplyMsg(null);
        }
    };

    // Menu handlers
    const handleOpenMenu = (event: React.MouseEvent<HTMLElement>, message: MessageResponse) => {
        setMenuAnchor({ element: event.currentTarget, message });
        // Use new Date().getTime() to avoid React Compiler warning about Date.now()
        setMenuOpenTime(new Date().getTime());
    };

    const handleCloseMenu = () => {
        setMenuAnchor({ element: null, message: null });
        setMenuOpenTime(0);
    };

    const handleOpenForwardDialog = () => {
        if (!menuAnchor.message) return;
        setForwardMessage(menuAnchor.message);
        setForwardDialogOpen(true);
        handleCloseMenu();
    };

    const handleCloseForwardDialog = () => {
        setForwardDialogOpen(false);
        setForwardMessage(null);
    };

    const handleReply = useCallback((message: MessageResponse) => {
        setReplyMsg(message);
    }, []);

    const handleCancelReply = useCallback(() => {
        setReplyMsg(null);
    }, []);

    const handleOpenRecallModal = () => {
        if (menuAnchor.message) {
            setRecallMessageId(menuAnchor.message._id);
            setRecallMessageSenderId(resolveSenderId(menuAnchor.message.senderId));
            setRecallMessageModalOpen(true);
            handleCloseMenu();
        }
    };

    const handleCloseRecallModal = () => {
        setRecallMessageModalOpen(false);
        setRecallMessageId(null);
        setRecallMessageSenderId(null);
    };

    // Check if message can be edited/deleted (within 15 minutes)
    const canEditOrDelete = useMemo(() => {
        if (!menuAnchor.message || menuOpenTime === 0) return false;
        const messageTime = new Date(menuAnchor.message.createdAt).getTime();
        return (menuOpenTime - messageTime) < 15 * 60 * 1000;
    }, [menuAnchor.message, menuOpenTime]);

    // Pin message handler
    const handlePinMessage = () => {
        if (!socketChat || !menuAnchor.message) return;
        setIsPinning(true);
        socketChat.emit(
            "message:pin",
            {
                conversationId: selectedConversation._id,
                messageId: menuAnchor.message._id,
            },
            (response: { success: boolean; error?: string }) => {
                setIsPinning(false);
                if (!response.success) {
                    console.error("Failed to pin message:", response.error);
                }
            }
        );
        handleCloseMenu();
    };

    // Unpin message handler
    const handleUnpinMessage = () => {
        if (!socketChat) return;
        setIsPinning(true);
        socketChat.emit(
            "message:unpin",
            {
                conversationId: selectedConversation._id,
            },
            (response: { success: boolean; error?: string }) => {
                setIsPinning(false);
                if (!response.success) {
                    console.error("Failed to unpin message:", response.error);
                }
            }
        );
    };

    const handleStartEdit = (message: MessageResponse) => {
        if (resolveSenderId(message.senderId) !== userId) return;
        setEditingMessageId(message._id);
        setEditContent(message.content);
        handleCloseMenu();
    }
    const handleCancelEdit = () => {
        setEditingMessageId(null);
        setEditContent("");
    }
    const handleSaveEdit = () => {
        if (!socketChat || !editingMessageId || !editContent.trim()) return;

        const payload: EditMessagePayload = {
            messageId: editingMessageId,
            conversationId: selectedConversation._id,
            content: editContent.trim(),
        }

        socketChat.emit("message:edit", payload);
        handleCancelEdit()
    }
    // Handler for mute toggle
    const handleMuteToggle = (muted: boolean) => {
        if (!socketChat) return;
        socketChat.emit("conversation:mute", {
            conversationId: selectedConversation._id,
            isMuted: muted,
        });
    };

    // Handler for pin toggle
    const handlePinToggle = (currentPinStatus?: boolean) => {
        if (!socketChat) return;

        let isPinned = false;
        if (typeof currentPinStatus === 'boolean') {
            isPinned = currentPinStatus;
        } else {
            const myParticipant = selectedConversation.participants?.find(p => p.user._id === userId);
            isPinned = myParticipant?.isPinned ?? false;
        }

        const event = isPinned ? 'conversation:unpin' : 'conversation:pin';
        const successMessage = isPinned ? 'Đã bỏ ghim hội thoại' : 'Đã ghim hội thoại';

        socketChat.emit(event, { conversationId: selectedConversation._id }, (response: { success: boolean; error?: string; conversation?: ConversationResponseData }) => {
            if (response.success) {
                toast.success(successMessage);
            } else {
                toast.error(response.error || 'Thao tác thất bại');
            }
        });
    };
    // Handler for leave group - open dialog instead of confirm
    const handleLeaveGroup = () => {
        // Creator cannot leave the group
        if (isGroupCreator) {
            toast.error("Chủ nhóm không thể rời nhóm. Vui lòng chuyển quyền trưởng nhóm cho người khác trước.");
            return;
        }
        setLeaveGroupDialogOpen(true);
    };

    // Confirm leave group
    const confirmLeaveGroup = () => {
        if (!socketChat) return;
        setIsLeavingGroup(true);
        socketChat.emit("conversation:leave", {
            conversationId: selectedConversation._id,
        }, (response: { success: boolean; error?: string }) => {
            setIsLeavingGroup(false);
            setLeaveGroupDialogOpen(false);
            if (response?.success) {
                toast.success("Đã rời nhóm");
                // Invalidate sidebar cache
                queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
                router.push("/chat");
            } else {
                toast.error(response?.error || "Không thể rời nhóm. Vui lòng thử lại.");
            }
        });
    };

    // Handler for delete history - open dialog instead of confirm
    const handleDeleteHistoryClick = () => {
        setDeleteHistoryDialogOpen(true);
    };

    // Confirm delete history
    const confirmDeleteHistory = () => {
        if (!socketChat) return;
        setIsDeletingHistory(true);
        socketChat.emit("conversation:delete", {
            conversationId: selectedConversation._id,
        }, (response: { success: boolean; error?: string }) => {
            setIsDeletingHistory(false);
            setDeleteHistoryDialogOpen(false);
            if (response?.success) {
                toast.success("Đã xóa lịch sử trò chuyện");
                // Invalidate sidebar cache
                queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
                router.push("/chat");
            } else {
                toast.error(response?.error || "Không thể xóa lịch sử trò chuyện. Vui lòng thử lại.");
            }
        });
    };

    // Handler for report
    const handleReport = () => {
        // TODO: Implement report functionality
        console.log("Report");
    };

    // Handler for add member
    const handleAddMember = async () => {
        try {
            const friendsResponse = await relationshipService.getFriends();
            const existingMemberIds = selectedConversation.participants?.map(p => p.user._id) || [];
            const availableFriends = (friendsResponse.data || []).filter(
                friend => !existingMemberIds.includes(friend._id)
            );
            setFriendsList(availableFriends);
            setAddMemberDialogOpen(true);
        } catch (error) {
            console.error("Failed to load friends:", error);
        }
    };
    const handleOpenDialogAddmember = async () => {
        if (selectedConversation.type !== "GROUP") return;
        try {
            const friendsResponse = await relationshipService.getFriends();
            const currentMembers = selectedConversation.participants?.map(p => p.user._id) || [];
            const availableFriends = (friendsResponse.data || []).filter(
                friend => !currentMembers.includes(friend._id)
            );
            setFriendsList(availableFriends);
            setAddMemberDialogOpen(true);
        } catch (error) {
            console.error("Failed to load friends:", error);
        }
    }

    // Handler for manage group
    const handleManageGroup = () => {
        setSidebarOpen(true);
    };

    // Handler for create group from direct chat
    const handleCreateGroup = () => {
        setCreateGroupDialogOpen(true);
    };

    // Press-hold handlers for quick reaction button
    const handleQuickReactionStart = () => {
        isHoldingQuickReactionRef.current = true;
        setIsHoldingQuickReaction(true);
        quickReactionStartTimeRef.current = Date.now();
        setQuickReactionSize(MIN_EMOJI_SIZE);

        // Grow emoji while holding
        quickReactionIntervalRef.current = setInterval(() => {
            const elapsed = Date.now() - quickReactionStartTimeRef.current;
            // Grow from MIN to MAX over 1.5 seconds
            const newSize = Math.min(
                MAX_EMOJI_SIZE,
                MIN_EMOJI_SIZE + (elapsed / 1500) * (MAX_EMOJI_SIZE - MIN_EMOJI_SIZE)
            );
            setQuickReactionSize(newSize);
        }, 50);
    };

    const handleQuickReactionEnd = () => {
        if (!isHoldingQuickReactionRef.current) return;

        // Clear interval
        if (quickReactionIntervalRef.current) {
            clearInterval(quickReactionIntervalRef.current);
            quickReactionIntervalRef.current = null;
        }

        // Calculate final size based on hold time
        const elapsed = Date.now() - quickReactionStartTimeRef.current;
        const finalSize = Math.round(Math.min(
            MAX_EMOJI_SIZE,
            MIN_EMOJI_SIZE + (elapsed / 1500) * (MAX_EMOJI_SIZE - MIN_EMOJI_SIZE)
        ));

        // Send the quick reaction as EMOJI type message
        if (socketChat) {
            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'EMOJI',
                content: quickReaction,
                emojiSize: finalSize,
            };

            // Optimistic update: show emoji immediately
            const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const tempMsg: MessageResponse = {
                _id: tempId,
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'EMOJI',
                content: quickReaction,
                emojiSize: finalSize,
                createdAt: new Date(),
            };
            pendingOptimisticIdsRef.current.push(tempId);
            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) {
                        return {
                            pages: [{ data: [tempMsg], pagination: { page: 1, limit: 15, total: 1, hasMore: false } }],
                            pageParams: [undefined],
                        };
                    }
                    const newPages = [...oldData.pages];
                    const lastIndex = newPages.length - 1;
                    newPages[lastIndex] = {
                        ...newPages[lastIndex],
                        data: [...newPages[lastIndex].data, tempMsg],
                    };
                    return { ...oldData, pages: newPages };
                }
            );
            setTimeout(() => {
                virtuosoRef.current?.scrollToIndex({ index: 'LAST', behavior: 'auto' });
            }, 50);

            emitMessageWithAck(payload, (errorMessage) => {
                removeOptimisticMessageById(tempId);
                toast.error(errorMessage);
            });
        }

        // Reset state
        isHoldingQuickReactionRef.current = false;
        setIsHoldingQuickReaction(false);
        setQuickReactionSize(MIN_EMOJI_SIZE);
    };

    // Cleanup interval on unmount
    useEffect(() => {
        return () => {
            if (quickReactionIntervalRef.current) {
                clearInterval(quickReactionIntervalRef.current);
            }
        };
    }, []);

    // Header component showing loading when fetching older messages
    const Header = () => {
        if (isFetchingPreviousPage) {
            return (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                    <CircularProgress size={24} />
                </Box>
            );
        }
        if (!hasPreviousPage && allMessages.length > 0) {
            return (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                        Đã hiển thị tất cả tin nhắn
                    </Typography>
                </Box>
            );
        }
        return null;
    };

    // Footer component showing loading when fetching newer messages (after search jump)
    const Footer = () => {
        if (isFetchingNextPage) {
            return (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                    <CircularProgress size={24} />
                </Box>
            );
        }
        return null;
    };

    // Return to latest messages (reset to normal pagination)
    const handleReturnToLatest = useCallback(() => {
        queryClient.resetQueries({ queryKey: [QUERY_KEYS.CHATS, selectedConversation._id] });
    }, [queryClient, selectedConversation._id]);


    return (
        <Box sx={{ display: "flex", height: "100vh", flex: 1 }}>
            <Box
                sx={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    bgcolor: "white",
                    height: "100vh",
                }}
            >
                {/* Chat Header - Giống Zalo */}
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        px: 2,
                        py: 1.25,
                        borderBottom: "1px solid #dce0e3",
                        bgcolor: "#ffffff",
                        minHeight: 56,
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                        {/* Avatar nhóm hoặc avatar cá nhân */}
                        {selectedConversation.type === 'ALONE' ? (
                            <Avatar sx={{ width: 44, height: 44, bgcolor: '#e5efff', color: '#1d4ed8' }}>
                                <CloudQueueIcon />
                            </Avatar>
                        ) : selectedConversation.type === "GROUP" ? (
                            groupHeaderAvatar ? (
                                <Avatar
                                    src={groupHeaderAvatar}
                                    sx={{ width: 40, height: 40, cursor: 'pointer' }}
                                    onClick={() => {
                                        if (groupHeaderAvatar) {
                                            setLightboxImages([{ src: groupHeaderAvatar }]);
                                            setLightboxIndex(0);
                                            setLightboxOpen(true);
                                        }
                                    }}
                                />
                            ) : selectedConversation.participants && selectedConversation.participants.length > 0 ? (
                                <GroupAvatarComposite
                                    participants={selectedConversation.participants}
                                    size={40}
                                />
                            ) : (
                                <Avatar sx={{ width: 40, height: 40, bgcolor: '#1d4ed8' }}>
                                    <FolderIcon />
                                </Avatar>
                            )
                        ) : (
                            <Badge
                                overlap="circular"
                                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                                variant="dot"
                                sx={{
                                    "& .MuiBadge-badge": {
                                        backgroundColor: otherUserStatus.isOnline ? "#00a67e" : "none",
                                        border: "2px solid white",
                                        display: otherUserStatus.isOnline ? "block" : "none",
                                        width: 12,
                                        borderRadius: '50%',
                                        height: 12,
                                    },
                                }}
                            >
                                <Avatar
                                    src={displayAvatar || undefined}
                                    sx={{
                                        width: 44,
                                        height: 44,
                                        bgcolor: displayAvatar ? 'transparent' : directFallbackAvatar.backgroundColor,
                                        color: '#ffffff',
                                        fontWeight: 700,
                                    }}
                                >
                                    {!displayAvatar && directFallbackAvatar.initials}
                                </Avatar>
                            </Badge>
                        )}
                        <Box>
                            <Typography fontWeight={700} fontSize={16} color="#081c36">
                                {displayName}
                            </Typography>
                            {selectedConversation.type === "GROUP" && selectedConversation.participants ? (
                                <Box
                                    onClick={() => setSidebarOpen(true)}
                                    sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.25, cursor: "pointer", "&:hover": { textDecoration: "underline" } }}
                                >
                                    <PeopleIcon sx={{ fontSize: 14, color: "#7589a3" }} />
                                    <Typography variant="body2" fontSize={12} color="#7589a3">
                                        {selectedConversation.participants.filter((p: { kickedAt?: Date; leftAt?: Date }) => !p.kickedAt && !p.leftAt).length} thành viên
                                    </Typography>
                                </Box>
                            ) : selectedConversation.type === 'ALONE' ? (
                                <Typography variant="body2" fontSize={12} color="#7589a3">
                                    Lưu trữ cá nhân
                                </Typography>
                            ) : (
                                <Typography
                                    variant="body2"
                                    fontSize={12}
                                    color={otherUserStatus.isOnline ? "#00a67e" : "#7589a3"}
                                >
                                    {statusText}
                                </Typography>
                            )}
                        </Box>
                    </Box>
                    <Box sx={{ display: "flex", gap: 0.5, alignItems: "center" }}>
                        {/* Icon Tạo nhóm - Chỉ hiển thị khi là DIRECT chat (không hiện cho ALONE/My Document) */}
                        {selectedConversation.type !== "GROUP" && selectedConversation.type !== 'ALONE' && (
                            <IconButton
                                size="small"
                                onClick={() => setCreateGroupDialogOpen(true)}
                                sx={{
                                    color: "#5b6b7a",
                                    "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                                    borderRadius: 1.5,
                                }}
                            >
                                <GroupAddOutlinedIcon fontSize="small" />
                            </IconButton>
                        )}
                        {selectedConversation.type === "GROUP" && (
                            <IconButton
                                size="small"
                                onClick={async () => {
                                    try {

                                        handleOpenDialogAddmember();
                                    } catch (error) {
                                        console.error("Failed to load friends:", error);
                                    }
                                }}
                                sx={{
                                    color: "#5b6b7a",
                                    "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                                    borderRadius: 1.5,
                                }}
                            >
                                <PersonAddIcon fontSize="small" />
                            </IconButton>
                        )}
                        {/* Icon Video Call - Không hiện cho ALONE/My Document */}
                        {selectedConversation.type !== 'ALONE' && (
                            <IconButton
                                size="small"
                                onClick={onVideoCall}
                                sx={{
                                    color: "#5b6b7a",
                                    "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                                    borderRadius: 1.5,
                                }}
                            >
                                <VideocamIcon fontSize="small" />
                            </IconButton>
                        )}
                        {/* Icon Search */}
                        <IconButton
                            size="small"
                            onClick={() => {
                                setSearchOpen(!searchOpen);
                                if (!searchOpen) setSidebarOpen(false);
                            }}
                            sx={{
                                color: searchOpen ? "#0068ff" : "#5b6b7a",
                                "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                                borderRadius: 1.5,
                            }}
                        >
                            <SearchIcon fontSize="small" />
                        </IconButton>
                        {/* Icon Sidebar Toggle/Grid */}
                        <IconButton
                            size="small"
                            onClick={() => {
                                setSidebarOpen(!sidebarOpen);
                                if (!sidebarOpen) setSearchOpen(false);
                            }}
                            sx={{
                                color: "#5b6b7a",
                                "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                                borderRadius: 1.5,
                            }}
                        >
                            <ViewModuleIcon fontSize="small" />
                        </IconButton>
                    </Box>
                </Box>

                {/* Pinned Message Bar */}
                {pinnedMessage && (
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            px: 2,
                            py: 1,
                            bgcolor: "#fff8e1",
                            borderBottom: "1px solid #e0e0e0",
                            gap: 1,
                        }}
                    >
                        <PushPinIcon sx={{ color: "#f59e0b", fontSize: 20, transform: "rotate(45deg)" }} />
                        <Box sx={{ flex: 1, overflow: "hidden" }}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                <Typography
                                    variant="caption"
                                    sx={{ color: "#92400e", fontWeight: 600 }}
                                >
                                    {(() => {
                                        const pinnedSenderId = resolveSenderId(pinnedMessage.senderId);
                                        // Get sender name
                                        if (pinnedSenderId === userId) {
                                            return "Bạn";
                                        }
                                        const sender = selectedConversation.participants?.find(
                                            p => p.user._id === pinnedSenderId
                                        );
                                        if (sender?.user) {
                                            return sender.user.firstName && sender.user.lastName
                                                ? `${sender.user.firstName} ${sender.user.lastName}`
                                                : sender.user.username || "Ai đó";
                                        }
                                        return displayName || "Ai đó";
                                    })()}
                                </Typography>
                                <Typography
                                    variant="caption"
                                    sx={{ color: "#a16207", fontSize: "0.7rem" }}
                                >
                                    • {formatTime(pinnedMessage.createdAt)}
                                </Typography>
                            </Box>
                            <Typography
                                variant="body2"
                                sx={{
                                    color: "#78350f",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {pinnedMessage.isRecalled
                                    ? "Tin nhắn đã bị thu hồi"
                                    : pinnedMessage.type === "IMAGE"
                                        ? "[Hình ảnh]"
                                        : pinnedMessage.type === "FILE"
                                            ? "[Tệp tin]"
                                            : pinnedMessage.type === "VIDEO"
                                                ? "[Video]"
                                                : pinnedMessage.content}
                            </Typography>
                        </Box>
                        <IconButton
                            size="small"
                            onClick={(e) => setPinMenuAnchor(e.currentTarget)}
                            disabled={isPinning}
                            sx={{ color: "#92400e" }}
                        >
                            <MoreHorizIcon fontSize="small" />
                        </IconButton>
                        <Menu
                            anchorEl={pinMenuAnchor}
                            open={Boolean(pinMenuAnchor)}
                            onClose={() => setPinMenuAnchor(null)}
                            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                            PaperProps={{
                                sx: {
                                    borderRadius: 2,
                                    boxShadow: '0 2px 12px rgba(0,0,0,0.15)',
                                    minWidth: 220,
                                }
                            }}
                        >
                            <MenuItem
                                onClick={() => {
                                    handleUnpinMessage();
                                    setPinMenuAnchor(null);
                                }}
                                disabled={isPinning}
                            >
                                <PushPinIcon sx={{ fontSize: 18, mr: 1.5, color: '#65676b', transform: 'rotate(45deg)' }} />
                                Bỏ ghim
                            </MenuItem>
                        </Menu>
                    </Box>
                )}

                {/* Messages Area with Virtuoso */}
                <Box sx={{ flex: 1, overflow: "hidden", background: chatTheme.background || '#e5e7eb', position: 'relative' }}>
                    {!isActiveMember ? (
                        <Box sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            alignItems: 'center',
                            height: '100%',
                            gap: 1,
                        }}>
                            <Typography variant="body2" color="text.secondary" fontSize={14}>
                                Bạn không còn là thành viên của nhóm này
                            </Typography>
                        </Box>
                    ) : isLoading ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
                            <CircularProgress />
                        </Box>
                    ) : (
                        <>
                            <Virtuoso
                                key={selectedConversation._id}
                                ref={virtuosoRef}
                                style={{ height: '100%', overflowX: 'hidden' }}
                                data={allMessages}
                                firstItemIndex={firstItemIndex}
                                initialTopMostItemIndex={allMessages.length - 1}
                                computeItemKey={(index, message) => message._id || `msg-${index}`}
                                followOutput={(isAtBottom) => {
                                    if (hasNextPage) return false;
                                    return isAtBottom ? 'smooth' : false;
                                }}
                                alignToBottom={!hasNextPage}
                                defaultItemHeight={56}
                                overscan={200}
                                increaseViewportBy={{ top: 400, bottom: 200 }}
                                startReached={handleStartReached}
                                endReached={handleEndReached}
                                atBottomStateChange={(atBottom) => { isAtBottomRef.current = atBottom; }}
                                components={{
                                    Header,
                                    Footer,
                                }}
                                itemContent={(index, message) => {
                                    const actualIndex = index - firstItemIndex;
                                    const messageSenderId = resolveSenderId(message.senderId);
                                    const isOwn = messageSenderId === userId;

                                    // Grouping Logic - Time thresholds
                                    const prevMessage = allMessages[actualIndex - 1];
                                    const nextMessage = allMessages[actualIndex + 1];

                                    const TIME_THRESHOLD_GROUP = 5 * 60 * 1000; // 5 minutes
                                    const TIME_THRESHOLD_DIVIDER = 60 * 60 * 1000; // 60 minutes

                                    const msgTime = new Date(message.createdAt).getTime();
                                    const prevTime = prevMessage ? new Date(prevMessage.createdAt).getTime() : 0;
                                    const nextTime = nextMessage ? new Date(nextMessage.createdAt).getTime() : 0;

                                    const prevSenderId = prevMessage ? resolveSenderId(prevMessage.senderId) : '';
                                    const nextSenderId = nextMessage ? resolveSenderId(nextMessage.senderId) : '';
                                    const isSameSenderPrev = prevSenderId === messageSenderId;
                                    const isSameSenderNext = nextSenderId === messageSenderId;

                                    // Time Divider calculation (shows centered timestamp above messages)
                                    let showTimeDivider = false;
                                    if (!prevMessage) {
                                        showTimeDivider = true;
                                    } else {
                                        const prevDateObj = new Date(prevTime);
                                        const msgDateObj = new Date(msgTime);
                                        if (msgDateObj.toDateString() !== prevDateObj.toDateString() || (msgTime - prevTime > TIME_THRESHOLD_DIVIDER)) {
                                            showTimeDivider = true;
                                        }
                                    }

                                    // Bubble grouping
                                    const isGroupStart = !prevMessage || !isSameSenderPrev || (msgTime - prevTime > TIME_THRESHOLD_GROUP) || showTimeDivider;
                                    const isGroupEnd = !nextMessage || !isSameSenderNext || (nextTime - msgTime > TIME_THRESHOLD_GROUP);

                                    // Avatar visibility: Zalo shows avatar ONLY on the LAST message in a group.
                                    const showAvatar = isGroupEnd;

                                    const formatTimeDivider = (time: number) => {
                                        if (!time) return '';
                                        const date = new Date(time);
                                        const now = new Date();
                                        const isToday = date.toDateString() === now.toDateString();
                                        const yesterday = new Date(); yesterday.setDate(now.getDate() - 1);
                                        const isYesterday = date.toDateString() === yesterday.toDateString();

                                        const timeStr = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
                                        if (isToday) return `${timeStr} Hôm nay`;
                                        if (isYesterday) return `${timeStr} Hôm qua`;
                                        return `${timeStr} ${date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
                                    };

                                    const timeDividerNode = showTimeDivider ? (
                                        <Box sx={{ display: 'flex', justifyContent: 'center', my: 2, width: '100%' }}>
                                            <Typography fontSize={12} fontWeight={500} sx={{
                                                bgcolor: 'rgba(0,0,0,0.06)',
                                                color: '#5a6981',
                                                px: 2,
                                                py: 0.5,
                                                borderRadius: '16px'
                                            }}>
                                                {formatTimeDivider(msgTime)}
                                            </Typography>
                                        </Box>
                                    ) : null;

                                    // SYSTEM message - centered giống Zalo
                                    if (message.type === 'SYSTEM') {
                                        return (
                                            <React.Fragment key={message._id}>
                                                {timeDividerNode}
                                                <Box
                                                    sx={{
                                                        display: "flex",
                                                        justifyContent: "center",
                                                        alignItems: "center",
                                                        px: 2,
                                                        py: 1,
                                                    }}
                                                >
                                                    <Typography
                                                        fontSize={12}
                                                        sx={{
                                                            textAlign: 'center',
                                                            color: '#5a6981',
                                                            bgcolor: 'rgba(255,255,255,0.75)',
                                                            px: 1.5,
                                                            py: 0.5,
                                                            borderRadius: 2,
                                                        }}
                                                    >
                                                        {message.content}
                                                    </Typography>
                                                </Box>
                                            </React.Fragment>
                                        );
                                    }

                                    // CALL message - hiển thị thông tin cuộc gọi giống Zalo/Facebook
                                    if (message.type === 'CALL') {
                                        const callData = message.callData as { callType?: string; callStatus?: string; callDuration?: number } | undefined;
                                        const isVideoCall = callData?.callType === 'video';
                                        const callStatus = callData?.callStatus || 'ENDED';
                                        const duration = callData?.callDuration || 0;

                                        // Format duration
                                        const formatDuration = (seconds: number) => {
                                            const mins = Math.floor(seconds / 60);
                                            const secs = seconds % 60;
                                            return mins > 0 ? `${mins} phút ${secs} giây` : `${secs} giây`;
                                        };

                                        // Get status text and icon color
                                        const getCallInfo = () => {
                                            switch (callStatus) {
                                                case 'MISSED':
                                                    return { text: 'Cuộc gọi nhỡ', color: '#ef4444', showDuration: false };
                                                case 'CANCELLED':
                                                    return { text: isOwn ? 'Đã hủy cuộc gọi' : 'Cuộc gọi nhỡ', color: '#f97316', showDuration: false };
                                                case 'REJECTED':
                                                    return { text: isOwn ? 'Cuộc gọi bị từ chối' : 'Đã từ chối cuộc gọi', color: '#f97316', showDuration: false };
                                                case 'ENDED':
                                                default:
                                                    return { text: 'Cuộc gọi kết thúc', color: '#22c55e', showDuration: duration > 0 };
                                            }
                                        };

                                        const callInfo = getCallInfo();

                                        return (
                                            <React.Fragment key={message._id}>
                                                {timeDividerNode}
                                                <Box
                                                    sx={{
                                                        display: "flex",
                                                        justifyContent: "center",
                                                        alignItems: "center",
                                                        px: 2,
                                                        py: 1,
                                                    }}
                                                >
                                                    <Box
                                                        sx={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: 1,
                                                            bgcolor: '#f3f4f6',
                                                            borderRadius: 2,
                                                            px: 2,
                                                            py: 1,
                                                        }}
                                                    >
                                                        <Box
                                                            sx={{
                                                                width: 36,
                                                                height: 36,
                                                                borderRadius: '50%',
                                                                bgcolor: callInfo.color,
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                            }}
                                                        >
                                                            {isVideoCall ? (
                                                                <VideocamIcon sx={{ color: 'white', fontSize: 20 }} />
                                                            ) : (
                                                                <PhoneIcon sx={{ color: 'white', fontSize: 20 }} />
                                                            )}
                                                        </Box>
                                                        <Box>
                                                            <Typography fontSize={13} fontWeight={500} color="#111827">
                                                                {isVideoCall ? 'Cuộc gọi video' : 'Cuộc gọi thoại'}
                                                            </Typography>
                                                            <Typography fontSize={12} color={callInfo.color}>
                                                                {callInfo.text}
                                                                {callInfo.showDuration && ` - ${formatDuration(duration)}`}
                                                            </Typography>
                                                        </Box>
                                                    </Box>
                                                </Box>
                                            </React.Fragment>
                                        );
                                    }

                                    // POLL message - bình chọn
                                    if (message.type === 'POLL') {
                                        if (!message.pollData) {
                                            // Poll data not loaded — show placeholder
                                            return (
                                                <React.Fragment key={message._id}>
                                                    {timeDividerNode}
                                                    <Box sx={{ display: "flex", justifyContent: isOwn ? "flex-end" : "flex-start", px: 2, py: 0.5 }}>
                                                        <Box sx={{ bgcolor: "white", borderRadius: 3, p: 2, maxWidth: 320, boxShadow: "0 1px 2px rgba(0,0,0,0.08)" }}>
                                                            <Typography fontSize={12} color="#0068ff" fontWeight={700}>📊 BÌNH CHỌN</Typography>
                                                            <Typography fontSize={13} color="#65676b" sx={{ mt: 0.5 }}>Đang tải bình chọn...</Typography>
                                                        </Box>
                                                    </Box>
                                                </React.Fragment>
                                            );
                                        }
                                        const poll = message.pollData;
                                        const totalVotes = poll.options.reduce((sum, opt) => sum + (opt.voters?.length || 0), 0);
                                        const isClosed = poll.closedAt ? new Date(poll.closedAt) < new Date() : false;
                                        // Voters can be plain ID strings, ObjectId strings, or populated objects {_id, ...}
                                        const matchVoterId = (v: unknown) => {
                                            if (typeof v === 'string') return v === userId;
                                            if (typeof v === 'object' && v !== null) {
                                                const obj = v as { _id?: string; toString?: () => string };
                                                return obj._id?.toString() === userId || obj.toString?.() === userId;
                                            }
                                            return false;
                                        };
                                        const userHasVoted = poll.options.some((opt) => opt.voters?.some(matchVoterId));
                                        return (
                                            <Box
                                                key={message._id}
                                                sx={{
                                                    display: "flex",
                                                    justifyContent: isOwn ? "flex-end" : "flex-start",
                                                    px: 2,
                                                    py: 0.75,
                                                    gap: 1,
                                                }}
                                            >
                                                {!isOwn && (() => {
                                                    const { avatarUrl, fallback } = getMessageAvatarData(messageSenderId);
                                                    return (
                                                        <Avatar
                                                            src={avatarUrl || undefined}
                                                            sx={{ width: 28, height: 28, visibility: showAvatar ? "visible" : "hidden", bgcolor: !avatarUrl ? fallback.backgroundColor : undefined, fontSize: 12, fontWeight: 700 }}
                                                        >
                                                            {!avatarUrl ? fallback.initials : null}
                                                        </Avatar>
                                                    );
                                                })()}
                                                <Box
                                                    sx={{
                                                        maxWidth: 380,
                                                        minWidth: 200,
                                                        bgcolor: "white",
                                                        borderRadius: 3,
                                                        border: "1px solid #e4e6eb",
                                                        overflow: "hidden",
                                                        boxShadow: "0 1px 6px rgba(0,0,0,0.08)",
                                                        transition: "box-shadow 0.2s",
                                                        "&:hover": { boxShadow: "0 2px 12px rgba(0,0,0,0.12)" },
                                                    }}
                                                >
                                                    {/* Poll Header */}
                                                    <Box sx={{
                                                        px: 2,
                                                        pt: 2,
                                                        pb: 1,
                                                        background: "linear-gradient(135deg, #f0f7ff 0%, #e7f3ff 100%)",
                                                        borderBottom: "1px solid #e4e6eb",
                                                    }}>
                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75 }}>
                                                            <PollIcon sx={{ fontSize: 18, color: "#0068ff" }} />
                                                            <Typography fontSize={11} fontWeight={700} color="#0068ff" textTransform="uppercase" letterSpacing={0.5}>
                                                                Bình chọn
                                                            </Typography>
                                                            {isClosed && (
                                                                <Box sx={{
                                                                    display: "flex",
                                                                    alignItems: "center",
                                                                    gap: 0.3,
                                                                    ml: "auto",
                                                                    bgcolor: "#fef2f2",
                                                                    px: 1,
                                                                    py: 0.25,
                                                                    borderRadius: 1,
                                                                }}>
                                                                    <LockIcon sx={{ fontSize: 12, color: "#ef4444" }} />
                                                                    <Typography fontSize={10} fontWeight={600} color="#ef4444">
                                                                        Đã đóng
                                                                    </Typography>
                                                                </Box>
                                                            )}
                                                        </Box>
                                                        <Typography fontSize={15} fontWeight={600} color="#081c36" lineHeight={1.4}>
                                                            {poll.question}
                                                        </Typography>
                                                        {poll.allowMultiple && (
                                                            <Typography fontSize={11} color="#65676b" sx={{ mt: 0.5 }}>
                                                                Được chọn nhiều đáp án
                                                            </Typography>
                                                        )}
                                                    </Box>

                                                    {/* Poll Options */}
                                                    <Box sx={{ px: 2, py: 1.5 }}>
                                                        {poll.options.map((option) => {
                                                            const voterCount = option.voters?.length || 0;
                                                            const percentage = totalVotes > 0 ? Math.round((voterCount / totalVotes) * 100) : 0;
                                                            const hasVoted = option.voters?.some(matchVoterId);
                                                            return (
                                                                <Box
                                                                    key={option.id}
                                                                    onClick={() => {
                                                                        if (isClosed) {
                                                                            toast.error("Bình chọn đã kết thúc");
                                                                            return;
                                                                        }
                                                                        if (!socketChat) return;

                                                                        // Optimistic update: move poll to latest position
                                                                        queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                                                                            [QUERY_KEYS.CHATS, selectedConversation._id],
                                                                            (oldData) => {
                                                                                if (!oldData) return oldData;
                                                                                const pageIdx = oldData.pages.findIndex(p => p.data.some(m => m._id === message._id));
                                                                                if (pageIdx === -1) return oldData;
                                                                                const newPages = [...oldData.pages];
                                                                                // Build updated message with toggled vote
                                                                                const originalMsg = newPages[pageIdx].data.find(m => m._id === message._id);
                                                                                if (!originalMsg || !originalMsg.pollData) return oldData;
                                                                                const updatedMsg = {
                                                                                    ...originalMsg,
                                                                                    createdAt: new Date(),
                                                                                    pollData: {
                                                                                        ...originalMsg.pollData,
                                                                                        options: originalMsg.pollData.options.map(o => {
                                                                                            if (o.id !== option.id) return o;
                                                                                            const alreadyVoted = o.voters?.some(matchVoterId);
                                                                                            return {
                                                                                                ...o,
                                                                                                voters: alreadyVoted
                                                                                                    ? (o.voters || []).filter((v: unknown) => !matchVoterId(v))
                                                                                                    : [...(o.voters || []), userId],
                                                                                            };
                                                                                        }),
                                                                                    },
                                                                                };
                                                                                // Remove from original page
                                                                                newPages[pageIdx] = {
                                                                                    ...newPages[pageIdx],
                                                                                    data: newPages[pageIdx].data.filter(m => m._id !== message._id),
                                                                                };
                                                                                // Add to last page (latest)
                                                                                const lastIdx = newPages.length - 1;
                                                                                newPages[lastIdx] = {
                                                                                    ...newPages[lastIdx],
                                                                                    data: [...newPages[lastIdx].data, updatedMsg],
                                                                                };
                                                                                return { ...oldData, pages: newPages };
                                                                            }
                                                                        );

                                                                        socketChat.emit("poll:vote", {
                                                                            messageId: message._id,
                                                                            optionId: option.id,
                                                                            conversationId: selectedConversation._id,
                                                                        });
                                                                    }}
                                                                    sx={{
                                                                        position: "relative",
                                                                        mb: 1,
                                                                        borderRadius: 2,
                                                                        border: hasVoted ? "2px solid #0068ff" : "1px solid #e4e6eb",
                                                                        overflow: "hidden",
                                                                        cursor: isClosed ? "default" : "pointer",
                                                                        opacity: isClosed && !hasVoted ? 0.7 : 1,
                                                                        "&:hover": isClosed ? {} : {
                                                                            borderColor: "#0068ff",
                                                                            bgcolor: "rgba(0,104,255,0.02)",
                                                                        },
                                                                        transition: "all 0.2s ease",
                                                                    }}
                                                                >
                                                                    {/* Background bar */}
                                                                    <Box
                                                                        sx={{
                                                                            position: "absolute",
                                                                            top: 0,
                                                                            left: 0,
                                                                            height: "100%",
                                                                            width: `${percentage}%`,
                                                                            bgcolor: hasVoted ? "rgba(0,104,255,0.1)" : "rgba(0,0,0,0.03)",
                                                                            transition: "width 0.4s ease",
                                                                        }}
                                                                    />
                                                                    <Box
                                                                        sx={{
                                                                            position: "relative",
                                                                            display: "flex",
                                                                            justifyContent: "space-between",
                                                                            alignItems: "center",
                                                                            px: 1.5,
                                                                            py: 1,
                                                                        }}
                                                                    >
                                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                                                                            {hasVoted && (
                                                                                <CheckCircleOutlineIcon sx={{ fontSize: 16, color: "#0068ff" }} />
                                                                            )}
                                                                            <Typography
                                                                                fontSize={13}
                                                                                fontWeight={hasVoted ? 600 : 400}
                                                                                color={hasVoted ? "#0068ff" : "#081c36"}
                                                                            >
                                                                                {option.text}
                                                                            </Typography>
                                                                        </Box>
                                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                                                                            {voterCount > 0 && (
                                                                                <Typography fontSize={12} fontWeight={500} color="#65676b">
                                                                                    {voterCount}
                                                                                </Typography>
                                                                            )}
                                                                            <Typography
                                                                                fontSize={12}
                                                                                fontWeight={600}
                                                                                color={hasVoted ? "#0068ff" : "#65676b"}
                                                                            >
                                                                                {voterCount > 0 ? `${percentage}%` : ""}
                                                                            </Typography>
                                                                        </Box>
                                                                    </Box>
                                                                </Box>
                                                            );
                                                        })}
                                                    </Box>

                                                    {/* Poll Footer */}
                                                    <Box sx={{
                                                        px: 2,
                                                        py: 1,
                                                        borderTop: "1px solid #f0f2f5",
                                                        display: "flex",
                                                        justifyContent: "space-between",
                                                        alignItems: "center",
                                                        bgcolor: "#fafbfc",
                                                    }}>
                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                                            <Typography fontSize={12} color="#65676b">
                                                                {totalVotes} lượt bình chọn
                                                            </Typography>
                                                            {userHasVoted && (
                                                                <Typography fontSize={11} color="#0068ff" fontWeight={500}>
                                                                    • Đã bình chọn
                                                                </Typography>
                                                            )}
                                                        </Box>
                                                        {poll.closedAt && !isClosed && (
                                                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                                                <AccessTimeIcon sx={{ fontSize: 13, color: "#f59e0b" }} />
                                                                <Typography fontSize={11} color="#f59e0b" fontWeight={500}>
                                                                    {new Date(poll.closedAt).toLocaleString("vi-VN", {
                                                                        day: "2-digit",
                                                                        month: "2-digit",
                                                                        hour: "2-digit",
                                                                        minute: "2-digit",
                                                                    })}
                                                                </Typography>
                                                            </Box>
                                                        )}
                                                    </Box>
                                                    <Box sx={{ px: 2, py: 0.5, bgcolor: "#fafbfc" }}>
                                                        <Typography fontSize={11} color="#9ca3af">
                                                            {formatTime(message.createdAt)}
                                                        </Typography>
                                                    </Box>
                                                </Box>
                                            </Box>
                                        );
                                    }

                                    return (
                                        <React.Fragment key={message._id}>
                                            {timeDividerNode}
                                            <Box
                                                sx={{
                                                    display: "flex",
                                                    justifyContent: isOwn ? "flex-end" : "flex-start",
                                                    alignItems: "flex-end",
                                                    mx: highlightedMessageId === message._id ? 2 : 0,
                                                    my: highlightedMessageId === message._id ? 1 : 0,
                                                    px: 2,
                                                    pt: (isGroupStart ? 1 : 0.2) + (highlightedMessageId === message._id ? 1 : 0),
                                                    pb: (isGroupEnd ? 1 : 0.2) + (message.emotions && message.emotions.length > 0 ? 3 : 0) + (highlightedMessageId === message._id ? 1 : 0),
                                                    gap: 1,
                                                    transition: 'all 0.3s ease',
                                                    bgcolor: highlightedMessageId === message._id ? 'rgba(0, 104, 255, 0.15)' : 'transparent',
                                                    borderRadius: 2,
                                                }}
                                            >
                                                {!isOwn && (() => {
                                                    const { avatarUrl, fallback } = getMessageAvatarData(messageSenderId);
                                                    return (
                                                        <Box sx={{ position: 'relative', mb: 0.5 }}>
                                                            <Avatar
                                                                src={avatarUrl || undefined}
                                                                sx={{
                                                                    width: 28,
                                                                    height: 28,
                                                                    visibility: showAvatar ? "visible" : "hidden",
                                                                    bgcolor: !avatarUrl ? fallback.backgroundColor : undefined,
                                                                    fontSize: 12,
                                                                    fontWeight: 700,
                                                                }}
                                                            >
                                                                {!avatarUrl ? fallback.initials : null}
                                                            </Avatar>
                                                            {/* Key icon cho chủ nhóm */}
                                                            {selectedConversation.type === "GROUP" &&
                                                                selectedConversation.creator === messageSenderId && (
                                                                    <Box
                                                                        sx={{
                                                                            position: 'absolute',
                                                                            bottom: -2,
                                                                            right: -2,
                                                                            width: 16,
                                                                            height: 16,
                                                                            borderRadius: '50%',
                                                                            bgcolor: '#111827',
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            border: '2px solid white',
                                                                            visibility: showAvatar ? "visible" : "hidden",
                                                                        }}
                                                                    >
                                                                        <VpnKeyIcon sx={{ fontSize: 10, color: '#facc15' }} />
                                                                    </Box>
                                                                )}
                                                        </Box>
                                                    );
                                                })()}
                                                <Box
                                                    sx={{
                                                        maxWidth: "65%",
                                                        display: "flex",
                                                        flexDirection: "column",
                                                        alignItems: isOwn ? "flex-end" : "flex-start",
                                                    }}
                                                >
                                                    {/* Sender name for GROUP messages (not own message) */}
                                                    {!isOwn && selectedConversation.type === 'GROUP' && isGroupStart && (() => {
                                                        const sender = selectedConversation.participants?.find(
                                                            p => p.user._id === messageSenderId
                                                        );
                                                        const senderName = sender
                                                            ? `${sender.user.firstName || ''} ${sender.user.lastName || ''}`.trim() || sender.user.username
                                                            : 'Unknown';
                                                        return (
                                                            <Typography
                                                                fontSize={12}
                                                                color="#65676b"
                                                                sx={{ mb: 0.25, ml: 1 }}
                                                            >
                                                                {senderName}
                                                            </Typography>
                                                        );
                                                    })()}
                                                    {message.isForwarded && !message.isRecalled && (
                                                        <Box
                                                            sx={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: 0.5,
                                                                mb: 0.35,
                                                                ml: isOwn ? 0 : 1,
                                                                maxWidth: '100%',
                                                                color: '#7589a3',
                                                            }}
                                                        >
                                                            <ForwardIcon sx={{ fontSize: 12, color: '#7589a3' }} />
                                                            <Typography fontSize={12} color="#7589a3" sx={{ lineHeight: 1.2 }}>
                                                                {getForwardedLabel(message)}
                                                            </Typography>
                                                        </Box>
                                                    )}
                                                    <Box sx={{
                                                        position: 'relative',
                                                        display: 'flex',
                                                        flexDirection: isOwn ? 'row' : 'row-reverse',
                                                        alignItems: 'center',
                                                        gap: 0.5,
                                                        maxWidth: '100%',
                                                        '&:hover .message-actions': { opacity: 1 },
                                                    }}>
                                                        {/* 3-Action box - show on hover */}
                                                        {!message.isRecalled && (
                                                            <Box
                                                                className="message-actions"
                                                                sx={{
                                                                    display: 'flex',
                                                                    flexDirection: isOwn ? 'row' : 'row-reverse',
                                                                    alignItems: 'center',
                                                                    gap: 0.25,
                                                                    opacity: 0,
                                                                    flexShrink: 0,
                                                                    transition: 'opacity 0.15s',
                                                                }}
                                                            >
                                                                <IconButton
                                                                    size="small"
                                                                    sx={{ p: 0.5, color: '#7589a3', '&:hover': { color: '#0068ff' } }}
                                                                    onClick={(e) => handleOpenMenu(e, message)}
                                                                >
                                                                    <MoreVertIcon sx={{ fontSize: 16 }} />
                                                                </IconButton>
                                                                <IconButton size="small" onClick={() => handleReply(message)} sx={{ p: 0.5, color: '#7589a3', '&:hover': { color: '#0068ff' } }}>
                                                                    <ReplyIcon sx={{ fontSize: 16 }} />
                                                                </IconButton>
                                                                <IconButton
                                                                    size="small"
                                                                    onClick={(e) => handleOpenReactions(e, message._id)}
                                                                    sx={{ p: 0.5, color: '#7589a3', '&:hover': { color: '#0068ff' } }}
                                                                >
                                                                    <EmojiEmotionsIcon sx={{ fontSize: 16 }} />
                                                                </IconButton>
                                                            </Box>
                                                        )}

                                                        {/* Message content */}
                                                        <Box
                                                            sx={{
                                                                position: 'relative',
                                                                display: 'flex',
                                                                flexDirection: 'column',
                                                                alignItems: isOwn ? 'flex-end' : 'flex-start',
                                                                justifyContent: 'flex-start',
                                                                minWidth: 2,
                                                                maxWidth: '100%',
                                                                pb: (message.emotions && message.emotions.length > 0) ? '10px' : 0,
                                                            }}
                                                        >
                                                            {/* Reply-to preview moved inside the message Paper for unified design */}
                                                            {message.type === 'EMOJI' ? (
                                                                // EMOJI type - display emoji only, no bubble
                                                                <Box
                                                                    sx={{
                                                                        fontSize: message.emojiSize || 24,
                                                                        lineHeight: 1,
                                                                        userSelect: 'none',
                                                                    }}
                                                                >
                                                                    {message.content}
                                                                </Box>
                                                            ) : message.isRecalled ? (
                                                                // Tin nhắn đã bị thu hồi
                                                                <Paper
                                                                    sx={{
                                                                        px: 1.75,
                                                                        py: 1,
                                                                        bgcolor: '#f0f2f5',
                                                                        color: '#7589a3',
                                                                        borderRadius: isOwn
                                                                            ? `18px ${isGroupStart ? '18px' : '4px'} ${isGroupEnd ? '18px' : '4px'} 18px`
                                                                            : `${isGroupStart ? '18px' : '4px'} 18px 18px ${isGroupEnd ? '18px' : '4px'}`,
                                                                        wordBreak: "break-word",
                                                                        boxShadow: "none",
                                                                        border: '1px dashed #d1d5db',
                                                                        width: 'fit-content',
                                                                        maxWidth: "100%",
                                                                    }}
                                                                >
                                                                    <Typography fontSize={15} sx={{ lineHeight: 1.4, fontStyle: 'italic' }}>
                                                                        {message.recallType === 'EVERYONE'
                                                                            ? 'Tin nhắn đã bị thu hồi'
                                                                            : isOwn
                                                                                ? 'Bạn đã gỡ tin nhắn này'
                                                                                : message.content}
                                                                    </Typography>
                                                                </Paper>
                                                            ) : message.type === 'IMAGE' && message.attachments && message.attachments.length > 0 ? (
                                                                // Tin nhắn hình ảnh: hiển thị tối đa 4 ảnh, có overlay nếu > 4
                                                                <Box
                                                                    sx={{
                                                                        display: 'grid',
                                                                        gridTemplateColumns: message.attachments.length === 1 ? '1fr' : 'repeat(2, 1fr)',
                                                                        gap: 0.5,
                                                                        maxWidth: message.attachments.length === 1 ? 280 : 360,
                                                                        width: '100%',
                                                                        position: 'relative',
                                                                        overflow: 'hidden',
                                                                        borderRadius: 2,
                                                                    }}
                                                                >
                                                                    {/* Upload loading overlay */}
                                                                    {message._id.startsWith('temp_upload_') && (
                                                                        <Box sx={{
                                                                            position: 'absolute',
                                                                            top: 0, left: 0, right: 0, bottom: 0,
                                                                            bgcolor: 'rgba(255,255,255,0.6)',
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            zIndex: 2,
                                                                            borderRadius: 2,
                                                                        }}>
                                                                            <Box sx={{ textAlign: 'center' }}>
                                                                                <CircularProgress size={36} sx={{ color: '#0068ff' }} />
                                                                                <Typography fontSize={12} color="#0068ff" fontWeight={600} sx={{ mt: 0.5 }}>
                                                                                    Đang tải lên...
                                                                                </Typography>
                                                                            </Box>
                                                                        </Box>
                                                                    )}
                                                                    {message.attachments.slice(0, 4).map((att, idx) => {
                                                                        const isLastImage = idx === 3;
                                                                        const remainingCount = message.attachments!.length - 4;
                                                                        const hasMore = isLastImage && remainingCount > 0;

                                                                        return (
                                                                            <Box
                                                                                key={idx}
                                                                                onClick={() => {
                                                                                    setLightboxImages(message.attachments!.map(a => ({ src: a.url })));
                                                                                    setLightboxIndex(idx);
                                                                                    setLightboxOpen(true);
                                                                                }}
                                                                                sx={{
                                                                                    position: 'relative',
                                                                                    borderRadius: 2,
                                                                                    overflow: 'hidden',
                                                                                    border: '1px solid rgba(0,0,0,0.08)',
                                                                                    cursor: 'pointer',
                                                                                    '&:hover': {
                                                                                        opacity: 0.9,
                                                                                    },
                                                                                }}
                                                                            >
                                                                                <Image
                                                                                    src={att.url}
                                                                                    alt={att.fileName}
                                                                                    style={{ width: '100%', height: '100%', aspectRatio: '1 / 1', objectFit: 'cover', display: 'block' }}
                                                                                    width={200}
                                                                                    height={200}
                                                                                />

                                                                                {/* Overlay cho ảnh thứ 4 nếu còn nhiều ảnh */}
                                                                                {hasMore && (
                                                                                    <Box
                                                                                        sx={{
                                                                                            position: 'absolute',
                                                                                            top: 0,
                                                                                            left: 0,
                                                                                            right: 0,
                                                                                            bottom: 0,
                                                                                            bgcolor: 'rgba(0,0,0,0.6)',
                                                                                            display: 'flex',
                                                                                            alignItems: 'center',
                                                                                            justifyContent: 'center',
                                                                                        }}
                                                                                    >
                                                                                        <Typography
                                                                                            sx={{
                                                                                                color: 'white',
                                                                                                fontSize: 32,
                                                                                                fontWeight: 600,
                                                                                            }}
                                                                                        >
                                                                                            +{remainingCount}
                                                                                        </Typography>
                                                                                    </Box>
                                                                                )}

                                                                                {/* HD Badge */}
                                                                                {!hasMore && (
                                                                                    <Box
                                                                                        sx={{
                                                                                            position: 'absolute',
                                                                                            top: 4,
                                                                                            left: 4,
                                                                                            bgcolor: 'rgba(0,0,0,0.6)',
                                                                                            color: 'white',
                                                                                            px: 0.75,
                                                                                            py: 0.25,
                                                                                            borderRadius: 1,
                                                                                            fontSize: 10,
                                                                                            fontWeight: 600,
                                                                                        }}
                                                                                    >
                                                                                        HD
                                                                                    </Box>
                                                                                )}
                                                                                {/* Cloud Icon */}
                                                                                {!hasMore && (
                                                                                    <Box
                                                                                        sx={{
                                                                                            position: 'absolute',
                                                                                            bottom: 4,
                                                                                            left: 4,
                                                                                            bgcolor: 'rgba(255,255,255,0.9)',
                                                                                            borderRadius: '50%',
                                                                                            p: 0.5,
                                                                                            display: 'flex',
                                                                                            alignItems: 'center',
                                                                                            justifyContent: 'center',
                                                                                        }}
                                                                                    >
                                                                                        <CloudUploadIcon sx={{ fontSize: 14, color: '#4b5563' }} />
                                                                                    </Box>
                                                                                )}
                                                                            </Box>
                                                                        );
                                                                    })}
                                                                </Box>
                                                            ) : message.type === 'VIDEO' && message.attachments && message.attachments.length > 0 ? (
                                                                // Tin nhắn video: hiển thị player
                                                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxWidth: 360, position: 'relative' }}>
                                                                    {message._id.startsWith('temp_upload_') && (
                                                                        <Box sx={{
                                                                            position: 'absolute',
                                                                            top: 0, left: 0, right: 0, bottom: 0,
                                                                            bgcolor: 'rgba(0,0,0,0.5)',
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            zIndex: 2,
                                                                            borderRadius: 3,
                                                                        }}>
                                                                            <Box sx={{ textAlign: 'center' }}>
                                                                                <CircularProgress size={36} sx={{ color: 'white' }} />
                                                                                <Typography fontSize={12} color="white" fontWeight={600} sx={{ mt: 0.5 }}>
                                                                                    Đang tải lên...
                                                                                </Typography>
                                                                            </Box>
                                                                        </Box>
                                                                    )}
                                                                    {message.attachments.map((att, idx) => (
                                                                        <Box
                                                                            key={idx}
                                                                            sx={{
                                                                                borderRadius: 3,
                                                                                overflow: 'hidden',
                                                                                border: '1px solid rgba(0,0,0,0.08)',
                                                                                bgcolor: '#000',
                                                                            }}
                                                                        >
                                                                            <video
                                                                                src={att.url}
                                                                                controls
                                                                                preload="metadata"
                                                                                style={{
                                                                                    width: '100%',
                                                                                    maxHeight: 300,
                                                                                    display: 'block',
                                                                                    borderRadius: 12,
                                                                                }}
                                                                            />
                                                                        </Box>
                                                                    ))}
                                                                </Box>
                                                            ) : message.type === 'FILE' && message.attachments && message.attachments.length > 0 ? (
                                                                // Tin nhắn file: hiển thị dạng thẻ file giống Zalo
                                                                <Box
                                                                    sx={{
                                                                        display: 'flex',
                                                                        flexDirection: 'column',
                                                                        gap: 0.5,
                                                                        width: 280,
                                                                        position: 'relative',
                                                                    }}
                                                                >
                                                                    {message._id.startsWith('temp_upload_') && (
                                                                        <Box sx={{
                                                                            position: 'absolute',
                                                                            top: 0, left: 0, right: 0, bottom: 0,
                                                                            bgcolor: 'rgba(255,255,255,0.7)',
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            zIndex: 2,
                                                                            borderRadius: 3,
                                                                        }}>
                                                                            <Box sx={{ textAlign: 'center' }}>
                                                                                <CircularProgress size={28} sx={{ color: '#0068ff' }} />
                                                                                <Typography fontSize={11} color="#0068ff" fontWeight={600} sx={{ mt: 0.5 }}>
                                                                                    Đang tải lên...
                                                                                </Typography>
                                                                            </Box>
                                                                        </Box>
                                                                    )}
                                                                    {message.attachments.map((att, idx) => {
                                                                        const fileExists = att.url && att.url.trim() !== '';
                                                                        return (
                                                                            <Paper
                                                                                key={idx}
                                                                                sx={{
                                                                                    p: 1.5,
                                                                                    display: 'flex',
                                                                                    alignItems: 'center',
                                                                                    gap: 1.5,
                                                                                    bgcolor: '#ffffff',
                                                                                    borderRadius: 3,
                                                                                    boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                                                                                    cursor: fileExists ? 'pointer' : 'default',
                                                                                    border: '1px solid #e8ebed',
                                                                                    '&:hover': fileExists ? {
                                                                                        bgcolor: '#f5f7fa',
                                                                                    } : {},
                                                                                }}
                                                                                onClick={() => {
                                                                                    if (fileExists && att.fileName) {
                                                                                        downloadFileWithCustomName(att.url, att.fileName);
                                                                                    }
                                                                                }}
                                                                            >
                                                                                {/* File Icon */}
                                                                                <Box
                                                                                    sx={{
                                                                                        width: 48,
                                                                                        height: 48,
                                                                                        borderRadius: 1.5,
                                                                                        bgcolor: 'white',
                                                                                        display: 'flex',
                                                                                        alignItems: 'center',
                                                                                        justifyContent: 'center',
                                                                                        flexShrink: 0,
                                                                                        border: '1px solid #e4e6eb',
                                                                                    }}
                                                                                >
                                                                                    {getFileIcon(att.fileName || '', att.mediaType)}
                                                                                </Box>

                                                                                {/* File Info */}
                                                                                <Box sx={{ flex: 1, minWidth: 2 }}>
                                                                                    <Typography
                                                                                        fontSize={14}
                                                                                        fontWeight={600}
                                                                                        noWrap
                                                                                        sx={{ color: '#111827', mb: 0.25 }}
                                                                                        title={att.fileName ? decodeURIComponent(att.fileName) : 'File không có tên'}
                                                                                    >
                                                                                        {att.fileName ? decodeURIComponent(att.fileName) : 'File không có tên'}
                                                                                    </Typography>
                                                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                                                                        <Typography
                                                                                            fontSize={12}
                                                                                            sx={{ color: '#6b7280' }}
                                                                                        >
                                                                                            {formatFileSize(att.fileSize || 0)}
                                                                                        </Typography>
                                                                                        {!fileExists && (
                                                                                            <>
                                                                                                <Typography fontSize={12} sx={{ color: '#6b7280' }}>•</Typography>
                                                                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                                                                    <Box
                                                                                                        sx={{
                                                                                                            width: 16,
                                                                                                            height: 16,
                                                                                                            borderRadius: '50%',
                                                                                                            bgcolor: '#ef4444',
                                                                                                            display: 'flex',
                                                                                                            alignItems: 'center',
                                                                                                            justifyContent: 'center',
                                                                                                        }}
                                                                                                    >
                                                                                                        <Typography sx={{ fontSize: 10, color: 'white', fontWeight: 700 }}>!</Typography>
                                                                                                    </Box>
                                                                                                    <Typography fontSize={12} sx={{ color: '#ef4444' }}>
                                                                                                        File không tồn tại
                                                                                                    </Typography>
                                                                                                </Box>
                                                                                            </>
                                                                                        )}
                                                                                    </Box>
                                                                                </Box>

                                                                                {/* Download Icon */}
                                                                                {fileExists && (
                                                                                    <IconButton
                                                                                        size="small"
                                                                                        onClick={(e) => {
                                                                                            e.stopPropagation();
                                                                                            if (att.fileName) {
                                                                                                downloadFileWithCustomName(att.url, att.fileName);
                                                                                            }
                                                                                        }}
                                                                                        sx={{
                                                                                            color: '#4b5563',
                                                                                            '&:hover': { bgcolor: 'rgba(0,0,0,0.05)' },
                                                                                        }}
                                                                                    >
                                                                                        <CloudDownloadIcon fontSize="small" />
                                                                                    </IconButton>
                                                                                )}
                                                                            </Paper>
                                                                        );
                                                                    })}
                                                                </Box>
                                                            ) : message.type === 'SHARE_GROUP' ? (
                                                                // Share group card - Zalo style
                                                                (() => {
                                                                    const lines = (message.content || '').split('\n');
                                                                    const groupName = lines[0] || 'Nhóm';
                                                                    const inviteText = lines[1] || 'Bấm vào đây để tham gia nhóm';
                                                                    const link = lines[2] || '';
                                                                    // Extract shortId from link and check if user is already a member
                                                                    return (
                                                                        <Paper
                                                                            onClick={() => { if (link) window.open(link, '_blank', 'noopener'); }}
                                                                            sx={{
                                                                                width: 300,
                                                                                borderRadius: 3,
                                                                                overflow: 'hidden',
                                                                                cursor: link ? 'pointer' : 'default',
                                                                                boxShadow: '0 2px 12px rgba(0,0,0,0.14)',
                                                                                '&:hover': link ? { boxShadow: '0 4px 20px rgba(0,0,0,0.2)' } : {},
                                                                                transition: 'box-shadow 0.2s',
                                                                            }}
                                                                        >
                                                                            {/* Blue gradient header */}
                                                                            <Box
                                                                                sx={{
                                                                                    background: 'linear-gradient(135deg, #0068ff 0%, #00c6ff 100%)',
                                                                                    display: 'flex',
                                                                                    alignItems: 'center',
                                                                                    gap: 2,
                                                                                    px: 2.5,
                                                                                    py: 2.5,
                                                                                }}
                                                                            >
                                                                                <Box
                                                                                    sx={{
                                                                                        width: 56,
                                                                                        height: 56,
                                                                                        borderRadius: '50%',
                                                                                        bgcolor: 'rgba(255,255,255,0.25)',
                                                                                        display: 'flex',
                                                                                        alignItems: 'center',
                                                                                        justifyContent: 'center',
                                                                                        flexShrink: 0,
                                                                                    }}
                                                                                >
                                                                                    <GroupsIcon sx={{ color: 'white', fontSize: 32 }} />
                                                                                </Box>
                                                                                <Box sx={{ minWidth: 2 }}>
                                                                                    <Typography
                                                                                        fontSize={16}
                                                                                        fontWeight={700}
                                                                                        color="white"
                                                                                        sx={{ wordBreak: 'break-word', lineHeight: 1.3 }}
                                                                                        title={groupName}
                                                                                    >
                                                                                        {groupName}
                                                                                    </Typography>
                                                                                    <Typography
                                                                                        fontSize={13}
                                                                                        color="rgba(255,255,255,0.85)"
                                                                                        sx={{ mt: 0.5 }}
                                                                                    >
                                                                                        {inviteText}
                                                                                    </Typography>
                                                                                </Box>
                                                                            </Box>
                                                                            {/* Footer */}
                                                                            <Box
                                                                                sx={{
                                                                                    bgcolor: '#f0f4ff',
                                                                                    px: 2,
                                                                                    py: 1.5,
                                                                                    display: 'flex',
                                                                                    alignItems: 'center',
                                                                                    justifyContent: 'center',
                                                                                }}
                                                                            >
                                                                                <Typography fontSize={14} fontWeight={600} color="#0068ff">
                                                                                    Tham gia nhóm
                                                                                </Typography>
                                                                            </Box>
                                                                        </Paper>
                                                                    );
                                                                })()
                                                            ) : message.content.trim().match(/^https?:\/\/[^\s]*\/join\/([^/\s?#]+)/) ? (
                                                                // Join URL text message - render as join group card
                                                                <JoinGroupCard
                                                                    link={message.content.trim()}
                                                                />
                                                            ) : (
                                                                // Normal message with bubble - giống Zalo
                                                                <Paper
                                                                    sx={{
                                                                        px: 1.75,
                                                                        pl: message.isForwarded ? 1.35 : 1.75,
                                                                        py: 0.85,
                                                                        bgcolor: isOwn ? chatTheme.messageBgOwn : chatTheme.messageBgOther,
                                                                        color: (() => {
                                                                            const bg = isOwn ? chatTheme.messageBgOwn : chatTheme.messageBgOther;
                                                                            if (bg && bg !== '#dbf0ff' && bg !== '#ffffff' && bg !== '#fff') {
                                                                                const hex = bg.replace('#', '');
                                                                                if (hex.length === 6) {
                                                                                    const r = parseInt(hex.slice(0, 2), 16);
                                                                                    const g = parseInt(hex.slice(2, 4), 16);
                                                                                    const b = parseInt(hex.slice(4, 6), 16);
                                                                                    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
                                                                                    return luminance < 0.5 ? '#ffffff' : '#081c36';
                                                                                }
                                                                            }
                                                                            return '#081c36';
                                                                        })(),
                                                                        borderRadius: isOwn
                                                                            ? `18px ${isGroupStart ? '18px' : '4px'} ${isGroupEnd ? '18px' : '4px'} 18px`
                                                                            : `${isGroupStart ? '18px' : '4px'} 18px 18px ${isGroupEnd ? '18px' : '4px'}`,
                                                                        wordBreak: "break-word",
                                                                        boxShadow: "none",
                                                                        borderLeft: message.isForwarded ? '2px solid #4b93ff' : undefined,
                                                                        outline: editingMessageId === message._id ? '2px solid #0068ff' : 'none',
                                                                        width: 'fit-content',
                                                                        maxWidth: "100%",
                                                                    }}
                                                                >
                                                                    {/* Reply-to preview inside message bubble */}
                                                                    {message.replyTo && typeof message.replyTo === 'object' && (message.replyTo.content !== undefined || message.replyTo.type) && (
                                                                        <Box
                                                                            sx={{
                                                                                bgcolor: "rgba(0, 0, 0, 0.05)",
                                                                                borderRadius: '8px',
                                                                                mb: 0.75,
                                                                                cursor: 'pointer',
                                                                                position: 'relative',
                                                                                overflow: 'hidden',
                                                                                display: 'flex',
                                                                                flexDirection: 'row',
                                                                                alignItems: 'stretch',
                                                                                '&:hover': { bgcolor: "rgba(0, 0, 0, 0.08)" }
                                                                            }}
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                const replyId =
                                                                                    message.replyTo && typeof message.replyTo === 'object' && '_id' in message.replyTo
                                                                                        ? (message.replyTo as { _id?: string })._id
                                                                                        : null;
                                                                                if (replyId) {
                                                                                    handleSearchMessageClick(replyId);
                                                                                }
                                                                            }}
                                                                        >
                                                                            {/* Blue left accent bar */}
                                                                            <Box sx={{
                                                                                width: 2,
                                                                                minWidth: 2,
                                                                                flexShrink: 0,
                                                                                bgcolor: '#0068ff',
                                                                            }} />
                                                                            <Box sx={{ flex: 1, minWidth: 0, pl: 1, pr: 1.5, py: 0.75 }}>
                                                                                <Typography
                                                                                    fontSize={12}
                                                                                    fontWeight={700}
                                                                                    noWrap
                                                                                    sx={{ color: '#0068ff', lineHeight: 1.3 }}
                                                                                >
                                                                                    Trả lời {(() => {
                                                                                        const reply = message.replyTo;
                                                                                        const replySenderId = resolveSenderId(reply.senderId);
                                                                                        if (replySenderId === userId) return 'chính mình';
                                                                                        const sender = selectedConversation.participants?.find(p => p.user._id === replySenderId);
                                                                                        return sender ? `${sender.user.firstName || ''} ${sender.user.lastName || ''}`.trim() || sender.user.username : 'Ai đó';
                                                                                    })()}
                                                                                </Typography>
                                                                                <Typography
                                                                                    fontSize={13}
                                                                                    noWrap
                                                                                    sx={{ color: 'inherit', opacity: 0.8, lineHeight: 1.4, mt: 0.25, maxWidth: 240 }}
                                                                                >
                                                                                    {(() => {
                                                                                        const reply = message.replyTo;
                                                                                        if (reply.type === 'IMAGE') return '📷 Hình ảnh';
                                                                                        if (reply.type === 'VIDEO') return '🎬 Video';
                                                                                        if (reply.type === 'FILE') return '📎 File';
                                                                                        if (reply.type === 'POLL') return '📊 Bình chọn';
                                                                                        return (reply.content || '').replace(/<[^>]*>/g, '').slice(0, 80);
                                                                                    })()}
                                                                                </Typography>
                                                                            </Box>
                                                                        </Box>
                                                                    )}

                                                                    {message.content.includes('<') && message.content.includes('>') ? (
                                                                        <Box
                                                                            sx={{
                                                                                fontSize: 15,
                                                                                lineHeight: 1.45,
                                                                                '& p': { m: 0 },
                                                                                '& strong': { fontWeight: 700 },
                                                                                '& em': { fontStyle: 'italic' },
                                                                                '& u': { textDecoration: 'underline' },
                                                                                '& s': { textDecoration: 'line-through' },
                                                                                '& blockquote': {
                                                                                    borderLeft: '3px solid #0068ff',
                                                                                    pl: 1,
                                                                                    ml: 0,
                                                                                    my: 0.5,
                                                                                    opacity: 0.85,
                                                                                },
                                                                                '& pre': {
                                                                                    bgcolor: 'rgba(0,0,0,0.06)',
                                                                                    borderRadius: 1,
                                                                                    p: 1,
                                                                                    my: 0.5,
                                                                                    fontSize: 13,
                                                                                    fontFamily: 'monospace',
                                                                                    overflow: 'auto',
                                                                                },
                                                                                '& a': { color: '#0068ff' },
                                                                                '& ol, & ul': { pl: 2, my: 0.5 },
                                                                            }}
                                                                            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(message.content) }}
                                                                        />
                                                                    ) : (
                                                                        <Typography fontSize={15} sx={{ lineHeight: 1.45, color: 'inherit', overflowWrap: 'break-word' }}>
                                                                            {message.content.split(/(@\[[^\]]+\]|@\S+)/g).map((part, i) => {
                                                                                // Parse encoded mention format: @[userId:displayName]
                                                                                const encodedMatch = part.match(/^@\[([^\]:]+):([^\]]+)\]$/);
                                                                                if (encodedMatch) {
                                                                                    const displayName = encodedMatch[2];
                                                                                    return (
                                                                                        <Box component="span" key={i} sx={{ color: '#0068ff', fontWeight: 600 }}>@{displayName}</Box>
                                                                                    );
                                                                                }
                                                                                // Fallback: old-style plain @mention
                                                                                if (part.startsWith('@') && part.length > 1) {
                                                                                    return (
                                                                                        <Box component="span" key={i} sx={{ color: '#0068ff', fontWeight: 600 }}>{part}</Box>
                                                                                    );
                                                                                }
                                                                                return part;
                                                                            })}
                                                                        </Typography>
                                                                    )}
                                                                </Paper>
                                                            )}
                                                            {/* Reaction emoji badge - Zalo style overlay */}
                                                            {message.emotions && message.emotions.length > 0 && (
                                                                <Box
                                                                    onClick={() => handleOpenReactionDetail(message)}
                                                                    sx={{
                                                                        position: 'absolute',
                                                                        bottom: 0,
                                                                        [isOwn ? 'right' : 'left']: 8,
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        bgcolor: 'white',
                                                                        borderRadius: 10,
                                                                        px: 0.5,
                                                                        py: 0.25,
                                                                        boxShadow: '0 1px 4px rgba(0,0,0,0.12)',
                                                                        cursor: 'pointer',
                                                                        zIndex: 2,
                                                                        transition: 'box-shadow 0.15s',
                                                                        '&:hover': { boxShadow: '0 2px 8px rgba(0,0,0,0.18)' },
                                                                    }}
                                                                >
                                                                    <Box sx={{ display: 'flex', gap: '1px' }}>
                                                                        {Object.keys(
                                                                            message.emotions.reduce((acc, e) => {
                                                                                acc[e.emotionType] = true;
                                                                                return acc;
                                                                            }, {} as Record<string, boolean>)
                                                                        ).slice(0, 3).map((type) => (
                                                                            <Box
                                                                                key={type}
                                                                                sx={{
                                                                                    fontSize: 13,
                                                                                    lineHeight: 1,
                                                                                }}
                                                                            >
                                                                                {EMOJI_MAP[type as EmotionType] || type}
                                                                            </Box>
                                                                        ))}
                                                                    </Box>
                                                                    {message.emotions.length > 1 && (
                                                                        <Typography sx={{ fontSize: 11, color: '#65676b', fontWeight: 500, ml: 0.25 }}>
                                                                            {message.emotions.length}
                                                                        </Typography>
                                                                    )}
                                                                </Box>
                                                            )}
                                                        </Box>
                                                    </Box>

                                                    <Box
                                                        sx={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: isOwn ? 'flex-end' : 'flex-start',
                                                            gap: 0.5,
                                                            width: '100%',
                                                            mt: 0.5,
                                                            px: 0.5,
                                                        }}
                                                    >
                                                        <Typography
                                                            variant="caption"
                                                            sx={{
                                                                color: '#7589a3',
                                                                fontSize: 11,
                                                                lineHeight: 1,
                                                            }}
                                                        >
                                                            {formatTime(message.createdAt)}
                                                            {message.isEdited && ' · Đã chỉnh sửa'}
                                                        </Typography>
                                                        {isOwn && message._id === lastOwnMessageId && (
                                                            (() => {
                                                                const status = message.status || 'SENT';
                                                                if (status === 'READ') {
                                                                    return <DoneAllIcon sx={{ fontSize: 14, color: '#0068ff' }} />;
                                                                } else if (status === 'DELIVERED') {
                                                                    return <DoneAllIcon sx={{ fontSize: 14, color: '#7589a3' }} />;
                                                                } else if (status === 'SENT') {
                                                                    return <DoneIcon sx={{ fontSize: 14, color: '#7589a3' }} />;
                                                                } else {
                                                                    return <ScheduleIcon sx={{ fontSize: 12, color: '#aaa' }} />;
                                                                }
                                                            })()
                                                        )}
                                                    </Box>

                                                </Box>
                                            </Box>
                                        </React.Fragment>
                                    );
                                }}
                            />
                            {/* Return to latest messages button (shown after search jump) */}
                            {hasNextPage && (
                                <Box
                                    sx={{
                                        position: 'absolute',
                                        bottom: 16,
                                        left: '50%',
                                        transform: 'translateX(-50%)',
                                        zIndex: 10,
                                    }}
                                >
                                    <Button
                                        variant="contained"
                                        size="small"
                                        onClick={handleReturnToLatest}
                                        sx={{
                                            bgcolor: '#0068ff',
                                            color: 'white',
                                            borderRadius: 20,
                                            textTransform: 'none',
                                            fontSize: 13,
                                            fontWeight: 600,
                                            px: 2.5,
                                            py: 0.75,
                                            boxShadow: '0 2px 12px rgba(0,104,255,0.3)',
                                            '&:hover': {
                                                bgcolor: '#0054cc',
                                                boxShadow: '0 4px 16px rgba(0,104,255,0.4)',
                                            },
                                        }}
                                    >
                                        ↓ Quay lại tin nhắn mới nhất
                                    </Button>
                                </Box>
                            )}
                        </>
                    )}
                </Box>
                {/* Reaction Emoji Picker Popover */}
                <Popover
                    open={Boolean(reactionAnchor.element)}
                    anchorEl={reactionAnchor.element}
                    onClose={handleCloseReactions}
                    anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
                    transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                    slotProps={{
                        paper: {
                            sx: {
                                borderRadius: 5,
                                p: 0.5,
                                display: 'flex',
                                gap: 0.5,
                                boxShadow: '0 2px 12px rgba(0,0,0,0.15)',
                                bgcolor: '#242526',
                            },
                        },
                    }}
                >
                    {EMOJI_LIST.map((type) => {
                        // Check if user already reacted with this emoji
                        const currentMessage = allMessages.find(m => m._id === reactionAnchor.messageId);
                        const isSelected = currentMessage?.emotions?.some(
                            e => e.userId === userId && e.emotionType === type
                        );

                        return (
                            <IconButton
                                key={type}
                                size="small"
                                onClick={() => handleReact(type)}
                                sx={{
                                    fontSize: 24,
                                    p: 0.75,
                                    borderRadius: '50%',
                                    bgcolor: isSelected ? 'rgba(238, 237, 237, 0.1)' : 'transparent',
                                    // boxShadow: isSelected ? '0 0 0 2px rgba(201, 201, 201, 1)' : 'none',
                                    '&:hover': {
                                        // transform: 'scale(1.2)',
                                        bgcolor: isSelected ? 'rgba(238, 237, 237, 0.1)' : 'rgba(255,255,255,0.1)',
                                    },
                                    transition: 'all 0.15s',
                                    color: "white"
                                }}
                            >
                                {EMOJI_MAP[type]}
                            </IconButton>
                        );
                    })}
                    {/* Add more emoji button */}
                    <IconButton
                        size="small"
                        onClick={() => setReactionEmojiPickerOpen(true)}
                        sx={{
                            fontSize: 24,
                            p: 0.75,
                            borderRadius: '50%',
                            bgcolor: 'transparent',
                            '&:hover': {
                                bgcolor: 'rgba(255,255,255,0.1)',
                            },
                            transition: 'all 0.15s',
                            color: "white"
                        }}
                    >
                        +
                    </IconButton>
                </Popover>

                {/* Emoji Picker Dialog for Reactions */}
                <Dialog
                    open={reactionEmojiPickerOpen}
                    onClose={() => setReactionEmojiPickerOpen(false)}
                    maxWidth="xs"
                    PaperProps={{
                        sx: {
                            borderRadius: 3,
                            overflow: 'hidden',
                        }
                    }}
                >
                    <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
                        <Typography fontWeight={600}>Chọn emoji</Typography>
                        <IconButton size="small" onClick={() => setReactionEmojiPickerOpen(false)}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </DialogTitle>
                    <DialogContent sx={{ p: 0 }}>
                        <Picker
                            data={data}
                            onEmojiSelect={(emoji: { native: string }) => {
                                handleReact(emoji.native);
                            }}
                            theme="light"
                            locale="vi"
                            previewPosition="none"
                            skinTonePosition="none"
                        />
                    </DialogContent>
                </Dialog>

                {/* Message Action Menu */}
                <Menu
                    anchorEl={menuAnchor.element}
                    open={Boolean(menuAnchor.element)}
                    onClose={handleCloseMenu}
                    anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
                    transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                    PaperProps={{
                        sx: {
                            borderRadius: 3,
                            boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
                            minWidth: 180,
                            bgcolor: "white",
                            py: 0.5,
                        }
                    }}
                >
                    {resolveSenderId(menuAnchor.message?.senderId) === userId && menuAnchor.message?.type !== 'EMOJI' && canEditOrDelete && !menuAnchor.message?.isRecalled && (
                        <MenuItem onClick={() => menuAnchor.message && handleStartEdit(menuAnchor.message)} sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, '&:hover': { bgcolor: '#f0f2f5' } }}>
                            <EditIcon sx={{ fontSize: 20, color: '#555e6d' }} />
                            Chỉnh sửa
                        </MenuItem>
                    )}
                    {resolveSenderId(menuAnchor.message?.senderId) === userId && canEditOrDelete && !menuAnchor.message?.isRecalled && (
                        <MenuItem onClick={handleOpenRecallModal} sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, '&:hover': { bgcolor: '#f0f2f5' } }}>
                            <DeleteIcon sx={{ fontSize: 20, color: '#555e6d' }} />
                            Thu hồi
                        </MenuItem>
                    )}
                    <MenuItem onClick={handleOpenForwardDialog} sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, '&:hover': { bgcolor: '#f0f2f5' } }}>
                        <ForwardIcon sx={{ fontSize: 20, color: '#555e6d' }} />
                        Chuyển tiếp
                    </MenuItem>
                    {!menuAnchor.message?.isRecalled && (
                        <MenuItem onClick={handlePinMessage} disabled={isPinning} sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, '&:hover': { bgcolor: '#f0f2f5' } }}>
                            <PushPinIcon sx={{ fontSize: 20, color: '#555e6d' }} />
                            Ghim
                        </MenuItem>
                    )}
                </Menu>

                {/* Reaction Detail Modal - Dark Mode */}
                <Dialog
                    open={reactionDetailOpen}
                    onClose={handleCloseReactionDetail}
                    maxWidth="xs"
                    fullWidth
                    PaperProps={{
                        sx: {
                            borderRadius: 3,
                            bgcolor: 'white',
                            color: '#424242ff',
                        }
                    }}
                >
                    <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 0, color: '#424242ff' }}>
                        <Typography fontWeight={600} color="#424242ff">Biểu cảm</Typography>
                        <IconButton size="small" onClick={handleCloseReactionDetail} sx={{ color: '#424242ff' }}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </DialogTitle>

                    <DialogContent sx={{ pt: 1, bgcolor: "white" }}>
                        {selectedMessageReactions && (
                            <>
                                {/* Tabs */}
                                <Tabs
                                    value={activeTab}
                                    onChange={(_, newValue) => setActiveTab(newValue)}
                                    variant="scrollable"
                                    scrollButtons="auto"
                                    sx={{
                                        minHeight: 40,
                                        borderBottom: '1px solid #3e4042',
                                        '& .MuiTab-root': {
                                            minHeight: 40,
                                            textTransform: 'none',
                                            color: '#424242ff',
                                            '&.Mui-selected': { color: '#2d88ff' },
                                        },
                                        '& .MuiTabs-indicator': { bgcolor: '#2d88ff' },
                                    }}
                                >
                                    <Tab
                                        value="ALL"
                                        label={`Tất cả ${selectedMessageReactions.emotions.length}`}
                                    />
                                    {Object.entries(
                                        selectedMessageReactions.emotions.reduce((acc, e) => {
                                            acc[e.emotionType] = (acc[e.emotionType] || 0) + 1;
                                            return acc;
                                        }, {} as Record<string, number>)
                                    ).map(([type, count]) => (
                                        <Tab
                                            key={type}
                                            value={type}
                                            label={
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                    <span>{EMOJI_MAP[type as EmotionType] || type}</span>
                                                    <span>{count}</span>
                                                </Box>
                                            }
                                        />
                                    ))}
                                </Tabs>

                                {/* User list */}
                                <List sx={{ pt: 1 }}>
                                    {selectedMessageReactions.emotions
                                        .filter(e => activeTab === 'ALL' || e.emotionType === activeTab)
                                        .map((emotion, index) => (
                                            <ListItem
                                                key={`${emotion.userId}-${index}`}
                                                sx={{
                                                    padding: 1,
                                                    cursor: emotion.userId === userId ? 'pointer' : 'default',
                                                    borderRadius: 2,

                                                    '&:hover': emotion.userId === userId ? { bgcolor: 'rgba(228, 228, 228, 0.5)' } : {},
                                                }}
                                                onClick={() => {
                                                    if (emotion.userId === userId && selectedMessageReactions) {
                                                        handleUnreact(selectedMessageReactions.messageId);
                                                    }
                                                }}
                                                secondaryAction={
                                                    <Typography fontSize={20}>
                                                        {EMOJI_MAP[emotion.emotionType] || emotion.emotionType}
                                                    </Typography>
                                                }
                                            >
                                                <ListItemAvatar>
                                                    <Avatar
                                                        src={(() => {
                                                            if (emotion.userId === userId) return undefined;
                                                            const participant = selectedConversation.participants?.find(p => p.user._id === emotion.userId);
                                                            return participant?.user?.avatar;
                                                        })()}
                                                        sx={{ width: 36, height: 36 }}
                                                    >
                                                        {(() => {
                                                            if (emotion.userId === userId) return undefined;
                                                            const participant = selectedConversation.participants?.find(p => p.user._id === emotion.userId);
                                                            const name = participant ? `${participant.user.firstName || ''} ${participant.user.lastName || ''}`.trim() : '';
                                                            return name ? name[0].toUpperCase() : 'U';
                                                        })()}
                                                    </Avatar>
                                                </ListItemAvatar>
                                                <ListItemText
                                                    primary={
                                                        <Typography fontSize={14} fontWeight={500} color="#424242ff">
                                                            {emotion.userId === userId
                                                                ? 'Bạn'
                                                                : (() => {
                                                                    const participant = selectedConversation.participants?.find(p => p.user._id === emotion.userId);
                                                                    if (participant) {
                                                                        return `${participant.user.firstName || ''} ${participant.user.lastName || ''}`.trim() || participant.user.username || 'User';
                                                                    }
                                                                    return 'User';
                                                                })()}
                                                        </Typography>
                                                    }
                                                    secondary={
                                                        emotion.userId === userId ? (
                                                            <Typography fontSize={12} color="#b0b3b8">
                                                                Nhấp để gỡ
                                                            </Typography>
                                                        ) : null
                                                    }
                                                />
                                            </ListItem>
                                        ))}
                                </List>
                            </>
                        )}
                    </DialogContent>
                </Dialog>

                {/* Input Area - Hide if user left or was kicked from group */}
                {isActiveMember ? (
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
                ) : (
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
                        <Box sx={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', bgcolor: '#f0f2f5' }}>
                            <Box
                                sx={{
                                    flex: 1,
                                    overflow: 'auto',
                                    p: 1.5,
                                    '& .emoji-mart': {
                                        bgcolor: 'transparent',
                                        border: 'none',
                                    },
                                    '& .emoji-mart-scroll': {
                                        maxHeight: '380px',
                                    },
                                    '& .emoji-mart-category-label': {
                                        fontSize: '13px',
                                        fontWeight: 600,
                                        color: '#111827',
                                        padding: '8px 0',
                                        bgcolor: 'transparent',
                                    },
                                    '& .emoji-mart-emoji': {
                                        padding: '6px',
                                        borderRadius: '8px',
                                        '&:hover': {
                                            bgcolor: '#e4e6eb',
                                        },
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
                                    locale="vi"
                                    theme="light"
                                    previewPosition="none"
                                    skinTonePosition="none"
                                    perLine={8}
                                    emojiSize={36}
                                    emojiButtonSize={44}
                                    maxFrequentRows={0}
                                    navPosition="bottom"
                                    searchPosition="none"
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
                                        }}
                                    >
                                        {!mentionAvatar && mentionFallback.initials}
                                    </Avatar>
                                );
                            })()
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

            {/* Dialog thêm bạn vào nhóm */}
            <AddMemberDialog
                open={addMemberDialogOpen}
                onClose={() => {
                    setAddMemberDialogOpen(false);
                }}
                conversationId={selectedConversation._id}
                friends={friendsList}
            />

            {/* Dialog tạo nhóm */}
            <CreateGroupDialog
                open={createGroupDialogOpen}
                onClose={() => setCreateGroupDialogOpen(false)}
                onCreated={(conversation) => {
                    router.push(`/chat/${conversation._id}`);
                }}
            />

            {/* Recall Message Modal */}
            <RecallMessageModal
                open={recallMessageModalOpen}
                onClose={handleCloseRecallModal}
                messageId={recallMessageId || ''}
                conversationId={selectedConversation._id}
                isSender={recallMessageSenderId === userId}
                socketChat={socketChat}
            />

            <ForwardMessageDialog
                open={forwardDialogOpen}
                onClose={handleCloseForwardDialog}
                userId={userId}
                messageToForward={forwardMessage}
            />

            {/* Chat Info Sidebar */}
            <NewChatInfoSidebar
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                conversation={selectedConversation}
                userId={userId}
                isMuted={selectedConversation.participants?.find(p => p.user._id === userId)?.isMuted}
                isPinned={selectedConversation.participants?.find(p => p.user._id === userId)?.isPinned ?? false}
                onMuteToggle={handleMuteToggle}
                onPinToggle={handlePinToggle}
                onCreateGroup={handleCreateGroup}
                onAddMember={handleAddMember}
                onManageGroup={handleManageGroup}
                onDeleteHistory={handleDeleteHistoryClick}
                onLeaveGroup={handleLeaveGroup}
                onReport={handleReport}
            />

            {/* Search Messages Panel */}
            <SearchMessages
                isOpen={searchOpen}
                onClose={() => setSearchOpen(false)}
                conversationId={selectedConversation._id}
                participants={selectedConversation.participants}
                onMessageClick={handleSearchMessageClick}
            />

            {/* Confirm Leave Group Dialog */}
            <Dialog
                open={leaveGroupDialogOpen}
                onClose={() => !isLeavingGroup && setLeaveGroupDialogOpen(false)}
                PaperProps={{
                    sx: {
                        borderRadius: 3,
                        minWidth: 200,
                    }
                }}
            >
                <DialogTitle sx={{ pb: 1 }}>
                    <Typography fontWeight={600} fontSize={18}>
                        Rời nhóm
                    </Typography>
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary">
                        Bạn có chắc chắn muốn rời khỏi nhóm &quot;{selectedConversation.nickname || displayName}&quot;? Bạn sẽ không thể xem tin nhắn trong nhóm nữa.
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', mt: 3 }}>
                        <Button
                            variant="outlined"
                            onClick={() => setLeaveGroupDialogOpen(false)}
                            disabled={isLeavingGroup}
                            sx={{ borderRadius: 2 }}
                        >
                            Hủy
                        </Button>
                        <Button
                            variant="contained"
                            color="error"
                            onClick={confirmLeaveGroup}
                            disabled={isLeavingGroup}
                            sx={{ borderRadius: 2 }}
                        >
                            {isLeavingGroup ? "Đang xử lý..." : "Rời nhóm"}
                        </Button>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* Confirm Delete History Dialog */}
            <Dialog
                open={deleteHistoryDialogOpen}
                onClose={() => !isDeletingHistory && setDeleteHistoryDialogOpen(false)}
                PaperProps={{
                    sx: {
                        borderRadius: 3,
                        minWidth: 200,
                    }
                }}
            >
                <DialogTitle sx={{ pb: 1 }}>
                    <Typography fontWeight={600} fontSize={18}>
                        Xóa lịch sử trò chuyện
                    </Typography>
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary">
                        Bạn có chắc chắn muốn xóa lịch sử trò chuyện? Hành động này sẽ xóa toàn bộ tin nhắn và không thể hoàn tác.
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', mt: 3 }}>
                        <Button
                            variant="outlined"
                            onClick={() => setDeleteHistoryDialogOpen(false)}
                            disabled={isDeletingHistory}
                            sx={{ borderRadius: 2 }}
                        >
                            Hủy
                        </Button>
                        <Button
                            variant="contained"
                            color="error"
                            onClick={confirmDeleteHistory}
                            disabled={isDeletingHistory}
                            sx={{ borderRadius: 2 }}
                        >
                            {isDeletingHistory ? "Đang xóa..." : "Xóa"}
                        </Button>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* Lightbox for image gallery */}
            <Lightbox
                open={lightboxOpen}
                close={() => setLightboxOpen(false)}
                slides={lightboxImages}
                index={lightboxIndex}
                plugins={[Zoom, Download, Counter]}
                zoom={{
                    maxZoomPixelRatio: 5,
                    scrollToZoom: true,
                }}
                on={{
                    view: ({ index }) => setLightboxIndex(index),
                }}
                styles={{
                    container: { backgroundColor: "rgba(0, 0, 0, 0.92)" },
                }}
                carousel={{ finite: lightboxImages.length <= 1 }}
            />

            {/* Toolbar "..." More Menu */}
            <Menu
                anchorEl={moreMenuAnchor}
                open={Boolean(moreMenuAnchor)}
                onClose={() => setMoreMenuAnchor(null)}
                anchorOrigin={{ vertical: "top", horizontal: "center" }}
                transformOrigin={{ vertical: "bottom", horizontal: "center" }}
                PaperProps={{
                    sx: {
                        borderRadius: 3,
                        boxShadow: "0 4px 20px rgba(0,0,0,0.12)",
                        minWidth: 200,
                        py: 0.5,
                    },
                }}
            >
                <MenuItem
                    onClick={() => {
                        setMoreMenuAnchor(null);
                        setCreatePollDialogOpen(true);
                    }}
                    sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, "&:hover": { bgcolor: "#f0f2f5" } }}
                >
                    <PollIcon sx={{ fontSize: 20, color: "#555e6d" }} />
                    Tạo bình chọn
                </MenuItem>
            </Menu>

            {/* Create Poll Dialog */}
            <CreatePollDialog
                open={createPollDialogOpen}
                onClose={() => setCreatePollDialogOpen(false)}
                conversationId={selectedConversation._id}
                onCreated={(pollMessage) => {
                    // Inject poll message into cache to ensure it shows immediately
                    queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                        [QUERY_KEYS.CHATS, selectedConversation._id],
                        (oldData) => {
                            if (!oldData) {
                                return {
                                    pages: [{ data: [pollMessage], pagination: { page: 1, limit: 15, total: 1, hasMore: false } }],
                                    pageParams: [undefined],
                                };
                            }
                            // Check if already exists (from message:new event)
                            const exists = oldData.pages.some(p => p.data.some(m => m._id === pollMessage._id));
                            if (exists) return oldData;
                            const newPages = [...oldData.pages];
                            const lastIndex = newPages.length - 1;
                            newPages[lastIndex] = {
                                ...newPages[lastIndex],
                                data: [...newPages[lastIndex].data, pollMessage],
                            };
                            return { ...oldData, pages: newPages };
                        }
                    );
                    setTimeout(() => {
                        virtuosoRef.current?.scrollToIndex({ index: 'LAST', behavior: 'auto' });
                    }, 100);
                }}
            />
        </Box >
    );
}
