import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, Dimensions, ActivityIndicator } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import authService from '../src/services/authService';
import { useAppAlert } from '../src/hooks/useAppAlert';

export default function QRScanScreen() {
  const { showAlert } = useAppAlert();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const lockedRef = useRef(false);
  const router = useRouter();

  const [step, setStep] = useState<1 | 2>(1);
  const lastScannedUuid = useRef<string | null>(null);
  const [secureUuid, setSecureUuid] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(3);
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!permission) {
      requestPermission();
    }
  }, [permission]);

  // Bộ đếm đếm ngược 3 giây cho nút Xác Nhận
  useEffect(() => {
    if (secureUuid && countdown > 0) {
      const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [secureUuid, countdown]);

  const handleBarCodeScanned = async ({ type, data }: { type: string; data: string }) => {
    if (lockedRef.current) return;

    if (data.startsWith('zalo-qr-login:')) {
      const uuid = data.split(':')[1];
      if (uuid === lastScannedUuid.current) return; // Prevent spamming API for same code

      lockedRef.current = true;
      lastScannedUuid.current = uuid;

      try {
        await authService.scanQRLogin(uuid);
        setStep(2);
      } catch (error: any) {
        lastScannedUuid.current = null;
      } finally {
        lockedRef.current = false;
      }
    } else if (data.startsWith('zalo-qr-secure:')) {
      const uuid = data.split(':')[1];
      lockedRef.current = true;
      setScanned(true); // Ngừng quét
      setSecureUuid(uuid);
      setCountdown(3); // Bắt đầu đợi 3 giây
    } else {
      lockedRef.current = true;
      setScanned(true);
      showAlert({
        title: 'Không hợp lệ',
        message: 'Mã QR không thuộc phiên Đăng nhập Website này.',
        type: 'warning',
        actions: [
          {
            label: 'Thử lại',
            style: 'primary',
            onPress: () => {
              lockedRef.current = false;
              setScanned(false);
            },
          },
        ],
      });
    }
  };

  const handleConfirmLogin = async () => {
    if (!secureUuid) return;
    setIsConfirming(true);
    try {
      const res = await authService.confirmQRLogin(secureUuid);
      if (res.success || (res as any).message === 'Thành công') {
        showAlert({
          title: 'Thành công',
          message: 'Đăng nhập Zalo Web thành công!',
          type: 'success',
          actions: [
            {
              label: 'Về trang chủ',
              style: 'primary',
              onPress: () => router.back(),
            },
          ],
        });
      }
    } catch (error: any) {
      showAlert({
        title: 'Lỗi',
        message: error.response?.data?.message || 'Không thể xác nhận mã QR',
        type: 'error',
        actions: [
          {
            label: 'Thử lại',
            style: 'primary',
            onPress: () => {
              lockedRef.current = false;
              setScanned(false);
              setSecureUuid(null);
              setStep(1);
              lastScannedUuid.current = null;
            },
          },
          { label: 'Đóng', style: 'cancel', onPress: () => router.back() },
        ],
      });
    } finally {
      setIsConfirming(false);
    }
  };

  if (!permission) {
    return <View style={styles.container} />;
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={28} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>Quét mã QR</Text>
          <View style={{ width: 28 }} />
        </View>
        <View style={styles.centerPrompt}>
          <Text style={styles.message}>Tính năng này cần quyền sử dụng Camera điện thoại để quét mã vạch.</Text>
          <TouchableOpacity style={styles.button} onPress={requestPermission}>
            <Text style={styles.buttonText}>Cấp quyền Camera</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.buttonCancel} onPress={() => router.back()}>
            <Text style={styles.buttonText}>Từ chối</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const { width } = Dimensions.get('window');
  const overlaySize = width * 0.75;

  return (
    <View style={styles.container}>
      <CameraView 
        style={StyleSheet.absoluteFillObject} 
        facing="back"
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
        barcodeScannerSettings={{
          barcodeTypes: ["qr"],
        }}
      />
      
      {/* Lớp phủ màn hình ngoài CameraView */}
      <View style={StyleSheet.absoluteFillObject}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={28} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>Quét mã đăng nhập</Text>
          <View style={{ width: 28 }} />
        </View>

        <View style={styles.overlay}>
          <View style={styles.unfocusedContainer} />
          <View style={styles.middleContainer}>
            <View style={styles.unfocusedContainer} />
            <View style={[styles.focusedContainer, { width: overlaySize, height: overlaySize }]}>
              <View style={[styles.corner, styles.cornerTL, step === 2 && { borderColor: '#4caf50' }]} />
              <View style={[styles.corner, styles.cornerTR, step === 2 && { borderColor: '#4caf50' }]} />
              <View style={[styles.corner, styles.cornerBL, step === 2 && { borderColor: '#4caf50' }]} />
              <View style={[styles.corner, styles.cornerBR, step === 2 && { borderColor: '#4caf50' }]} />
            </View>
            <View style={styles.unfocusedContainer} />
          </View>
          <View style={styles.unfocusedContainer}>
            <Text style={styles.guideText}>
              {step === 1 
                ? 'Đưa vùng quét chứa toàn bộ QR Code ở màn hình Website Zalo máy tính để đăng nhập.'
                : 'Đã nhận dạng thiết bị, hãy tiếp tục giữ camera hướng vào màn hình để xác thực...'}
            </Text>
          </View>
        </View>
      </View>

      {/* Màn hình Xác nhận Đăng nhập (Popup đè lên khi quét secure QR) */}
      {secureUuid && (
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmBox}>
            <Ionicons name="desktop-outline" size={50} color="#0084ff" style={{ alignSelf: 'center', marginBottom: 15 }} />
            <Text style={styles.confirmTitle}>Xác nhận đăng nhập</Text>
            <Text style={styles.confirmText}>Bạn đang yêu cầu đăng nhập Zalo trên thiết bị máy tính khác. Vui lòng xác nhận để hoàn tất.</Text>
            
            <View style={styles.actionRow}>
              <TouchableOpacity 
                style={styles.confirmCancelBtn}
                onPress={() => {
                  setSecureUuid(null);
                  setScanned(false);
                  lockedRef.current = false;
                  setStep(1);
                  lastScannedUuid.current = null;
                }}>
                <Text style={styles.confirmCancelText}>Hủy</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.confirmOkBtn, countdown > 0 && { backgroundColor: '#ccc' }]}
                disabled={countdown > 0 || isConfirming}
                onPress={handleConfirmLogin}>
                {isConfirming ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.confirmOkText}>
                    Đăng nhập {countdown > 0 ? `(${countdown}s)` : ''}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  centerPrompt: { flex: 1, justifyContent: 'center', paddingHorizontal: 20 },
  message: { textAlign: 'center', paddingBottom: 24, fontSize: 15, color: '#ddd', lineHeight: 22 },
  button: { backgroundColor: '#0084ff', paddingVertical: 14, borderRadius: 8, marginBottom: 12, alignItems: 'center' },
  buttonCancel: { backgroundColor: '#333', paddingVertical: 14, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 50, paddingHorizontal: 20, paddingBottom: 15, backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 2 },
  backButton: { padding: 5 },
  title: { color: '#fff', fontSize: 18, fontWeight: '600' },
  overlay: { flex: 1 },
  unfocusedContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  middleContainer: { flexDirection: 'row' },
  focusedContainer: { backgroundColor: 'transparent', position: 'relative' },
  guideText: { color: '#fff', textAlign: 'center', marginTop: 30, fontSize: 14, paddingHorizontal: 40, lineHeight: 22 },
  corner: { position: 'absolute', width: 40, height: 40, borderColor: '#0084ff', borderWidth: 4 },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 10 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 10 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 10 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 10 },

  confirmOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  confirmBox: {
    width: '85%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  confirmTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  confirmText: { fontSize: 15, color: '#555', textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  actionRow: { flexDirection: 'row', gap: 12 },
  confirmCancelBtn: { flex: 1, paddingVertical: 14, backgroundColor: '#f0f0f0', borderRadius: 8, alignItems: 'center' },
  confirmCancelText: { fontSize: 15, fontWeight: '600', color: '#333' },
  confirmOkBtn: { flex: 1, paddingVertical: 14, backgroundColor: '#0084ff', borderRadius: 8, alignItems: 'center' },
  confirmOkText: { fontSize: 15, fontWeight: '600', color: '#fff' }
});
