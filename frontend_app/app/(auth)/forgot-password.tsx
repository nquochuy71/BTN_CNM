import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import authService from '../../src/services/authService';
import { useAppAlert } from '../../src/hooks/useAppAlert';
import { useI18n } from '../../src/i18n/useI18n';

export default function ForgotPasswordScreen() {
  const { t } = useI18n();
  const { showAlert } = useAppAlert();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const validateEmail = (value: string) => {
    const trimmed = value.trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  };

  const handleSubmit = async () => {
    const normalizedEmail = email.trim();

    if (!normalizedEmail) {
      setError(t('auth.forgotPassword.enterEmail'));
      return;
    }

    if (!validateEmail(normalizedEmail)) {
      setError(t('auth.forgotPassword.invalidEmail'));
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      await authService.sendForgotPasswordOtp(normalizedEmail);
      showAlert({
        title: t('auth.forgotPassword.otpSentTitle'),
        message: t('auth.forgotPassword.otpSentMessage'),
        type: 'success',
      });

      router.push({
        pathname: '/(auth)/verify-otp',
        params: {
          mode: 'forgot-password',
          email: normalizedEmail,
        },
      });
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          e?.message ||
          t('auth.forgotPassword.fallbackError')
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
          <Text style={styles.headerTitle}>{t('auth.forgotPassword.header')}</Text>
          <View style={styles.placeholder} />
        </View>

        <View style={styles.content}>
          <Ionicons
            name="lock-open"
            size={60}
            color="#0084ff"
            style={styles.heroIcon}
          />

          <Text style={styles.title}>{t('auth.forgotPassword.title')}</Text>

          <Text style={styles.description}>
            {t('auth.forgotPassword.description')}
          </Text>

          <TextInput
            style={styles.input}
            placeholder={t('auth.signup.email')}
            placeholderTextColor="#999"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (error) {
                setError('');
              }
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isLoading}
          />

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          <TouchableOpacity
            style={[styles.button, isLoading && styles.buttonDisabled]}
            onPress={handleSubmit}
            disabled={isLoading}
          >
            <Text style={styles.buttonText}>
              {isLoading ? t('auth.forgotPassword.buttonLoading') : t('auth.forgotPassword.button')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.linkText}>{t('auth.forgotPassword.backToLogin')}</Text>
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
    marginBottom: 24,
    textAlign: 'center',
    lineHeight: 20,
    color: '#666',
  },
  input: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
    fontSize: 14,
    backgroundColor: '#f5f5f5',
    color: '#000',
  },
  errorText: {
    color: '#E53935',
    textAlign: 'center',
    marginBottom: 12,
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
  linkText: {
    fontSize: 14,
    textAlign: 'center',
    fontWeight: '500',
    color: '#0084ff',
  },
});
