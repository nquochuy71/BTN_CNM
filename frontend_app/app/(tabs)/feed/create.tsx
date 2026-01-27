import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function CreatePostScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [postText, setPostText] = useState('');
  const [image, setImage] = useState<string | null>(null);

  const handlePublish = () => {
    if (postText.trim() || image) {
      alert('Bài viết đã được đăng!');
      router.back();
    }
  };

  const handleAddImage = () => {
    alert('Chọn ảnh từ thư viện');
    setImage('https://images.unsplash.com/photo-1495462310493-b6fef2ff216f?w=400&h=300&fit=crop');
  };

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
          Tạo bài viết
        </Text>
        <TouchableOpacity
          onPress={handlePublish}
          disabled={!postText.trim() && !image}
          style={{ opacity: !postText.trim() && !image ? 0.5 : 1 }}
        >
          <Text style={styles.publishButton}>Đăng</Text>
        </TouchableOpacity>
      </View>

      {/* Author Section */}
      <View
        style={[
          styles.authorSection,
          { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
        ]}
      >
        <Image
          source={{ uri: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User' }}
          style={styles.authorAvatar}
        />
        <View>
          <Text style={[styles.authorName, { color: isDark ? '#fff' : '#000' }]}>
            Tên của bạn
          </Text>
          <TouchableOpacity>
            <View
              style={[
                styles.privacyBadge,
                { backgroundColor: isDark ? '#333' : '#e5e5e5' },
              ]}
            >
              <Ionicons name="earth" size={14} color={isDark ? '#999' : '#666'} />
              <Text style={[styles.privacyText, { color: isDark ? '#999' : '#666' }]}>
                Công khai
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Post Content */}
      <TextInput
        style={[
          styles.postInput,
          { color: isDark ? '#fff' : '#000' },
        ]}
        placeholder="Bạn đang nghĩ gì?"
        placeholderTextColor={isDark ? '#666' : '#999'}
        value={postText}
        onChangeText={setPostText}
        multiline
      />

      {/* Image Preview */}
      {image && (
        <View style={styles.imagePreviewContainer}>
          <Image source={{ uri: image }} style={styles.imagePreview} />
          <TouchableOpacity
            style={styles.removeImageButton}
            onPress={() => setImage(null)}
          >
            <Ionicons name="close" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      )}

      {/* Post Options */}
      <View
        style={[
          styles.optionsContainer,
          { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
        ]}
      >
        <TouchableOpacity style={styles.optionButton} onPress={handleAddImage}>
          <Ionicons name="image" size={20} color="#0084ff" />
          <Text style={[styles.optionText, { color: isDark ? '#fff' : '#000' }]}>
            Ảnh
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.optionButton}>
          <Ionicons name="videocam" size={20} color="#0084ff" />
          <Text style={[styles.optionText, { color: isDark ? '#fff' : '#000' }]}>
            Video
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.optionButton}>
          <Ionicons name="happy" size={20} color="#0084ff" />
          <Text style={[styles.optionText, { color: isDark ? '#fff' : '#000' }]}>
            Cảm xúc
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.optionButton}>
          <Ionicons name="location" size={20} color="#0084ff" />
          <Text style={[styles.optionText, { color: isDark ? '#fff' : '#000' }]}>
            Vị trí
          </Text>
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
  publishButton: { color: '#0084ff', fontSize: 16, fontWeight: '600' },
  authorSection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  authorAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 12 },
  authorName: { fontSize: 14, fontWeight: '600', marginBottom: 4 },
  privacyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  privacyText: { fontSize: 12, marginLeft: 4 },
  postInput: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  imagePreviewContainer: { position: 'relative', paddingHorizontal: 16, marginBottom: 12 },
  imagePreview: { width: '100%', height: 200, borderRadius: 8 },
  removeImageButton: {
    position: 'absolute',
    top: 8,
    right: 24,
    backgroundColor: '#00000080',
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  optionButton: { alignItems: 'center' },
  optionText: { fontSize: 12, marginTop: 4 },
});
