import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HorizontalReactionPicker, type ReactionType } from '../../../../src/components/common/HorizontalReactionPicker';
import { callSocket, friendSocket, reactionSocket, socketCore } from '../../../../src/socket';
import { useAuthStore } from '../../../../src/store/useAuthStore';
import { appAlert } from '../../../../src/utils/appAlertAdapter';

const { width } = Dimensions.get('window');

const AVATAR_PLACEHOLDER_PATTERNS = [
  /ui-avatars\.com/i,
  /api\.dicebear\.com/i,
  /images\.unsplash\.com\/photo-1535713875002-d1d0cf377fde/i,
  /images\.unsplash\.com\/photo-1527980965255-d3b416303d12/i,
  /images\.unsplash\.com\/photo-1545996124-0501ebae84d0/i,
];

const resolveAvatarUrl = (value: unknown) => {
  if (typeof value !== 'string') {
    return '';
  }

  const normalized = value.trim();
  if (!normalized || normalized === 'null' || normalized === 'undefined') {
    return '';
  }

  const isPlaceholder = AVATAR_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(normalized));
  return isPlaceholder ? '' : normalized;
};

const getInitials = (fullName?: string) => {
  const tokens = (fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length >= 2) {
    return `${tokens[0][0]}${tokens[tokens.length - 1][0]}`.toUpperCase();
  }

  if (tokens.length === 1) {
    return tokens[0].slice(0, 2).toUpperCase();
  }

  return 'U';
};

// Helper function để map reaction type sang emoji
const getReactionEmoji = (type: string): string => {
  const emojiMap: Record<string, string> = {
    LIKE: '👍',
    LOVE: '❤️',
    HAHA: '😂',
    WOW: '😮',
    SAD: '😢',
    ANGRY: '😠',
  };
  return emojiMap[type] || '👍';
};

