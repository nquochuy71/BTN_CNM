import { relationshipService } from '@/src/services/relationshipService';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  SectionList,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FriendRequestItem } from '@/src/components/contact/FriendRequestItem';
import { SentRequestItem } from '@/src/components/contact/SentRequestItem';
import { Colors } from '@/src/constants/colors';

interface RequestItem {
  id: string;
  name: string;
  avatar: string;
  time: string;
  username: string; // Used for fallback avatar
  message?: string;
}

export default function FriendRequestsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [activeTab, setActiveTab] = useState<'received' | 'sent'>('received');
  const [receivedRequests, setReceivedRequests] = useState<RequestItem[]>([]);
  const [sentRequests, setSentRequests] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      if (activeTab === 'received') {
        const data = await relationshipService.getReceivedRequests();
        if (Array.isArray(data)) {
          const formattedData = data.map((item: any) => ({
            id: item._id,
            name: `${item.lastName || ''} ${item.firstName || ''}`.trim() || item.username,
            username: item.username,
            avatar: item.avatar || `https://ui-avatars.com/api/?name=${item.username}&background=random`,
            time: item.time || new Date().toISOString(),
          }));
          setReceivedRequests(formattedData);
        }
      } else {
        const data = await relationshipService.getSentRequests();
        if (Array.isArray(data)) {
          const formattedData = data.map((item: any) => ({
            id: item._id,
            name: `${item.lastName || ''} ${item.firstName || ''}`.trim() || item.username,
            username: item.username,
            avatar: item.avatar || `https://ui-avatars.com/api/?name=${item.username}&background=random`,
            time: item.time || new Date().toISOString(),
          }));
          setSentRequests(formattedData);
        }
      }
    } catch (error) {
      console.error('Failed to fetch requests:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [activeTab]);

  const handleAccept = async (id: string) => {
    // Chưa làm
    // await relationshipService.acceptFriend(currentUserId, id);
    console.log('Accept', id);
  };

  const handleDecline = async (id: string) => {
    // Chưa làm
    console.log('Decline', id);
  };

  const handleRevoke = async (id: string) => {
    // Chưa làm
    console.log('Revoke', id);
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

  const renderContent = () => {
    if (loading) {
      return <ActivityIndicator style={{ marginTop: 20 }} color={Colors.primary} />;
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
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* Header */}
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
