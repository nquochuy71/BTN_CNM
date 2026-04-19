import { messageService } from '@/src/services/messageService';
import { emitJumpToMessage } from '@/src/socket/message-emitter';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useColorScheme } from 'react-native';

type SearchResultMessage = {
  _id: string;
  content?: string;
  type?: string;
  createdAt?: string;
  senderId?: {
    _id?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
  } | string;
};

const PAGE_LIMIT = 20;

const getMessagePreviewText = (message: SearchResultMessage) => {
  const content = String(message?.content || '').trim();
  if (content) return content;

  switch (String(message?.type || '').toUpperCase()) {
    case 'FILE':
      return 'Tệp đính kèm';
    case 'IMAGE':
      return 'Hình ảnh';
    case 'VIDEO':
      return 'Video';
    case 'POLL':
      return 'Bình chọn';
    case 'SHARE_GROUP':
      return 'Tin nhắn chia sẻ nhóm';
    default:
      return 'Tin nhắn';
  }
};

const formatRelativeTime = (createdAt?: string) => {
  if (!createdAt) return '';
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);

  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút`;
  if (hours < 24) return `${hours} giờ`;
  if (days < 7) return `${days} ngày`;

  return date.toLocaleDateString('vi-VN');
};

const renderHighlightedText = (
  text: string,
  query: string,
  textColor: string,
  highlightColor: string,
) => {
  if (!query.trim()) {
    return <Text style={[styles.resultContent, { color: textColor }]}>{text}</Text>;
  }

  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));

  return (
    <Text style={[styles.resultContent, { color: textColor }]} numberOfLines={2}>
      {parts.map((part, index) => {
        const matched = part.toLowerCase() === query.toLowerCase();
        return (
          <Text
            key={`${part}-${index}`}
            style={matched ? { color: highlightColor, fontWeight: '700' } : undefined}
          >
            {part}
          </Text>
        );
      })}
    </Text>
  );
};

export default function SearchMessagesScreen() {
  const router = useRouter();
  const { conversationId, conversationName } = useLocalSearchParams<{
    conversationId?: string;
    conversationName?: string;
  }>();

  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [searchText, setSearchText] = useState('');
  const [results, setResults] = useState<SearchResultMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);

  const normalizedConversationId = useMemo(
    () => String(Array.isArray(conversationId) ? conversationId[0] : conversationId || ''),
    [conversationId]
  );

  const normalizedConversationName = useMemo(
    () => String(Array.isArray(conversationName) ? conversationName[0] : conversationName || ''),
    [conversationName]
  );

  const mergeById = (prev: SearchResultMessage[], incoming: SearchResultMessage[]) => {
    const map = new Map<string, SearchResultMessage>();
    [...prev, ...incoming].forEach((item) => {
      const id = String(item?._id || '');
      if (!id) return;
      map.set(id, item);
    });
    return Array.from(map.values());
  };

  const fetchSearchResults = async (query: string, targetPage: number, append: boolean) => {
    if (!normalizedConversationId || !query.trim()) {
      return;
    }

    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const res = await messageService.searchMessages(
        normalizedConversationId,
        query,
        targetPage,
        PAGE_LIMIT
      );

      const incomingItems: SearchResultMessage[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];

      setResults((prev) => (append ? mergeById(prev, incomingItems) : incomingItems));
      setPage(targetPage);
      setHasSearched(true);

      const backendHasMore = Boolean(res?.pagination?.hasMore);
      setHasMore(backendHasMore || incomingItems.length >= PAGE_LIMIT);
    } catch {
      if (!append) {
        setResults([]);
      }
      setHasSearched(true);
      setHasMore(false);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!normalizedConversationId) return;

    const query = searchText.trim();
    if (!query) {
      setResults([]);
      setHasSearched(false);
      setHasMore(false);
      setPage(1);
      return;
    }

    const timer = setTimeout(() => {
      void fetchSearchResults(query, 1, false);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchText, normalizedConversationId]);

  const loadMore = () => {
    if (loading || loadingMore || !hasMore) return;
    const query = searchText.trim();
    if (!query) return;

    void fetchSearchResults(query, page + 1, true);
  };

  const handleSelectMessage = (messageId: string) => {
    if (!normalizedConversationId || !messageId) return;

    const payload = {
      conversationId: normalizedConversationId,
      messageId,
    };

    // Emit before navigation so currently mounted detail screen can react immediately.
    emitJumpToMessage(payload);

    router.replace({
      pathname: '/(tabs)/messages/[conversationId]',
      params: {
        conversationId: normalizedConversationId,
        jumpToMessageId: messageId,
      },
    } as any);

    // Fallback emit after route transition for cases where stack state changes.
    setTimeout(() => {
      emitJumpToMessage(payload);
    }, 160);
  };

  const renderEmpty = () => {
    if (!normalizedConversationId) {
      return (
        <View style={styles.emptyState}>
          <Ionicons name="chatbox-ellipses-outline" size={48} color={isDark ? '#666' : '#ccc'} />
          <Text style={[styles.emptyText, { color: isDark ? '#999' : '#666' }]}>Mở tìm kiếm từ màn hình chat nhóm</Text>
        </View>
      );
    }

    if (!searchText.trim()) {
      return (
        <View style={styles.emptyState}>
          <Ionicons name="search" size={48} color={isDark ? '#666' : '#ccc'} />
          <Text style={[styles.emptyText, { color: isDark ? '#999' : '#666' }]}>Nhập từ khóa để tìm tin nhắn</Text>
        </View>
      );
    }

    if (loading) {
      return (
        <View style={styles.emptyState}>
          <ActivityIndicator size="small" color="#0084ff" />
        </View>
      );
    }

    if (hasSearched && results.length === 0) {
      return (
        <View style={styles.emptyState}>
          <Ionicons name="document-text-outline" size={48} color={isDark ? '#666' : '#ccc'} />
          <Text style={[styles.emptyText, { color: isDark ? '#999' : '#666' }]}>Không tìm thấy kết quả phù hợp</Text>
        </View>
      );
    }

    return null;
  };

  const renderItem = ({ item }: { item: SearchResultMessage }) => {
    const sender = item?.senderId && typeof item.senderId === 'object' ? item.senderId : null;
    const senderName = sender
      ? `${sender.firstName || ''} ${sender.lastName || ''}`.trim() || sender.username || 'Thanh vien'
      : 'Thành viên';
    const preview = getMessagePreviewText(item);

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        style={[styles.resultItem, { borderBottomColor: isDark ? '#2a2a2a' : '#e8e8e8' }]}
        onPress={() => handleSelectMessage(String(item._id || ''))}
      >
        <View style={styles.resultTopRow}>
          <Text style={[styles.resultSender, { color: isDark ? '#f3f4f6' : '#111827' }]} numberOfLines={1}>
            {senderName}
          </Text>
          <Text style={[styles.resultTime, { color: isDark ? '#9ca3af' : '#6b7280' }]}>
            {formatRelativeTime(item?.createdAt)}
          </Text>
        </View>
        {renderHighlightedText(preview, searchText.trim(), isDark ? '#d1d5db' : '#374151', '#0084ff')}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: isDark ? '#333' : '#e5e5e5' }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <TextInput
          style={[
            styles.searchInput,
            { backgroundColor: isDark ? '#1a1a1a' : '#f0f0f0', color: isDark ? '#fff' : '#000' },
          ]}
          placeholder="Tìm kiếm tin nhắn..."
          placeholderTextColor={isDark ? '#666' : '#999'}
          value={searchText}
          onChangeText={setSearchText}
          autoFocus
        />
      </View>

      <View style={styles.subtitleWrap}>
        <Text style={[styles.subtitleText, { color: isDark ? '#9ca3af' : '#6b7280' }]} numberOfLines={1}>
          {normalizedConversationName ? `Trong: ${normalizedConversationName}` : 'Tìm kiếm trong cuộc trò chuyện hiện tại'}
        </Text>
      </View>

      {results.length > 0 ? (
        <FlatList
          data={results}
          keyExtractor={(item) => String(item._id || Math.random())}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={{ paddingVertical: 16 }} size="small" color="#0084ff" /> : null
          }
        />
      ) : (
        renderEmpty()
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  searchInput: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, marginLeft: 8 },
  subtitleWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  subtitleText: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 14, marginTop: 12 },
  resultItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  resultSender: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    marginRight: 8,
  },
  resultTime: {
    fontSize: 11,
    fontWeight: '500',
  },
  resultContent: {
    fontSize: 13,
    lineHeight: 18,
  },
});
