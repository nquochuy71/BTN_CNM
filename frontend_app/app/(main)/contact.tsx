
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { FlatList, Platform, SafeAreaView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { FriendItem } from '../../src/components/contact/FriendItem';
import { Colors } from '../../src/constants/colors';
import { relationshipService } from '../../src/services/relationshipService';

export default function ContactScreen() {
    const [friends, setFriends] = React.useState<any[]>([]);
    const [refreshing, setRefreshing] = React.useState(false);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        fetchFriends();
    }, []);

    const fetchFriends = async () => {
        try {
            const data = await relationshipService.getFriends();

            if (Array.isArray(data)) {
                const formattedData = data.map((friend: any) => {
                    const firstName = friend.firstName || '';
                    const lastName = friend.lastName || '';
                    const fullName = `${firstName} ${lastName}`.trim();
                    const name = fullName || friend.username || friend.email || 'Unknown';

                    return {
                        id: friend._id,
                        name: name,
                        avatar: friend.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`,
                    };
                });
                setFriends(formattedData);
            }
        } catch (error) {
            console.error('Failed to fetch friends:', error);
        } finally {
            setRefreshing(false);
            setLoading(false);
        }
    };

    const handleRefresh = () => {
        setRefreshing(true);
        fetchFriends();
    };

    const renderListHeader = () => (
        <View style={styles.menuContainer}>
            {/* Friend Requests */}
            <TouchableOpacity style={styles.menuItem}>
                <View style={[styles.menuIconContainer, { backgroundColor: Colors.primary }]}>
                    <Ionicons name="person-add" size={20} color="white" />
                </View>
                <Text style={styles.menuText}>Lời mời kết bạn</Text>
            </TouchableOpacity>

            <View style={styles.separator} />

            {/* Friend Suggestions */}
            <TouchableOpacity style={styles.menuItem}>
                <View style={[styles.menuIconContainer, { backgroundColor: Colors.success }]}>
                    <Ionicons name="people" size={20} color="white" />
                </View>
                <Text style={styles.menuText}>Gợi ý kết bạn</Text>
                <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
        </View>
    );

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />

            {/* Header with Search and Chat Icon */}
            <View style={styles.header}>
                <View style={styles.searchContainer}>
                    <Ionicons name="search-outline" size={20} color={Colors.textSecondary} style={styles.searchIcon} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Tìm kiếm bạn bè..."
                        placeholderTextColor={Colors.textSecondary}
                    />
                </View>
                <TouchableOpacity style={styles.headerBtn}>
                    <Ionicons name="chatbox-ellipses-outline" size={24} color={Colors.textPrimary} />
                </TouchableOpacity>
            </View>

            {/* Contact List */}
            <FlatList
                data={friends}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                    <FriendItem
                        name={item.name}
                        avatar={item.avatar}
                        onPress={() => { }}
                    />
                )}
                ListHeaderComponent={renderListHeader}
                contentContainerStyle={styles.listContent}
                refreshing={refreshing}
                onRefresh={handleRefresh}
                ListEmptyComponent={
                    !loading ? (
                        <View style={styles.emptyContainer}>
                            <Text style={styles.emptyText}>Chưa có bạn bè nào</Text>
                        </View>
                    ) : null
                }
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: Colors.background,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: Colors.background,
    },
    searchContainer: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.backgroundSecondary,
        borderRadius: 8,
        paddingHorizontal: 10,
        height: 40,
        marginRight: 10,
    },
    searchIcon: {
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 16,
        color: Colors.textPrimary,
    },
    headerBtn: {
        padding: 4,
    },
    menuContainer: {
        marginBottom: 8,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: Colors.background,
    },
    menuIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    menuText: {
        fontSize: 16,
        color: Colors.textPrimary,
        flex: 1,
    },
    separator: {
        height: 1,
        backgroundColor: Colors.backgroundSecondary,
        marginLeft: 72,
    },
    listContent: {
        paddingBottom: 20,
    },
    emptyContainer: {
        padding: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyText: {
        color: Colors.textSecondary,
        fontSize: 16,
    }
});
