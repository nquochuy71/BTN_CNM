"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
    Box,
    Paper,
    Avatar,
    Typography,
    IconButton,
    CircularProgress,
    Button,
    Menu,
    MenuItem,
} from "@mui/material";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import VideocamIcon from "@mui/icons-material/Videocam";
import PhoneIcon from "@mui/icons-material/Phone";
import PushPinIcon from "@mui/icons-material/PushPin";
import ForwardIcon from "@mui/icons-material/Forward";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import { EditMessagePayload, EmotionType, MessageEditedEvent, MessageReactedEvent, ReactMessagePayload } from "@/types/chat";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import ReplyIcon from "@mui/icons-material/Reply";
import LockIcon from "@mui/icons-material/Lock";
import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import GroupsIcon from "@mui/icons-material/Groups";
import { useChatByConversationId } from "@/queries/useChatQueries";

import { MessageResponse, SendMessagePayload } from "@/types/chat";
import { formatTime } from "@/utils/formatDate";
import { useSocket } from "@/contexts/SocketContext";
import { useQueryClient, InfiniteData } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';
import { MessagesResponse, chatService } from "@/services/chat.service";
import { useOnlineStatusStore, formatLastActiveDetailed } from "@/stores/useOnlineStatusStore";
import { ChatTheme, getThemeById } from "@/constants/chatThemes";
import { themeService } from "@/services/theme.service";
import { uploadService } from "@/services/upload.service";
import { relationshipService } from "@/services/relationship.service";
import { ConversationResponseData } from "@/types/conversation";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { RecallType } from "./RecallMessageModal";
import dynamic from "next/dynamic";
import DOMPurify from "dompurify";
import PollIcon from "@mui/icons-material/Poll";
import { getAvatarFallback, normalizeAvatarUrl } from "@/utils/avatarFallback";
import { ChatHeader } from "./area-chat-message/ChatHeader";
import { ChatDialogs } from "./area-chat-message/ChatDialogs";
import { EMOJI_MAP, EMOJI_LIST, formatFileSize, fixCloudinaryRawUrl, downloadFileWithCustomName, MIN_EMOJI_SIZE, MAX_EMOJI_SIZE, isAiBotSender } from "./area-chat-message/area-chat-utils";


import { getFileIcon } from "./area-chat-message/getFileIcon";
import { getMessageAvatarData } from "@/components/chats/area-chat-message/getMessageAvatarData";
import { ChatInputArea } from "./area-chat-message/ChatInputArea";
import { MessageList } from "./area-chat-message/MessageList";
import { useAiStore } from "@/stores/useAiStore";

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
    ONGOING = 'ONGOING',
    MISSED = 'MISSED',
    CANCELLED = 'CANCELLED',
    REJECTED = 'REJECTED',
    ENDED = 'ENDED',
}

// JoinGroupCard đã được chuyển sang MessageList.tsx

