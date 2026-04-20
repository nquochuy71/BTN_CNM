import { ChatUploadFile, chatUploadService } from '@/src/services/chatUploadService';
import { conversationService } from '@/src/services/conversationService';
import { relationshipService } from '@/src/services/relationshipService';
import { chatSocket } from '@/src/socket/chat.socket';
import { emitConversationCreated } from '@/src/socket/message-emitter';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { buildFallbackUploadFileName, normalizePickerMimeType } from '@/src/utils/uploadMime';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Friend {
  id: string;
  name: string;
  avatar: string;
  phone?: string;
  lastInteractionAt?: string;
}

const getTimestamp = (value?: string) => {
  const ts = value ? new Date(value).getTime() : 0;
  return Number.isFinite(ts) ? ts : 0;
};

const formatRelativeTime = (value?: string) => {
  const ts = getTimestamp(value);
  if (!ts) return 'Gần đây';

  const diffMs = Date.now() - ts;
  if (diffMs <= 0) return 'Vừa xong';

  const minutes = Math.floor(diffMs / (1000 * 60));
  if (minutes < 60) {
    return `${Math.max(1, minutes)} phút trước`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} giờ trước`;
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days} ngày trước`;
  }

  const date = new Date(ts);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
};

const normalizeUploadMimeType = (asset: any) => {
  return normalizePickerMimeType(asset);
};

const buildUploadFileName = (asset: any) => {
  return buildFallbackUploadFileName('group-avatar', asset, {
    fallbackExtension: 'jpg',
  });
};

