import axios from "@/config/axios";
import { AccountCardFriendType } from "@/types/account";
import { FriendType } from "@/types/account";
import { APIResponse } from "@/types/common";
import { RelationshipEnum } from "@/types/relationship";

export interface BlockedUser {
    _id: string;
    firstName: string;
    lastName: string;
    avatar?: string;
    username: string;
    blockedAt: string;
}

export interface RestrictedUser {
    _id: string;
    firstName: string;
    lastName: string;
    avatar?: string;
    username: string;
    restrictedAt: string;
}

class RelationshipService {
    async addFriend(userId: string, friendId: string): Promise<void> {
        await axios.post<void>("/relationship/add-friend", {
            userId,
            friendId,
        });
    }

    async getReceivedFriendRequests(params?: {
        sort?: string;
        search?: string;
    }): Promise<APIResponse<FriendType[]>> {
        const queryParams = new URLSearchParams();
        if (params?.sort) queryParams.append("sort", params.sort);
        if (params?.search) queryParams.append("search", params.search);
        const qs = queryParams.toString();
        const response = await axios.get<APIResponse<FriendType[]>>(
            `/relationship/received-requests${qs ? `?${qs}` : ""}`,
        );
        return response.data;
    }

    async getSentFriendRequests(params?: {
        sort?: string;
        search?: string;
    }): Promise<APIResponse<FriendType[]>> {
        const queryParams = new URLSearchParams();
        if (params?.sort) queryParams.append("sort", params.sort);
        if (params?.search) queryParams.append("search", params.search);
        const qs = queryParams.toString();
        const response = await axios.get<APIResponse<FriendType[]>>(
            `/relationship/sent-requests${qs ? `?${qs}` : ""}`,
        );
        return response.data;
    }

    // Get all friends
    async getFriends(params?: {
        sort?: string;
        search?: string;
    }): Promise<APIResponse<FriendType[]>> {
        const queryParams = new URLSearchParams();
        if (params?.sort) queryParams.append("sort", params.sort);
        if (params?.search) queryParams.append("search", params.search);
        const qs = queryParams.toString();
        const response = await axios.get<APIResponse<FriendType[]>>(
            `/relationship/friends${qs ? `?${qs}` : ""}`,
        );
        return response.data;
    }

    async getFriendSuggestions(params?: {
        search?: string;
        limit?: number;
    }): Promise<APIResponse<AccountCardFriendType[]>> {
        const queryParams = new URLSearchParams();
        if (params?.search) queryParams.append("search", params.search);
        if (params?.limit) queryParams.append("limit", String(params.limit));
        const qs = queryParams.toString();

        const response = await axios.get<APIResponse<any[]>>(
            `/relationship/suggestions${qs ? `?${qs}` : ""}`,
        );

        const rawSuggestions = response.data?.data || [];
        const mapped: AccountCardFriendType[] = rawSuggestions.map(
            (item: any) => {
                const name =
                    item.name ||
                    `${item.firstName || ""} ${item.lastName || ""}`.trim();
                return {
                    id: item.id || item._id,
                    name,
                    username: item.username,
                    mutualFriends:
                        item.mutualFriends ??
                        item.mutualFriendsCount ??
                        item.mutualFriendCount ??
                        0,
                    avatar: item.avatar,
                    time: item.time || "",
                };
            },
        );

        return {
            ...response.data,
            data: mapped,
        } as APIResponse<AccountCardFriendType[]>;
    }

    async updateStatusRelationship(
        userId: string,
        friendId: string,
        status: RelationshipEnum,
    ): Promise<void> {
        await axios.patch<void>("/relationship/update-status", {
            userId,
            friendId,
            status,
        });
    }

    async acceptFriendRequest(userId: string, friendId: string): Promise<void> {
        await axios.patch<void>("/relationship/accept-friend", {
            userId,
            friendId,
        });
    }

    // Get friends of a specific user by userId
    async getFriendsByUserId(
        userId: string,
    ): Promise<APIResponse<FriendType[]>> {
        const response = await axios.get<APIResponse<FriendType[]>>(
            `/relationship/friends/${userId}`,
        );
        return response.data;
    }

    // Check friendship status between logged in user and target user
    async checkFriendship(
        targetUserId: string,
    ): Promise<APIResponse<{ isFriend: boolean; status: string | null }>> {
        const response = await axios.get<
            APIResponse<{ isFriend: boolean; status: string | null }>
        >(`/relationship/check-friendship/${targetUserId}`);
        return response.data;
    }

    // ==================== BLOCKING ====================

    // Block a user
    async blockUser(targetUserId: string): Promise<{ message: string }> {
        const response = await axios.post<APIResponse<{ message: string }>>(
            `/relationship/block/${targetUserId}`,
        );
        return response.data.data;
    }

    // Unblock a user
    async unblockUser(targetUserId: string): Promise<{ message: string }> {
        const response = await axios.delete<APIResponse<{ message: string }>>(
            `/relationship/block/${targetUserId}`,
        );
        return response.data.data;
    }

    // Get blocked users list
    async getBlockedUsers(): Promise<BlockedUser[]> {
        const response = await axios.get<APIResponse<BlockedUser[]>>(
            "/relationship/blocked",
        );
        return response.data.data;
    }

    // Check if a user is blocked
    async isUserBlocked(targetUserId: string): Promise<boolean> {
        const response = await axios.get<APIResponse<boolean>>(
            `/relationship/is-blocked/${targetUserId}`,
        );
        return response.data.data;
    }

    // ==================== RESTRICT ====================

    // Restrict a user
    async restrictUser(targetUserId: string): Promise<{ message: string }> {
        const response = await axios.post<APIResponse<{ message: string }>>(
            `/relationship/restrict/${targetUserId}`,
        );
        return response.data.data;
    }

    // Unrestrict a user
    async unrestrictUser(targetUserId: string): Promise<{ message: string }> {
        const response = await axios.delete<APIResponse<{ message: string }>>(
            `/relationship/unrestrict/${targetUserId}`,
        );
        return response.data.data;
    }

    // Get restricted users list
    async getRestrictedUsers(): Promise<RestrictedUser[]> {
        const response = await axios.get<APIResponse<RestrictedUser[]>>(
            "/relationship/restricted",
        );
        return response.data.data;
    }
}

export const relationshipService = new RelationshipService();