export default function AreaChatMessages({ selectedConversation, userId, onVideoCall, onCallMessageAction, showBackToListButton = false, onBackToList }: {
    selectedConversation: ConversationResponseData,
    userId: string,
    onVideoCall: () => void;
    onCallMessageAction?: (callType: 'video' | 'audio', callStatus: string) => void;
    showBackToListButton?: boolean;
    onBackToList?: () => void;
}) {
    const { socketChat, isConnected } = useSocket();

    // We don't manually initialize from potentially stale DB status anymore.
    // The SocketContext refreshOnlineUsers will populate the online list accurately.
    const otherParticipant = useMemo(() =>
        selectedConversation.participants.find(p => p.user._id !== userId),
        [selectedConversation.participants, userId]
    );
    const displayName = useMemo(() => {
        if (selectedConversation.type === 'GROUP') return selectedConversation.nickname || 'Nhóm chat';
        if (selectedConversation.type === 'ALONE') return 'Lưu trữ cá nhân';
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
    const [dbThemes, setDbThemes] = useState<ChatTheme[]>([]);
    const chatTheme = getThemeById(chatThemeId, dbThemes);
    const [reactionAnchor, setReactionAnchor] = useState<{
        element: HTMLElement | null;
        messageId: string | null;
    }>({ element: null, messageId: null });

    const effectiveQuickReaction = useMemo(() => {
        // Nếu conversation có quickReaction riêng (ko phải mặc định), dùng nó
        if (selectedConversation.quickReaction && selectedConversation.quickReaction !== '👍') {
            return selectedConversation.quickReaction;
        }
        // Nếu theme có icon đặc biệt (ko phải mặc định), ưu tiên dùng icon của theme làm reaction nhanh
        if (chatTheme.icon && chatTheme.icon !== '💬' && chatTheme.icon !== '👍') {
            return chatTheme.icon;
        }
        return quickReaction;
    }, [quickReaction, chatTheme.icon, selectedConversation.quickReaction]);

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
    const [dissolveGroupDialogOpen, setDissolveGroupDialogOpen] = useState(false);
    const [isDissolvingGroup, setIsDissolvingGroup] = useState(false);

    // State cho lightbox
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [lightboxImages, setLightboxImages] = useState<{ src: string }[]>([]);
    const [lightboxIndex, setLightboxIndex] = useState(0);

    // State for highlighted search message
    const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
    const isAiThinking = useAiStore(state => state.thinkingConversations[selectedConversation._id] || false);
    const setThinking = useAiStore(state => state.setThinking);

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

    // /ai command hint
    const [showAiHint, setShowAiHint] = useState(false);
    const [activeAiMode, setActiveAiMode] = useState<{
        type: 'SUMMARY' | 'GUIDE' | 'TRANSLATE' | 'DEFAULT';
        label: string;
        color: string;
        icon: string;
        prefix: string;
    } | null>(null);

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
    const pendingOptimisticIdsRef = useRef<string[]>([]);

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

    const newMessageRef = useRef("");
    const [hasInput, setHasInput] = useState(false);
    const [richTextMode, setRichTextMode] = useState(false);
    const [richTextContent, setRichTextContent] = useState("");
    const [replyMsg, setReplyMsg] = useState<MessageResponse | null>(null);

    // @ Mention state
    const [mentionOpen, setMentionOpen] = useState(false);
    const [mentionFilter, setMentionFilter] = useState("");
    const [mentionAnchorEl, setMentionAnchorEl] = useState<HTMLElement | null>(null);
    const [mentionCursorPos, setMentionCursorPos] = useState(0);
    const messageInputRef = useRef<HTMLTextAreaElement>(null);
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
        const currentMsg = newMessageRef.current;
        const beforeAt = currentMsg.slice(0, mentionCursorPos);
        const lastAtIndex = beforeAt.lastIndexOf('@');
        if (lastAtIndex === -1) return;

        const displayText = mention._id === 'ALL' ? '@All' : `@${mention.name}`;
        const before = currentMsg.slice(0, lastAtIndex);
        const after = currentMsg.slice(mentionCursorPos);
        const updated = before + displayText + ' ' + after;

        // Track this mention for encoding when sending
        mentionsRef.current.push({
            _id: mention._id,
            name: mention.name,
            displayText,
        });

        newMessageRef.current = updated;
        setHasInput(updated.trim().length > 0);
        // Update DOM directly
        if (messageInputRef.current) {
            messageInputRef.current.value = updated;
        }
        setMentionOpen(false);
        setMentionFilter("");

        // Focus back to input
        setTimeout(() => {
            messageInputRef.current?.focus();
        }, 50);
    }, [mentionCursorPos]);

    const handleMessageInputChange = useCallback((value: string, cursorPos?: number) => {
        newMessageRef.current = value;
        const newHasInput = value.trim().length > 0;
        setHasInput(prev => prev !== newHasInput ? newHasInput : prev);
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
        // Check for /ai command hint
        const trimmed = value.trimStart();
        if (trimmed === '/' || trimmed === '/a' || trimmed === '/ai') {
            setShowAiHint(true);
        } else {
            setShowAiHint(false);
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

        // Fallback to database user info
        const otherUser = otherParticipant?.user;

        // Nếu socket đã kết nối hoàn toàn và store onlineUsers đã được đồng bộ, 
        // mà người này ko có trong store thì chắc chắn là offline.
        // Chỉ fallback dùng DB status khi socket chưa kết nối xong.
        const isActuallyOnline = isConnected ? false : (otherUser?.status === 'ACTIVE');

        return {
            isOnline: isActuallyOnline,
            lastActive: otherUser?.lastActive
        };
    }, [onlineUsers, otherId, otherParticipant, isConnected]);

    // Status display text
    const statusText = useMemo(() => {
        // Nếu là bot AI Assistant thì luôn online
        if (otherId === 'ai_assistant') return 'Đang hoạt động';

        if (otherUserStatus.isOnline) {
            return 'Đang hoạt động';
        }
        return formatLastActiveDetailed(otherUserStatus.lastActive);
    }, [otherUserStatus, otherId]);

    const resolveSenderId = useCallback((senderId: unknown): string => {
        if (!senderId) return '';
        if (typeof senderId === 'string') return senderId;
        if (typeof senderId === 'object' && senderId !== null) {
            const senderObj = senderId as { _id?: string; toString?: () => string };
            return senderObj._id?.toString() || senderObj.toString?.() || '';
        }
        return String(senderId);
    }, []);

    const getSenderDisplayName = useCallback((senderId: unknown, message?: MessageResponse): string => {
        const senderIdStr = resolveSenderId(senderId);
        if (!senderIdStr) return 'Ai đó';
        if (senderIdStr === userId) return 'Bạn';

        // 1. Kiểm tra nếu senderId là Object đã được populate và có role là BOT
        if (typeof senderId === 'object' && senderId !== null) {
            const s = senderId as { _id?: string; firstName?: string; lastName?: string; username?: string; role?: string };
            if (s.role === 'BOT' || s.username === 'ai_assistant') return 'Social Chat AI';
        }

        // 2. Kiểm tra trong danh sách thành viên (participants)
        const participant = selectedConversation.participants?.find(
            (p) => p.user._id === senderIdStr
        );

        if (participant?.user) {
            if (participant.user.role === 'BOT' || participant.user.username === 'ai_assistant') return 'Social Chat AI';
            return `${participant.user.firstName || ''} ${participant.user.lastName || ''}`.trim()
                || participant.user.username
                || 'Ai đó';
        }

        // 3. Kiểm tra thông tin senderInfo đính kèm trong tin nhắn (cho real-time socket)
        if (message && message.senderInfo) {
            const info = message.senderInfo;
            if (info.username === 'ai_assistant' || info.role === 'BOT') return 'Social Chat AI';
            return `${info.firstName || ''} ${info.lastName || ''}`.trim() || info.username || 'AI Assistant';
        }

        if (senderIdStr === 'ai_assistant') return 'Social Chat AI';

        return displayName || 'AI Assistant';
    }, [resolveSenderId, userId, selectedConversation.participants, displayName]);

    const getForwardedLabel = useCallback((message: MessageResponse): string => {
        const originalSenderId = message.originalSenderId;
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

    const getMessageAvatarDataMemo = useCallback((senderId: { _id?: string; firstName?: string; lastName?: string; username?: string; role?: string }, message?: MessageResponse) => {
        return getMessageAvatarData(senderId, message, {
            selectedConversation,
            displayAvatar,
            directFallbackAvatar
        });
    }, [selectedConversation, displayAvatar, directFallbackAvatar]);

    // Check if user is still active member of the group (not kicked/left)
    const isActiveMember = useMemo(() => {
        if (selectedConversation.type !== 'GROUP') return true;
        const myParticipant = selectedConversation.participants?.find(
            p => p.user._id === userId
        );
        if (!myParticipant) return false;
        return !myParticipant.leftAt && !myParticipant.kickedAt;
    }, [selectedConversation.type, selectedConversation.participants, userId]);

    const creatorId = useMemo(() => {
        const creator = selectedConversation.creator;
        if (creator && typeof creator === 'object') {
            return String((creator as { _id?: string })._id || '');
        }

        return String(creator || '');
    }, [selectedConversation.creator]);

    // Check if user is the group creator
    const isGroupCreator = useMemo(() => {
        return selectedConversation.type === 'GROUP' && creatorId === String(userId);
    }, [selectedConversation.type, creatorId, userId]);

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
                content: newMessageRef.current || (messageType === "IMAGE" ? "📷 Hình ảnh" : messageType === "VIDEO" ? "🎬 Video" : "📎 File đính kèm"),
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
            newMessageRef.current = "";
            setHasInput(false);
            setShowAiHint(false);
            if (messageInputRef.current) messageInputRef.current.value = "";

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
        setQuickReaction(selectedConversation.quickReaction || '👍');
        setChatThemeId(selectedConversation.theme || 'default');
    }, [selectedConversation._id, selectedConversation.theme, selectedConversation.quickReaction]);

    // Fetch DB themes (admin-created global + user's own) for rendering
    useEffect(() => {
        themeService.getAllAvailableThemes().then((themes) => {
            if (themes && themes.length > 0) {
                setDbThemes(themes);
            }
        });
    }, []);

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
    };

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

    const handleUnreact = (messageId: string) => {
        if (!socketChat) return;
        socketChat.emit('message:unreact', {
            messageId,
            conversationId: selectedConversation._id,
        });
        handleCloseReactionDetail();
    };

    const handleThemeUpdated = useCallback((data: { conversationId: string; themeId: string }) => {
        if (data.conversationId === selectedConversation._id) {
            setChatThemeId(data.themeId);
            themeService.getAllAvailableThemes().then(themes => {
                if (themes && themes.length > 0) setDbThemes(themes);
            });
        }
    }, [selectedConversation._id]);

    const handleQuickReactionUpdated = useCallback((data: { conversationId: string; quickReactionEmoji: string }) => {
        if (data.conversationId === selectedConversation._id) {
            setQuickReaction(data.quickReactionEmoji);
        }
    }, [selectedConversation._id]);

    const handleMemberAdded = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
    }, [queryClient]);

    const handleConversationOwnershipChanged = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
    }, [queryClient]);

    const handleMessageRecalled = useCallback((data: { messageId: string; conversationId: string; recallType: RecallType }) => {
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
    }, [queryClient, selectedConversation._id]);

    const handleMessageHidden = useCallback((data: { messageId: string; recallType: RecallType; hiddenFor: string }) => {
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
    }, [queryClient, selectedConversation._id, userId]);

    const handleMessagePinned = useCallback((data: {
        conversationId: string;
        pinnedMessage: MessageResponse;
        pinnedBy: string;
        pinnedAt: Date;
    }) => {
        if (data.conversationId === selectedConversation._id) {
            setPinnedMessage(data.pinnedMessage);
        }
    }, [selectedConversation._id]);

    const handleMessageUnpinned = useCallback((data: { conversationId: string }) => {
        if (data.conversationId === selectedConversation._id) {
            setPinnedMessage(null);
        }
    }, [selectedConversation._id]);

    const handlePollUpdated = useCallback((updatedMessage: MessageResponse) => {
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
    }, [queryClient, selectedConversation._id]);

    const handleMentionNotification = useCallback((data: {
        conversationId: string;
        senderName: string;
        conversationName: string;
        content: string;
        isGroup: boolean;
    }) => {
        const mentionContent = data.content.replace(/@\[([^\]:]+):([^\]]+)\]/g, '@$2');
        const truncated = mentionContent.length > 60 ? mentionContent.slice(0, 60) + '...' : mentionContent;
        const title = data.isGroup
            ? `${data.senderName} đã nhắc bạn trong ${data.conversationName}`
            : `${data.senderName} đã nhắc bạn`;
        toast.info(title, { description: truncated, duration: 5000 });
    }, []);

    const handleReadStatusUpdated = useCallback((data: {
        conversationId: string;
        readByUserId: string;
        lastReadMessageId?: string;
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
    }, [queryClient, selectedConversation._id, resolveSenderId, userId]);

    const handleMessageStatusUpdated = useCallback((data: {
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
    }, [queryClient, selectedConversation._id]);

    const handleNewMessage = useCallback((msg: MessageResponse) => {
        if (msg.conversationId?.toString() !== selectedConversation._id) return;

        const isBot = msg.type === "CHATBOT" || isAiBotSender(msg.senderId);
        if (isBot) {
            setThinking(selectedConversation._id, false);
        } else if ((msg.content || "").toLowerCase().trim().startsWith("/ai")) {
            setThinking(selectedConversation._id, true);
        }

        queryClient.setQueryData<InfiniteData<MessagesResponse>>(
            [QUERY_KEYS.CHATS, selectedConversation._id],
            (oldData) => {
                if (!oldData) {
                    socketChat?.emit("conversation:markRead", { conversationId: selectedConversation._id });
                    return {
                        pages: [{ data: [msg], pagination: { page: 1, limit: 15, total: 1, hasMore: false, hasMoreAfter: false } }],
                        pageParams: [undefined],
                    };
                }

                const messageExists = oldData.pages.some(page =>
                    page.data.some(m => m._id === msg._id)
                );
                if (messageExists) return oldData;

                const lastPage = oldData.pages[oldData.pages.length - 1];
                if (lastPage.pagination && lastPage.pagination.hasMoreAfter) {
                    return oldData;
                }

                socketChat?.emit("conversation:markRead", { conversationId: selectedConversation._id });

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

                const newPages = [...pages];
                const lastIndex = newPages.length - 1;
                newPages[lastIndex] = {
                    ...newPages[lastIndex],
                    data: [...newPages[lastIndex].data, msg],
                };
                return { ...oldData, pages: newPages };
            }
        );
    }, [selectedConversation._id, queryClient, setThinking, socketChat, userId, resolveSenderId]);

    const handleAiStreamComplete = useCallback((data: { conversationId: string; streamId: string; message: MessageResponse }) => {
        if (data.conversationId !== selectedConversation._id) return;
        handleNewMessage(data.message);
    }, [selectedConversation._id, handleNewMessage]);

    useEffect(() => {
        if (!socketChat || !selectedConversation._id) return;

        socketChat.on("message:new", handleNewMessage);
        socketChat.on("message:reacted", handleMessageReacted);
        socketChat.on("message:edited", handleMessageEdited);
        socketChat.on("message:recalled", handleMessageRecalled);
        socketChat.on("message:hidden", handleMessageHidden);
        socketChat.on("conversation:quickReactionUpdated", handleQuickReactionUpdated);
        socketChat.on("conversation:themeUpdated", handleThemeUpdated);
        socketChat.on("conversation:theme:updated", handleThemeUpdated);
        socketChat.on("conversation:member:added", handleMemberAdded);
        socketChat.on("conversation:member:removed", handleMemberAdded);
        socketChat.on("conversation:member:left", handleMemberAdded);
        socketChat.on("conversation:admin:updated", handleMemberAdded);
        socketChat.on("conversation:owner:transferred", handleConversationOwnershipChanged);
        socketChat.on("message:pinned", handleMessagePinned);
        socketChat.on("message:unpinned", handleMessageUnpinned);
        socketChat.on("poll:updated", handlePollUpdated);
        socketChat.on("mention:new", handleMentionNotification);
        socketChat.on("message:read:updated", handleReadStatusUpdated);
        socketChat.on("message:status:updated", handleMessageStatusUpdated);
        socketChat.on("ai_stream:complete", handleAiStreamComplete);

        chatService.markAsRead(selectedConversation._id).catch(() => { });

        return () => {
            socketChat.off("message:new", handleNewMessage);
            socketChat.off("message:reacted", handleMessageReacted);
            socketChat.off("message:edited", handleMessageEdited);
            socketChat.off("message:recalled", handleMessageRecalled);
            socketChat.off("message:hidden", handleMessageHidden);
            socketChat.off("conversation:quickReactionUpdated", handleQuickReactionUpdated);
            socketChat.off("conversation:themeUpdated", handleThemeUpdated);
            socketChat.off("conversation:theme:updated", handleThemeUpdated);
            socketChat.off("conversation:member:added", handleMemberAdded);
            socketChat.off("conversation:member:removed", handleMemberAdded);
            socketChat.off("conversation:member:left", handleMemberAdded);
            socketChat.off("conversation:admin:updated", handleMemberAdded);
            socketChat.off("conversation:owner:transferred", handleConversationOwnershipChanged);
            socketChat.off("message:pinned", handleMessagePinned);
            socketChat.off("message:unpinned", handleMessageUnpinned);
            socketChat.off("poll:updated", handlePollUpdated);
            socketChat.off("mention:new", handleMentionNotification);
            socketChat.off("message:read:updated", handleReadStatusUpdated);
            socketChat.off("message:status:updated", handleMessageStatusUpdated);
            socketChat.off("ai_stream:complete", handleAiStreamComplete);
        };
    }, [
        socketChat,
        selectedConversation._id,
        handleNewMessage,
        handleMessageReacted,
        handleMessageEdited,
        handleMessageRecalled,
        handleMessageHidden,
        handleQuickReactionUpdated,
        handleThemeUpdated,
        handleMemberAdded,
        handleConversationOwnershipChanged,
        handleMessagePinned,
        handleMessageUnpinned,
        handlePollUpdated,
        handleMentionNotification,
        handleReadStatusUpdated,
        handleMessageStatusUpdated,
        handleAiStreamComplete
    ]);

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
            const isCreator = creatorId === String(userId);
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

        const currentMessage = newMessageRef.current;
        if ((currentMessage.trim() || activeAiMode) && socketChat) {
            const currentReplyMsg = replyMsg;

            // Prepend AI prefix if activeAiMode exists
            const fullContent = activeAiMode
                ? `${activeAiMode.prefix}${currentMessage}`
                : currentMessage;

            if (fullContent.trim().toLowerCase().startsWith('/ai')) {
                setThinking(selectedConversation._id, true);
                setTimeout(() => setThinking(selectedConversation._id, false), 30000);
            }

            const encodedContent = encodeMentions(fullContent);
            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'TEXT',
                content: encodedContent,
                replyTo: currentReplyMsg?._id,
            };
            const tempId = addOptimisticMessage(activeAiMode ? `🤖 ${activeAiMode.label}: ${currentMessage}` : encodedContent, currentReplyMsg);
            emitMessageWithAck(payload, (errorMessage) => {
                removeOptimisticMessageById(tempId);
                toast.error(errorMessage);
            });
            newMessageRef.current = "";
            setHasInput(false);
            setShowAiHint(false);
            setActiveAiMode(null); // Clear AI mode after sending
            if (messageInputRef.current) messageInputRef.current.value = "";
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
        setLeaveGroupDialogOpen(true);
    };

    // Confirm leave group
    const confirmLeaveGroup = (options?: { transferToUserId?: string; transferToRandom?: boolean }) => {
        if (!socketChat) return;
        setIsLeavingGroup(true);
        socketChat.emit("conversation:leave", {
            conversationId: selectedConversation._id,
            ...options,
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

    const handleDissolveGroup = () => {
        if (!socketChat || !isGroupCreator) {
            return;
        }

        setDissolveGroupDialogOpen(true);
    };

    const confirmDissolveGroup = () => {
        if (!socketChat || !isGroupCreator) {
            return;
        }

        setIsDissolvingGroup(true);

        socketChat.emit(
            "conversation:dissolve",
            { conversationId: selectedConversation._id },
            (response: { success: boolean; error?: string }) => {
                setIsDissolvingGroup(false);
                setDissolveGroupDialogOpen(false);
                if (response?.success) {
                    toast.success("Đã giải tán nhóm");
                    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
                    router.push("/chat");
                } else {
                    toast.error(response?.error || "Không thể giải tán nhóm. Vui lòng thử lại.");
                }
            }
        );
    };

    // Handler for delete history - open dialog instead of confirm
    const handleDeleteHistoryClick = () => {
        setDeleteHistoryDialogOpen(true);
    };

    // Confirm delete history
    const confirmDeleteHistory = () => {
        if (!socketChat) return;
        setIsDeletingHistory(true);
        socketChat.emit("conversation:deleteHistory", {
            conversationId: selectedConversation._id,
        }, (response: { success: boolean; error?: string }) => {
            setIsDeletingHistory(false);
            setDeleteHistoryDialogOpen(false);
            if (response?.success) {
                toast.success("Đã xóa lịch sử trò chuyện");
                // Invalidate messages cache to refetch (will be empty)
                queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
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
            const existingMemberIds =
                selectedConversation.participants
                    ?.filter((participant) => !participant.leftAt && !participant.kickedAt)
                    .map((participant) => participant.user._id) || [];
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
            const currentMembers =
                selectedConversation.participants
                    ?.filter((participant) => !participant.leftAt && !participant.kickedAt)
                    .map((participant) => participant.user._id) || [];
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
                content: effectiveQuickReaction,
                emojiSize: finalSize,
            };

            // Optimistic update: show emoji immediately
            const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const tempMsg: MessageResponse = {
                _id: tempId,
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'EMOJI',
                content: effectiveQuickReaction,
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

    // Header, Footer, handleReturnToLatest đã chuyển sang MessageList.tsx
    const handleReturnToLatest = useCallback(() => {
        queryClient.resetQueries({ queryKey: [QUERY_KEYS.CHATS, selectedConversation._id] });
    }, [queryClient, selectedConversation._id]);


    return (
        <Box sx={{ display: "flex", height: "100dvh", flex: 1, minWidth: 0 }}>
            <Box
                sx={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    background: chatTheme.background,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    backgroundRepeat: 'no-repeat',
                    height: "100dvh",
                    transition: 'background 0.3s ease', // Smooth transition when theme changes
                }}
            >
                {/* Chat Header - Component con */}
                <ChatHeader
                    selectedConversation={selectedConversation}
                    userId={userId}
                    displayName={displayName}
                    displayAvatar={displayAvatar}
                    otherUserStatus={otherUserStatus}
                    statusText={statusText}
                    searchOpen={searchOpen}
                    setSearchOpen={setSearchOpen}
                    sidebarOpen={sidebarOpen}
                    setSidebarOpen={setSidebarOpen}
                    setCreateGroupDialogOpen={setCreateGroupDialogOpen}
                    handleOpenDialogAddmember={handleOpenDialogAddmember}
                    onVideoCall={onVideoCall}
                    showBackToListButton={showBackToListButton}
                    onBackToList={onBackToList}
                    setLightboxImages={setLightboxImages}
                    setLightboxIndex={setLightboxIndex}
                    setLightboxOpen={setLightboxOpen}
                />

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
                                                : (pinnedMessage.content || '').replace(/@\[([^\]:]+):([^\]]+)\]/g, '@$2')}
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

                {/* Messages Area — đã tách sang MessageList.tsx */}
                <MessageList
                    selectedConversation={selectedConversation}
                    userId={userId}
                    allMessages={allMessages}
                    firstItemIndex={firstItemIndex}
                    hasNextPage={!!hasNextPage}
                    hasPreviousPage={!!hasPreviousPage}
                    isLoading={isLoading}
                    isFetchingPreviousPage={isFetchingPreviousPage}
                    isFetchingNextPage={isFetchingNextPage}
                    isActiveMember={isActiveMember}
                    chatTheme={chatTheme}
                    highlightedMessageId={highlightedMessageId}
                    editingMessageId={editingMessageId}
                    lastOwnMessageId={lastOwnMessageId}
                    virtuosoRef={virtuosoRef}
                    isAtBottomRef={isAtBottomRef}
                    handleStartReached={handleStartReached}
                    handleEndReached={handleEndReached}
                    handleReturnToLatest={handleReturnToLatest}
                    handleOpenMenu={handleOpenMenu}
                    handleReply={handleReply}
                    handleOpenReactions={handleOpenReactions}
                    handleOpenReactionDetail={handleOpenReactionDetail}
                    handleSearchMessageClick={handleSearchMessageClick}
                    handleCallMessageAction={onCallMessageAction}
                    setLightboxImages={setLightboxImages}
                    setLightboxIndex={setLightboxIndex}
                    setLightboxOpen={setLightboxOpen}
                    resolveSenderId={resolveSenderId}
                    getSenderDisplayName={getSenderDisplayName}
                    getForwardedLabel={getForwardedLabel}
                    getMessageAvatarData={getMessageAvatarDataMemo}
                    pinnedMessage={pinnedMessage}
                    isPinning={isPinning}
                    pinMenuAnchor={pinMenuAnchor}
                    setPinMenuAnchor={setPinMenuAnchor}
                    handleUnpinMessage={handleUnpinMessage}
                    isAiThinking={isAiThinking}
                />
                {/* Reaction Popover, Emoji Picker, Message Action Menu, Reaction Detail — đã chuyển vào ChatDialogs */}




                {/* Chat Input Area - Tách sang ChatInputArea.tsx */}
                <ChatInputArea
                    selectedConversation={selectedConversation}
                    userId={userId}
                    displayName={displayName}
                    isActiveMember={isActiveMember}
                    messageInputRef={messageInputRef}
                    fileInputRef={fileInputRef}
                    imageInputRef={imageInputRef}
                    newMessageRef={newMessageRef}
                    richTextMode={richTextMode}
                    setRichTextMode={setRichTextMode}
                    richTextContent={richTextContent}
                    setRichTextContent={setRichTextContent}
                    hasInput={hasInput}
                    setHasInput={setHasInput}
                    editingMessageId={editingMessageId}
                    editContent={editContent}
                    setEditContent={setEditContent}
                    handleSaveEdit={handleSaveEdit}
                    handleCancelEdit={handleCancelEdit}
                    replyMsg={replyMsg}
                    handleCancelReply={handleCancelReply}
                    resolveSenderId={resolveSenderId}
                    handleSendMessage={handleSendMessage}
                    handleFileSelect={handleFileSelect}
                    handleMessageInputChange={handleMessageInputChange}
                    quickReaction={effectiveQuickReaction}
                    isHoldingQuickReaction={isHoldingQuickReaction}
                    quickReactionSize={quickReactionSize}
                    MIN_EMOJI_SIZE={MIN_EMOJI_SIZE}
                    handleQuickReactionStart={handleQuickReactionStart}
                    handleQuickReactionEnd={handleQuickReactionEnd}
                    emojiPickerOpen={emojiPickerOpen}
                    emojiPickerAnchor={emojiPickerAnchor}
                    setEmojiPickerAnchor={setEmojiPickerAnchor}
                    emojiPickerTab={emojiPickerTab}
                    setEmojiPickerTab={setEmojiPickerTab}
                    mentionOpen={mentionOpen}
                    mentionAnchorEl={mentionAnchorEl}
                    setMentionOpen={setMentionOpen}
                    setMentionAnchorEl={setMentionAnchorEl}
                    filteredMentions={filteredMentions}
                    handleMentionSelect={handleMentionSelect}
                    showAiHint={showAiHint}
                    setShowAiHint={setShowAiHint}
                    setMoreMenuAnchor={setMoreMenuAnchor}
                    activeAiMode={activeAiMode}
                    setActiveAiMode={setActiveAiMode}
                />
            </Box >

            {/* All Dialogs, Sidebars, Lightbox, Menus — Component con */}
            < ChatDialogs
                selectedConversation={selectedConversation}
                userId={userId}
                allMessages={allMessages}
                reactionAnchor={reactionAnchor}
                setReactionAnchor={setReactionAnchor}
                handleReact={handleReact}
                reactionEmojiPickerOpen={reactionEmojiPickerOpen}
                setReactionEmojiPickerOpen={setReactionEmojiPickerOpen}
                reactionDetailOpen={reactionDetailOpen}
                handleCloseReactionDetail={handleCloseReactionDetail}
                selectedMessageReactions={selectedMessageReactions}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                menuAnchor={menuAnchor}
                handleCloseMenu={handleCloseMenu}
                canEditOrDelete={canEditOrDelete}
                handleStartEdit={handleStartEdit}
                handleOpenRecallModal={handleOpenRecallModal}
                handleOpenForwardDialog={handleOpenForwardDialog}
                handlePinMessage={handlePinMessage}
                isPinning={isPinning}
                recallMessageModalOpen={recallMessageModalOpen}
                handleCloseRecallModal={handleCloseRecallModal}
                recallMessageId={recallMessageId}
                recallMessageSenderId={recallMessageSenderId}
                socketChat={socketChat}
                forwardDialogOpen={forwardDialogOpen}
                handleCloseForwardDialog={handleCloseForwardDialog}
                forwardMessage={forwardMessage}
                addMemberDialogOpen={addMemberDialogOpen}
                setAddMemberDialogOpen={setAddMemberDialogOpen}
                friendsList={friendsList}
                createGroupDialogOpen={createGroupDialogOpen}
                setCreateGroupDialogOpen={setCreateGroupDialogOpen}
                leaveGroupDialogOpen={leaveGroupDialogOpen}
                setLeaveGroupDialogOpen={setLeaveGroupDialogOpen}
                isLeavingGroup={isLeavingGroup}
                confirmLeaveGroup={confirmLeaveGroup}
                dissolveGroupDialogOpen={dissolveGroupDialogOpen}
                setDissolveGroupDialogOpen={setDissolveGroupDialogOpen}
                isDissolvingGroup={isDissolvingGroup}
                confirmDissolveGroup={confirmDissolveGroup}
                deleteHistoryDialogOpen={deleteHistoryDialogOpen}
                setDeleteHistoryDialogOpen={setDeleteHistoryDialogOpen}
                isDeletingHistory={isDeletingHistory}
                confirmDeleteHistory={confirmDeleteHistory}
                displayName={displayName}
                lightboxOpen={lightboxOpen}
                setLightboxOpen={setLightboxOpen}
                lightboxImages={lightboxImages}
                lightboxIndex={lightboxIndex}
                setLightboxIndex={setLightboxIndex}
                moreMenuAnchor={moreMenuAnchor}
                setMoreMenuAnchor={setMoreMenuAnchor}
                createPollDialogOpen={createPollDialogOpen}
                setCreatePollDialogOpen={setCreatePollDialogOpen}
                virtuosoRef={virtuosoRef}
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
                searchOpen={searchOpen}
                setSearchOpen={setSearchOpen}
                handleSearchMessageClick={handleSearchMessageClick}
                handleMuteToggle={handleMuteToggle}
                handlePinToggle={handlePinToggle}
                handleCreateGroup={handleCreateGroup}
                handleAddMember={handleAddMember}
                handleManageGroup={handleManageGroup}
                handleDeleteHistoryClick={handleDeleteHistoryClick}
                handleLeaveGroup={handleLeaveGroup}
                handleDissolveGroup={handleDissolveGroup}
                handleReport={handleReport}
            />
        </Box >
    );
}
