import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function EditProfileScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [fullName, setFullName] = useState('Tên của bạn');
  const [bio, setBio] = useState('Tôi là một người tuyệt vời!');
  const [location, setLocation] = useState('Hà Nội, Việt Nam');

  const handleSave = () => {
    alert('Thông tin đã được cập nhật!');
    router.back();
  };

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
          Chỉnh sửa hồ sơ
        </Text>
        <TouchableOpacity onPress={handleSave}>
          <Text style={styles.saveButton}>Lưu</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Avatar Section */}
        <View style={[styles.avatarSection, { backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5' }]}>
          <Image
            source={{ uri: 'https://api.dicebear.com/7.x/avataaars/svg?seed=User' }}
            style={styles.profileImage}
          />
          <TouchableOpacity style={styles.changeAvatarButton}>
            <Ionicons name="camera" size={20} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.changeCoverButton}>
            <Ionicons name="image" size={18} color="#0084ff" />
            <Text style={styles.changeCoverText}>Thay đổi ảnh bìa</Text>
          </TouchableOpacity>
        </View>

        {/* Form Fields */}
        <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          <Text style={[styles.label, { color: isDark ? '#999' : '#666' }]}>Tên đầy đủ</Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: isDark ? '#333' : '#f5f5f5',
                color: isDark ? '#fff' : '#000',
              },
            ]}
            value={fullName}
            onChangeText={setFullName}
            placeholder="Tên đầy đủ của bạn"
            placeholderTextColor={isDark ? '#666' : '#999'}
          />
        </View>

        <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          <Text style={[styles.label, { color: isDark ? '#999' : '#666' }]}>Tiểu sử</Text>
          <TextInput
            style={[
              styles.input,
              styles.bioInput,
              {
                backgroundColor: isDark ? '#333' : '#f5f5f5',
                color: isDark ? '#fff' : '#000',
              },
            ]}
            value={bio}
            onChangeText={setBio}
            placeholder="Hãy nói gì đó về bạn"
            placeholderTextColor={isDark ? '#666' : '#999'}
            multiline
          />
        </View>

        <View style={[styles.section, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          <Text style={[styles.label, { color: isDark ? '#999' : '#666' }]}>Vị trí</Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: isDark ? '#333' : '#f5f5f5',
                color: isDark ? '#fff' : '#000',
              },
            ]}
            value={location}
            onChangeText={setLocation}
            placeholder="Vị trí của bạn"
            placeholderTextColor={isDark ? '#666' : '#999'}
          />
        </View>

        {/* Additional Options */}
        <View style={[styles.optionsSection, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
          {[
            { icon: 'mail', label: 'Đổi email' },
            { icon: 'lock-closed', label: 'Đổi mật khẩu' },
            { icon: 'call', label: 'Cập nhật số điện thoại' },
          ].map((option, i) => (
            <TouchableOpacity
              key={i}
              style={[
                styles.optionItem,
                {
                  borderBottomColor: isDark ? '#333' : '#f0f0f0',
                  borderBottomWidth: i < 2 ? 1 : 0,
                },
              ]}
            >
              <Ionicons name={option.icon as any} size={20} color="#0084ff" style={{ marginRight: 12 }} />
              <Text style={[styles.optionLabel, { color: isDark ? '#fff' : '#000' }]}>
                {option.label}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={isDark ? '#666' : '#ccc'} style={{ marginLeft: 'auto' }} />
            </TouchableOpacity>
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
  saveButton: { color: '#0084ff', fontSize: 16, fontWeight: '600' },
  content: { paddingVertical: 12 },
  avatarSection: { alignItems: 'center', paddingVertical: 24, position: 'relative' },
  profileImage: { width: 100, height: 100, borderRadius: 50, marginBottom: 12 },
  changeAvatarButton: {
    position: 'absolute',
    bottom: 12,
    right: '25%',
    backgroundColor: '#0084ff',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  changeCoverButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#0084ff20',
    borderRadius: 6,
    marginTop: 12,
  },
  changeCoverText: { color: '#0084ff', fontSize: 13, fontWeight: '500', marginLeft: 6 },
  section: { marginHorizontal: 12, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 8 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 8 },
  input: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
    fontSize: 14,
  },
  bioInput: { minHeight: 80 },
  optionsSection: { marginHorizontal: 12, marginTop: 12, borderRadius: 8, overflow: 'hidden' },
  optionItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  optionLabel: { fontSize: 14, fontWeight: '500' },
});
