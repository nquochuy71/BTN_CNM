import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ActivityIndicator,
  useColorScheme,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import authService from '../../src/services/authService';
import { useAppAlert } from '../../src/hooks/useAppAlert';
import { useI18n } from '../../src/i18n/useI18n';

export default function QrLoginScreen() {
  const { t } = useI18n();
  const { showAlert } = useAppAlert();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scanned || confirming) return;

    // Kiểm tra format QR: "zalo-qr-login:{uuid}"
    if (!data.startsWith('zalo-qr-login:')) {
      showAlert({
        title: t('auth.qr.invalidQrTitle'),
        message: t('auth.qr.invalidQrMessage'),
        type: 'warning',
      });
      return;
    }

    setScanned(true);
    setConfirming(true);
    const uuid = data.replace('zalo-qr-login:', '');

    try {
      await authService.confirmQRLogin(uuid);
      showAlert({
        title: t('auth.qr.successTitle'),
        message: t('auth.qr.successMessage'),
        type: 'success',
        actions: [{ label: t('common.ok'), style: 'primary', onPress: () => router.back() }],
      });
    } catch (error: any) {
      showAlert({
        title: t('auth.qr.invalidQrTitle'),
        message: error?.response?.data?.message || t('auth.qr.expiredFallback'),
        type: 'error',
        actions: [{
          label: t('auth.qr.retry'),
          style: 'primary',
          onPress: () => {
            setScanned(false);
            setConfirming(false);
          },
        }],
      });
    }
  };

  if (!permission) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
        <ActivityIndicator size="large" color="#0084ff" />
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
        <View style={styles.content}>
          <MaterialCommunityIcons name="camera-off" size={60} color="#999" />
          <Text style={[styles.title, { color: isDark ? '#fff' : '#000', marginTop: 16 }]}>
            {t('auth.qr.cameraPermissionTitle')}
          </Text>
          <Text style={[styles.description, { color: isDark ? '#ccc' : '#666' }]}>
            {t('auth.qr.cameraPermissionDescription')}
          </Text>
          <TouchableOpacity style={styles.button} onPress={requestPermission}>
            <Text style={styles.buttonText}>{t('auth.qr.grantCamera')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
            <Text style={{ color: '#0084ff', fontSize: 14 }}>{`← ${t('common.back')}`}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: '#000' }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialCommunityIcons name="chevron-left" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: '#fff' }]}>{t('auth.qr.scanTitle')}</Text>
        <View style={{ width: 28 }} />
      </View>

      {/* Camera */}
      <View style={styles.cameraWrapper}>
        <CameraView
          style={styles.camera}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
        >
          {/* Overlay */}
          <View style={styles.overlay}>
            <View style={styles.scanFrame}>
              {/* Corner indicators */}
              <View style={[styles.corner, styles.topLeft]} />
              <View style={[styles.corner, styles.topRight]} />
              <View style={[styles.corner, styles.bottomLeft]} />
              <View style={[styles.corner, styles.bottomRight]} />
            </View>
          </View>
        </CameraView>
      </View>

      {/* Bottom Info */}
      <View style={styles.bottomInfo}>
        {confirming ? (
          <View style={{ alignItems: 'center' }}>
            <ActivityIndicator size="small" color="#0084ff" />
            <Text style={styles.bottomText}>{t('auth.qr.confirming')}</Text>
          </View>
        ) : (
          <>
            <Text style={styles.bottomText}>
              {t('auth.qr.scanGuide')}
            </Text>
            {scanned && (
              <TouchableOpacity
                style={styles.rescanButton}
                onPress={() => { setScanned(false); setConfirming(false); }}
              >
                <Text style={styles.rescanText}>{t('auth.qr.rescan')}</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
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
    backgroundColor: 'rgba(0,0,0,0.5)',
    zIndex: 10,
  },
  headerTitle: { fontSize: 18, fontWeight: '600' },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  description: { fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20, marginBottom: 24 },
  button: {
    backgroundColor: '#0084ff',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  cameraWrapper: { flex: 1 },
  camera: { flex: 1 },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  scanFrame: {
    width: 250,
    height: 250,
    borderWidth: 0,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#0084ff',
  },
  topLeft: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  topRight: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  bottomInfo: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  bottomText: { color: '#fff', fontSize: 14, textAlign: 'center', marginTop: 8 },
  rescanButton: {
    marginTop: 12,
    backgroundColor: '#0084ff',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 6,
  },
  rescanText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
