import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Post } from '@/src/types/post';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

interface PostItemProps {
  post: Post;
  onReactionPress?: (postId: string) => void;
  onCommentPress?: (postId: string) => void;
  isLoadingReaction?: boolean;
}

export const PostItem = React.memo(({
  post,
  onReactionPress,
  onCommentPress,
  isLoadingReaction = false,
}: PostItemProps) => {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [currentMediaIndex, setCurrentMediaIndex] = useState(0);

  // Format timestamp
  const formattedTime = useMemo(() => {
    try {
      return formatDistanceToNow(new Date(post.createdAt), {
        addSuffix: true,
        locale: vi,
      });
    } catch {
      return 'Vừa xong';
    }
  }, [post.createdAt]);

  const currentMedia = post.media?.[currentMediaIndex];
  const hasMultipleMedia = post.media?.length > 1;

  const authorName = `${post.userId.firstName} ${post.userId.lastName}`.trim();

  // Determine reaction button state
  const isUserReacted = post.reactInfo.isReact;
  const userReactionType = post.reactInfo.type;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
    >
      {/* Header - Avatar, Author, Timestamp, More Menu */}
      <View style={styles.header}>
        <Image
          source={{
            uri: post.userId.avatar || 'https://via.placeholder.com/40',
          }}
          style={styles.authorAvatar}
        />

        <View style={styles.authorInfo}>
          <Text style={[styles.authorName, { color: isDark ? '#fff' : '#000' }]}>
            {authorName}
          </Text>
          {post.userId.username && (
            <Text style={[styles.username, { color: isDark ? '#aaa' : '#666' }]}>
              @{post.userId.username}
            </Text>
          )}
          <Text style={[styles.timestamp, { color: isDark ? '#999' : '#888' }]}>
            {formattedTime}
          </Text>
        </View>

        <TouchableOpacity style={styles.moreButton}>
          <Ionicons
            name="ellipsis-vertical"
            size={20}
            color={isDark ? '#aaa' : '#666'}
          />
        </TouchableOpacity>
      </View>

      {/* Content */}
      <Text style={[styles.content, { color: isDark ? '#fff' : '#000' }]}>
        {post.content}
      </Text>

      {/* Media Carousel */}
      {currentMedia && (
        <View style={styles.mediaContainer}>
          {currentMedia.mediaType === 'IMAGE' ? (
            <Image
              source={{ uri: currentMedia.url }}
              style={styles.mediaImage}
              resizeMode="cover"
            />
          ) : (
            <View
              style={[
                styles.mediaImage,
                { backgroundColor: isDark ? '#333' : '#f0f0f0' },
              ]}
            >
              <Ionicons name="play-circle" size={60} color="#ff4757" />
            </View>
          )}

          {/* Media Navigation Dots */}
          {hasMultipleMedia && (
            <View style={styles.mediaDotsContainer}>
              {post.media.map((_, index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => setCurrentMediaIndex(index)}
                  style={[
                    styles.mediaDot,
                    {
                      backgroundColor:
                        index === currentMediaIndex ? '#ff4757' : 'rgba(255,255,255,0.5)',
                    },
                  ]}
                />
              ))}
            </View>
          )}

          {/* Media Counter */}
          {hasMultipleMedia && (
            <View style={styles.mediaCounter}>
              <Text style={styles.mediaCounterText}>
                {currentMediaIndex + 1} / {post.media.length}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Stats */}
      <View
        style={[
          styles.statsContainer,
          { borderTopColor: isDark ? '#333' : '#e5e5e5' },
        ]}
      >
        <View style={styles.statItem}>
          <Ionicons
            name="heart"
            size={16}
            color="#ff4757"
          />
          <Text style={[styles.statText, { color: isDark ? '#aaa' : '#666', marginLeft: 6 }]}>
            {post.totalReacts} lượt thích
          </Text>
        </View>

        <View style={styles.statDivider} />

        <View style={styles.statItem}>
          <Ionicons
            name="chatbubble-outline"
            size={16}
            color={isDark ? '#aaa' : '#666'}
          />
          <Text style={[styles.statText, { color: isDark ? '#aaa' : '#666', marginLeft: 6 }]}>
            {post.totalComments} bình luận
          </Text>
        </View>

        <View style={styles.statDivider} />

        <View style={styles.statItem}>
          <Ionicons
            name="share-social-outline"
            size={16}
            color={isDark ? '#aaa' : '#666'}
          />
          <Text style={[styles.statText, { color: isDark ? '#aaa' : '#666', marginLeft: 6 }]}>
            {post.totalShares} chia sẻ
          </Text>
        </View>
      </View>

      {/* Action Buttons */}
      <View
        style={[
          styles.actionsContainer,
          { borderTopColor: isDark ? '#333' : '#e5e5e5' },
        ]}
      >
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => onReactionPress?.(post._id)}
          disabled={isLoadingReaction}
        >
          {isLoadingReaction ? (
            <ActivityIndicator size="small" color="#ff4757" />
          ) : (
            <>
              <Ionicons
                name={isUserReacted ? 'heart' : 'heart-outline'}
                size={20}
                color={isUserReacted ? '#ff4757' : isDark ? '#aaa' : '#666'}
              />
              <Text
                style={[
                  styles.actionText,
                  {
                    color: isUserReacted ? '#ff4757' : isDark ? '#aaa' : '#666',
                  },
                ]}
              >
                Thích
              </Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => onCommentPress?.(post._id)}
        >
          <Ionicons
            name="chatbubble-outline"
            size={20}
            color={isDark ? '#aaa' : '#666'}
          />
          <Text style={[styles.actionText, { color: isDark ? '#aaa' : '#666' }]}>
            Bình luận
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton}>
          <Ionicons
            name="share-social-outline"
            size={20}
            color={isDark ? '#aaa' : '#666'}
          />
          <Text style={[styles.actionText, { color: isDark ? '#aaa' : '#666' }]}>
            Chia sẻ
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

PostItem.displayName = 'PostItem';

const styles = StyleSheet.create({
  container: {
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
  },
  authorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  authorInfo: {
    flex: 1,
  },
  authorName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  username: {
    fontSize: 12,
    marginBottom: 2,
  },
  timestamp: {
    fontSize: 11,
  },
  moreButton: {
    padding: 8,
    marginRight: -8,
  },
  content: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  mediaContainer: {
    position: 'relative',
    backgroundColor: '#000',
  },
  mediaImage: {
    width: '100%',
    height: 300,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaDotsContainer: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  mediaDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  mediaCounter: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  mediaCounterText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
  statsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  statItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statText: {
    fontSize: 11,
    fontWeight: '500',
  },
  statDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#ddd',
    marginHorizontal: 6,
  },
  actionsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 6,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
