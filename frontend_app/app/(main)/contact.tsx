import React from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, SectionList, SafeAreaView, StatusBar, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FriendItem } from '../../src/components/contact/FriendItem';

// Dummy Data matches the image
const FRIENDS_DATA = [
    {
        title: 'A',
        data: [
            { id: '1', name: 'An Nguyễn', avatar: 'https://i.pravatar.cc/150?u=10' },
            { id: '2', name: 'Anh Thư', avatar: 'https://i.pravatar.cc/150?u=11' },
        ]
    },
    {
        title: 'B',
        data: [
            { id: '3', name: 'Bảo Quốc', avatar: 'https://i.pravatar.cc/150?u=12' },
            { id: '4', name: 'Bích Ngọc', avatar: 'https://i.pravatar.cc/150?u=13' },
        ]
    },
    {
        title: 'C',
        data: [
            { id: '5', name: 'Cường Phạm', avatar: 'https://i.pravatar.cc/150?u=14' },
        ]
    },
    {
        title: 'D',
        data: [
            { id: '6', name: 'Duy Trần', avatar: 'https://i.pravatar.cc/150?u=15' },
        ]
    }
];

export default function ContactScreen() {

    const renderSectionHeader = ({ section: { title } }: { section: { title: string } }) => (
        <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeaderText}>{title}</Text>
        </View>
    );

    const renderListHeader = () => (
        <View style={styles.menuContainer}>
            {/* Friend Requests */}
            <TouchableOpacity style={styles.menuItem}>
                <View style={[styles.menuIconContainer, { backgroundColor: '#0068FF' }]}>
                    <Ionicons name="person-add" size={20} color="white" />
                </View>
                <Text style={styles.menuText}>Lời mời kết bạn</Text>
                <View style={styles.badge}>
                    <Text style={styles.badgeText}>3</Text>
                </View>
            </TouchableOpacity>

            <View style={styles.separator} />

            {/* Friend Suggestions */}
            <TouchableOpacity style={styles.menuItem}>
                <View style={[styles.menuIconContainer, { backgroundColor: '#31A24C' }]}>
                    <Ionicons name="people" size={20} color="white" />
                </View>
                <Text style={styles.menuText}>Gợi ý kết bạn</Text>
                <Ionicons name="chevron-forward" size={20} color="#B0B0B0" />
            </TouchableOpacity>
        </View>
    );

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="dark-content" backgroundColor="#fff" />

            {/* Header with Search and Chat Icon */}
            <View style={styles.header}>
                <View style={styles.searchContainer}>
                    <Ionicons name="search-outline" size={20} color="#767A7F" style={styles.searchIcon} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Tìm kiếm bạn bè..."
                        placeholderTextColor="#767A7F"
                    />
                </View>
                <TouchableOpacity style={styles.headerBtn}>
                    <Ionicons name="chatbox-ellipses-outline" size={24} color="#000" />
                </TouchableOpacity>
            </View>

            {/* Contact List */}
            <SectionList
                sections={FRIENDS_DATA}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                    <FriendItem
                        name={item.name}
                        avatar={item.avatar}
                        onPress={() => { }}
                    />
                )}
                renderSectionHeader={renderSectionHeader}
                ListHeaderComponent={renderListHeader}
                contentContainerStyle={styles.listContent}
                stickySectionHeadersEnabled={false} // Match standard list feel, can be true if preferred
            />

            {/* Alphabet Sidebar (Visual only for now) */}
            <View style={styles.alphabetSidebar}>
                {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', '#'].map(char => (
                    <Text key={char} style={styles.sidebarText}>{char}</Text>
                ))}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#fff',
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: '#fff',
    },
    searchContainer: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F3F4F6', // Light gray background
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
        color: '#000',
    },
    headerBtn: {
        padding: 4,
    },
    menuContainer: {
        marginBottom: 8, // Space before list
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: '#fff',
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
        color: '#000',
        flex: 1,
    },
    badge: {
        backgroundColor: '#EF4D4D',
        borderRadius: 10,
        height: 20,
        minWidth: 20,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 6,
    },
    badgeText: {
        color: 'white',
        fontSize: 12,
        fontWeight: 'bold',
    },
    separator: {
        height: 1,
        backgroundColor: '#F5F5F5',
        marginLeft: 72, // Offset to align with text
    },
    sectionHeader: {
        backgroundColor: '#F4F5F7', // Light gray section bg
        paddingVertical: 6,
        paddingHorizontal: 16,
    },
    sectionHeaderText: {
        fontWeight: '600',
        color: '#0068FF', // Blue color for section titles matching Zalo
        fontSize: 14,
    },
    listContent: {
        paddingBottom: 20,
    },
    alphabetSidebar: {
        position: 'absolute',
        right: 4,
        top: 150,
        bottom: 50,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sidebarText: {
        fontSize: 10,
        color: '#767A7F',
        marginVertical: 2,
    },
});
