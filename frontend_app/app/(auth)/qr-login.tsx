import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function QrLoginScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { width } = useWindowDimensions();
  const scaleAnim = new Animated.Value(0);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialCommunityIcons name="chevron-left" size={28} color="#0084ff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
          Đăng nhập QR
        </Text>
        <View style={{ width: 28 }} />
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text style={[styles.title, { color: isDark ? '#fff' : '#000' }]}>
          Quét mã QR để đăng nhập
        </Text>

        <Text style={[styles.description, { color: isDark ? '#ccc' : '#666' }]}>
          Mở Zalo trên điện thoại của bạn và quét mã QR bên dưới
        </Text>

        {/* QR Code Placeholder */}
        <View
          style={[
            styles.qrContainer,
            {
              backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
              borderColor: isDark ? '#333' : '#e5e5e5',
              width: width - 48,
              height: width - 48,
            },
          ]}
        >
          <Animated.View
            style={[
              styles.qrBox,
              {
                opacity: scaleAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.3, 1],
                }),
              },
            ]}
          >
            <MaterialCommunityIcons
              name="qrcode-scan"
              size={80}
              color="#0084ff"
            />
          </Animated.View>
          <Text style={[styles.qrText, { color: isDark ? '#999' : '#666' }]}>
            Mã QR sẽ xuất hiện tại đây
          </Text>
        </View>

        {/* Info */}
        <View style={[styles.infoBox, { backgroundColor: isDark ? '#1a1a1a' : '#e6f2ff' }]}>
          <MaterialCommunityIcons
            name="information"
            size={20}
            color="#0084ff"
            style={{ marginRight: 12 }}
          />
          <Text style={[styles.infoText, { color: isDark ? '#fff' : '#000' }]}>
            Mã QR sẽ hết hạn sau 2 phút
          </Text>
        </View>

        {/* Alternative Login */}
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.linkText, { color: '#0084ff' }]}>
            ← Quay lại đăng nhập bằng cách khác
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    marginBottom: 32,
    textAlign: 'center',
    lineHeight: 20,
  },
  qrContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 24,
  },
  qrBox: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  qrText: {
    marginTop: 16,
    fontSize: 12,
  },
  infoBox: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 24,
    alignItems: 'center',
  },
  infoText: {
    fontSize: 13,
    flex: 1,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
