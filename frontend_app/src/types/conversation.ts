export interface ConversationUser {
  _id: string;
  firstName: string;
  lastName: string;
  avatar: string;
  username?: string;
  status?: string;
  role?: string;
}

export interface ConversationParticipant {
  user: ConversationUser;
  isAdmin?: boolean;
  joinedAt?: string;
  leftAt?: string | null;
  kickedAt?: string | null;
  lastReadAt?: string | null;
  isMuted?: boolean;
  isPinned?: boolean;
  pinnedAt?: string | null;
  deletedAt?: string | null;
  isDeleteHistory?: string | null;
  nickname?: string;
}

export interface ConversationSettings {
  allowMembersToAdd: boolean;
  onlyAdminCanChat: boolean;
  requireApproval: boolean;
  allowMembersToChangeName: boolean;
  allowMembersToPin: boolean;
  allowMembersToCreateNote: boolean;
  allowMembersToCreatePoll: boolean;
  markAdminMessages: boolean;
  allowNewMembersToReadHistory: boolean;
}

export interface ConversationJoinRequest {
  user: ConversationUser;
  description?: string;
  requestedAt: string;
}

export interface ConversationLastMessage {
  content: string;
  createdAt: string;
  senderId: string;
  type?: string;
  isForwarded?: boolean;
}

export interface ConversationData {
  _id: string;
  name?: string;
  type?: string;
  avatar?: string;
  isGroup?: boolean;
  creator?: string | { _id: string };
  participants: ConversationParticipant[];
  settings?: Partial<ConversationSettings>;
  lastMessage?: ConversationLastMessage;
  lastMessageAt?: string;
  quickReaction?: string;
  theme?: string;
  pinnedMessage?: string;
  joinRequests?: ConversationJoinRequest[];
  unreadCount?: number | Record<string, number>;
}

export interface SettingsUpdatePayload {
  conversationId: string;
  settings: Partial<ConversationSettings>;
}

export interface SettingsUpdatedEvent {
  conversation?: ConversationData;
  conversationId?: string;
  settings?: Partial<ConversationSettings>;
}
