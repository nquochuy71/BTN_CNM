import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function UserProfileScreen() {
  const router = useRouter();
  const { userId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [isFriend, setIsFriend] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
          Hồ sơ
        </Text>
        <TouchableOpacity>
          <Ionicons name="ellipsis-vertical" size={24} color={isDark ? '#999' : '#666'} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Cover Photo & Profile */}
        <View
          style={[
            styles.profileHeader,
            { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
          ]}
        >
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1495462310493-b6fef2ff216f?w=400&h=200&fit=crop' }}
            style={styles.coverPhoto}
          />
          <View style={styles.profileInfoContainer}>
            <Image
              source={{ uri: `https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}` }}
              style={styles.profileImage}
            />
            <View style={styles.profileInfo}>
              <Text style={[styles.profileName, { color: isDark ? '#fff' : '#000' }]}>
                Trần Quốc Bảo
              </Text>
              <Text style={[styles.profileStatus, { color: isDark ? '#999' : '#666' }]}>
                Đang hoạt động 2 phút trước
              </Text>
            </View>
          </View>
        </View>

        {/* Stats */}
        <View
          style={[
            styles.statsContainer,
            { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
          ]}
        >
          {[
            { label: 'Bạn bè', value: '256' },
            { label: 'Bài viết', value: '48' },
            { label: 'Ảnh', value: '123' },
          ].map((stat, i) => (
            <View key={i} style={styles.statItem}>
              <Text style={[styles.statValue, { color: '#0084ff' }]}>{stat.value}</Text>
              <Text style={[styles.statLabel, { color: isDark ? '#999' : '#666' }]}>
                {stat.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[
              styles.primaryButton,
              { backgroundColor: isFriend ? '#e5e5e5' : '#0084ff' },
            ]}
            onPress={() => setIsFriend(!isFriend)}
          >
            <Ionicons
              name={isFriend ? 'person-remove' : 'person-add'}
              size={18}
              color={isFriend ? '#000' : '#fff'}
            />
            <Text
              style={[
                styles.buttonText,
                { color: isFriend ? '#000' : '#fff' },
              ]}
            >
              {isFriend ? 'Bỏ kết bạn' : 'Kết bạn'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.secondaryButton,
              { backgroundColor: isDark ? '#333' : '#e5e5e5' },
            ]}
            onPress={() => setIsFollowing(!isFollowing)}
          >
            <Ionicons
              name={isFollowing ? 'eye-off' : 'eye'}
              size={18}
              color={isFollowing ? '#ff4757' : isDark ? '#999' : '#666'}
            />
            <Text
              style={[
                styles.buttonText,
                { color: isFollowing ? '#ff4757' : isDark ? '#999' : '#666' },
              ]}
            >
              {isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.secondaryButton,
              { backgroundColor: isDark ? '#333' : '#e5e5e5' },
            ]}
          >
            <Ionicons
              name="chatbubble-outline"
              size={18}
              color={isDark ? '#999' : '#666'}
            />
            <Text
              style={[
                styles.buttonText,
                { color: isDark ? '#999' : '#666' },
              ]}
            >
              Tin nhắn
            </Text>
          </TouchableOpacity>
        </View>

        {/* Bio Section */}
        <View
          style={[
            styles.section,
            { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#000' }]}>
            Về tôi
          </Text>
          <Text style={[styles.bioText, { color: isDark ? '#ddd' : '#333' }]}>
            Lập trình viên Full-stack, yêu thích công nghệ và khám phá những điều mới.
          </Text>
        </View>

        {/* Info Section */}
        <View
          style={[
            styles.section,
            { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' },
          ]}
        >
          {[
            { icon: 'briefcase', label: 'Công việc', value: 'Lập trình viên tại ABC Company' },
            { icon: 'school', label: 'Học tập', value: 'ĐH Công Nghệ' },
            { icon: 'location', label: 'Vị trí', value: 'Hà Nội, Việt Nam' },
            { icon: 'heart', label: 'Quan hệ', value: 'Độc thân' },
          ].map((info, i) => (
            <View
              key={i}
              style={[
                styles.infoItem,
                {
                  borderBottomColor: isDark ? '#333' : '#e5e5e5',
                  borderBottomWidth: i < 3 ? 1 : 0,
                },
              ]}
            >
              <Ionicons name={info.icon as any} size={18} color="#0084ff" style={{ marginRight: 12 }} />
              <View style={styles.infoContent}>
                <Text style={[styles.infoLabel, { color: isDark ? '#999' : '#666' }]}>
                  {info.label}
                </Text>
                <Text style={[styles.infoValue, { color: isDark ? '#fff' : '#000' }]}>
                  {info.value}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '600' },
  content: { paddingVertical: 12 },
  profileHeader: { paddingBottom: 12 },
  coverPhoto: { width: '100%', height: 150 },
  profileInfoContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    marginTop: -40,
    marginBottom: 12,
  },
  profileImage: { width: 80, height: 80, borderRadius: 40, borderWidth: 3, borderColor: '#fff', marginRight: 12 },
  profileInfo: { flex: 1, marginBottom: 8 },
  profileName: { fontSize: 18, fontWeight: '700', marginBottom: 2 },
  profileStatus: { fontSize: 12 },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 16,
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: 8,
  },
  statItem: { alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  statLabel: { fontSize: 12 },
  actionButtons: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    marginBottom: 12,
    gap: 8,
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 6,
    gap: 6,
  },
  secondaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 6,
    gap: 6,
  },
  buttonText: { fontSize: 13, fontWeight: '600' },
  section: { marginHorizontal: 12, marginBottom: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  bioText: { fontSize: 14, lineHeight: 20 },
  infoItem: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12 },
  infoContent: { flex: 1 },
  infoLabel: { fontSize: 12, marginBottom: 2 },
  infoValue: { fontSize: 14, fontWeight: '500' },
});
