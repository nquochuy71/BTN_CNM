import { Colors } from '@/src/constants/colors';
import { Image } from 'expo-image';
import React from 'react';
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const { width } = Dimensions.get('window');

interface FriendRequestItemProps {
    item: {
        id: string;
        name: string;
        avatar: string;
        time: string;
        message?: string;
    };
    onAccept: (id: string) => void;
    onDecline: (id: string) => void;
}

export const FriendRequestItem = React.memo(({ item, onAccept, onDecline }: FriendRequestItemProps) => {

    const date = new Date(item.time);
    const dateString = `${date.getDate()}/${date.getMonth() + 1}`;

    return (
        <View style={styles.container}>
            <View style={styles.upperContent}>
                <Image
                    source={{ uri: item.avatar }}
                    style={styles.avatar}
                    contentFit="cover"
                    transition={200}
                />
                <View style={styles.info}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.source}>
                        {dateString} • Từ tìm kiếm số điện thoại
                    </Text>
                </View>
            </View>

            <View style={styles.messageBox}>
                <Text style={styles.messageText}>
                    {item.message || `Xin chào, mình là ${item.name}. Mình biết bạn qua số điện thoại.`}
                </Text>
            </View>

            <View style={styles.actions}>
                <TouchableOpacity
                    style={[styles.button, styles.declineButton]}
                    onPress={() => onDecline(item.id)}
                >
                    <Text style={styles.declineText}>Từ chối</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.button, styles.acceptButton]}
                    onPress={() => onAccept(item.id)}
                >
                    <Text style={styles.acceptText}>Đồng ý</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: '#fff',
        marginBottom: 8,
    },
    upperContent: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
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
    },
    name: {
        fontSize: 16,
        fontWeight: '600',
        color: '#000',
        marginBottom: 4,
    },
    source: {
        fontSize: 13,
        color: '#666',
    },
    messageBox: {
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 8,
        padding: 12,
        marginBottom: 12,
        marginLeft: 60,
    },
    messageText: {
        fontSize: 14,
        color: '#333',
        lineHeight: 20,
    },
    actions: {
        flexDirection: 'row',
        marginLeft: 60,
        gap: 12,
    },
    button: {
        flex: 1,
        height: 36,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 20,
    },
    declineButton: {
        backgroundColor: '#E5E7EB',
    },
    acceptButton: {
        backgroundColor: '#E5F3FF',
    },
    declineText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#000',
    },
    acceptText: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.primary,
    },
});
