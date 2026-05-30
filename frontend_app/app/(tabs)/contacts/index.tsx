import { SearchHeader } from '@/src/components/common/SearchHeader';
import { GroupSortOption, conversationService } from '@/src/services/conversationService';
import { relationshipService } from '@/src/services/relationshipService';
import { onConversationNicknameUpdated } from '@/src/socket/message-emitter';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';

import { ContactItem } from '@/src/components/contact/ContacItem';
import { Colors } from '@/src/constants/colors';
import { chatSocket } from '@/src/socket/chat.socket';
import { Contact } from '@/src/types/contact';
import { normalizeAvatarUrl } from '@/src/utils/avatarFallback';

const { width } = Dimensions.get('window');

type ContactWithMeta = Contact & {
  originalName: string;
  nickname?: string;
};

type FriendFilter = 'all' | 'recent';

export default function ContactsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [searchText, setSearchText] = useState('');
  const [contacts, setContacts] = useState<ContactWithMeta[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [activeTab, setActiveTab] = useState<'friends' | 'groups'>('friends');
  const [friendFilter, setFriendFilter] = useState<FriendFilter>('all');
  const [groupSort, setGroupSort] = useState<GroupSortOption>('recent');
  const [debouncedGroupSearch, setDebouncedGroupSearch] = useState('');

  const fetchFriends = async () => {
    try {
      setLoadingFriends(true);
      const [data, apiConvs] = await Promise.all([
        relationshipService.getFriends(),
        conversationService.getMyConversations().catch(() => [])
      ]);

      if (Array.isArray(data)) {
        const formattedContacts: ContactWithMeta[] = data.map((friend: any) => {
          let activeNickname = undefined;
          if (apiConvs && apiConvs.length > 0) {
            const conv = apiConvs.find((c: any) =>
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
            name: activeNickname || originalName,
            originalName,
            nickname: activeNickname || '',
            avatar: friend.avatar || `https://ui-avatars.com/api/?name=${friend.username}&background=random`,
            status: friend.status,
            isOnline: friend.status === 'ACTIVE',
          };
        });
        setContacts(formattedContacts);

        if (apiConvs && Array.isArray(apiConvs)) {
          setGroups(apiConvs.filter((c: any) => c.isGroup === true));
        }
      }
    } catch (error) {
      console.error('Failed to fetch contacts:', error);
    } finally {
      setLoadingFriends(false);
    }
  };

  const fetchGroups = useCallback(async () => {
    try {
      setLoadingGroups(true);
      const data = await conversationService.getGroupConversations({
        sort: groupSort,
        search: debouncedGroupSearch || undefined,
      });

      if (Array.isArray(data)) {
        setGroups(data);
      } else {
        setGroups([]);
      }
    } catch (error) {
      console.error('Failed to fetch groups:', error);
      setGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  }, [groupSort, debouncedGroupSearch]);

  useEffect(() => {
    fetchFriends();
  }, []);

  useEffect(() => {
    const updateContactStatus = (userId: string, status: 'ACTIVE' | 'OFFLINE') => {
      if (!userId) return;

      setContacts((prev) =>
        prev.map((contact) =>
          String(contact.id) === userId
            ? {
              ...contact,
              status,
              isOnline: status === 'ACTIVE',
            }
            : contact
        )
      );
    };

    const handleUserOnline = (data: any) => {
      updateContactStatus(String(data?.userId || data?._id || ''), 'ACTIVE');
    };

    const handleUserOffline = (data: any) => {
      updateContactStatus(String(data?.userId || data?._id || ''), 'OFFLINE');
    };

    chatSocket.onUserOnline(handleUserOnline);
    chatSocket.onUserOffline(handleUserOffline);

    return () => {
      chatSocket.offUserOnline(handleUserOnline);
      chatSocket.offUserOffline(handleUserOffline);
    };
  }, []);

  useEffect(() => {
    if (activeTab !== 'groups') {
      setDebouncedGroupSearch('');
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedGroupSearch(searchText.trim());
    }, 250);

    return () => clearTimeout(timer);
  }, [searchText, activeTab]);

  useEffect(() => {
    if (activeTab !== 'groups') return;
    fetchGroups();
  }, [activeTab, fetchGroups]);

  useEffect(() => {
    const unsubscribeNicknameUpdated = onConversationNicknameUpdated((data: any) => {
      const targetUserId = String(data?.targetUserId || '');
      if (!targetUserId) return;

      const nextNickname = String(data?.nickname || '').trim();

      setContacts((prev) =>
        prev.map((contact) => {
          if (String(contact.id) !== targetUserId) {
            return contact;
          }

          return {
            ...contact,
            nickname: nextNickname,
            name: nextNickname || contact.originalName,
          };
        })
      );
    });

    return () => {
      unsubscribeNicknameUpdated();
    };
  }, []);

  // Logic tìm kiếm thực tế
  const onlineContactsCount = useMemo(() => contacts.filter(c => c.isOnline).length, [contacts]);

  const filteredContacts = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();

    return contacts.filter((contact) => {
      if (friendFilter === 'recent' && !contact.isOnline) {
        return false;
      }

      if (!keyword) {
        return true;
      }

      return contact.name.toLowerCase().includes(keyword);
    });
  }, [searchText, contacts, friendFilter]);

  const groupSortLabelMap: Record<GroupSortOption, string> = {
    recent: 'Mới nhất',
    oldest: 'Cũ nhất',
    'name-asc': 'Tên A-Z',
    'name-desc': 'Tên Z-A',
  };

  const cycleGroupSort = () => {
    const sequence: GroupSortOption[] = ['recent', 'oldest', 'name-asc', 'name-desc'];
    const currentIndex = sequence.indexOf(groupSort);
    const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % sequence.length;
    setGroupSort(sequence[nextIndex]);
  };

  const getGroupDisplayName = (group: any) => String(group?.name || group?.nickname || 'Nhóm').trim() || 'Nhóm';
  const getGroupAvatarUris = (group: any) => {
    const participants = Array.isArray(group?.participants) ? group.participants : [];
    const activeParticipants = participants.filter((participant: any) => !participant?.leftAt && !participant?.kickedAt);

    return activeParticipants
      .map((participant: any, index: number) => {
        const normalizedAvatar = normalizeAvatarUrl(String(participant?.user?.avatar || ''));
        if (normalizedAvatar) {
          return normalizedAvatar;
        }

        const firstName = String(participant?.user?.firstName || `U${index + 1}`);
        return `https://ui-avatars.com/api/?name=${encodeURIComponent(firstName)}&background=random`;
      })
      .filter(Boolean);
  };

  const getGroupAvatar = (group: any) => normalizeAvatarUrl(String(group?.avatar || ''));

  const getGroupMemberCount = (group: any) => {
    const participants = Array.isArray(group?.participants) ? group.participants : [];
    if (participants.length > 0) {
      const activeMembers = participants.filter((p: any) => !p?.leftAt && !p?.kickedAt);
      return activeMembers.length || participants.length;
    }

    return Number(group?.memberCount || 0);
  };

  const renderItem = useCallback(({ item }: { item: ContactWithMeta }) => (
    <ContactItem
      item={item}
      isDark={isDark}
      onPress={() => router.push({
        pathname: '/(tabs)/messages/[conversationId]',
        params: {
          conversationId: item.id, // This will trigger findOrCreateAlone in message screen or fallback logic
          name: item.name,
          avatar: item.avatar,
          status: item.status || (item.isOnline ? 'ACTIVE' : 'OFFLINE'),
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
          <TouchableOpacity
            style={[styles.filterChip, friendFilter !== 'all' && styles.filterChipInactive]}
            onPress={() => setFriendFilter('all')}
            activeOpacity={0.75}
          >
            <Text style={friendFilter === 'all' ? styles.filterText : styles.filterTextInactive}>
              Tất cả {contacts.length}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, friendFilter !== 'recent' && styles.filterChipInactive]}
            onPress={() => setFriendFilter('recent')}
            activeOpacity={0.75}
          >
            <Text style={friendFilter === 'recent' ? styles.filterText : styles.filterTextInactive}>
              Mới truy cập {onlineContactsCount}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  const renderContent = () => {
    if (activeTab === 'groups') {
      return (
        <View style={{ flex: 1, backgroundColor: isDark ? '#000' : '#f5f5f5' }}>
          <TouchableOpacity
            style={[styles.createGroupBtn, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}
            onPress={() => router.push('/(tabs)/messages/create-group' as any)}
            activeOpacity={0.7}
          >
            <View style={styles.createGroupIconContainer}>
              <Ionicons name="people" size={22} color="#0084ff" />
              <View style={styles.createGroupPlus}>
                <Ionicons name="add" size={12} color="#fff" />
              </View>
            </View>
            <Text style={[styles.createGroupText, { color: isDark ? '#fff' : '#000' }]}>
              Tạo nhóm mới
            </Text>
          </TouchableOpacity>

          <View style={[styles.groupsHeader, { backgroundColor: isDark ? '#000' : '#f5f5f5' }]}>
            <Text style={{ fontWeight: '600', color: isDark ? '#999' : '#333', fontSize: 14 }}>
              Nhóm đang tham gia ({groups.length})
            </Text>
            <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center' }} onPress={cycleGroupSort}>
              <Ionicons name="swap-vertical" size={16} color={isDark ? '#999' : '#666'} />
              <Text style={{ color: isDark ? '#999' : '#666', fontSize: 14, marginLeft: 4 }}>
                {groupSortLabelMap[groupSort]}
              </Text>
            </TouchableOpacity>
          </View>

          {debouncedGroupSearch ? (
            <Text style={{ paddingHorizontal: 16, paddingBottom: 8, color: isDark ? '#9ca3af' : '#6b7280', fontSize: 13 }}>
              Kết quả cho "{debouncedGroupSearch}"
            </Text>
          ) : null}

          <FlatList
            data={groups}
            keyExtractor={(item) => item._id}
            contentContainerStyle={{ paddingBottom: 20 }}
            refreshing={loadingGroups}
            onRefresh={fetchGroups}
            renderItem={({ item }) => {
              const groupDisplayName = getGroupDisplayName(item);
              const groupAvatar = getGroupAvatar(item);
              const groupAvatarUris = getGroupAvatarUris(item);
              const groupMemberCount = getGroupMemberCount(item);

              return (
                <TouchableOpacity
                  style={[styles.groupItem, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}
                  onPress={() => router.push({
                    pathname: `/(tabs)/messages/${item._id}`,
                    params: {
                      name: groupDisplayName,
                      avatar: groupAvatar || groupAvatarUris[0] || 'https://ui-avatars.com/api/?name=Group&background=random',
                      isGroup: 'true',
                      memberCount: String(groupMemberCount),
                      groupAvatars: JSON.stringify(groupAvatarUris.slice(0, 3)),
                    }
                  } as any)}
                >
                  <View style={styles.groupAvatarContainer}>
                    {groupAvatar ? (
                      <Image source={{ uri: groupAvatar }} style={styles.groupAvatarMock} />
                    ) : groupAvatarUris.length > 0 ? (
                      <View style={styles.groupCompositeAvatar}>
                        {groupAvatarUris.slice(0, 3).map((uri: string, index: number) => (
                          <Image
                            key={`${uri}-${index}`}
                            source={{ uri }}
                            style={[
                              styles.groupCompositeAvatarItem,
                              index === 0 ? { left: 12, top: 0 } : index === 1 ? { left: 0, top: 20 } : { left: 24, top: 20 },
                            ]}
                          />
                        ))}
                      </View>
                    ) : (
                      <View style={styles.groupAvatarMock}>
                        <Ionicons name="people" size={24} color="#666" />
                      </View>
                    )}
                    <View style={styles.groupBadge}>
                      <Text style={styles.groupBadgeText}>{groupMemberCount}</Text>
                    </View>
                  </View>
                  <View style={styles.groupInfo}>
                    <Text style={[styles.groupName, { color: isDark ? '#fff' : '#000' }]} numberOfLines={1}>
                      {groupDisplayName}
                    </Text>
                    <Text style={{ color: isDark ? '#999' : '#666', fontSize: 13, marginTop: 2 }} numberOfLines={1}>
                      {groupMemberCount} thành viên
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              loadingGroups ? (
                <ActivityIndicator style={{ marginTop: 20 }} color={Colors.primary} />
              ) : (
                <Text style={{ textAlign: 'center', marginTop: 20, color: '#666' }}>
                  {debouncedGroupSearch ? 'Không tìm thấy nhóm phù hợp.' : 'Bạn chưa tham gia nhóm nào.'}
                </Text>
              )
            }
          />
        </View>
      );
    }

    // Tab Friends
    return (
      <>
        {/* Contacts List */}
        {loadingFriends && contacts.length === 0 ? (
          <ActivityIndicator style={{ marginTop: 20 }} color={Colors.primary} />
        ) : (
          <FlatList
            data={filteredContacts}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            onRefresh={fetchFriends}
            refreshing={loadingFriends}
            ListHeaderComponent={renderListHeader}
            ListEmptyComponent={
              <Text style={{ textAlign: 'center', marginTop: 20, color: '#666' }}>
                {searchText
                  ? 'Không tìm thấy kết quả'
                  : friendFilter === 'recent'
                    ? 'Chưa có bạn bè đang hoạt động'
                    : 'Chưa có bạn bè'}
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
      <View
        style={[
          styles.tabsContainer,
          {
            backgroundColor: isDark ? '#000' : '#fff',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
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
  },
  // Styles for Groups tab
  createGroupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  createGroupIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#e6f2ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    position: 'relative'
  },
  createGroupPlus: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#0084ff',
    borderRadius: 10,
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff'
  },
  createGroupText: {
    fontSize: 16,
    fontWeight: '500',
  },
  groupsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  groupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0'
  },
  groupAvatarContainer: {
    position: 'relative',
    marginRight: 16,
  },
  groupAvatarMock: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupCompositeAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    position: 'relative',
    backgroundColor: 'transparent',
  },
  groupCompositeAvatarItem: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#fff',
    backgroundColor: '#e5efff',
  },
  groupBadge: {
    position: 'absolute',
    bottom: -2,
    right: -4,
    backgroundColor: '#eee',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fff'
  },
  groupBadgeText: {
    fontSize: 10,
    color: '#666',
    fontWeight: '600'
  },
  groupInfo: {
    flex: 1,
  },
  groupName: {
    fontSize: 16,
    fontWeight: '500',
  }
});
