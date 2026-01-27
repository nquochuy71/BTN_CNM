import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function IncomingCallScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { width, height } = useWindowDimensions();

  const handleAccept = () => {
    router.push('/(tabs)/video-call/123');
  };

  const handleReject = () => {
    router.back();
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Caller Info */}
      <View style={styles.callerInfoContainer}>
        <Image
          source={{ uri: 'https://api.dicebear.com/7.x/avataaars/svg?seed=An' }}
          style={styles.callerAvatar}
        />
        <Text style={[styles.callerName, { color: isDark ? '#fff' : '#000' }]}>
          An Nguyễn
        </Text>
        <Text style={[styles.callTypeText, { color: isDark ? '#999' : '#666' }]}>
          Cuộc gọi video
        </Text>
      </View>

      {/* Call Buttons */}
      <View style={styles.buttonsContainer}>
        <TouchableOpacity
          style={[
            styles.actionButton,
            {
              backgroundColor: isDark ? '#ff4757' : '#ff4757',
            },
          ]}
          onPress={handleReject}
        >
          <Ionicons name="close" size={32} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionButton,
            {
              backgroundColor: isDark ? '#0084ff' : '#0084ff',
            },
          ]}
          onPress={handleAccept}
        >
          <Ionicons name="videocam" size={32} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Bottom Info */}
      <View style={styles.infoContainer}>
        <Text style={[styles.infoText, { color: isDark ? '#999' : '#666' }]}>
          Nhấn để chấp nhận hoặc từ chối
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  callerInfoContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callerAvatar: { width: 120, height: 120, borderRadius: 60, marginBottom: 20 },
  callerName: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  callTypeText: { fontSize: 14 },
  buttonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 32,
  },
  actionButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoContainer: {
    alignItems: 'center',
    paddingBottom: 24,
  },
  infoText: { fontSize: 13 },
});
