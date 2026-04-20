import { useI18n } from '@/src/i18n/useI18n';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs, usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, TouchableOpacity, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface TabButtonProps {
  tab: any;
  isFocused: boolean;
  onPress: () => void;
  isDark: boolean;
}

function TabButton({ tab, isFocused, onPress, isDark }: TabButtonProps) {
  const opacityAnim = useRef(new Animated.Value(isFocused ? 1 : 0)).current;
  const translateYAnim = useRef(new Animated.Value(isFocused ? 0 : 5)).current;
  const IconComponent = tab.IconComponent;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacityAnim, {
        toValue: isFocused ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.spring(translateYAnim, {
        toValue: isFocused ? 0 : 5,
        useNativeDriver: true,
        friction: 8,
      }),
    ]).start();
  }, [isFocused]);

  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.tabButton}
      activeOpacity={0.7}
    >
      <View style={styles.iconContainer}>
        <IconComponent
          name={isFocused ? tab.icon : tab.iconOutline}
          size={26}
          color={isFocused ? '#0084ff' : isDark ? '#999' : '#65676b'}
        />
      </View>
      <Animated.Text
        style={[
          styles.tabLabel,
          {
            opacity: opacityAnim,
            transform: [{ translateY: translateYAnim }],
          },
        ]}
      >
        {tab.label}
      </Animated.Text>
    </TouchableOpacity>
  );
}

interface TabBarProps {
  state: any;
  descriptors: any;
  navigation: any;
  colorScheme: 'light' | 'dark' | null | undefined;
}

function CustomTabBar({ state, descriptors, navigation, colorScheme }: TabBarProps) {
  const { t } = useI18n();
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 12);
  const tabBarHeight = 64 + bottomInset;

  const getRouteIndex = (routeName: string) =>
    state.routes.findIndex((route: any) => route.name === routeName);

  const tabs = [
    {
      name: 'messages',
      icon: 'message-text',
      iconOutline: 'message-text-outline',
      IconComponent: MaterialCommunityIcons,
      label: t('tabs.messages')
    },
    {
      name: 'contacts',
      icon: 'account-group',
      iconOutline: 'account-group-outline',
      IconComponent: MaterialCommunityIcons,
      label: t('tabs.contacts')
    },
    {
      name: 'feed',
      icon: 'compass',
      iconOutline: 'compass-outline',
      IconComponent: MaterialCommunityIcons,
      label: t('tabs.feed')
    },
    {
      name: 'profile',
      icon: 'account-circle',
      iconOutline: 'account-circle-outline',
      IconComponent: MaterialCommunityIcons,
      label: t('tabs.profile')
    },
  ];

  const handleTabPress = (tabName: string) => {
    if (tabName === 'profile') {
      navigation.navigate('profile', { screen: 'index' });
      return;
    }

    navigation.navigate(tabName);
  };

  return (
    <View
      style={[
        styles.tabBar,
        {
          backgroundColor: isDark ? '#1a1a1a' : '#fff',
          borderTopColor: isDark ? '#333' : '#e5e5e5',
          paddingBottom: bottomInset,
          height: tabBarHeight,
        },
      ]}
    >
      {/* First two tabs */}
      <View style={styles.tabsContainer}>
        {tabs.slice(0, 2).map((tab, index) => (
          <TabButton
            key={tab.name}
            tab={tab}
            isFocused={state.index === getRouteIndex(tab.name)}
            onPress={() => handleTabPress(tab.name)}
            isDark={isDark}
          />
        ))}
      </View>

      {/* Create Post Button */}
      <TouchableOpacity
        style={styles.createButton}
        onPress={() => navigation.navigate('post', { screen: 'create' })}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons name="plus" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Last two tabs */}
      <View style={styles.tabsContainer}>
        {tabs.slice(2, 4).map((tab) => (
          <TabButton
            key={tab.name}
            tab={tab}
            isFocused={state.index === getRouteIndex(tab.name)}
            onPress={() => handleTabPress(tab.name)}
            isDark={isDark}
          />
        ))}
      </View>
    </View>
  );
}

