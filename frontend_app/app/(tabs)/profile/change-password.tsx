import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';
import authService from '@/src/services/authService';

const extractErrorMessage = (error: unknown, fallback: string) => {
  const maybeError = error as any;
  const message = maybeError?.response?.data?.message || maybeError?.message;
  if (Array.isArray(message)) {
    return message[0] || fallback;
  }
  if (typeof message === 'string') {
    return message;
  }
  return fallback;
};

export default function ChangePasswordScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [oldPassword, setOldPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const validationMessage = useMemo(() => {
    if (step === 1) {
      if (!oldPassword.trim()) {
        return 'Vui lòng nhập mật khẩu hiện tại.';
      }
      return null;
    }

    if (step === 2) {
      if (!otp.trim()) {
        return 'Vui lòng nhập mã OTP.';
      }
      if (!/^\d{6}$/.test(otp.trim())) {
        return 'Mã OTP phải gồm 6 chữ số.';
      }
      return null;
    }

    if (!newPassword.trim() || !confirmPassword.trim()) {
      return 'Vui lòng nhập đầy đủ mật khẩu mới.';
    }

    if (newPassword.trim().length < 6) {
      return 'Mật khẩu mới cần tối thiểu 6 ký tự.';
    }

    if (newPassword !== confirmPassword) {
      return 'Mật khẩu xác nhận không khớp.';
    }

    if (oldPassword === newPassword) {
      return 'Mật khẩu mới cần khác mật khẩu hiện tại.';
    }

    if (!resetToken) {
      return 'Phiên xác thực không hợp lệ. Vui lòng thực hiện lại.';
    }

    return null;
  }, [confirmPassword, newPassword, oldPassword, otp, resetToken, step]);

  const canSubmit = !isSaving && !validationMessage;

  const clearForm = () => {
    setOldPassword('');
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setResetToken('');
    setMaskedEmail('');
    setStep(1);
  };

  const handleSubmit = async () => {
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }

    try {
      setIsSaving(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      if (step === 1) {
        const verifyOldRes = await authService.changePasswordVerifyOld(oldPassword.trim());
        setMaskedEmail(verifyOldRes.maskedEmail || 'email của bạn');
        setStep(2);
        setSuccessMessage(
          `Đã gửi OTP đến ${verifyOldRes.maskedEmail || 'email của bạn'}. Vui lòng kiểm tra email.`
        );
        return;
      }

      if (step === 2) {
        const verifyOtpRes = await authService.changePasswordVerifyOtp(otp.trim());
        setResetToken(verifyOtpRes.resetToken);
        setStep(3);
        setSuccessMessage('OTP hợp lệ. Vui lòng nhập mật khẩu mới.');
        return;
      }

      await authService.changePasswordReset(
        resetToken,
        newPassword.trim(),
        confirmPassword.trim()
      );

      clearForm();
      setSuccessMessage('Đổi mật khẩu thành công.');

      appAlert('Thành công', 'Mật khẩu đã được cập nhật. Vui lòng đăng nhập lại.', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error) {
      const message = extractErrorMessage(error, 'Không thể đổi mật khẩu lúc này.');
      setErrorMessage(message);
    } finally {
      setIsSaving(false);
    }
  };

  const renderPasswordField = ({
    label,
    placeholder,
    value,
    onChangeText,
    secure,
    onToggleSecure,
  }: {
    label: string;
    placeholder: string;
    value: string;
    onChangeText: (text: string) => void;
    secure: boolean;
    onToggleSecure: () => void;
  }) => (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: isDark ? '#dbe7f3' : '#0f172a' }]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          {
            borderColor: isDark ? '#223247' : '#d9e4f2',
            backgroundColor: isDark ? '#0d1623' : '#ffffff',
          },
        ]}
      >
        <TextInput
          style={[styles.input, { color: isDark ? '#e6edf6' : '#0f172a' }]}
          placeholder={placeholder}
          placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
          secureTextEntry={secure}
          value={value}
          onChangeText={onChangeText}
          autoCapitalize="none"
        />
        <TouchableOpacity style={styles.eyeButton} onPress={onToggleSecure} activeOpacity={0.8}>
          <Ionicons
            name={secure ? 'eye-off-outline' : 'eye-outline'}
            size={20}
            color={isDark ? '#9fb0c2' : '#64748b'}
          />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#070d15' : '#f3f7fc' }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#0d1623' : '#ffffff',
            borderBottomColor: isDark ? '#233043' : '#e7edf5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color={isDark ? '#e6edf6' : '#0f172a'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#e6edf6' : '#0f172a' }]}>Thay đổi mật khẩu</Text>
        <View style={styles.backButton} />
      </View>

      <View style={[styles.card, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}>
        <View style={[styles.stepWrap, { backgroundColor: isDark ? '#0b1420' : '#eef4fb' }]}>
          <Text style={[styles.stepText, { color: isDark ? '#c4d2e0' : '#334155' }]}>Bước {step}/3</Text>
          {step === 1 ? (
            <Text style={[styles.stepHint, { color: isDark ? '#8ea3b8' : '#64748b' }]}>Xác thực mật khẩu hiện tại để nhận OTP qua email.</Text>
          ) : null}
          {step === 2 ? (
            <Text style={[styles.stepHint, { color: isDark ? '#8ea3b8' : '#64748b' }]}>Nhập OTP đã gửi đến {maskedEmail || 'email của bạn'}.</Text>
          ) : null}
          {step === 3 ? (
            <Text style={[styles.stepHint, { color: isDark ? '#8ea3b8' : '#64748b' }]}>Đặt mật khẩu mới cho tài khoản.</Text>
          ) : null}
        </View>

        {step === 1 ? (
          renderPasswordField({
            label: 'Mật khẩu hiện tại',
            placeholder: 'Nhập mật khẩu hiện tại',
            value: oldPassword,
            onChangeText: setOldPassword,
            secure: !showOldPassword,
            onToggleSecure: () => setShowOldPassword((prev) => !prev),
          })
        ) : null}

        {step === 2 ? (
          <View style={styles.fieldWrap}>
            <Text style={[styles.fieldLabel, { color: isDark ? '#dbe7f3' : '#0f172a' }]}>Mã OTP</Text>
            <View
              style={[
                styles.inputRow,
                {
                  borderColor: isDark ? '#223247' : '#d9e4f2',
                  backgroundColor: isDark ? '#0d1623' : '#ffffff',
                },
              ]}
            >
              <TextInput
                style={[styles.input, { color: isDark ? '#e6edf6' : '#0f172a' }]}
                placeholder="Nhập OTP 6 chữ số"
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                keyboardType="number-pad"
                value={otp}
                onChangeText={setOtp}
                autoCapitalize="none"
                maxLength={6}
              />
            </View>
          </View>
        ) : null}

        {step === 3 ? (
          <>
            {renderPasswordField({
              label: 'Mật khẩu mới',
              placeholder: 'Nhập mật khẩu mới',
              value: newPassword,
              onChangeText: setNewPassword,
              secure: !showNewPassword,
              onToggleSecure: () => setShowNewPassword((prev) => !prev),
            })}

            {renderPasswordField({
              label: 'Xác nhận mật khẩu mới',
              placeholder: 'Nhập lại mật khẩu mới',
              value: confirmPassword,
              onChangeText: setConfirmPassword,
              secure: !showConfirmPassword,
              onToggleSecure: () => setShowConfirmPassword((prev) => !prev),
            })}
          </>
        ) : null}

        {errorMessage ? (
          <View style={[styles.messageWrap, { backgroundColor: isDark ? '#3f1d2e' : '#fee2e2' }]}>
            <Ionicons name="alert-circle" size={16} color={isDark ? '#fecdd3' : '#be123c'} />
            <Text style={[styles.messageText, { color: isDark ? '#fecdd3' : '#be123c' }]}>{errorMessage}</Text>
          </View>
        ) : null}

        {successMessage ? (
          <View style={[styles.messageWrap, { backgroundColor: isDark ? '#113324' : '#dcfce7' }]}>
            <Ionicons name="checkmark-circle" size={16} color={isDark ? '#bbf7d0' : '#166534'} />
            <Text style={[styles.messageText, { color: isDark ? '#bbf7d0' : '#166534' }]}>{successMessage}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[
            styles.submitButton,
            !canSubmit && styles.buttonDisabled,
            { backgroundColor: canSubmit ? '#1e7bfd' : '#94a3b8' },
          ]}
          onPress={() => void handleSubmit()}
          activeOpacity={0.85}
          disabled={!canSubmit}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={styles.submitButtonText}>
              {step === 1 ? 'Gửi OTP' : step === 2 ? 'Xác thực OTP' : 'Lưu mật khẩu mới'}
            </Text>
          )}
        </TouchableOpacity>

        {step > 1 ? (
          <TouchableOpacity
            style={[styles.secondaryButton, { borderColor: isDark ? '#28405c' : '#c8d8eb' }]}
            onPress={clearForm}
            activeOpacity={0.85}
            disabled={isSaving}
          >
            <Text style={[styles.secondaryButtonText, { color: isDark ? '#c9d7e5' : '#334155' }]}>Bắt đầu lại</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  card: {
    marginHorizontal: 16,
    marginTop: 18,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  stepWrap: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  stepText: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  stepHint: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  fieldWrap: {
    marginBottom: 12,
  },
  fieldLabel: {
    marginBottom: 6,
    fontSize: 14,
    fontWeight: '600',
  },
  inputRow: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    height: 46,
    fontSize: 14,
    fontWeight: '500',
    paddingHorizontal: 12,
  },
  eyeButton: {
    width: 42,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageWrap: {
    marginTop: 2,
    marginBottom: 12,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  messageText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  submitButton: {
    minHeight: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryButton: {
    marginTop: 10,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.75,
  },
});
