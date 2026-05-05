import { messageService } from '@/src/services/messageService';
import { conversationService } from '@/src/services/conversationService';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    FlatList,
    Image,
    Linking,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useColorScheme,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_SPACING = 2;
const NUM_COLUMNS = 3;
const IMAGE_SIZE = Math.floor((SCREEN_WIDTH - GRID_SPACING * (NUM_COLUMNS + 1)) / NUM_COLUMNS);

interface Attachment {
    url: string;
    fileName?: string;
    fileSize?: number;
    mediaType: 'IMAGE' | 'VIDEO' | 'RAW';
}

interface MediaMessage {
    _id: string;
    content?: string;
    attachments?: Attachment[];
    createdAt: string;
    senderId?: any;
}

interface StorageParticipant {
    leftAt?: string | Date | null;
    kickedAt?: string | Date | null;
    user?: {
        _id?: string;
        firstName?: string;
        lastName?: string;
        username?: string;
        avatar?: string;
    };
}

function formatFileSize(bytes?: number): string {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

function getFileIcon(fileName?: string): { label: string; color: string } {
    const ext = fileName?.split('.').pop()?.toLowerCase() || '';
    if (['pdf'].includes(ext)) return { label: 'PDF', color: '#e41e3f' };
    if (['doc', 'docx'].includes(ext)) return { label: 'W', color: '#2b579a' };
    if (['xls', 'xlsx'].includes(ext)) return { label: 'X', color: '#217346' };
    if (['ppt', 'pptx'].includes(ext)) return { label: 'P', color: '#d24726' };
    if (['zip', 'rar', '7z'].includes(ext)) return { label: 'ZIP', color: '#f0ad4e' };
    return { label: 'FILE', color: '#65676b' };
}

function extractLinks(content: string): string[] {
    const urlRegex = /(https?:\/\/[^\s<>"')]+)/gi;
    return content?.match(urlRegex) || [];
}

function getParticipantName(participant: StorageParticipant): string {
    const user = participant.user || {};
    return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username || 'Người dùng';
}

function buildDateRange(filter: string) {
    if (!filter) return {};
    const now = new Date();
    const start = new Date(now);
    if (filter === '7d') start.setDate(now.getDate() - 7);
    if (filter === '30d') start.setDate(now.getDate() - 30);
    if (filter === '90d') start.setDate(now.getDate() - 90);
    return { startDate: start.toISOString(), endDate: now.toISOString() };
}

function groupByDate(items: MediaMessage[]): { label: string; items: MediaMessage[] }[] {
    const groups: Record<string, MediaMessage[]> = {};
    items.forEach((msg) => {
        const d = new Date(msg.createdAt);
        const label = `Ngày ${d.getDate()} Tháng ${d.getMonth() + 1}`;
        if (!groups[label]) groups[label] = [];
        groups[label].push(msg);
    });
    return Object.entries(groups).map(([label, items]) => ({ label, items }));
}

const TABS = ['Ảnh/Video', 'Files', 'Links'];

export default function MediaStorageScreen() {
    const router = useRouter();
    const { conversationId, initialTab } = useLocalSearchParams<any>();
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';

    const [activeTab, setActiveTab] = useState(Number(initialTab) || 0);
    const [data, setData] = useState<MediaMessage[]>([]);
    const [loading, setLoading] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [page, setPage] = useState(1);
    const [fileSearch, setFileSearch] = useState('');
    const [linkSearch, setLinkSearch] = useState('');
    const [senderId, setSenderId] = useState('');
    const [dateFilter, setDateFilter] = useState('');
    const [participants, setParticipants] = useState<StorageParticipant[]>([]);
    const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const bgColor = isDark ? '#000' : '#f5f5f5';
    const cardBg = isDark ? '#1a1a1a' : '#fff';
    const textColor = isDark ? '#fff' : '#000';
    const subTextColor = isDark ? '#aaa' : '#666';
    const borderColor = isDark ? '#333' : '#e5e5e5';

    const activeParticipants = useMemo(
        () => participants.filter((participant) => participant?.user?._id && !participant.leftAt && !participant.kickedAt),
        [participants]
    );

    useEffect(() => {
        if (!conversationId) return;
        let mounted = true;
        conversationService.getById(String(conversationId))
            .then((conversation: any) => {
                if (!mounted) return;
                setParticipants(Array.isArray(conversation?.participants) ? conversation.participants : []);
            })
            .catch(() => {
                if (mounted) setParticipants([]);
            });
        return () => {
            mounted = false;
        };
    }, [conversationId]);

    const fetchData = useCallback(async (p: number, reset = false) => {
        if (!conversationId) return;
        setLoading(true);
        try {
            let res: any;
            const filters: any = {
                ...(senderId ? { senderId } : {}),
                ...buildDateRange(dateFilter),
            };
            if (activeTab === 0) {
                res = await messageService.getMediaMessages(conversationId, p, 30, filters);
            } else if (activeTab === 1) {
                if (fileSearch) filters.search = fileSearch;
                res = await messageService.getFileMessages(conversationId, p, 20, filters);
            } else {
                if (linkSearch) filters.search = linkSearch;
                res = await messageService.getLinkMessages(conversationId, p, 20, filters);
            }
            const items = res?.data || res || [];
            setData(prev => reset ? items : [...prev, ...items]);
            setHasMore(res?.pagination?.hasMore ?? (Array.isArray(items) && items.length > 0));
            setPage(p);
        } catch {
            /* ignore */
        } finally {
            setLoading(false);
        }
    }, [conversationId, activeTab, fileSearch, linkSearch, senderId, dateFilter]);

    useEffect(() => {
        setData([]);
        setPage(1);
        setHasMore(true);
        fetchData(1, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab, senderId, dateFilter]);

    // Debounce file/link search
    useEffect(() => {
        if (activeTab !== 1 && activeTab !== 2) return;
        if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
        searchTimeoutRef.current = setTimeout(() => {
            setData([]);
            setPage(1);
            fetchData(1, true);
        }, 400);
        return () => {
            if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fileSearch, linkSearch, activeTab]);

    const loadMore = () => {
        if (!loading && hasMore) {
            fetchData(page + 1);
        }
    };

    const grouped = useMemo(() => groupByDate(data), [data]);

    // --- Media Tab ---
    const renderMediaTab = () => {
        if (data.length === 0 && !loading) {
            return (
                <View style={styles.emptyContainer}>
                    <Ionicons name="images-outline" size={48} color={subTextColor} style={{ marginBottom: 12 }} />
                    <Text style={[styles.emptyText, { color: subTextColor }]}>Chưa có ảnh/video được chia sẻ</Text>
                </View>
            );
        }

        return (
            <FlatList
                data={grouped}
                keyExtractor={(item) => item.label}
                onEndReached={loadMore}
                onEndReachedThreshold={0.3}
                ListFooterComponent={loading ? <ActivityIndicator style={{ paddingVertical: 16 }} color="#0084ff" /> : null}
                renderItem={({ item: group }) => {
                    const allAttachments = group.items.flatMap((msg) =>
                        (msg.attachments || []).map((att, attIdx) => ({ ...att, msgId: msg._id, attIdx }))
                    );
                    return (
                        <View style={{ marginBottom: 20 }}>
                            <Text style={[styles.groupLabel, { color: textColor }]}>{group.label}</Text>
                            <View style={styles.mediaGrid}>
                                {allAttachments.map((att) => {
                                    if (!att?.url) return null;
                                    const isVideo = att.mediaType === 'VIDEO';
                                    return (
                                        <TouchableOpacity
                                            key={`${att.msgId}-${att.attIdx}`}
                                            style={styles.mediaItem}
                                            activeOpacity={0.8}
                                            onPress={() => {
                                                if (att.url) Linking.openURL(att.url);
                                            }}
                                        >
                                            {isVideo ? (
                                                <View style={[styles.mediaThumb, { backgroundColor: '#1a1a1a' }]}>
                                                    <Image source={{ uri: att.url }} style={[styles.mediaThumb, { position: 'absolute', opacity: 0.6 }]} />
                                                    <View style={styles.videoPlayOverlay}>
                                                        <Ionicons name="play" size={24} color="#fff" />
                                                    </View>
                                                    <View style={styles.videoDurationBadge}>
                                                        <Ionicons name="videocam" size={10} color="#fff" />
                                                    </View>
                                                </View>
                                            ) : (
                                                <Image source={{ uri: att.url }} style={styles.mediaThumb} />
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    );
                }}
            />
        );
    };

    // --- Files Tab ---
    const renderFilesTab = () => {
        if (data.length === 0 && !loading) {
            return (
                <View style={styles.emptyContainer}>
                    <Ionicons name="document-outline" size={48} color={subTextColor} style={{ marginBottom: 12 }} />
                    <Text style={[styles.emptyText, { color: subTextColor }]}>Chưa có file được chia sẻ</Text>
                </View>
            );
        }

        return (
            <FlatList
                data={grouped}
                keyExtractor={(item) => item.label}
                onEndReached={loadMore}
                onEndReachedThreshold={0.3}
                ListFooterComponent={loading ? <ActivityIndicator style={{ paddingVertical: 16 }} color="#0084ff" /> : null}
                renderItem={({ item: group }) => {
                    const allFiles = group.items.flatMap((msg) =>
                        (msg.attachments || []).map((att, attIdx) => ({ ...att, msgId: msg._id, attIdx, createdAt: msg.createdAt }))
                    );
                    return (
                        <View style={{ marginBottom: 16 }}>
                            <Text style={[styles.groupLabel, { color: textColor }]}>{group.label}</Text>
                            {allFiles.map((att) => {
                                if (!att?.url) return null;
                                const icon = getFileIcon(att.fileName);
                                return (
                                    <TouchableOpacity
                                        key={`${att.msgId}-file-${att.attIdx}`}
                                        style={[styles.fileRow, { backgroundColor: cardBg, borderBottomColor: borderColor }]}
                                        activeOpacity={0.7}
                                        onPress={() => {
                                            if (att.url) Linking.openURL(att.url);
                                        }}
                                    >
                                        <View style={[styles.fileIconBox, { backgroundColor: icon.color + '18' }]}>
                                            <Text style={[styles.fileIconText, { color: icon.color }]}>{icon.label}</Text>
                                        </View>
                                        <View style={styles.fileInfo}>
                                            <Text style={[styles.fileName, { color: textColor }]} numberOfLines={1}>
                                                {att.fileName || 'Không có tên'}
                                            </Text>
                                            <View style={styles.fileMetaRow}>
                                                <Text style={[styles.fileMeta, { color: subTextColor }]}>
                                                    {formatFileSize(att.fileSize)}
                                                </Text>
                                                <Ionicons name="time-outline" size={12} color={subTextColor} style={{ marginLeft: 8, marginRight: 2 }} />
                                                <Text style={[styles.fileMeta, { color: subTextColor }]}>
                                                    {formatDate(att.createdAt)}
                                                </Text>
                                            </View>
                                        </View>
                                        <Ionicons name="download-outline" size={20} color={subTextColor} />
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    );
                }}
            />
        );
    };

    // --- Links Tab ---
    const renderLinksTab = () => {
        const linkItems = data.filter(msg => msg.content && extractLinks(msg.content).length > 0);
        if (linkItems.length === 0 && !loading) {
            return (
                <View style={styles.emptyContainer}>
                    <Ionicons name="link-outline" size={48} color={subTextColor} style={{ marginBottom: 12 }} />
                    <Text style={[styles.emptyText, { color: subTextColor }]}>Chưa có link được chia sẻ</Text>
                </View>
            );
        }

        return (
            <FlatList
                data={linkItems}
                keyExtractor={(item) => item._id}
                onEndReached={loadMore}
                onEndReachedThreshold={0.3}
                ListFooterComponent={loading ? <ActivityIndicator style={{ paddingVertical: 16 }} color="#0084ff" /> : null}
                renderItem={({ item: msg }) => {
                    const links = extractLinks(msg.content || '');
                    return (
                        <View style={{ marginBottom: 4 }}>
                            {links.map((link, idx) => (
                                <TouchableOpacity
                                    key={`${msg._id}-${idx}`}
                                    style={[styles.linkRow, { backgroundColor: cardBg, borderBottomColor: borderColor }]}
                                    activeOpacity={0.7}
                                    onPress={() => Linking.openURL(link)}
                                >
                                    <Ionicons name="link-outline" size={20} color="#0084ff" style={{ marginRight: 10 }} />
                                    <View style={{ flex: 1 }}>
                                        <Text style={[styles.linkText, { color: '#0084ff' }]} numberOfLines={2}>{link}</Text>
                                        <Text style={[styles.fileMeta, { color: subTextColor }]}>{formatDate(msg.createdAt)}</Text>
                                    </View>
                                    <Ionicons name="open-outline" size={18} color={subTextColor} />
                                </TouchableOpacity>
                            ))}
                        </View>
                    );
                }}
            />
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]} edges={['top', 'bottom']}>
            {/* Header */}
            <View style={[styles.header, { backgroundColor: '#0084ff' }]}>
                <TouchableOpacity style={styles.headerBack} onPress={() => router.back()}>
                    <Ionicons name="arrow-back" size={24} color="#fff" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Kho lưu trữ</Text>
                <View style={{ width: 40 }} />
            </View>

            {/* Tabs */}
            <View style={[styles.tabBar, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
                {TABS.map((tab, i) => (
                    <TouchableOpacity
                        key={tab}
                        style={[styles.tab, activeTab === i && styles.tabActive]}
                        onPress={() => { setActiveTab(i); setFileSearch(''); setLinkSearch(''); }}
                    >
                        <Text style={[styles.tabText, { color: activeTab === i ? '#0084ff' : subTextColor }, activeTab === i && styles.tabTextActive]}>
                            {tab}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Search */}
            {(activeTab === 1 || activeTab === 2) && (
                <View style={[styles.searchBar, { backgroundColor: cardBg }]}>
                    <Ionicons name="search-outline" size={18} color={subTextColor} style={{ marginRight: 8 }} />
                    <TextInput
                        style={[styles.searchInput, { color: textColor }]}
                        placeholder={activeTab === 1 ? 'Tìm kiếm file' : 'Tìm kiếm link'}
                        placeholderTextColor={subTextColor}
                        value={activeTab === 1 ? fileSearch : linkSearch}
                        onChangeText={activeTab === 1 ? setFileSearch : setLinkSearch}
                    />
                </View>
            )}

            <View style={[styles.filterWrap, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    <TouchableOpacity
                        style={[styles.filterChip, { backgroundColor: !senderId ? '#eaf4ff' : (isDark ? '#242424' : '#f0f2f5') }]}
                        onPress={() => setSenderId('')}
                    >
                        <Text style={[styles.filterChipText, { color: !senderId ? '#0084ff' : subTextColor }]}>Người gửi</Text>
                    </TouchableOpacity>
                    {activeParticipants.map((participant) => {
                        const participantId = String(participant.user?._id || '');
                        const selected = senderId === participantId;
                        return (
                            <TouchableOpacity
                                key={participantId}
                                style={[styles.filterChip, { backgroundColor: selected ? '#eaf4ff' : (isDark ? '#242424' : '#f0f2f5') }]}
                                onPress={() => setSenderId(selected ? '' : participantId)}
                            >
                                <Text style={[styles.filterChipText, { color: selected ? '#0084ff' : subTextColor }]} numberOfLines={1}>
                                    {getParticipantName(participant)}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    {[
                        { label: 'Ngày gửi', value: '' },
                        { label: '7 ngày', value: '7d' },
                        { label: '30 ngày', value: '30d' },
                        { label: '90 ngày', value: '90d' },
                    ].map((item) => {
                        const selected = dateFilter === item.value;
                        return (
                            <TouchableOpacity
                                key={item.value || 'all'}
                                style={[styles.filterChip, { backgroundColor: selected ? '#eaf4ff' : (isDark ? '#242424' : '#f0f2f5') }]}
                                onPress={() => setDateFilter(item.value)}
                            >
                                <Text style={[styles.filterChipText, { color: selected ? '#0084ff' : subTextColor }]}>{item.label}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* Content */}
            <View style={styles.content}>
                {activeTab === 0 && renderMediaTab()}
                {activeTab === 1 && renderFilesTab()}
                {activeTab === 2 && renderLinksTab()}
            </View>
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
    headerBack: { padding: 8, width: 40, alignItems: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#fff', letterSpacing: 0.3 },
    tabBar: {
        flexDirection: 'row',
        borderBottomWidth: 1,
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 2.5,
        borderBottomColor: 'transparent',
    },
    tabActive: {
        borderBottomColor: '#0084ff',
    },
    tabText: {
        fontSize: 14,
        fontWeight: '500',
    },
    tabTextActive: {
        fontWeight: '700',
        color: '#0084ff',
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginHorizontal: 12,
        marginTop: 10,
        borderRadius: 10,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        padding: 0,
    },
    filterWrap: {
        borderBottomWidth: 1,
        paddingTop: 10,
        paddingBottom: 8,
        gap: 8,
    },
    filterRow: {
        paddingHorizontal: 12,
        gap: 8,
    },
    filterChip: {
        minHeight: 34,
        maxWidth: 180,
        borderRadius: 17,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    filterChipText: {
        fontSize: 13,
        fontWeight: '700',
    },
    content: {
        flex: 1,
        paddingHorizontal: GRID_SPACING,
        paddingTop: 8,
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 80,
    },
    emptyText: {
        textAlign: 'center',
        fontSize: 14,
    },
    groupLabel: {
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 10,
        marginTop: 4,
        paddingHorizontal: 8,
    },
    mediaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: GRID_SPACING,
    },
    mediaItem: {
        width: IMAGE_SIZE,
        height: IMAGE_SIZE,
        borderRadius: 2,
        overflow: 'hidden',
    },
    mediaThumb: {
        width: '100%',
        height: '100%',
        backgroundColor: '#e5e7eb',
        alignItems: 'center',
        justifyContent: 'center',
    },
    videoPlayOverlay: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(0,0,0,0.5)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    videoDurationBadge: {
        position: 'absolute',
        bottom: 4,
        right: 4,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.55)',
        borderRadius: 4,
        paddingHorizontal: 4,
        paddingVertical: 2,
    },
    fileRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderRadius: 10,
        marginBottom: 6,
        marginHorizontal: 4,
    },
    fileIconBox: {
        width: 44,
        height: 44,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    fileIconText: {
        fontSize: 12,
        fontWeight: '800',
    },
    fileInfo: {
        flex: 1,
    },
    fileName: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 3,
    },
    fileMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    fileMeta: {
        fontSize: 12,
    },
    linkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderRadius: 10,
        marginBottom: 6,
        marginHorizontal: 4,
    },
    linkText: {
        fontSize: 14,
        marginBottom: 2,
    },
});
