import { Contact } from '@/src/types/contact';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface Props {
    item: Contact;
    isDark: boolean;
    onPress: () => void;
}

export const ContactItem = React.memo(({ item, isDark, onPress }: Props) => {
    const textColor = isDark ? '#fff' : '#000';
    const iconColor = isDark ? '#fff' : '#000';

    return (
        <TouchableOpacity
            style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}
            onPress={onPress}
        >
            <View style={styles.leftSection}>
                <View style={styles.avatarWrapper}>
                    <Image
                        source={{ uri: item.avatar }}
                        style={styles.avatar}
                        contentFit="cover"
                        transition={200}
                    />
                    {item.isOnline && (
                        <View style={[styles.onlineDot, { borderColor: isDark ? '#000' : '#fff' }]} />
                    )}
                </View>

                <Text style={[styles.name, { color: textColor }]} numberOfLines={1}>
                    {item.name}
                </Text>
            </View>

            <View style={styles.actionButtons}>
                <TouchableOpacity style={styles.iconButton}>
                    <Ionicons name="call-outline" size={24} color={iconColor} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.iconButton}>
                    <Ionicons name="videocam-outline" size={24} color={iconColor} />
                </TouchableOpacity>
            </View>
        </TouchableOpacity>
    );
});

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: '#fff',
    },
    leftSection: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 16,
    },
    avatarWrapper: {
        position: 'relative',
        marginRight: 16,
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#f0f0f0',
    },
    onlineDot: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: '#31A24C',
        borderWidth: 2,
    },
    name: {
        fontSize: 20,
        fontWeight: '400',
        flex: 1,
    },
    actionButtons: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconButton: {
        padding: 8,
        marginLeft: 8,
    },
});