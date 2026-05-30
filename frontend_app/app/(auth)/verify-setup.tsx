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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import authService from '../../src/services/authService';
import * as FileSystem from 'expo-file-system/legacy';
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

type ExpandedMethod = 'email' | 'totp' | 'rsa' | null;

export default function VerifySetupScreen() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState<MfaStatus | null>(null);
    const [expanded, setExpanded] = useState<ExpandedMethod>(null);

    // Email state
    const [email, setEmail] = useState('');
    const [emailOtp, setEmailOtp] = useState('');
    const [emailOtpSent, setEmailOtpSent] = useState(false);
    const [emailLoading, setEmailLoading] = useState(false);

    // TOTP state
    const [totpSecret, setTotpSecret] = useState('');
    const [totpToken, setTotpToken] = useState('');
    const [totpGenerated, setTotpGenerated] = useState(false);
    const [totpLoading, setTotpLoading] = useState(false);

    // RSA state
    const [rsaLoading, setRsaLoading] = useState(false);

    // Sequential enforcement: check if any method is in-progress
    const hasInProgress = emailOtpSent || totpGenerated;

    const canExpand = (method: ExpandedMethod) => {
        if (!method) return true;
        if (expanded === method) return true; // toggling off
        if (hasInProgress && expanded !== method) return false;
        return true;
    };

    const handleToggle = (method: ExpandedMethod) => {
        if (expanded === method) { setExpanded(null); return; }
        if (!canExpand(method)) {
            Alert.alert('Thông báo', 'Vui lòng hoàn tất phương thức đang thiết lập trước khi chuyển sang phương thức khác.');
            return;
        }
        setExpanded(method);
    };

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

    useEffect(() => { fetchStatus(); }, [fetchStatus]);

    const handleSkip = async () => {
        try {
            await authService.skipMfaVerification();
            Alert.alert('Thông báo', 'Đã bỏ qua. Bạn có thể thiết lập sau.');
            router.replace('/(tabs)' as any);
        } catch {
            Alert.alert('Lỗi', 'Không thể bỏ qua');
        }
    };

    const handleContinue = () => { router.replace('/(tabs)' as any); };

    // ─── Email ───
    const handleEmailSendOtp = async () => {
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            Alert.alert('Lỗi', 'Email không hợp lệ'); return;
        }
        setEmailLoading(true);
        try {
            await authService.mfaEmailSendOtp(email);
            setEmailOtpSent(true);
            Alert.alert('Thành công', 'Đã gửi mã OTP đến email');
        } catch { Alert.alert('Lỗi', 'Gửi OTP thất bại'); }
        finally { setEmailLoading(false); }
    };

    const handleEmailVerify = async () => {
        setEmailLoading(true);
        try {
            await authService.mfaEmailVerify(emailOtp);
            Alert.alert('Thành công', 'Xác thực email thành công!');
            await fetchStatus();
            setExpanded(null);
            setEmailOtpSent(false);
        } catch { Alert.alert('Lỗi', 'OTP không hợp lệ'); }
        finally { setEmailLoading(false); }
    };

    // ─── TOTP ───
    const handleTotpGenerate = async () => {
        setTotpLoading(true);
        try {
            const data = await authService.mfaTotpGenerate();
            setTotpSecret(data.secret);
            setTotpGenerated(true);
        } catch { Alert.alert('Lỗi', 'Tạo TOTP thất bại'); }
        finally { setTotpLoading(false); }
    };

    const handleTotpVerify = async () => {
        setTotpLoading(true);
        try {
            await authService.mfaTotpVerify(totpToken);
            Alert.alert('Thành công', 'Xác thực TOTP thành công!');
            await fetchStatus();
            setExpanded(null);
            setTotpGenerated(false);
        } catch { Alert.alert('Lỗi', 'Mã xác thực không hợp lệ'); }
        finally { setTotpLoading(false); }
    };

    // ─── RSA ───
    const handleRsaGenerate = async () => {
        setRsaLoading(true);
        try {
            const data = await authService.mfaRsaGenerate();
            const fileUri = FileSystem.documentDirectory + `${data.username || 'socialchat'}_private_key.pem`;
            await FileSystem.writeAsStringAsync(fileUri, data.privateKeyPem);
            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(fileUri, { mimeType: 'application/x-pem-file', dialogTitle: 'Lưu khóa bảo mật' });
            } else {
                Alert.alert('Thành công', 'File đã được lưu tại: ' + fileUri);
            }
            await fetchStatus();
            setExpanded(null);
        } catch { Alert.alert('Lỗi', 'Tạo RSA thất bại'); }
        finally { setRsaLoading(false); }
    };

    const completedCount = [status?.mfaEmailVerified, status?.mfaTotpEnabled, status?.mfaRsaEnabled].filter(Boolean).length;
    const allCompleted = completedCount === 3;

    const methods: { key: ExpandedMethod; label: string; desc: string; done: boolean }[] = [
        { key: 'email', label: 'Xác thực Email', desc: 'Nhận mã OTP qua email', done: !!status?.mfaEmailVerified },
        { key: 'totp', label: 'Authenticator (TOTP)', desc: 'Microsoft / Google Authenticator', done: !!status?.mfaTotpEnabled },
        { key: 'rsa', label: 'Khóa bảo mật RSA', desc: 'Tải file .pem để đăng nhập', done: !!status?.mfaRsaEnabled },
    ];

    if (loading) {
        return (
            <SafeAreaView style={s.safe}>
                <View style={s.center}><ActivityIndicator size="large" color="#6b7280" /></View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={s.safe}>
            <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
                {/* ── Header ── */}
                <View style={s.header}>
                    <View style={s.shieldCircle}>
                        <Ionicons name="shield-checkmark" size={32} color="#374151" />
                    </View>
                    <Text style={s.title}>Thiết lập bảo mật</Text>
                    <Text style={s.subtitle}>
                        Bảo vệ tài khoản của bạn — còn {3 - completedCount} phương thức
                    </Text>
                    <View style={s.progressRow}>
                        {[0, 1, 2].map(i => (
                            <View key={i} style={[s.progressDot, i < completedCount && s.progressDotDone]} />
                        ))}
                    </View>
                </View>

                {/* ── Method Cards ── */}
                {methods.map((m, idx) => {
                    const isExpanded = expanded === m.key;
                    const stepNum = idx + 1;

                    return (
                        <View key={m.key}>
                            <TouchableOpacity
                                style={[s.card, m.done && s.cardDone, isExpanded && s.cardActive]}
                                onPress={() => !m.done && handleToggle(m.key)}
                                activeOpacity={m.done ? 1 : 0.7}
                            >
                                <View style={s.cardRow}>
                                    {/* Numbered circle (gray) or check */}
                                    <View style={[s.numCircle, m.done && s.numCircleDone]}>
                                        {m.done
                                            ? <Ionicons name="checkmark" size={20} color="#374151" />
                                            : <Text style={s.numText}>{stepNum}</Text>
                                        }
                                    </View>
                                    <View style={s.cardInfo}>
                                        <Text style={s.cardTitle}>{m.label}</Text>
                                        <Text style={s.cardDesc}>{m.desc}</Text>
                                    </View>
                                    {m.done ? (
                                        <View style={s.doneBadge}><Text style={s.doneBadgeText}>Hoàn tất</Text></View>
                                    ) : (
                                        <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-forward'} size={18} color="#9ca3af" />
                                    )}
                                </View>
                            </TouchableOpacity>

                            {/* ── Expanded content ── */}
                            {isExpanded && !m.done && m.key === 'email' && (
                                <View style={s.expandBox}>
                                    {!emailOtpSent ? (
                                        <>
                                            <TextInput style={s.input} placeholder="Nhập email" placeholderTextColor="#aaa" value={email}
                                                onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
                                            <TouchableOpacity style={s.btn} onPress={handleEmailSendOtp} disabled={emailLoading}>
                                                {emailLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Gửi mã OTP</Text>}
                                            </TouchableOpacity>
                                        </>
                                    ) : (
                                        <>
                                            <Text style={s.hint}>Mã OTP đã gửi đến {email}</Text>
                                            <TextInput style={s.input} placeholder="Nhập mã OTP 6 số" placeholderTextColor="#aaa" value={emailOtp}
                                                onChangeText={setEmailOtp} keyboardType="number-pad" maxLength={6} />
                                            <TouchableOpacity style={s.btn} onPress={handleEmailVerify} disabled={emailLoading || !emailOtp}>
                                                {emailLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Xác nhận</Text>}
                                            </TouchableOpacity>
                                        </>
                                    )}
                                </View>
                            )}

                            {isExpanded && !m.done && m.key === 'totp' && (
                                <View style={s.expandBox}>
                                    {!totpGenerated ? (
                                        <TouchableOpacity style={s.btn} onPress={handleTotpGenerate} disabled={totpLoading}>
                                            {totpLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Tạo mã Authenticator</Text>}
                                        </TouchableOpacity>
                                    ) : (
                                        <>
                                            <View style={s.secretBox}>
                                                <Text style={s.secretLabel}>Secret Key:</Text>
                                                <View style={s.secretRow}>
                                                    <Text style={s.secretVal} selectable>{totpSecret}</Text>
                                                    <TouchableOpacity onPress={async () => { await Clipboard.setStringAsync(totpSecret); Alert.alert('Đã sao chép'); }}>
                                                        <Ionicons name="copy-outline" size={18} color="#6b7280" />
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                            <Text style={s.hint}>Mở Authenticator → Thêm tài khoản → Nhập secret key → Nhập mã 6 số</Text>
                                            <TextInput style={s.input} placeholder="Nhập mã 6 số" placeholderTextColor="#aaa" value={totpToken}
                                                onChangeText={setTotpToken} keyboardType="number-pad" maxLength={6} />
                                            <TouchableOpacity style={s.btn} onPress={handleTotpVerify} disabled={totpLoading || !totpToken}>
                                                {totpLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Xác nhận mã</Text>}
                                            </TouchableOpacity>
                                        </>
                                    )}
                                </View>
                            )}

                            {isExpanded && !m.done && m.key === 'rsa' && (
                                <View style={s.expandBox}>
                                    <View style={s.warnBox}>
                                        <Text style={s.warnText}>
                                            Hệ thống sẽ tạo cặp khóa RSA. File <Text style={{ fontWeight: '700' }}>.pem</Text> sẽ được tải về.{'\n'}
                                            Giữ file này an toàn — bạn cần nó khi đăng nhập.
                                        </Text>
                                    </View>
                                    <TouchableOpacity style={s.btn} onPress={handleRsaGenerate} disabled={rsaLoading}>
                                        {rsaLoading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Tạo & Tải khóa bảo mật</Text>}
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    );
                })}

                {/* ── Footer ── */}
                <View style={s.footer}>
                    {allCompleted ? (
                        <TouchableOpacity style={[s.mainBtn, { backgroundColor: '#374151' }]} onPress={handleContinue}>
                            <Text style={s.mainBtnText}>Hoàn tất — Bắt đầu sử dụng</Text>
                        </TouchableOpacity>
                    ) : (
                        <>
                            {completedCount > 0 && (
                                <TouchableOpacity style={s.mainBtn} onPress={handleContinue}>
                                    <Text style={s.mainBtnText}>Tiếp tục sử dụng</Text>
                                </TouchableOpacity>
                            )}
                            {status?.canSkip && (
                                <TouchableOpacity style={s.skipBtn} onPress={handleSkip}>
                                    <Text style={s.skipBtnText}>Bỏ qua ({5 - (status?.skipVerifyCount || 0)} lượt còn lại)</Text>
                                </TouchableOpacity>
                            )}
                            {!status?.canSkip && completedCount === 0 && (
                                <Text style={s.forceText}>Bạn đã hết lượt bỏ qua. Vui lòng thiết lập ít nhất 1 phương thức.</Text>
                            )}
                        </>
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#f9fafb' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    scroll: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },

    // Header
    header: { alignItems: 'center', marginBottom: 28 },
    shieldCircle: {
        width: 64, height: 64, borderRadius: 32,
        backgroundColor: '#e5e7eb', justifyContent: 'center', alignItems: 'center', marginBottom: 14,
    },
    shieldIcon: { fontSize: 28 },
    title: { fontSize: 26, fontWeight: '700', color: '#111827', marginBottom: 6, textAlign: 'center' },
    subtitle: { fontSize: 14, color: '#6b7280', marginBottom: 14, textAlign: 'center' },
    progressRow: { flexDirection: 'row', gap: 6 },
    progressDot: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#d1d5db' },
    progressDotDone: { backgroundColor: '#6b7280' },

    // Card
    card: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 14, marginBottom: 10, backgroundColor: '#fff' },
    cardDone: { borderColor: '#9ca3af', backgroundColor: '#f3f4f6' },
    cardActive: { borderColor: '#6b7280' },
    cardRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 16 },
    numCircle: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: '#e5e7eb', justifyContent: 'center', alignItems: 'center', marginRight: 14,
    },
    numCircleDone: { backgroundColor: '#d1d5db' },
    numText: { fontSize: 16, fontWeight: '700', color: '#6b7280' },
    checkMark: { fontSize: 18, fontWeight: '700', color: '#374151' },
    cardInfo: { flex: 1 },
    cardTitle: { fontSize: 15, fontWeight: '600', color: '#111827' },
    cardDesc: { fontSize: 12, color: '#6b7280', marginTop: 2 },
    doneBadge: { backgroundColor: '#e5e7eb', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
    doneBadgeText: { fontSize: 11, fontWeight: '600', color: '#374151' },

    // Expanded
    expandBox: { paddingHorizontal: 16, paddingBottom: 16, marginTop: -6, marginBottom: 10 },
    input: {
        borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 12,
        height: 46, fontSize: 15, backgroundColor: '#fff', marginBottom: 10, color: '#111827',
    },
    hint: { fontSize: 13, color: '#6b7280', marginBottom: 10, lineHeight: 19 },
    btn: { backgroundColor: '#111827', borderRadius: 8, height: 46, justifyContent: 'center', alignItems: 'center' },
    btnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
    secretBox: {
        backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10,
        padding: 12, marginBottom: 10,
    },
    secretLabel: { fontSize: 11, fontWeight: '600', color: '#6b7280', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
    secretRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    secretVal: { fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontWeight: '600', color: '#111827', flex: 1, marginRight: 8 },
    warnBox: { backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 12, marginBottom: 10 },
    warnText: { fontSize: 13, color: '#374151', lineHeight: 19 },

    // Footer
    footer: { marginTop: 24 },
    mainBtn: { backgroundColor: '#111827', borderRadius: 10, height: 52, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
    mainBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    skipBtn: { justifyContent: 'center', alignItems: 'center', paddingVertical: 12 },
    skipBtnText: { fontSize: 13, color: '#9ca3af', fontWeight: '500' },
    forceText: { textAlign: 'center', fontSize: 13, color: '#6b7280', fontWeight: '500', marginTop: 4 },
});
