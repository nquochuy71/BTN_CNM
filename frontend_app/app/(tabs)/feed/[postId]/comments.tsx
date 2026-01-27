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
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

interface Comment {
  id: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  timestamp: string;
  likes: number;
  liked?: boolean;
}

const MOCK_COMMENTS: Comment[] = [
  {
    id: '1',
    authorName: 'Trần Quốc Bảo',
    authorAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bao',
    content: 'Đẹp quá!',
    timestamp: '1 giờ trước',
    likes: 5,
  },
  {
    id: '2',
    authorName: 'Linh Phương',
    authorAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Linh',
    content: 'Thật tuyệt vời! 😍',
    timestamp: '30 phút trước',
    likes: 12,
  },
];

export default function CommentsScreen() {
  const router = useRouter();
  const { postId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [comments, setComments] = useState(MOCK_COMMENTS);
  const [commentText, setCommentText] = useState('');

  const handlePostComment = () => {
    if (commentText.trim()) {
      const newComment: Comment = {
        id: (comments.length + 1).toString(),
        authorName: 'Bạn',
        authorAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User',
        content: commentText,
        timestamp: 'Vừa xong',
        likes: 0,
      };
      setComments([...comments, newComment]);
      setCommentText('');
    }
  };

  const handleLikeComment = (id: string) => {
    setComments(comments.map(comment =>
      comment.id === id
        ? {
            ...comment,
            liked: !comment.liked,
            likes: comment.liked ? comment.likes - 1 : comment.likes + 1,
          }
        : comment
    ));
  };

  const renderCommentItem = ({ item }: { item: Comment }) => (
    <View style={styles.commentContainer}>
      <Image source={{ uri: item.authorAvatar }} style={styles.commentAvatar} />
      <View style={styles.commentContent}>
        <View
          style={[
            styles.commentBubble,
            { backgroundColor: isDark ? '#333' : '#f0f0f0' },
          ]}
        >
          <Text style={[styles.commentAuthor, { color: isDark ? '#fff' : '#000' }]}>
            {item.authorName}
          </Text>
          <Text style={[styles.commentText, { color: isDark ? '#ddd' : '#333' }]}>
            {item.content}
          </Text>
        </View>
        <View style={styles.commentMeta}>
          <Text style={[styles.commentTime, { color: isDark ? '#999' : '#666' }]}>
            {item.timestamp}
          </Text>
          <TouchableOpacity onPress={() => handleLikeComment(item.id)}>
            <Text style={[styles.commentLike, { color: item.liked ? '#ff4757' : isDark ? '#999' : '#666' }]}>
              {item.liked ? '💕' : '👍'} {item.likes}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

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
          Bình luận
        </Text>
        <View style={{ width: 28 }} />
      </View>

      {/* Comments List */}
      <FlatList
        data={comments}
        renderItem={renderCommentItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
      />

      {/* Comment Input */}
      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
            borderTopColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <Image
          source={{ uri: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User' }}
          style={styles.inputAvatar}
        />
        <View
          style={[
            styles.inputField,
            { backgroundColor: isDark ? '#333' : '#fff' },
          ]}
        >
          <TextInput
            style={[styles.inputText, { color: isDark ? '#fff' : '#000' }]}
            placeholder="Viết bình luận..."
            placeholderTextColor={isDark ? '#666' : '#999'}
            value={commentText}
            onChangeText={setCommentText}
            multiline
          />
        </View>
        <TouchableOpacity onPress={handlePostComment} disabled={!commentText.trim()}>
          <Ionicons
            name="send"
            size={20}
            color={commentText.trim() ? '#0084ff' : isDark ? '#666' : '#ccc'}
          />
        </TouchableOpacity>
      </View>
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
  listContent: { paddingHorizontal: 12, paddingVertical: 12 },
  commentContainer: { flexDirection: 'row', marginBottom: 16, paddingHorizontal: 4 },
  commentAvatar: { width: 36, height: 36, borderRadius: 18, marginRight: 8 },
  commentContent: { flex: 1 },
  commentBubble: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  commentAuthor: { fontSize: 13, fontWeight: '600', marginBottom: 2 },
  commentText: { fontSize: 13 },
  commentMeta: { flexDirection: 'row', marginTop: 4, alignItems: 'center' },
  commentTime: { fontSize: 11, marginRight: 8 },
  commentLike: { fontSize: 11 },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  inputAvatar: { width: 36, height: 36, borderRadius: 18, marginRight: 8 },
  inputField: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, marginRight: 8 },
  inputText: { fontSize: 14, maxHeight: 100 },
});
