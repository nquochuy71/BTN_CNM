import { QUERY_KEYS } from "@/constants/query-keys";
import { relationshipService } from "@/services/relationship.service";
import { RelationshipEnum } from "@/types/relationship";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function useReceivedRequestFriends(
    userId: string,
    params?: { sort?: string; search?: string },
) {
    return useQuery({
        queryKey: [
            QUERY_KEYS.RECEIVED_REQUEST_FRIENDS,
            userId,
            params?.sort,
            params?.search,
        ],
        queryFn: () => relationshipService.getReceivedFriendRequests(params),
        enabled: !!userId,
    });
}

export function useSentRequestFriends(
    userId: string,
    params?: { sort?: string; search?: string },
) {
    return useQuery({
        queryKey: [
            QUERY_KEYS.SENT_REQUEST_FRIENDS,
            userId,
            params?.sort,
            params?.search,
        ],
        queryFn: () => relationshipService.getSentFriendRequests(params),
        enabled: !!userId,
    });
}

export function useDisplayListFriends(
    userId: string,
    params?: { sort?: string; search?: string },
) {
    return useQuery({
        queryKey: [QUERY_KEYS.FRIENDS, userId, params?.sort, params?.search],
        queryFn: () => relationshipService.getFriends(params),
        enabled: !!userId,
    });
}

export function useFriendSuggestions(
    userId: string,
    params?: { search?: string; limit?: number; refreshKey?: number },
) {
    return useQuery({
        queryKey: [
            QUERY_KEYS.FRIEND_SUGGESTIONS,
            userId,
            params?.search,
            params?.limit,
            params?.refreshKey,
        ],
        queryFn: () =>
            relationshipService.getFriendSuggestions({
                search: params?.search,
                limit: params?.limit,
            }),
        enabled: !!userId,
        staleTime: 0,
    });
}

export function useAddFriendMutation(userId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: { userId: string; friendId: string }) =>
            relationshipService.addFriend(data.userId, data.friendId),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.RECEIVED_REQUEST_FRIENDS, userId],
                }),
                queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.SENT_REQUEST_FRIENDS, userId],
                }),
            ]);
        },
    });
}

// Gồm các trạng thái như hủy kết bạn, từ chối, hủy việc gửi lời mời kết bạn
export function useUpdateStatusRelationshipMutation(userId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: {
            userId: string;
            friendId: string;
            status: RelationshipEnum;
        }) =>
            relationshipService.updateStatusRelationship(
                data.userId,
                data.friendId,
                data.status,
            ),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.RECEIVED_REQUEST_FRIENDS, userId],
                }),
                queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.ACCOUNTS_PAGINATED],
                    exact: false,
                }),
                queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.SENT_REQUEST_FRIENDS, userId],
                }),
            ]);
        },
    });
}

export function useAceeptFriendMutation(userId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: { userId: string; friendId: string }) =>
            relationshipService.acceptFriendRequest(data.userId, data.friendId),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.RECEIVED_REQUEST_FRIENDS, userId],
                }),
                queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.ACCOUNTS_PAGINATED],
                    exact: false,
                }),
                queryClient.invalidateQueries({
                    queryKey: [QUERY_KEYS.FRIENDS, userId],
                }),
            ]);
        },
    });
}