export default function CreateGroupScreen() {
  const router = useRouter();
  const { preselectUserId } = useLocalSearchParams<{ preselectUserId?: string | string[] }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const preselectedFriendId = useMemo(() => {
    const rawValue = Array.isArray(preselectUserId) ? preselectUserId[0] : preselectUserId;
    return rawValue ? String(rawValue) : '';
  }, [preselectUserId]);

  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'recent' | 'contacts'>('recent');
  const [groupAvatarUri, setGroupAvatarUri] = useState('');
  const [groupAvatarFile, setGroupAvatarFile] = useState<ChatUploadFile | null>(null);

  const backgroundColor = isDark ? '#000' : '#f2f2f2';
  const sectionBgColor = isDark ? '#101113' : '#fff';
  const textColor = isDark ? '#fff' : '#111';
  const secondaryTextColor = isDark ? '#9ba1ab' : '#7f8792';
  const borderColor = isDark ? '#23252a' : '#e1e3e7';
  const searchBgColor = isDark ? '#1d2026' : '#eef0f2';

  const fetchFriends = async () => {
    try {
      setLoading(true);
      const [data, apiConvs] = await Promise.all([
        relationshipService.getFriends(),
        conversationService.getMyConversations().catch(() => [])
      ]);

      if (Array.isArray(data)) {
        const formattedContacts: Friend[] = data.map((friend: any) => {
          let activeNickname = undefined;
          if (apiConvs && apiConvs.length > 0) {
            const conv = apiConvs.find((c: any) =>
              c.type !== 'GROUP' && c.participants?.some((p: any) => String(p.user?._id) === String(friend._id))
            );
            if (conv) {
              const p = conv.participants.find((p: any) => String(p.user?._id) === String(friend._id));
              activeNickname = p?.nickname;
            }
            const lastInteractionAt = conv?.lastMessageAt || conv?.updatedAt || conv?.lastMessage?.createdAt;
            const fallbackName = `${friend.firstName} ${friend.lastName}`.trim() || friend.username || 'User';
            const avatarSeed = friend.username || fallbackName || 'User';

            return {
              id: friend._id,
              name: activeNickname || fallbackName,
              avatar: friend.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(avatarSeed)}&background=random`,
              phone: friend.phoneNumber || friend.phone || friend.username || '',
              lastInteractionAt,
            };
          }

          const fallbackName = `${friend.firstName} ${friend.lastName}`.trim() || friend.username || 'User';
          const avatarSeed = friend.username || fallbackName || 'User';
          return {
            id: friend._id,
            name: activeNickname || fallbackName,
            avatar: friend.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(avatarSeed)}&background=random`,
            phone: friend.phoneNumber || friend.phone || friend.username || '',
            lastInteractionAt: undefined,
          };
        });
        setFriends(formattedContacts);
      }
    } catch (e: any) {
      console.log('Error fetching friends:', e);
      appAlert('Lỗi', 'Không thể tải danh sách bạn bè.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFriends();
  }, []);

  useEffect(() => {
    if (!preselectedFriendId) {
      return;
    }

    setSelectedFriends(prev =>
      prev.includes(preselectedFriendId) ? prev : [...prev, preselectedFriendId]
    );
  }, [preselectedFriendId]);

  const toggleFriend = (id: string) => {
    setSelectedFriends(prev =>
      prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]
    );
  };

  const applyGroupAvatarViaSocket = (conversationId: string, avatarUrl: string) =>
    new Promise<void>((resolve, reject) => {
      chatSocket.changeGroupAvatar(conversationId, avatarUrl, (res: any) => {
        if (res && res.success === false) {
          reject(new Error(res.error || 'Không thể cập nhật ảnh nhóm qua socket.'));
          return;
        }
        resolve();
      });
    });

  const createGroupViaSocket = (memberIds: string[], groupNameValue?: string) =>
    new Promise<any>((resolve, reject) => {
      chatSocket.createGroup(
        {
          memberIds,
          groupName: groupNameValue,
        },
        (res: any) => {
          if (!res?.success) {
            reject(new Error(res?.error || 'Không thể tạo nhóm qua socket.'));
            return;
          }

          resolve(res?.conversation || res?.data || null);
        },
      );
    });

  const handlePickGroupAvatar = async () => {
    if (creating || isUploadingAvatar) return;

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        appAlert('Quyền truy cập', 'Bạn cần cấp quyền thư viện để chọn ảnh nhóm.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];
      const file: ChatUploadFile = {
        uri: asset.uri,
        name: buildUploadFileName(asset),
        type: normalizeUploadMimeType(asset),
      };

      setGroupAvatarUri(asset.uri);
      setGroupAvatarFile(file);
    } catch (error) {
      console.log('Error picking group avatar:', error);
      appAlert('Lỗi', 'Không thể chọn ảnh nhóm.');
    }
  };

  const handleCreateGroup = async () => {
    if (selectedFriends.length === 0 || creating) return;

    try {
      setCreating(true);
      const trimmedGroupName = groupName.trim();
      let createdConversation: any = null;

      if (chatSocket.isConnected()) {
        try {
          createdConversation = await createGroupViaSocket(selectedFriends, trimmedGroupName || undefined);
        } catch (socketCreateError) {
          console.log('Socket create-group failed, fallback to REST', socketCreateError);
        }
      }

      if (!createdConversation) {
        const res = await conversationService.createGroup(selectedFriends, trimmedGroupName || undefined);
        createdConversation = res?.data || res;
      }

      if (!(createdConversation && createdConversation._id)) {
        throw new Error('Dữ liệu nhóm không hợp lệ');
      }

      let finalAvatar = String(createdConversation.avatar || '').trim();

      if (groupAvatarFile) {
        let uploadedAvatarUrl = '';
        setIsUploadingAvatar(true);

        try {
          const uploadResult = await chatUploadService.uploadSingleFile(groupAvatarFile);
          uploadedAvatarUrl = String(uploadResult?.url || '').trim();

          if (uploadedAvatarUrl) {
            try {
              await applyGroupAvatarViaSocket(String(createdConversation._id), uploadedAvatarUrl);
            } catch {
              await conversationService.updateGroupAvatar(String(createdConversation._id), uploadedAvatarUrl);
            }

            finalAvatar = uploadedAvatarUrl;
          }
        } catch (avatarError) {
          console.log('Error upload/update group avatar', avatarError);
          appAlert('Lưu ý', 'Đã tạo nhóm nhưng chưa cập nhật được ảnh nhóm.');
        } finally {
          setIsUploadingAvatar(false);
        }
      }

      const normalizedConversation = {
        ...createdConversation,
        name: createdConversation.name || trimmedGroupName || 'Nhóm mới',
        avatar: finalAvatar,
        isGroup: true,
        type: 'GROUP',
      };

      emitConversationCreated(normalizedConversation);

      router.replace({
        pathname: `/(tabs)/messages/${createdConversation._id}`,
        params: {
          name: normalizedConversation.name,
          avatar: normalizedConversation.avatar || 'https://ui-avatars.com/api/?name=Group&background=random',
          isGroup: 'true',
        }
      } as any);
    } catch (e: any) {
      console.log('Error createGroup', e);
      appAlert('Lỗi', e?.response?.data?.message || e.message || 'Không thể tạo nhóm chat.');
    } finally {
      setCreating(false);
      setIsUploadingAvatar(false);
    }
  };

  const filteredFriends = useMemo(() => {
    if (!searchQuery.trim()) return friends;
    const lowerQuery = searchQuery.toLowerCase();
    return friends.filter(f =>
      f.name.toLowerCase().includes(lowerQuery) ||
      String(f.phone || '').toLowerCase().includes(lowerQuery)
    );
  }, [friends, searchQuery]);

  const displayedFriends = useMemo(() => {
    const cloned = [...filteredFriends];

    if (activeTab === 'recent') {
      return cloned.sort((a, b) => getTimestamp(b.lastInteractionAt) - getTimestamp(a.lastInteractionAt));
    }

    return cloned.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [filteredFriends, activeTab]);

  const canCreate = selectedFriends.length > 0 && !creating && !isUploadingAvatar;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]}>
      <View style={[styles.header, { backgroundColor, borderBottomColor: borderColor }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => router.back()} disabled={creating}>
            <Ionicons name="arrow-back" size={24} color={isDark ? '#fff' : '#000'} />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Text style={[styles.headerTitle, { color: textColor }]}>Nhóm mới</Text>
            <Text style={styles.headerSubtitle}>Đã chọn: {selectedFriends.length}</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            disabled={!canCreate}
            onPress={handleCreateGroup}
            style={styles.createButton}
          >
            {creating || isUploadingAvatar ? (
              <ActivityIndicator size="small" color="#0084ff" />
            ) : (
              <Text style={[styles.createText, { color: canCreate ? '#0084ff' : '#b9bec7' }]}>Tạo</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.groupMetaSection, { backgroundColor: sectionBgColor, borderBottomColor: borderColor }]}>
        <TouchableOpacity
          style={[styles.cameraIconContainer, { backgroundColor: searchBgColor }]}
          onPress={handlePickGroupAvatar}
          disabled={creating || isUploadingAvatar}
        >
          {groupAvatarUri ? (
            <Image source={{ uri: groupAvatarUri }} style={styles.groupAvatarPreview} />
          ) : (
            <Ionicons name="camera" size={24} color={secondaryTextColor} />
          )}
        </TouchableOpacity>
        <TextInput
          style={[styles.groupNameInput, { color: textColor, borderBottomColor: borderColor }]}
          placeholder="Đặt tên nhóm"
          placeholderTextColor="#999"
          value={groupName}
          onChangeText={setGroupName}
        />
      </View>

      <View style={[styles.searchSection, { backgroundColor: sectionBgColor }]}>
        <View style={[styles.searchBoxInput, { backgroundColor: searchBgColor }]}>
          <Ionicons name="search" size={18} color="#999" />
          <TextInput
            style={[styles.searchInput, { color: textColor }]}
            placeholder="Tìm tên hoặc số điện thoại"
            placeholderTextColor="#999"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <View style={[styles.searchSuffix, { borderColor: '#b6bcc4' }]}>
            <Text style={styles.searchSuffixText}>123</Text>
          </View>
        </View>
      </View>

      <View style={[styles.tabsSection, { backgroundColor: sectionBgColor, borderBottomColor: borderColor }]}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'recent' && styles.tabButtonActive, { borderBottomColor: textColor }]}
          onPress={() => setActiveTab('recent')}
        >
          <Text style={[styles.tabText, activeTab === 'recent' && styles.tabTextActive, { color: activeTab === 'recent' ? textColor : secondaryTextColor }]}>GẦN ĐÂY</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'contacts' && styles.tabButtonActive, { borderBottomColor: textColor }]}
          onPress={() => setActiveTab('contacts')}
        >
          <Text style={[styles.tabText, activeTab === 'contacts' && styles.tabTextActive, { color: activeTab === 'contacts' ? textColor : secondaryTextColor }]}>DANH BẠ</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={[styles.centerContainer, { backgroundColor: sectionBgColor }]}>
          <ActivityIndicator size="large" color="#0084ff" />
        </View>
      ) : (
        <FlatList
          data={displayedFriends}
          keyExtractor={(item) => item.id}
          style={[styles.list, { backgroundColor: sectionBgColor }]}
          contentContainerStyle={displayedFriends.length === 0 ? styles.emptyListContent : undefined}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const isSelected = selectedFriends.includes(item.id);
            const subtitle = activeTab === 'contacts' && item.phone
              ? item.phone
              : formatRelativeTime(item.lastInteractionAt);

            return (
              <TouchableOpacity
                style={[styles.friendItem, { borderBottomColor: borderColor }]}
                onPress={() => toggleFriend(item.id)}
                activeOpacity={0.7}
              >
                <Image source={{ uri: item.avatar }} style={styles.avatar} />
                <View style={styles.friendInfo}>
                  <Text style={[styles.friendName, { color: textColor }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.friendDate, { color: secondaryTextColor }]} numberOfLines={1}>
                    {subtitle}
                  </Text>
                </View>
                <View style={[styles.radio, { borderColor: secondaryTextColor }, isSelected && styles.radioActive]}>
                  {isSelected ? <Ionicons name="checkmark" size={15} color="#fff" /> : null}
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: secondaryTextColor }]}>Không tìm thấy bạn bè</Text>
          }
        />
      )}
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
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitleContainer: {
    marginLeft: 14,
  },
  headerTitle: { fontSize: 18, fontWeight: '600' },
  headerSubtitle: { fontSize: 13, color: '#666', marginTop: 2 },
  headerRight: {
    paddingLeft: 10,
  },
  createButton: {
    minWidth: 40,
    minHeight: 32,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  createText: {
    fontSize: 17,
    fontWeight: '600',
  },

  groupMetaSection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  cameraIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    overflow: 'hidden',
  },
  groupAvatarPreview: {
    width: 50,
    height: 50,
  },
  groupNameInput: {
    flex: 1,
    fontSize: 17,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },

  searchSection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  searchBoxInput: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 46,
    borderRadius: 10,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 16,
  },
  searchSuffix: {
    minWidth: 36,
    height: 26,
    borderWidth: 1,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  searchSuffixText: {
    color: '#8b9199',
    fontSize: 12,
    fontWeight: '600',
  },

  tabsSection: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  tabButtonActive: {
    borderBottomWidth: 2,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
  },
  tabTextActive: {
    fontWeight: '700',
  },

  list: { flex: 1 },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginRight: 12,
  },
  friendInfo: {
    flex: 1,
  },
  friendName: { fontSize: 16, fontWeight: '500' },
  friendDate: { fontSize: 14, marginTop: 2 },
  radio: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioActive: {
    backgroundColor: '#0084ff',
    borderColor: '#0084ff',
  },
  emptyListContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 15,
  },
});
