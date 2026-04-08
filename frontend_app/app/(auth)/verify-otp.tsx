import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import authService from '../../src/services/authService';
import { useAppAlert } from '../../src/hooks/useAppAlert';
import { useI18n } from '../../src/i18n/useI18n';

type OtpMode = 'verify-email' | 'forgot-password';

export default function VerifyOTPScreen() {
  const { t } = useI18n();
  const { showAlert } = useAppAlert();
  const router = useRouter();
  const params = useLocalSearchParams();
  const emailParam = Array.isArray(params.email) ? params.email[0] : params.email;
  const modeParam = Array.isArray(params.mode) ? params.mode[0] : params.mode;

  const email = (emailParam || '').trim();
  const mode: OtpMode = modeParam === 'forgot-password' ? 'forgot-password' : 'verify-email';

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isOtpVerified, setIsOtpVerified] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const otpRefs = useRef<(TextInput | null)[]>([]);

  const isForgotMode = mode === 'forgot-password';
  const otpCode = useMemo(() => otp.join(''), [otp]);

  const handleOtpChange = (index: number, value: string) => {
    const sanitized = value.replace(/\D/g, '').slice(-1);
    const newOtp = [...otp];
    newOtp[index] = sanitized;
    setOtp(newOtp);
    if (error) {
      setError('');
    }

    if (sanitized && index < otpRefs.current.length - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpBackspace = (index: number) => {
    if (index > 0 && !otp[index]) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (!email) {
      setError(t('auth.verifyOtp.missingEmailResend'));
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      if (isForgotMode) {
        await authService.sendForgotPasswordOtp(email);
      } else {
        await authService.sendVerifyEmailOtp(email);
      }

      showAlert({
        title: t('auth.verifyOtp.resendTitle'),
        message: t('auth.verifyOtp.resendMessage'),
        type: 'success',
      });
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          e?.message ||
          t('auth.verifyOtp.resendFallbackError')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!email) {
      setError(t('auth.verifyOtp.missingEmailVerify'));
      return;
    }

    if (otpCode.length !== 6) {
      setError(t('auth.verifyOtp.invalidOtpLength'));
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      if (isForgotMode) {
        await authService.verifyForgotPasswordOtp(email, otpCode);
        setIsOtpVerified(true);
        showAlert({
          title: t('auth.verifyOtp.otpValidTitle'),
          message: t('auth.verifyOtp.otpValidMessage'),
          type: 'success',
        });
        return;
      }

      await authService.verifyEmailOtp(email, otpCode);
      showAlert({
        title: t('auth.verifyOtp.verifySuccessTitle'),
        message: t('auth.verifyOtp.verifySuccessMessage'),
        type: 'success',
      });
      router.replace('/(auth)/login');
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          e?.message ||
          t('auth.verifyOtp.verifyFallbackError')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email) {
      setError(t('auth.verifyOtp.missingEmailReset'));
      return;
    }

    if (otpCode.length !== 6) {
      setError(t('auth.verifyOtp.invalidOtp'));
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      setError(t('auth.verifyOtp.newPasswordMin'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(t('auth.verifyOtp.passwordMismatch'));
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      await authService.resetPasswordWithOtp(email, otpCode, newPassword, confirmPassword);
      showAlert({
        title: t('auth.verifyOtp.resetSuccessTitle'),
        message: t('auth.verifyOtp.resetSuccessMessage'),
        type: 'success',
      });
      router.replace('/(auth)/login');
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          e?.message ||
          t('auth.verifyOtp.resetFallbackError')
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="chevron-back" size={28} color="#0084ff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {isForgotMode ? t('auth.verifyOtp.headerForgot') : t('auth.verifyOtp.headerVerifyEmail')}
          </Text>
          <View style={styles.placeholder} />
        </View>

        <View style={styles.content}>
          <Ionicons
            name="shield-checkmark"
            size={60}
            color="#0084ff"
            style={styles.heroIcon}
          />

          <Text style={styles.title}>
            {t('auth.verifyOtp.title')}
          </Text>

          <Text style={styles.description}>
            {t('auth.verifyOtp.description', { email })}
          </Text>

          <View style={styles.otpContainer}>
            {otp.map((digit, index) => (
              <TextInput
                key={index}
                ref={(ref) => {
                  otpRefs.current[index] = ref;
                }}
                style={[styles.otpInput, digit ? styles.otpInputFilled : undefined]}
                maxLength={1}
                keyboardType="number-pad"
                value={digit}
                onChangeText={(value) => handleOtpChange(index, value)}
                onKeyPress={({ nativeEvent }) => {
                  if (nativeEvent.key === 'Backspace') {
                    handleOtpBackspace(index);
                  }
                }}
                editable={!isLoading}
              />
            ))}
          </View>

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          {!isForgotMode && (
            <TouchableOpacity
              style={[styles.button, isLoading && styles.buttonDisabled]}
              onPress={handleVerifyOtp}
              disabled={isLoading}
            >
              <Text style={styles.buttonText}>
                {isLoading ? t('auth.verifyOtp.buttonVerifyingEmail') : t('auth.verifyOtp.buttonVerifyEmail')}
              </Text>
            </TouchableOpacity>
          )}

          {isForgotMode && !isOtpVerified && (
            <TouchableOpacity
              style={[styles.button, isLoading && styles.buttonDisabled]}
              onPress={handleVerifyOtp}
              disabled={isLoading}
            >
              <Text style={styles.buttonText}>
                {isLoading ? t('auth.verifyOtp.buttonCheckingOtp') : t('auth.verifyOtp.buttonVerifyOtp')}
              </Text>
            </TouchableOpacity>
          )}

          {isForgotMode && isOtpVerified && (
            <View style={styles.resetSection}>
              <Text style={styles.resetTitle}>{t('auth.verifyOtp.resetTitle')}</Text>

              <View style={styles.passwordInputContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder={t('auth.verifyOtp.newPasswordPlaceholder')}
                  placeholderTextColor="#999"
                  secureTextEntry={!showNewPassword}
                  value={newPassword}
                  onChangeText={(text) => {
                    setNewPassword(text);
                    if (error) {
                      setError('');
                    }
                  }}
                  editable={!isLoading}
                />
                <TouchableOpacity onPress={() => setShowNewPassword((prev) => !prev)}>
                  <Ionicons
                    name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color="#666"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.passwordInputContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder={t('auth.verifyOtp.confirmNewPasswordPlaceholder')}
                  placeholderTextColor="#999"
                  secureTextEntry={!showConfirmPassword}
                  value={confirmPassword}
                  onChangeText={(text) => {
                    setConfirmPassword(text);
                    if (error) {
                      setError('');
                    }
                  }}
                  editable={!isLoading}
                />
                <TouchableOpacity onPress={() => setShowConfirmPassword((prev) => !prev)}>
                  <Ionicons
                    name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color="#666"
                  />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.button, isLoading && styles.buttonDisabled]}
                onPress={handleResetPassword}
                disabled={isLoading}
              >
                <Text style={styles.buttonText}>
                  {isLoading ? t('auth.verifyOtp.buttonUpdating') : t('auth.verifyOtp.buttonReset')}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity onPress={handleResend} disabled={isLoading}>
            <Text style={styles.linkText}>
              {t('auth.verifyOtp.resendLink')}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  placeholder: {
    width: 28,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  heroIcon: {
    alignSelf: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
    color: '#000',
  },
  description: {
    fontSize: 14,
    marginBottom: 32,
    textAlign: 'center',
    lineHeight: 20,
    color: '#666',
  },
  otpContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  otpInput: {
    width: '14%',
    aspectRatio: 1,
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '600',
    borderWidth: 2,
    borderColor: '#e5e5e5',
    backgroundColor: '#f5f5f5',
    color: '#000',
  },
  otpInputFilled: {
    borderColor: '#0084ff',
  },
  errorText: {
    marginBottom: 12,
    textAlign: 'center',
    color: '#E53935',
    fontSize: 13,
  },
  button: {
    backgroundColor: '#0084ff',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 16,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  resetSection: {
    marginTop: 8,
  },
  resetTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
    color: '#111',
    textAlign: 'center',
  },
  passwordInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  passwordInput: {
    flex: 1,
    height: 48,
    color: '#000',
  },
  linkText: {
    fontSize: 14,
    textAlign: 'center',
    fontWeight: '500',
    color: '#0084ff',
  },
});
