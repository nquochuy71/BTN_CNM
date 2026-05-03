import React, { useMemo } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Post, MediaItem } from '@/src/types/post';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

interface SharedPostPreviewProps {
  post: Post;
  onPress?: () => void;
}

const HASHTAG_PATTERN = /(#[\w\u00C0-\u024F\u1E00-\u1EFF]+)/g;
const HASHTAG_TOKEN_PATTERN = /^#[\w\u00C0-\u024F\u1E00-\u1EFF]+$/;

export const SharedPostPreview = React.memo(({ post, onPress }: SharedPostPreviewProps) => {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const authorName = post.userId ? `${post.userId.firstName} ${post.userId.lastName}`.trim() : 'Người dùng Zalo';
  const isAuthorVerified = post.userId ? (!!(post.userId as any).isVerified || !!(post.userId as any).mfaSetupCompleted) : false;

  const formattedTime = useMemo(() => {
    if (!post.createdAt) return 'Vừa xong';
    try {
      return formatDistanceToNow(new Date(post.createdAt), {
        addSuffix: true,
        locale: vi,
      });
    } catch {
      return 'Vừa xong';
    }
  }, [post.createdAt]);

  const parsedContentParts = useMemo(() => {
    const text = post.content || '';
    if (!text) return [];

    return text.split(HASHTAG_PATTERN).filter(Boolean).map((value) => ({
      value,
      isHashtag: HASHTAG_TOKEN_PATTERN.test(value),
    }));
  }, [post.content]);

  const handleHashtagPress = (hashtag: string) => {
    const normalized = hashtag.trim();
    if (!normalized) return;
    router.push({
      pathname: '/(tabs)/feed/search',
      params: { q: normalized },
    } as any);
  };

  const handleAuthorPress = () => {
    if (post.userId?._id) {
      router.push({
        pathname: '/(tabs)/profile/[userId]',
        params: { userId: post.userId._id, from: 'feed' },
      } as any);
    }
  };

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else if (post._id) {
      router.push({
        pathname: '/(tabs)/feed/[postId]',
        params: { postId: post._id },
      } as any);
    }
  };

  return (
    <TouchableOpacity 
      activeOpacity={0.8} 
      onPress={handlePress}
      style={[
        styles.container,
        { 
          borderColor: isDark ? '#333' : '#e5e5e5',
          backgroundColor: isDark ? '#1a1a1a' : '#fff'
        }
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleAuthorPress}>
          {post.userId?.avatar ? (
            <Image source={{ uri: post.userId.avatar }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarFallbackText}>
                {post.userId?.firstName?.charAt(0) || 'U'}
              </Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity style={styles.authorInfo} onPress={handleAuthorPress}>
          <View style={styles.nameRow}>
            <Text style={[styles.authorName, { color: isDark ? '#fff' : '#000' }]} numberOfLines={1}>
              {authorName}
            </Text>
            {isAuthorVerified && (
              <Ionicons name="checkmark-circle" size={12} color="#1d9bf0" />
            )}
          </View>
          <Text style={[styles.timestamp, { color: isDark ? '#999' : '#888' }]}>
            {formattedTime}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {parsedContentParts.length > 0 && (
        <Text style={[styles.content, { color: isDark ? '#fff' : '#000' }]} numberOfLines={4}>
          {parsedContentParts.map((part, index) =>
            part.isHashtag ? (
              <Text
                key={`shared-${post._id}-content-${index}`}
                style={styles.hashtagLink}
                onPress={() => handleHashtagPress(part.value)}
              >
                {part.value}
              </Text>
            ) : (
              <Text key={`shared-${post._id}-content-${index}`}>{part.value}</Text>
            )
          )}
        </Text>
      )}

      {/* Basic Media Preview */}
      {post.media && post.media.length > 0 && (
        <View style={styles.mediaPreview}>
          <Image 
            source={{ uri: post.media[0].url }} 
            style={styles.mediaImage} 
            resizeMode="cover" 
          />
          {post.media[0].mediaType === 'VIDEO' && (
            <View style={styles.playIconContainer}>
              <Ionicons name="play-circle" size={40} color="rgba(255,255,255,0.8)" />
            </View>
          )}
          {post.media.length > 1 && (
            <View style={styles.moreMediaOverlay}>
              <Text style={styles.moreMediaText}>+{post.media.length - 1}</Text>
            </View>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
});

SharedPostPreview.displayName = 'SharedPostPreview';

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 12,
    marginHorizontal: 12,
    marginBottom: 12,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    paddingBottom: 8,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 10,
  },
  avatarFallback: {
    backgroundColor: '#0084ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  authorInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  authorName: {
    fontSize: 14,
    fontWeight: '600',
  },
  timestamp: {
    fontSize: 12,
    marginTop: 2,
  },
  content: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  hashtagLink: {
    color: '#0084FF',
    fontWeight: '600',
  },
  mediaPreview: {
    width: '100%',
    height: 150,
    position: 'relative',
    backgroundColor: '#f0f0f0',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  playIconContainer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreMediaOverlay: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  moreMediaText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});
