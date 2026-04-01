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
import { SafeAreaView } from 'react-native-safe-area-context';
import { accountService } from '@/src/services/accountService';

const extractErrorMessage = (error: unknown, fallback: string) => {
  const maybeError = error as any;
  return maybeError?.response?.data?.message || maybeError?.message || fallback;
};

export default function ChangePasswordScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const validationMessage = useMemo(() => {
    if (!oldPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      return 'Vui lòng nhập đầy đủ các trường bắt buộc.';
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

    return null;
  }, [confirmPassword, newPassword, oldPassword]);

  const canSubmit = !isSaving && !validationMessage;

  const clearForm = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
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

      await accountService.changePassword({
        oldPassword: oldPassword.trim(),
        newPassword: newPassword.trim(),
      });

      clearForm();
      setSuccessMessage('Đổi mật khẩu thành công.');

      Alert.alert('Thành công', 'Mật khẩu đã được cập nhật.', [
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
        {renderPasswordField({
          label: 'Mật khẩu hiện tại',
          placeholder: 'Nhập mật khẩu hiện tại',
          value: oldPassword,
          onChangeText: setOldPassword,
          secure: !showOldPassword,
          onToggleSecure: () => setShowOldPassword((prev) => !prev),
        })}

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
            <Text style={styles.submitButtonText}>Lưu mật khẩu mới</Text>
          )}
        </TouchableOpacity>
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
  buttonDisabled: {
    opacity: 0.75,
  },
});
