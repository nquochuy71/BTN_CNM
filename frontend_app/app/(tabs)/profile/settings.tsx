import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Appearance,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaView } from 'react-native-safe-area-context';
import authService from '@/src/services/authService';
import { accountService, type AccountSettings } from '@/src/services/accountService';
import { useAuthStore } from '@/src/store/useAuthStore';

type ProfileVisibility = 'PUBLIC' | 'FRIENDS' | 'PRIVATE';
type FriendRequestPermission = 'EVERYONE' | 'FRIENDS_OF_FRIENDS' | 'NOBODY';
type MessagePermission = 'EVERYONE' | 'FRIENDS' | 'NOBODY';
type LanguageValue = 'vi' | 'en';
type ThemePreference = 'light' | 'dark';

type LocalProfileSettings = {
  language: LanguageValue;
  theme: ThemePreference;
  profileVisibility: ProfileVisibility;
  friendRequestPermission: FriendRequestPermission;
  messagePermission: MessagePermission;
};

type BackendSettingsState = Pick<
  AccountSettings,
  'showActivityStatus' | 'isSelfBlocked' | 'selfBlockExpireAt'
>;

type SelectionTarget =
  | 'language'
  | 'profileVisibility'
  | 'friendRequestPermission'
  | 'messagePermission'
  | null;

type PickerOption<T extends string> = {
  label: string;
  value: T;
};