import * as SecureStore from 'expo-secure-store';
import { chatDB } from '../../src/db/database';
import { conversationService } from '../../src/services/conversationService';
import { postService } from '../../src/services/postService';
import { userService } from '../../src/services/userService';
import { callSocket, chatSocket, reactionSocket, socketCore } from '../../src/socket';
import { useAuthStore } from '../../src/store/useAuthStore';
import { useNotificationStore } from '../../src/store/useNotificationStore';
import { appAlert } from '../../src/utils/appAlertAdapter';
import { unreadCountCache } from '../../src/utils/unreadCountCache';

export default function TabsLayout() {
  const { t } = useI18n();
  const colorScheme = useColorScheme();
  const router = useRouter();
  const pathname = usePathname();
  const normalizedPathname = pathname || '';
  const isVideoCallRoute = /\/video-call(\/|$)/.test(normalizedPathname);
  const shouldHideTabBar =
    /^\/messages\/.+/.test(normalizedPathname) ||
    /^\/\(tabs\)\/messages\/.+/.test(normalizedPathname) ||
    isVideoCallRoute;
  const pathnameRef = useRef(normalizedPathname);
  const lastIncomingCallKeyRef = useRef<{ key: string; ts: number } | null>(null);
  const lastJoinRequestAlertRef = useRef<{ key: string; ts: number } | null>(null);
  const { user, isAuthenticated } = useAuthStore();
  const addReactionNotification = useNotificationStore((state) => state.addReactionNotification);
  const removeReactionNotification = useNotificationStore((state) => state.removeReactionNotification);

  useEffect(() => {
    pathnameRef.current = normalizedPathname;
  }, [normalizedPathname]);

  useEffect(() => {
    const initializeApp = async () => {
      // Initialize database first
      try {
        await chatDB.initialize();
        console.log('[TabsLayout] Database initialized');

        // Restore unreadCountCache from database
        try {
          const unreadCounts = await chatDB.getAllUnreadCounts();
          for (const [conversationId, unreadCount] of Object.entries(unreadCounts)) {
            await unreadCountCache.setCacheFromServer(conversationId, unreadCount);
          }
          console.log('[TabsLayout] Restored unreadCountCache from database');
        } catch (cacheError) {
          console.warn('[TabsLayout] Failed to restore unreadCountCache:', cacheError);
        }
      } catch (error) {
        console.warn('[TabsLayout] Database initialization failed:', error);
      }

      // Then connect sockets
      if (isAuthenticated && user?._id) {
        const token = await SecureStore.getItemAsync('access_token');
        const authToken = token || '';
        if (token) {
          console.log('[TabsLayout] Initializing sockets for user:', user._id);
          chatSocket.connect(user._id, authToken);
          socketCore.connect(user._id, authToken); // Kích hoạt friendSocket và các module dùng core
          reactionSocket.connect(user._id, authToken);
        }

        // Call socket should stay connected to receive incoming calls globally.
        callSocket.connect(user._id, authToken);
      }
    };

    initializeApp();

    return () => {
      chatSocket.disconnect();
      socketCore.disconnect();
      reactionSocket.disconnect();
      callSocket.disconnect();
    };
  }, [isAuthenticated, user?._id]);

  useEffect(() => {
    const handleIncomingCall = (data: {
      callerId: string;
      conversationId: string;
      callType: 'video' | 'audio';
      sessionId?: string;
      isGroupCall?: boolean;
    }) => {
      if (!data?.callerId || !data?.conversationId) return;

      const currentPath = pathnameRef.current;
      const isIncomingCallScreen = /\/video-call\/incoming(\/|$)/.test(currentPath);
      const isActiveCallScreen = /\/video-call\/(?!incoming(?:\/|$))[^/?]+/.test(currentPath);

      // Keep ignoring new incoming calls while user is already inside an active call screen.
      if (isActiveCallScreen) return;

      const callKey = data.sessionId || `${data.conversationId}:${data.callerId}:${data.callType}`;
      const now = Date.now();
      const dedupeWindowMs = data.sessionId ? 1200 : 250;
      const duplicateCall =
        lastIncomingCallKeyRef.current?.key === callKey &&
        now - lastIncomingCallKeyRef.current.ts < dedupeWindowMs;

      if (duplicateCall) {
        return;
      }

      lastIncomingCallKeyRef.current = { key: callKey, ts: now };

      setTimeout(() => {
        const marker = lastIncomingCallKeyRef.current;
        if (marker?.key === callKey && marker.ts === now) {
          lastIncomingCallKeyRef.current = null;
        }
      }, 5000);

      const query =
        `conversationId=${encodeURIComponent(data.conversationId)}` +
        `&callerId=${encodeURIComponent(data.callerId)}` +
        `&callType=${encodeURIComponent(data.callType)}` +
        `&isGroupCall=${data.isGroupCall ? '1' : '0'}` +
        (data.sessionId ? `&sessionId=${encodeURIComponent(data.sessionId)}` : '') +
        `&_attempt=${encodeURIComponent(String(now))}`;

      const incomingRoute = `/(tabs)/video-call/incoming?${query}`;

      if (isIncomingCallScreen) {
        router.replace(incomingRoute as any);
      } else {
        router.push(incomingRoute as any);
      }
    };

    const clearIncomingMarker = (data: { conversationId?: string; sessionId?: string }) => {
      if (!lastIncomingCallKeyRef.current?.key) return;

      if (data?.sessionId && lastIncomingCallKeyRef.current.key === data.sessionId) {
        lastIncomingCallKeyRef.current = null;
        return;
      }

      if (!data?.conversationId) return;

      if (lastIncomingCallKeyRef.current.key.startsWith(`${data.conversationId}:`)) {
        lastIncomingCallKeyRef.current = null;
      }
    };

    const clearIncomingOnReject = (data: { conversationId: string }) => {
      clearIncomingMarker(data);
    };

    const clearIncomingOnEnd = (data: { conversationId: string }) => {
      clearIncomingMarker(data);
    };

    const clearIncomingOnGroupEnd = (data: { conversationId?: string }) => {
      clearIncomingMarker(data);
    };

    callSocket.onIncomingCall(handleIncomingCall);
    callSocket.onCallRejected(clearIncomingOnReject);
    callSocket.onCallEnded(clearIncomingOnEnd);
    callSocket.onGroupCallEnded(clearIncomingOnGroupEnd);

    return () => {
      callSocket.offIncomingCall(handleIncomingCall);
      callSocket.offCallRejected(clearIncomingOnReject);
      callSocket.offCallEnded(clearIncomingOnEnd);
      callSocket.offGroupCallEnded(clearIncomingOnGroupEnd);
    };
  }, [router]);

  useEffect(() => {
    const handleJoinRequestedAlert = async (data: any) => {
      const conversationId = String(data?.conversationId || '');
      const requestUserId = String(data?.user?._id || '');

      if (!conversationId || !user?._id) return;
      if (requestUserId && requestUserId === String(user._id)) return;

      const dedupeKey = `${conversationId}:${requestUserId || 'unknown'}`;
      const now = Date.now();
      if (
        lastJoinRequestAlertRef.current?.key === dedupeKey &&
        now - lastJoinRequestAlertRef.current.ts < 1500
      ) {
        return;
      }
      lastJoinRequestAlertRef.current = { key: dedupeKey, ts: now };

      try {
        const conversationRes = await conversationService.getById(conversationId);
        const conversation = conversationRes?.data || conversationRes;

        if (!conversation || String(conversation?.type || '') !== 'GROUP') return;
        if (!conversation?.settings?.requireApproval) return;

        const currentUserId = String(user._id || '');
        const creatorId = String(conversation?.creator?._id || conversation?.creator || '');
        const me = (conversation?.participants || []).find(
          (p: any) => String(p?.user?._id || p?.user || '') === currentUserId
        );

        const isCreator = Boolean(currentUserId && creatorId && currentUserId === creatorId);
        const isDeputy = Boolean(me?.isAdmin) && !isCreator;
        if (!isCreator && !isDeputy) return;

        const currentPath = pathnameRef.current || '';
        const requestsPath = `/messages/${conversationId}/member-requests`;
        if (currentPath.includes(requestsPath)) return;

        const requesterName = `${data?.user?.firstName || ''} ${data?.user?.lastName || ''}`.trim() || 'Một thành viên';
        const groupName = conversation?.name || conversation?.nickname || 'nhóm chat';

        appAlert(
          'Yêu cầu vào nhóm mới',
          `${requesterName} đã gửi yêu cầu tham gia ${groupName}.`,
          [
            { text: 'Đóng', style: 'cancel' },
            {
              text: 'Duyệt ngay',
              onPress: () => {
                router.push(`/(tabs)/messages/${conversationId}/member-requests` as any);
              },
            },
          ]
        );
      } catch {
        // ignore background fetch failures for notification hint
      }
    };

    chatSocket.onGroupJoinRequested(handleJoinRequestedAlert);
    return () => {
      chatSocket.offGroupJoinRequested(handleJoinRequestedAlert);
    };
  }, [router, user?._id]);

  useEffect(() => {
    if (!user?._id) return;

    const handleReactionUpdated = async (data: any) => {
      if (data?.typeFactor !== 'POST') return;
      if (data?.userId === user._id) return;

      const postId = data?.factorId || data?.postId;
      if (!postId) return;

      if (data?.action === 'removed') {
        removeReactionNotification({ postId, actorId: data.userId });
        return;
      }

      if (data?.action !== 'added' && data?.action !== 'updated') return;

      try {
        const post = await postService.getOne(postId);
        if (!post?.userId?._id || post.userId._id !== user._id) return;

        if (data?.action === 'updated') {
          removeReactionNotification({ postId, actorId: data.userId });
        }

        let actorName = 'Một người dùng';
        let actorAvatar: string | undefined;

        try {
          const actor = await userService.getById(data.userId);
          const fullName = `${actor?.firstName || ''} ${actor?.lastName || ''}`.trim();
          actorName = fullName || actor?.fullname || actor?.username || actorName;
          actorAvatar = actor?.avatar;
        } catch {
          // Keep fallback name/avatar when profile lookup fails.
        }

        addReactionNotification({
          postId,
          actorId: data.userId,
          actorName,
          actorAvatar,
          reactionType: data.type || 'LIKE',
          createdAt: new Date().toISOString(),
        });
      } catch {
        // Ignore failures; notifications are best-effort realtime UI.
      }
    };

    reactionSocket.onReactionUpdated(handleReactionUpdated);
    return () => {
      reactionSocket.offReactionUpdated(handleReactionUpdated);
    };
  }, [user?._id, addReactionNotification, removeReactionNotification]);

  return (
    <Tabs
      tabBar={(props) => (shouldHideTabBar ? null : <CustomTabBar {...props} colorScheme={colorScheme} />)}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="messages" options={{ title: t('tabs.messages') }} />
      <Tabs.Screen name="contacts" options={{ title: t('tabs.contacts') }} />
      <Tabs.Screen name="feed" options={{ title: t('tabs.feed') }} />
      <Tabs.Screen name="post" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    borderTopWidth: 0.5,
    paddingTop: 10,
    minHeight: 64,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    height: '100%',
    paddingTop: 6,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 28,
    marginBottom: 2,
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 14,
    height: 14,
    color: '#0084ff',
    fontWeight: '600',
  },
  tabsContainer: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  createButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0084ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 8,
    shadowColor: '#0084ff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
});