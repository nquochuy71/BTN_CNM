import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  Dimensions,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../../../../src/store/useAuthStore';
import { friendSocket, socketCore } from '../../../../src/socket';
import * as SecureStore from 'expo-secure-store';

const { width } = Dimensions.get('window');

// Mock data for the timeline
const POSTS = [
  {
    id: '1',
    date: '1 tháng 7, 2023',
    content: 'Qua đêm ở một nơi xa',
    location: 'tại 96W6+MXP, AH1, Xuân Thọ 2, Sông Cầu, Phú Yên, Việt Nam',
    image: 'https://images.unsplash.com/photo-1542382103-62cbe812bb11?w=400&h=300&fit=crop',
    likes: 9,
    comments: 10,
  },
];

export default function UserProfileScreen() {
  const router = useRouter();
  const { userId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();
  const { user: currentUser } = useAuthStore();
  
  const [profileUser, setProfileUser] = useState<any>(null);
  const [postCount, setPostCount] = useState(0);
  const [mediaCount, setMediaCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const { initialStatus, initialName, initialAvatar } = useLocalSearchParams();
  const [relationStatus, setRelationStatus] = useState<'NONE' | 'FRIEND' | 'SENT' | 'RECEIVED' | 'LOADING'>((initialStatus as any) || 'LOADING');
  const [actionLoading, setActionLoading] = useState(false);

  // Consider it a self profile view if userId matches currentUser
  const isSelf = userId === currentUser?._id || userId === 'me';

  // Tách logic fetch quan hệ ra để reuse
  const fetchRelationStatus = useCallback(async () => {
    if (isSelf || !currentUser || !userId) return;
    try {
      const targetId = userId === 'me' ? currentUser?._id : (userId as string);
      const { relationshipService } = require('../../../../src/services/relationshipService');
      const [friends, sent, received] = await Promise.all([
        relationshipService.getFriends(),
        relationshipService.getSentRequests(),
        relationshipService.getReceivedRequests(),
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

  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        setLoading(true);
        const targetId = userId === 'me' ? currentUser?._id : (userId as string);
        if (!targetId) return;

        // Fetch User Info
        const { userService } = require('../../../../src/services/userService');
        const userRes = await userService.getById(targetId);
        setProfileUser(userRes);

        // Fetch Posts to get counts
        const axiosClient = require('../../../../src/api/axiosClient').default;
        const postRes = await axiosClient.get(`/post/user/${targetId}`, { params: { limit: 100 } });
        
        let posts = postRes.data?.data;
        if (!Array.isArray(posts)) {
          posts = Array.isArray(postRes.data) ? postRes.data : [];
        }
        
        const totalPosts = postRes.data?.total || posts.length;
        let mCount = 0;
        posts.forEach((p: any) => {
          if (p.media && p.media.length) mCount += p.media.length;
        });

        setPostCount(totalPosts);
        setMediaCount(mCount);

        // Fetch initial relation
        await fetchRelationStatus();
      } catch (error) {
        console.error("Error fetching profile data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchProfileData();
  }, [userId, currentUser, isSelf, fetchRelationStatus]);

  // Connect socket once (for real-time updates on profile screen)
  useEffect(() => {
    if (isSelf || !currentUser) return;
    const connectSocket = async () => {
      const token = await SecureStore.getItemAsync('access_token');
      socketCore.connect(currentUser._id, token || '');
    };
    connectSocket();
  }, [currentUser, isSelf]);

  // Listen to socket events for real-time relationship updates
  useEffect(() => {
    if (isSelf || !currentUser || !userId) return;
    const targetId = (userId === 'me' ? currentUser?._id : userId) as string;
    if (!targetId) return;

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
  }, [isSelf, currentUser, userId, fetchRelationStatus]);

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

  // Choose correct name depending on context
  // Ưu tiên: profileUser load từ API -> initialName từ RouteParams -> Mặc định
  const displayName = profileUser 
    ? (`${profileUser.lastName || ''} ${profileUser.firstName || ''}`.trim() || profileUser.username)
    : (initialName as string || (isSelf ? (currentUser?.fullname || 'Tôi') : (loading ? '...' : 'Người dùng')));

  // Choose correct avatar depending on context
  const displayAvatar = profileUser?.avatar 
    || (initialAvatar as string)
    || ((isSelf && (currentUser as any)?.avatar) 
        ? (currentUser as any).avatar 
        : `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName === '...' ? 'U' : displayName)}&background=random&size=200`);

  const displayCover = profileUser?.background 
    || 'https://images.unsplash.com/photo-1495462310493-b6fef2ff216f?w=600&h=400&fit=crop';

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#f0f2f5' }]}>
      
      {/* 1. Transparent Header Overlay */}
      <View style={[styles.headerOverlay, { paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 10 : 0) }]}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={styles.headerRightIcons}>
          <TouchableOpacity style={styles.headerIcon}>
            <Ionicons name="call-outline" size={22} color="#fff" />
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
             <Image
              source={{ uri: displayAvatar }}
              style={[styles.avatar, { borderColor: isDark ? '#1a1a1a' : '#fff' }]}
              resizeMode="cover"
            />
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
          {POSTS.map((post) => (
             <View key={post.id} style={styles.timelineNode}>
               {/* Vertical line and date */}
               <View style={styles.timelineTimelineColumn}>
                 <View style={styles.timelineCircle} />
                 <View style={styles.timelineLine} />
               </View>

               <View style={styles.timelineContentColumn}>
                 <View style={[styles.dateBadge, { backgroundColor: isDark ? '#333' : '#e4e6eb' }]}>
                   <Text style={[styles.dateText, { color: isDark ? '#fff' : '#000' }]}>{post.date}</Text>
                 </View>

                 {/* Post Card */}
                 <View style={[styles.postCard, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
                   <Text style={[styles.postContentStyled, { color: '#0052cc' }]}>{post.content}</Text>
                   <Text style={[styles.postLocation, { color: isDark ? '#999' : '#666' }]}>{post.location}</Text>
                   
                   <Image source={{ uri: post.image }} style={styles.postImage} />
                   
                   {/* Reactions */}
                   <View style={styles.reactionRow}>
                     <View style={styles.likeCounterWrapper}>
                       <Ionicons name="heart-circle" size={20} color="#ff4757" />
                       <Text style={[styles.reactionText, { color: isDark ? '#aaa' : '#666' }]}>{post.likes} bạn</Text>
                     </View>
                     <Text style={[styles.reactionText, { color: isDark ? '#aaa' : '#666' }]}>{post.comments} bình luận</Text>
                   </View>

                   <View style={[styles.postActionRow, { borderTopColor: isDark ? '#333' : '#f0f0f0' }]}>
                      <TouchableOpacity style={[styles.postActionBtn, { borderColor: isDark ? '#444' : '#e5e5e5' }]}>
                        <Ionicons name="heart-outline" size={18} color={isDark ? '#ccc' : '#666'} />
                        <Text style={[styles.postActionText, { color: isDark ? '#ccc' : '#666' }]}>Thích</Text>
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
          ))}
        </View>

      {/* Adding some padding at the bottom of scrollview */}
      <View style={{ height: 40 }} />
      </ScrollView>

      {/* Floating Message Button - visible when FRIEND */}
      {(!isSelf && relationStatus === 'FRIEND') && (
        <TouchableOpacity 
          style={styles.floatingMessageBtn}
          activeOpacity={0.85}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={20} color="#0084ff" />
          <Text style={styles.floatingMessageText}>Nhắn tin</Text>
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
