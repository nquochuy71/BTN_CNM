import React, { useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, useColorScheme, Animated, Text } from 'react-native';
import { Tabs } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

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
      {isFocused && (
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
      )}
    </TouchableOpacity>
  );
}

interface TabBarProps {
  state: any;
  descriptors: any;
  navigation: any;
  colorScheme: string | null;
}

function CustomTabBar({ state, descriptors, navigation, colorScheme }: TabBarProps) {
  const isDark = colorScheme === 'dark';

  const tabs = [
    { 
      name: 'messages', 
      icon: 'message-text', 
      iconOutline: 'message-text-outline',
      IconComponent: MaterialCommunityIcons,
      label: 'Tin nhắn' 
    },
    { 
      name: 'contacts', 
      icon: 'account-group', 
      iconOutline: 'account-group-outline',
      IconComponent: MaterialCommunityIcons,
      label: 'Danh bạ' 
    },
    { 
      name: 'feed', 
      icon: 'compass', 
      iconOutline: 'compass-outline',
      IconComponent: MaterialCommunityIcons,
      label: 'Khám phá' 
    },
    { 
      name: 'profile', 
      icon: 'account-circle', 
      iconOutline: 'account-circle-outline',
      IconComponent: MaterialCommunityIcons,
      label: 'Cá nhân' 
    },
  ];

  return (
    <View
      style={[
        styles.tabBar,
        {
          backgroundColor: isDark ? '#1a1a1a' : '#fff',
          borderTopColor: isDark ? '#333' : '#e5e5e5',
        },
      ]}
    >
      {/* First two tabs */}
      <View style={styles.tabsContainer}>
        {tabs.slice(0, 2).map((tab, index) => (
          <TabButton
            key={tab.name}
            tab={tab}
            isFocused={state.index === index}
            onPress={() => navigation.navigate(tab.name)}
            isDark={isDark}
          />
        ))}
      </View>

      {/* Create Post Button */}
      <TouchableOpacity
        style={styles.createButton}
        onPress={() => navigation.navigate('feed', { screen: 'create' })}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons name="plus" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Last two tabs */}
      <View style={styles.tabsContainer}>
        {tabs.slice(2, 4).map((tab, index) => (
          <TabButton
            key={tab.name}
            tab={tab}
            isFocused={state.index === index + 2}
            onPress={() => navigation.navigate(tab.name)}
            isDark={isDark}
          />
        ))}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} colorScheme={colorScheme} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="messages" options={{ title: 'Tin nhắn' }} />
      <Tabs.Screen name="contacts" options={{ title: 'Danh bạ' }} />
      <Tabs.Screen name="feed" options={{ title: 'Khám phá' }} />
      <Tabs.Screen name="profile" options={{ title: 'Cá nhân' }} />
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
    paddingBottom: 15,
    height: 80,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    gap: 2,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 30,
  },
  tabLabel: {
    fontSize: 11,
    marginTop: 2,
    color: '#0084ff',
    fontWeight: '600',
    marginBottom: 10,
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