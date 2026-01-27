import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

interface Post {
  id: string;
  authorName: string;
  authorAvatar: string;
  timestamp: string;
  content: string;
  image?: string;
  likes: number;
  comments: number;
  shares: number;
  liked?: boolean;
}

const MOCK_POSTS: Post[] = [
  {
    id: '1',
    authorName: 'An Nguyễn',
    authorAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=An',
    timestamp: '2 giờ trước',
    content: 'Hôm nay thời tiết đẹp lắm!',
    image: 'https://images.unsplash.com/photo-1495462310493-b6fef2ff216f?w=400&h=300&fit=crop',
    likes: 124,
    comments: 23,
    shares: 8,
    liked: false,
  },
  {
    id: '2',
    authorName: 'Linh Phương',
    authorAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Linh',
    timestamp: '4 giờ trước',
    content: 'Vừa hoàn thành project mới! 🎉',
    likes: 256,
    comments: 42,
    shares: 15,
    liked: true,
  },
];

export default function FeedScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [posts, setPosts] = useState(MOCK_POSTS);
  const [searchText, setSearchText] = useState('');

  const handleLike = (postId: string) => {
    setPosts(posts.map(post =>
      post.id === postId
        ? { ...post, liked: !post.liked, likes: post.liked ? post.likes - 1 : post.likes + 1 }
        : post
    ));
  };

  const renderPostItem = ({ item }: { item: Post }) => (
    <View
      style={[
        styles.postCard,
        { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
      ]}
    >
      {/* Post Header */}
      <View style={styles.postHeader}>
        <Image source={{ uri: item.authorAvatar }} style={styles.authorAvatar} />
        <View style={styles.authorInfo}>
          <Text style={[styles.authorName, { color: isDark ? '#fff' : '#000' }]}>
            {item.authorName}
          </Text>
          <Text style={[styles.timestamp, { color: isDark ? '#999' : '#666' }]}>
            {item.timestamp}
          </Text>
        </View>
        <TouchableOpacity>
          <Ionicons name="ellipsis-vertical" size={18} color={isDark ? '#999' : '#666'} />
        </TouchableOpacity>
      </View>

      {/* Post Content */}
      <Text style={[styles.content, { color: isDark ? '#fff' : '#000' }]}>
        {item.content}
      </Text>

      {/* Post Image */}
      {item.image && (
        <Image source={{ uri: item.image }} style={styles.postImage} />
      )}

      {/* Post Stats */}
      <View
        style={[
          styles.statsContainer,
          { borderTopColor: isDark ? '#333' : '#e5e5e5' },
        ]}
      >
        <Text style={[styles.statText, { color: isDark ? '#999' : '#666' }]}>
          {item.likes} lượt thích
        </Text>
        <View style={{ flexDirection: 'row' }}>
          <Text style={[styles.statText, { color: isDark ? '#999' : '#666', marginRight: 12 }]}>
            {item.comments} bình luận
          </Text>
          <Text style={[styles.statText, { color: isDark ? '#999' : '#666' }]}>
            {item.shares} chia sẻ
          </Text>
        </View>
      </View>

      {/* Post Actions */}
      <View style={[styles.actionsContainer, { borderTopColor: isDark ? '#333' : '#e5e5e5' }]}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => handleLike(item.id)}
        >
          <Ionicons
            name={item.liked ? 'heart' : 'heart-outline'}
            size={18}
            color={item.liked ? '#ff4757' : isDark ? '#999' : '#666'}
          />
          <Text style={[styles.actionText, { color: item.liked ? '#ff4757' : isDark ? '#999' : '#666' }]}>
            Thích
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => router.push(`/(tabs)/feed/${item.id}/comments`)}
        >
          <Ionicons name="chatbubble-outline" size={18} color={isDark ? '#999' : '#666'} />
          <Text style={[styles.actionText, { color: isDark ? '#999' : '#666' }]}>
            Bình luận
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => router.push(`/(tabs)/feed/${item.id}/shares`)}
        >
          <Ionicons name="share-social-outline" size={18} color={isDark ? '#999' : '#666'} />
          <Text style={[styles.actionText, { color: isDark ? '#999' : '#666' }]}>
            Chia sẻ
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#f5f5f5' }]}>
      {/* Search Bar */}
      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#fff',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <View
          style={[
            styles.searchInput,
            { backgroundColor: isDark ? '#333' : '#f0f0f0' },
          ]}
        >
          <Ionicons name="search" size={18} color={isDark ? '#666' : '#999'} />
          <TextInput
            style={[styles.searchText, { color: isDark ? '#fff' : '#000' }]}
            placeholder="Tìm kiếm bài viết, mọi người..."
            placeholderTextColor={isDark ? '#666' : '#999'}
            value={searchText}
            onChangeText={setSearchText}
          />
        </View>
      </View>

      {/* Create Post Button */}
      <TouchableOpacity
        style={[
          styles.createPostButton,
          { backgroundColor: isDark ? '#1a1a1a' : '#fff' },
        ]}
        onPress={() => router.push('/(tabs)/feed/create')}
      >
        <Image
          source={{ uri: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User' }}
          style={styles.createAvatar}
        />
        <View
          style={[
            styles.createInputField,
            { backgroundColor: isDark ? '#333' : '#f0f0f0' },
          ]}
        >
          <Text style={[styles.createPlaceholder, { color: isDark ? '#666' : '#999' }]}>
            Bạn đang nghĩ gì?
          </Text>
        </View>
        <TouchableOpacity style={styles.createPhotoButton}>
          <Ionicons name="image" size={20} color="#0084ff" />
        </TouchableOpacity>
      </TouchableOpacity>

      {/* Posts List */}
      <FlatList
        data={posts}
        renderItem={renderPostItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.postsList}
        scrollEnabled={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchContainer: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  searchInput: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  searchText: { flex: 1, marginLeft: 8, fontSize: 14 },
  createPostButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  createAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 8 },
  createInputField: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    justifyContent: 'center',
    marginRight: 8,
  },
  createPlaceholder: { fontSize: 14 },
  createPhotoButton: { padding: 8 },
  postsList: { paddingVertical: 8 },
  postCard: { marginBottom: 8, paddingHorizontal: 12 },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  authorAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 8 },
  authorInfo: { flex: 1 },
  authorName: { fontSize: 14, fontWeight: '600' },
  timestamp: { fontSize: 12, marginTop: 2 },
  content: { fontSize: 14, lineHeight: 20, marginBottom: 8 },
  postImage: { width: '100%', height: 200, borderRadius: 8, marginBottom: 12 },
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
