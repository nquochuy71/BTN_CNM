
import { relationshipService } from '@/src/services/relationshipService';
import { friendSocket, socketCore } from '@/src/socket';
import { useAuthStore } from '@/src/store/useAuthStore';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  FlatList,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Skeleton } from '@/src/components/common/Skeleton';
import { FriendRequestItem } from '@/src/components/contact/FriendRequestItem';
import { SentRequestItem } from '@/src/components/contact/SentRequestItem';
import { Colors } from '@/src/constants/colors';

interface RequestItem {
  id: string;
  name: string;
  avatar: string;
  time: string;
  username: string;
  message?: string;
}

export default function FriendRequestsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { user } = useAuthStore();

  const [activeTab, setActiveTab] = useState<'received' | 'sent'>('received');
  const [receivedRequests, setReceivedRequests] = useState<RequestItem[]>([]);
  const [sentRequests, setSentRequests] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Chuyển đổi dữ liệu
  const mapData = (data: any[]): RequestItem[] => {
    return data.map((item: any) => ({
      id: item._id,
      name: `${item.lastName || ''} ${item.firstName || ''} `.trim() || item.username,
      username: item.username,
      avatar: item.avatar || `https://ui-avatars.com/api/?name=${item.username}&background=random`,
      time: item.time || new Date().toISOString(),
    }));
  };

  const fetchRequests = async () => {
    try {
      if (activeTab === 'received') {
        const data = await relationshipService.getReceivedRequests();
        if (Array.isArray(data)) setReceivedRequests(mapData(data));
      } else {
        const data = await relationshipService.getSentRequests();
        if (Array.isArray(data)) setSentRequests(mapData(data));
      }
    } catch (error) {
      console.error('Failed to fetch requests:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Lấy dữ liệu ban đầu
  useEffect(() => {
    setLoading(true);
    fetchRequests();
  }, [activeTab]);

  // Xử lý khi refresh
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchRequests();
  }, [activeTab]);

  // Socket Integration with Token & AppState & Delta Updates
  useEffect(() => {
    let appStateSubscription: any;

    const connectSocket = async () => {
      if (user?._id) {
        const token = await SecureStore.getItemAsync('access_token');
        socketCore.connect(user._id, token || '');
      }
    };

    const handleFullReceivedUpdate = (data: any) => {
      console.log('Socket Update: Received Requests (Full)');
      if (Array.isArray(data)) setReceivedRequests(mapData(data));
    };

    const handleFullSentUpdate = (data: any) => {
      console.log('Socket Update: Sent Requests (Full)');
      if (Array.isArray(data)) setSentRequests(mapData(data));
    };

    const handleDeltaReceived = (delta: any) => {
      console.log('Socket Update: Received Requests (Delta)', delta);
      setReceivedRequests(prev => {
        if (delta.action === 'add') {
          const newItemArray = mapData([delta.item]);
          if (newItemArray.length === 0) return prev;
          const newItem = newItemArray[0];
          return prev.some(item => item.id === newItem.id)
            ? prev
            : [newItem, ...prev];
        }
        if (delta.action === 'remove') {
          return prev.filter(req => req.id !== delta.id);
        }
        return prev;
      });
    };

    const handleDeltaSent = (delta: any) => {
      console.log('Socket Update: Sent Requests (Delta)', delta);
      setSentRequests(prev => {
        if (delta.action === 'add') {
          const newItemArray = mapData([delta.item]);
          if (newItemArray.length === 0) return prev;
          const newItem = newItemArray[0];
          return prev.some(item => item.id === newItem.id)
            ? prev
            : [newItem, ...prev];
        }
        if (delta.action === 'remove') {
          return prev.filter(req => req.id !== delta.id);
        }
        return prev;
      });
    };

    // 1. Connect & Listen
    connectSocket().then(() => {
      friendSocket.onReceivedRequestsFull(handleFullReceivedUpdate);
      friendSocket.onSentRequestsFull(handleFullSentUpdate);
      friendSocket.onReceivedDelta(handleDeltaReceived);
      friendSocket.onSentDelta(handleDeltaSent);
    });

    // 2. AppState Handling (Sync on Resume)
    const handleAppStateChange = async (nextAppState: any) => {
      if (nextAppState === 'active' && user?._id) {
        console.log('App is back to active - Syncing data...');
        const token = await SecureStore.getItemAsync('access_token');
        socketCore.connect(user._id, token || '');
        fetchRequests();
      }
    };

    // @ts-ignore
    appStateSubscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      appStateSubscription?.remove();
      friendSocket.offReceivedRequestsFull(handleFullReceivedUpdate);
      friendSocket.offSentRequestsFull(handleFullSentUpdate);
      friendSocket.offReceivedDelta(handleDeltaReceived);
      friendSocket.offSentDelta(handleDeltaSent);
    };
  }, [user?._id]);


  const handleAccept = async (id: string) => { // id: senderId
    const removedItem = receivedRequests.find(req => req.id === id);
    // 1. Xóa ngay khỏi list
    setReceivedRequests(prev => prev.filter(req => req.id !== id));

    try {
      if (!user?._id) return;
      await relationshipService.acceptFriend(user._id, id);
    } catch (error) {
      console.error('Accept failed', error);
      // Khôi phục lại
      if (removedItem) {
        setReceivedRequests(prev => [...prev, removedItem]);
      }
    }
  };

  const handleDecline = async (id: string) => {
    const removedItem = receivedRequests.find(req => req.id === id);
    setReceivedRequests(prev => prev.filter(req => req.id !== id));

    try {
      if (!user?._id) return;
      await relationshipService.declineFriend(user._id, id);
    } catch (error) {
      console.error('Decline failed', error);
      if (removedItem) {
        setReceivedRequests(prev => [...prev, removedItem]);
      }
    }
  };

  const handleRevoke = async (id: string) => {
    const removedItem = sentRequests.find(req => req.id === id);
    setSentRequests(prev => prev.filter(req => req.id !== id));

    try {
      if (!user?._id) return;
      await relationshipService.cancelRequest(user._id, id);
    } catch (error) {
      console.error('Revoke failed', error);
      if (removedItem) {
        setSentRequests(prev => [...prev, removedItem]);
      }
    }
  };

  // Nhóm theo tháng và năm
  const groupRequests = (data: RequestItem[]) => {
    const groups: { [key: string]: RequestItem[] } = {};

    data.forEach(item => {
      const date = new Date(item.time);
      const key = `Tháng ${date.getMonth() + 1}, ${date.getFullYear()}`;
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(item);
    });

    return Object.keys(groups).map(key => ({
      title: key,
      data: groups[key]
    }));
  };

  const renderSectionHeader = ({ section: { title } }: any) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionHeaderText}>{title}</Text>
    </View>
  );

  const renderSkeleton = () => (
    <View style={{ padding: 16 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ flexDirection: 'row', marginBottom: 20 }}>
          <Skeleton width={50} height={50} borderRadius={25} />
          <View style={{ marginLeft: 12, justifyContent: 'center' }}>
            <Skeleton width={150} height={16} style={{ marginBottom: 8 }} />
            <Skeleton width={100} height={12} />
          </View>
        </View>
      ))}
    </View>
  );

  const renderContent = () => {
    if (loading && !refreshing) {
      return renderSkeleton();
    }

    if (activeTab === 'received') {
      const sections = groupRequests(receivedRequests);
      return (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <FriendRequestItem
              item={item}
              onAccept={handleAccept}
              onDecline={handleDecline}
            />
          )}
          renderSectionHeader={renderSectionHeader}
          contentContainerStyle={{ paddingBottom: 20 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', marginTop: 40, color: '#666' }}>
              Không có lời mời nào
            </Text>
          }
          stickySectionHeadersEnabled={false}
        />
      );
    } else {
      return (
        <FlatList
          data={sentRequests}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <SentRequestItem
              item={item}
              onRevoke={handleRevoke}
            />
          )}
          contentContainerStyle={{ paddingBottom: 20 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', marginTop: 40, color: '#666' }}>
              Chưa gửi lời mời nào
            </Text>
          }
        />
      );
    }
  };

  return (
    <View style={styles.container}>
      {/* ... keeping header ... */}
      <LinearGradient
        colors={['#1e7bfd', '#13baf7']}
        start={{ x: 0, y: 1 }}
        end={{ x: 1, y: 0 }}
        style={styles.headerGradient}
      >
        <SafeAreaView edges={['top']} style={styles.headerSafeArea}>
          <View style={styles.headerContent}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="chevron-back" size={28} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Lời mời kết bạn</Text>
            <TouchableOpacity style={styles.settingsButton}>
              <Ionicons name="settings-outline" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>

      {/* Tabs */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'received' && styles.tabItemActive]}
          onPress={() => setActiveTab('received')}
        >
          <Text style={[styles.tabText, activeTab === 'received' && styles.tabTextActive]}>
            Đã nhận <Text style={{ fontWeight: 'bold' }}>{receivedRequests.length > 0 ? receivedRequests.length : ''}</Text>
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'sent' && styles.tabItemActive]}
          onPress={() => setActiveTab('sent')}
        >
          <Text style={[styles.tabText, activeTab === 'sent' && styles.tabTextActive]}>
            Đã gửi <Text style={{ fontWeight: 'bold' }}>{sentRequests.length > 0 ? sentRequests.length : ''}</Text>
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {renderContent()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  headerGradient: { paddingBottom: 10 },
  headerSafeArea: {},
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 44,
  },
  backButton: { padding: 4 },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '500',
    color: '#fff',
    marginLeft: 8,
  },
  settingsButton: { padding: 4 },

  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingTop: 0,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: Colors.primary,
  },
  tabText: {
    fontSize: 15,
    color: '#666',
    fontWeight: '500',
  },
  tabTextActive: {
    color: Colors.primary,
    fontWeight: '600',
  },

  sectionHeader: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    // backgroundColor: '#f5f5f5',
  },
  sectionHeaderText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
});
