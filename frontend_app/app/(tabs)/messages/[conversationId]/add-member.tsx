import { conversationService } from '@/src/services/conversationService';
import { relationshipService } from '@/src/services/relationshipService';
import { chatSocket } from '@/src/socket/chat.socket';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useColorScheme,
    View,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Friend {
  id: string;
  name: string;
  avatar: string;
}

export default function AddMemberScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams<any>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [friends, setFriends] = useState<Friend[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [searchText, setSearchText] = useState('');

  const fetchData = async () => {
    if (!conversationId) return;
    setLoading(true);

    try {
      const [friendsData, convRes] = await Promise.all([
        relationshipService.getFriends(),
        conversationService.getById(String(conversationId)),
      ]);

      const conversation = convRes?.data ? convRes.data : convRes;
      const activeMemberIds = new Set(
        (conversation?.participants || [])
          .filter((p: any) => !p?.leftAt && !p?.kickedAt)
          .map((p: any) => String(p?.user?._id || p?.user || ''))
      );

      const formattedFriends: Friend[] = (Array.isArray(friendsData) ? friendsData : [])
        .map((friend: any) => ({
          id: String(friend._id),
          name: `${friend.firstName || ''} ${friend.lastName || ''}`.trim() || friend.username || 'Người dùng',
          avatar: friend.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(friend.username || 'User')}&background=random`,
        }))
        .filter((friend: Friend) => !activeMemberIds.has(friend.id));

      setFriends(formattedFriends);
    } catch (error: any) {
      appAlert('Lỗi', error?.message || 'Không thể tải dữ liệu thêm thành viên.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [conversationId]);

  const filteredFriends = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) return friends;
    return friends.filter((item) => item.name.toLowerCase().includes(query));
  }, [friends, searchText]);

  const toggleSelect = (friendId: string) => {
    setSelectedIds((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId]
    );
  };

  const handleSubmit = async () => {
    if (!conversationId || selectedIds.length === 0) return;

    setSubmitting(true);

    let addedCount = 0;
    let requestedCount = 0;
    const failedUsers: string[] = [];

    for (const userId of selectedIds) {
      const res: any = await new Promise((resolve) => {
        chatSocket.addMember(String(conversationId), userId, (result: any) => resolve(result));
      });

      if (!res || res.success === false) {
        const failedUser = friends.find((f) => f.id === userId)?.name || 'Không rõ';
        failedUsers.push(failedUser);
        continue;
      }

      if (res.requireApproval) {
        requestedCount += 1;
      } else {
        addedCount += 1;
      }
    }

    setSubmitting(false);

    if (failedUsers.length > 0) {
      appAlert(
        'Thêm thành viên chưa hoàn tất',
        `Đã thêm: ${addedCount}\nĐã gửi duyệt: ${requestedCount}\nThất bại: ${failedUsers.length}`
      );
    } else {
      appAlert(
        'Thành công',
        `Đã thêm trực tiếp: ${addedCount}\nĐã gửi yêu cầu duyệt: ${requestedCount}`
      );
    }

    router.back();
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      <View style={[styles.header, { borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerButton} disabled={submitting}>
          <Ionicons name="arrow-back" size={24} color={isDark ? '#fff' : '#000'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>Thêm thành viên</Text>
        <TouchableOpacity
          onPress={handleSubmit}
          disabled={selectedIds.length === 0 || submitting}
          style={[styles.submitButton, { opacity: selectedIds.length === 0 || submitting ? 0.5 : 1 }]}
        >
          {submitting ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="checkmark" size={22} color="#fff" />}
        </TouchableOpacity>
      </View>

      <View style={[styles.searchWrap, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
        <View style={[styles.searchBox, { backgroundColor: isDark ? '#2a2a2a' : '#f0f0f0' }]}>
          <Ionicons name="search" size={18} color="#999" />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Tìm bạn bè"
            placeholderTextColor="#999"
            style={[styles.searchInput, { color: isDark ? '#fff' : '#000' }]}
          />
        </View>
      </View>

      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color="#0084ff" />
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }}>
          {filteredFriends.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.itemRow}
              onPress={() => toggleSelect(item.id)}
              activeOpacity={0.75}
            >
              <Image source={{ uri: item.avatar }} style={styles.avatar} />
              <Text style={[styles.itemName, { color: isDark ? '#fff' : '#111' }]} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={[styles.checkbox, selectedIds.includes(item.id) && styles.checkboxActive]}>
                {selectedIds.includes(item.id) ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
              </View>
            </TouchableOpacity>
          ))}

          {filteredFriends.length === 0 ? (
            <Text style={[styles.emptyText, { color: isDark ? '#888' : '#777' }]}>Không có bạn bè phù hợp để thêm.</Text>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    paddingHorizontal: 12,
  },
  headerButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  submitButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0084ff',
  },
  searchWrap: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchBox: {
    height: 40,
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 15,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  itemName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#bbb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: '#0084ff',
    borderColor: '#0084ff',
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 22,
    fontSize: 14,
  },
});
