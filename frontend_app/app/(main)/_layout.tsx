import { Tabs } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function TabLayout() {
    const colorScheme = useColorScheme();

    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarStyle: Platform.select({
                    ios: { position: 'absolute' },
                    default: {},
                }),
            }}>
            <Tabs.Screen
                name="home"
                options={{
                    title: 'Tin nhắn',
                    tabBarIcon: ({ color }) => <Ionicons size={28} name="chatbubble-ellipses-outline" color={color} />,
                }}
            />
            <Tabs.Screen
                name="contact"
                options={{
                    title: 'Danh bạ',
                    tabBarIcon: ({ color }) => <Ionicons size={28} name="people-outline" color={color} />,
                }}
            />
            <Tabs.Screen
                name="clock"
                options={{
                    title: 'Khám phá',
                    tabBarIcon: ({ color }) => <Ionicons size={28} name="globe-outline" color={color} />,
                }}
            />
            <Tabs.Screen
                name="profile"
                options={{
                    title: 'Cá nhân',
                    tabBarIcon: ({ color }) => <Ionicons size={28} name="person-outline" color={color} />,
                }}
            />
        </Tabs>
    );
}
