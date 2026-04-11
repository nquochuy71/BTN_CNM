import React, { useState, useEffect } from 'react';
import { View, TextInput, StyleSheet, TouchableOpacity, Platform, Text, Image, FlatList, ActivityIndicator, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { userService } from '../../services/userService';
import { useRouter } from 'expo-router';
import { useI18n } from '@/src/i18n/useI18n';

interface SearchHeaderProps {
  searchText: string;
  setSearchText: (text: string) => void;
  rightAction?: React.ReactNode;
  placeholder?: string;
  enableDropdownSearch?: boolean;
  onSubmitSearch?: (query: string) => void;
}

const { height } = Dimensions.get('window');

export const SearchHeader: React.FC<SearchHeaderProps> = ({ 
  searchText, 
  setSearchText, 
  rightAction,
  placeholder,
  enableDropdownSearch = true,
  onSubmitSearch,
}) => {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [debouncedText, setDebouncedText] = useState(searchText);
  const [showDropdown, setShowDropdown] = useState(false);
  const resolvedPlaceholder = placeholder ?? t('common.search');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedText(searchText);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchText]);

  useEffect(() => {
    if (!enableDropdownSearch) {
      setResults([]);
      setShowDropdown(false);
      setLoading(false);
      return;
    }

    if (debouncedText.trim().length === 0) {
      setResults([]);
      setShowDropdown(false);
      return;
    }

    const fetchResults = async () => {
      setLoading(true);
      setShowDropdown(true);
      try {
        const data = await userService.searchUser(debouncedText);
        setResults(data || []);
      } catch (error) {
        console.error("Search error:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchResults();
  }, [debouncedText, enableDropdownSearch]);

  const handleResultPress = (user: any) => {
    setShowDropdown(false);
    setSearchText('');
    
    // Giả sử backend trả về field isFriend hoặc status, nếu không có ta mặc định là 'NONE' 
    // để nút "Kết bạn" hiện ra ngay lập tức thay vì hiện skeleton.
    const initialStatus = user.isFriend ? 'FRIEND' : (user.relationStatus || 'NONE');
    const initialName = `${user.lastName || ''} ${user.firstName || ''}`.trim() || user.username;
    const initialAvatar = user.avatar || `https://ui-avatars.com/api/?name=${user.username}&background=random`;
    
    router.push({
      pathname: `/(tabs)/profile/${user._id}`,
      params: { 
        initialStatus,
        initialName,
        initialAvatar
      }
    } as any);
  };

  const handleSubmitSearch = () => {
    const query = searchText.trim();
    if (!query) return;

    setShowDropdown(false);
    onSubmitSearch?.(query);
  };

  const renderResultItem = ({ item }: { item: any }) => {
    const fullName = `${item.lastName || ''} ${item.firstName || ''}`.trim() || item.username;
    return (
      <TouchableOpacity style={styles.resultItem} onPress={() => handleResultPress(item)}>
        <Image 
          source={{ uri: item.avatar || `https://ui-avatars.com/api/?name=${item.username}&background=random` }} 
          style={styles.avatar} 
        />
        <View style={styles.userInfo}>
          <Text style={styles.userName} numberOfLines={1}>{fullName}</Text>
          <Text style={styles.userUsername} numberOfLines={1}>@{item.username}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#1e7bfd', '#13baf7']}
        start={{ x: 0, y: 1 }}
        end={{ x: 1, y: 0 }}
        style={{ paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 10 : 0) }}
      >
        <View style={styles.headerContent}>
          <View style={styles.searchBar}>
            <TouchableOpacity onPress={handleSubmitSearch} activeOpacity={0.8}>
              <Ionicons name="search" size={24} color="#fff" />
            </TouchableOpacity>
            <TextInput
              style={styles.searchInput}
              placeholder={resolvedPlaceholder}
              placeholderTextColor="rgba(255,255,255,0.8)"
              value={searchText}
              returnKeyType="search"
              onSubmitEditing={handleSubmitSearch}
              onChangeText={(text) => {
                setSearchText(text);
                if (enableDropdownSearch && text.trim().length > 0) setShowDropdown(true);
              }}
              onFocus={() => {
                if (enableDropdownSearch && searchText.trim().length > 0) setShowDropdown(true);
              }}
            />
            {searchText.length > 0 && (
              <TouchableOpacity onPress={() => {
                setSearchText('');
                setShowDropdown(false);
              }}>
                <Ionicons name="close-circle" size={20} color="#fff" style={{ opacity: 0.8 }} />
              </TouchableOpacity>
            )}
          </View>
          {rightAction && (
            <View style={styles.rightActions}>
              {rightAction}
            </View>
          )}
        </View>
      </LinearGradient>

      {/* Dropdown Overlay */}
      {enableDropdownSearch && showDropdown && (
        <View style={[styles.dropdownOverlay, { top: Math.max(insets.top, Platform.OS === 'android' ? 10 : 0) + 52 }]}>
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color="#1e7bfd" />
              <Text style={styles.loadingText}>{t('search.loadingUsers')}</Text>
            </View>
          ) : results.length > 0 ? (
            <FlatList
              data={results}
              keyExtractor={(item) => item._id}
              renderItem={renderResultItem}
              keyboardShouldPersistTaps="handled"
              style={styles.resultsList}
              contentContainerStyle={styles.resultsContent}
            />
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>{t('search.noResult')}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    zIndex: 1000, // Ensure it overlays correctly
  },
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
  dropdownOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    maxHeight: height * 0.5, // Take up to half the screen for results
    backgroundColor: '#fff',
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  resultsList: {
    maxHeight: height * 0.5,
  },
  resultsContent: {
    paddingVertical: 8,
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 2,
  },
  userUsername: {
    fontSize: 14,
    color: '#888',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginLeft: 10,
    color: '#666',
    fontSize: 14,
  },
  emptyContainer: {
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: '#666',
    fontSize: 14,
  },
});
