import React from 'react';
import { View, TextInput, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface SearchHeaderProps {
  searchText: string;
  setSearchText: (text: string) => void;
  rightAction?: React.ReactNode;
  placeholder?: string;
}

export const SearchHeader: React.FC<SearchHeaderProps> = ({ 
  searchText, 
  setSearchText, 
  rightAction,
  placeholder = "Tìm kiếm" 
}) => {
  const insets = useSafeAreaInsets();

  return (
    <LinearGradient
      colors={['#1e7bfd', '#13baf7']}
      start={{ x: 0, y: 1 }}
      end={{ x: 1, y: 0 }}
      style={{ paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 10 : 0) }}
    >
      <View style={styles.headerContent}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={24} color="#fff" />
          <TextInput
            style={styles.searchInput}
            placeholder={placeholder}
            placeholderTextColor="rgba(255,255,255,0.8)"
            value={searchText}
            onChangeText={setSearchText}
          />
        </View>
        {rightAction && (
          <View style={styles.rightActions}>
            {rightAction}
          </View>
        )}
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#fff',
    height: 40,
    paddingVertical: 0,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
});
