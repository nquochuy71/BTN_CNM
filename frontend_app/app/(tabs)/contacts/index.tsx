import { SearchHeader } from '@/src/components/common/SearchHeader';
import { relationshipService } from '@/src/services/relationshipService';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';

import { ContactItem } from '@/src/components/contact/ContacItem';
import { Colors } from '@/src/constants/colors';
import { chatDB } from '@/src/db/database';
import { Contact } from '@/src/types/contact';

const { width } = Dimensions.get('window');

// Mock data for groups since logic isn't requested/available
const GROUPS_DATA: any[] = [];

export default function ContactsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [searchText, setSearchText] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'friends' | 'groups'>('friends');

  const fetchFriends = async () => {
    try {
      setLoading(true);
      const [data, localConvs] = await Promise.all([
        relationshipService.getFriends(),
        chatDB.getConversations().catch(() => []) // Fallback in case SQLite is empty
      ]);

      if (Array.isArray(data)) {
        const formattedContacts: Contact[] = data.map((friend: any) => {
          // Lấy nickname (nếu có) từ Cached SQLite Conversations
          let activeNickname = undefined;
          if (localConvs && localConvs.length > 0) {
            const conv = localConvs.find((c: any) =>
              c.isGroup === false && c.participants?.some((p: any) => String(p.user?._id) === String(friend._id))
            );
            if (conv) {
              const p = conv.participants.find((p: any) => String(p.user?._id) === String(friend._id));
              activeNickname = p?.nickname;
            }
          }

          const originalName = `${friend.lastName || ''} ${friend.firstName || ''}`.trim() || friend.username || 'Unknown';
          
          return {
            id: friend._id,
            name: activeNickname || originalName, // Ưu tiên hiển thị Nickname trong danh bạ
            avatar: friend.avatar || `https://ui-avatars.com/api/?name=${friend.username}&background=random`,
            isOnline: friend.isActive || false,
          };
        });
        setContacts(formattedContacts);
      }
    } catch (error) {
      console.error('Failed to fetch contacts:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFriends();
  }, []);

  // Logic tìm kiếm thực tế
  const filteredContacts = useMemo(() => {
    return contacts.filter(c => c.name.toLowerCase().includes(searchText.toLowerCase()));
  }, [searchText, contacts]);

  const renderItem = useCallback(({ item }: { item: Contact }) => (
    <ContactItem
      item={item}
      isDark={isDark}
      onPress={() => router.push({
        pathname: '/(tabs)/messages/[conversationId]',
        params: {
          conversationId: item.id, // This will trigger findOrCreateAlone in message screen or fallback logic
          name: item.name,
          avatar: item.avatar,
          isNewFromContact: 'true'
        }
      } as any)}
    />
  ), [isDark]);

  const renderFriendRequestItem = () => (
    <TouchableOpacity
      style={styles.staticItemContainer}
      onPress={() => router.push('/(tabs)/contacts/friend-requests' as any)}
    >
      <View style={[styles.staticIconContainer, { backgroundColor: '#0091FF' }]}>
        <Ionicons name="person-add" size={18} color="#fff" />
      </View>
      <Text style={[styles.staticItemText, { color: isDark ? '#fff' : '#000' }]}>
        Lời mời kết bạn
      </Text>
    </TouchableOpacity>
  );

  const renderListHeader = () => (
    <View>
      {/* Static Items: Friend Requests */}
      {!searchText && renderFriendRequestItem()}

      {/* Filter Chips - Movied to Header */}
      {!searchText && contacts.length > 0 && (
        <View style={styles.filterContainer}>
          <View style={styles.filterChip}>
            <Text style={styles.filterText}>Tất cả {contacts.length}</Text>
          </View>
          <View style={[styles.filterChip, styles.filterChipInactive]}>
            <Text style={styles.filterTextInactive}>Mới truy cập {contacts.filter(c => c.isOnline).length}</Text>
          </View>
        </View>
      )}
    </View>
  );

  const renderContent = () => {
    if (activeTab === 'groups') {
      return (
        <View style={styles.emptyContainer}>
          <Text style={{ color: isDark ? '#999' : '#666' }}>Chức năng nhóm đang phát triển</Text>
        </View>
      );
    }

    // Tab Friends
    return (
      <>
        {/* Contacts List */}
        {loading && contacts.length === 0 ? (
          <ActivityIndicator style={{ marginTop: 20 }} color={Colors.primary} />
        ) : (
          <FlatList
            data={filteredContacts}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            onRefresh={fetchFriends}
            refreshing={loading}
            ListHeaderComponent={renderListHeader}
            ListEmptyComponent={
              <Text style={{ textAlign: 'center', marginTop: 20, color: '#666' }}>
                {searchText ? 'Không tìm thấy kết quả' : 'Chưa có bạn bè'}
              </Text>
            }
          />
        )}
      </>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <SearchHeader
        searchText={searchText}
        setSearchText={setSearchText}
        rightAction={
          <TouchableOpacity onPress={() => router.push('/(tabs)/contacts/friend-requests' as any)}>
            <Ionicons name="person-add-outline" size={24} color="#fff" />
          </TouchableOpacity>
        }
      />

      {/* Custom Tabs */}
      <View style={[styles.tabsContainer, { borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'friends' && styles.tabItemActive]}
          onPress={() => setActiveTab('friends')}
        >
          <Text style={[
            styles.tabText,
            { color: isDark ? '#999' : '#666' },
            activeTab === 'friends' && styles.tabTextActive
          ]}>
            Bạn bè
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'groups' && styles.tabItemActive]}
          onPress={() => setActiveTab('groups')}
        >
          <Text style={[
            styles.tabText,
            { color: isDark ? '#cfcfcfff' : '#b1b1b1ff' },
            activeTab === 'groups' && styles.tabTextActive
          ]}>
            Nhóm
          </Text>
        </TouchableOpacity>
      </View>

      <View style={{ flex: 1 }}>
        {renderContent()}
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff', // Or matches theme
    borderBottomWidth: 1,
  },
  tabItem: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginRight: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: Colors.primary,
  },
  tabText: {
    fontSize: 18,
    fontWeight: '400',


  },
  tabTextActive: {
    color: Colors.primary, // Blue Text for active
    fontWeight: '500',
  },

  // List Content
  listContent: {
    paddingBottom: 20
  },
  staticItemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: 'transparent',
  },
  staticIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 14, // Squircle look
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  staticItemText: {
    fontSize: 18,
    fontWeight: '400',
  },

  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 50
  },

  // Filter Chips (Renamed from List Footer)
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 8, // Added margin bottom to separate from list
    gap: 12
  },
  filterChip: {
    backgroundColor: '#E5E7EB',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  filterChipInactive: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#E5E7EB'
  },
  filterText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333'
  },
  filterTextInactive: {
    fontSize: 16,
    color: '#666'
  }
});
