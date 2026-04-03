import { conversationService } from '@/src/services/conversationService';
import { chatSocket } from '@/src/socket/chat.socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ChatInfoScreen() {
  const router = useRouter();
  const { conversationId, name, avatar } = useLocalSearchParams<any>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { user } = useAuthStore();

  const [conversation, setConversation] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  const [isNicknameModalVisible, setNicknameModalVisible] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');

  const [isPinned, setIsPinned] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [isCallNotifEnabled, setIsCallNotifEnabled] = useState(true);

  useEffect(() => {
    if (conversationId) {
      conversationService.getById(conversationId).then(info => {
        const actualInfo = info?.data ? info.data : info;
        setConversation(actualInfo);
      }).catch(err => console.error(err));
      
      // Listen to nickname changes
      const handleNicknameUpdate = (data: any) => {
        if (data.conversationId === conversationId) {
          setConversation((prev: any) => {
            if (!prev) return prev;
            return {
               ...prev,
               participants: prev.participants.map((p: any) => 
                 p.user._id === data.targetUserId ? { ...p, nickname: data.nickname } : p
               )
            };
          });
        }
      };

      chatSocket.onConversationNicknameUpdated(handleNicknameUpdate);

      return () => {
         chatSocket.offConversationNicknameUpdated(handleNicknameUpdate);
      };
    }
  }, [conversationId]);

  const otherParticipant = conversation?.participants?.find((p: any) => p.user._id !== user?._id);
  const activeNickname = otherParticipant?.nickname;
  const targetUserId = otherParticipant?.user?._id;

  // Ưu tiên dùng activeNickname (từ API mới nhất), nếu chưa load xong API thì dùng cái `name` truyền từ router sang (nghĩa là đã bao gồm cả nickname sẵn). KHÔNG hardcode.
  const defaultName = activeNickname || name || (otherParticipant?.user ? `${otherParticipant.user.firstName} ${otherParticipant.user.lastName}` : 'Đang tải...');
  const defaultAvatar = avatar || otherParticipant?.user?.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=default';

  const handleChangeNickname = () => {
    if (!targetUserId) {
      Alert.alert('Lỗi', 'Không tìm thấy thông tin người dùng.');
      return;
    }
    setIsLoading(true);
    chatSocket.changeNickname({
      conversationId,
      targetUserId,
      nickname: nicknameInput.trim(),
    }, (res: any) => {
      setIsLoading(false);
      setNicknameModalVisible(false);
      if (res && !res.success) {
        Alert.alert('Lỗi', res.error || 'Cập nhật biệt danh thất bại.');
      }
    });
  };

  const handleDeleteConversation = () => {
    Alert.alert(
      'Xóa lịch sử trò chuyện',
      'Bạn có chắc chắn muốn xóa toàn bộ lịch sử trò chuyện này không? Hành động này không thể hoàn tác.',
      [
        { text: 'Hủy', style: 'cancel' },
        { 
          text: 'Xóa', 
          style: 'destructive',
          onPress: () => {
            chatSocket.deleteConversation(conversationId, (res: any) => {
              if (res && !res.success) {
                Alert.alert('Lỗi', res.error || 'Xóa cuộc trò chuyện thất bại.');
              } else {
                // Return to messages list and remove this screen from history
                router.dismissAll();
                router.replace('/(tabs)/messages');
              }
            });
          }
        }
      ]
    );
  };

  // Colors
  const bgColor = isDark ? '#000' : '#f4f5f7';
  const sectionBg = isDark ? '#1a1a1a' : '#fff';
  const textColor = isDark ? '#fff' : '#000';
  const subTextColor = isDark ? '#aaa' : '#888';
  const separatorColor = isDark ? '#333' : '#e5e5e5';

  const renderOption = (
    icon: string, 
    label: string, 
    onPress?: () => void, 
    isDanger: boolean = false, 
    rightElement?: React.ReactNode,
    subLabel?: string
  ) => (
    <TouchableOpacity 
      style={[styles.optionItem, { backgroundColor: sectionBg, borderBottomColor: separatorColor }]} 
      onPress={onPress}
      disabled={!onPress && !rightElement}
      activeOpacity={0.7}
    >
      <Ionicons name={icon as any} size={24} color={isDanger ? '#ff3b30' : (isDark ? '#aaa' : '#666')} style={styles.optionIcon} />
      <View style={styles.optionTextContainer}>
        <Text style={[styles.optionLabel, { color: isDanger ? '#ff3b30' : textColor }]}>{label}</Text>
        {subLabel && <Text style={[styles.optionSubLabel, { color: subTextColor }]}>{subLabel}</Text>}
      </View>
      {rightElement ? rightElement : (
        !isDanger && <Ionicons name="chevron-forward" size={20} color={subTextColor} />
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: '#0084ff' }]}>
        <TouchableOpacity style={styles.headerBackButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tùy chọn</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Profile Section */}
        <View style={[styles.profileSection, { backgroundColor: sectionBg }]}>
          <Image source={{ uri: defaultAvatar }} style={styles.profileImage} />
          <Text style={[styles.profileName, { color: textColor }]}>{defaultName}</Text>
          
          {/* Quick Actions */}
          <View style={styles.quickActionsContainer}>
            <TouchableOpacity style={styles.quickActionItem}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="search-outline" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Tìm{'\n'}tin nhắn</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.quickActionItem}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="person-outline" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Trang{'\n'}cá nhân</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.quickActionItem}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="color-palette-outline" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Đổi{'\n'}hình nền</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.quickActionItem}>
              <View style={[styles.quickActionIconBg, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
                <Ionicons name="notifications-outline" size={22} color={textColor} />
              </View>
              <Text style={[styles.quickActionText, { color: textColor }]}>Tắt{'\n'}thông báo</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 1: Naming & Diary */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderOption('pencil-outline', 'Đổi tên gợi nhớ', () => {
             setNicknameInput(activeNickname || '');
             setNicknameModalVisible(true);
          })}
          {renderOption('time-outline', 'Nhật ký chung', () => {})}
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 2: Media & Files */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          <TouchableOpacity style={[styles.optionItem, { borderBottomWidth: 0, justifyContent: 'space-between' }]} onPress={() => {}}>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <Ionicons name="image-outline" size={24} color={isDark ? '#aaa' : '#666'} style={styles.optionIcon} />
              <Text style={[styles.optionLabel, { color: textColor }]}>Ảnh, file, link</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={subTextColor} />
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mediaPreviewContainer}>
            {[1, 2, 3, 4].map((item) => (
              <View key={item} style={[styles.mediaPlaceholder, { backgroundColor: isDark ? '#333' : '#e0e0e0' }]}>
                <Ionicons name="image" size={24} color={isDark ? '#666' : '#aaa'} />
              </View>
            ))}
            <TouchableOpacity style={[styles.mediaMoreButton, { backgroundColor: isDark ? '#333' : '#f0f0f0' }]}>
              <Ionicons name="arrow-forward" size={24} color="#0084ff" />
            </TouchableOpacity>
          </ScrollView>
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 3: Groups */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderOption('people-outline', `Tạo nhóm với ${defaultName}`, () => {})}
          {renderOption('person-add-outline', `Thêm ${defaultName} vào nhóm`, () => {})}
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 4: Settings & Preferences */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg }]}>
          {renderOption('albums-outline', 'Mục hiển thị', () => {}, false, undefined, 'Ưu tiên')}
          {renderOption('pin-outline', 'Ghim trò chuyện', undefined, false, 
            <Switch value={isPinned} onValueChange={setIsPinned} />
          )}
          {renderOption('eye-off-outline', 'Ẩn trò chuyện', undefined, false, 
            <Switch value={isHidden} onValueChange={setIsHidden} />
          )}
          {renderOption('call-outline', 'Báo cuộc gọi đến', undefined, false, 
            <Switch value={isCallNotifEnabled} onValueChange={setIsCallNotifEnabled} />
          )}
          {renderOption('settings-outline', 'Cài đặt cá nhân', () => {})}
        </View>

        <View style={styles.sectionSpacing} />

        {/* Section 5: Danger Zone */}
        <View style={[styles.sectionBlock, { backgroundColor: sectionBg, marginBottom: 40 }]}>
          {renderOption('warning-outline', 'Báo xấu', () => {})}
          {renderOption('ban-outline', 'Quản lý chặn', () => {})}
          {renderOption('pie-chart-outline', 'Dung lượng trò chuyện', () => {})}
          {renderOption('trash-outline', 'Xóa lịch sử trò chuyện', handleDeleteConversation, true)}
        </View>
      </ScrollView>

      {/* Nickname Modal */}
      <Modal visible={isNicknameModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: sectionBg }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Đổi tên gợi nhớ</Text>
            <Text style={[styles.modalSubtitle, { color: subTextColor }]}>Bạn chỉ có thể đổi tên gợi nhớ người này ở phía bạn. (Tên gợi nhớ cũng là biệt danh của họ đối chiếu trên thiết bị của bạn)</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor }]}
              value={nicknameInput}
              onChangeText={setNicknameInput}
              placeholder="Nhập tên gợi nhớ/biệt danh"
              placeholderTextColor={subTextColor}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButton} onPress={() => setNicknameModalVisible(false)} disabled={isLoading}>
                <Text style={styles.modalButtonCancel}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalButton} onPress={handleChangeNickname} disabled={isLoading}>
                {isLoading ? <ActivityIndicator size="small" color="#0084ff" /> : <Text style={styles.modalButtonSave}>Lưu</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  headerBackButton: {
    padding: 8,
    width: 44,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  profileSection: {
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 20,
  },
  profileImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
    marginBottom: 12,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 20,
  },
  quickActionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    width: '100%',
    paddingHorizontal: 20,
  },
  quickActionItem: {
    alignItems: 'center',
    width: 70,
  },
  quickActionIconBg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickActionText: {
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
  },
  sectionSpacing: {
    height: 8,
  },
  sectionBlock: {
    paddingVertical: 0,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionIcon: {
    width: 38,
  },
  optionTextContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  optionLabel: {
    fontSize: 16,
  },
  optionSubLabel: {
    fontSize: 13,
    marginTop: 2,
  },
  mediaPreviewContainer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    flexDirection: 'row',
  },
  mediaPlaceholder: {
    width: 65,
    height: 65,
    borderRadius: 8,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaMoreButton: {
    width: 65,
    height: 65,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 13,
    marginBottom: 16,
  },
  modalInput: {
    padding: 12,
    borderRadius: 8,
    fontSize: 16,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  modalButton: {
    marginLeft: 20,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  modalButtonCancel: {
    color: '#888',
    fontSize: 16,
    fontWeight: '600',
  },
  modalButtonSave: {
    color: '#0084ff',
    fontSize: 16,
    fontWeight: '600',
  },
});
