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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { validateSignUpForm, SignUpFormErrors } from '../../src/utils/validation';
import PasswordStrengthIndicator from '../../src/components/auth/PasswordStrengthIndicator';
import { SafeAreaView } from 'react-native-safe-area-context';
import authService from '../../src/services/authService';
import { useAppAlert } from '../../src/hooks/useAppAlert';
import { useI18n } from '../../src/i18n/useI18n';

export default function SignUpScreen() {
  const { t } = useI18n();
  const { showAlert } = useAppAlert();
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SignUpFormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const firstNameInputRef = useRef<TextInput>(null);
  const phoneInputRef = useRef<TextInput>(null);
  const emailInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);
  const confirmPasswordInputRef = useRef<TextInput>(null);

  const router = useRouter();

  const handleClearError = () => {
    setError('');
  };

  const handleFieldChange = (field: string, value: string) => {
    handleClearError();

    if (field === 'lastName') {
      setLastName(value);
    } else if (field === 'firstName') {
      setFirstName(value);
    } else if (field === 'phone') {
      setPhone(value);
    } else if (field === 'email') {
      setEmail(value);
    } else if (field === 'password') {
      setPassword(value);
    } else if (field === 'confirmPassword') {
      setConfirmPassword(value);
      // Real-time validation for confirmPassword
      if (password) {
        const errors = validateSignUpForm({
          lastName,
          firstName,
          phone,
          email,
          password,
          confirmPassword: value,
        });
        setFieldErrors((prev) => ({
          ...prev,
          confirmPassword: errors.confirmPassword,
        }));
      }
    }
  };

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const errors = validateSignUpForm({
      lastName,
      firstName,
      phone,
      email,
      password,
      confirmPassword,
    });
    setFieldErrors(errors);
  };

  const handleSignUp = async () => {
    // Validate all fields
    const errors = validateSignUpForm({
      lastName,
      firstName,
      phone,
      email,
      password,
      confirmPassword,
    });

    // Mark all fields as touched
    setTouched({
      lastName: true,
      firstName: true,
      phone: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      setIsLoading(true);

      await authService.signup({
        phone: phone.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });

      showAlert({
        title: t('auth.signup.successTitle'),
        message: t('auth.signup.successMessage'),
        type: 'success',
      });
      router.push({
        pathname: '/(auth)/verify-otp',
        params: {
          mode: 'verify-email',
          email: email.trim(),
        },
      });
    } catch (e: any) {
      const serverMessage =
        e?.response?.data?.message || e?.message || t('auth.signup.fallbackError');
      setError(serverMessage);

      // If server error mentions duplicated phone/email, highlight related fields
      const serverMsg: string = e?.response?.data?.message || e?.message || '';
      const lowerMsg = serverMsg.toLowerCase();
      if (lowerMsg.includes('số điện thoại') || lowerMsg.includes('phone')) {
        setFieldErrors((prev) => ({
          ...prev,
          phone: t('auth.signup.phoneExists'),
        }));
        setTouched((prev) => ({ ...prev, phone: true }));
      }
      if (lowerMsg.includes('email')) {
        setFieldErrors((prev) => ({
          ...prev,
          email: t('auth.signup.emailExists'),
        }));
        setTouched((prev) => ({ ...prev, email: true }));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const isFormEmpty =
    !lastName.trim() ||
    !firstName.trim() ||
    !phone.trim() ||
    !email.trim() ||
    !password ||
    !confirmPassword;
  const hasClientErrors = Object.values(fieldErrors).some(Boolean);
  const isButtonDisabled = isFormEmpty || hasClientErrors || isLoading;

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.container}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Header Row */}
            <View style={styles.headerRow}>
              <TouchableOpacity onPress={() => router.back()}>
                <Ionicons
                  name="arrow-back-outline"
                  size={24}
                  color="#000"
                />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>{t('auth.signup.header')}</Text>
              <View style={{ width: 24 }} />
            </View>

            {/* Subtitle */}
            <Text style={styles.subtitle}>{t('auth.signup.subtitle')}</Text>

            {/* Server Error Banner */}
            {error && (
              <View style={styles.errorBanner}>
                <Ionicons
                  name="warning-outline"
                  size={16}
                  color="#FF4444"
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            )}

            {/* Last Name Input */}
            <View style={styles.inputWrapper}>
              <Text style={styles.label}>{t('auth.signup.lastName')}</Text>
              <View style={styles.inputContainer}>
                <Ionicons
                  name="person-outline"
                  size={18}
                  color="#666"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder={t('auth.signup.lastNamePlaceholder')}
                  placeholderTextColor="#999"
                  value={lastName}
                  onChangeText={(text) =>
                    handleFieldChange('lastName', text)
                  }
                  onBlur={() => handleBlur('lastName')}
                  returnKeyType="next"
                  onSubmitEditing={() =>
                    firstNameInputRef.current?.focus()
                  }
                  editable={!isLoading}
                />
              </View>
              {touched.lastName && fieldErrors.lastName && (
                <Text style={styles.errorText}>
                  {fieldErrors.lastName}
                </Text>
              )}
            </View>

            {/* First Name Input */}
            <View style={styles.inputWrapper}>
              <Text style={styles.label}>{t('auth.signup.firstName')}</Text>
              <View style={styles.inputContainer}>
                <Ionicons
                  name="person-outline"
                  size={18}
                  color="#666"
                  style={styles.inputIcon}
                />
                <TextInput
                  ref={firstNameInputRef}
                  style={styles.input}
                  placeholder={t('auth.signup.firstNamePlaceholder')}
                  placeholderTextColor="#999"
                  value={firstName}
                  onChangeText={(text) =>
                    handleFieldChange('firstName', text)
                  }
                  onBlur={() => handleBlur('firstName')}
                  returnKeyType="next"
                  onSubmitEditing={() =>
                    phoneInputRef.current?.focus()
                  }
                  editable={!isLoading}
                />
              </View>
              {touched.firstName && fieldErrors.firstName && (
                <Text style={styles.errorText}>
                  {fieldErrors.firstName}
                </Text>
              )}
            </View>

            {/* Phone Input */}
            <View style={styles.inputWrapper}>
              <Text style={styles.label}>{t('auth.signup.phone')}</Text>
              <View style={styles.inputContainer}>
                <Ionicons
                  name="call-outline"
                  size={18}
                  color="#666"
                  style={styles.inputIcon}
                />
                <TextInput
                  ref={phoneInputRef}
                  style={styles.input}
                  placeholder={t('auth.signup.phonePlaceholder')}
                  placeholderTextColor="#999"
                  value={phone}
                  onChangeText={(text) =>
                    handleFieldChange('phone', text)
                  }
                  onBlur={() => handleBlur('phone')}
                  keyboardType="phone-pad"
                  returnKeyType="next"
                  onSubmitEditing={() =>
                    emailInputRef.current?.focus()
                  }
                  editable={!isLoading}
                />
              </View>
              {touched.phone && fieldErrors.phone && (
                <Text style={styles.errorText}>
                  {fieldErrors.phone}
                </Text>
              )}
            </View>

            {/* Email Input */}
            <View style={styles.inputWrapper}>
              <Text style={styles.label}>{t('auth.signup.email')}</Text>
              <View style={styles.inputContainer}>
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color="#666"
                  style={styles.inputIcon}
                />
                <TextInput
                  ref={emailInputRef}
                  style={styles.input}
                  placeholder={t('auth.signup.emailPlaceholder')}
                  placeholderTextColor="#999"
                  value={email}
                  onChangeText={(text) =>
                    handleFieldChange('email', text)
                  }
                  onBlur={() => handleBlur('email')}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() =>
                    passwordInputRef.current?.focus()
                  }
                  editable={!isLoading}
                />
              </View>
              {touched.email && fieldErrors.email && (
                <Text style={styles.errorText}>
                  {fieldErrors.email}
                </Text>
              )}
            </View>

            {/* Password Input */}
            <View style={styles.inputWrapper}>
              <Text style={styles.label}>{t('auth.signup.password')}</Text>
              <View style={styles.inputContainer}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color="#666"
                  style={styles.inputIcon}
                />
                <TextInput
                  ref={passwordInputRef}
                  style={styles.input}
                  placeholder={t('auth.signup.passwordPlaceholder')}
                  placeholderTextColor="#999"
                  value={password}
                  onChangeText={(text) =>
                    handleFieldChange('password', text)
                  }
                  onBlur={() => handleBlur('password')}
                  secureTextEntry={!showPassword}
                  returnKeyType="next"
                  onSubmitEditing={() =>
                    confirmPasswordInputRef.current?.focus()
                  }
                  editable={!isLoading}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeIcon}
                >
                  <Ionicons
                    name={
                      showPassword ? 'eye-off-outline' : 'eye-outline'
                    }
                    size={18}
                    color="#666"
                  />
                </TouchableOpacity>
              </View>
              {touched.password && fieldErrors.password && (
                <Text style={styles.errorText}>
                  {fieldErrors.password}
                </Text>
              )}

              {/* Password Strength Indicator */}
              {password && (
                <PasswordStrengthIndicator password={password} />
              )}
            </View>

            {/* Confirm Password Input */}
            <View style={styles.inputWrapper}>
              <Text style={styles.label}>{t('auth.signup.confirmPassword')}</Text>
              <View style={styles.inputContainer}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color="#666"
                  style={styles.inputIcon}
                />
                <TextInput
                  ref={confirmPasswordInputRef}
                  style={styles.input}
                  placeholder={t('auth.signup.confirmPasswordPlaceholder')}
                  placeholderTextColor="#999"
                  value={confirmPassword}
                  onChangeText={(text) =>
                    handleFieldChange('confirmPassword', text)
                  }
                  onBlur={() => handleBlur('confirmPassword')}
                  secureTextEntry={!showConfirmPassword}
                  returnKeyType="done"
                  onSubmitEditing={handleSignUp}
                  editable={!isLoading}
                />
                <TouchableOpacity
                  onPress={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                  style={styles.eyeIcon}
                >
                  <Ionicons
                    name={
                      showConfirmPassword ? 'eye-off-outline' : 'eye-outline'
                    }
                    size={18}
                    color="#666"
                  />
                </TouchableOpacity>
              </View>
              {touched.confirmPassword &&
                fieldErrors.confirmPassword && (
                  <Text style={styles.errorText}>
                    {fieldErrors.confirmPassword}
                  </Text>
                )}
            </View>

            {/* Sign Up Button */}
            <TouchableOpacity
              style={[
                styles.button,
                isButtonDisabled && styles.buttonDisabled,
              ]}
              onPress={handleSignUp}
              disabled={isButtonDisabled}
            >
              {isLoading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.buttonText}>{t('auth.signup.button')}</Text>
              )}
            </TouchableOpacity>

            {/* Login Link */}
            <View style={styles.loginLinkContainer}>
              <Text style={styles.loginLinkText}>
                {t('auth.signup.haveAccount')}{' '}
              </Text>
              <TouchableOpacity onPress={() => router.back()}>
                <Text style={styles.loginLink}>{t('auth.signup.loginNow')}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#fff',
  },
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#000',
    textAlign: 'center',
    flex: 1,
  },
  subtitle: {
    fontSize: 14,
    color: '#8A8A8A',
    textAlign: 'center',
    marginBottom: 20,
  },
  errorBanner: {
    flexDirection: 'row',
    backgroundColor: '#FFF0F0',
    borderWidth: 1,
    borderColor: '#FF4444',
    borderRadius: 8,
    padding: 12,
    marginBottom: 20,
    alignItems: 'flex-start',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#FF4444',
    fontWeight: '500',
  },
  inputWrapper: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000',
    marginBottom: 6,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#f9f9f9',
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    height: 48,
    fontSize: 14,
    color: '#000',
  },
  eyeIcon: {
    padding: 8,
    marginLeft: 4,
  },
  errorText: {
    fontSize: 12,
    color: '#FF4444',
    marginTop: 6,
    marginLeft: 4,
  },
  button: {
    height: 50,
    backgroundColor: '#0068FF',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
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
  loginLinkContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginLinkText: {
    fontSize: 14,
    color: '#8A8A8A',
  },
  loginLink: {
    fontSize: 14,
    color: '#0068FF',
    fontWeight: '600',
  },
});
