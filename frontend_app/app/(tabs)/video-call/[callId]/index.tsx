import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

export default function VideoCallScreen() {
  const router = useRouter();
  const { callId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { width, height } = useWindowDimensions();
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [callTime, setCallTime] = useState('00:00');

  React.useEffect(() => {
    let seconds = 0;
    const interval = setInterval(() => {
      seconds += 1;
      const minutes = Math.floor(seconds / 60);
      const secs = seconds % 60;
      setCallTime(
        `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleEndCall = () => {
    alert('Kết thúc cuộc gọi');
    router.back();
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: '#000' }]}>
      {/* Video Area */}
      <View style={[styles.videoContainer, { height: height - 160 }]}>
        <View style={styles.remoteVideo}>
          <Ionicons name="videocam" size={64} color="#0084ff" />
          <Text style={styles.callerName}>An Nguyễn</Text>
        </View>

        <View style={styles.localVideo}>
          <Ionicons name="person" size={40} color="#0084ff" />
        </View>
      </View>

      {/* Call Info */}
      <View style={styles.callInfo}>
        <Text style={styles.callTime}>{callTime}</Text>
      </View>

      {/* Controls */}
      <View style={styles.controlsContainer}>
        <TouchableOpacity
          style={[
            styles.controlButton,
            { backgroundColor: isMuted ? '#ff4757' : '#333' },
          ]}
          onPress={() => setIsMuted(!isMuted)}
        >
          <Ionicons name={isMuted ? 'mic-off' : 'mic'} size={28} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.controlButton,
            { backgroundColor: isVideoOff ? '#ff4757' : '#333' },
          ]}
          onPress={() => setIsVideoOff(!isVideoOff)}
        >
          <Ionicons name={isVideoOff ? 'videocam-off' : 'videocam'} size={28} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlButton, { backgroundColor: '#333' }]}
        >
          <Ionicons name="swap-horizontal" size={28} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlButton, { backgroundColor: '#ff4757' }]}
          onPress={handleEndCall}
        >
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  videoContainer: {
    backgroundColor: '#000',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  remoteVideo: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  callerName: { color: '#fff', fontSize: 16, marginTop: 12 },
  localVideo: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 80,
    height: 100,
    backgroundColor: '#333',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callInfo: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  callTime: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  controlsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 16,
    paddingBottom: 24,
  },
  controlButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
