import React, { useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../../../../src/store/useAuthStore';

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
  
  const [isFriend, setIsFriend] = useState(false);

  // Consider it a self profile view if userId matches currentUser
  const isSelf = userId === currentUser?._id || userId === 'me';
  
  // Choose correct avatar depending on context
  const displayAvatar = isSelf 
    ? ((currentUser as any)?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&fit=crop')
    : `https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}`;
    
  // Choose correct name depending on context
  const displayName = isSelf
    ? (currentUser?.fullname || 'Kha')
    : `Người dùng ${userId}`;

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
          <TouchableOpacity style={styles.headerIcon}>
            <Ionicons name="ellipsis-horizontal" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        {/* 2. Cover Photo Section */}
        <View style={styles.coverPhotoContainer}>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1495462310493-b6fef2ff216f?w=600&h=400&fit=crop' }}
            style={styles.coverPhoto}
          />
        </View>

        {/* 3. Avatar and Basic Info */}
        <View style={[styles.userInfoSection, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          <View style={styles.avatarContainer}>
             <Image
              source={{ uri: displayAvatar }}
              style={[styles.avatar, { borderColor: isDark ? '#1a1a1a' : '#fff' }]}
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
          <Text style={[styles.profileStatus, { color: isDark ? '#aaa' : '#777' }]}>nhịn 😅</Text>
        </View>

        {/* 4. Stats & Actions Block */}
        <View style={[styles.statsAndActionsBlock, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: '#0084ff' }]}>48</Text>
              <Text style={[styles.statLabel, { color: isDark ? '#999' : '#666' }]}>Bài viết</Text>
            </View>
            <TouchableOpacity style={styles.statItem}>
              <Ionicons name="image" size={24} color="#0084ff" style={{ marginBottom: 4 }} />
              <Text style={[styles.statLabel, { color: isDark ? '#999' : '#666' }]}>Ảnh 4</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.statItem}>
              <Ionicons name="videocam" size={24} color="#00d26a" style={{ marginBottom: 4 }} />
              <Text style={[styles.statLabel, { color: isDark ? '#999' : '#666' }]}>Video</Text>
            </TouchableOpacity>
          </View>

          {!isSelf && (
            <View style={styles.actionButtonsRow}>
              <TouchableOpacity 
                style={[styles.primaryBtn, isFriend && { backgroundColor: isDark ? '#333' : '#e4e6eb' }]}
                onPress={() => setIsFriend(!isFriend)}
              >
                <Ionicons name={isFriend ? "person-remove" : "person-add"} size={18} color={isFriend ? (isDark ? '#fff' : '#000') : "#fff"} />
                <Text style={[styles.primaryBtnText, isFriend && { color: isDark ? '#fff' : '#000' }]}>
                  {isFriend ? 'Hủy kết bạn' : 'Kết bạn'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.secondaryBtn, { backgroundColor: isDark ? '#333' : '#e4e6eb' }]}>
                <Ionicons name="chatbubble-outline" size={18} color={isDark ? '#fff' : '#000'} />
                <Text style={[styles.secondaryBtnText, { color: isDark ? '#fff' : '#000' }]}>Tin nhắn</Text>
              </TouchableOpacity>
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

        {/* 5. "About Me" Section */}
        <View style={[styles.aboutBlock, { backgroundColor: isDark ? '#242526' : '#fff' }]}>
          <Text style={[styles.aboutTitle, { color: isDark ? '#fff' : '#000' }]}>Về tôi</Text>
          <Text style={[styles.aboutText, { color: isDark ? '#ccc' : '#333' }]}>
            Lập trình viên Full-stack, yêu thích công nghệ và khám phá những điều mới.
          </Text>
        </View>

        {/* 6. Timeline Post Feed */}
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
  aboutBlock: {
    marginHorizontal: 12,
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  aboutTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
  },
  aboutText: {
    fontSize: 14,
    lineHeight: 20,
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
});
