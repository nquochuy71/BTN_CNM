import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import authService from '@/src/services/authService';
import { accountService, type AccountSettings } from '@/src/services/accountService';
import { useAppPreferences, type AppLanguage, type AppTheme } from '@/src/contexts/AppPreferencesContext';
import { useAuthStore } from '@/src/store/useAuthStore';

type BackendSettingsState = Pick<
  AccountSettings,
  'showActivityStatus' | 'isSelfBlocked' | 'selfBlockExpireAt'
>;

type PickerOption<T extends string> = {
  label: string;
  value: T;
};

type SettingRowProps = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value?: string;
  onPress?: () => void;
  rightNode?: React.ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  hideChevron?: boolean;
  noBorder?: boolean;
};

const LANGUAGE_OPTIONS: PickerOption<AppLanguage>[] = [
  { label: 'Tiếng Việt', value: 'vi' },
  { label: 'English', value: 'en' },
];

const extractErrorMessage = (error: unknown, fallback: string) => {
  const maybeError = error as any;
  return maybeError?.response?.data?.message || maybeError?.message || fallback;
};

const getOptionLabel = <T extends string>(value: T, options: PickerOption<T>[]) => {
  return options.find((option) => option.value === value)?.label || value;
};

export default function SettingsScreen() {
  const router = useRouter();
  const { theme, language, setTheme, setLanguage } = useAppPreferences();
  const isDark = theme === 'dark';
  const { logout, user } = useAuthStore();

  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [backendSettings, setBackendSettings] = useState<BackendSettingsState>({
    showActivityStatus: true,
    isSelfBlocked: false,
    selfBlockExpireAt: null,
  });
  const [isBackendSettingsLoading, setIsBackendSettingsLoading] = useState(false);
  const [hasBackendSettingsSynced, setHasBackendSettingsSynced] = useState(false);
  const [isActivityStatusUpdating, setIsActivityStatusUpdating] = useState(false);
  const [isSelfBlockUpdating, setIsSelfBlockUpdating] = useState(false);
  const [isThemeUpdating, setIsThemeUpdating] = useState(false);
  const [isLanguageUpdating, setIsLanguageUpdating] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      setIsInitializing(true);
      setIsBackendSettingsLoading(true);
      setErrorMessage(null);

      const backendRaw = await accountService.getSettings();

      setBackendSettings({
        showActivityStatus: backendRaw?.showActivityStatus ?? true,
        isSelfBlocked: backendRaw?.isSelfBlocked ?? false,
        selfBlockExpireAt: backendRaw?.selfBlockExpireAt ?? null,
      });
      setHasBackendSettingsSynced(true);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Không thể tải cài đặt.'));
    } finally {
      setIsBackendSettingsLoading(false);
      setIsInitializing(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (!successMessage) {
      return;
    }

    const timer = setTimeout(() => setSuccessMessage(null), 2200);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const handleToggleTheme = useCallback(
    async (isDarkNext: boolean) => {
      if (isThemeUpdating) {
        return;
      }

      const nextTheme: AppTheme = isDarkNext ? 'dark' : 'light';

      if (nextTheme === theme) {
        return;
      }

      try {
        setIsThemeUpdating(true);
        setErrorMessage(null);
        await setTheme(nextTheme);
        setSuccessMessage(
          nextTheme === 'dark'
            ? 'Đã chuyển sang giao diện tối (cục bộ).'
            : 'Đã chuyển sang giao diện sáng (cục bộ).'
        );
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, 'Không thể cập nhật giao diện lúc này.'));
      } finally {
        setIsThemeUpdating(false);
      }
    },
    [isThemeUpdating, setTheme, theme]
  );

  const handleChangeLanguage = useCallback(
    async (nextLanguage: AppLanguage) => {
      if (isLanguageUpdating || nextLanguage === language) {
        return;
      }

      try {
        setIsLanguageUpdating(true);
        setErrorMessage(null);
        await setLanguage(nextLanguage);
        setSuccessMessage(
          nextLanguage === 'vi'
            ? 'Đã chuyển ngôn ngữ sang Tiếng Việt (cục bộ).'
            : 'Language changed to English (local only).'
        );
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, 'Không thể cập nhật ngôn ngữ lúc này.'));
      } finally {
        setIsLanguageUpdating(false);
      }
    },
    [isLanguageUpdating, language, setLanguage]
  );

  const openLanguagePicker = useCallback(() => {
    Alert.alert('Ngôn ngữ (cục bộ)', 'Chọn ngôn ngữ hiển thị cho thiết bị này.', [
      {
        text: 'Tiếng Việt',
        onPress: () => {
          void handleChangeLanguage('vi');
        },
      },
      {
        text: 'English',
        onPress: () => {
          void handleChangeLanguage('en');
        },
      },
      { text: 'Huỷ', style: 'cancel' },
    ]);
  }, [handleChangeLanguage]);

  const handleToggleActivityStatus = useCallback(
    async (show: boolean) => {
      if (isBackendSettingsLoading || isActivityStatusUpdating) {
        return;
      }

      try {
        setIsActivityStatusUpdating(true);
        setErrorMessage(null);

        const updated = await accountService.toggleActivityStatus(show);
        const resolvedShow = updated?.showActivityStatus ?? show;

        setBackendSettings((prev) => ({
          ...prev,
          showActivityStatus: resolvedShow,
        }));
        setSuccessMessage(
          resolvedShow
            ? 'Đã bật hiển thị trạng thái hoạt động.'
            : 'Đã tắt hiển thị trạng thái hoạt động.'
        );
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, 'Không thể cập nhật trạng thái hoạt động.'));
      } finally {
        setIsActivityStatusUpdating(false);
      }
    },
    [isActivityStatusUpdating, isBackendSettingsLoading]
  );

  const handleSelfBlock = useCallback(async () => {
    if (isSelfBlockUpdating || isBackendSettingsLoading || isLoggingOut) {
      return;
    }

    try {
      setIsSelfBlockUpdating(true);
      setErrorMessage(null);

      const result = await accountService.selfBlockAccount();
      const nextExpireAt = result?.selfBlockExpireAt ?? null;

      setBackendSettings((prev) => ({
        ...prev,
        isSelfBlocked: true,
        selfBlockExpireAt: nextExpireAt,
      }));

      await authService.logout();
      await logout();
      router.replace('/(auth)/login');
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Không thể tự khóa tài khoản lúc này.'));
    } finally {
      setIsSelfBlockUpdating(false);
    }
  }, [isBackendSettingsLoading, isLoggingOut, isSelfBlockUpdating, logout, router]);

  const confirmSelfBlock = useCallback(() => {
    if (isSelfBlockUpdating || isBackendSettingsLoading || isLoggingOut) {
      return;
    }

    Alert.alert(
      'Tạm khóa tài khoản 30 ngày',
      'Tài khoản sẽ bị tạm khóa trong 30 ngày và bạn sẽ được đăng xuất ngay. Bạn có chắc chắn muốn tiếp tục?',
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Xác nhận khóa',
          style: 'destructive',
          onPress: () => {
            void handleSelfBlock();
          },
        },
      ]
    );
  }, [handleSelfBlock, isBackendSettingsLoading, isLoggingOut, isSelfBlockUpdating]);

  const handleUnblockSelf = useCallback(async () => {
    if (isSelfBlockUpdating || isBackendSettingsLoading || isLoggingOut) {
      return;
    }

    try {
      setIsSelfBlockUpdating(true);
      setErrorMessage(null);

      await accountService.unblockSelfAccount();
      setBackendSettings((prev) => ({
        ...prev,
        isSelfBlocked: false,
        selfBlockExpireAt: null,
      }));
      setSuccessMessage('Đã mở khóa tài khoản thành công.');
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Không thể mở khóa tài khoản lúc này.'));
    } finally {
      setIsSelfBlockUpdating(false);
    }
  }, [isBackendSettingsLoading, isLoggingOut, isSelfBlockUpdating]);

  const confirmUnblockSelf = useCallback(() => {
    if (isSelfBlockUpdating || isBackendSettingsLoading || isLoggingOut) {
      return;
    }

    Alert.alert('Mở khóa tài khoản', 'Bạn có muốn mở khóa tài khoản sớm không?', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Mở khóa',
        style: 'default',
        onPress: () => {
          void handleUnblockSelf();
        },
      },
    ]);
  }, [handleUnblockSelf, isBackendSettingsLoading, isLoggingOut, isSelfBlockUpdating]);

  const performLogout = useCallback(async () => {
    try {
      setIsLoggingOut(true);
      setErrorMessage(null);
      await authService.logout();
      await logout();
      router.replace('/(auth)/login');
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Không thể đăng xuất lúc này.'));
    } finally {
      setIsLoggingOut(false);
    }
  }, [logout, router]);

  const confirmLogout = useCallback(() => {
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản này?', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: () => {
          void performLogout();
        },
      },
    ]);
  }, [performLogout]);

  const renderSettingRow = ({
    icon,
    label,
    value,
    onPress,
    rightNode,
    destructive,
    disabled,
    hideChevron,
    noBorder,
  }: SettingRowProps) => {
    const tintColor = destructive ? '#ef4444' : '#1e7bfd';
    const textColor = destructive ? '#ef4444' : isDark ? '#e5edf6' : '#0f172a';

    return (
      <TouchableOpacity
        style={[
          styles.settingRow,
          {
            borderBottomWidth: noBorder ? 0 : 1,
            borderBottomColor: isDark ? '#243142' : '#e5eaf1',
            opacity: disabled ? 0.55 : 1,
          },
        ]}
        disabled={!onPress || disabled}
        onPress={onPress}
        activeOpacity={0.82}
      >
        <View style={styles.settingLeft}>
          <Ionicons name={icon} size={18} color={tintColor} style={styles.settingIcon} />
          <Text style={[styles.settingLabel, { color: textColor }]}>{label}</Text>
        </View>
        <View style={styles.settingRight}>
          {value ? <Text style={[styles.settingValue, { color: isDark ? '#94a3b8' : '#5b6675' }]}>{value}</Text> : null}
          {rightNode ? rightNode : null}
          {!rightNode && !hideChevron && onPress ? (
            <Ionicons name="chevron-forward" size={17} color={isDark ? '#64748b' : '#94a3b8'} />
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  if (isInitializing) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#070d15' : '#f3f7fc' }]}>
        <View style={styles.centerLoaderWrap}>
          <ActivityIndicator size="small" color="#1e7bfd" />
          <Text style={[styles.centerLoaderText, { color: isDark ? '#c9d4df' : '#334155' }]}>Đang tải cài đặt...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const appVersion = '1.0.0';
  const selfBlockStatusText = backendSettings.isSelfBlocked
    ? backendSettings.selfBlockExpireAt
      ? `Khóa đến ${new Date(backendSettings.selfBlockExpireAt).toLocaleDateString('vi-VN')}`
      : 'Đang tạm khóa'
    : 'Chưa khóa';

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
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBackButton}>
          <Ionicons name="chevron-back" size={24} color={isDark ? '#e6edf6' : '#0f172a'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#e6edf6' : '#0f172a' }]}>Cài đặt</Text>
        <View style={styles.headerBackButton} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {errorMessage ? (
          <View style={[styles.banner, { backgroundColor: isDark ? '#3f1d2e' : '#fee2e2' }]}>
            <Ionicons name="alert-circle" size={16} color={isDark ? '#fda4af' : '#be123c'} />
            <Text style={[styles.bannerText, { color: isDark ? '#fecdd3' : '#be123c' }]}>{errorMessage}</Text>
          </View>
        ) : null}

        {successMessage ? (
          <View style={[styles.banner, { backgroundColor: isDark ? '#113324' : '#dcfce7' }]}>
            <Ionicons name="checkmark-circle" size={16} color={isDark ? '#86efac' : '#15803d'} />
            <Text style={[styles.bannerText, { color: isDark ? '#bbf7d0' : '#166534' }]}>{successMessage}</Text>
          </View>
        ) : null}

        <Text style={[styles.scopeHintText, { color: isDark ? '#7e8fa3' : '#64748b' }]}>Ngôn ngữ và Dark mode chỉ lưu cục bộ trên thiết bị này.</Text>

        <Text style={[styles.sectionTitle, { color: isDark ? '#8ca0b5' : '#5b6675' }]}>TÀI KHOẢN & BẢO MẬT</Text>
        <View style={[styles.card, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}>
          {renderSettingRow({
            icon: 'key-outline',
            label: 'Thay đổi mật khẩu',
            value: 'OTP 3 bước',
            onPress: () => router.push('/(tabs)/profile/change-password'),
          })}

          {renderSettingRow({
            icon: 'language-outline',
            label: 'Ngôn ngữ',
            value: `${getOptionLabel(language, LANGUAGE_OPTIONS)} (Cục bộ)`,
            onPress: openLanguagePicker,
            disabled: isLanguageUpdating,
          })}

          {renderSettingRow({
            icon: 'moon-outline',
            label: 'Dark mode',
            value: `${theme === 'dark' ? 'Tối' : 'Sáng'} (Cục bộ)`,
            onPress: () => {
              void handleToggleTheme(theme !== 'dark');
            },
            rightNode: (
              <Switch
                value={theme === 'dark'}
                onValueChange={(nextValue) => {
                  void handleToggleTheme(nextValue);
                }}
                disabled={isThemeUpdating}
                trackColor={{ false: isDark ? '#334155' : '#cbd5e1', true: '#93c5fd' }}
                thumbColor={theme === 'dark' ? '#1e7bfd' : '#f8fafc'}
                ios_backgroundColor={isDark ? '#334155' : '#cbd5e1'}
              />
            ),
            hideChevron: true,
            disabled: isThemeUpdating,
            noBorder: true,
          })}
        </View>

        <Text style={[styles.sectionTitle, { color: isDark ? '#8ca0b5' : '#5b6675' }]}>CHẶN / BỎ CHẶN</Text>
        <View style={[styles.card, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}>
          {renderSettingRow({
            icon: 'ban-outline',
            label: 'Danh sách bị chặn',
            onPress: () => router.push('/(tabs)/profile/settings/blocked'),
            noBorder: true,
          })}
        </View>

        <Text style={[styles.sectionTitle, { color: isDark ? '#8ca0b5' : '#5b6675' }]}>TRẠNG THÁI HOẠT ĐỘNG</Text>
        <View style={[styles.card, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}>
          {renderSettingRow({
            icon: 'radio-outline',
            label: 'Hiển thị trạng thái hoạt động',
            onPress: () => {
              void handleToggleActivityStatus(!backendSettings.showActivityStatus);
            },
            disabled: isBackendSettingsLoading || isActivityStatusUpdating,
            hideChevron: true,
            rightNode: (
              <Switch
                value={backendSettings.showActivityStatus}
                onValueChange={(nextValue) => {
                  void handleToggleActivityStatus(nextValue);
                }}
                disabled={isBackendSettingsLoading || isActivityStatusUpdating}
                trackColor={{ false: isDark ? '#334155' : '#cbd5e1', true: '#93c5fd' }}
                thumbColor={backendSettings.showActivityStatus ? '#1e7bfd' : '#f8fafc'}
                ios_backgroundColor={isDark ? '#334155' : '#cbd5e1'}
              />
            ),
            noBorder: true,
          })}
        </View>

        <Text style={[styles.sectionTitle, { color: isDark ? '#8ca0b5' : '#5b6675' }]}>TỰ KHÓA TÀI KHOẢN</Text>
        <View style={[styles.card, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}>
          {renderSettingRow({
            icon: 'warning-outline',
            label: 'Tạm khóa tài khoản 30 ngày',
            value: !backendSettings.isSelfBlocked
              ? isSelfBlockUpdating
                ? 'Đang xử lý...'
                : isBackendSettingsLoading
                  ? 'Đang đồng bộ...'
                  : selfBlockStatusText
              : undefined,
            onPress: backendSettings.isSelfBlocked ? confirmUnblockSelf : confirmSelfBlock,
            destructive: true,
            disabled: isBackendSettingsLoading || isSelfBlockUpdating || isLoggingOut,
            hideChevron: backendSettings.isSelfBlocked,
            rightNode: backendSettings.isSelfBlocked ? (
              <View style={styles.selfBlockActionWrap}>
                <Text
                  style={[styles.selfBlockInfoText, { color: isDark ? '#94a3b8' : '#5b6675' }]}
                  numberOfLines={1}
                >
                  {isSelfBlockUpdating ? 'Đang xử lý...' : selfBlockStatusText}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.inlineActionButton,
                    (isBackendSettingsLoading || isSelfBlockUpdating || isLoggingOut) && styles.buttonDisabled,
                  ]}
                  activeOpacity={0.85}
                  disabled={isBackendSettingsLoading || isSelfBlockUpdating || isLoggingOut}
                  onPress={() => {
                    void confirmUnblockSelf();
                  }}
                >
                  {isSelfBlockUpdating ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.inlineActionButtonText}>Mở khóa sớm</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : undefined,
            noBorder: true,
          })}
        </View>

        <TouchableOpacity
          style={[styles.logoutButton, isLoggingOut && styles.buttonDisabled]}
          onPress={confirmLogout}
          activeOpacity={0.88}
          disabled={isLoggingOut}
        >
          {isLoggingOut ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={18} color="#ffffff" style={{ marginRight: 8 }} />
              <Text style={styles.logoutButtonText}>Đăng xuất</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={[styles.footerText, { color: isDark ? '#64748b' : '#94a3b8' }]}>UID: {user?._id || 'N/A'}</Text>
        <Text style={[styles.footerText, { color: isDark ? '#64748b' : '#94a3b8' }]}>
          Backend settings: {hasBackendSettingsSynced ? 'Đã đồng bộ' : 'Chưa đồng bộ'}
        </Text>
        <Text style={[styles.footerText, { color: isDark ? '#64748b' : '#94a3b8' }]}>Phiên bản ứng dụng: {appVersion}</Text>
      </ScrollView>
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
  headerBackButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    paddingBottom: 30,
  },
  centerLoaderWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  centerLoaderText: {
    fontSize: 14,
    fontWeight: '500',
  },
  scopeHintText: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 4,
    paddingHorizontal: 2,
  },
  banner: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  card: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  settingRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 8,
  },
  settingLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  settingIcon: {
    marginRight: 10,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  settingRight: {
    maxWidth: '56%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingValue: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
  },
  inlineActionButton: {
    minHeight: 28,
    borderRadius: 8,
    backgroundColor: '#1e7bfd',
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineActionButtonText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  selfBlockActionWrap: {
    maxWidth: 180,
    alignItems: 'flex-end',
    gap: 6,
  },
  selfBlockInfoText: {
    fontSize: 11,
    fontWeight: '600',
  },
  logoutButton: {
    marginTop: 22,
    borderRadius: 12,
    backgroundColor: '#ef4444',
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  logoutButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  footerText: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '500',
  },
});
