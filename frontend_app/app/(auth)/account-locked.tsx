import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    KeyboardAvoidingView,
    ScrollView,
    Platform,
    Keyboard,
    TouchableWithoutFeedback,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../../src/i18n/useI18n';
import { useAuthStore } from '../../src/store/useAuthStore';
import authService from '../../src/services/authService';

export default function AccountLockedScreen() {
    const { t } = useI18n();
    const router = useRouter();
    const params = useLocalSearchParams<{ expireAt?: string }>();
    const { setAuth } = useAuthStore();

    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const expireDate = params.expireAt ? new Date(params.expireAt) : null;
    const daysRemaining = expireDate
        ? Math.max(0, Math.ceil((expireDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
        : null;

    const handleUnlock = async () => {
        if (!phone.trim() || !password.trim()) return;

        setLoading(true);
        setError(null);
        try {
            const response = await authService.unlockAccount(phone.trim(), password.trim());

            if (response.access_token && response.sessionId) {
                await setAuth(response);
                router.replace('/(tabs)/messages');
            }
        } catch (e: any) {
            setError(
                e?.response?.data?.message ||
                e?.message ||
                'Mở khóa thất bại. Vui lòng kiểm tra lại.'
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.container}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Lock Icon */}
                    <View style={styles.iconSection}>
                        <View style={styles.iconCircle}>
                            <Ionicons name="lock-closed" size={36} color="#ef4444" />
                        </View>
                    </View>

                    {/* Title */}
                    <View style={styles.titleSection}>
                        <Text style={styles.title}>Tài khoản đang bị tạm khóa</Text>
                        <Text style={styles.subtitle}>
                            Tài khoản của bạn đã được tạm khóa theo yêu cầu.
                            {daysRemaining !== null && (
                                `\nTự động mở khóa sau ${daysRemaining} ngày`
                            )}
                            {expireDate && (
                                ` (${expireDate.toLocaleDateString('vi-VN')})`
                            )}
                        </Text>
                    </View>

                    {/* Divider */}
                    <View style={styles.divider} />

                    <Text style={styles.formTitle}>Nhập thông tin đăng nhập để mở khóa ngay</Text>

                    {/* Error Banner */}
                    {error && (
                        <View style={styles.errorBanner}>
                            <Ionicons name="alert-circle" size={16} color="#dc2626" />
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    )}

                    {/* Phone Input */}
                    <View style={styles.inputContainer}>
                        <Ionicons name="call-outline" size={20} color="#666" style={styles.inputIcon} />
                        <TextInput
                            style={styles.input}
                            placeholder="Số điện thoại"
                            placeholderTextColor="#999"
                            value={phone}
                            onChangeText={(text) => { setPhone(text); setError(null); }}
                            keyboardType="phone-pad"
                            autoCapitalize="none"
                            editable={!loading}
                        />
                    </View>

                    {/* Password Input */}
                    <View style={styles.inputContainer}>
                        <Ionicons name="lock-closed-outline" size={20} color="#666" style={styles.inputIcon} />
                        <TextInput
                            style={styles.input}
                            placeholder="Mật khẩu"
                            placeholderTextColor="#999"
                            value={password}
                            onChangeText={(text) => { setPassword(text); setError(null); }}
                            secureTextEntry={!showPassword}
                            editable={!loading}
                        />
                        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeButton}>
                            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={22} color="#666" />
                        </TouchableOpacity>
                    </View>

                    {/* Unlock Button */}
                    <TouchableOpacity
                        style={[styles.unlockButton, (!phone.trim() || !password.trim() || loading) && styles.buttonDisabled]}
                        onPress={handleUnlock}
                        disabled={!phone.trim() || !password.trim() || loading}
                        activeOpacity={0.85}
                    >
                        {loading ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <>
                                <Ionicons name="lock-open-outline" size={18} color="#fff" style={{ marginRight: 8 }} />
                                <Text style={styles.unlockButtonText}>Mở khóa tài khoản</Text>
                            </>
                        )}
                    </TouchableOpacity>

                    {/* Back to Login */}
                    <TouchableOpacity
                        style={styles.backButton}
                        onPress={() => router.replace('/(auth)/login')}
                    >
                        <Text style={styles.backButtonText}>Quay lại đăng nhập</Text>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 28,
        paddingTop: 60,
        paddingBottom: 40,
    },
    iconSection: {
        alignItems: 'center',
        marginBottom: 20,
    },
    iconCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: '#fef2f2',
        alignItems: 'center',
        justifyContent: 'center',
    },
    titleSection: {
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 8,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 14,
        color: '#6b7280',
        textAlign: 'center',
        lineHeight: 20,
    },
    divider: {
        height: 1,
        backgroundColor: '#f3f4f6',
        marginVertical: 20,
    },
    formTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: '#374151',
        textAlign: 'center',
        marginBottom: 16,
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fef2f2',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 12,
        gap: 8,
    },
    errorText: {
        fontSize: 13,
        color: '#dc2626',
        flex: 1,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#d1d5db',
        borderRadius: 12,
        backgroundColor: '#f9fafb',
        paddingHorizontal: 14,
        marginBottom: 14,
        height: 52,
    },
    inputIcon: {
        marginRight: 10,
    },
    input: {
        flex: 1,
        fontSize: 15,
        color: '#111827',
        fontWeight: '500',
    },
    eyeButton: {
        padding: 4,
    },
    unlockButton: {
        backgroundColor: '#0068ff',
        borderRadius: 12,
        height: 50,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        marginTop: 8,
        shadowColor: '#0068ff',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    buttonDisabled: {
        backgroundColor: '#e2e8f0',
        shadowOpacity: 0,
        elevation: 0,
    },
    unlockButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
    },
    backButton: {
        alignItems: 'center',
        marginTop: 20,
        paddingVertical: 10,
    },
    backButtonText: {
        color: '#0068ff',
        fontSize: 14,
        fontWeight: '600',
    },
});
