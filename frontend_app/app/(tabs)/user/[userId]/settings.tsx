import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Platform,
  Alert,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../../../../src/store/useAuthStore';
import { friendSocket, socketCore } from '../../../../src/socket';
import * as SecureStore from 'expo-secure-store';

export default function UserSettingsScreen() {
  const router = useRouter();
  const { userId } = useLocalSearchParams();
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { user: currentUser } = useAuthStore();

  const [profileUser, setProfileUser] = useState<any>(null);
  const [relationStatus, setRelationStatus] = useState<'NONE' | 'FRIEND' | 'SENT' | 'RECEIVED'>('NONE');
  const [actionLoading, setActionLoading] = useState(false);
  const [notifyEnabled, setNotifyEnabled] = useState(true);
  const [bestFriend, setBestFriend] = useState(false);
  const [blockMyActivity, setBlockMyActivity] = useState(false);
  const [hideTheirActivity, setHideTheirActivity] = useState(false);

  // Connect socket once (for real-time updates on settings screen)
  useEffect(() => {
    if (!currentUser) return;
    const connectSocket = async () => {
      const token = await SecureStore.getItemAsync('access_token');
      socketCore.connect(currentUser._id, token || '');
    };
    connectSocket();
  }, [currentUser]);

  // Listen to socket events for real-time relationship updates
  useEffect(() => {
    if (!currentUser || !userId) return;
    const targetId = userId as string;

    const handleFriendsUpdate = (friends: any[]) => {
      if (Array.isArray(friends)) {
        const isFriend = friends.some((f: any) => String(f._id) === String(targetId));
        if (isFriend) setRelationStatus('FRIEND');
        else setRelationStatus(prev => prev === 'FRIEND' ? 'NONE' : prev);
      }
    };

    const handleSentUpdate = (sent: any[]) => {
      if (Array.isArray(sent)) {
        const isSent = sent.some((f: any) => String(f._id) === String(targetId));
        if (isSent) setRelationStatus('SENT');
        else setRelationStatus(prev => prev === 'SENT' ? 'NONE' : prev);
      }
    };

    const handleReceivedUpdate = (received: any[]) => {
      if (Array.isArray(received)) {
        const isReceived = received.some((f: any) => String(f._id) === String(targetId));
        if (isReceived) setRelationStatus('RECEIVED');
        else setRelationStatus(prev => prev === 'RECEIVED' ? 'NONE' : prev);
      }
    };

    friendSocket.onFriendsListUpdate(handleFriendsUpdate);
    friendSocket.onSentListUpdate(handleSentUpdate);
    friendSocket.onReceivedListUpdate(handleReceivedUpdate);

    return () => {
      friendSocket.offFriendsListUpdate(handleFriendsUpdate);
      friendSocket.offSentListUpdate(handleSentUpdate);
      friendSocket.offReceivedListUpdate(handleReceivedUpdate);
    };
  }, [currentUser, userId]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const targetId = userId as string;
        if (!targetId) return;

        const { userService } = require('../../../../src/services/userService');
        const userRes = await userService.getById(targetId);
        setProfileUser(userRes);

        if (currentUser) {
          const { relationshipService } = require('../../../../src/services/relationshipService');
          const [friends, sent, received] = await Promise.all([
            relationshipService.getFriends(),
            relationshipService.getSentRequests(),
            relationshipService.getReceivedRequests(),
          ]);

          if (friends.some((f: any) => f._id === targetId)) {
            setRelationStatus('FRIEND');
          } else if (sent.some((f: any) => f._id === targetId)) {
            setRelationStatus('SENT');
          } else if (received.some((f: any) => f._id === targetId)) {
            setRelationStatus('RECEIVED');
          } else {
            setRelationStatus('NONE');
          }
        }
      } catch (error) {
        console.error('Error fetching settings data:', error);
      }
    };
    fetchData();
  }, [userId, currentUser]);

  const displayName = profileUser
    ? (`${profileUser.lastName || ''} ${profileUser.firstName || ''}`.trim() || profileUser.username)
    : 'Đang tải...';

  const handleUnfriend = () => {
    appAlert(
      'Xóa bạn',
      `Bạn có chắc chắn muốn xóa ${displayName} khỏi danh sách bạn bè?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            if (!currentUser || !profileUser) return;
            // Xóa bạn qua socket để real-time cập nhật cho cả 2 phía
            setRelationStatus('NONE'); // Optimistic UI
            friendSocket.emitUnfriend(String(currentUser._id), String(profileUser._id));
            router.back();
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#f5f5f5' }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 10 : 0) + 10, backgroundColor: '#0084ff' }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBackBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{displayName}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Section 1: Basic options */}
        <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          <TouchableOpacity style={styles.menuItem}>
            <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000' }]}>Thông tin</Text>
          </TouchableOpacity>
          <View style={styles.separator} />
          <TouchableOpacity style={styles.menuItem}>
            <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000' }]}>Đổi tên gợi nhớ</Text>
          </TouchableOpacity>
          
          {relationStatus === 'FRIEND' && (
            <>
              <View style={styles.separator} />
              <View style={styles.menuItemRow}>
                <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000' }]}>Đánh dấu bạn thân</Text>
                <Switch
                  value={bestFriend}
                  onValueChange={setBestFriend}
                  trackColor={{ false: '#ccc', true: '#0084ff' }}
                />
              </View>
              <View style={styles.separator} />
              <TouchableOpacity style={styles.menuItem}>
                <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000' }]}>Giới thiệu cho bạn bè</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {relationStatus === 'FRIEND' && (
          <>
            {/* Section 2: Notifications */}
            <Text style={[styles.sectionTitle, { color: '#0084ff' }]}>Thông báo</Text>
            <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
              <View style={styles.menuItemRow}>
                <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000', flex: 1 }]}>
                  Nhận thông báo về hoạt động mới của người này
                </Text>
                <Switch
                  value={notifyEnabled}
                  onValueChange={setNotifyEnabled}
                  trackColor={{ false: '#ccc', true: '#0084ff' }}
                />
              </View>
            </View>

            {/* Section 3: Block & Hide */}
            <Text style={[styles.sectionTitle, { color: '#0084ff' }]}>Chặn và ẩn khỏi nhật ký</Text>
            <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
              <View style={styles.menuItemRow}>
                <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000' }]}>Chặn xem hoạt động của tôi</Text>
                <Switch
                  value={blockMyActivity}
                  onValueChange={setBlockMyActivity}
                  trackColor={{ false: '#ccc', true: '#0084ff' }}
                />
              </View>
              <View style={styles.separator} />
              <View style={styles.menuItemRow}>
                <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000' }]}>Ẩn hoạt động của người này</Text>
                <Switch
                  value={hideTheirActivity}
                  onValueChange={setHideTheirActivity}
                  trackColor={{ false: '#ccc', true: '#0084ff' }}
                />
              </View>
            </View>
          </>
        )}

        {/* Section: Block Management for strangers or friends */}
        <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff', marginTop: 16 }]}>
          <TouchableOpacity style={styles.menuItem}>
            <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000' }]}>Quản lý chặn</Text>
          </TouchableOpacity>
        </View>

        {/* Section 4: Report & Unfriend */}
        <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff', marginTop: 16 }]}>
          <TouchableOpacity style={styles.menuItem}>
            <Text style={[styles.menuItemText, { color: isDark ? '#fff' : '#000' }]}>Báo xấu</Text>
          </TouchableOpacity>
        </View>

        {relationStatus === 'FRIEND' && (
          <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff', marginTop: 16 }]}>
            <TouchableOpacity style={styles.menuItem} onPress={handleUnfriend} disabled={actionLoading}>
              <Text style={[styles.menuItemText, { color: '#ff3b30' }]}>Xóa bạn</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  headerBackBtn: {
    width: 40,
    alignItems: 'flex-start',
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  section: {
    marginTop: 0,
    borderRadius: 0,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
  },
  menuItem: {
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  menuItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  menuItemText: {
    fontSize: 15,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#e5e5e5',
    marginLeft: 16,
  },
});
