import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';

interface FriendItemProps {
    avatar: string;
    name: string;
    onPress: () => void;
}

export const FriendItem: React.FC<FriendItemProps> = ({ avatar, name, onPress }) => {
    return (
        <TouchableOpacity style={styles.container} onPress={onPress}>
            <Image source={{ uri: avatar }} style={styles.avatar} contentFit="cover" />
            <Text style={styles.name}>{name}</Text>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: 'white',
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#E0E0E0',
        marginRight: 16,
    },
    name: {
        fontSize: 16,
        fontWeight: '500',
        color: '#000',
    },
});
