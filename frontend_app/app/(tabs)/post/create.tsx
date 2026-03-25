import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/src/store/useAuthStore';

type PrivacyOption = 'PUBLIC' | 'FRIEND' | 'PRIVATE';

type LocalMedia = {
  id: string;
  uri: string;
  mediaType: 'IMAGE' | 'VIDEO';
};

const PRIVACY_OPTIONS: Array<{ key: PrivacyOption; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { key: 'PUBLIC', label: 'Công khai', icon: 'earth-outline' },
  { key: 'FRIEND', label: 'Bạn bè', icon: 'people-outline' },
  { key: 'PRIVATE', label: 'Chỉ mình tôi', icon: 'lock-closed-outline' },
];

export default function CreatePostScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const currentUser = useAuthStore((state) => state.user);

  const [content, setContent] = useState('');
  const [privacy, setPrivacy] = useState<PrivacyOption>('PUBLIC');
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [medias, setMedias] = useState<LocalMedia[]>([]);

  const canSubmit = useMemo(() => content.trim().length > 0 || medias.length > 0, [content, medias.length]);

  const displayName = useMemo(() => {
    const fullName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
    return fullName || currentUser?.username || 'Người dùng';
  }, [currentUser?.firstName, currentUser?.lastName, currentUser?.username]);

  const avatarUri = useMemo(() => {
    if (currentUser?.avatar?.trim()) return currentUser.avatar;
    const seed = currentUser?._id || currentUser?.username || displayName;
    return `https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(seed)}&size=80`;
  }, [currentUser?.avatar, currentUser?._id, currentUser?.username, displayName]);

  const selectedPrivacy = PRIVACY_OPTIONS.find((item) => item.key === privacy);

  const openGallery = async () => {
    try {
      const ImagePicker = require('expo-image-picker');
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Quyền truy cập', 'Bạn cần cấp quyền thư viện để chọn ảnh/video.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        allowsMultipleSelection: true,
        quality: 0.9,
        selectionLimit: 10,
      });

      if (result.canceled) return;

      const picked = (result.assets || []).map((asset: any, index: number) => ({
        id: `${Date.now()}-${index}`,
        uri: asset.uri,
        mediaType: asset.type === 'video' ? 'VIDEO' : 'IMAGE',
      })) as LocalMedia[];

      setMedias((prev) => [...prev, ...picked].slice(0, 10));
    } catch {
      Alert.alert('Thông báo', 'Thiết bị chưa hỗ trợ mở thư viện trong môi trường hiện tại.');
    }
  };

  const openCamera = async () => {
    try {
      const ImagePicker = require('expo-image-picker');
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Quyền truy cập', 'Bạn cần cấp quyền camera để chụp ảnh/quay video.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.9,
      });

      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset) return;

      const media: LocalMedia = {
        id: `${Date.now()}`,
        uri: asset.uri,
        mediaType: asset.type === 'video' ? 'VIDEO' : 'IMAGE',
      };

      setMedias((prev) => [...prev, media].slice(0, 10));
    } catch {
      Alert.alert('Thông báo', 'Thiết bị chưa hỗ trợ mở camera trong môi trường hiện tại.');
    }
  };

  const removeMedia = (id: string) => {
    setMedias((prev) => prev.filter((item) => item.id !== id));
  };

  const onPressPost = () => {
    if (!canSubmit) return;
    Alert.alert('Tạo bài viết', 'UI Create Post đã sẵn sàng. Sẽ tích hợp API create ở bước tiếp theo.');
  };

  const renderMediaItem = ({ item }: { item: LocalMedia }) => (
    <View style={styles.mediaItemWrap}>
      <Image source={{ uri: item.uri }} style={styles.mediaThumb} />
      {item.mediaType === 'VIDEO' && (
        <View style={styles.videoBadge}>
          <Ionicons name="videocam" size={12} color="#fff" />
        </View>
      )}
      <TouchableOpacity style={styles.removeMediaBtn} onPress={() => removeMedia(item.id)}>
        <Ionicons name="close" size={14} color="#fff" />
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: isDark ? '#252525' : '#e8e8e8' }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="close" size={24} color={isDark ? '#fff' : '#111'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#111' }]}>Tạo bài viết</Text>
        <TouchableOpacity
          disabled={!canSubmit}
          onPress={onPressPost}
          style={[styles.postBtn, { opacity: canSubmit ? 1 : 0.45 }]}
        >
          <Text style={styles.postBtnText}>Đăng</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.profileRow, { borderBottomColor: isDark ? '#232323' : '#efefef' }]}>
        <Image source={{ uri: avatarUri }} style={styles.avatar} />
        <View style={styles.profileInfo}>
          <Text style={[styles.profileName, { color: isDark ? '#fff' : '#111' }]}>{displayName}</Text>
          <TouchableOpacity
            style={[styles.privacyChip, { backgroundColor: isDark ? '#1f1f1f' : '#f3f4f7' }]}
            onPress={() => setShowPrivacyModal(true)}
          >
            {selectedPrivacy && (
              <>
                <Ionicons name={selectedPrivacy.icon} size={14} color={isDark ? '#bbb' : '#666'} />
                <Text style={[styles.privacyText, { color: isDark ? '#bbb' : '#666' }]}>{selectedPrivacy.label}</Text>
              </>
            )}
            <Ionicons name="chevron-down" size={14} color={isDark ? '#999' : '#888'} />
          </TouchableOpacity>
        </View>
      </View>

      <TextInput
        multiline
        value={content}
        onChangeText={setContent}
        placeholder="Bạn đang nghĩ gì?"
        placeholderTextColor={isDark ? '#777' : '#9a9a9a'}
        style={[styles.contentInput, { color: isDark ? '#fff' : '#111' }]}
      />

      {!!medias.length && (
        <View style={styles.mediaSection}>
          <FlatList
            data={medias}
            keyExtractor={(item) => item.id}
            numColumns={3}
            renderItem={renderMediaItem}
            scrollEnabled={false}
            columnWrapperStyle={styles.mediaRow}
            contentContainerStyle={{ gap: 8 }}
          />

          <View style={[styles.previewWrap, { backgroundColor: isDark ? '#141414' : '#f7f8fb', borderColor: isDark ? '#2a2a2a' : '#ececf2' }]}>
            <Text style={[styles.previewTitle, { color: isDark ? '#ddd' : '#444' }]}>Preview</Text>
            <Text style={[styles.previewText, { color: isDark ? '#aaa' : '#666' }]} numberOfLines={2}>
              {content.trim() || 'Chưa có nội dung văn bản'}
            </Text>
            <Text style={[styles.previewMeta, { color: isDark ? '#888' : '#888' }]}>Media đã chọn: {medias.length}</Text>
          </View>
        </View>
      )}

      <View style={[styles.toolbar, { borderTopColor: isDark ? '#252525' : '#ececec', backgroundColor: isDark ? '#0f0f0f' : '#fff' }]}>
        <TouchableOpacity style={styles.toolBtn} onPress={openCamera}>
          <Ionicons name="camera-outline" size={20} color="#0084ff" />
          <Text style={[styles.toolText, { color: isDark ? '#ddd' : '#333' }]}>Camera</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.toolBtn} onPress={openGallery}>
          <Ionicons name="images-outline" size={20} color="#0084ff" />
          <Text style={[styles.toolText, { color: isDark ? '#ddd' : '#333' }]}>Thư viện</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.toolBtn} onPress={() => Alert.alert('Emoji', 'Sẽ bổ sung emoji picker ở bước tiếp theo.') }>
          <Ionicons name="happy-outline" size={20} color="#0084ff" />
          <Text style={[styles.toolText, { color: isDark ? '#ddd' : '#333' }]}>Emoji</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={showPrivacyModal} transparent animationType="fade" onRequestClose={() => setShowPrivacyModal(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalDismiss} activeOpacity={1} onPress={() => setShowPrivacyModal(false)} />
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#171717' : '#fff' }]}>
            <Text style={[styles.modalTitle, { color: isDark ? '#fff' : '#111' }]}>Chọn quyền riêng tư</Text>
            {PRIVACY_OPTIONS.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={styles.privacyOption}
                onPress={() => {
                  setPrivacy(item.key);
                  setShowPrivacyModal(false);
                }}
              >
                <Ionicons name={item.icon} size={18} color={privacy === item.key ? '#0084ff' : isDark ? '#aaa' : '#666'} />
                <Text style={[styles.privacyOptionText, { color: privacy === item.key ? '#0084ff' : isDark ? '#ddd' : '#333' }]}>{item.label}</Text>
                {privacy === item.key && <Ionicons name="checkmark" size={18} color="#0084ff" />}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    height: 52,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  postBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  postBtnText: {
    color: '#0084ff',
    fontWeight: '700',
    fontSize: 15,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 10,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 5,
  },
  privacyChip: {
    alignSelf: 'flex-start',
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  privacyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  contentInput: {
    minHeight: 140,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: 'top',
  },
  mediaSection: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 12,
  },
  mediaRow: {
    gap: 8,
  },
  mediaItemWrap: {
    width: '31.5%',
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#ddd',
    position: 'relative',
  },
  mediaThumb: {
    width: '100%',
    height: '100%',
  },
  videoBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  removeMediaBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewWrap: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  previewTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  previewText: {
    fontSize: 13,
    lineHeight: 18,
  },
  previewMeta: {
    marginTop: 6,
    fontSize: 11,
  },
  toolbar: {
    marginTop: 'auto',
    borderTopWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  toolBtn: {
    alignItems: 'center',
    gap: 4,
  },
  toolText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalDismiss: {
    ...StyleSheet.absoluteFillObject,
  },
  modalCard: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  privacyOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  privacyOptionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
});
