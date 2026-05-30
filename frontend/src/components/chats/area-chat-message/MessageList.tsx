import React, { useEffect } from "react";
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
    Chip,
} from "@mui/material";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import DoneIcon from "@mui/icons-material/Done";
import ScheduleIcon from "@mui/icons-material/Schedule";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import ReplyIcon from "@mui/icons-material/Reply";
import EmojiEmotionsIcon from "@mui/icons-material/EmojiEmotions";
import VideocamIcon from "@mui/icons-material/Videocam";
import PhoneIcon from "@mui/icons-material/Phone";
import PushPinIcon from "@mui/icons-material/PushPin";
import ForwardIcon from "@mui/icons-material/Forward";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import LockIcon from "@mui/icons-material/Lock";
import GroupsIcon from "@mui/icons-material/Groups";
import PollIcon from "@mui/icons-material/Poll";
import ArticleIcon from "@mui/icons-material/Article";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";
import { MessageResponse } from "@/types/chat";
import { EmotionType } from "@/types/chat";
import { formatTime } from "@/utils/formatDate";
import { ConversationResponseData } from "@/types/conversation";
import { InfiniteData, useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";
import { MessagesResponse } from "@/services/chat.service";
import Image from "next/image";
import DOMPurify from "dompurify";
import { EMOJI_MAP, formatFileSize, downloadFileWithCustomName } from "./area-chat-utils";
import { getFileIcon } from "./getFileIcon";
import { useSocket } from "@/contexts/SocketContext";
import { toast } from "sonner";
import { useAiStore } from "@/stores/useAiStore";
import { RiRobot2Fill, RiFileList3Fill, RiLightbulbFill, RiTranslate } from "react-icons/ri";

// ─── AI Modes Helper ───
const AI_MODES = [
    { prefix: "/ai tóm tắt:", label: "Tóm tắt", color: "#10b981", icon: "summary" as const },
    { prefix: "/ai hướng dẫn:", label: "Hướng dẫn", color: "#f59e0b", icon: "guide" as const },
    { prefix: "/ai dịch:", label: "Dịch thuật", color: "#8b5cf6", icon: "translate" as const },
    // Only detect `/ai ` (with space) or standalone `/ai` so it doesn't mask others
    { prefix: "/ai", label: "Trợ lý ảo", color: "#3b82f6", icon: "robot" as const },
];

const AI_ICON_MAP: Record<string, React.ReactNode> = {
    summary: <RiFileList3Fill size={13} />,
    guide: <RiLightbulbFill size={13} />,
    translate: <RiTranslate size={13} />,
    robot: <RiRobot2Fill size={13} />,
};

const parseAiMessage = (content: string) => {
    for (const mode of AI_MODES) {
        if (content.startsWith(mode.prefix)) {
            // Need to handle both "/ai text" and "/ai: text" (if mapped in some ways)
            let pureLength = mode.prefix.length;
            // Also trim the space after prefix if there is one
            if (content.charAt(pureLength) === ' ') pureLength++;

            return {
                aiMode: mode,
                pureContent: content.slice(pureLength).trimStart()
            };
        }
    }
    return { aiMode: null, pureContent: content };
};

// ─── JoinGroupCard (small helper) ───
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

// ─── Props ───
export interface MessageListProps {
    selectedConversation: ConversationResponseData;
    userId: string;
    allMessages: MessageResponse[];
    firstItemIndex: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    isLoading: boolean;
    isFetchingPreviousPage: boolean;
    isFetchingNextPage: boolean;
    isActiveMember: boolean;
    chatTheme: { background?: string };
    highlightedMessageId: string | null;
    editingMessageId: string | null;
    lastOwnMessageId: string | null;
    virtuosoRef: React.RefObject<VirtuosoHandle | null>;
    isAtBottomRef: React.MutableRefObject<boolean>;
    // Handlers
    handleStartReached: () => void;
    handleEndReached: () => void;
    handleReturnToLatest: () => void;
    handleOpenMenu: (e: React.MouseEvent<HTMLElement>, message: MessageResponse) => void;
    handleReply: (message: MessageResponse) => void;
    handleOpenReactions: (e: React.MouseEvent<HTMLElement>, messageId: string) => void;
    handleOpenReactionDetail: (message: MessageResponse) => void;
    handleSearchMessageClick: (messageId: string) => void;
    handleCallMessageAction?: (callType: 'video' | 'audio', callStatus: string) => void;
    // Lightbox
    setLightboxImages: (imgs: { src: string }[]) => void;
    setLightboxIndex: (idx: number) => void;
    setLightboxOpen: (open: boolean) => void;
    // Helper functions
    resolveSenderId: (senderId: unknown) => string;
    getSenderDisplayName: (senderId: unknown, message?: MessageResponse) => string;
    getForwardedLabel: (message: MessageResponse) => string;
    getMessageAvatarData: (senderId: any, message?: MessageResponse) => {
        avatarUrl: string | null;
        fallback: { backgroundColor: string; initials: string };
    };
    // Pinned message
    pinnedMessage: MessageResponse | null;
    isPinning: boolean;
    pinMenuAnchor: HTMLElement | null;
    setPinMenuAnchor: (el: HTMLElement | null) => void;
    handleUnpinMessage: () => void;
    isAiThinking?: boolean;
}

// ─── Component ───
export const MessageList: React.FC<MessageListProps> = ({
    selectedConversation,
    userId,
    allMessages,
    firstItemIndex,
    hasNextPage,
    hasPreviousPage,
    isLoading,
    isFetchingPreviousPage,
    isFetchingNextPage,
    isActiveMember,
    chatTheme,
    highlightedMessageId,
    editingMessageId,
    lastOwnMessageId,
    virtuosoRef,
    isAtBottomRef,
    handleStartReached,
    handleEndReached,
    handleReturnToLatest,
    handleOpenMenu,
    handleReply,
    handleOpenReactions,
    handleOpenReactionDetail,
    handleSearchMessageClick,
    handleCallMessageAction,
    setLightboxImages,
    setLightboxIndex,
    setLightboxOpen,
    resolveSenderId,
    getSenderDisplayName,
    getForwardedLabel,
    getMessageAvatarData,
    pinnedMessage,
    isPinning,
    pinMenuAnchor,
    setPinMenuAnchor,
    handleUnpinMessage,
    isAiThinking,
}) => {
    const { socketChat } = useSocket();
    const queryClient = useQueryClient();

    // ─── Virtuoso Header / Footer ───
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

    const streamState = useAiStore(state => state.streamingConversations[selectedConversation._id]);
    const isStreaming = !!streamState && !streamState.done;
    const showFooter = isAiThinking || isStreaming || isFetchingNextPage;

    const Footer = () => {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: showFooter ? 2 : 0, pb: showFooter ? 4 : 0, gap: 2 }}>
                {isFetchingNextPage && <CircularProgress size={24} />}
                {isStreaming && streamState?.content ? (
                    <Box sx={{ alignSelf: 'flex-start', ml: 2, display: 'flex', alignItems: 'flex-end', gap: 1, maxWidth: '75%' }}>
                        <Avatar sx={{ width: 32, height: 32, bgcolor: '#10b981', mb: 0.5 }}><RiRobot2Fill size={18} color="#fff" /></Avatar>
                        <Paper elevation={0} sx={{
                            px: 2, py: 1.5, borderRadius: '18px 18px 18px 4px',
                            bgcolor: '#ffffff', border: '1px solid rgba(0, 104, 255, 0.3)',
                            boxShadow: '0 2px 8px rgba(0, 104, 255, 0.1)',
                            maxWidth: '100%',
                        }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5, opacity: 0.8 }}>
                                <RiRobot2Fill size={12} color="#0068ff" />
                                <Typography fontSize={10} fontWeight={700} color="#0068ff">Social Chat AI</Typography>
                            </Box>
                            {streamState.content.includes('<') && streamState.content.includes('>') ? (
                                <Box sx={{
                                    fontSize: 15, lineHeight: 1.45, color: '#081c36', overflowWrap: 'break-word',
                                    '& p': { margin: 0 }, '& strong': { fontWeight: 700 },
                                    '& ul, & ol': { pl: 2, my: 0.5 }, '& a': { color: '#0068ff' },
                                }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(streamState.content) }} />
                            ) : (
                                <Typography fontSize={15} sx={{ lineHeight: 1.45, color: '#081c36', overflowWrap: 'break-word' }}>
                                    {streamState.content}
                                    <Box component="span" sx={{
                                        display: 'inline-block', width: 6, height: 16, bgcolor: '#0068ff',
                                        ml: 0.5, verticalAlign: 'text-bottom',
                                        animation: 'blink 1s step-end infinite',
                                        '@keyframes blink': { '0%, 100%': { opacity: 1 }, '50%': { opacity: 0 } },
                                    }} />
                                </Typography>
                            )}
                        </Paper>
                    </Box>
                ) : isAiThinking ? (
                    <Box sx={{ alignSelf: 'flex-start', ml: 2, display: 'flex', alignItems: 'flex-end', gap: 1 }}>
                        <Avatar sx={{ width: 32, height: 32, bgcolor: '#10b981', mb: 0.5 }}><RiRobot2Fill size={18} color="#fff" /></Avatar>
                        <Box sx={{
                            display: 'flex', alignItems: 'center', gap: 1.5, bgcolor: '#ffffff',
                            px: 2.5, py: 1.5, borderRadius: '20px 20px 20px 0',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                        }}>
                            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                                {[0, 1, 2].map(i => (
                                    <Box key={i} sx={{
                                        width: 6, height: 6, borderRadius: '50%', bgcolor: '#10b981',
                                        animation: 'dotPulse 1.4s infinite ease-in-out',
                                        animationDelay: `${i * 0.2}s`,
                                        '@keyframes dotPulse': {
                                            '0%, 80%, 100%': { opacity: 0.3, transform: 'scale(0.8)' },
                                            '40%': { opacity: 1, transform: 'scale(1.2)' },
                                        },
                                    }} />
                                ))}
                            </Box>
                        </Box>
                    </Box>
                ) : null}
            </Box>
        );
    };

    // ─── Time Divider helper ───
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

    // ─── Match voter helper for polls ───
    const matchVoterId = (v: unknown) => {
        if (typeof v === 'string') return v === userId;
        if (typeof v === 'object' && v !== null) {
            const obj = v as { _id?: string; toString?: () => string };
            return obj._id?.toString() === userId || obj.toString?.() === userId;
        }
        return false;
    };

    // Auto-scroll to bottom when AI thinking indicator appears
    useEffect(() => {
        if (isAiThinking && virtuosoRef?.current && allMessages.length > 0) {
            setTimeout(() => {
                virtuosoRef.current?.scrollToIndex({ index: 'LAST', align: 'end', behavior: 'smooth' });
            }, 50);
        }
    }, [isAiThinking, allMessages.length, virtuosoRef]);

    return (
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

                            const TIME_THRESHOLD_GROUP = 5 * 60 * 1000;
                            const TIME_THRESHOLD_DIVIDER = 60 * 60 * 1000;

                            const msgTime = new Date(message.createdAt).getTime();
                            const prevTime = prevMessage ? new Date(prevMessage.createdAt).getTime() : 0;
                            const nextTime = nextMessage ? new Date(nextMessage.createdAt).getTime() : 0;

                            const prevSenderId = prevMessage ? resolveSenderId(prevMessage.senderId) : '';
                            const nextSenderId = nextMessage ? resolveSenderId(nextMessage.senderId) : '';
                            const isSameSenderPrev = prevSenderId === messageSenderId;
                            const isSameSenderNext = nextSenderId === messageSenderId;

                            // Time Divider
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
                            const showAvatar = isGroupEnd;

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

                            // ═══════ SYSTEM message ═══════
                            if (message.type === 'SYSTEM') {
                                return (
                                    <React.Fragment key={message._id}>
                                        {timeDividerNode}
                                        <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", px: 2, py: 1 }}>
                                            <Typography fontSize={12} sx={{
                                                textAlign: 'center', color: '#5a6981',
                                                bgcolor: 'rgba(255,255,255,0.75)', px: 1.5, py: 0.5, borderRadius: 2,
                                            }}>
                                                {message.content && message.content.charAt(0).toUpperCase() + message.content.slice(1)}
                                            </Typography>
                                        </Box>
                                    </React.Fragment>
                                );
                            }

                            // ═══════ CALL message ═══════
                            if (message.type === 'CALL') {
                                const callData = message.callData as { callType?: string; callStatus?: string; callDuration?: number } | undefined;
                                const isVideoCall = callData?.callType === 'video';
                                const callStatus = String(callData?.callStatus || 'ENDED').toUpperCase();
                                const duration = callData?.callDuration || 0;
                                const formatDuration = (seconds: number) => {
                                    const mins = Math.floor(seconds / 60);
                                    const secs = seconds % 60;
                                    return mins > 0 ? `${mins} phút ${secs} giây` : `${secs} giây`;
                                };
                                const getCallInfo = () => {
                                    switch (callStatus) {
                                        case 'ONGOING': return { text: 'Cuộc gọi đang diễn ra', color: '#2563eb', showDuration: false };
                                        case 'MISSED': return { text: 'Cuộc gọi nhỡ', color: '#ef4444', showDuration: false };
                                        case 'CANCELLED': return { text: isOwn ? 'Đã hủy cuộc gọi' : 'Cuộc gọi nhỡ', color: '#f97316', showDuration: false };
                                        case 'REJECTED': return { text: isOwn ? 'Cuộc gọi bị từ chối' : 'Đã từ chối cuộc gọi', color: '#f97316', showDuration: false };
                                        case 'ENDED': default: return { text: 'Cuộc gọi kết thúc', color: '#22c55e', showDuration: duration > 0 };
                                    }
                                };
                                const callInfo = getCallInfo();
                                const actionLabel = callStatus === 'ONGOING' ? 'THAM GIA' : 'GỌI LẠI';
                                return (
                                    <React.Fragment key={message._id}>
                                        {timeDividerNode}
                                        <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", px: 2, py: 1 }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, bgcolor: '#f3f4f6', borderRadius: 2, px: 2, py: 1, width: 'min(420px, 100%)' }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                                                    <Box sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: callInfo.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                        {isVideoCall ? <VideocamIcon sx={{ color: 'white', fontSize: 20 }} /> : <PhoneIcon sx={{ color: 'white', fontSize: 20 }} />}
                                                    </Box>
                                                    <Box sx={{ minWidth: 0 }}>
                                                        <Typography fontSize={13} fontWeight={500} color="#111827" noWrap>
                                                            {isVideoCall ? 'Cuộc gọi video' : 'Cuộc gọi thoại'}
                                                        </Typography>
                                                        <Typography fontSize={12} color={callInfo.color} noWrap>
                                                            {callInfo.text}
                                                            {callInfo.showDuration && ` - ${formatDuration(duration)}`}
                                                        </Typography>
                                                    </Box>
                                                </Box>
                                                {handleCallMessageAction ? (
                                                    <Button
                                                        size="small"
                                                        variant="text"
                                                        sx={{ minWidth: 0, px: 0.5, fontSize: 12, fontWeight: 700, color: '#0068ff', flexShrink: 0 }}
                                                        onClick={() => handleCallMessageAction(isVideoCall ? 'video' : 'audio', callStatus)}
                                                    >
                                                        {actionLabel}
                                                    </Button>
                                                ) : null}
                                            </Box>
                                        </Box>
                                    </React.Fragment>
                                );
                            }

                            // ═══════ POLL message ═══════
                            if (message.type === 'POLL') {
                                if (!message.pollData) {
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
                                const userHasVoted = poll.options.some((opt) => opt.voters?.some(matchVoterId));
                                return (
                                    <Box key={message._id} sx={{ display: "flex", justifyContent: isOwn ? "flex-end" : "flex-start", px: 2, py: 0.75, gap: 1 }}>
                                        {!isOwn && (() => {
                                            const { avatarUrl, fallback } = getMessageAvatarData(messageSenderId, message);
                                            return (
                                                <Avatar src={avatarUrl || undefined} sx={{ width: 28, height: 28, visibility: showAvatar ? "visible" : "hidden", bgcolor: !avatarUrl ? fallback.backgroundColor : undefined, fontSize: 12, fontWeight: 700, color: '#ffffff' }}>
                                                    {!avatarUrl ? fallback.initials : null}
                                                </Avatar>
                                            );
                                        })()}
                                        <Box sx={{ maxWidth: 380, minWidth: 200, bgcolor: "white", borderRadius: 3, border: "1px solid #e4e6eb", overflow: "hidden", boxShadow: "0 1px 6px rgba(0,0,0,0.08)", transition: "box-shadow 0.2s", "&:hover": { boxShadow: "0 2px 12px rgba(0,0,0,0.12)" } }}>
                                            {/* Poll Header */}
                                            <Box sx={{ px: 2, pt: 2, pb: 1, background: "linear-gradient(135deg, #f0f7ff 0%, #e7f3ff 100%)", borderBottom: "1px solid #e4e6eb" }}>
                                                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75 }}>
                                                    <PollIcon sx={{ fontSize: 18, color: "#0068ff" }} />
                                                    <Typography fontSize={11} fontWeight={700} color="#0068ff" textTransform="uppercase" letterSpacing={0.5}>Bình chọn</Typography>
                                                    {isClosed && (
                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.3, ml: "auto", bgcolor: "#fef2f2", px: 1, py: 0.25, borderRadius: 1 }}>
                                                            <LockIcon sx={{ fontSize: 12, color: "#ef4444" }} />
                                                            <Typography fontSize={10} fontWeight={600} color="#ef4444">Đã đóng</Typography>
                                                        </Box>
                                                    )}
                                                </Box>
                                                <Typography fontSize={15} fontWeight={600} color="#081c36" lineHeight={1.4}>{poll.question}</Typography>
                                                {poll.allowMultiple && <Typography fontSize={11} color="#65676b" sx={{ mt: 0.5 }}>Được chọn nhiều đáp án</Typography>}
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
                                                                if (isClosed) { toast.error("Bình chọn đã kết thúc"); return; }
                                                                if (!socketChat) return;
                                                                queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                                                                    [QUERY_KEYS.CHATS, selectedConversation._id],
                                                                    (oldData) => {
                                                                        if (!oldData) return oldData;
                                                                        const pageIdx = oldData.pages.findIndex(p => p.data.some(m => m._id === message._id));
                                                                        if (pageIdx === -1) return oldData;
                                                                        const newPages = [...oldData.pages];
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
                                                                                    return { ...o, voters: alreadyVoted ? (o.voters || []).filter((v: unknown) => !matchVoterId(v)) : [...(o.voters || []), userId] };
                                                                                }),
                                                                            },
                                                                        };
                                                                        newPages[pageIdx] = { ...newPages[pageIdx], data: newPages[pageIdx].data.filter(m => m._id !== message._id) };
                                                                        const lastIdx = newPages.length - 1;
                                                                        newPages[lastIdx] = { ...newPages[lastIdx], data: [...newPages[lastIdx].data, updatedMsg] };
                                                                        return { ...oldData, pages: newPages };
                                                                    }
                                                                );
                                                                socketChat.emit("poll:vote", { messageId: message._id, optionId: option.id, conversationId: selectedConversation._id });
                                                            }}
                                                            sx={{
                                                                position: "relative", mb: 1, borderRadius: 2,
                                                                border: hasVoted ? "2px solid #0068ff" : "1px solid #e4e6eb",
                                                                overflow: "hidden", cursor: isClosed ? "default" : "pointer",
                                                                opacity: isClosed && !hasVoted ? 0.7 : 1,
                                                                "&:hover": isClosed ? {} : { borderColor: "#0068ff", bgcolor: "rgba(0,104,255,0.02)" },
                                                                transition: "all 0.2s ease",
                                                            }}
                                                        >
                                                            <Box sx={{ position: "absolute", top: 0, left: 0, height: "100%", width: `${percentage}%`, bgcolor: hasVoted ? "rgba(0,104,255,0.1)" : "rgba(0,0,0,0.03)", transition: "width 0.4s ease" }} />
                                                            <Box sx={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "center", px: 1.5, py: 1 }}>
                                                                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                                                                    {hasVoted && <CheckCircleOutlineIcon sx={{ fontSize: 16, color: "#0068ff" }} />}
                                                                    <Typography fontSize={13} fontWeight={hasVoted ? 600 : 400} color={hasVoted ? "#0068ff" : "#081c36"}>{option.text}</Typography>
                                                                </Box>
                                                                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                                                                    {voterCount > 0 && <Typography fontSize={12} fontWeight={500} color="#65676b">{voterCount}</Typography>}
                                                                    <Typography fontSize={12} fontWeight={600} color={hasVoted ? "#0068ff" : "#65676b"}>{voterCount > 0 ? `${percentage}%` : ""}</Typography>
                                                                </Box>
                                                            </Box>
                                                        </Box>
                                                    );
                                                })}
                                            </Box>
                                            {/* Poll Footer */}
                                            <Box sx={{ px: 2, py: 1, borderTop: "1px solid #f0f2f5", display: "flex", justifyContent: "space-between", alignItems: "center", bgcolor: "#fafbfc" }}>
                                                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                                    <Typography fontSize={12} color="#65676b">{totalVotes} lượt bình chọn</Typography>
                                                    {userHasVoted && <Typography fontSize={11} color="#0068ff" fontWeight={500}>• Đã bình chọn</Typography>}
                                                </Box>
                                                {poll.closedAt && !isClosed && (
                                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                                        <AccessTimeIcon sx={{ fontSize: 13, color: "#f59e0b" }} />
                                                        <Typography fontSize={11} color="#f59e0b" fontWeight={500}>
                                                            {new Date(poll.closedAt).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                                                        </Typography>
                                                    </Box>
                                                )}
                                            </Box>
                                            <Box sx={{ px: 2, py: 0.5, bgcolor: "#fafbfc" }}>
                                                <Typography fontSize={11} color="#9ca3af">{formatTime(message.createdAt)}</Typography>
                                            </Box>
                                        </Box>
                                    </Box>
                                );
                            }

                            // ═══════ Normal / Image / Video / File / ShareGroup / Emoji messages ═══════
                            return (
                                <React.Fragment key={message._id}>
                                    {timeDividerNode}
                                    <Box
                                        sx={{
                                            display: "flex", justifyContent: isOwn ? "flex-end" : "flex-start", alignItems: "flex-end",
                                            mx: highlightedMessageId === message._id ? 2 : 0, my: highlightedMessageId === message._id ? 1 : 0,
                                            px: 2, pt: (isGroupStart ? 1 : 0.2) + (highlightedMessageId === message._id ? 1 : 0),
                                            pb: (isGroupEnd ? 1 : 0.2) + (message.emotions && message.emotions.length > 0 ? 3 : 0) + (highlightedMessageId === message._id ? 1 : 0),
                                            gap: 1, transition: 'all 0.3s ease',
                                            bgcolor: highlightedMessageId === message._id ? 'rgba(0, 104, 255, 0.15)' : 'transparent',
                                            borderRadius: 2,
                                        }}
                                    >
                                        {!isOwn && (() => {
                                            const { avatarUrl, fallback } = getMessageAvatarData(messageSenderId, message);
                                            return (
                                                <Box sx={{ position: 'relative', mb: 0.5 }}>
                                                    <Avatar src={avatarUrl || undefined} sx={{ width: 28, height: 28, visibility: showAvatar ? "visible" : "hidden", bgcolor: !avatarUrl ? fallback.backgroundColor : undefined, fontSize: 12, fontWeight: 700, color: '#ffffff' }}>
                                                        {!avatarUrl ? fallback.initials : null}
                                                    </Avatar>
                                                    {selectedConversation.type === "GROUP" && selectedConversation.creator === messageSenderId && (
                                                        <Box sx={{ position: 'absolute', bottom: -2, right: -2, width: 16, height: 16, borderRadius: '50%', bgcolor: '#111827', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid white', visibility: showAvatar ? "visible" : "hidden" }}>
                                                            <VpnKeyIcon sx={{ fontSize: 10, color: '#facc15' }} />
                                                        </Box>
                                                    )}
                                                </Box>
                                            );
                                        })()}
                                        <Box sx={{ maxWidth: "65%", display: "flex", flexDirection: "column", alignItems: isOwn ? "flex-end" : "flex-start" }}>
                                            {/* Sender name for GROUP */}
                                            {!isOwn && selectedConversation.type === 'GROUP' && isGroupStart && (() => {
                                                const senderName = getSenderDisplayName(messageSenderId, message);
                                                const isBot = (message as any).senderInfo?.username === 'ai_assistant' || senderName.includes('AI');
                                                return (
                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.25, ml: 1 }}>
                                                        <Typography fontSize={12} color="#65676b" fontWeight={500}>{senderName}</Typography>
                                                        {isBot && (
                                                            <Box sx={{ bgcolor: '#0068ff', color: 'white', fontSize: '9px', fontWeight: 800, px: 0.6, py: 0.1, borderRadius: '4px', textTransform: 'uppercase', lineHeight: 1, display: 'flex', alignItems: 'center', height: 'fit-content' }}>AI</Box>
                                                        )}
                                                    </Box>
                                                );
                                            })()}
                                            {message.isForwarded && !message.isRecalled && (
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.35, ml: isOwn ? 0 : 1, maxWidth: '100%', color: '#7589a3' }}>
                                                    <ForwardIcon sx={{ fontSize: 12, color: '#7589a3' }} />
                                                    <Typography fontSize={12} color="#7589a3" sx={{ lineHeight: 1.2 }}>{getForwardedLabel(message)}</Typography>
                                                </Box>
                                            )}
                                            <Box sx={{ position: 'relative', display: 'flex', flexDirection: isOwn ? 'row' : 'row-reverse', alignItems: 'center', gap: 0.5, maxWidth: '100%', '&:hover .message-actions': { opacity: 1 } }}>
                                                {/* 3-Action box */}
                                                {!message.isRecalled && (
                                                    <Box className="message-actions" sx={{ display: 'flex', flexDirection: isOwn ? 'row' : 'row-reverse', alignItems: 'center', gap: 0.25, opacity: 0, flexShrink: 0, transition: 'opacity 0.15s' }}>
                                                        <IconButton size="small" sx={{ p: 0.5, color: '#7589a3', '&:hover': { color: '#0068ff' } }} onClick={(e) => handleOpenMenu(e, message)}>
                                                            <MoreVertIcon sx={{ fontSize: 16 }} />
                                                        </IconButton>
                                                        <IconButton size="small" onClick={() => handleReply(message)} sx={{ p: 0.5, color: '#7589a3', '&:hover': { color: '#0068ff' } }}>
                                                            <ReplyIcon sx={{ fontSize: 16 }} />
                                                        </IconButton>
                                                        <IconButton size="small" onClick={(e) => handleOpenReactions(e, message._id)} sx={{ p: 0.5, color: '#7589a3', '&:hover': { color: '#0068ff' } }}>
                                                            <EmojiEmotionsIcon sx={{ fontSize: 16 }} />
                                                        </IconButton>
                                                    </Box>
                                                )}

                                                {/* Message content */}
                                                <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: isOwn ? 'flex-end' : 'flex-start', justifyContent: 'flex-start', minWidth: 2, maxWidth: '100%', pb: (message.emotions && message.emotions.length > 0) ? '10px' : 0, filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.06))' }}>
                                                    {message.type === 'EMOJI' ? (
                                                        <Box sx={{ fontSize: message.emojiSize || 24, lineHeight: 1, userSelect: 'none' }}>{message.content}</Box>
                                                    ) : message.isRecalled ? (
                                                        <Paper sx={{ px: 1.75, py: 1, bgcolor: '#f0f2f5', color: '#7589a3', borderRadius: isOwn ? `18px ${isGroupStart ? '18px' : '4px'} ${isGroupEnd ? '18px' : '4px'} 18px` : `${isGroupStart ? '18px' : '4px'} 18px 18px ${isGroupEnd ? '18px' : '4px'}`, wordBreak: "break-word", boxShadow: "none", border: '1px dashed #d1d5db', width: 'fit-content', maxWidth: "100%" }}>
                                                            <Typography fontSize={15} sx={{ lineHeight: 1.4, fontStyle: 'italic' }}>
                                                                {message.recallType === 'EVERYONE' ? 'Tin nhắn đã bị thu hồi' : isOwn ? 'Bạn đã gỡ tin nhắn này' : message.content}
                                                            </Typography>
                                                        </Paper>
                                                    ) : message.type === 'IMAGE' && message.attachments && message.attachments.length > 0 ? (
                                                        <Box sx={{ display: 'grid', gridTemplateColumns: message.attachments.length === 1 ? '1fr' : 'repeat(2, 1fr)', gap: 0.5, maxWidth: message.attachments.length === 1 ? 280 : 360, width: '100%', position: 'relative', overflow: 'hidden', borderRadius: 2 }}>
                                                            {message._id.startsWith('temp_upload_') && (
                                                                <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, bgcolor: 'rgba(255,255,255,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2, borderRadius: 2 }}>
                                                                    <Box sx={{ textAlign: 'center' }}>
                                                                        <CircularProgress size={36} sx={{ color: '#0068ff' }} />
                                                                        <Typography fontSize={12} color="#0068ff" fontWeight={600} sx={{ mt: 0.5 }}>Đang tải lên...</Typography>
                                                                    </Box>
                                                                </Box>
                                                            )}
                                                            {message.attachments.slice(0, 4).map((att, idx) => {
                                                                const isLastImage = idx === 3;
                                                                const remainingCount = message.attachments!.length - 4;
                                                                const hasMore = isLastImage && remainingCount > 0;
                                                                return (
                                                                    <Box key={idx} onClick={() => { setLightboxImages(message.attachments!.map(a => ({ src: a.url }))); setLightboxIndex(idx); setLightboxOpen(true); }} sx={{ position: 'relative', borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(0,0,0,0.08)', cursor: 'pointer', '&:hover': { opacity: 0.9 } }}>
                                                                        <Image src={att.url} alt={att.fileName} style={{ width: '100%', height: '100%', aspectRatio: '1 / 1', objectFit: 'cover', display: 'block' }} width={200} height={200} />
                                                                        {hasMore && (
                                                                            <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, bgcolor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                                <Typography sx={{ color: 'white', fontSize: 32, fontWeight: 600 }}>+{remainingCount}</Typography>
                                                                            </Box>
                                                                        )}
                                                                        {!hasMore && <Box sx={{ position: 'absolute', top: 4, left: 4, bgcolor: 'rgba(0,0,0,0.6)', color: 'white', px: 0.75, py: 0.25, borderRadius: 1, fontSize: 10, fontWeight: 600 }}>HD</Box>}
                                                                        {!hasMore && (
                                                                            <Box sx={{ position: 'absolute', bottom: 4, left: 4, bgcolor: 'rgba(255,255,255,0.9)', borderRadius: '50%', p: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                                <CloudUploadIcon sx={{ fontSize: 14, color: '#4b5563' }} />
                                                                            </Box>
                                                                        )}
                                                                    </Box>
                                                                );
                                                            })}
                                                        </Box>
                                                    ) : message.type === 'VIDEO' && message.attachments && message.attachments.length > 0 ? (
                                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxWidth: 360, position: 'relative' }}>
                                                            {message._id.startsWith('temp_upload_') && (
                                                                <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, bgcolor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2, borderRadius: 3 }}>
                                                                    <Box sx={{ textAlign: 'center' }}>
                                                                        <CircularProgress size={36} sx={{ color: 'white' }} />
                                                                        <Typography fontSize={12} color="white" fontWeight={600} sx={{ mt: 0.5 }}>Đang tải lên...</Typography>
                                                                    </Box>
                                                                </Box>
                                                            )}
                                                            {message.attachments.map((att, idx) => (
                                                                <Box key={idx} sx={{ borderRadius: 3, overflow: 'hidden', border: '1px solid rgba(0,0,0,0.08)', bgcolor: '#000' }}>
                                                                    <video src={att.url} controls preload="metadata" style={{ width: '100%', maxHeight: 300, display: 'block', borderRadius: 12 }} />
                                                                </Box>
                                                            ))}
                                                        </Box>
                                                    ) : message.type === 'FILE' && message.attachments && message.attachments.length > 0 ? (
                                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, width: 280, position: 'relative' }}>
                                                            {message._id.startsWith('temp_upload_') && (
                                                                <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, bgcolor: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2, borderRadius: 3 }}>
                                                                    <Box sx={{ textAlign: 'center' }}>
                                                                        <CircularProgress size={28} sx={{ color: '#0068ff' }} />
                                                                        <Typography fontSize={11} color="#0068ff" fontWeight={600} sx={{ mt: 0.5 }}>Đang tải lên...</Typography>
                                                                    </Box>
                                                                </Box>
                                                            )}
                                                            {message.attachments.map((att, idx) => {
                                                                const fileExists = att.url && att.url.trim() !== '';
                                                                return (
                                                                    <Paper key={idx} sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1.5, bgcolor: '#ffffff', borderRadius: 3, boxShadow: '0 1px 2px rgba(0,0,0,0.08)', cursor: fileExists ? 'pointer' : 'default', border: '1px solid #e8ebed', '&:hover': fileExists ? { bgcolor: '#f5f7fa' } : {} }} onClick={() => { if (fileExists && att.fileName) downloadFileWithCustomName(att.url, att.fileName); }}>
                                                                        <Box sx={{ width: 48, height: 48, borderRadius: 1.5, bgcolor: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '1px solid #e4e6eb' }}>
                                                                            {getFileIcon(att.fileName || '', att.mediaType)}
                                                                        </Box>
                                                                        <Box sx={{ flex: 1, minWidth: 2 }}>
                                                                            <Typography fontSize={14} fontWeight={600} noWrap sx={{ color: '#111827', mb: 0.25 }} title={att.fileName ? decodeURIComponent(att.fileName) : 'File không có tên'}>
                                                                                {att.fileName ? decodeURIComponent(att.fileName) : 'File không có tên'}
                                                                            </Typography>
                                                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                                                                <Typography fontSize={12} sx={{ color: '#6b7280' }}>{formatFileSize(att.fileSize || 0)}</Typography>
                                                                                {!fileExists && (
                                                                                    <>
                                                                                        <Typography fontSize={12} sx={{ color: '#6b7280' }}>•</Typography>
                                                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                                                            <Box sx={{ width: 16, height: 16, borderRadius: '50%', bgcolor: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                                                <Typography sx={{ fontSize: 10, color: 'white', fontWeight: 700 }}>!</Typography>
                                                                                            </Box>
                                                                                            <Typography fontSize={12} sx={{ color: '#ef4444' }}>File không tồn tại</Typography>
                                                                                        </Box>
                                                                                    </>
                                                                                )}
                                                                            </Box>
                                                                        </Box>
                                                                        {fileExists && (
                                                                            <IconButton size="small" onClick={(e) => { e.stopPropagation(); if (att.fileName) downloadFileWithCustomName(att.url, att.fileName); }} sx={{ color: '#4b5563', '&:hover': { bgcolor: 'rgba(0,0,0,0.05)' } }}>
                                                                                <CloudDownloadIcon fontSize="small" />
                                                                            </IconButton>
                                                                        )}
                                                                    </Paper>
                                                                );
                                                            })}
                                                        </Box>
                                                    ) : message.type === 'SHARE_GROUP' ? (
                                                        (() => {
                                                            const rawContent = message.content || '';
                                                            const content = rawContent.charAt(0).toUpperCase() + rawContent.slice(1);
                                                            const lines = content.split('\n');
                                                            const groupName = lines[0] || 'Nhóm';
                                                            const inviteText = lines[1] || 'Bấm vào đây để tham gia nhóm';
                                                            let link = lines[2] || '';
                                                            if (link.startsWith('zaloapp://') || link.startsWith('socialchat://')) {
                                                                const match = link.match(/join\/([^/]+)/);
                                                                if (match && match[1]) {
                                                                    const APP_URL = process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "");
                                                                    link = `${APP_URL}/join/${match[1]}`;
                                                                } else {
                                                                    link = lines[3] || link;
                                                                }
                                                            } else if (link && !link.startsWith('http')) {
                                                                const APP_URL = process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "");
                                                                link = `${APP_URL}/join/${link.split('/').pop()}`;
                                                            }
                                                            return (
                                                                <Paper onClick={() => { if (link) window.open(link, '_blank', 'noopener'); }} sx={{ width: 300, borderRadius: 3, overflow: 'hidden', cursor: link ? 'pointer' : 'default', boxShadow: '0 2px 12px rgba(0,0,0,0.14)', '&:hover': link ? { boxShadow: '0 4px 20px rgba(0,0,0,0.2)' } : {}, transition: 'box-shadow 0.2s' }}>
                                                                    <Box sx={{ background: 'linear-gradient(135deg, #0068ff 0%, #00c6ff 100%)', display: 'flex', alignItems: 'center', gap: 2, px: 2.5, py: 2.5 }}>
                                                                        <Box sx={{ width: 56, height: 56, borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                                            <GroupsIcon sx={{ color: 'white', fontSize: 32 }} />
                                                                        </Box>
                                                                        <Box sx={{ minWidth: 2 }}>
                                                                            <Typography fontSize={16} fontWeight={700} color="white" sx={{ wordBreak: 'break-word', lineHeight: 1.3 }} title={groupName}>{groupName}</Typography>
                                                                            <Typography fontSize={13} color="rgba(255,255,255,0.85)" sx={{ mt: 0.5 }}>{inviteText}</Typography>
                                                                        </Box>
                                                                    </Box>
                                                                    <Box sx={{ bgcolor: '#f0f4ff', px: 2, py: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                        <Typography fontSize={14} fontWeight={600} color="#0068ff">Tham gia nhóm</Typography>
                                                                    </Box>
                                                                </Paper>
                                                            );
                                                        })()
                                                    ) : message.type === 'POST' ? (
                                                        (() => {
                                                            const post = typeof message.postId === 'object' ? message.postId as any : null;
                                                            const postId = String(post?._id || message.postId || '');
                                                            const author = post?.userId;
                                                            const authorName = `${author?.firstName || ''} ${author?.lastName || ''}`.trim() || author?.username || 'Người dùng';
                                                            const rawMedia = Array.isArray(post?.media) ? post.media[0] : undefined;
                                                            const mediaUrl = typeof rawMedia === 'string' ? rawMedia : rawMedia?.url || rawMedia?.secure_url;
                                                            const content = String(post?.content || message.content || 'Bài viết được chia sẻ')
                                                                .replace(/<[^>]*>/g, '')
                                                                .trim() || 'Bài viết được chia sẻ';
                                                            const openPost = () => {
                                                                if (postId && typeof window !== 'undefined') {
                                                                    window.location.href = `/?postId=${postId}`;
                                                                }
                                                            };

                                                            return (
                                                                <Paper
                                                                    onClick={openPost}
                                                                    sx={{
                                                                        width: 320,
                                                                        maxWidth: '100%',
                                                                        borderRadius: 2,
                                                                        overflow: 'hidden',
                                                                        cursor: postId ? 'pointer' : 'default',
                                                                        border: '1px solid #e4e6eb',
                                                                        boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
                                                                        bgcolor: '#fff',
                                                                        '&:hover': postId ? { boxShadow: '0 4px 16px rgba(0,0,0,0.14)' } : {},
                                                                    }}
                                                                >
                                                                    {mediaUrl ? (
                                                                        <Box component="img" src={mediaUrl} alt="Bài viết" sx={{ width: '100%', height: 150, objectFit: 'cover', display: 'block' }} />
                                                                    ) : (
                                                                        <Box sx={{ height: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#f0f2f5' }}>
                                                                            <ArticleIcon sx={{ fontSize: 36, color: '#1877f2' }} />
                                                                        </Box>
                                                                    )}
                                                                    <Box sx={{ p: 1.5 }}>
                                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                                                            <Avatar src={author?.avatar || undefined} sx={{ width: 28, height: 28 }}>
                                                                                {authorName.charAt(0).toUpperCase()}
                                                                            </Avatar>
                                                                            <Box sx={{ minWidth: 0 }}>
                                                                                <Typography fontSize={13} fontWeight={700} noWrap>{authorName}</Typography>
                                                                                <Typography fontSize={11} color="text.secondary">Bài viết được chia sẻ</Typography>
                                                                            </Box>
                                                                        </Box>
                                                                        <Typography fontSize={14} color="#111827" sx={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word' }}>
                                                                            {content}
                                                                        </Typography>
                                                                        <Box sx={{ display: 'flex', gap: 1, mt: 1.25, flexWrap: 'wrap' }}>
                                                                            <Chip size="small" label={`${post?.totalReacts || 0} cảm xúc`} />
                                                                            <Chip size="small" label={`${post?.totalComments || 0} bình luận`} />
                                                                        </Box>
                                                                    </Box>
                                                                </Paper>
                                                            );
                                                        })()
                                                    ) : message.content.trim().match(/^https?:\/\/[^\s]*\/join\/([^/\s?#]+)/) ? (
                                                        <JoinGroupCard link={message.content.trim()} />
                                                    ) : (
                                                        // ═══════ Normal text message ═══════
                                                        (() => {
                                                            const { aiMode: msgAiMode, pureContent } = parseAiMessage(message.content);
                                                            return (
                                                                <Paper
                                                                    sx={{
                                                                        px: 1.75, pl: message.isForwarded ? 1.35 : 1.75, py: 0.85,
                                                                        bgcolor: isOwn ? '#dbf0ff' : '#ffffff',
                                                                        color: isOwn ? '#081c36' : '#081c36', // Or conditionally based on any custom hardcoded value if needed. Both are light.
                                                                        borderRadius: isOwn ? `18px ${isGroupStart ? '18px' : '4px'} ${isGroupEnd ? '18px' : '4px'} 18px` : `${isGroupStart ? '18px' : '4px'} 18px 18px ${isGroupEnd ? '18px' : '4px'}`,
                                                                        wordBreak: "break-word",
                                                                        borderLeft: message.isForwarded ? '2px solid #4b93ff' : undefined,
                                                                        outline: editingMessageId === message._id ? '2px solid #0068ff' : 'none',
                                                                        width: 'fit-content', maxWidth: "100%",
                                                                        border: ((message as any).senderInfo?.username === 'ai_assistant' || getSenderDisplayName(messageSenderId, message).includes('AI')) ? '1px solid rgba(0, 104, 255, 0.3)' : 'none',
                                                                        boxShadow: ((message as any).senderInfo?.username === 'ai_assistant') ? '0 2px 8px rgba(0, 104, 255, 0.1)' : 'none',
                                                                    }}
                                                                >
                                                                    {/* AI Assistant Label */}
                                                                    {(() => {
                                                                        const senderObj = typeof message.senderId === 'object' ? message.senderId : (message as any).senderInfo;
                                                                        const isBot = (message.senderId === 'ai_assistant' || senderObj?.username === 'ai_assistant' || senderObj?.role === 'BOT');
                                                                        if (!isBot) return null;
                                                                        return (
                                                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5, opacity: 0.8 }}>
                                                                                <RiRobot2Fill size={12} color="#0068ff" />
                                                                                <Typography fontSize={10} fontWeight={700} color="#0068ff" sx={{ mb: 0.2 }}>Social Chat AI</Typography>
                                                                            </Box>
                                                                        );
                                                                    })()}
                                                                    {/* Reply-to preview */}
                                                                    {message.replyTo && typeof message.replyTo === 'object' && (message.replyTo.content !== undefined || message.replyTo.type) && (
                                                                        <Box sx={{ bgcolor: "rgba(0, 0, 0, 0.05)", borderRadius: '8px', mb: 0.75, cursor: 'pointer', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'row', alignItems: 'stretch', '&:hover': { bgcolor: "rgba(0, 0, 0, 0.08)" } }}
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                const replyId = message.replyTo && typeof message.replyTo === 'object' && '_id' in message.replyTo ? (message.replyTo as { _id?: string })._id : null;
                                                                                if (replyId) handleSearchMessageClick(replyId);
                                                                            }}
                                                                        >
                                                                            <Box sx={{ width: 2, minWidth: 2, flexShrink: 0, bgcolor: '#0068ff' }} />
                                                                            <Box sx={{ flex: 1, minWidth: 0, pl: 1, pr: 1.5, py: 0.75 }}>
                                                                                <Typography fontSize={12} fontWeight={700} noWrap sx={{ color: '#0068ff', lineHeight: 1.3 }}>
                                                                                    Trả lời {(() => {
                                                                                        const reply = message.replyTo;
                                                                                        const replySenderId = resolveSenderId(reply.senderId);
                                                                                        if (replySenderId === userId) return 'chính mình';
                                                                                        const sender = selectedConversation.participants?.find(p => p.user._id === replySenderId);
                                                                                        return sender ? `${sender.user.firstName || ''} ${sender.user.lastName || ''}`.trim() || sender.user.username : 'Ai đó';
                                                                                    })()}
                                                                                </Typography>
                                                                                <Typography fontSize={13} noWrap sx={{ color: 'inherit', opacity: 0.8, lineHeight: 1.4, mt: 0.25, maxWidth: 240 }}>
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
                                                                    {msgAiMode && (
                                                                        <Box sx={{ mb: 0.75, mt: 0.25 }}>
                                                                            <Chip
                                                                                label={msgAiMode.label}
                                                                                icon={<span style={{ marginLeft: 6, fontSize: 13, display: 'flex', alignItems: 'center' }}>{AI_ICON_MAP[msgAiMode.icon]}</span>}
                                                                                size="small"
                                                                                sx={{
                                                                                    bgcolor: `${msgAiMode.color}15`,
                                                                                    color: msgAiMode.color,
                                                                                    fontWeight: 700,
                                                                                    fontSize: 11,
                                                                                    height: 24,
                                                                                    borderRadius: 1.5,
                                                                                    border: `1px solid ${msgAiMode.color}40`,
                                                                                    '& .MuiChip-icon': {
                                                                                        color: 'inherit',
                                                                                        mr: -0.5,
                                                                                    }
                                                                                }}
                                                                            />
                                                                        </Box>
                                                                    )}
                                                                    {pureContent.includes('<') && pureContent.includes('>') ? (
                                                                        <Box sx={{
                                                                            fontSize: 15, lineHeight: 1.45, color: 'inherit', overflowWrap: 'break-word',
                                                                            '&::first-letter': { textTransform: 'uppercase' },
                                                                            '& p': { margin: 0 }, '& strong': { fontWeight: 700 }, '& em': { fontStyle: 'italic' },
                                                                            '& u': { textDecoration: 'underline' }, '& s': { textDecoration: 'line-through' },
                                                                            '& blockquote': { borderLeft: '3px solid #0068ff', pl: 1, ml: 0, my: 0.5, opacity: 0.85 },
                                                                            '& pre': { bgcolor: 'rgba(0,0,0,0.06)', borderRadius: 1, p: 1, my: 0.5, fontSize: 13, fontFamily: 'monospace', overflow: 'auto' },
                                                                            '& a': { color: '#0068ff' }, '& ol, & ul': { pl: 2, my: 0.5 },
                                                                        }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(pureContent) }} />
                                                                    ) : (
                                                                        <Typography fontSize={15} sx={{ lineHeight: 1.45, color: 'inherit', overflowWrap: 'break-word', '&::first-letter': { textTransform: 'uppercase' } }}>
                                                                            {pureContent.split(/(@\[[^\]]+\]|@\S+)/g).map((part, i) => {
                                                                                const encodedMatch = part.match(/^@\[([^\]:]+):([^\]]+)\]$/);
                                                                                if (encodedMatch) {
                                                                                    return <Box component="span" key={i} sx={{ color: '#0068ff', fontWeight: 600 }}>@{encodedMatch[2]}</Box>;
                                                                                }
                                                                                if (part.startsWith('@') && part.length > 1) {
                                                                                    return <Box component="span" key={i} sx={{ color: '#0068ff', fontWeight: 600 }}>{part}</Box>;
                                                                                }
                                                                                if (i === 0 && typeof part === 'string' && part.length > 0) {
                                                                                    return part.charAt(0).toUpperCase() + part.slice(1);
                                                                                }
                                                                                return part;
                                                                            })}
                                                                        </Typography>
                                                                    )}
                                                                </Paper>
                                                            );
                                                        })()
                                                    )}
                                                    {/* Reaction emoji badge */}
                                                    {message.emotions && message.emotions.length > 0 && (
                                                        <Box onClick={() => handleOpenReactionDetail(message)} sx={{ position: 'absolute', bottom: 0, [isOwn ? 'right' : 'left']: 8, display: 'flex', alignItems: 'center', bgcolor: 'white', borderRadius: 10, px: 0.5, py: 0.25, boxShadow: '0 1px 4px rgba(0,0,0,0.12)', cursor: 'pointer', zIndex: 2, transition: 'box-shadow 0.15s', '&:hover': { boxShadow: '0 2px 8px rgba(0,0,0,0.18)' } }}>
                                                            <Box sx={{ display: 'flex', gap: '1px' }}>
                                                                {Object.keys(message.emotions.reduce((acc, e) => { acc[e.emotionType] = true; return acc; }, {} as Record<string, boolean>)).slice(0, 3).map((type) => (
                                                                    <Box key={type} sx={{ fontSize: 13, lineHeight: 1 }}>{EMOJI_MAP[type as EmotionType] || type}</Box>
                                                                ))}
                                                            </Box>
                                                            {message.emotions.length > 1 && <Typography sx={{ fontSize: 11, color: '#65676b', fontWeight: 500, ml: 0.25 }}>{message.emotions.length}</Typography>}
                                                        </Box>
                                                    )}
                                                </Box>
                                            </Box>
                                            {/* Timestamp + status */}
                                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: isOwn ? 'flex-end' : 'flex-start', gap: 0.5, width: '100%', mt: 0.5, px: 0.5 }}>
                                                <Typography variant="caption" sx={{ color: '#7589a3', fontSize: 11, lineHeight: 1 }}>
                                                    {formatTime(message.createdAt)}
                                                    {message.isEdited && ' · Đã chỉnh sửa'}
                                                </Typography>
                                                {isOwn && message._id === lastOwnMessageId && (
                                                    (() => {
                                                        const status = message.status || 'SENT';
                                                        if (status === 'READ') return <DoneAllIcon sx={{ fontSize: 14, color: '#0068ff' }} />;
                                                        if (status === 'DELIVERED') return <DoneAllIcon sx={{ fontSize: 14, color: '#7589a3' }} />;
                                                        if (status === 'SENT') return <DoneIcon sx={{ fontSize: 14, color: '#7589a3' }} />;
                                                        return <ScheduleIcon sx={{ fontSize: 12, color: '#aaa' }} />;
                                                    })()
                                                )}
                                            </Box>
                                        </Box>
                                    </Box>
                                </React.Fragment>
                            );
                        }}
                    />
                    {/* Return to latest messages button */}
                    {hasNextPage && (
                        <Box sx={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 10 }}>
                            <Button variant="contained" size="small" onClick={handleReturnToLatest} sx={{ bgcolor: '#0068ff', color: 'white', borderRadius: 20, textTransform: 'none', fontSize: 13, fontWeight: 600, px: 2.5, py: 0.75, boxShadow: '0 2px 12px rgba(0,104,255,0.3)', '&:hover': { bgcolor: '#0054cc', boxShadow: '0 4px 16px rgba(0,104,255,0.4)' } }}>
                                ↓ Quay lại tin nhắn mới nhất
                            </Button>
                        </Box>
                    )}
                </>
            )}
        </Box>
    );
};
