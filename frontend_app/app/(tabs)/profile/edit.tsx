import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImageManipulator from 'expo-image-manipulator';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';
import { accountService, type AccountAddress, type AccountGender } from '@/src/services/accountService';
import { addressService, type Province, type District, type Ward } from '@/src/services/addressService';
import { type LocalUploadFile, uploadService } from '@/src/services/uploadService';
import { useAuthStore } from '@/src/store/useAuthStore';

type EditableProfile = {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  phone: string;
  bio: string;
  gender: AccountGender;
  birthday: Date | null;
  addressText: string;
  avatar: string;
  background: string;
};

type EditableUser = {
  _id?: string;
  username?: string;
  fullname?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  bio?: string;
  avatar?: string;
  background?: string;
  gender?: AccountGender;
  birthday?: string;
  addresses?: AccountAddress[];
};

const DEFAULT_AVATAR = '';
const DEFAULT_BACKGROUND = '';

const GENDER_OPTIONS: Array<{ label: string; value: AccountGender }> = [
  { label: 'Nam', value: 'MALE' },
  { label: 'Nữ', value: 'FEMALE' },
  { label: 'Khác', value: 'OTHER' },
];

const parseBirthday = (value?: string): Date | null => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatBirthday = (date: Date | null) => {
  if (!date) return 'Chọn ngày sinh';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy}`;
};

const toBirthdayDto = (date: Date | null) => {
  if (!date) return undefined;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getInitialAddressText = (user: EditableUser) => {
  const firstAddress = Array.isArray(user.addresses) ? user.addresses[0] : undefined;
  return firstAddress?.detailAddress || '';
};

const getInitialAddressFields = (user: EditableUser) => {
  const firstAddress = Array.isArray(user.addresses) ? user.addresses[0] : undefined;
  return {
    province: firstAddress?.province?.code && firstAddress.province.code !== 0 ? firstAddress.province : null,
    district: firstAddress?.district?.code && firstAddress.district.code !== 0 ? firstAddress.district : null,
    ward: firstAddress?.ward?.code && firstAddress.ward.code !== 0 ? firstAddress.ward : null,
  };
};

const buildAddressPayload = (
  addressText: string,
  selectedProvince: { code: number; name: string } | null,
  selectedDistrict: { code: number; name: string } | null,
  selectedWard: { code: number; name: string } | null,
) => {
  const trimmed = addressText.trim();
  if (!trimmed && !selectedProvince) return undefined;

  return [
    {
      label: 'Khác',
      province: selectedProvince || { code: 0, name: 'N/A' },
      district: selectedDistrict || { code: 0, name: 'N/A' },
      ward: selectedWard || { code: 0, name: 'N/A' },
      detailAddress: trimmed,
      isDefault: true,
    },
  ];
};

export default function EditProfileScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { user } = useAuthStore();

  const editableUser = (user || {}) as EditableUser;

  const [form, setForm] = useState<EditableProfile>({
    firstName: editableUser.firstName || '',
    lastName: editableUser.lastName || '',
    username: editableUser.username || '',
    email: editableUser.email || '',
    phone: editableUser.phone || '',
    bio: editableUser.bio || '',
    gender: editableUser.gender || 'OTHER',
    birthday: parseBirthday(editableUser.birthday),
    addressText: getInitialAddressText(editableUser),
    avatar: editableUser.avatar || DEFAULT_AVATAR,
    background: editableUser.background || DEFAULT_BACKGROUND,
  });

  const [showGenderModal, setShowGenderModal] = useState(false);
  const [showBirthdayPicker, setShowBirthdayPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'avatar' | 'background' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Address picker state
  const initialFields = getInitialAddressFields(editableUser);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [selectedProvince, setSelectedProvince] = useState<{ code: number; name: string } | null>(initialFields.province);
  const [selectedDistrict, setSelectedDistrict] = useState<{ code: number; name: string } | null>(initialFields.district);
  const [selectedWard, setSelectedWard] = useState<{ code: number; name: string } | null>(initialFields.ward);
  const [showProvinceModal, setShowProvinceModal] = useState(false);
  const [showDistrictModal, setShowDistrictModal] = useState(false);
  const [showWardModal, setShowWardModal] = useState(false);
  const [addressSearchText, setAddressSearchText] = useState('');

  // Load provinces on mount
  useEffect(() => {
    addressService.getProvinces().then(setProvinces).catch(() => { });
  }, []);

  // Load districts when province changes
  useEffect(() => {
    if (selectedProvince?.code) {
      addressService.getDistrictsByProvince(selectedProvince.code).then(setDistricts).catch(() => { });
    } else {
      setDistricts([]);
    }
  }, [selectedProvince?.code]);

  // Load wards when district changes
  useEffect(() => {
    if (selectedDistrict?.code) {
      addressService.getWardsByDistrict(selectedDistrict.code).then(setWards).catch(() => { });
    } else {
      setWards([]);
    }
  }, [selectedDistrict?.code]);

  const isUploading = uploadingTarget !== null;
  const isBusy = saving || isUploading;

  const genderLabel = useMemo(
    () => GENDER_OPTIONS.find((item) => item.value === form.gender)?.label || 'Khác',
    [form.gender]
  );

  const setField = <K extends keyof EditableProfile>(key: K, value: EditableProfile[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const pickSingleImage = async (
    source: 'camera' | 'library',
    target: 'avatar' | 'background'
  ) => {
    try {
      const ImagePicker = require('expo-image-picker');

      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        appAlert('Quyền truy cập', 'Bạn cần cấp quyền để chọn hoặc chụp ảnh.');
        return;
      }

      const pickerResult =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: target === 'avatar' ? [1, 1] : [16, 9],
            quality: 0.92,
          })
          : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: target === 'avatar' ? [1, 1] : [16, 9],
            quality: 0.92,
          });

      if (pickerResult.canceled) return;

      const asset = pickerResult.assets?.[0];
      if (!asset?.uri) return;

      setErrorMessage(null);
      setSuccessMessage(null);
      setUploadingTarget(target);

      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        target === 'avatar' ? [{ resize: { width: 600 } }] : [{ resize: { width: 1400 } }],
        {
          compress: 0.84,
          format: ImageManipulator.SaveFormat.JPEG,
        }
      );

      const ext = 'jpg';
      const uploadFile: LocalUploadFile = {
        uri: manipulated.uri,
        name: `${target}-${Date.now()}.${ext}`,
        type: 'image/jpeg',
      };

      const uploaded = await uploadService.uploadProfileImage(uploadFile, target);
      setField(target, uploaded.url);
      setSuccessMessage(target === 'avatar' ? 'Đã cập nhật ảnh đại diện.' : 'Đã cập nhật ảnh bìa.');
    } catch (error: any) {
      const rawMessage =
        error?.response?.data?.message ||
        error?.message ||
        'Không thể tải ảnh lên. Vui lòng thử lại.';
      const message = Array.isArray(rawMessage) ? rawMessage.join(', ') : String(rawMessage);
      setErrorMessage(message);
    } finally {
      setUploadingTarget(null);
    }
  };

  const openImageSourcePicker = (target: 'avatar' | 'background') => {
    appAlert(
      target === 'avatar' ? 'Thay đổi ảnh đại diện' : 'Thay đổi ảnh bìa',
      'Chọn nguồn ảnh',
      [
        {
          text: 'Chụp ảnh',
          onPress: () => {
            void pickSingleImage('camera', target);
          },
        },
        {
          text: 'Chọn từ thư viện',
          onPress: () => {
            void pickSingleImage('library', target);
          },
        },
        { text: 'Hủy', style: 'cancel' },
      ]
    );
  };

  const onBirthdayChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowBirthdayPicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    setField('birthday', selectedDate);
  };

  const handleSave = async () => {
    if (!editableUser._id) {
      setErrorMessage('Bạn cần đăng nhập lại để cập nhật hồ sơ.');
      return;
    }

    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    if (!firstName || !lastName) {
      setErrorMessage('Vui lòng nhập đầy đủ họ và tên.');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const payload = {
        firstName,
        lastName,
        email: form.email.trim() || undefined,
        avatar: form.avatar || undefined,
        background: form.background || undefined,
        gender: form.gender,
        birthday: toBirthdayDto(form.birthday),
        addresses: buildAddressPayload(form.addressText, selectedProvince, selectedDistrict, selectedWard),
        bio: form.bio.trim() || undefined,
      };

      const updatedUser = await accountService.updateProfile(payload);

      useAuthStore.setState((state) => ({
        user: state.user ? ({ ...state.user, ...updatedUser } as any) : (updatedUser as any),
      }));

      setSuccessMessage('Cập nhật hồ sơ thành công.');
      appAlert('Thành công', 'Thông tin hồ sơ đã được cập nhật.', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error: any) {
      const message =
        error?.response?.data?.message || error?.message || 'Cập nhật hồ sơ thất bại. Vui lòng thử lại.';
      setErrorMessage(typeof message === 'string' ? message : 'Cập nhật hồ sơ thất bại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#0a0f16' : '#f4f7fb' }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#0a0f16' : '#f4f7fb',
            borderBottomColor: isDark ? '#1e293b' : '#dbe4ef',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} disabled={isBusy} style={styles.iconButton}>
          <Ionicons name="chevron-back" size={22} color={isDark ? '#e2e8f0' : '#0f172a'} />
        </TouchableOpacity>

        <Text style={[styles.headerTitle, { color: isDark ? '#f1f5f9' : '#0f172a' }]}>Chỉnh sửa hồ sơ</Text>

        <TouchableOpacity
          onPress={() => {
            void handleSave();
          }}
          disabled={isBusy}
          style={[styles.saveButton, { opacity: isBusy ? 0.6 : 1 }]}
        >
          {saving ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={styles.saveText}>Lưu</Text>}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.mediaSection}>
          {form.background ? (
            <Image source={{ uri: form.background }} style={styles.backgroundImage} />
          ) : (
            <View style={[styles.backgroundImage, styles.backgroundGradient]} />
          )}
          <TouchableOpacity
            style={styles.changeBackgroundBtn}
            onPress={() => openImageSourcePicker('background')}
            disabled={isBusy}
          >
            {uploadingTarget === 'background' ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Ionicons name="images-outline" size={16} color="#ffffff" />
                <Text style={styles.changeBackgroundText}>Thay đổi ảnh bìa</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.avatarWrap}>
            {form.avatar ? (
              <Image source={{ uri: form.avatar }} style={styles.avatarImage} />
            ) : (
              <View style={[styles.avatarImage, styles.avatarInitialsFallback]}>
                <Text style={styles.avatarInitialsText}>
                  {(form.firstName?.charAt(0) || '').toUpperCase()}{(form.lastName?.charAt(0) || '').toUpperCase()}
                </Text>
              </View>
            )}
            <TouchableOpacity
              style={styles.changeAvatarBtn}
              onPress={() => openImageSourcePicker('avatar')}
              disabled={isBusy}
            >
              {uploadingTarget === 'avatar' ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Ionicons name="camera" size={18} color="#ffffff" />
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.changeAvatarTextBtn, { opacity: isBusy ? 0.7 : 1 }]}
            onPress={() => openImageSourcePicker('avatar')}
            disabled={isBusy}
          >
            <Text style={styles.changeAvatarText}>Thay đổi ảnh đại diện</Text>
          </TouchableOpacity>
        </View>

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
        {successMessage ? <Text style={styles.successText}>{successMessage}</Text> : null}

        <View style={[styles.formCard, { backgroundColor: isDark ? '#0a0f16' : '#ffffff' }]}>
          <View style={styles.rowInputs}>
            <View style={styles.colInput}>
              <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Tên</Text>
              <TextInput
                value={form.firstName}
                onChangeText={(value) => setField('firstName', value)}
                placeholder="Nhập tên"
                placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
                style={[
                  styles.input,
                  {
                    backgroundColor: isDark ? '#1f2937' : '#f1f5f9',
                    color: isDark ? '#f8fafc' : '#0f172a',
                  },
                ]}
              />
            </View>

            <View style={styles.colInput}>
              <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Họ</Text>
              <TextInput
                value={form.lastName}
                onChangeText={(value) => setField('lastName', value)}
                placeholder="Nhập họ"
                placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
                style={[
                  styles.input,
                  {
                    backgroundColor: isDark ? '#1f2937' : '#f1f5f9',
                    color: isDark ? '#f8fafc' : '#0f172a',
                  },
                ]}
              />
            </View>
          </View>

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Username</Text>
          <TextInput
            value={form.username}
            editable={false}
            style={[
              styles.input,
              styles.readOnlyInput,
              {
                backgroundColor: isDark ? '#0f172a' : '#e2e8f0',
                color: isDark ? '#94a3b8' : '#475569',
              },
            ]}
          />

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Email</Text>
          <TextInput
            value={form.email}
            editable={false}
            style={[
              styles.input,
              styles.readOnlyInput,
              {
                backgroundColor: isDark ? '#0f172a' : '#e2e8f0',
                color: isDark ? '#94a3b8' : '#475569',
              },
            ]}
          />

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Số điện thoại</Text>
          <TextInput
            value={form.phone}
            editable={false}
            placeholder="Số điện thoại"
            keyboardType="phone-pad"
            placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
            style={[
              styles.input,
              styles.readOnlyInput,
              {
                backgroundColor: isDark ? '#0f172a' : '#e2e8f0',
                color: isDark ? '#94a3b8' : '#475569',
              },
            ]}
          />

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Tiểu sử</Text>
          <TextInput
            value={form.bio}
            onChangeText={(value) => setField('bio', value.slice(0, 101))}
            placeholder="Chia sẻ một chút về bạn"
            placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
            multiline
            maxLength={101}
            style={[
              styles.input,
              styles.bioInput,
              {
                backgroundColor: isDark ? '#1f2937' : '#f1f5f9',
                color: isDark ? '#f8fafc' : '#0f172a',
              },
            ]}
          />
          <Text style={{ fontSize: 11, color: isDark ? '#6b7280' : '#94a3b8', textAlign: 'right', marginTop: -4, marginBottom: 4 }}>
            {form.bio.length}/101
          </Text>

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Giới tính</Text>
          <TouchableOpacity
            style={[styles.selectInput, { backgroundColor: isDark ? '#1f2937' : '#f1f5f9' }]}
            onPress={() => setShowGenderModal(true)}
            disabled={isBusy}
          >
            <Text style={[styles.selectValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>{genderLabel}</Text>
            <Ionicons name="chevron-down" size={18} color={isDark ? '#cbd5e1' : '#475569'} />
          </TouchableOpacity>

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Ngày sinh</Text>
          <TouchableOpacity
            style={[styles.selectInput, { backgroundColor: isDark ? '#1f2937' : '#f1f5f9' }]}
            onPress={() => setShowBirthdayPicker(true)}
            disabled={isBusy}
          >
            <Text
              style={[
                styles.selectValue,
                { color: form.birthday ? (isDark ? '#f8fafc' : '#0f172a') : isDark ? '#6b7280' : '#94a3b8' },
              ]}
            >
              {formatBirthday(form.birthday)}
            </Text>
            <Ionicons name="calendar-outline" size={18} color={isDark ? '#cbd5e1' : '#475569'} />
          </TouchableOpacity>

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Tỉnh/Thành phố</Text>
          <TouchableOpacity
            style={[styles.selectInput, { backgroundColor: isDark ? '#1f2937' : '#f1f5f9' }]}
            onPress={() => { setAddressSearchText(''); setShowProvinceModal(true); }}
            disabled={isBusy}
          >
            <Text style={[styles.selectValue, { color: selectedProvince ? (isDark ? '#f8fafc' : '#0f172a') : (isDark ? '#6b7280' : '#94a3b8') }]}>
              {selectedProvince?.name || 'Chọn tỉnh/thành phố'}
            </Text>
            <Ionicons name="chevron-down" size={18} color={isDark ? '#cbd5e1' : '#475569'} />
          </TouchableOpacity>

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Quận/Huyện</Text>
          <TouchableOpacity
            style={[styles.selectInput, { backgroundColor: isDark ? '#1f2937' : '#f1f5f9' }]}
            onPress={() => { setAddressSearchText(''); setShowDistrictModal(true); }}
            disabled={isBusy || !selectedProvince}
          >
            <Text style={[styles.selectValue, { color: selectedDistrict ? (isDark ? '#f8fafc' : '#0f172a') : (isDark ? '#6b7280' : '#94a3b8') }]}>
              {selectedDistrict?.name || 'Chọn quận/huyện'}
            </Text>
            <Ionicons name="chevron-down" size={18} color={isDark ? '#cbd5e1' : '#475569'} />
          </TouchableOpacity>

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Phường/Xã</Text>
          <TouchableOpacity
            style={[styles.selectInput, { backgroundColor: isDark ? '#1f2937' : '#f1f5f9' }]}
            onPress={() => { setAddressSearchText(''); setShowWardModal(true); }}
            disabled={isBusy || !selectedDistrict}
          >
            <Text style={[styles.selectValue, { color: selectedWard ? (isDark ? '#f8fafc' : '#0f172a') : (isDark ? '#6b7280' : '#94a3b8') }]}>
              {selectedWard?.name || 'Chọn phường/xã'}
            </Text>
            <Ionicons name="chevron-down" size={18} color={isDark ? '#cbd5e1' : '#475569'} />
          </TouchableOpacity>

          <Text style={[styles.label, { color: isDark ? '#9ca3af' : '#64748b' }]}>Địa chỉ chi tiết</Text>
          <TextInput
            value={form.addressText}
            onChangeText={(value) => setField('addressText', value)}
            placeholder="Số nhà, tên đường..."
            placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
            style={[
              styles.input,
              {
                backgroundColor: isDark ? '#1f2937' : '#f1f5f9',
                color: isDark ? '#f8fafc' : '#0f172a',
              },
            ]}
          />
        </View>
      </ScrollView>

      {showBirthdayPicker ? (
        <DateTimePicker
          value={form.birthday || new Date(2000, 0, 1)}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          maximumDate={new Date()}
          onChange={onBirthdayChange}
        />
      ) : null}

      <Modal visible={showGenderModal} transparent animationType="fade" onRequestClose={() => setShowGenderModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#1f2937' : '#ffffff' }]}>
            <Text style={[styles.modalTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>Chọn giới tính</Text>
            {GENDER_OPTIONS.map((option) => {
              const isSelected = option.value === form.gender;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={styles.modalOption}
                  onPress={() => {
                    setField('gender', option.value);
                    setShowGenderModal(false);
                  }}
                >
                  <Text style={[styles.modalOptionText, { color: isDark ? '#e2e8f0' : '#1e293b' }]}>{option.label}</Text>
                  {isSelected ? <Ionicons name="checkmark" size={18} color="#0ea5e9" /> : null}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowGenderModal(false)}>
              <Text style={styles.modalCloseText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Province Picker Modal */}
      <Modal visible={showProvinceModal} transparent animationType="slide" onRequestClose={() => setShowProvinceModal(false)}>
        <View style={styles.addressModalOverlay}>
          <View style={[styles.addressModalCard, { backgroundColor: isDark ? '#1f2937' : '#ffffff' }]}>
            <Text style={[styles.modalTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>Chọn Tỉnh/Thành phố</Text>
            <TextInput
              style={[styles.addressSearchInput, { backgroundColor: isDark ? '#374151' : '#f1f5f9', color: isDark ? '#f8fafc' : '#0f172a' }]}
              placeholder="Tìm kiếm..."
              placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
              value={addressSearchText}
              onChangeText={setAddressSearchText}
              autoFocus
            />
            <FlatList
              data={provinces.filter(p => p.name.toLowerCase().includes(addressSearchText.toLowerCase()))}
              keyExtractor={(item) => String(item.code)}
              style={{ maxHeight: 400 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.modalOption, selectedProvince?.code === item.code && { backgroundColor: isDark ? '#1e3a5f' : '#e5efff' }]}
                  onPress={() => {
                    setSelectedProvince({ code: item.code, name: item.name });
                    setSelectedDistrict(null);
                    setSelectedWard(null);
                    setShowProvinceModal(false);
                  }}
                >
                  <Text style={[styles.modalOptionText, { color: isDark ? '#e2e8f0' : '#1e293b' }]}>{item.name}</Text>
                  {selectedProvince?.code === item.code && <Ionicons name="checkmark" size={18} color="#0ea5e9" />}
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowProvinceModal(false)}>
              <Text style={styles.modalCloseText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* District Picker Modal */}
      <Modal visible={showDistrictModal} transparent animationType="slide" onRequestClose={() => setShowDistrictModal(false)}>
        <View style={styles.addressModalOverlay}>
          <View style={[styles.addressModalCard, { backgroundColor: isDark ? '#1f2937' : '#ffffff' }]}>
            <Text style={[styles.modalTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>Chọn Quận/Huyện</Text>
            <TextInput
              style={[styles.addressSearchInput, { backgroundColor: isDark ? '#374151' : '#f1f5f9', color: isDark ? '#f8fafc' : '#0f172a' }]}
              placeholder="Tìm kiếm..."
              placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
              value={addressSearchText}
              onChangeText={setAddressSearchText}
              autoFocus
            />
            <FlatList
              data={districts.filter(d => d.name.toLowerCase().includes(addressSearchText.toLowerCase()))}
              keyExtractor={(item) => String(item.code)}
              style={{ maxHeight: 400 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.modalOption, selectedDistrict?.code === item.code && { backgroundColor: isDark ? '#1e3a5f' : '#e5efff' }]}
                  onPress={() => {
                    setSelectedDistrict({ code: item.code, name: item.name });
                    setSelectedWard(null);
                    setShowDistrictModal(false);
                  }}
                >
                  <Text style={[styles.modalOptionText, { color: isDark ? '#e2e8f0' : '#1e293b' }]}>{item.name}</Text>
                  {selectedDistrict?.code === item.code && <Ionicons name="checkmark" size={18} color="#0ea5e9" />}
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowDistrictModal(false)}>
              <Text style={styles.modalCloseText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Ward Picker Modal */}
      <Modal visible={showWardModal} transparent animationType="slide" onRequestClose={() => setShowWardModal(false)}>
        <View style={styles.addressModalOverlay}>
          <View style={[styles.addressModalCard, { backgroundColor: isDark ? '#1f2937' : '#ffffff' }]}>
            <Text style={[styles.modalTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>Chọn Phường/Xã</Text>
            <TextInput
              style={[styles.addressSearchInput, { backgroundColor: isDark ? '#374151' : '#f1f5f9', color: isDark ? '#f8fafc' : '#0f172a' }]}
              placeholder="Tìm kiếm..."
              placeholderTextColor={isDark ? '#6b7280' : '#94a3b8'}
              value={addressSearchText}
              onChangeText={setAddressSearchText}
              autoFocus
            />
            <FlatList
              data={wards.filter(w => w.name.toLowerCase().includes(addressSearchText.toLowerCase()))}
              keyExtractor={(item) => String(item.code)}
              style={{ maxHeight: 400 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.modalOption, selectedWard?.code === item.code && { backgroundColor: isDark ? '#1e3a5f' : '#e5efff' }]}
                  onPress={() => {
                    setSelectedWard({ code: item.code, name: item.name });
                    setShowWardModal(false);
                  }}
                >
                  <Text style={[styles.modalOptionText, { color: isDark ? '#e2e8f0' : '#1e293b' }]}>{item.name}</Text>
                  {selectedWard?.code === item.code && <Ionicons name="checkmark" size={18} color="#0ea5e9" />}
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowWardModal(false)}>
              <Text style={styles.modalCloseText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  saveButton: {
    minWidth: 64,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#1e7bfd',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  saveText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  content: {
    paddingBottom: 28,
  },
  mediaSection: {
    marginHorizontal: 0,
    marginTop: 8,
    marginBottom: 12,
    borderRadius: 0,
    overflow: 'hidden',
    backgroundColor: '#64748b',
  },
  backgroundImage: {
    width: '100%',
    height: 186,
  },
  backgroundGradient: {
    backgroundColor: '#64748b',
  },
  changeBackgroundBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(15,23,32,0.28)',
    borderRadius: 17,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  changeBackgroundText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  avatarWrap: {
    alignSelf: 'center',
    marginTop: -44,
    marginBottom: 10,
  },
  avatarImage: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 3,
    borderColor: '#ffffff',
    backgroundColor: '#cbd5e1',
  },
  avatarInitialsFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
  },
  avatarInitialsText: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '700',
  },
  changeAvatarBtn: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1e7bfd',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  changeAvatarTextBtn: {
    alignSelf: 'center',
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(15,23,32,0.3)',
  },
  changeAvatarText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  errorText: {
    marginHorizontal: 16,
    marginBottom: 8,
    color: '#ef4444',
    fontSize: 13,
    fontWeight: '600',
  },
  successText: {
    marginHorizontal: 16,
    marginBottom: 8,
    color: '#16a34a',
    fontSize: 13,
    fontWeight: '600',
  },
  formCard: {
    marginHorizontal: 0,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  colInput: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 6,
  },
  input: {
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  bioInput: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  readOnlyInput: {
    opacity: 0.85,
  },
  selectInput: {
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectValue: {
    fontSize: 14,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    borderRadius: 14,
    padding: 14,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
  },
  modalOption: {
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalOptionText: {
    fontSize: 14,
    fontWeight: '500',
  },
  modalCloseBtn: {
    marginTop: 10,
    alignSelf: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
  },
  modalCloseText: {
    color: '#0f172a',
    fontWeight: '600',
  },
  addressModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  addressModalCard: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    maxHeight: '80%',
  },
  addressSearchInput: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 8,
  },
});
