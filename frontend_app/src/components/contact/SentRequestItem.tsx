import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';
import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface SentRequestItemProps {
    item: {
        id: string;
        name: string;
        avatar: string;
        time: string; // ISO date string
    };
    onRevoke: (id: string) => void;
}

const getTimeAgo = (dateString: string) => {
    try {
        return formatDistanceToNow(new Date(dateString), { addSuffix: true, locale: vi });
    } catch (error) {
        return 'Vừa xong';
    }
};

export const SentRequestItem = React.memo(({ item, onRevoke }: SentRequestItemProps) => {
    return (
        <View style={styles.container}>
            <Image
                source={{ uri: item.avatar }}
                style={styles.avatar}
                contentFit="cover"
                transition={200}
            />

            <View style={styles.info}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.source}>Tìm kiếm số điện thoại</Text>
                <Text style={styles.time}>{getTimeAgo(item.time)}</Text>
            </View>

            <TouchableOpacity
                style={styles.revokeButton}
                onPress={() => onRevoke(item.id)}
            >
                <Text style={styles.revokeText}>Thu Hồi</Text>
            </TouchableOpacity>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: '#fff',
        borderBottomWidth: 0.5,
        borderBottomColor: '#f0f0f0',
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#f0f0f0',
        marginRight: 12,
    },
    info: {
        flex: 1,
        justifyContent: 'center',
    },
    name: {
        fontSize: 16,
        fontWeight: '500',
        color: '#000',
        marginBottom: 2,
    },
    source: {
        fontSize: 13,
        color: '#666',
        marginBottom: 2,
    },
    time: {
        fontSize: 13,
        color: '#666',
    },
    revokeButton: {
        backgroundColor: '#E5E7EB',
        paddingVertical: 6,
        paddingHorizontal: 16,
        borderRadius: 16,
        marginLeft: 8,
    },
    revokeText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#000',
    },
});
