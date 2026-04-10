import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    ScrollView,
    Alert,
    Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import authService from '../../src/services/authService';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';

interface MfaStatus {
    skipVerifyCount: number;
    mfaEmailVerified: boolean;
    mfaTotpEnabled: boolean;
    mfaRsaEnabled: boolean;
    mfaSetupCompleted: boolean;
    email: string | null;
    canSkip: boolean;
}

export default function VerifySetupScreen() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState<MfaStatus | null>(null);

    // Email state
    const [emailExpanded, setEmailExpanded] = useState(false);
    const [email, setEmail] = useState('');
    const [emailOtp, setEmailOtp] = useState('');
    const [emailOtpSent, setEmailOtpSent] = useState(false);
    const [emailLoading, setEmailLoading] = useState(false);

    // TOTP state
    const [totpExpanded, setTotpExpanded] = useState(false);
    const [totpSecret, setTotpSecret] = useState('');
    const [totpToken, setTotpToken] = useState('');
    const [totpGenerated, setTotpGenerated] = useState(false);
    const [totpLoading, setTotpLoading] = useState(false);

    // RSA state
    const [rsaExpanded, setRsaExpanded] = useState(false);
    const [rsaLoading, setRsaLoading] = useState(false);

    const fetchStatus = useCallback(async () => {
        try {
            const data = await authService.getMfaStatus();
            setStatus(data);
        } catch {
            Alert.alert('Lỗi', 'Không thể tải trạng thái xác thực');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchStatus();
    }, [fetchStatus]);

    const handleSkip = async () => {
        try {
            await authService.skipMfaVerification();
            Alert.alert('Thông báo', 'Đã bỏ qua. Bạn có thể thiết lập sau.');
            router.replace('/(tabs)' as any);
        } catch {
            Alert.alert('Lỗi', 'Không thể bỏ qua');
        }
    };

    const handleContinue = () => {
        router.replace('/(tabs)' as any);
    };

    // ─── Email ───
    const handleEmailSendOtp = async () => {
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            Alert.alert('Lỗi', 'Email không hợp lệ');
            return;
        }
        setEmailLoading(true);
        try {
            await authService.mfaEmailSendOtp(email);
            setEmailOtpSent(true);
            Alert.alert('Thành công', 'Đã gửi mã OTP đến email');
        } catch {
            Alert.alert('Lỗi', 'Gửi OTP thất bại');
        } finally {
            setEmailLoading(false);
        }
    };

    const handleEmailVerify = async () => {
        setEmailLoading(true);
        try {
            await authService.mfaEmailVerify(emailOtp);
            Alert.alert('Thành công', 'Xác thực email thành công!');
            await fetchStatus();
            setEmailExpanded(false);
        } catch {
            Alert.alert('Lỗi', 'OTP không hợp lệ');
        } finally {
            setEmailLoading(false);
        }
    };

    // ─── TOTP ───
    const handleTotpGenerate = async () => {
        setTotpLoading(true);
        try {
            const data = await authService.mfaTotpGenerate();
            setTotpSecret(data.secret);
            setTotpGenerated(true);
        } catch {
            Alert.alert('Lỗi', 'Tạo TOTP thất bại');
        } finally {
            setTotpLoading(false);
        }
    };

    const handleTotpVerify = async () => {
        setTotpLoading(true);
        try {
            await authService.mfaTotpVerify(totpToken);
            Alert.alert('Thành công', 'Xác thực TOTP thành công!');
            await fetchStatus();
            setTotpExpanded(false);
        } catch {
            Alert.alert('Lỗi', 'Mã xác thực không hợp lệ');
        } finally {
            setTotpLoading(false);
        }
    };

    // ─── RSA ───
    const handleRsaGenerate = async () => {
        setRsaLoading(true);
        try {
            const data = await authService.mfaRsaGenerate();
            // Save and share the PEM file
            const fileUri = FileSystem.documentDirectory + 'socialchat_private_key.pem';
            await FileSystem.writeAsStringAsync(fileUri, data.privateKeyPem);
            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(fileUri, { mimeType: 'application/x-pem-file', dialogTitle: 'Lưu khóa bảo mật' });
            } else {
                Alert.alert('Thành công', 'File đã được lưu tại: ' + fileUri);
            }
            await fetchStatus();
            setRsaExpanded(false);
        } catch {
            Alert.alert('Lỗi', 'Tạo RSA thất bại');
        } finally {
            setRsaLoading(false);
        }
    };

    const completedCount = [status?.mfaEmailVerified, status?.mfaTotpEnabled, status?.mfaRsaEnabled].filter(Boolean).length;
    const allCompleted = completedCount === 3;

    if (loading) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#0068FF" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Header */}
                <View style={styles.headerSection}>
                    <View style={styles.shieldIcon}>
                        <Ionicons name="shield-checkmark" size={28} color="#fff" />
                    </View>
                    <Text style={styles.headerTitle}>Thiết lập bảo mật</Text>
                    <Text style={styles.headerSubtitle}>
                        Bảo vệ tài khoản với {3 - completedCount} phương thức còn lại
                    </Text>
                    <View style={styles.progressBar}>
                        {[0, 1, 2].map((i) => (
                            <View key={i} style={[styles.progressDot, i < completedCount && styles.progressDotActive]} />
                        ))}
                    </View>
                </View>

                {/* ═══ Method 1: Email ═══ */}
                <TouchableOpacity
                    style={[styles.methodCard, status?.mfaEmailVerified && styles.methodCardCompleted, emailExpanded && styles.methodCardActive]}
                    onPress={() => !status?.mfaEmailVerified && setEmailExpanded(!emailExpanded)}
                    activeOpacity={status?.mfaEmailVerified ? 1 : 0.7}
                >
                    <View style={styles.methodHeader}>
                        <View style={[styles.methodIcon, { backgroundColor: status?.mfaEmailVerified ? '#dcfce7' : '#eff6ff' }]}>
                            <Ionicons name="mail" size={20} color={status?.mfaEmailVerified ? '#10b981' : '#0068FF'} />
                        </View>
                        <View style={styles.methodInfo}>
                            <Text style={styles.methodTitle}>Xác thực Email</Text>
                            <Text style={styles.methodDesc}>Nhận mã OTP qua email</Text>
                        </View>
                        {status?.mfaEmailVerified ? (
                            <View style={styles.completedBadge}>
                                <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                                <Text style={styles.completedText}>Xong</Text>
                            </View>
                        ) : (
                            <Ionicons name={emailExpanded ? 'chevron-up' : 'chevron-forward'} size={18} color="#9ca3af" />
                        )}
                    </View>
                </TouchableOpacity>
                {emailExpanded && !status?.mfaEmailVerified && (
                    <View style={styles.expandedContent}>
                        {!emailOtpSent ? (
                            <>
                                <TextInput style={styles.expandedInput} placeholder="Nhập email" placeholderTextColor="#999" value={email}
                                    onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
                                <TouchableOpacity style={styles.actionButton} onPress={handleEmailSendOtp} disabled={emailLoading}>
                                    {emailLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.actionButtonText}>Gửi mã OTP</Text>}
                                </TouchableOpacity>
                            </>
                        ) : (
                            <>
                                <Text style={styles.expandedHint}>Mã OTP đã gửi đến {email}</Text>
                                <TextInput style={styles.expandedInput} placeholder="Nhập mã OTP 6 số" placeholderTextColor="#999" value={emailOtp}
                                    onChangeText={setEmailOtp} keyboardType="number-pad" maxLength={6} />
                                <TouchableOpacity style={styles.actionButton} onPress={handleEmailVerify} disabled={emailLoading || !emailOtp}>
                                    {emailLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.actionButtonText}>Xác nhận</Text>}
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                )}

                {/* ═══ Method 2: TOTP ═══ */}
                <TouchableOpacity
                    style={[styles.methodCard, status?.mfaTotpEnabled && styles.methodCardCompleted, totpExpanded && styles.methodCardActive]}
                    onPress={() => !status?.mfaTotpEnabled && setTotpExpanded(!totpExpanded)}
                    activeOpacity={status?.mfaTotpEnabled ? 1 : 0.7}
                >
                    <View style={styles.methodHeader}>
                        <View style={[styles.methodIcon, { backgroundColor: status?.mfaTotpEnabled ? '#dcfce7' : '#fef3c7' }]}>
                            <Ionicons name="phone-portrait" size={20} color={status?.mfaTotpEnabled ? '#10b981' : '#f59e0b'} />
                        </View>
                        <View style={styles.methodInfo}>
                            <Text style={styles.methodTitle}>Authenticator (2FA)</Text>
                            <Text style={styles.methodDesc}>Microsoft/Google Authenticator</Text>
                        </View>
                        {status?.mfaTotpEnabled ? (
                            <View style={styles.completedBadge}>
                                <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                                <Text style={styles.completedText}>Xong</Text>
                            </View>
                        ) : (
                            <Ionicons name={totpExpanded ? 'chevron-up' : 'chevron-forward'} size={18} color="#9ca3af" />
                        )}
                    </View>
                </TouchableOpacity>
                {totpExpanded && !status?.mfaTotpEnabled && (
                    <View style={styles.expandedContent}>
                        {!totpGenerated ? (
                            <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#f59e0b' }]} onPress={handleTotpGenerate} disabled={totpLoading}>
                                {totpLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.actionButtonText}>Tạo mã Authenticator</Text>}
                            </TouchableOpacity>
                        ) : (
                            <>
                                <View style={styles.secretBox}>
                                    <Text style={styles.secretLabel}>Secret Key:</Text>
                                    <View style={styles.secretRow}>
                                        <Text style={styles.secretValue} selectable>{totpSecret}</Text>
                                        <TouchableOpacity onPress={async () => { await Clipboard.setStringAsync(totpSecret); Alert.alert('Đã sao chép'); }}>
                                            <Ionicons name="copy" size={18} color="#0068FF" />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                                <Text style={styles.expandedHint}>
                                    Mở Microsoft Authenticator → Thêm tài khoản → Nhập secret key → Nhập mã 6 số
                                </Text>
                                <TextInput style={styles.expandedInput} placeholder="Nhập mã 6 số từ Authenticator" placeholderTextColor="#999" value={totpToken}
                                    onChangeText={setTotpToken} keyboardType="number-pad" maxLength={6} />
                                <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#f59e0b' }]} onPress={handleTotpVerify} disabled={totpLoading || !totpToken}>
                                    {totpLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.actionButtonText}>Xác nhận mã</Text>}
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                )}

                {/* ═══ Method 3: RSA ═══ */}
                <TouchableOpacity
                    style={[styles.methodCard, status?.mfaRsaEnabled && styles.methodCardCompleted, rsaExpanded && styles.methodCardActive]}
                    onPress={() => !status?.mfaRsaEnabled && setRsaExpanded(!rsaExpanded)}
                    activeOpacity={status?.mfaRsaEnabled ? 1 : 0.7}
                >
                    <View style={styles.methodHeader}>
                        <View style={[styles.methodIcon, { backgroundColor: status?.mfaRsaEnabled ? '#dcfce7' : '#fce7f3' }]}>
                            <Ionicons name="key" size={20} color={status?.mfaRsaEnabled ? '#10b981' : '#ec4899'} />
                        </View>
                        <View style={styles.methodInfo}>
                            <Text style={styles.methodTitle}>Khóa bảo mật RSA</Text>
                            <Text style={styles.methodDesc}>Tải file .pem để đăng nhập</Text>
                        </View>
                        {status?.mfaRsaEnabled ? (
                            <View style={styles.completedBadge}>
                                <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                                <Text style={styles.completedText}>Xong</Text>
                            </View>
                        ) : (
                            <Ionicons name={rsaExpanded ? 'chevron-up' : 'chevron-forward'} size={18} color="#9ca3af" />
                        )}
                    </View>
                </TouchableOpacity>
                {rsaExpanded && !status?.mfaRsaEnabled && (
                    <View style={styles.expandedContent}>
                        <View style={styles.warningBox}>
                            <Text style={styles.warningText}>
                                Hệ thống sẽ tạo cặp khóa RSA. File <Text style={{ fontWeight: '700' }}>.pem</Text> sẽ được tải về.{'\n'}
                                Giữ file này an toàn — bạn cần nó khi đăng nhập.
                            </Text>
                        </View>
                        <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#ec4899' }]} onPress={handleRsaGenerate} disabled={rsaLoading}>
                            {rsaLoading ? <ActivityIndicator color="#fff" size="small" /> : (
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    <Ionicons name="download" size={16} color="#fff" style={{ marginRight: 6 }} />
                                    <Text style={styles.actionButtonText}>Tạo & Tải khóa bảo mật</Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>
                )}

                {/* Footer */}
                <View style={styles.footer}>
                    {allCompleted ? (
                        <TouchableOpacity style={[styles.mainButton, { backgroundColor: '#10b981' }]} onPress={handleContinue}>
                            <Text style={styles.mainButtonText}>Hoàn tất — Bắt đầu sử dụng</Text>
                        </TouchableOpacity>
                    ) : (
                        <>
                            {completedCount > 0 && (
                                <TouchableOpacity style={styles.mainButton} onPress={handleContinue}>
                                    <Text style={styles.mainButtonText}>Tiếp tục sử dụng</Text>
                                </TouchableOpacity>
                            )}
                            {status?.canSkip && (
                                <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
                                    <Ionicons name="play-skip-forward" size={14} color="#9ca3af" style={{ marginRight: 4 }} />
                                    <Text style={styles.skipButtonText}>Bỏ qua ({5 - (status?.skipVerifyCount || 0)} lượt còn lại)</Text>
                                </TouchableOpacity>
                            )}
                            {!status?.canSkip && completedCount === 0 && (
                                <Text style={styles.forceText}>Bạn đã hết lượt bỏ qua. Vui lòng thiết lập ít nhất 1 phương thức.</Text>
                            )}
                        </>
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#fff' },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 },
    headerSection: { alignItems: 'center', marginBottom: 24 },
    shieldIcon: {
        width: 56, height: 56, borderRadius: 16,
        backgroundColor: '#0068FF', justifyContent: 'center', alignItems: 'center', marginBottom: 12,
    },
    headerTitle: { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 4 },
    headerSubtitle: { fontSize: 13, color: '#6b7280', marginBottom: 12 },
    progressBar: { flexDirection: 'row', gap: 4 },
    progressDot: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#e5e7eb' },
    progressDotActive: { backgroundColor: '#10b981' },
    methodCard: {
        borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 14, marginBottom: 8, backgroundColor: '#fff',
    },
    methodCardCompleted: { borderColor: '#10b981', backgroundColor: '#f0fdf4' },
    methodCardActive: { borderColor: '#0068FF' },
    methodHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
    methodIcon: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    methodInfo: { flex: 1 },
    methodTitle: { fontSize: 14, fontWeight: '600', color: '#111827' },
    methodDesc: { fontSize: 12, color: '#6b7280', marginTop: 2 },
    completedBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    completedText: { fontSize: 11, fontWeight: '600', color: '#10b981', marginLeft: 4 },
    expandedContent: { paddingHorizontal: 16, paddingBottom: 16, marginTop: -4, marginBottom: 8 },
    expandedInput: {
        borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 8, paddingHorizontal: 12,
        height: 44, fontSize: 14, backgroundColor: '#f9f9f9', marginBottom: 10, color: '#000',
    },
    expandedHint: { fontSize: 12, color: '#6b7280', marginBottom: 8, lineHeight: 18 },
    actionButton: {
        backgroundColor: '#0068FF', borderRadius: 8, height: 42, justifyContent: 'center', alignItems: 'center',
    },
    actionButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
    secretBox: {
        backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 10,
        padding: 12, marginBottom: 10,
    },
    secretLabel: { fontSize: 11, fontWeight: '600', color: '#92400e', marginBottom: 4 },
    secretRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    secretValue: { fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontWeight: '600', color: '#111827', flex: 1, marginRight: 8 },
    warningBox: { backgroundColor: '#fdf2f8', borderWidth: 1, borderColor: '#fbcfe8', borderRadius: 10, padding: 12, marginBottom: 10 },
    warningText: { fontSize: 12, color: '#9d174d', lineHeight: 18 },
    footer: { marginTop: 20 },
    mainButton: { backgroundColor: '#0068FF', borderRadius: 10, height: 50, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
    mainButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
    skipButton: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 10 },
    skipButtonText: { fontSize: 13, color: '#9ca3af', fontWeight: '500' },
    forceText: { textAlign: 'center', fontSize: 12, color: '#ef4444', fontWeight: '500' },
});
