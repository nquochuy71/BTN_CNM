import React, { useState, useEffect } from 'react';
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
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import authService from '../../src/services/authService';
import { useAuthStore } from '../../src/store/useAuthStore';

type MfaMethod = 'email' | 'totp' | 'rsa';

export default function MfaVerifyScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ tempToken: string; methods: string }>();
    const tempToken = params.tempToken || '';
    const methods: MfaMethod[] = (params.methods || '').split(',').filter(Boolean) as MfaMethod[];

    const [activeMethod, setActiveMethod] = useState<MfaMethod>(methods[0] || 'email');
    const [loading, setLoading] = useState(false);
    const [showSupport, setShowSupport] = useState(false);

    // Email
    const [emailOtpSent, setEmailOtpSent] = useState(false);
    const [emailOtp, setEmailOtp] = useState('');

    // TOTP
    const [totpCode, setTotpCode] = useState('');

    // RSA
    const [rsaChallenge] = useState(() => Date.now().toString(36) + Math.random().toString(36).slice(2));
    const [rsaFileName, setRsaFileName] = useState('');
    const [rsaPemContent, setRsaPemContent] = useState('');

    // Support
    const [supportReason, setSupportReason] = useState('');
    const [supportEmail, setSupportEmail] = useState('');

    const setAuth = useAuthStore(s => s.setAuth);

    // Auto-send email OTP when email method first shown
    useEffect(() => {
        if (activeMethod === 'email' && !emailOtpSent) {
            handleEmailSend();
        }
    }, [activeMethod]);

    const handleLoginSuccess = async (data: any) => {
        try {
            const user = data.user || (data.payload ? {
                _id: data.payload._id,
                username: data.payload.username,
                fullname: data.payload.fullname,
                firstName: data.payload.firstName,
                lastName: data.payload.lastName,
                avatar: data.payload.avatar,
                email: data.payload.email,
                phone: data.payload.phone,
                role: data.payload.role,
                gender: data.payload.gender,
            } : null);
            await setAuth({ ...data, user });
            router.replace('/(tabs)/messages' as any);
        } catch {
            Alert.alert('Lỗi', 'Không thể thiết lập phiên đăng nhập');
        }
    };

    // ─── Email ───
    const handleEmailSend = async () => {
        setLoading(true);
        try {
            await authService.mfaChallengeEmailSend(tempToken);
            setEmailOtpSent(true);
        } catch {
            Alert.alert('Lỗi', 'Gửi mã OTP thất bại');
        } finally {
            setLoading(false);
        }
    };

    const handleEmailVerify = async () => {
        setLoading(true);
        try {
            const data = await authService.mfaChallengeEmailVerify(tempToken, emailOtp);
            await handleLoginSuccess(data);
        } catch {
            Alert.alert('Lỗi', 'Mã OTP không hợp lệ');
        } finally {
            setLoading(false);
        }
    };

    // ─── TOTP ───
    const handleTotpVerify = async () => {
        setLoading(true);
        try {
            const data = await authService.mfaChallengeTotp(tempToken, totpCode);
            await handleLoginSuccess(data);
        } catch {
            Alert.alert('Lỗi', 'Mã xác thực không hợp lệ');
        } finally {
            setLoading(false);
        }
    };

    // ─── RSA ───
    const handlePickFile = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
            if (result.canceled || !result.assets?.length) return;
            const file = result.assets[0];
            setRsaFileName(file.name);
            const content = await FileSystem.readAsStringAsync(file.uri);
            setRsaPemContent(content);
        } catch {
            Alert.alert('Lỗi', 'Không thể đọc file');
        }
    };

    const handleRsaVerify = async () => {
        if (!rsaPemContent) { Alert.alert('Lỗi', 'Vui lòng chọn file .pem'); return; }
        setLoading(true);
        try {
            // Use node-forge for RSA signing (pure JS, works in React Native)
            const forge = require('node-forge');
            const privateKey = forge.pki.privateKeyFromPem(rsaPemContent);
            const md = forge.md.sha256.create();
            md.update(rsaChallenge, 'utf8');
            const signature = forge.util.encode64(privateKey.sign(md));
            const data = await authService.mfaChallengeRsa(tempToken, signature, rsaChallenge);
            await handleLoginSuccess(data);
        } catch {
            Alert.alert('Lỗi', 'Chữ ký RSA không hợp lệ hoặc file .pem sai');
        } finally {
            setLoading(false);
        }
    };

    // ─── Support ───
    const handleSupportSubmit = async () => {
        if (!supportReason.trim()) { Alert.alert('Lỗi', 'Vui lòng nhập lý do'); return; }
        if (!supportEmail.trim()) { Alert.alert('Lỗi', 'Vui lòng nhập email liên hệ'); return; }
        setLoading(true);
        try {
            await authService.mfaSupportRequest(tempToken, supportReason, supportEmail);
            Alert.alert('Thành công', 'Yêu cầu hỗ trợ đã được gửi. Chúng tôi sẽ liên hệ bạn trong vòng 24h.', [
                { text: 'OK', onPress: () => router.replace('/(auth)/login' as any) },
            ]);
        } catch {
            Alert.alert('Lỗi', 'Gửi yêu cầu thất bại');
        } finally {
            setLoading(false);
        }
    };

    const switchMethod = (method: MfaMethod) => {
        setActiveMethod(method);
        setShowSupport(false);
    };

    const methodLabels: Record<MfaMethod, string> = {
        email: 'Email OTP',
        totp: 'Authenticator',
        rsa: 'Khóa RSA',
    };

    // ─── Support Form ───
    if (showSupport) {
        return (
            <SafeAreaView style={s.safe}>
                <ScrollView contentContainerStyle={s.scroll}>
                    <View style={s.header}>
                        <View style={s.iconCircle}><Ionicons name="help-circle-outline" size={32} color="#374151" /></View>
                        <Text style={s.title}>Yêu cầu hỗ trợ</Text>
                        <Text style={s.subtitle}>Mất quyền truy cập phương thức xác thực? Gửi yêu cầu hỗ trợ.</Text>
                    </View>
                    <Text style={s.label}>Lý do</Text>
                    <TextInput style={[s.input, { height: 100, textAlignVertical: 'top' }]} placeholder="Mô tả vấn đề của bạn..."
                        placeholderTextColor="#aaa" value={supportReason} onChangeText={setSupportReason} multiline />
                    <Text style={s.label}>Email liên hệ</Text>
                    <TextInput style={s.input} placeholder="email@example.com" placeholderTextColor="#aaa"
                        value={supportEmail} onChangeText={setSupportEmail} keyboardType="email-address" autoCapitalize="none" />
                    <TouchableOpacity style={s.btn} onPress={handleSupportSubmit} disabled={loading}>
                        {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Gửi yêu cầu</Text>}
                    </TouchableOpacity>
                    <TouchableOpacity style={s.linkBtn} onPress={() => setShowSupport(false)}>
                        <Text style={s.linkText}>← Quay lại xác thực</Text>
                    </TouchableOpacity>
                </ScrollView>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={s.safe}>
            <ScrollView contentContainerStyle={s.scroll}>
                {/* Header */}
                <View style={s.header}>
                    <View style={s.iconCircle}><Ionicons name="lock-closed" size={32} color="#374151" /></View>
                    <Text style={s.title}>Xác thực đăng nhập</Text>
                    <Text style={s.subtitle}>
                        {activeMethod === 'email' && 'Nhập mã OTP đã gửi đến email của bạn'}
                        {activeMethod === 'totp' && 'Nhập mã từ ứng dụng Authenticator'}
                        {activeMethod === 'rsa' && 'Tải lên file khóa bảo mật .pem'}
                    </Text>
                </View>

                {/* Email method */}
                {activeMethod === 'email' && (
                    <View style={s.section}>
                        {emailOtpSent && <Text style={s.hint}>Mã OTP đã được gửi đến email đã đăng ký</Text>}
                        <TextInput style={s.input} placeholder="Nhập mã OTP 6 số" placeholderTextColor="#aaa"
                            value={emailOtp} onChangeText={setEmailOtp} keyboardType="number-pad" maxLength={6} />
                        <TouchableOpacity style={s.btn} onPress={handleEmailVerify} disabled={loading || !emailOtp}>
                            {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Xác nhận</Text>}
                        </TouchableOpacity>
                        <TouchableOpacity style={s.linkBtn} onPress={handleEmailSend} disabled={loading}>
                            <Text style={s.linkText}>Gửi lại mã OTP</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* TOTP method */}
                {activeMethod === 'totp' && (
                    <View style={s.section}>
                        <Text style={s.hint}>Mở ứng dụng Microsoft/Google Authenticator và nhập mã 6 số</Text>
                        <TextInput style={s.input} placeholder="Nhập mã 6 số" placeholderTextColor="#aaa"
                            value={totpCode} onChangeText={setTotpCode} keyboardType="number-pad" maxLength={6} />
                        <TouchableOpacity style={s.btn} onPress={handleTotpVerify} disabled={loading || !totpCode}>
                            {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Xác nhận</Text>}
                        </TouchableOpacity>
                    </View>
                )}

                {/* RSA method */}
                {activeMethod === 'rsa' && (
                    <View style={s.section}>
                        <Text style={s.hint}>Chọn file .pem khóa riêng tư đã lưu khi thiết lập bảo mật</Text>
                        <TouchableOpacity style={s.fileBtn} onPress={handlePickFile}>
                            <Text style={s.fileBtnText}>{rsaFileName || 'Chọn file .pem'}</Text>
                        </TouchableOpacity>
                        {rsaFileName ? (
                            <TouchableOpacity style={s.btn} onPress={handleRsaVerify} disabled={loading}>
                                {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnText}>Xác thực</Text>}
                            </TouchableOpacity>
                        ) : null}
                    </View>
                )}

                {/* Switch methods */}
                {methods.length > 1 && (
                    <View style={s.switchSection}>
                        <Text style={s.switchTitle}>Dùng phương thức khác</Text>
                        {methods.filter(m => m !== activeMethod).map(m => (
                            <TouchableOpacity key={m} style={s.switchBtn} onPress={() => switchMethod(m)}>
                                <Text style={s.switchBtnText}>{methodLabels[m]}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}

                {/* Support link */}
                <TouchableOpacity style={s.supportBtn} onPress={() => setShowSupport(true)}>
                    <Text style={s.supportText}>Mất quyền truy cập? Yêu cầu hỗ trợ</Text>
                </TouchableOpacity>

                {/* Back to login */}
                <TouchableOpacity style={s.linkBtn} onPress={() => router.replace('/(auth)/login' as any)}>
                    <Text style={s.linkText}>← Quay lại đăng nhập</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#f9fafb' },
    scroll: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },

    header: { alignItems: 'center', marginBottom: 28 },
    iconCircle: {
        width: 64, height: 64, borderRadius: 32,
        backgroundColor: '#e5e7eb', justifyContent: 'center', alignItems: 'center', marginBottom: 14,
    },
    iconText: { fontSize: 28 },
    title: { fontSize: 26, fontWeight: '700', color: '#111827', marginBottom: 6, textAlign: 'center' },
    subtitle: { fontSize: 14, color: '#6b7280', textAlign: 'center', lineHeight: 20 },

    section: { marginBottom: 20 },
    label: { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 6 },
    hint: { fontSize: 13, color: '#6b7280', marginBottom: 12, lineHeight: 19 },
    input: {
        borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 12,
        height: 46, fontSize: 15, backgroundColor: '#fff', marginBottom: 12, color: '#111827',
    },
    btn: { backgroundColor: '#111827', borderRadius: 8, height: 48, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
    btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    linkBtn: { alignItems: 'center', paddingVertical: 10 },
    linkText: { color: '#6b7280', fontSize: 14 },

    fileBtn: {
        borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, borderStyle: 'dashed',
        height: 52, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', marginBottom: 12,
    },
    fileBtnText: { color: '#6b7280', fontSize: 14 },

    switchSection: { borderTopWidth: 1, borderTopColor: '#e5e7eb', paddingTop: 18, marginTop: 10, marginBottom: 10 },
    switchTitle: { fontSize: 13, color: '#6b7280', marginBottom: 10, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.5 },
    switchBtn: {
        borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, height: 44,
        justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', marginBottom: 8,
    },
    switchBtnText: { color: '#374151', fontSize: 14, fontWeight: '500' },

    supportBtn: { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
    supportText: { color: '#9ca3af', fontSize: 13, textDecorationLine: 'underline' },
});
