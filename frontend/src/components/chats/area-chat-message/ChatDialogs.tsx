"use client";
import React from 'react';
import {
    Box, Typography, IconButton, Dialog, DialogTitle, DialogContent,
    Tabs, Tab, List, ListItem, ListItemAvatar, ListItemText,
    Avatar, Menu, MenuItem, Button, Popover,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ForwardIcon from '@mui/icons-material/Forward';
import PushPinIcon from '@mui/icons-material/PushPin';
import CloseIcon from '@mui/icons-material/Close';
import PollIcon from '@mui/icons-material/Poll';
import EmojiEmotionsIcon from '@mui/icons-material/EmojiEmotions';
import data from '@emoji-mart/data';
import Picker from '@emoji-mart/react';
import { EmotionType, MessageResponse } from '@/types/chat';
import { EMOJI_MAP, EMOJI_LIST, resolveSenderId } from './area-chat-utils';
import RecallMessageModal, { RecallType } from '../RecallMessageModal';
import ForwardMessageDialog from '../ForwardMessageDialog';
import AddMemberDialog from '@/components/shared/AddMemberDialog';
import CreateGroupDialog from '@/components/shared/CreateGroupDialog';
import CreatePollDialog from '@/components/shared/CreatePollDialog';
import { ConversationResponseData } from '@/types/conversation';
import { normalizeAvatarUrl, getAvatarFallback } from '@/utils/avatarFallback';
import Lightbox from 'yet-another-react-lightbox';
import 'yet-another-react-lightbox/styles.css';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import Download from 'yet-another-react-lightbox/plugins/download';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import 'yet-another-react-lightbox/plugins/counter.css';
import { InfiniteData, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/constants/query-keys';
import { MessagesResponse } from '@/services/chat.service';
import { useRouter } from 'next/navigation';
import { Socket } from 'socket.io-client';
import SearchMessages from '../SearchMessages';
import NewChatInfoSidebar from '../NewChatInfoSidebar';

export interface ChatDialogsProps {
    selectedConversation: ConversationResponseData;
    userId: string;
    allMessages: MessageResponse[];

    // Reaction Popover
    reactionAnchor: { element: HTMLElement | null; messageId: string | null };
    setReactionAnchor: React.Dispatch<React.SetStateAction<{ element: HTMLElement | null; messageId: string | null }>>;
    handleReact: (emotionType: EmotionType | string) => void;
    reactionEmojiPickerOpen: boolean;
    setReactionEmojiPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;

    // Reaction Detail Modal
    reactionDetailOpen: boolean;
    handleCloseReactionDetail: () => void;
    selectedMessageReactions: { messageId: string; emotions: { userId: string; emotionType: EmotionType }[] } | null;
    activeTab: 'ALL' | EmotionType;
    setActiveTab: React.Dispatch<React.SetStateAction<'ALL' | EmotionType>>;

    // Message Action Menu
    menuAnchor: { element: HTMLElement | null; message: MessageResponse | null };
    handleCloseMenu: () => void;
    canEditOrDelete: boolean;
    handleStartEdit: (message: MessageResponse) => void;
    handleOpenRecallModal: () => void;
    handleOpenForwardDialog: () => void;
    handlePinMessage: () => void;
    isPinning: boolean;

    // Recall / Forward
    recallMessageModalOpen: boolean;
    handleCloseRecallModal: () => void;
    recallMessageId: string | null;
    recallMessageSenderId: string | null;
    socketChat: Socket | null;
    forwardDialogOpen: boolean;
    handleCloseForwardDialog: () => void;
    forwardMessage: MessageResponse | null;

    // Add Member / Create Group
    addMemberDialogOpen: boolean;
    setAddMemberDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
    friendsList: { _id: string; avatar?: string; firstName?: string; lastName?: string; username: string }[];
    createGroupDialogOpen: boolean;
    setCreateGroupDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;

    // Leave Group / Delete History
    leaveGroupDialogOpen: boolean;
    setLeaveGroupDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isLeavingGroup: boolean;
    confirmLeaveGroup: (options?: { transferToUserId?: string; transferToRandom?: boolean }) => void;
    dissolveGroupDialogOpen: boolean;
    setDissolveGroupDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isDissolvingGroup: boolean;
    confirmDissolveGroup: () => void;
    deleteHistoryDialogOpen: boolean;
    setDeleteHistoryDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isDeletingHistory: boolean;
    confirmDeleteHistory: () => void;
    displayName: string;

    // Lightbox
    lightboxOpen: boolean;
    setLightboxOpen: React.Dispatch<React.SetStateAction<boolean>>;
    lightboxImages: { src: string }[];
    lightboxIndex: number;
    setLightboxIndex: React.Dispatch<React.SetStateAction<number>>;

    // More menu (poll etc)
    moreMenuAnchor: HTMLElement | null;
    setMoreMenuAnchor: React.Dispatch<React.SetStateAction<HTMLElement | null>>;
    createPollDialogOpen: boolean;
    setCreatePollDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
    virtuosoRef: React.RefObject<any>;

    // Sidebar & Search
    sidebarOpen: boolean;
    setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
    searchOpen: boolean;
    setSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
    handleSearchMessageClick: (messageId: string) => void;
    handleMuteToggle: (muted: boolean) => void;
    handlePinToggle: () => void;
    handleCreateGroup: () => void;
    handleAddMember: () => void;
    handleManageGroup: () => void;
    handleDeleteHistoryClick: () => void;
    handleLeaveGroup: () => void;
    handleDissolveGroup: () => void;
    handleReport: () => void;
}

export function ChatDialogs(props: ChatDialogsProps) {
    const {
        selectedConversation, userId, allMessages,
        reactionAnchor, setReactionAnchor, handleReact,
        reactionEmojiPickerOpen, setReactionEmojiPickerOpen,
        reactionDetailOpen, handleCloseReactionDetail, selectedMessageReactions, activeTab, setActiveTab,
        menuAnchor, handleCloseMenu, canEditOrDelete, handleStartEdit, handleOpenRecallModal, handleOpenForwardDialog, handlePinMessage, isPinning,
        recallMessageModalOpen, handleCloseRecallModal, recallMessageId, recallMessageSenderId, socketChat,
        forwardDialogOpen, handleCloseForwardDialog, forwardMessage,
        addMemberDialogOpen, setAddMemberDialogOpen, friendsList,
        createGroupDialogOpen, setCreateGroupDialogOpen,
        leaveGroupDialogOpen, setLeaveGroupDialogOpen, isLeavingGroup, confirmLeaveGroup,
        dissolveGroupDialogOpen, setDissolveGroupDialogOpen, isDissolvingGroup, confirmDissolveGroup,
        deleteHistoryDialogOpen, setDeleteHistoryDialogOpen, isDeletingHistory, confirmDeleteHistory, displayName,
        lightboxOpen, setLightboxOpen, lightboxImages, lightboxIndex, setLightboxIndex,
        moreMenuAnchor, setMoreMenuAnchor, createPollDialogOpen, setCreatePollDialogOpen, virtuosoRef,
        sidebarOpen, setSidebarOpen, searchOpen, setSearchOpen, handleSearchMessageClick,
        handleMuteToggle, handlePinToggle, handleCreateGroup, handleAddMember, handleManageGroup,
        handleDeleteHistoryClick, handleLeaveGroup, handleDissolveGroup, handleReport,
    } = props;

    const queryClient = useQueryClient();
    const router = useRouter();
    const isGroupCreator = selectedConversation.type === 'GROUP' && String((selectedConversation.creator as any)?._id || selectedConversation.creator || '') === String(userId);
    const transferCandidates = (selectedConversation.participants || []).filter(
        (participant) => participant.user._id !== userId && !participant.leftAt && !participant.kickedAt
    );
    const [transferToRandom, setTransferToRandom] = React.useState(true);
    const [transferToUserId, setTransferToUserId] = React.useState('');

    React.useEffect(() => {
        if (!leaveGroupDialogOpen) {
            setTransferToRandom(true);
            setTransferToUserId('');
        }
    }, [leaveGroupDialogOpen]);

    const handleConfirmLeaveGroup = () => {
        if (!isGroupCreator) {
            confirmLeaveGroup();
            return;
        }

        if (transferToRandom) {
            confirmLeaveGroup({ transferToRandom: true });
            return;
        }

        if (transferToUserId) {
            confirmLeaveGroup({ transferToUserId });
        }
    };

    return (
        <>
            {/* ─── Reaction Popover ─── */}
            <Popover
                open={Boolean(reactionAnchor.element)}
                anchorEl={reactionAnchor.element}
                onClose={() => setReactionAnchor({ element: null, messageId: null })}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                sx={{
                    '& .MuiPaper-root': {
                        borderRadius: 6,
                        bgcolor: '#242526',
                        boxShadow: '0 4px 20px rgba(0,0,0,0.25)',
                        px: 1, py: 0.5,
                    },
                }}
            >
                {EMOJI_LIST.map((type) => {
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
                                fontSize: 24, p: 0.75, borderRadius: '50%',
                                bgcolor: isSelected ? 'rgba(238, 237, 237, 0.1)' : 'transparent',
                                '&:hover': { bgcolor: isSelected ? 'rgba(238, 237, 237, 0.1)' : 'rgba(255,255,255,0.1)' },
                                transition: 'all 0.15s', color: "white"
                            }}
                        >
                            {EMOJI_MAP[type]}
                        </IconButton>
                    );
                })}
                <IconButton
                    size="small"
                    onClick={() => setReactionEmojiPickerOpen(true)}
                    sx={{
                        fontSize: 24, p: 0.75, borderRadius: '50%',
                        bgcolor: 'transparent',
                        '&:hover': { bgcolor: 'rgba(255,255,255,0.1)' },
                        transition: 'all 0.15s', color: "white"
                    }}
                >
                    +
                </IconButton>
            </Popover>

            {/* ─── Emoji Picker Dialog for Reactions ─── */}
            <Dialog
                open={reactionEmojiPickerOpen}
                onClose={() => setReactionEmojiPickerOpen(false)}
                maxWidth="xs"
                PaperProps={{ sx: { borderRadius: 3, overflow: 'hidden' } }}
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
                        onEmojiSelect={(emoji: { native: string }) => handleReact(emoji.native)}
                        theme="light"
                        locale="vi"
                        previewPosition="none"
                        skinTonePosition="none"
                    />
                </DialogContent>
            </Dialog>

            {/* ─── Message Action Menu ─── */}
            <Menu
                anchorEl={menuAnchor.element}
                open={Boolean(menuAnchor.element)}
                onClose={handleCloseMenu}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                PaperProps={{
                    sx: { borderRadius: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.12)', minWidth: 180, bgcolor: "white", py: 0.5 }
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

            {/* ─── Reaction Detail Modal ─── */}
            <Dialog
                open={reactionDetailOpen}
                onClose={handleCloseReactionDetail}
                maxWidth="xs"
                fullWidth
                PaperProps={{ sx: { borderRadius: 3, bgcolor: 'white', color: '#424242ff' } }}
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
                            <Tabs
                                value={activeTab}
                                onChange={(_, newValue) => setActiveTab(newValue)}
                                variant="scrollable"
                                scrollButtons="auto"
                                sx={{
                                    minHeight: 40,
                                    borderBottom: '1px solid #3e4042',
                                    '& .MuiTab-root': { minHeight: 40, textTransform: 'none', color: '#424242ff', '&.Mui-selected': { color: '#2d88ff' } },
                                    '& .MuiTabs-indicator': { bgcolor: '#2d88ff' },
                                }}
                            >
                                <Tab value="ALL" label={`Tất cả ${selectedMessageReactions.emotions.length}`} />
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
                            <List sx={{ pt: 1 }}>
                                {selectedMessageReactions.emotions
                                    .filter(e => activeTab === 'ALL' || e.emotionType === activeTab)
                                    .map((emotion, index) => {
                                        const participant = selectedConversation.participants?.find(p => p.user._id === emotion.userId);
                                        const a = normalizeAvatarUrl(participant?.user?.avatar);
                                        const fb = getAvatarFallback({
                                            firstName: participant?.user?.firstName,
                                            lastName: participant?.user?.lastName,
                                            username: participant?.user?.username,
                                            seed: emotion.userId,
                                        });
                                        return (
                                            <ListItem
                                                key={`${emotion.userId}-${index}`}
                                                sx={{
                                                    padding: 1,
                                                    cursor: emotion.userId === userId ? 'pointer' : 'default',
                                                    borderRadius: 2,
                                                    '&:hover': emotion.userId === userId ? { bgcolor: 'rgba(228, 228, 228, 0.5)' } : {},
                                                }}
                                                onClick={() => {
                                                    if (emotion.userId === userId) handleReact(emotion.emotionType);
                                                }}
                                            >
                                                <ListItemAvatar sx={{ minWidth: 44 }}>
                                                    <Box sx={{ position: 'relative' }}>
                                                        <Avatar
                                                            src={a || undefined}
                                                            sx={{
                                                                width: 36, height: 36,
                                                                bgcolor: a ? 'transparent' : fb.backgroundColor,
                                                                color: '#ffffff', fontWeight: 700, fontSize: 13,
                                                            }}
                                                        >
                                                            {!a && fb.initials}
                                                        </Avatar>
                                                        <Box sx={{
                                                            position: 'absolute', bottom: -2, right: -4,
                                                            fontSize: 14, lineHeight: 1,
                                                        }}>
                                                            {EMOJI_MAP[emotion.emotionType as EmotionType] || emotion.emotionType}
                                                        </Box>
                                                    </Box>
                                                </ListItemAvatar>
                                                <ListItemText
                                                    primary={
                                                        <Typography fontSize={14} fontWeight={500} color="#424242ff">
                                                            {emotion.userId === userId
                                                                ? 'Bạn'
                                                                : (() => {
                                                                    if (participant) {
                                                                        return `${participant.user.firstName || ''} ${participant.user.lastName || ''}`.trim() || participant.user.username || 'User';
                                                                    }
                                                                    return 'User';
                                                                })()}
                                                        </Typography>
                                                    }
                                                    secondary={
                                                        emotion.userId === userId ? (
                                                            <Typography fontSize={12} color="#b0b3b8">Nhấp để gỡ</Typography>
                                                        ) : null
                                                    }
                                                />
                                            </ListItem>
                                        );
                                    })}
                            </List>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* ─── Add Member Dialog ─── */}
            <AddMemberDialog
                open={addMemberDialogOpen}
                onClose={() => setAddMemberDialogOpen(false)}
                conversationId={selectedConversation._id}
                friends={friendsList}
            />

            {/* ─── Create Group Dialog ─── */}
            <CreateGroupDialog
                open={createGroupDialogOpen}
                onClose={() => setCreateGroupDialogOpen(false)}
                onCreated={(conversation) => router.push(`/chat/${conversation._id}`)}
            />

            {/* ─── Recall Message Modal ─── */}
            <RecallMessageModal
                open={recallMessageModalOpen}
                onClose={handleCloseRecallModal}
                messageId={recallMessageId || ''}
                conversationId={selectedConversation._id}
                isSender={recallMessageSenderId === userId}
                socketChat={socketChat}
            />

            {/* ─── Forward Message Dialog ─── */}
            <ForwardMessageDialog
                open={forwardDialogOpen}
                onClose={handleCloseForwardDialog}
                userId={userId}
                messageToForward={forwardMessage}
            />

            {/* ─── Sidebar ─── */}
            {sidebarOpen && (
                <>
                    <Box
                        onClick={() => setSidebarOpen(false)}
                        sx={{
                            display: { xs: 'block', md: 'none' },
                            position: 'fixed',
                            inset: 0,
                            bgcolor: 'rgba(0, 0, 0, 0.35)',
                            zIndex: 1299,
                        }}
                    />
                    <Box
                        sx={{
                            position: { xs: 'fixed', sm: 'fixed', md: 'static' },
                            right: 0,
                            top: 0,
                            zIndex: { xs: 1300, md: 'auto' },
                            height: { xs: '100dvh', md: 'auto' },
                            '& > *': {
                                width: {
                                    xs: '100vw !important',
                                    sm: '360px !important',
                                    md: '360px !important',
                                    lg: '380px !important',
                                    xl: '380px !important',
                                },
                                maxWidth: '100vw !important',
                                height: {
                                    xs: '100dvh !important',
                                    md: '100vh !important',
                                },
                            },
                        }}
                    >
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
                            onDissolveGroup={handleDissolveGroup}
                            onReport={handleReport}
                        />
                    </Box>
                </>
            )}

            {/* ─── Search Messages ─── */}
            {searchOpen && (
                <>
                    <Box
                        onClick={() => setSearchOpen(false)}
                        sx={{
                            display: { xs: 'block', md: 'none' },
                            position: 'fixed',
                            inset: 0,
                            bgcolor: 'rgba(0, 0, 0, 0.35)',
                            zIndex: 1299,
                        }}
                    />
                    <Box
                        sx={{
                            position: { xs: 'fixed', sm: 'fixed', md: 'static' },
                            right: 0,
                            top: 0,
                            zIndex: { xs: 1300, md: 'auto' },
                            height: { xs: '100dvh', md: 'auto' },
                            '& > *': {
                                width: {
                                    xs: '100vw !important',
                                    sm: '360px !important',
                                    md: '360px !important',
                                    lg: '380px !important',
                                    xl: '380px !important',
                                },
                                maxWidth: '100vw !important',
                                height: {
                                    xs: '100dvh !important',
                                    md: '100vh !important',
                                },
                            },
                        }}
                    >
                        <SearchMessages
                            isOpen={searchOpen}
                            onClose={() => setSearchOpen(false)}
                            conversationId={selectedConversation._id}
                            participants={selectedConversation.participants}
                            onMessageClick={handleSearchMessageClick}
                        />
                    </Box>
                </>
            )}

            {/* ─── Leave Group Dialog ─── */}
            <Dialog
                open={leaveGroupDialogOpen}
                onClose={() => !isLeavingGroup && setLeaveGroupDialogOpen(false)}
                PaperProps={{ sx: { borderRadius: 3, minWidth: 200 } }}
            >
                <DialogTitle sx={{ pb: 1 }}>
                    <Typography fontWeight={600} fontSize={18}>Rời nhóm</Typography>
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary">
                        {isGroupCreator
                            ? `Bạn đang là trưởng nhóm. Chọn người nhận quyền trước khi rời khỏi "${selectedConversation.nickname || displayName}".`
                            : `Bạn có chắc chắn muốn rời khỏi nhóm "${selectedConversation.nickname || displayName}"? Bạn sẽ không thể xem tin nhắn trong nhóm nữa.`}
                    </Typography>
                    {isGroupCreator && (
                        <Box sx={{ mt: 2 }}>
                            <Button
                                fullWidth
                                variant={transferToRandom ? 'contained' : 'outlined'}
                                onClick={() => {
                                    setTransferToRandom(true);
                                    setTransferToUserId('');
                                }}
                                sx={{ borderRadius: 2, textTransform: 'none', mb: 1 }}
                            >
                                Chọn ngẫu nhiên thành viên làm trưởng nhóm
                            </Button>
                            <Box sx={{ maxHeight: 220, overflow: 'auto' }}>
                                {transferCandidates.map((participant) => {
                                    const fullName = `${participant.user.firstName || ''} ${participant.user.lastName || ''}`.trim() || participant.user.username || 'Thành viên';
                                    const avatarUrl = normalizeAvatarUrl(participant.user.avatar);
                                    const fb = getAvatarFallback({
                                        firstName: participant.user.firstName,
                                        lastName: participant.user.lastName,
                                        username: participant.user.username,
                                        fullName,
                                        seed: participant.user._id,
                                    });

                                    return (
                                        <Box
                                            key={participant.user._id}
                                            onClick={() => {
                                                setTransferToRandom(false);
                                                setTransferToUserId(participant.user._id);
                                            }}
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 1.25,
                                                p: 1,
                                                borderRadius: 1.5,
                                                cursor: 'pointer',
                                                bgcolor: transferToUserId === participant.user._id ? '#e7f3ff' : 'transparent',
                                                '&:hover': { bgcolor: '#f0f2f5' },
                                            }}
                                        >
                                            <Avatar src={avatarUrl || undefined} sx={{ width: 36, height: 36, bgcolor: !avatarUrl ? fb.backgroundColor : undefined }}>
                                                {!avatarUrl ? fb.initials : null}
                                            </Avatar>
                                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                                <Typography fontSize={14} fontWeight={600} noWrap>{fullName}</Typography>
                                                <Typography fontSize={12} color="text.secondary">{participant.isAdmin ? 'Phó nhóm' : 'Thành viên'}</Typography>
                                            </Box>
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Box>
                    )}
                    <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', mt: 3 }}>
                        <Button variant="outlined" onClick={() => setLeaveGroupDialogOpen(false)} disabled={isLeavingGroup} sx={{ borderRadius: 2 }}>Hủy</Button>
                        <Button
                            variant="contained"
                            color="error"
                            onClick={handleConfirmLeaveGroup}
                            disabled={isLeavingGroup || (isGroupCreator && !transferToRandom && !transferToUserId)}
                            sx={{ borderRadius: 2 }}
                        >
                            {isLeavingGroup ? "Đang xử lý..." : "Rời nhóm"}
                        </Button>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* ─── Dissolve Group Dialog ─── */}
            <Dialog
                open={dissolveGroupDialogOpen}
                onClose={() => !isDissolvingGroup && setDissolveGroupDialogOpen(false)}
                PaperProps={{ sx: { borderRadius: 3, minWidth: 200 } }}
            >
                <DialogTitle sx={{ pb: 1 }}>
                    <Typography fontWeight={600} fontSize={18}>Giải tán nhóm</Typography>
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary">
                        Nhóm &quot;{selectedConversation.nickname || displayName}&quot; sẽ bị đóng cho toàn bộ thành viên và không thể khôi phục. Bạn có chắc chắn muốn tiếp tục?
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', mt: 3 }}>
                        <Button variant="outlined" onClick={() => setDissolveGroupDialogOpen(false)} disabled={isDissolvingGroup} sx={{ borderRadius: 2 }}>Hủy</Button>
                        <Button variant="contained" color="error" onClick={confirmDissolveGroup} disabled={isDissolvingGroup} sx={{ borderRadius: 2 }}>
                            {isDissolvingGroup ? "Đang xử lý..." : "Giải tán nhóm"}
                        </Button>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* ─── Delete History Dialog ─── */}
            <Dialog
                open={deleteHistoryDialogOpen}
                onClose={() => !isDeletingHistory && setDeleteHistoryDialogOpen(false)}
                PaperProps={{ sx: { borderRadius: 3, minWidth: 200 } }}
            >
                <DialogTitle sx={{ pb: 1 }}>
                    <Typography fontWeight={600} fontSize={18}>Xóa lịch sử trò chuyện</Typography>
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary">
                        Bạn có chắc chắn muốn xóa lịch sử trò chuyện? Hành động này sẽ xóa toàn bộ tin nhắn và không thể hoàn tác.
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', mt: 3 }}>
                        <Button variant="outlined" onClick={() => setDeleteHistoryDialogOpen(false)} disabled={isDeletingHistory} sx={{ borderRadius: 2 }}>Hủy</Button>
                        <Button variant="contained" color="error" onClick={confirmDeleteHistory} disabled={isDeletingHistory} sx={{ borderRadius: 2 }}>
                            {isDeletingHistory ? "Đang xóa..." : "Xóa"}
                        </Button>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* ─── Lightbox ─── */}
            <Lightbox
                open={lightboxOpen}
                close={() => setLightboxOpen(false)}
                slides={lightboxImages}
                index={lightboxIndex}
                plugins={[Zoom, Download, Counter]}
                zoom={{ maxZoomPixelRatio: 5, scrollToZoom: true }}
                on={{ view: ({ index }) => setLightboxIndex(index) }}
                styles={{ container: { backgroundColor: "rgba(0, 0, 0, 0.92)" } }}
                carousel={{ finite: lightboxImages.length <= 1 }}
            />

            {/* ─── More Menu (Toolbar "...") ─── */}
            <Menu
                anchorEl={moreMenuAnchor}
                open={Boolean(moreMenuAnchor)}
                onClose={() => setMoreMenuAnchor(null)}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                PaperProps={{ sx: { borderRadius: 3, boxShadow: '0 4px 20px rgba(0,0,0,0.12)', minWidth: 200, py: 0.5 } }}
            >
                <MenuItem
                    onClick={() => { setMoreMenuAnchor(null); setCreatePollDialogOpen(true); }}
                    sx={{ py: 1.25, px: 2, fontSize: 14, gap: 1.5, '&:hover': { bgcolor: '#f0f2f5' } }}
                >
                    <PollIcon sx={{ fontSize: 20, color: '#555e6d' }} />
                    Tạo bình chọn
                </MenuItem>
            </Menu>

            {/* ─── Create Poll Dialog ─── */}
            <CreatePollDialog
                open={createPollDialogOpen}
                onClose={() => setCreatePollDialogOpen(false)}
                conversationId={selectedConversation._id}
                onCreated={(pollMessage) => {
                    queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                        [QUERY_KEYS.CHATS, selectedConversation._id],
                        (oldData) => {
                            if (!oldData) {
                                return {
                                    pages: [{ data: [pollMessage], pagination: { page: 1, limit: 15, total: 1, hasMore: false } }],
                                    pageParams: [undefined],
                                };
                            }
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
        </>
    );
}
