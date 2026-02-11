import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function PostDetailScreen() {
  const router = useRouter();
  const { postId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [liked, setLiked] = useState(false);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
          Bài viết
        </Text>
        <TouchableOpacity>
          <Ionicons name="ellipsis-vertical" size={24} color={isDark ? '#999' : '#666'} />
        </TouchableOpacity>
      </View>

      <ScrollView>
        {/* Post Content */}
        <View
          style={[
            styles.postCard,
            { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
          ]}
        >
          {/* Author Header */}
          <View style={styles.postHeader}>
            <Image
              source={{ uri: 'https://api.dicebear.com/7.x/avataaars/svg?seed=An' }}
              style={styles.authorAvatar}
            />
            <View style={styles.authorInfo}>
              <Text style={[styles.authorName, { color: isDark ? '#fff' : '#000' }]}>
                An Nguyễn
              </Text>
              <Text style={[styles.timestamp, { color: isDark ? '#999' : '#666' }]}>
                2 giờ trước
              </Text>
            </View>
            <TouchableOpacity>
              <Ionicons name="ellipsis-vertical" size={18} color={isDark ? '#999' : '#666'} />
            </TouchableOpacity>
          </View>

          {/* Post Content */}
          <Text style={[styles.content, { color: isDark ? '#fff' : '#000' }]}>
            Hôm nay thời tiết đẹp lắm! Tôi đang cảm thấy vô cùng vui vẻ.
          </Text>

          {/* Post Image */}
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1495462310493-b6fef2ff216f?w=400&h=300&fit=crop' }}
            style={styles.postImage}
          />

          {/* Stats */}
          <View
            style={[
              styles.statsContainer,
              { borderTopColor: isDark ? '#333' : '#e5e5e5' },
            ]}
          >
            <Text style={[styles.statText, { color: isDark ? '#999' : '#666' }]}>
              124 lượt thích
            </Text>
            <View style={{ flexDirection: 'row' }}>
              <Text style={[styles.statText, { color: isDark ? '#999' : '#666', marginRight: 12 }]}>
                23 bình luận
              </Text>
              <Text style={[styles.statText, { color: isDark ? '#999' : '#666' }]}>
                8 chia sẻ
              </Text>
            </View>
          </View>

          {/* Actions */}
          <View
            style={[
              styles.actionsContainer,
              { borderTopColor: isDark ? '#333' : '#e5e5e5' },
            ]}
          >
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => setLiked(!liked)}
            >
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={18}
                color={liked ? '#ff4757' : isDark ? '#999' : '#666'}
              />
              <Text
                style={[
                  styles.actionText,
                  { color: liked ? '#ff4757' : isDark ? '#999' : '#666' },
                ]}
              >
                Thích
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => router.push(`/(tabs)/feed/${postId}/comments`)}
            >
              <Ionicons name="chatbubble-outline" size={18} color={isDark ? '#999' : '#666'} />
              <Text style={[styles.actionText, { color: isDark ? '#999' : '#666' }]}>
                Bình luận
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => router.push(`/(tabs)/feed/${postId}/shares`)}
            >
              <Ionicons name="share-social-outline" size={18} color={isDark ? '#999' : '#666'} />
              <Text style={[styles.actionText, { color: isDark ? '#999' : '#666' }]}>
                Chia sẻ
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '600' },
  postCard: { margin: 12, borderRadius: 8 },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  authorAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 8 },
  authorInfo: { flex: 1 },
  authorName: { fontSize: 14, fontWeight: '600' },
  timestamp: { fontSize: 12, marginTop: 2 },
  content: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  postImage: { width: '100%', height: 250, borderRadius: 8, marginBottom: 12 },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  statText: { fontSize: 12 },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  actionText: { marginLeft: 4, fontSize: 13, fontWeight: '500' },
});
