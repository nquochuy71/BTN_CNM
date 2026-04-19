import React, { useState, useRef } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../../src/i18n/useI18n';
import { useAuthStore } from '../../src/store/useAuthStore';
import { normalizeInviteShortId } from '../../src/utils/groupInviteLink';

export default function LoginScreen() {
    const { t } = useI18n();
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const passwordInputRef = useRef<TextInput>(null);

    const { login, isLoading, error, clearError } = useAuthStore();
    const router = useRouter();
    const { redirectShortId: redirectShortIdParam } = useLocalSearchParams<{ redirectShortId?: string | string[] }>();
    const redirectShortId = normalizeInviteShortId(
        Array.isArray(redirectShortIdParam) ? redirectShortIdParam[0] : redirectShortIdParam || ''
    );

    const handleLogin = async () => {
        if (!phone.trim() || !password.trim()) return;

        try {
            await login(phone.trim(), password.trim());
            if (redirectShortId) {
                router.replace(`/(tabs)/messages/join/${redirectShortId}` as any);
                return;
            }
            router.replace('/(tabs)/messages');
        } catch (e: any) {
            if (e.message === 'MFA_REQUIRED' && e.mfaData) {
                const { tempToken, mfaMethods } = e.mfaData;
                router.push({
                    pathname: '/(auth)/mfa-verify',
                    params: { tempToken, methods: (mfaMethods || []).join(',') },
                } as any);
                return;
            }
            if (e.message === 'ACCOUNT_LOCKED' && e.lockData) {
                const expireAt = e.lockData.selfBlockExpireAt || '';
                router.push({
                    pathname: '/(auth)/account-locked',
                    params: { expireAt },
                } as any);
                return;
            }
            console.log('Login error:', e);
        }
    };

    const handlePhoneChange = (text: string) => {
        setPhone(text);
        if (error) clearError();
    };

    const handlePasswordChange = (text: string) => {
        setPassword(text);
        if (error) clearError();
    };

    const handleSubmitPhone = () => {
        passwordInputRef.current?.focus();
    };

    const isButtonDisabled = !phone.trim() || !password.trim() || isLoading;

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
                    {/* Logo / App Name */}
                    <View style={styles.logoSection}>
                        <Text style={styles.appName}>Zalo</Text>
                    </View>

                    {/* Title and Subtitle */}
                    <View style={styles.titleSection}>
                        <Text style={styles.title}>{t('auth.login.title')}</Text>
                        <Text style={styles.subtitle}>{t('auth.login.subtitle')}</Text>
                    </View>

                    {/* Phone Input */}
                    <View style={styles.inputContainer}>
                        <Ionicons name="call-outline" size={20} color="#666" style={styles.inputIcon} />
                        <TextInput
                            style={styles.input}
                            placeholder={t('auth.login.phonePlaceholder')}
                            placeholderTextColor="#999"
                            value={phone}
                            onChangeText={handlePhoneChange}
                            keyboardType="phone-pad"
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="next"
                            onSubmitEditing={handleSubmitPhone}
                            editable={!isLoading}
                        />
                    </View>

                    {/* Password Input */}
                    <View style={styles.inputContainer}>
                        <Ionicons
                            name="lock-closed-outline"
                            size={20}
                            color="#666"
                            style={styles.inputIcon}
                        />
                        <TextInput
                            ref={passwordInputRef}
                            style={styles.input}
                            placeholder={t('auth.login.passwordPlaceholder')}
                            placeholderTextColor="#999"
                            value={password}
                            onChangeText={handlePasswordChange}
                            secureTextEntry={!showPassword}
                            returnKeyType="done"
                            onSubmitEditing={handleLogin}
                            editable={!isLoading}
                        />
                        <TouchableOpacity
                            onPress={() => setShowPassword(!showPassword)}
                            style={styles.eyeIcon}
                        >
                            <Ionicons
                                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                                size={20}
                                color="#666"
                            />
                        </TouchableOpacity>
                    </View>

                    {/* Forgot Password Link */}
                    <TouchableOpacity
                        style={styles.forgotContainer}
                        onPress={() => router.push('/(auth)/forgot-password')}
                    >
                        <Text style={styles.forgotText}>{t('auth.login.forgotPassword')}</Text>
                    </TouchableOpacity>

                    {/* Error Message */}
                    {error && <Text style={styles.errorText}>{error}</Text>}

                    {/* Login Button */}
                    <TouchableOpacity
                        style={[styles.button, isButtonDisabled && styles.buttonDisabled]}
                        onPress={handleLogin}
                        disabled={isButtonDisabled}
                    >
                        {isLoading ? (
                            <ActivityIndicator color="#fff" size="small" />
                        ) : (
                            <Text style={styles.buttonText}>{t('auth.login.button')}</Text>
                        )}
                    </TouchableOpacity>

                    {/* Sign Up Link */}
                    <View style={styles.signupContainer}>
                        <Text style={styles.signupText}>{t('auth.login.noAccount')} </Text>
                        <TouchableOpacity onPress={() => router.push('/(auth)/signup')}>
                            <Text style={styles.signupLink}>{t('auth.login.signupNow')}</Text>
                        </TouchableOpacity>
                    </View>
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
        paddingHorizontal: 24,
        paddingTop: 40,
        paddingBottom: 20,
        justifyContent: 'center',
    },
    logoSection: {
        alignItems: 'center',
        marginBottom: 32,
    },
    appName: {
        fontSize: 40,
        fontWeight: '700',
        color: '#0068FF',
    },
    titleSection: {
        alignItems: 'center',
        marginBottom: 32,
    },
    title: {
        fontSize: 28,
        fontWeight: '600',
        color: '#000',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 14,
        color: '#666',
        textAlign: 'center',
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e0e0e0',
        borderRadius: 8,
        paddingHorizontal: 12,
        marginBottom: 16,
        backgroundColor: '#f9f9f9',
    },
    inputIcon: {
        marginRight: 8,
    },
    input: {
        flex: 1,
        height: 50,
        fontSize: 16,
        color: '#000',
    },
    eyeIcon: {
        padding: 8,
        marginLeft: 8,
    },
    forgotContainer: {
        alignItems: 'flex-end',
        marginBottom: 24,
    },
    forgotText: {
        fontSize: 14,
        color: '#666',
        textDecorationLine: 'underline',
    },
    errorText: {
        fontSize: 14,
        color: '#E53935',
        textAlign: 'center',
        marginBottom: 16,
        paddingHorizontal: 12,
    },
    button: {
        height: 50,
        backgroundColor: '#0068FF',
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    buttonDisabled: {
        backgroundColor: '#B0D4FF',
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    signupContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
    },
    signupText: {
        fontSize: 14,
        color: '#666',
    },
    signupLink: {
        fontSize: 14,
        color: '#0068FF',
        fontWeight: '600',
    },
});
