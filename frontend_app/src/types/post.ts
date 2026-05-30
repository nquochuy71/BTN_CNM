/**
 * Post Types Definition
 * Dùng cho feed, comments, reactions - toàn bộ post-related operations
 */

/**
 * User info in post (simplified, từ userId object)
 */
export interface PostAuthor {
  _id: string;
  firstName: string;
  lastName: string;
  avatar?: string;
  username?: string;
  isVerified?: boolean;
  mfaSetupCompleted?: boolean;
  mfaEmailVerified?: boolean;
  mfaTotpEnabled?: boolean;
  mfaRsaEnabled?: boolean;
}

/**
 * Media item in post
 */
export interface MediaItem {
  mediaType: "IMAGE" | "VIDEO";
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  duration?: number; // For videos
}

/**
 * Reaction info (summary)
 */
export interface ReactionInfo {
  isReact: boolean;
  type?: "LIKE" | "LOVE" | "HAHA" | "WOW" | "SAD" | "ANGRY" | null;
}

/**
 * Top reactions summary
 */
export interface TopReaction {
  type: "LIKE" | "LOVE" | "HAHA" | "WOW" | "SAD" | "ANGRY";
  count: number;
}

/**
 * Main Post data (from API)
 */
export interface Post {
  _id: string;
  userId: PostAuthor;
  content: string;
  media: MediaItem[];
  privacy: "PUBLIC" | "FRIEND" | "PRIVATE";
  background?: string | null;
  sharedPostId?: string | Post | null;
  isAnonymous?: boolean;
  allowComments?: boolean;
  allowShares?: boolean;
  allowReactions?: boolean;
  type?: "POST" | "LIVESTREAM" | "SHARE";
  totalReacts: number;
  totalComments: number;
  totalShares: number;
  createdAt: string;
  updatedAt?: string;
  reactInfo: ReactionInfo;
  topReactions: TopReaction[];
  isEdited?: boolean;
}

/**
 * Post with local UI state (for feed)
 */
export interface PostWithUIState extends Post {
  isLoadingReaction?: boolean;
  isLoadingComment?: boolean;
}

/**
 * Request/Response types
 */
export interface GetNewsFeedRequest {
  page: number;
  limit: number;
}

export interface GetNewsFeedResponse {
  data: Post[];
  total: number;
  page: number;
  totalPages: number;
}

/**
 * Create Post DTO (request body)
 */
export interface CreatePostRequest {
  userId?: string;
  content?: string;
  media?: MediaItem[];
  privacy?: "PUBLIC" | "FRIEND" | "PRIVATE";
  background?: string | null;
  sharedPostId?: string | null;
  isAnonymous?: boolean;
  allowComments?: boolean;
  allowShares?: boolean;
  allowReactions?: boolean;
  type?: "POST" | "LIVESTREAM" | "SHARE";
}

/**
 * Create Post Response
 */
export interface CreatePostResponse extends Post {
  _id: string;
}

/**
 * Update Post DTO
 */
export interface UpdatePostRequest {
  content?: string;
  media?: MediaItem[];
  privacy?: "PUBLIC" | "FRIEND" | "PRIVATE";
}

/**
 * Post detail response (may include additional fields)
 */
export interface PostDetail extends Post {
  likedByMe?: boolean;
  savedByMe?: boolean;
}