export default function UserProfileScreen() {
  const router = useRouter();
  const { userId, source, fromConversationId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();
  const { user: currentUser } = useAuthStore();

  const [profileUser, setProfileUser] = useState<any>(null);
  const [postCount, setPostCount] = useState(0);
  const [mediaCount, setMediaCount] = useState(0);
  const [posts, setPosts] = useState<any[]>([]); // State để lưu danh sách posts
  const [loading, setLoading] = useState(true);
  const { initialStatus, initialName, initialAvatar } = useLocalSearchParams();
  const [relationStatus, setRelationStatus] = useState<'NONE' | 'FRIEND' | 'SENT' | 'RECEIVED' | 'LOADING' | 'BLOCKED_BY_ME' | 'BLOCKED_BY_OTHER'>((initialStatus as any) || 'LOADING');

  // Reaction picker state
  const [reactionPickerVisible, setReactionPickerVisible] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [longPressTimer, setLongPressTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const [pickerPosition, setPickerPosition] = useState({ x: 0, y: 0 });
  const reactionButtonLayout = useRef<any>({});
  const reactionButtonRef = useRef<TouchableOpacity>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [isCalling, setIsCalling] = useState(false);
  const [isAvatarLoadFailed, setIsAvatarLoadFailed] = useState(false);

  const normalizedSource = Array.isArray(source) ? source[0] : source;
  const normalizedConversationId = Array.isArray(fromConversationId)
    ? fromConversationId[0]
    : fromConversationId;

  const handleBackNavigation = () => {
    if (normalizedSource === 'member-list' && normalizedConversationId) {
      router.replace(`/(tabs)/messages/${normalizedConversationId}/member-list` as any);
      return;
    }

    router.back();
  };

  const handleStartAudioCall = useCallback(async () => {
    if (isSelf) {
      appAlert('Không thể gọi', 'Bạn không thể gọi cho chính mình.');
      return;
    }

    if (isCalling) {
      return;
    }

    const rawTargetId =
      String(profileUser?._id || '').trim() ||
      String(Array.isArray(userId) ? userId[0] : userId || '').trim();
    const targetUserId = String(rawTargetId || '').trim();

    if (!targetUserId || targetUserId === String(currentUser?._id || '')) {
      appAlert('Không thể gọi', 'Không tìm thấy người nhận cuộc gọi.');
      return;
    }

    try {
      setIsCalling(true);

      if (!callSocket.isConnected()) {
        const token = await SecureStore.getItemAsync('access_token');
        if (!token || !currentUser?._id) {
          appAlert('Không thể gọi', 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
          return;
        }

        callSocket.connect(currentUser._id, token);

        // Wait a short moment for websocket handshake to complete.
        for (let attempt = 0; attempt < 10 && !callSocket.isConnected(); attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 150));
        }

        if (!callSocket.isConnected()) {
          appAlert('Không thể gọi', 'Kết nối cuộc gọi chưa sẵn sàng, vui lòng thử lại sau vài giây.');
          return;
        }
      }

      const { conversationService } = require('../../../../src/services/conversationService');
      const conversationResponse = await conversationService.getOrCreateAloneConversation(targetUserId);
      const conversationData = conversationResponse?.data ? conversationResponse.data : conversationResponse;
      const conversationId = String(conversationData?._id || '').trim();

      if (!conversationId) {
        appAlert('Không thể gọi', 'Không thể tạo cuộc trò chuyện với người dùng này.');
        return;
      }

      const fallbackName = typeof initialName === 'string' ? initialName : 'Người dùng';
      const displayName =
        (`${profileUser?.lastName || ''} ${profileUser?.firstName || ''}`.trim() ||
          profileUser?.fullname ||
          profileUser?.username ||
          fallbackName ||
          'Người dùng');

      const query =
        `conversationId=${encodeURIComponent(conversationId)}` +
        `&peerUserId=${encodeURIComponent(targetUserId)}` +
        `&role=caller` +
        `&callType=audio` +
        `&displayName=${encodeURIComponent(displayName)}`;

      router.push(`/(tabs)/video-call/${conversationId}?${query}` as any);
    } catch (error: any) {
      const backendMessage =
        error?.response?.data?.message ||
        error?.response?.message ||
        error?.message;

      appAlert('Không thể gọi', backendMessage || 'Không thể bắt đầu cuộc gọi. Vui lòng thử lại.');
    } finally {
      setIsCalling(false);
    }
  }, [currentUser?._id, initialName, isCalling, isSelf, profileUser, router, userId]);

  // Consider it a self profile view if userId matches currentUser
  const isSelf = userId === currentUser?._id || userId === 'me';

  // Tách logic fetch quan hệ ra để reuse
  const fetchRelationStatus = useCallback(async () => {
    if (isSelf || !currentUser || !userId) return;
    try {
      const targetId = userId === 'me' ? currentUser?._id : (userId as string);
      const relationshipMod = await import('../../../../src/services/relationshipService');
      const relService = relationshipMod.relationshipService;
      const [friends, sent, received] = await Promise.all([
        relService.getFriends(),
        relService.getSentRequests(),
        relService.getReceivedRequests(),
      ]);

      const tid = String(targetId);
      const isFriend = Array.isArray(friends) && friends.some((f: any) => String(f._id) === tid);
      const isSent = Array.isArray(sent) && sent.some((f: any) => String(f._id) === tid);
      const isReceived = Array.isArray(received) && received.some((f: any) => String(f._id) === tid);

      if (isFriend) setRelationStatus('FRIEND');
      else if (isSent) setRelationStatus('SENT');
      else if (isReceived) setRelationStatus('RECEIVED');
      else setRelationStatus('NONE');
    } catch (error) {
      console.error("Error fetching relation status:", error);
    }
  }, [userId, currentUser, isSelf]);

  // Refresh trạng thái mỗi khi màn hình được focus (quan trọng khi quay lại từ Settings)
  useFocusEffect(
    useCallback(() => {
      fetchRelationStatus();
    }, [fetchRelationStatus])
  );

  // Listen to socket events for real-time relationship updates only
  // This updates relation status WITHOUT refetching all posts
  useEffect(() => {
    if (!currentUser || !userId || isSelf) return;

    const handleFriendsUpdate = () => {
      console.log('[Profile] Friends list updated via socket - refreshing relation status');
      fetchRelationStatus();
    };
    const handleSentUpdate = () => {
      console.log('[Profile] Sent requests updated via socket - refreshing relation status');
      fetchRelationStatus();
    };
    const handleReceivedUpdate = () => {
      console.log('[Profile] Received requests updated via socket - refreshing relation status');
      fetchRelationStatus();
    };

    friendSocket.onFriendsListUpdate(handleFriendsUpdate);
    friendSocket.onSentListUpdate(handleSentUpdate);
    friendSocket.onReceivedListUpdate(handleReceivedUpdate);

    return () => {
      friendSocket.offFriendsListUpdate(handleFriendsUpdate);
      friendSocket.offSentListUpdate(handleSentUpdate);
      friendSocket.offReceivedListUpdate(handleReceivedUpdate);
    };
  }, [userId, currentUser, fetchRelationStatus, isSelf]);

  // Initial load - ONLY call once on mount, not on screen focus
  // This prevents resetting cached reaction state
  useEffect(() => {
    console.log('[Profile] Component mounted - fetching initial profile data');
    fetchProfileData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]); // Re-fetch only when userId changes, NOT on screen focus

  // Fetch profile data
  const fetchProfileData = useCallback(async () => {
    try {
      setLoading(true);
      const targetId = userId === 'me' ? currentUser?._id : (userId as string);
      if (!targetId) return;

      // Fetch User Info
      const userMod = await import('../../../../src/services/userService');
      const userRes = await userMod.userService.getById(targetId);
      setProfileUser(userRes);

      // Fetch friendIds to pass to backend (for privacy filtering + reaction fetching)
      let friendIds: string[] = [];
      try {
        const relMod = await import('../../../../src/services/relationshipService');
        const friendsList = await relMod.relationshipService.getFriends();
        friendIds = (friendsList || []).map((f: any) => f._id || f);
        console.log('[Profile] Fetched friendIds:', friendIds);
      } catch (error) {
        console.warn('[Profile] Failed to fetch friendIds:', error);
        // Continue without friendIds
      }

      // Fetch Posts to get counts - PASS friendIds to backend!
      const axiosModule = await import('../../../../src/api/axiosClient');
      const axiosClient = axiosModule.default;
      const postRes = await axiosClient.get(`/post/user/${targetId}`, {
        params: {
          limit: 100,
          friendIds: friendIds.join(',')  // ✅ Pass friendIds!
        }
      });

      // Debug log
      console.log('[Profile] Post API Response:', postRes);

      // Backend returns: { statusCode, message, data: { data: [...], total, page, totalPages } }
      // After axios interceptor: response.data contains the above
      let postsArray = [];
      let totalPosts = 0;

      // Handle response structure - response.data = { statusCode, message, data: { data: [...], total, ... } }
      if (postRes.data?.data?.data && Array.isArray(postRes.data.data.data)) {
        postsArray = postRes.data.data.data;
        totalPosts = postRes.data.data.total || postsArray.length;
      } else if (postRes.data?.data && Array.isArray(postRes.data.data)) {
        // Fallback nếu response không wrap trong statusCode/message
        postsArray = postRes.data.data;
        totalPosts = postRes.data.total || postsArray.length;
      }

      // Debug each post's reactInfo
      console.log('[Profile] Posts loaded with reactInfo:');
      postsArray.forEach((p: any) => {
        console.log(`  Post ${p._id}: reactInfo=`, p.reactInfo, 'totalReacts=', p.totalReacts);
      });

      let mCount = 0;
      postsArray.forEach((p: any) => {
        if (p.media && p.media.length) mCount += p.media.length;
      });

      setPostCount(totalPosts);
      setMediaCount(mCount);
      setPosts(postsArray); // Lưu posts vào state

      // Fetch initial relation
      await fetchRelationStatus();
    } catch (error) {
      console.error("Error fetching profile data:", error);
    } finally {
      setLoading(false);
    }
  }, [userId, currentUser, fetchRelationStatus]);

  // Connect socket once (for real-time updates on profile screen)
  useEffect(() => {
    if (!currentUser) return;
    const connectSocket = async () => {
      const token = await SecureStore.getItemAsync('access_token');
      if (token) {
        socketCore.connect(currentUser._id || '', token);
        // Also connect reaction socket
        reactionSocket.connect(currentUser._id, token);
        callSocket.connect(currentUser._id, token);
        console.log('[Profile] ✅ Both sockets connected');
      }
    };
    connectSocket();
  }, [currentUser]);

  // Connect reaction socket for real-time like/reaction updates
  useEffect(() => {
    if (!currentUser) return;
    const connectReactionSocket = async () => {
      const token = await SecureStore.getItemAsync('access_token');
      console.log('[Profile] Connecting reaction socket');
      reactionSocket.connect(currentUser._id || '', token || '');
    };
    connectReactionSocket();

    return () => {
      console.log('[Profile] Component unmounting, keeping socket alive for other screens');
      // Don't disconnect - socket might be used by other screens
    };
  }, [currentUser]);

  // Listen to socket events for real-time relationship updates
  useEffect(() => {
    if (!currentUser || !userId) return;

    const handleFriendsUpdate = () => fetchRelationStatus();
    const handleSentUpdate = () => fetchRelationStatus();
    const handleReceivedUpdate = () => fetchRelationStatus();

    friendSocket.onFriendsListUpdate(handleFriendsUpdate);
    friendSocket.onSentListUpdate(handleSentUpdate);
    friendSocket.onReceivedListUpdate(handleReceivedUpdate);

    return () => {
      friendSocket.offFriendsListUpdate(handleFriendsUpdate);
      friendSocket.offSentListUpdate(handleSentUpdate);
      friendSocket.offReceivedListUpdate(handleReceivedUpdate);
    };
  }, [currentUser, userId, fetchRelationStatus]);


  useEffect(() => {
    if (!posts || posts.length === 0 || !currentUser) return;

    console.log('[Profile] 📋 Subscribing to reaction updates for', posts.length, 'posts');

    // Subscribe to each post (only first time posts load)
    const subscribedPostIds: string[] = [];
    posts.forEach((post) => {
      if (post._id) {
        console.log('[Profile]   -> Subscribe to post:', post._id);
        reactionSocket.subscribeToFactor(post._id, 'POST');
        subscribedPostIds.push(post._id);
      }
    });

    console.log('[Profile] ✅ Subscribed to all posts. Total:', subscribedPostIds.length);

    // Cleanup: unsubscribe when component unmounts or post list changes
    return () => {
      console.log('[Profile] 🧹 Unsubscribing from', subscribedPostIds.length, 'posts');
      subscribedPostIds.forEach((postId) => {
        reactionSocket.unsubscribeFromFactor(postId, 'POST');
      });
    };
  }, [posts, currentUser]); // Only re-subscribe if posts actually change

  // Setup persistent global reaction listener (independent from posts array)
  useEffect(() => {
    if (!currentUser) return;

    console.log('[Profile] Setting up global reaction listener');

    // Small delay to ensure socket is connected
    const timeout = setTimeout(() => {
      const handleReactionUpdate = (data: any) => {
        console.log('[Profile] 🔥 REACTION EVENT RECEIVED:', {
          factorId: data.factorId,
          typeFactor: data.typeFactor,
          action: data.action,
          type: data.type,
          totalReacts: data.totalReacts,
          topReactions: data.topReactions,
        });

        // Update posts state with new reaction info from ANY post
        setPosts(prevPosts => {
          const foundPost = prevPosts.find(p => p._id === data.factorId);
          if (!foundPost) {
            console.log('[Profile] Post not found in state, ignoring:', data.factorId);
            return prevPosts;
          }

          return prevPosts.map(post => {
            if (post._id === data.factorId && data.typeFactor === 'POST') {
              console.log('[Profile] ✅ Updating post:', post._id, 'with reaction data');

              // IMPORTANT: Always use totalReacts from server
              const newTotalReacts = data.totalReacts !== undefined
                ? data.totalReacts
                : post.totalReacts || 0;

              // FIX: Compute reactInfo based on action from server
              // Backend sends action: 'added' | 'updated' | 'removed'
              // and userId of who reacted
              let newReactInfo = { ...post.reactInfo };

              // If this event is from current user
              if (data.userId === currentUser?._id) {
                if (data.action === 'added') {
                  newReactInfo = { isReact: true, type: data.type };
                } else if (data.action === 'updated') {
                  newReactInfo = { isReact: true, type: data.type };
                } else if (data.action === 'removed') {
                  newReactInfo = { isReact: false, type: null };
                }
              }

              console.log('[Profile] Post update:', {
                oldTotal: post.totalReacts,
                newTotal: newTotalReacts,
                oldReactions: post.topReactions,
                newReactions: data.topReactions,
                oldReactInfo: post.reactInfo,
                newReactInfo,
                action: data.action,
                userId: data.userId,
              });

              return {
                ...post,
                topReactions: data.topReactions || post.topReactions || [],
                totalReacts: newTotalReacts,
                reactInfo: newReactInfo,
              };
            }
            return post;
          });
        });
      };

      // Listen to reaction updates from ANY source
      console.log('[Profile] Registering onReactionUpdated listener');
      reactionSocket.onReactionUpdated(handleReactionUpdate);

      // Cleanup listener ONLY on unmount, NOT on posts change!
      return () => {
        console.log('[Profile] Removing reaction listener');
        reactionSocket.offReactionUpdated(handleReactionUpdate);
      };
    }, 500); // Wait 500ms for socket to connect

    return () => clearTimeout(timeout);
  }, [currentUser]); // Only depends on currentUser, NOT posts!

  // Periodic heartbeat to log socket status (for debugging)
  useEffect(() => {
    const heartbeatInterval = setInterval(() => {
      const socketConnected = (socketCore as any)?.socket?.connected;
      const subscriptionCount = posts.length;

      console.log('[Profile] 💓 HEARTBEAT - Socket status:', {
        socketConnected,
        subscribedPosts: subscriptionCount,
        timestamp: new Date().toISOString(),
      });
    }, 5000); // Every 5 seconds

    return () => clearInterval(heartbeatInterval);
  }, [posts]);

  // Gửi lời mời kết bạn hoặc thu hồi lời mời (qua Socket – real-time)
  const handleFriendAction = () => {
    if (actionLoading || isSelf || !profileUser || !currentUser) return;
    const targetId = String(profileUser._id);
    const myId = String(currentUser._id);

    if (relationStatus === 'NONE') {
      // Gửi lời mời kết bạn qua socket
      setRelationStatus('SENT'); // Optimistic UI
      friendSocket.emitSendRequest(myId, targetId);
    } else if (relationStatus === 'SENT') {
      // Thu hồi lời mời đã gửi
      setRelationStatus('NONE'); // Optimistic UI
      friendSocket.emitCancelRequest(myId, targetId);
    }
    // RECEIVED được xử lý bởi handleAccept / handleDecline riêng
  };

  // Chấp nhận lời mời kết bạn (khi status === RECEIVED)
  const handleAcceptRequest = () => {
    if (!currentUser || !profileUser) return;
    // userId là người ĐANG ĐĂNG NHẬP (người nhận), friendId là người gửi lời mời
    setRelationStatus('FRIEND'); // Optimistic UI
    friendSocket.emitAcceptFriend(String(currentUser._id), String(profileUser._id));
  };

  // Từ chối lời mời kết bạn (khi status === RECEIVED)
  const handleDeclineRequest = () => {
    if (!currentUser || !profileUser) return;
    setRelationStatus('NONE'); // Optimistic UI
    friendSocket.emitDeclineFriend(String(currentUser._id), String(profileUser._id));
  };

  const handleStartDirectMessage = useCallback(async () => {
    if (isSelf || startingChat) return;

    const targetId = String(profileUser?._id || userId || '');
    const myId = String(currentUser?._id || '');
    if (!targetId || targetId === 'me' || (myId && targetId === myId)) {
      return;
    }

    try {
      setStartingChat(true);
      const response = await conversationService.getOrCreateAloneConversation(targetId);
      const conversationId = response?._id || response?.data?._id;

      if (!conversationId) {
        throw new Error('Không thể tạo cuộc trò chuyện mới.');
      }

      router.push({
        pathname: '/(tabs)/messages/[conversationId]',
        params: { conversationId: String(conversationId) },
      } as any);
    } catch (error: any) {
      appAlert(
        'Không thể nhắn tin',
        error?.response?.data?.message || error?.message || 'Vui lòng thử lại sau.'
      );
    } finally {
      setStartingChat(false);
    }
  }, [currentUser?._id, isSelf, profileUser?._id, router, startingChat, userId]);

  // Handle reaction toggle for posts (using Socket.io for real-time)
  const handleToggleReaction = (postId: string, reactionType: ReactionType) => {
    if (!currentUser) return;

    console.log('[Profile] 👆 REACTION TOGGLE INITIATED:', {
      postId,
      reactionType,
      userId: currentUser._id,
      timestamp: new Date().toISOString(),
    });

    // UPDATE local state optimistically FIRST
    setPosts(prevPosts =>
      prevPosts.map(post => {
        if (post._id === postId) {
          const hasCurrentReaction = post.reactInfo?.isReact && post.reactInfo?.type === reactionType;

          if (hasCurrentReaction) {
            // User is toggling OFF
            console.log('[Profile] ❌ Toggling OFF reaction from type:', post.reactInfo?.type);
            return {
              ...post,
              reactInfo: { isReact: false, type: null },
              totalReacts: Math.max(0, (post.totalReacts || 1) - 1),
            };
          } else {
            // User is toggling ON
            console.log('[Profile] ✅ Toggling ON reaction:', reactionType);
            const reactCountDelta = post.reactInfo?.isReact ? 0 : 1; // +1 only if was not reacting
            return {
              ...post,
              reactInfo: { isReact: true, type: reactionType },
              totalReacts: (post.totalReacts || 0) + reactCountDelta,
            };
          }
        }
        return post;
      })
    );

    // THEN emit via Socket for real-time broadcast to all users
    console.log('[Profile] 📤 Emitting reaction:toggle via Socket:', { postId, reactionType });
    reactionSocket.emitToggleReaction(postId, 'POST', reactionType);

    setReactionPickerVisible(false);
    setSelectedPostId(null);
  };

  // Handle long press for reaction button - show horizontal picker
  const handleReactionButtonPressIn = (postId: string, event: any) => {
    console.log('[Profile] 👆 Reaction button press in');

    const timer = setTimeout(() => {
      console.log('[Profile] 👊 Long press detected - opening picker');

      // Simple positioning - show picker in center-bottom area
      setPickerPosition({
        x: width / 2 - 150, // Center horizontally (picker is ~300px wide)
        y: 300, // Below the fold
      });

      setSelectedPostId(postId);
      setReactionPickerVisible(true);
      setLongPressTimer(null);
    }, 400); // 400ms long press

    setLongPressTimer(timer);
  };

  // Handle release of reaction button
  const handleReactionButtonPressOut = (postId: string, post: any) => {
    console.log('[Profile] 🖐️ Reaction button press out');

    if (longPressTimer !== null) {
      // Quick tap - toggle LIKE
      clearTimeout(longPressTimer);
      setLongPressTimer(null);

      console.log('[Profile] 👆 Quick tap detected - toggling LIKE');
      // Always send LIKE toggle
      handleToggleReaction(postId, 'LIKE');
    } else {
      console.log('[Profile] Long press already firing, picker opening...');
    }
  };

  // Choose correct name depending on context
  // Ưu tiên: profileUser load từ API -> initialName từ RouteParams -> Mặc định
  const displayName = profileUser
    ? (`${profileUser.lastName || ''} ${profileUser.firstName || ''}`.trim() || profileUser.username)
    : (initialName as string || (isSelf ? (currentUser?.fullname || 'Tôi') : (loading ? '...' : 'Người dùng')));

  // Choose correct avatar depending on context
  const profileAvatar = resolveAvatarUrl(profileUser?.avatar);
  const initialRouteAvatar = resolveAvatarUrl(initialAvatar as string);
  const currentUserAvatar = resolveAvatarUrl((currentUser as any)?.avatar);
  const displayAvatar = profileAvatar || initialRouteAvatar || (isSelf ? currentUserAvatar : '');
  const hasDisplayAvatar = !!displayAvatar;
  const initialsName = profileUser
    ? (`${profileUser.lastName || ''} ${profileUser.firstName || ''}`.trim() || profileUser.fullname || '')
    : (isSelf
      ? (`${(currentUser as any)?.lastName || ''} ${(currentUser as any)?.firstName || ''}`.trim() || (currentUser as any)?.fullname || '')
      : '');
  const avatarInitials = getInitials(initialsName);

  const displayCover = profileUser?.background
    || 'https://images.unsplash.com/photo-1495462310493-b6fef2ff216f?w=600&h=400&fit=crop';

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#f0f2f5' }]}>

      {/* 1. Transparent Header Overlay */}
      <View style={[styles.headerOverlay, { paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 10 : 0) }]}>
        <TouchableOpacity style={styles.headerIcon} onPress={handleBackNavigation}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={styles.headerRightIcons}>
          <TouchableOpacity
            style={styles.headerIcon}
            onPress={() => { void handleStartAudioCall(); }}
            disabled={isSelf || isCalling}
          >
            <Ionicons
              name="call-outline"
              size={22}
              color={isSelf || isCalling ? 'rgba(255,255,255,0.45)' : '#fff'}
            />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerIcon}>
            <Ionicons name="person-add-outline" size={22} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerIcon} onPress={() => !isSelf && router.push({ pathname: '/(tabs)/user/[userId]/settings', params: { userId: userId as string } })}>
            <Ionicons name="ellipsis-horizontal" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        {/* 2. Cover Photo Section */}
        <View style={styles.coverPhotoContainer}>
          <Image
            source={{ uri: displayCover }}
            style={styles.coverPhoto}
          />
        </View>

        {/* 3. Avatar and Basic Info */}
        <View style={[styles.userInfoSection, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          <View style={styles.avatarContainer}>
            {hasDisplayAvatar && !isAvatarLoadFailed ? (
              <Image
                source={{ uri: displayAvatar }}
                style={[styles.avatar, { borderColor: isDark ? '#1a1a1a' : '#fff' }]}
                resizeMode="cover"
                onError={() => setIsAvatarLoadFailed(true)}
              />
            ) : (
              <View
                style={[
                  styles.avatar,
                  styles.avatarFallback,
                  { borderColor: isDark ? '#1a1a1a' : '#fff' },
                ]}
              >
                <Text style={styles.avatarFallbackText}>{avatarInitials}</Text>
              </View>
            )}
          </View>

          <View style={styles.nameContainer}>
            <Text style={[styles.profileName, { color: isDark ? '#fff' : '#000' }]}>{displayName}</Text>
            {isSelf && (
              <TouchableOpacity style={styles.editNameIcon}>
                <Ionicons name="pencil-outline" size={16} color={isDark ? '#aaa' : '#666'} />
              </TouchableOpacity>
            )}
          </View>
          {profileUser?.bio && (
            <Text style={[styles.profileStatus, { color: isDark ? '#aaa' : '#777' }]}>{profileUser.bio}</Text>
          )}
        </View>

        {/* 4. Stats & Actions Block */}
        <View style={[styles.statsAndActionsBlock, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: '#0084ff' }]}>{postCount}</Text>
              <Text style={[styles.statLabel, { color: isDark ? '#999' : '#666' }]}>Bài viết</Text>
            </View>
            <TouchableOpacity style={styles.statItem}>
              <Ionicons name="image" size={24} color="#0084ff" style={{ marginBottom: 4 }} />
              <Text style={[styles.statLabel, { color: isDark ? '#999' : '#666' }]}>Ảnh {mediaCount > 0 ? mediaCount : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.statItem}>
              <Ionicons name="videocam" size={24} color="#00d26a" style={{ marginBottom: 4 }} />
              <Text style={[styles.statLabel, { color: isDark ? '#999' : '#666' }]}>Video</Text>
            </TouchableOpacity>
          </View>

          {!isSelf && (
            <View>
              {relationStatus === 'LOADING' ? (
                // Skeleton Screen khi đang tải dữ liệu quan hệ
                <View style={styles.actionButtonsRow}>
                  <View style={[styles.skeletonBtn, { backgroundColor: isDark ? '#333' : '#e4e6eb' }]} />
                  <View style={[styles.skeletonBtn, { backgroundColor: isDark ? '#333' : '#e4e6eb' }]} />
                </View>
              ) : relationStatus !== 'FRIEND' ? (
                <View>
                  {/* Khi nhận được lời mời: hiện 2 nút Chấp nhận + Từ chối */}
                  {relationStatus === 'RECEIVED' ? (
                    <View style={styles.actionButtonsRow}>
                      <TouchableOpacity
                        style={[styles.primaryBtn]}
                        onPress={handleAcceptRequest}
                      >
                        <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                        <Text style={styles.primaryBtnText}>Chấp nhận</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, { backgroundColor: isDark ? '#333' : '#e4e6eb' }]}
                        onPress={handleDeclineRequest}
                      >
                        <Ionicons name="close-circle-outline" size={18} color={isDark ? '#fff' : '#000'} />
                        <Text style={[styles.secondaryBtnText, { color: isDark ? '#fff' : '#000' }]}>Từ chối</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    /* Khi chưa kết bạn (NONE) hoặc đã gửi lời mời (SENT) */
                    <View style={styles.actionButtonsRow}>
                      <TouchableOpacity
                        style={[
                          styles.primaryBtn,
                          relationStatus === 'SENT' && { backgroundColor: isDark ? '#333' : '#e4e6eb' },
                        ]}
                        onPress={handleFriendAction}
                      >
                        {relationStatus === 'NONE' && <Ionicons name="person-add" size={18} color="#fff" />}
                        {relationStatus === 'SENT' && <Ionicons name="close-circle-outline" size={18} color={isDark ? '#fff' : '#000'} />}
                        <Text style={[
                          styles.primaryBtnText,
                          relationStatus === 'SENT' && { color: isDark ? '#fff' : '#000' },
                        ]}>
                          {relationStatus === 'NONE' ? 'Kết bạn' : 'Thu hồi lời mời'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.secondaryBtn, { backgroundColor: isDark ? '#333' : '#e4e6eb' }]}>
                        <Ionicons name="chatbubble-outline" size={18} color={isDark ? '#fff' : '#000'} />
                        <Text style={[styles.secondaryBtnText, { color: isDark ? '#fff' : '#000' }]}>Tin nhắn</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ) : null}
            </View>
          )}

          {isSelf && (
            <View style={styles.actionButtonsRow}>
              <TouchableOpacity style={styles.primaryBtn}>
                <Ionicons name="pencil" size={18} color="#fff" />
                <Text style={styles.primaryBtnText}>Chỉnh sửa trang</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Timeline Post Feed */}
        <View style={styles.timelineSection}>
          {posts && posts.length > 0 ? (
            posts.map((post) => (
              <View key={post._id} style={styles.timelineNode}>
                {/* Vertical line and date */}
                <View style={styles.timelineTimelineColumn}>
                  <View style={styles.timelineCircle} />
                  <View style={styles.timelineLine} />
                </View>

                <View style={styles.timelineContentColumn}>
                  <View style={[styles.dateBadge, { backgroundColor: isDark ? '#333' : '#e4e6eb' }]}>
                    <Text style={[styles.dateText, { color: isDark ? '#fff' : '#000' }]}>
                      {post.createdAt ? new Date(post.createdAt).toLocaleDateString('vi-VN') : 'Không xác định'}
                    </Text>
                  </View>

                  {/* Post Card */}
                  <View style={[styles.postCard, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
                    <Text style={[styles.postContentStyled, { color: '#0052cc' }]}>{post.content || 'Không có nội dung'}</Text>

                    {post.media && post.media.length > 0 && (
                      <Image
                        source={{ uri: post.media[0].url }}
                        style={styles.postImage}
                        onError={() => console.log('Failed to load image for post:', post._id)}
                      />
                    )}

                    {/* Reactions */}
                    <View style={styles.reactionRow}>
                      <View style={styles.likeCounterWrapper}>
                        {post.topReactions && post.topReactions.length > 0 ? (
                          <>
                            {/* Top 3 reaction icons sorted by count with overlapping style */}
                            <View style={{ flexDirection: 'row', gap: 0, alignItems: 'center' }}>
                              {post.topReactions
                                .sort((a: any, b: any) => (b.count || 0) - (a.count || 0)) // Sort desc by count
                                .slice(0, 3) // Take top 3
                                .map((reaction: any, idx: number) => (
                                  <Text
                                    key={idx}
                                    style={{
                                      fontSize: 14,
                                      marginRight: idx < 2 ? -6 : 0, // Overlap effect
                                      zIndex: 3 - idx, // Layer effect
                                    }}
                                  >
                                    {getReactionEmoji(reaction.type)}
                                  </Text>
                                ))}
                            </View>
                            <Text style={[styles.reactionText, { color: isDark ? '#aaa' : '#666', marginLeft: 8 }]}>
                              {post.totalReacts || 0} lượt
                            </Text>
                          </>
                        ) : (
                          <Text style={[styles.reactionText, { color: isDark ? '#aaa' : '#666' }]}>Chưa có lượt thích</Text>
                        )}
                      </View>
                    </View>

                    <View style={[styles.postActionRow, { borderTopColor: isDark ? '#333' : '#f0f0f0' }]}>
                      <TouchableOpacity
                        ref={reactionButtonRef}
                        style={[styles.postActionBtn, { borderColor: isDark ? '#444' : '#e5e5e5' }]}
                        onPressIn={(e) => handleReactionButtonPressIn(post._id, e)}
                        onPressOut={() => handleReactionButtonPressOut(post._id, post)}
                        activeOpacity={0.7}
                      >
                        {/* Always show heart icon, but emoji if reacted */}
                        {post.reactInfo?.isReact ? (
                          <>
                            <Text style={{ fontSize: 16, marginRight: 4 }}>
                              {getReactionEmoji(post.reactInfo.type)}
                            </Text>
                            <Text style={[styles.postActionText, { color: '#0084ff', fontWeight: '600' }]}>
                              {post.reactInfo.type}
                            </Text>
                          </>
                        ) : (
                          <>
                            <Ionicons name="heart-outline" size={18} color={isDark ? '#ccc' : '#666'} />
                            <Text style={[styles.postActionText, { color: isDark ? '#ccc' : '#666' }]}>Thích</Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.postActionBtn, { borderColor: isDark ? '#444' : '#e5e5e5', marginLeft: 10, width: 44, justifyContent: 'center' }]}>
                        <Ionicons name="chatbubble-outline" size={18} color={isDark ? '#ccc' : '#666'} />
                      </TouchableOpacity>
                      <View style={{ flex: 1 }} />
                      <TouchableOpacity>
                        <Ionicons name="ellipsis-horizontal" size={20} color={isDark ? '#999' : '#aaa'} />
                      </TouchableOpacity>
                    </View>

                  </View>
                </View>
              </View>
            ))
          ) : (
            <View style={{ alignItems: 'center', paddingVertical: 40 }}>
              <Ionicons name="document-outline" size={48} color={isDark ? '#666' : '#ccc'} />
              <Text style={[{ fontSize: 16, marginTop: 12, color: isDark ? '#999' : '#666' }]}>Chưa có bài viết</Text>
            </View>
          )}
        </View>

        {/* Adding some padding at the bottom of scrollview */}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Floating Message Button - visible for all non-self users */}
      {(!isSelf && relationStatus !== 'LOADING') && (
        <TouchableOpacity
          style={styles.floatingMessageBtn}
          onPress={() => {
            void handleStartDirectMessage();
          }}
          disabled={startingChat}
          activeOpacity={0.85}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={20} color="#0084ff" />
          <Text style={styles.floatingMessageText}>{startingChat ? 'Đang mở chat...' : 'Nhắn tin'}</Text>
        </TouchableOpacity>
      )}

      {/* Horizontal Reaction Picker */}
      {reactionPickerVisible && selectedPostId && (
        <TouchableOpacity
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          activeOpacity={1}
          onPress={() => {
            setReactionPickerVisible(false);
            setSelectedPostId(null);
          }}
        >
          <HorizontalReactionPicker
            visible={reactionPickerVisible}
            position={pickerPosition}
            onSelectReaction={(type) => {
              handleToggleReaction(selectedPostId, type);
              setReactionPickerVisible(false);
              setSelectedPostId(null);
            }}
            userReactionType={selectedPostId ? posts.find(p => p._id === selectedPostId)?.reactInfo?.type : null}
          />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  headerIcon: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerRightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  content: {
    flexGrow: 1,
  },
  coverPhotoContainer: {
    width: '100%',
    height: 250,
  },
  coverPhoto: {
    width: '100%',
    height: '100%',
  },
  userInfoSection: {
    alignItems: 'center',
    paddingBottom: 16,
    marginBottom: 8,
    zIndex: 10,
  },
  avatarContainer: {
    marginTop: -60,
    alignItems: 'center',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    overflow: 'hidden',
    backgroundColor: '#fff',
  },
  avatarFallback: {
    backgroundColor: '#0084ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  nameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 4,
  },
  profileName: {
    fontSize: 24,
    fontWeight: '700',
  },
  editNameIcon: {
    padding: 2,
    marginLeft: 4,
  },
  profileStatus: {
    fontSize: 14,
    marginTop: 2,
    marginBottom: 16,
  },
  mediaFilterRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  mediaFilterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e5e5', // Border shown in img2
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
    gap: 8,
  },
  mediaFilterText: {
    fontSize: 14,
    fontWeight: '500',
  },
  statsAndActionsBlock: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 16,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0084ff', // Facebook/Zalo blue
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 13,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    height: 40, // Cố định chiều cao để tránh nhảy UI
  },
  skeletonBtn: {
    flex: 1,
    height: '100%',
    borderRadius: 6,
    opacity: 0.6,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: '#0084ff',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 6,
    gap: 6,
  },
  primaryBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 6,
    gap: 6,
  },
  secondaryBtnText: {
    fontWeight: '600',
    fontSize: 14,
  },
  timelineSection: {
    paddingHorizontal: 16,
  },
  timelineNode: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  timelineTimelineColumn: {
    width: 20,
    alignItems: 'center',
    marginRight: 10,
  },
  timelineCircle: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#e4e6eb',
    backgroundColor: 'transparent',
    marginTop: 6,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#e4e6eb',
    marginTop: 4,
  },
  timelineContentColumn: {
    flex: 1,
  },
  dateBadge: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 4,
    marginBottom: 12,
  },
  dateText: {
    fontSize: 13,
    fontWeight: '500',
  },
  postCard: {
    borderRadius: 8,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  postContentStyled: {
    fontSize: 16,
    fontStyle: 'italic',
    fontWeight: '500',
    marginBottom: 8,
  },
  postLocation: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  postImage: {
    width: '100%',
    height: 200,
    borderRadius: 4,
    marginBottom: 12,
  },
  reactionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  likeCounterWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reactionText: {
    fontSize: 13,
  },
  postActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  postActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 16,
    gap: 6,
  },
  postActionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  floatingMessageBtn: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  floatingMessageText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0084ff',
    marginLeft: 6,
  },
});
