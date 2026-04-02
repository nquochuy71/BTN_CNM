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
    InputAdornment,
    Button,
    Checkbox,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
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
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import Chip from "@mui/material/Chip";
import SearchIcon from "@mui/icons-material/Search";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import BoltIcon from "@mui/icons-material/Bolt";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import CloudQueueIcon from "@mui/icons-material/CloudQueue";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import PeopleIcon from "@mui/icons-material/People";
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
import { MessagesResponse } from "@/services/chat.service";
import { useOnlineStatusStore, formatLastActiveDetailed } from "@/stores/useOnlineStatusStore";
import NewChatInfoSidebar from "./NewChatInfoSidebar";
import { getThemeById } from "@/constants/chatThemes";
import { uploadService } from "@/services/upload.service";
import { relationshipService } from "@/services/relationship.service";
import { conversationService } from "@/services/conversation.service";
import { ConversationResponseData } from "@/types/conversation";
import { useRouter } from "next/navigation";
import RecallMessageModal, { RecallType } from "./RecallMessageModal";
import Image from "next/image";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import dynamic from "next/dynamic";
import "react-quill-new/dist/quill.snow.css";
import DOMPurify from "dompurify";
import CreatePollDialog from "@/components/shared/CreatePollDialog";
import PollIcon from "@mui/icons-material/Poll";
import SearchMessages from "./SearchMessages";

const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });


