import { conversationService } from '@/src/services/conversationService';
import { relationshipService } from '@/src/services/relationshipService';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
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

export default function CreateGroupScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'recent' | 'contacts'>('recent');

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
          }
          return {
            id: friend._id,
            name: activeNickname || `${friend.firstName} ${friend.lastName}`,
            avatar: friend.avatar || `https://ui-avatars.com/api/?name=${friend.username}&background=random`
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

  const toggleFriend = (id: string) => {
    setSelectedFriends(prev =>
      prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]
    );
  };

  const handleCreateGroup = async () => {
    if (selectedFriends.length === 0) return;
    try {
      setCreating(true);
      const res = await conversationService.createGroup(selectedFriends, groupName.trim() || undefined);
      const newConversation = res?.data || res;
      if (newConversation && newConversation._id) {
        router.replace({
          pathname: `/(tabs)/messages/${newConversation._id}`,
          params: {
            name: newConversation.name || groupName.trim() || 'Nhóm mới',
            avatar: newConversation.avatar || 'https://ui-avatars.com/api/?name=Group&background=random',
          }
        } as any);
      } else {
        throw new Error('Dữ liệu nhóm không hợp lệ');
      }
    } catch (e: any) {
      console.log('Error createGroup', e);
      appAlert('Lỗi', e?.response?.data?.message || e.message || 'Không thể tạo nhóm chat.');
    } finally {
      setCreating(false);
    }
  };

  const filteredFriends = useMemo(() => {
    if (!searchQuery.trim()) return friends;
    const lowerQuery = searchQuery.toLowerCase();
    return friends.filter(f => f.name.toLowerCase().includes(lowerQuery));
  }, [friends, searchQuery]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: isDark ? '#1a1a1a' : '#fff', borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => router.back()} disabled={creating}>
            <Ionicons name="arrow-back" size={24} color={isDark ? '#fff' : '#000'} />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>Nhóm mới</Text>
            <Text style={styles.headerSubtitle}>Đã chọn: {selectedFriends.length}</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity 
            disabled={selectedFriends.length === 0 || creating} 
            onPress={handleCreateGroup}
            style={[styles.createButton, { opacity: selectedFriends.length === 0 ? 0.5 : 1 }]}
          >
            {creating ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
             <Ionicons name="arrow-forward" size={20} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Set Group Name & Avatar */}
      <View style={[styles.groupMetaSection, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
        <TouchableOpacity style={styles.cameraIconContainer}>
           <Ionicons name="camera" size={24} color="#666" />
        </TouchableOpacity>
        <TextInput
          style={[styles.groupNameInput, { color: isDark ? '#fff' : '#000' }]}
          placeholder="Đặt tên nhóm"
          placeholderTextColor="#999"
          value={groupName}
          onChangeText={setGroupName}
        />
      </View>

      {/* Search Input */}
      <View style={[styles.searchSection, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
        <View style={styles.searchBoxInput}>
          <Ionicons name="search" size={18} color="#999" />
          <TextInput
            style={[styles.searchInput, { color: isDark ? '#fff' : '#000' }]}
            placeholder="Tìm tên hoặc số điện thoại"
            placeholderTextColor="#999"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabsSection}>
         <TouchableOpacity 
           style={[styles.tabButton, activeTab === 'recent' && styles.tabButtonActive]}
           onPress={() => setActiveTab('recent')}
         >
           <Text style={[styles.tabText, activeTab === 'recent' && styles.tabTextActive, { color: isDark ? (activeTab === 'recent' ? '#fff' : '#999') : (activeTab === 'recent' ? '#000' : '#888') }]}>GẦN ĐÂY</Text>
         </TouchableOpacity>
         <TouchableOpacity 
           style={[styles.tabButton, activeTab === 'contacts' && styles.tabButtonActive]}
           onPress={() => setActiveTab('contacts')}
         >
           <Text style={[styles.tabText, activeTab === 'contacts' && styles.tabTextActive, { color: isDark ? (activeTab === 'contacts' ? '#fff' : '#999') : (activeTab === 'contacts' ? '#000' : '#888') }]}>DANH BẠ</Text>
         </TouchableOpacity>
      </View>

      {/* Selected Friends Horizontal List (Optional, but useful to keep) */}
      <View style={{ backgroundColor: isDark ? '#000' : '#f5f5f5' }}>
        {selectedFriends.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectedRow}>
            {friends.filter(f => selectedFriends.includes(f.id)).map(friend => (
              <View key={friend.id} style={styles.selectedRowItem}>
                <Image source={{ uri: friend.avatar }} style={styles.selectedRowAvatar} />
                <TouchableOpacity style={styles.selectedRemoveIcon} onPress={() => toggleFriend(friend.id)}>
                   <Ionicons name="close-circle" size={16} color="#ff3b30" />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#0084ff" />
        </View>
      ) : (
        <ScrollView style={{ flex: 1, backgroundColor: isDark ? '#000' : '#fff' }}>
          {filteredFriends.map(friend => (
            <TouchableOpacity
              key={friend.id}
              style={styles.friendItem}
              onPress={() => toggleFriend(friend.id)}
              activeOpacity={0.7}
            >
              <Image source={{ uri: friend.avatar }} style={styles.avatar} />
              <View style={styles.friendInfo}>
                <Text style={[styles.friendName, { color: isDark ? '#fff' : '#000' }]} numberOfLines={1}>
                  {friend.name}
                </Text>
                <Text style={styles.friendDate} numberOfLines={1}>1 ngày trước</Text>
              </View>
              <View style={[styles.radio, selectedFriends.includes(friend.id) && styles.radioActive]}>
                {selectedFriends.includes(friend.id) && <Ionicons name="checkmark" size={14} color="#fff" />}
              </View>
            </TouchableOpacity>
          ))}
          {filteredFriends.length === 0 && (
            <Text style={{ textAlign: 'center', marginTop: 20, color: isDark ? '#666' : '#999' }}>
               Không tìm thấy bạn bè
            </Text>
          )}
        </ScrollView>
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
    marginLeft: 16,
  },
  headerTitle: { fontSize: 18, fontWeight: '500' },
  headerSubtitle: { fontSize: 13, color: '#666', marginTop: 2 },
  headerRight: {
    paddingLeft: 10,
  },
  createButton: { 
    backgroundColor: '#0084ff', 
    width: 36, 
    height: 36, 
    borderRadius: 18, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  
  groupMetaSection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cameraIconContainer: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  groupNameInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },

  searchSection: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  searchBoxInput: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 6,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 15,
  },

  tabsSection: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e5e5',
  },
  tabButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  tabButtonActive: {
    borderBottomWidth: 2,
    borderBottomColor: '#000',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    fontWeight: '700',
  },

  selectedRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  selectedRowItem: {
    position: 'relative',
    marginRight: 12,
  },
  selectedRowAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  selectedRemoveIcon: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#fff',
    borderRadius: 10,
  },

  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    marginRight: 12,
  },
  friendInfo: {
    flex: 1,
  },
  friendName: { fontSize: 16, fontWeight: '500' },
  friendDate: { fontSize: 13, color: '#888', marginTop: 2 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ccc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioActive: {
    backgroundColor: '#0084ff',
    borderColor: '#0084ff',
    borderWidth: 0,
  },
});
