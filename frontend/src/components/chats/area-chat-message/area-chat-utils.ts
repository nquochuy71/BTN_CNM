import React from 'react';
import { EmotionType } from '@/types/chat';

// ─── Emoji Map ───
export const EMOJI_MAP: Record<EmotionType, string> = {
    LIKE: '👍',
    LOVE: '❤️',
    FUNNY: '😆',
    SAD: '😢',
    ANGRY: '😠',
    WOW: '😮',
};
export const EMOJI_LIST: EmotionType[] = ['LIKE', 'LOVE', 'FUNNY', 'SAD', 'ANGRY', 'WOW'];

// ─── Message / Call enums ───
export enum MessageTypeEnum {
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

export enum CallStatusEnum {
    MISSED = 'MISSED',
    CANCELLED = 'CANCELLED',
    REJECTED = 'REJECTED',
    ENDED = 'ENDED',
}

// ─── File helpers ───
export const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const fixCloudinaryRawUrl = (url: string): string => {
    if (url.includes('cloudinary.com') && url.includes('/raw/upload/') && !url.includes('fl_attachment')) {
        return url.replace('/upload/', '/upload/fl_attachment/');
    }
    return url;
};

export const downloadFileWithCustomName = async (url: string, fileName: string) => {
    try {
        const fixedUrl = fixCloudinaryRawUrl(url);
        const response = await fetch(fixedUrl);
        const blob = await response.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = decodeURIComponent(fileName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(blobUrl);
    } catch (error) {
        console.error('Download failed:', error);
        window.open(fixCloudinaryRawUrl(url), '_blank', 'noopener,noreferrer');
    }
};

// ─── AI Bot detection ───
export function isAiBotSender(senderId: unknown): boolean {
    if (typeof senderId === 'string') {
        return senderId === 'ai_assistant';
    }
    if (typeof senderId === 'object' && senderId !== null) {
        const s = senderId as any;
        return s.username === 'ai_assistant' || s.role === 'BOT';
    }
    return false;
}

export function resolveSenderId(senderId: unknown): string {
    if (!senderId) return '';
    if (typeof senderId === 'string') return senderId;
    if (typeof senderId === 'object' && senderId !== null) {
        const senderObj = senderId as { _id?: string; toString?: () => string };
        return senderObj._id?.toString() || senderObj.toString?.() || '';
    }
    return String(senderId);
}

// ─── Quick reaction constants ───
export const MIN_EMOJI_SIZE = 24;
export const MAX_EMOJI_SIZE = 64;