interface SelectedConversation {
    _id: string;
    fullName: string;
    avatar: string;
    status: "online" | "offline";
    otherId: string;
    lastActive?: string;
    quickReaction?: string;
    nickname?: string;
    myNickname?: string;
    isMuted?: boolean;
    theme?: string;
    type?: "DIRECT" | "GROUP";
    participantsCount?: number;
    creator?: string;
    groupName?: string; // Tên nhóm
    pinnedMessage?: string; // ID of pinned message
    pinnedBy?: string; // ID of user who pinned
    pinnedAt?: Date; // When message was pinned
    settings?: {
        allowMembersToAdd?: boolean;
        onlyAdminCanChat?: boolean;
        requireApproval?: boolean;
    };
    joinRequests?: Array<{
        user: {
            _id: string;
            firstName?: string;
            lastName?: string;
            username?: string;
            avatar?: string;
        };
        description?: string;
        requestedAt: Date;
    }>;
    participants?: Array<{
        user: {
            _id: string;
            avatar?: string;
            firstName?: string;
            lastName?: string;
            username: string;
        };
        isAdmin?: boolean;
        leftAt?: Date;
        kickedAt?: Date;
        isPinned?: boolean;
        isMuted?: boolean;
        nickname?: string;
        joinedAt?: Date;
    }>; // Danh sách thành viên nhóm
}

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
const GroupAvatarComposite = ({ participants, size = 40 }: {
    participants: Array<{
        user: {
            _id: string;
            avatar?: string;
            firstName?: string;
            lastName?: string;
            username: string;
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
                {allParticipants.map((p, idx) => (
                    <Avatar
                        key={p.user._id}
                        src={p.user.avatar}
                        sx={{
                            width: itemSize,
                            height: itemSize,
                            position: 'absolute',
                            ...positions[idx],
                            border: '2px solid white',
                            boxSizing: 'content-box',
                        }}
                    />
                ))}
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
                {allParticipants.map((p, idx) => (
                    <Avatar
                        key={p.user._id}
                        src={p.user.avatar}
                        sx={{
                            width: itemSize,
                            height: itemSize,
                            position: 'absolute',
                            ...positions[idx],
                            border: '2px solid white',
                            boxSizing: 'content-box',
                        }}
                    />
                ))}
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
                {allParticipants.map((p, idx) => (
                    <Avatar
                        key={p.user._id}
                        src={p.user.avatar}
                        sx={{
                            width: itemSize,
                            height: itemSize,
                            position: 'absolute',
                            ...positions[idx],
                            border: '2px solid white',
                            boxSizing: 'content-box',
                        }}
                    />
                ))}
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
            {allParticipants.slice(0, 3).map((p, idx) => (
                <Avatar
                    key={p.user._id}
                    src={p.user.avatar}
                    sx={{
                        width: itemSize,
                        height: itemSize,
                        position: 'absolute',
                        ...positions[idx],
                        border: '2px solid white',
                        boxSizing: 'content-box',
                    }}
                />
            ))}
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
    SYSTEM = 'SYSTEM', // Thông báo hệ thống (vd: X đã tham gia nhóm)
    POST = 'POST', // Bài viết được chia sẻ
    STORY_REPLY = 'STORY_REPLY', // Trả lời story
    CHATBOT = 'CHATBOT', // Tin nhắn từ AI chatbot
    CALL = 'CALL', // Cuộc gọi video/audio
}

export enum CallStatus {
    MISSED = 'MISSED',
    CANCELLED = 'CANCELLED',
    REJECTED = 'REJECTED',
    ENDED = 'ENDED',
}

export default function AreaChatMessages({ selectedConversation, userId, userFullName, userAvatar, onVideoCall, onVoiceCall, onConversationUpdate }: {
    selectedConversation: SelectedConversation,
    userId: string,
    userFullName: string,
    userAvatar: string,
    onVideoCall: () => void;
    onVoiceCall?: () => void;
    onConversationUpdate?: (conversation: any) => void;
}) {
    const { socketChat } = useSocket();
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
    const [isUploading, setIsUploading] = useState(false);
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
    const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
    const [isAddingMembers, setIsAddingMembers] = useState(false);
    // State cho dialog tạo nhóm
    const [createGroupDialogOpen, setCreateGroupDialogOpen] = useState(false);
    const [groupName, setGroupName] = useState('');
    const [groupAvatar, setGroupAvatar] = useState<string | null>(null);
    const [isCreatingGroup, setIsCreatingGroup] = useState(false);
    const [filterTab, setFilterTab] = useState('Tất cả');
    const [searchFriendQuery, setSearchFriendQuery] = useState('');
    const [typeMessage, setTypeMessage] = useState<MessageType>(MessageType.TEXT);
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

    // State for confirm dialogs (leave group / delete history)
    const [leaveGroupDialogOpen, setLeaveGroupDialogOpen] = useState(false);
    const [deleteHistoryDialogOpen, setDeleteHistoryDialogOpen] = useState(false);
    const [isLeavingGroup, setIsLeavingGroup] = useState(false);
    const [isDeletingHistory, setIsDeletingHistory] = useState(false);

    // State cho lightbox
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [lightboxImages, setLightboxImages] = useState<{ src: string }[]>([]);
    const [lightboxIndex, setLightboxIndex] = useState(0);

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

    const queryClient = useQueryClient();
    const virtuosoRef = useRef<VirtuosoHandle>(null);

    // State for quick reaction button press-hold
    const [quickReactionSize, setQuickReactionSize] = useState(24);
    const [isHoldingQuickReaction, setIsHoldingQuickReaction] = useState(false);
    const isHoldingQuickReactionRef = useRef(false); // Ref to avoid stale closure
    const quickReactionIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const quickReactionStartTimeRef = useRef<number>(0);
    const MIN_EMOJI_SIZE = 24;
    const MAX_EMOJI_SIZE = 64;

    // Get real-time online status - just read from store
    const onlineUsers = useOnlineStatusStore(state => state.onlineUsers);

    const {
        data: chatData,
        fetchPreviousPage,
        hasPreviousPage,
        isFetchingPreviousPage,
        isLoading
    } = useChatByConversationId(selectedConversation._id);

    const [newMessage, setNewMessage] = useState("");
    const [richTextMode, setRichTextMode] = useState(false);
    const [richTextContent, setRichTextContent] = useState("");

    // Real-time status from store
    const otherUserStatus = useMemo(() => {
        const storeStatus = onlineUsers[selectedConversation.otherId];
        if (storeStatus) {
            return {
                isOnline: storeStatus.isOnline,
                lastActive: storeStatus.lastActive
            };
        }
        return {
            isOnline: selectedConversation.status === 'online',
            lastActive: selectedConversation.lastActive
        };
    }, [onlineUsers, selectedConversation.otherId, selectedConversation.status, selectedConversation.lastActive]);

    // Status display text
    const statusText = useMemo(() => {
        if (otherUserStatus.isOnline) {
            return 'Đang hoạt động';
        }
        return formatLastActiveDetailed(otherUserStatus.lastActive);
    }, [otherUserStatus]);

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

    // Calculate firstItemIndex based on total older messages
    const firstItemIndex = useMemo(() => {
        if (!pages || pages.length <= 1) return 10000;
        const totalOlderMessages = pages
            .slice(0, -1)
            .reduce((sum, page) => sum + page.data.length, 0);
        return 10000 - totalOlderMessages;
    }, [pages]);

    /**
     * Handle chọn file / hình ảnh từ input.
     * Yêu cầu: chọn xong là gửi luôn, không cần bấm nút gửi nữa.
     */
    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;

        if (!socketChat || !files || files.length === 0) return;

        setIsUploading(true);
        try {
            const fileArray = Array.from(files);

            // Upload nhiều file lên Cloudinary
            const uploadResults = await uploadService.uploadMultiple(fileArray);
            console.log("upload Results: ", uploadResults);

            if (!uploadResults || uploadResults.data.length === 0) {
                setIsUploading(false);
                return;
            }

            // Tự động xác định type dựa trên file đầu tiên
            const firstMediaType = uploadResults.data[0]?.mediaType;
            const messageType = firstMediaType === "IMAGE" ? "IMAGE" : firstMediaType === "VIDEO" ? "VIDEO" : "FILE";

            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type: messageType,
                content: newMessage || (messageType === "IMAGE" ? "📷 Hình ảnh" : messageType === "VIDEO" ? "🎬 Video" : "📎 File đính kèm"),
                attachments: uploadResults
                    .data
                    .filter((r) => r && r.url) // Lọc các phần tử hợp lệ
                    .map((r) => ({
                        url: r.url,
                        fileName: r.fileName,
                        fileSize: r.fileSize,
                        mediaType: r.mediaType,
                    })),
            };

            socketChat.emit("message", payload);
            setNewMessage("");
        } catch (error) {
            console.error("Upload failed:", error);
        } finally {
            setIsUploading(false);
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
        setChatThemeId(selectedConversation.theme || 'default');
        setQuickReaction(selectedConversation.quickReaction || '👍');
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
            if (msg.conversationId !== selectedConversation._id) return;

            // Mark conversation as read immediately when receiving new message in active conversation
            socketChat.emit("conversation:markRead", { conversationId: selectedConversation._id });

            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) {
                        return {
                            pages: [{ data: [msg], pagination: { page: 1, limit: 15, total: 1, hasMore: false } }],
                            pageParams: [undefined],
                        };
                    }

                    // Check if message already exists (prevent duplicates)
                    const messageExists = oldData.pages.some(page =>
                        page.data.some(m => m._id === msg._id)
                    );
                    if (messageExists) return oldData;

                    // Add to the LAST page (most recent messages)
                    const newPages = [...oldData.pages];
                    const lastIndex = newPages.length - 1;
                    newPages[lastIndex] = {
                        ...newPages[lastIndex],
                        data: [...newPages[lastIndex].data, msg],
                    };
                    return {
                        ...oldData,
                        pages: newPages,
                    };
                }
            );
            // Scroll to bottom when new message
            setTimeout(() => {
                virtuosoRef.current?.scrollToIndex({
                    index: 'LAST',
                    behavior: 'smooth',
                });
            }, 100);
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

        // Poll update handler
        const handlePollUpdated = (updatedMessage: MessageResponse) => {
            if (updatedMessage.conversationId?.toString() !== selectedConversation._id) return;
            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.MESSAGES, selectedConversation._id],
                (old) => {
                    if (!old) return old;
                    return {
                        ...old,
                        pages: old.pages.map((page) => ({
                            ...page,
                            messages: page.data.map((msg) =>
                                msg._id === updatedMessage._id ? updatedMessage : msg
                            ),
                        })),
                    };
                }
            );
        };
        socketChat.on("poll:updated", handlePollUpdated);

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
        };
    }, [socketChat, selectedConversation._id, queryClient, handleMessageReacted, handleMessageEdited, userId]);

    // Load more messages when scrolling to top
    const handleStartReached = useCallback(() => {
        if (hasPreviousPage && !isFetchingPreviousPage) {
            fetchPreviousPage();
        }
    }, [hasPreviousPage, isFetchingPreviousPage, fetchPreviousPage]);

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

        // Rich text mode: strip HTML to check if there's real content, send as HTML
        if (richTextMode) {
            const stripped = richTextContent.replace(/<[^>]*>/g, '').trim();
            if (stripped && socketChat) {
                const payload: SendMessagePayload = {
                    conversationId: selectedConversation._id,
                    senderId: userId,
                    type: 'TEXT',
                    content: richTextContent,
                };
                socketChat.emit("message", payload);
                setRichTextContent("");
            }
            return;
        }

        if (newMessage.trim() && socketChat) {
            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'TEXT',
                content: newMessage,
            };
            socketChat.emit("message", payload);
            setNewMessage("");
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

    const handleOpenRecallModal = () => {
        if (menuAnchor.message) {
            setRecallMessageId(menuAnchor.message._id);
            setRecallMessageSenderId(menuAnchor.message.senderId.toString());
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
        if (message.senderId.toString() !== userId) return;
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

    // Handler for quick reaction change
    const handleQuickReactionChange = (emoji: string) => {
        if (!socketChat) return;
        socketChat.emit('conversation:changeQuickReaction', {
            conversationId: selectedConversation._id,
            quickReactionEmoji: emoji,
        });
        setQuickReaction(emoji);
    };

    // Handler for theme change
    const handleThemeChange = (themeId: string) => {
        if (!socketChat) return;
        socketChat.emit('conversation:changeTheme', {
            conversationId: selectedConversation._id,
            themeId: themeId,
        });
        setChatThemeId(themeId);
    };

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

        socketChat.emit(event, { conversationId: selectedConversation._id }, (response: { success: boolean; error?: string; conversation?: any }) => {
            if (response.success) {
                toast.success(successMessage);
            } else {
                toast.error(response.error || 'Thao tác thất bại');
            }
        });
    };

    // Handler for manage group
    const handleManageGroupClick = () => {
        // Open group settings or management panel
        setSidebarOpen(true);
        toast.info("Mở cài đặt nhóm trong sidebar");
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
            // Filter out friends who are already in the conversation
            const existingMemberIds = selectedConversation.participants?.map(p => p.user._id) || [];
            const availableFriends = (friendsResponse.data || []).filter(
                friend => !existingMemberIds.includes(friend._id)
            );
            setFriendsList(availableFriends);
            setSelectedFriends([]);
            setAddMemberDialogOpen(true);
        } catch (error) {
            console.error("Failed to load friends:", error);
        }
    };
    const handleOpenDialogAddmember = async () => {
        const friendsResponse = await relationshipService.getFriends();
        const resdata = friendsResponse.data || [];
        const currentActiveConversation = selectedConversation;
        if (currentActiveConversation.type !== "GROUP") {
            // Không cho thêm thành viên vào cuộc trò chuyện trực tiếp
            return;
        }
        const currentMembers = currentActiveConversation.participants?.map(p => p.user._id) || [];
        const availableFriends = resdata.filter(
            friend => !currentMembers.includes(friend._id)
        );
        setFriendsList(availableFriends);
        setAddMemberDialogOpen(true);
    }

    // Handler for manage group
    const handleManageGroup = () => {
        // Open sidebar to manage group settings
        setSidebarOpen(true);
    };

    // Handler for create group from direct chat
    const handleCreateGroup = async () => {
        try {
            const friendsResponse = await relationshipService.getFriends();
            setFriendsList(friendsResponse.data || []);
            setSelectedFriends([]);
            setGroupName('');
            setGroupAvatar(null);
            setCreateGroupDialogOpen(true);
        } catch (error) {
            console.error("Failed to load friends:", error);
        }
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
            socketChat.emit("message", payload);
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
                        {selectedConversation.fullName === 'My Document' ? (
                            <Avatar sx={{ width: 44, height: 44, bgcolor: '#e5efff', color: '#1d4ed8' }}>
                                <CloudQueueIcon />
                            </Avatar>
                        ) : selectedConversation.type === "GROUP" ? (
                            selectedConversation.avatar ? (
                                <Avatar src={selectedConversation.avatar} sx={{ width: 40, height: 40 }} />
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
                                <Avatar src={selectedConversation.avatar} sx={{ width: 44, height: 44 }} />
                            </Badge>
                        )}
                        <Box>
                            <Typography fontWeight={700} fontSize={16} color="#081c36">
                                {selectedConversation.type === "GROUP"
                                    ? (selectedConversation.groupName || selectedConversation.nickname || selectedConversation.fullName || 'Nhóm chat')
                                    : selectedConversation.fullName === 'My Document'
                                        ? 'My Document'
                                        : (selectedConversation.nickname || selectedConversation.fullName)}
                            </Typography>
                            {selectedConversation.type === "GROUP" && selectedConversation.participants ? (
                                <Box
                                    onClick={() => setSidebarOpen(true)}
                                    sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.25, cursor: "pointer", "&:hover": { textDecoration: "underline" } }}
                                >
                                    <PeopleIcon sx={{ fontSize: 14, color: "#7589a3" }} />
                                    <Typography variant="body2" fontSize={12} color="#7589a3">
                                        {selectedConversation.participants.filter((p: any) => !p.kickedAt && !p.leftAt).length} thành viên
                                    </Typography>
                                </Box>
                            ) : selectedConversation.fullName === 'My Document' ? (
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
                        {/* Icon Tạo nhóm - Chỉ hiển thị khi là DIRECT chat */}
                        {selectedConversation.type !== "GROUP" && (
                            <IconButton
                                size="small"
                                onClick={async () => {
                                    try {
                                        const friendsResponse = await relationshipService.getFriends();
                                        setFriendsList(friendsResponse.data || []);
                                        setSelectedFriends([]);
                                        setGroupName('');
                                        setGroupAvatar(null);
                                        setFilterTab('Tất cả');
                                        setCreateGroupDialogOpen(true);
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
                                <GroupAddOutlinedIcon fontSize="small" />
                            </IconButton>
                        )}
                        {/* Icon Add User vào nhóm - Hiển thị khi là DIRECT hoặc GROUP */}
                        {/* {selectedConversation.type === "DIRECT" && (
                            <IconButton
                                size="small"
                                onClick={async () => {
                                    try {
                                        const friendsResponse = await relationshipService.getFriends();
                                        setFriendsList(friendsResponse.data || []);
                                        setSelectedFriends([]);
                                        setAddMemberDialogOpen(true);
                                    } catch (error) {
                                        console.error("Failed to load friends:", error);
                                    }
                                }}
                                sx={{
                                    color: "#111827",
                                    "&:hover": { bgcolor: "#f3f4f6" },
                                }}
                            >
                                <PersonAddIcon fontSize="small" />
                            </IconButton>
                        )} */}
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
                        {/* Icon Video Call */}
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
                                        // Get sender name
                                        if (pinnedMessage.senderId === userId) {
                                            return "Bạn";
                                        }
                                        const sender = selectedConversation.participants?.find(
                                            p => p.user._id === pinnedMessage.senderId
                                        );
                                        if (sender?.user) {
                                            return sender.user.firstName && sender.user.lastName
                                                ? `${sender.user.firstName} ${sender.user.lastName}`
                                                : sender.user.username || "Ai đó";
                                        }
                                        return selectedConversation.fullName || "Ai đó";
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
                                    minWidth: 120,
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
                <Box sx={{ flex: 1, overflow: "hidden", background: chatTheme.background || '#e5e7eb' }}>
                    {isLoading ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
                            <CircularProgress />
                        </Box>
                    ) : (
                        <Virtuoso
                            key={selectedConversation._id}
                            ref={virtuosoRef}
                            style={{ height: '100%' }}
                            data={allMessages}
                            firstItemIndex={firstItemIndex}
                            initialTopMostItemIndex={allMessages.length - 1}
                            followOutput="smooth"
                            startReached={handleStartReached}
                            components={{
                                Header,
                            }}
                            itemContent={(index, message) => {
                                const actualIndex = index - firstItemIndex;
                                const isOwn = message.senderId === userId;
                                const showAvatar = actualIndex === 0 || (allMessages[actualIndex - 1]?.senderId !== message.senderId);

                                // SYSTEM message - centered giống Zalo
                                if (message.type === 'SYSTEM') {
                                    return (
                                        <Box
                                            key={message._id}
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
                                        <Box
                                            key={message._id}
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
                                    );
                                }

                                // POLL message - bình chọn
                                if (message.type === 'POLL' && message.pollData) {
                                    const poll = message.pollData;
                                    const totalVotes = poll.options.reduce((sum, opt) => sum + (opt.voters?.length || 0), 0);
                                    const isClosed = poll.closedAt ? new Date(poll.closedAt) < new Date() : false;
                                    const userHasVoted = poll.options.some((opt) => opt.voters?.some((v: string) => v === userId || v?.toString() === userId));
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
                                            {!isOwn && (
                                                <Avatar
                                                    src={
                                                        selectedConversation.type === 'GROUP'
                                                            ? selectedConversation.participants?.find(p => p.user._id === message.senderId?.toString())?.user.avatar
                                                            : selectedConversation.avatar
                                                    }
                                                    sx={{ width: 28, height: 28, visibility: showAvatar ? "visible" : "hidden" }}
                                                />
                                            )}
                                            <Box
                                                sx={{
                                                    maxWidth: 380,
                                                    minWidth: 300,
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
                                                        const hasVoted = option.voters?.some((v: string) => v === userId || v?.toString() === userId);
                                                        return (
                                                            <Box
                                                                key={option.id}
                                                                onClick={() => {
                                                                    if (isClosed) {
                                                                        toast.error("Bình chọn đã kết thúc");
                                                                        return;
                                                                    }
                                                                    if (!socketChat) return;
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
                                    <Box
                                        key={message._id}
                                        sx={{
                                            display: "flex",
                                            justifyContent: isOwn ? "flex-end" : "flex-start",
                                            alignItems: "flex-end",
                                            px: 2,
                                            pt: showAvatar ? 0.75 : 0.15,
                                            pb: 0.15,
                                            gap: 1,
                                        }}
                                    >
                                        {!isOwn && (
                                            <Box sx={{ position: 'relative', mb: 0.5 }}>
                                                <Avatar
                                                    src={
                                                        selectedConversation.type === 'GROUP'
                                                            ? selectedConversation.participants?.find(
                                                                p => p.user._id === message.senderId?.toString()
                                                            )?.user.avatar || selectedConversation.avatar
                                                            : selectedConversation.avatar
                                                    }
                                                    sx={{
                                                        width: 28,
                                                        height: 28,
                                                        visibility: showAvatar ? "visible" : "hidden",
                                                    }}
                                                />
                                                {/* Key icon cho chủ nhóm */}
                                                {selectedConversation.type === "GROUP" &&
                                                    selectedConversation.creator === message.senderId.toString() && (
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
                                        )}
                                        <Box
                                            sx={{
                                                maxWidth: "60%",
                                                display: "flex",
                                                flexDirection: "row",
                                                alignItems: "center",
                                            }}
                                        >
                                            {/* {isOwn &&
                                            <Typography
                                                variant="caption"
                                                color="#65676b"
                                                fontSize={11}
                                                sx={{ mt: 0.5, px: 1 }}
                                            >
                                                {formatTime(message.createdAt)}
                                            </Typography>
                                        } */}
                                            {/* <Paper
                                            sx={{
                                                p: 1.5,
                                                bgcolor: isOwn ? "#1877f2" : "#f0f2f5",
                                                color: isOwn ? "white" : "#050505",
                                                borderRadius: 4,
                                                wordBreak: "break-word",
                                                boxShadow: "none",
                                            }}
                                        >
                                            <Typography fontSize={15}>{message.content}</Typography>
                                        </Paper> */}
                                            <Box sx={{ position: 'relative', display: 'flex', flexDirection: isOwn ? 'row' : 'row-reverse', alignItems: 'center', gap: 0.5 }}>
                                                {/* 3-Action box - show on hover */}
                                                {!message.isRecalled && (
                                                    <Box
                                                        sx={{
                                                            display: 'flex',
                                                            flexDirection: isOwn ? 'row' : 'row-reverse',
                                                            alignItems: 'center',
                                                            gap: 0.25,
                                                            opacity: 0,
                                                            '.MuiBox-root:hover > &': { opacity: 1 },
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
                                                        <IconButton size="small" sx={{ p: 0.5, color: '#7589a3', '&:hover': { color: '#0068ff' } }}>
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
                                                {message.emotions && message.emotions.length > 0 && (
                                                    <Box
                                                        onClick={() => handleOpenReactionDetail(message)}
                                                        sx={{
                                                            position: 'absolute',
                                                            bottom: 25,
                                                            [isOwn ? 'left' : 'right']: 75,
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            bgcolor: 'white',
                                                            borderRadius: 3,
                                                            px: 0.5,
                                                            py: 0.25,
                                                            boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
                                                            cursor: 'pointer',
                                                            '&:hover': { boxShadow: '0 2px 6px rgba(0,0,0,0.2)' },
                                                        }}
                                                    >
                                                        {/* Stacked emoji icons */}
                                                        <Box sx={{ display: 'flex', position: 'relative', height: 18 }}>
                                                            {Object.keys(
                                                                message.emotions.reduce((acc, e) => {
                                                                    acc[e.emotionType] = true;
                                                                    return acc;
                                                                }, {} as Record<string, boolean>)
                                                            ).slice(0, 3).map((type, index) => (
                                                                <Box
                                                                    key={type}
                                                                    sx={{
                                                                        position: index === 0 ? 'relative' : 'absolute',
                                                                        left: index === 0 ? 0 : index * 10,
                                                                        fontSize: 14,
                                                                        zIndex: 3 - index,
                                                                        bgcolor: 'white',
                                                                        borderRadius: '50%',
                                                                        lineHeight: 1,
                                                                    }}
                                                                >
                                                                    {EMOJI_MAP[type as EmotionType] || type}
                                                                </Box>
                                                            ))}
                                                        </Box>

                                                    </Box>
                                                )}
                                                {/* Message content */}
                                                <Box
                                                    sx={{
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: isOwn ? 'flex-end' : 'flex-start',
                                                        justifyContent: 'flex-start'
                                                    }}
                                                >
                                                    {/* Sender name for GROUP messages (not own message) */}
                                                    {!isOwn && selectedConversation.type === 'GROUP' && showAvatar && (() => {
                                                        const sender = selectedConversation.participants?.find(
                                                            p => p.user._id === message.senderId?.toString()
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
                                                                    ? '18px 4px 18px 18px'
                                                                    : '4px 18px 18px 18px',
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
                                                                    : message.senderId === userId
                                                                        ? 'Bạn đã gỡ tin nhắn này'
                                                                        : message.content}
                                                            </Typography>
                                                        </Paper>
                                                    ) : message.type === 'IMAGE' && message.attachments && message.attachments.length > 0 ? (
                                                        // Tin nhắn hình ảnh: hiển thị tối đa 4 ảnh, có overlay nếu > 4
                                                        <Box
                                                            sx={{
                                                                display: 'grid',
                                                                gridTemplateColumns: 'repeat(2, 1fr)',
                                                                gap: 0.5,
                                                                maxWidth: 360,
                                                            }}
                                                        >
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
                                                                            maxWidth: 180,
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
                                                                            style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }}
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
                                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxWidth: 360 }}>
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
                                                            }}
                                                        >
                                                            {message.attachments.map((att, idx) => {
                                                                const fileExists = att.url && att.url.trim() !== '';
                                                                const fileExtension = att.fileName?.split('.').pop()?.toUpperCase() || '';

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
                                                                        <Box sx={{ flex: 1, minWidth: 0 }}>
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
                                                    ) : (
                                                        // Normal message with bubble - giống Zalo
                                                        <Paper
                                                            sx={{
                                                                px: 1.75,
                                                                py: 0.85,
                                                                bgcolor: isOwn ? chatTheme.messageBgOwn : chatTheme.messageBgOther,
                                                                color: (() => {
                                                                    const bg = isOwn ? chatTheme.messageBgOwn : chatTheme.messageBgOther;
                                                                    // Dark bg needs white text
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
                                                                    ? '18px 4px 18px 18px'
                                                                    : '4px 18px 18px 18px',
                                                                wordBreak: "break-word",
                                                                boxShadow: "none",
                                                                border: editingMessageId === message._id ? '2px solid #0068ff' : 'none',
                                                                width: 'fit-content',
                                                                maxWidth: "100%",
                                                            }}
                                                        >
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
                                                                <Typography fontSize={15} sx={{ lineHeight: 1.45, color: 'inherit' }}>
                                                                    {message.content}
                                                                </Typography>
                                                            )}
                                                        </Paper>
                                                    )}
                                                    <Typography
                                                        variant="caption"
                                                        sx={{
                                                            color: '#7589a3',
                                                            fontSize: 11,
                                                            display: 'block',
                                                            textAlign: isOwn ? 'right' : 'left',
                                                            width: "100%",
                                                            mt: 0.5,
                                                            px: 0.5,
                                                        }}
                                                    >
                                                        {formatTime(message.createdAt)}
                                                        {message.isEdited && ' · Đã chỉnh sửa'}
                                                    </Typography>
                                                </Box>

                                            </Box>
                                        </Box>
                                    </Box>
                                );
                            }}
                        />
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
                    {menuAnchor.message?.senderId === userId && menuAnchor.message?.type !== 'EMOJI' && canEditOrDelete && !menuAnchor.message?.isRecalled && (
                        <MenuItem onClick={() => menuAnchor.message && handleStartEdit(menuAnchor.message)} sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, '&:hover': { bgcolor: '#f0f2f5' } }}>
                            <EditIcon sx={{ fontSize: 20, color: '#555e6d' }} />
                            Chỉnh sửa
                        </MenuItem>
                    )}
                    {menuAnchor.message?.senderId === userId && canEditOrDelete && !menuAnchor.message?.isRecalled && (
                        <MenuItem onClick={handleOpenRecallModal} sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, '&:hover': { bgcolor: '#f0f2f5' } }}>
                            <DeleteIcon sx={{ fontSize: 20, color: '#555e6d' }} />
                            Thu hồi
                        </MenuItem>
                    )}
                    <MenuItem onClick={handleCloseMenu} sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, '&:hover': { bgcolor: '#f0f2f5' } }}>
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
                        <Typography fontWeight={600} color="#424242ff">Cảm xúc về tin nhắn</Typography>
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
                                                        src={emotion.userId === userId ? undefined : selectedConversation.avatar}
                                                        sx={{ width: 36, height: 36 }}
                                                    />
                                                </ListItemAvatar>
                                                <ListItemText
                                                    primary={
                                                        <Typography fontSize={14} fontWeight={500} color="#424242ff">
                                                            {emotion.userId === userId
                                                                ? 'Bạn'
                                                                : selectedConversation.fullName}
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
                                        setTypeMessage(MessageType.IMAGE);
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
                                        setTypeMessage(MessageType.FILE);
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
                                border: '1px solid #d1d5db',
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
                                    placeholder={`Nhập tin nhắn tới ${selectedConversation.nickname || selectedConversation.fullName}...`}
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
                                    fullWidth
                                    multiline
                                    maxRows={4}
                                    placeholder={editingMessageId ? "Nhập nội dung mới..." : `Nhập @, tin nhắn tới ${selectedConversation.nickname || selectedConversation.fullName}`}
                                    value={editingMessageId ? editContent : newMessage}
                                    onChange={(e) => editingMessageId ? setEditContent(e.target.value) : setNewMessage(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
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

            {/* Dialog thêm bạn vào nhóm */}
            <Dialog
                open={addMemberDialogOpen}
                onClose={() => {
                    setAddMemberDialogOpen(false);
                    setSelectedFriends([]);
                }}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography fontWeight={600} fontSize={18}>
                        {selectedConversation.type === "DIRECT" ? "Thêm bạn vào nhóm" : "Thêm người vào nhóm"}
                    </Typography>
                    <IconButton size="small" onClick={() => {
                        setAddMemberDialogOpen(false);
                        setSelectedFriends([]);
                    }}>
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    <Box sx={{ mt: 1 }}>
                        <TextField
                            fullWidth
                            placeholder="Tìm kiếm bạn bè"
                            size="small"
                            sx={{ mb: 2 }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon sx={{ color: '#9ca3af', fontSize: 18 }} />
                                    </InputAdornment>
                                ),
                            }}
                        />
                        <List sx={{ maxHeight: 400, overflow: 'auto' }}>
                            {friendsList.map((friend) => (
                                <ListItem
                                    key={friend._id}
                                    sx={{
                                        cursor: 'pointer',
                                        '&:hover': { bgcolor: '#f3f4f6' },
                                    }}
                                    onClick={() => {
                                        setSelectedFriends(prev =>
                                            prev.includes(friend._id)
                                                ? prev.filter(id => id !== friend._id)
                                                : [...prev, friend._id]
                                        );
                                    }}
                                >
                                    <Checkbox
                                        checked={selectedFriends.includes(friend._id)}
                                        sx={{ mr: 1 }}
                                    />
                                    <ListItemAvatar>
                                        <Avatar src={friend.avatar} />
                                    </ListItemAvatar>
                                    <ListItemText
                                        primary={`${friend.firstName || ''} ${friend.lastName || ''}`.trim() || friend.username}
                                        secondary={friend.username}
                                    />
                                </ListItem>
                            ))}
                        </List>
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
                            <Button
                                onClick={() => {
                                    setAddMemberDialogOpen(false);
                                    setSelectedFriends([]);
                                }}
                            >
                                Hủy
                            </Button>
                            <Button
                                variant="contained"
                                disabled={selectedFriends.length === 0 || isAddingMembers}
                                onClick={async () => {
                                    if (selectedFriends.length === 0 || !socketChat) return;
                                    setIsAddingMembers(true);
                                    try {
                                        // Add members one by one using socket
                                        for (const friendId of selectedFriends) {
                                            const result = await new Promise<{ success: boolean; error?: string }>((resolve) => {
                                                socketChat.emit(
                                                    'conversation:member:add',
                                                    { conversationId: selectedConversation._id, newUserId: friendId },
                                                    (response: { success: boolean; error?: string }) => resolve(response)
                                                );
                                            });

                                            if (!result.success) {
                                                throw new Error(result.error || 'Không thể thêm thành viên');
                                            }
                                        }

                                        toast.success(`Đã thêm ${selectedFriends.length} thành viên vào nhóm`);
                                        setAddMemberDialogOpen(false);
                                        setSelectedFriends([]);
                                    } catch (error) {
                                        console.error("Failed to add members:", error);
                                        toast.error((error as Error)?.message || "Không thể thêm thành viên. Vui lòng thử lại.");
                                    } finally {
                                        setIsAddingMembers(false);
                                    }
                                }}
                            >
                                {isAddingMembers ? "Đang thêm..." : `Thêm ${selectedFriends.length} người`}
                            </Button>
                        </Box>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* Dialog tạo nhóm */}
            <Dialog
                open={createGroupDialogOpen}
                onClose={() => {
                    setCreateGroupDialogOpen(false);
                    setSelectedFriends([]);
                    setGroupName('');
                    setGroupAvatar(null);
                    setFilterTab('Tất cả');
                }}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
                    <Typography fontWeight={600} fontSize={18}>
                        Tạo nhóm
                    </Typography>
                    <IconButton size="small" onClick={() => {
                        setCreateGroupDialogOpen(false);
                        setSelectedFriends([]);
                        setGroupName('');
                        setGroupAvatar(null);
                        setFilterTab('Tất cả');
                    }}>
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent sx={{ pt: 0 }}>
                    <Box sx={{ mt: 1 }}>
                        {/* Group Name và Avatar */}
                        <Box sx={{ display: 'flex', gap: 2, mb: 2, alignItems: 'center' }}>
                            <IconButton
                                component="label"
                                sx={{
                                    width: 56,
                                    height: 56,
                                    borderRadius: '50%',
                                    bgcolor: '#e4e6eb',
                                    border: '2px solid #e4e6eb',
                                    '&:hover': { bgcolor: '#d1d5db' },
                                }}
                            >
                                {groupAvatar ? (
                                    <Avatar src={groupAvatar} sx={{ width: 52, height: 52 }} />
                                ) : (
                                    <PhotoCameraIcon sx={{ color: '#65676b' }} />
                                )}
                                <input
                                    type="file"
                                    hidden
                                    accept="image/*"
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        try {
                                            const uploadResult = await uploadService.uploadFile(file);
                                            setGroupAvatar(uploadResult.url);
                                        } catch (error) {
                                            console.error("Failed to upload avatar:", error);
                                        }
                                    }}
                                />
                            </IconButton>
                            <TextField
                                fullWidth
                                placeholder="Nhập tên nhóm..."
                                value={groupName}
                                onChange={(e) => setGroupName(e.target.value)}
                                size="small"
                                sx={{
                                    '& .MuiOutlinedInput-root': {
                                        borderRadius: 2,
                                    },
                                }}
                            />
                        </Box>

                        {/* Search Bar */}
                        <TextField
                            fullWidth
                            placeholder="Nhập tên, số điện thoại, hoặc danh sách số điện thoại"
                            value={searchFriendQuery}
                            onChange={(e) => setSearchFriendQuery(e.target.value)}
                            size="small"
                            sx={{ mb: 2 }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon sx={{ color: '#9ca3af', fontSize: 18 }} />
                                    </InputAdornment>
                                ),
                                sx: {
                                    borderRadius: 2,
                                },
                            }}
                        />

                        {/* Filter Tabs */}
                        <Box sx={{ display: 'flex', gap: 1, mb: 2, overflowX: 'auto', pb: 1 }}>
                            {['Tất cả', 'Khách hàng', 'Gia đình', 'Công việc', 'Bạn bè', 'Trả lời sau'].map((tab) => (
                                <Chip
                                    key={tab}
                                    label={tab}
                                    onClick={() => setFilterTab(tab)}
                                    sx={{
                                        bgcolor: filterTab === tab ? '#1877f2' : '#e4e6eb',
                                        color: filterTab === tab ? 'white' : '#050505',
                                        fontWeight: filterTab === tab ? 600 : 400,
                                        '&:hover': {
                                            bgcolor: filterTab === tab ? '#1565c0' : '#d1d5db',
                                        },
                                    }}
                                />
                            ))}
                        </Box>

                        {/* Recent Conversations / Friends List */}
                        <Typography fontWeight={600} fontSize={14} sx={{ mb: 1, color: '#050505' }}>
                            Trò chuyện gần đây
                        </Typography>
                        <List sx={{ maxHeight: 300, overflow: 'auto', mb: 2 }}>
                            {friendsList
                                .filter(friend => {
                                    const name = `${friend.firstName || ''} ${friend.lastName || ''}`.trim() || friend.username;
                                    const matchesSearch = name.toLowerCase().includes(searchFriendQuery.toLowerCase()) ||
                                        friend.username?.toLowerCase().includes(searchFriendQuery.toLowerCase());
                                    // Filter logic có thể mở rộng dựa trên filterTab
                                    return matchesSearch;
                                })
                                .map((friend) => (
                                    <ListItem
                                        key={friend._id}
                                        sx={{
                                            cursor: 'pointer',
                                            borderRadius: 2,
                                            '&:hover': { bgcolor: '#f3f4f6' },
                                        }}
                                        onClick={() => {
                                            setSelectedFriends(prev =>
                                                prev.includes(friend._id)
                                                    ? prev.filter(id => id !== friend._id)
                                                    : [...prev, friend._id]
                                            );
                                        }}
                                    >
                                        <Checkbox
                                            checked={selectedFriends.includes(friend._id)}
                                            sx={{ mr: 1 }}
                                        />
                                        <ListItemAvatar>
                                            <Avatar src={friend.avatar} />
                                        </ListItemAvatar>
                                        <ListItemText
                                            primary={`${friend.firstName || ''} ${friend.lastName || ''}`.trim() || friend.username}
                                            secondary={friend.username}
                                        />
                                    </ListItem>
                                ))}
                        </List>

                        {/* Action Buttons */}
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, pt: 2, borderTop: '1px solid #e4e6eb' }}>
                            <Button
                                onClick={() => {
                                    setCreateGroupDialogOpen(false);
                                    setSelectedFriends([]);
                                    setGroupName('');
                                    setGroupAvatar(null);
                                    setFilterTab('Tất cả');
                                }}
                                sx={{ color: '#65676b' }}
                            >
                                Hủy
                            </Button>
                            <Button
                                variant="contained"
                                disabled={selectedFriends.length < 2 || isCreatingGroup}
                                onClick={async () => {
                                    if (selectedFriends.length < 2) return;
                                    if (!socketChat) {
                                        console.error('Socket not connected');
                                        return;
                                    }
                                    setIsCreatingGroup(true);
                                    try {
                                        // Use socket to create group (includes system message)
                                        const result = await new Promise<{ success: boolean; conversation?: ConversationResponseData; error?: string }>((resolve) => {
                                            socketChat.emit(
                                                'conversation:create-group',
                                                { memberIds: selectedFriends, groupName: groupName || undefined },
                                                (response: { success: boolean; conversation?: ConversationResponseData; error?: string }) => resolve(response)
                                            );
                                        });

                                        if (result.success && result.conversation) {
                                            // Invalidate query to ensure creator sees the new group
                                            await queryClient.invalidateQueries({
                                                queryKey: [QUERY_KEYS.CONVERSATION_BY_USER, userId]
                                            });
                                            // Update avatar if uploaded
                                            if (groupAvatar) {
                                                await conversationService.updateGroupAvatar(result.conversation._id, groupAvatar);
                                            }
                                            router.push(`/chat/${result.conversation._id}`);
                                            setCreateGroupDialogOpen(false);
                                            setSelectedFriends([]);
                                            setGroupName('');
                                            setGroupAvatar(null);
                                            setFilterTab('Tất cả');
                                        } else {
                                            throw new Error(result.error || 'Không thể tạo nhóm');
                                        }
                                    } catch (error) {
                                        console.error("Failed to create group:", error + "");
                                    } finally {
                                        setIsCreatingGroup(false);
                                    }
                                }}
                                sx={{
                                    bgcolor: '#1877f2',
                                    '&:hover': { bgcolor: '#1565c0' },
                                    '&:disabled': { bgcolor: '#e4e6eb', color: '#bcc0c4' },
                                }}
                            >
                                {isCreatingGroup ? "Đang tạo..." : `Tạo nhóm (${selectedFriends.length})`}
                            </Button>
                        </Box>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* Recall Message Modal */}
            <RecallMessageModal
                open={recallMessageModalOpen}
                onClose={handleCloseRecallModal}
                messageId={recallMessageId || ''}
                conversationId={selectedConversation._id}
                isSender={recallMessageSenderId === userId}
                socketChat={socketChat}
            />

            {/* Chat Info Sidebar */}
            <NewChatInfoSidebar
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                conversation={{
                    _id: selectedConversation._id,
                    fullName: selectedConversation.fullName,
                    avatar: selectedConversation.avatar,
                    status: selectedConversation.status,
                    otherId: selectedConversation.otherId,
                    lastActive: selectedConversation.lastActive,
                    nickname: selectedConversation.nickname,
                    type: selectedConversation.type,
                    participantsCount: selectedConversation.participantsCount,
                    creator: selectedConversation.creator,
                    participants: selectedConversation.participants,
                    settings: selectedConversation.settings,
                }}
                userId={userId}
                isMuted={selectedConversation.isMuted}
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
            />

            {/* Confirm Leave Group Dialog */}
            <Dialog
                open={leaveGroupDialogOpen}
                onClose={() => !isLeavingGroup && setLeaveGroupDialogOpen(false)}
                PaperProps={{
                    sx: {
                        borderRadius: 3,
                        minWidth: 400,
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
                        Bạn có chắc chắn muốn rời khỏi nhóm &quot;{selectedConversation.groupName || selectedConversation.fullName}&quot;? Bạn sẽ không thể xem tin nhắn trong nhóm nữa.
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
                        minWidth: 400,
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
                on={{
                    view: ({ index }) => setLightboxIndex(index),
                }}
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
            />
        </Box>
    );
}