type PickerConfig<T extends string> = {
  title: string;
  value: T;
  options: PickerOption<T>[];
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

const LOCAL_SETTINGS_KEY = 'profile_settings_local_v1';
const THEME_PREFERENCE_KEY = 'app_theme_preference_v1';
const COMING_SOON_MESSAGE = 'Tính năng này đang được hoàn thiện và sẽ sớm cập nhật.';

const PROFILE_VISIBILITY_OPTIONS: PickerOption<ProfileVisibility>[] = [
  { label: 'Công khai', value: 'PUBLIC' },
  { label: 'Bạn bè', value: 'FRIENDS' },
  { label: 'Riêng tư', value: 'PRIVATE' },
];

const FRIEND_REQUEST_OPTIONS: PickerOption<FriendRequestPermission>[] = [
  { label: 'Mọi người', value: 'EVERYONE' },
  { label: 'Bạn của bạn bè', value: 'FRIENDS_OF_FRIENDS' },
  { label: 'Không ai', value: 'NOBODY' },
];

const MESSAGE_PERMISSION_OPTIONS: PickerOption<MessagePermission>[] = [
  { label: 'Mọi người', value: 'EVERYONE' },
  { label: 'Bạn bè', value: 'FRIENDS' },
  { label: 'Không ai', value: 'NOBODY' },
];

const LANGUAGE_OPTIONS: PickerOption<LanguageValue>[] = [
  { label: 'Tiếng Việt', value: 'vi' },
  { label: 'English', value: 'en' },
];

const sanitizeLocalSettings = (
  raw: Partial<LocalProfileSettings>,
  fallbackTheme: ThemePreference
): LocalProfileSettings => {
  const language = raw.language === 'en' ? 'en' : 'vi';

  const theme: ThemePreference = raw.theme === 'dark' || raw.theme === 'light' ? raw.theme : fallbackTheme;

  const profileVisibility: ProfileVisibility = PROFILE_VISIBILITY_OPTIONS.some(
    (option) => option.value === raw.profileVisibility
  )
    ? (raw.profileVisibility as ProfileVisibility)
    : 'PUBLIC';

  const friendRequestPermission: FriendRequestPermission = FRIEND_REQUEST_OPTIONS.some(
    (option) => option.value === raw.friendRequestPermission
  )
    ? (raw.friendRequestPermission as FriendRequestPermission)
    : 'EVERYONE';

  const messagePermission: MessagePermission = MESSAGE_PERMISSION_OPTIONS.some(
    (option) => option.value === raw.messagePermission
  )
    ? (raw.messagePermission as MessagePermission)
    : 'EVERYONE';

  return {
    language,
    theme,
    profileVisibility,
    friendRequestPermission,
    messagePermission,
  };
};

const extractErrorMessage = (error: unknown, fallback: string) => {
  const maybeError = error as any;
  return maybeError?.response?.data?.message || maybeError?.message || fallback;
};

const safeGetItem = async (key: string): Promise<string | null> => {
  try {
    return await SecureStore.getItemAsync(key);
  } catch (error) {
    console.warn(`[Settings] Failed to read key ${key}:`, error);
    return null;
  }
};

const safeSetItem = async (key: string, value: string) => {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch (error) {
    console.warn(`[Settings] Failed to save key ${key}:`, error);
  }
};

const getOptionLabel = <T extends string>(value: T, options: PickerOption<T>[]) => {
  return options.find((option) => option.value === value)?.label || value;
};

export default function SettingsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { logout, user } = useAuthStore();

  const defaultTheme: ThemePreference = isDark ? 'dark' : 'light';
  const [localSettings, setLocalSettings] = useState<LocalProfileSettings>(() =>
    sanitizeLocalSettings({}, defaultTheme)
  );
  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [selectionTarget, setSelectionTarget] = useState<SelectionTarget>(null);
  const [backendSettings, setBackendSettings] = useState<BackendSettingsState>({
    showActivityStatus: true,
    isSelfBlocked: false,
    selfBlockExpireAt: null,
  });
  const [isBackendSettingsLoading, setIsBackendSettingsLoading] = useState(false);
  const [hasBackendSettingsSynced, setHasBackendSettingsSynced] = useState(false);
  const [isActivityStatusUpdating, setIsActivityStatusUpdating] = useState(false);
  const [isSelfBlockUpdating, setIsSelfBlockUpdating] = useState(false);

  const persistLocalSettings = useCallback(async (settings: LocalProfileSettings) => {
    await safeSetItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  }, []);

  const updateLocalSettings = useCallback(
    (patch: Partial<LocalProfileSettings>) => {
      setLocalSettings((prev) => {
        const next = { ...prev, ...patch };
        void persistLocalSettings(next);
        return next;
      });
    },
    [persistLocalSettings]
  );

  const applyTheme = useCallback(async (theme: ThemePreference) => {
    updateLocalSettings({ theme });
    await safeSetItem(THEME_PREFERENCE_KEY, theme);
    Appearance.setColorScheme(theme);
  }, [updateLocalSettings]);

  const loadSettings = useCallback(async () => {
    try {
      setIsInitializing(true);
      setIsBackendSettingsLoading(true);
      setErrorMessage(null);

      const [storedSettingsRaw, storedTheme, backendRaw] = await Promise.all([
        safeGetItem(LOCAL_SETTINGS_KEY),
        safeGetItem(THEME_PREFERENCE_KEY),
        accountService.getSettings(),
      ]);

      const mergedSettings = sanitizeLocalSettings(
        storedSettingsRaw ? JSON.parse(storedSettingsRaw) : {},
        defaultTheme
      );

      setLocalSettings(mergedSettings);

      setBackendSettings({
        showActivityStatus: backendRaw?.showActivityStatus ?? true,
        isSelfBlocked: backendRaw?.isSelfBlocked ?? false,
        selfBlockExpireAt: backendRaw?.selfBlockExpireAt ?? null,
      });
      setHasBackendSettingsSynced(true);

      if (storedTheme === 'light' || storedTheme === 'dark') {
        Appearance.setColorScheme(storedTheme);
      }
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Không thể tải cài đặt.'));
    } finally {
      setIsBackendSettingsLoading(false);
      setIsInitializing(false);
    }
  }, [defaultTheme]);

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

  const showComingSoon = useCallback(() => {
    Alert.alert('Sắp triển khai', COMING_SOON_MESSAGE);
  }, []);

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

  const selectionConfig = useMemo<PickerConfig<any> | null>(() => {
    switch (selectionTarget) {
      case 'language':
        return {
          title: 'Chọn ngôn ngữ',
          value: localSettings.language,
          options: LANGUAGE_OPTIONS,
        };
      case 'profileVisibility':
        return {
          title: 'Ai có thể xem trang của bạn?',
          value: localSettings.profileVisibility,
          options: PROFILE_VISIBILITY_OPTIONS,
        };
      case 'friendRequestPermission':
        return {
          title: 'Ai có thể gửi lời mời kết bạn?',
          value: localSettings.friendRequestPermission,
          options: FRIEND_REQUEST_OPTIONS,
        };
      case 'messagePermission':
        return {
          title: 'Ai có thể nhắn tin cho bạn?',
          value: localSettings.messagePermission,
          options: MESSAGE_PERMISSION_OPTIONS,
        };
      default:
        return null;
    }
  }, [localSettings.friendRequestPermission, localSettings.language, localSettings.messagePermission, localSettings.profileVisibility, selectionTarget]);

  const handleSelectOption = useCallback(
    (value: string) => {
      if (!selectionTarget) {
        return;
      }

      if (selectionTarget === 'language') {
        updateLocalSettings({ language: value as LanguageValue });
        setSuccessMessage('Đã cập nhật ngôn ngữ hiển thị.');
      }

      if (selectionTarget === 'profileVisibility') {
        updateLocalSettings({ profileVisibility: value as ProfileVisibility });
        setSuccessMessage('Đã cập nhật quyền xem trang cá nhân.');
      }

      if (selectionTarget === 'friendRequestPermission') {
        updateLocalSettings({ friendRequestPermission: value as FriendRequestPermission });
        setSuccessMessage('Đã cập nhật quyền gửi lời mời kết bạn.');
      }

      if (selectionTarget === 'messagePermission') {
        updateLocalSettings({ messagePermission: value as MessagePermission });
        setSuccessMessage('Đã cập nhật quyền nhắn tin.');
      }

      setSelectionTarget(null);
    },
    [selectionTarget, updateLocalSettings]
  );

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

        <Text style={[styles.sectionTitle, { color: isDark ? '#8ca0b5' : '#5b6675' }]}>TÀI KHOẢN & BẢO MẬT</Text>
        <View style={[styles.card, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}>
          {renderSettingRow({
            icon: 'key-outline',
            label: 'Thay đổi mật khẩu',
            onPress: () => router.push('/(tabs)/profile/change-password'),
          })}

          {renderSettingRow({
            icon: 'language-outline',
            label: 'Ngôn ngữ',
            value: getOptionLabel(localSettings.language, LANGUAGE_OPTIONS),
            onPress: showComingSoon,
          })}

          {renderSettingRow({
            icon: 'moon-outline',
            label: 'Dark mode',
            value: 'Sắp triển khai',
            onPress: showComingSoon,
            noBorder: true,
          })}
        </View>

        <Text style={[styles.sectionTitle, { color: isDark ? '#8ca0b5' : '#5b6675' }]}>QUYỀN RIÊNG TƯ</Text>
        <View style={[styles.card, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}>
          {renderSettingRow({
            icon: 'eye-outline',
            label: 'Ai có thể xem trang của bạn',
            value: getOptionLabel(localSettings.profileVisibility, PROFILE_VISIBILITY_OPTIONS),
            onPress: showComingSoon,
          })}

          {renderSettingRow({
            icon: 'person-add-outline',
            label: 'Ai có thể gửi lời mời kết bạn',
            value: getOptionLabel(localSettings.friendRequestPermission, FRIEND_REQUEST_OPTIONS),
            onPress: showComingSoon,
          })}

          {renderSettingRow({
            icon: 'chatbubble-ellipses-outline',
            label: 'Ai có thể nhắn tin cho bạn',
            value: getOptionLabel(localSettings.messagePermission, MESSAGE_PERMISSION_OPTIONS),
            onPress: showComingSoon,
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

      <Modal
        visible={false}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectionTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setSelectionTarget(null)} />
          {selectionConfig ? (
            <View style={[styles.modalCard, { backgroundColor: isDark ? '#0d1623' : '#ffffff' }]}>
              <Text style={[styles.modalTitle, { color: isDark ? '#e6edf6' : '#0f172a' }]}>{selectionConfig.title}</Text>
              {selectionConfig.options.map((option) => {
                const selected = selectionConfig.value === option.value;

                return (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.modalOption,
                      {
                        borderColor: isDark ? '#223247' : '#dbe4ef',
                        backgroundColor: selected ? (isDark ? '#13314f' : '#e0efff') : 'transparent',
                      },
                    ]}
                    onPress={() => handleSelectOption(option.value)}
                    activeOpacity={0.86}
                  >
                    <Text style={[styles.modalOptionText, { color: isDark ? '#e6edf6' : '#0f172a' }]}>{option.label}</Text>
                    {selected ? <Ionicons name="checkmark" size={18} color="#1e7bfd" /> : null}
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity style={styles.modalCloseButton} onPress={() => setSelectionTarget(null)}>
                <Text style={styles.modalCloseText}>Đóng</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </Modal>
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
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(7, 12, 18, 0.58)',
  },
  modalCard: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  modalOption: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalOptionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalCloseButton: {
    marginTop: 4,
    alignSelf: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  modalCloseText: {
    color: '#1e7bfd',
    fontSize: 13,
    fontWeight: '700',
  },
});
