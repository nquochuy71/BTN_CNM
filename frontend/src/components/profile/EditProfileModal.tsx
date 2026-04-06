'use client';

import { useState, useEffect, useRef } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Box,
    Avatar,
    Typography,
    Button,
    IconButton,
    TextField,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
    CircularProgress,
} from '@mui/material';
import {
    Close as CloseIcon,
    PhotoCamera as PhotoCameraIcon,
    Home as HomeIcon,
    Male as MaleIcon,
    Female as FemaleIcon,
    Transgender as TransgenderIcon,
    AddAPhoto as AddAPhotoIcon,
    Add as AddIcon,
} from '@mui/icons-material';
import { ProfileType, UpdateProfileType, AddressType } from '@/types/account';
import { accountService } from '@/services/account.service';
import { mediaUploadService } from '@/services/media-upload.service';
import { toast } from 'sonner';
import AddressPickerModal from '@/components/profile/AddressPickerModal';
import { getAvatarFallback, normalizeAvatarUrl } from '@/utils/avatarFallback';

interface EditProfileModalProps {
    open: boolean;
    onClose: () => void;
    profile: ProfileType;
    onUpdate: (profile: ProfileType) => void;
}

export default function EditProfileModal({ open, onClose, profile, onUpdate }: EditProfileModalProps) {
    const [loading, setLoading] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    const [uploadingCover, setUploadingCover] = useState(false);
    const avatarInputRef = useRef<HTMLInputElement>(null);
    const coverInputRef = useRef<HTMLInputElement>(null);

    // Address picker modal
    const [addressPickerOpen, setAddressPickerOpen] = useState(false);

    const [formData, setFormData] = useState<UpdateProfileType>({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        avatar: '',
        background: '',
        bio: '',
        gender: 'OTHER',
        birthday: '',
        addresses: [],
    });

    useEffect(() => {
        if (profile) {
            setFormData({
                firstName: profile.firstName || '',
                lastName: profile.lastName || '',
                email: profile.email || '',
                phone: profile.phone || '',
                avatar: profile.avatar || '',
                background: profile.background || '',
                bio: profile.bio || '',
                gender: profile.gender || 'OTHER',
                birthday: profile.birthday ? profile.birthday.split('T')[0] : '',
                addresses: profile.addresses || [],
            });
        }
    }, [profile]);

    const handleChange = (field: keyof UpdateProfileType, value: UpdateProfileType[keyof UpdateProfileType]) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleAvatarFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        try {
            setUploadingAvatar(true);
            const uploadResult = await mediaUploadService.uploadFile(file, 'avatar');
            const avatarUrl = uploadResult.url;
            setFormData(prev => ({ ...prev, avatar: avatarUrl }));
            toast.success('Tải ảnh đại diện thành công!');
        } catch (error) {
            console.error('Error uploading avatar:', error);
            toast.error('Lỗi khi tải ảnh lên');
        } finally {
            setUploadingAvatar(false);
            if (avatarInputRef.current) avatarInputRef.current.value = '';
        }
    };

    const handleCoverFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        try {
            setUploadingCover(true);
            const uploadResult = await mediaUploadService.uploadFile(file, 'background');
            const backgroundUrl = uploadResult.url;
            setFormData(prev => ({ ...prev, background: backgroundUrl }));
            toast.success('Tải ảnh bìa thành công!');
        } catch (error) {
            console.error('Error uploading cover:', error);
            toast.error('Lỗi khi tải ảnh lên');
        } finally {
            setUploadingCover(false);
            if (coverInputRef.current) coverInputRef.current.value = '';
        }
    };

    const handleSave = async () => {
        try {
            setLoading(true);
            const updatedProfile = await accountService.updateProfile(formData);
            onUpdate(updatedProfile);
            toast.success('Cập nhật thông tin thành công!');
            onClose();
        } catch (error) {
            console.error('Error updating profile:', error);
            toast.error('Lỗi khi cập nhật thông tin');
        } finally {
            setLoading(false);
        }
    };

    const fullName = `${formData.firstName} ${formData.lastName}`.trim();
    const normalizedAvatar = normalizeAvatarUrl(formData.avatar);
    const avatarFallback = getAvatarFallback({
        firstName: formData.firstName,
        lastName: formData.lastName,
        fullName,
        username: profile.username,
        phone: formData.phone || profile.phone,
        seed: profile._id || profile.username,
    });

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="xs"
            fullWidth
            PaperProps={{
                sx: {
                    bgcolor: 'background.paper',
                    borderRadius: 2,
                    maxHeight: '90vh',
                    overflow: 'hidden',
                }
            }}
        >
            {/* Hidden file inputs */}
            <input
                type="file"
                ref={avatarInputRef}
                onChange={handleAvatarFileSelect}
                accept="image/*"
                style={{ display: 'none' }}
            />
            <input
                type="file"
                ref={coverInputRef}
                onChange={handleCoverFileSelect}
                accept="image/*"
                style={{ display: 'none' }}
            />

            <DialogTitle sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid #e4e6eb',
                py: 1.5,
                px: 2.5,
            }}>
                <Typography fontSize={17} fontWeight={700} color="#081c36">
                    Cập nhật thông tin
                </Typography>
                <IconButton onClick={onClose} size="small" sx={{ color: '#7589a3' }}>
                    <CloseIcon fontSize="small" />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ p: 0, overflow: 'auto' }}>
                {/* Cover Photo + Avatar overlay (Zalo-style) */}
                <Box sx={{ position: 'relative', mb: 5 }}>
                    <Box
                        sx={{
                            height: 140,
                            background: formData.background
                                ? `url(${formData.background}) center/cover no-repeat`
                                : 'linear-gradient(135deg, #0068ff 0%, #00a8ff 100%)',
                            cursor: 'pointer',
                            position: 'relative',
                            '&:hover .cover-overlay': { opacity: 1 },
                        }}
                        onClick={() => coverInputRef.current?.click()}
                    >
                        <Box className="cover-overlay" sx={{
                            position: 'absolute', inset: 0,
                            bgcolor: 'rgba(0,0,0,0.3)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            opacity: 0, transition: 'opacity 0.2s',
                        }}>
                            {uploadingCover ? (
                                <CircularProgress size={28} sx={{ color: 'white' }} />
                            ) : (
                                <AddAPhotoIcon sx={{ color: 'white', fontSize: 28 }} />
                            )}
                        </Box>
                    </Box>
                    {/* Avatar centered at bottom of cover */}
                    <Box sx={{ position: 'absolute', bottom: -36, left: '50%', transform: 'translateX(-50%)' }}>
                        <Box sx={{ position: 'relative' }}>
                            <Avatar
                                src={normalizedAvatar || undefined}
                                sx={{
                                    width: 72, height: 72,
                                    border: '3px solid white',
                                    bgcolor: normalizedAvatar ? 'transparent' : avatarFallback.backgroundColor,
                                    color: '#ffffff',
                                    fontWeight: 700,
                                    fontSize: 28,
                                }}
                            >
                                {!normalizedAvatar && avatarFallback.initials}
                            </Avatar>
                            {uploadingAvatar && (
                                <Box sx={{
                                    position: 'absolute', inset: 0,
                                    borderRadius: '50%',
                                    bgcolor: 'rgba(0,0,0,0.5)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>
                                    <CircularProgress size={24} sx={{ color: 'white' }} />
                                </Box>
                            )}
                            <IconButton
                                sx={{
                                    position: 'absolute', bottom: -2, right: -2,
                                    width: 28, height: 28,
                                    bgcolor: '#e4e6eb',
                                    border: '2px solid white',
                                    '&:hover': { bgcolor: '#d1d5db' },
                                }}
                                onClick={() => avatarInputRef.current?.click()}
                                disabled={uploadingAvatar}
                            >
                                <PhotoCameraIcon sx={{ fontSize: 14, color: '#081c36' }} />
                            </IconButton>
                        </Box>
                    </Box>
                </Box>

                {/* Form fields - Zalo-style compact layout */}
                <Box sx={{ px: 2.5, pb: 2 }}>
                    {/* Name row */}
                    <Box sx={{ display: 'flex', gap: 1.5, mb: 2 }}>
                        <TextField
                            label="Họ"
                            value={formData.firstName}
                            onChange={(e) => handleChange('firstName', e.target.value)}
                            fullWidth
                            size="small"
                            sx={{
                                '& .MuiOutlinedInput-root': {
                                    borderRadius: 1.5,
                                    fontSize: 14,
                                    '& fieldset': { borderColor: '#d4d9e1' },
                                    '&:hover fieldset': { borderColor: '#0068ff' },
                                    '&.Mui-focused fieldset': { borderColor: '#0068ff' },
                                },
                                '& .MuiInputLabel-root': { fontSize: 13 },
                            }}
                        />
                        <TextField
                            label="Tên"
                            value={formData.lastName}
                            onChange={(e) => handleChange('lastName', e.target.value)}
                            fullWidth
                            size="small"
                            sx={{
                                '& .MuiOutlinedInput-root': {
                                    borderRadius: 1.5,
                                    fontSize: 14,
                                    '& fieldset': { borderColor: '#d4d9e1' },
                                    '&:hover fieldset': { borderColor: '#0068ff' },
                                    '&.Mui-focused fieldset': { borderColor: '#0068ff' },
                                },
                                '& .MuiInputLabel-root': { fontSize: 13 },
                            }}
                        />
                    </Box>

                    {/* Bio */}
                    <TextField
                        placeholder="Giới thiệu bản thân..."
                        value={formData.bio || ''}
                        onChange={(e) => handleChange('bio', e.target.value)}
                        multiline
                        rows={2}
                        fullWidth
                        size="small"
                        inputProps={{ maxLength: 101 }}
                        sx={{
                            mb: 0.5,
                            '& .MuiOutlinedInput-root': {
                                borderRadius: 1.5,
                                fontSize: 14,
                                '& fieldset': { borderColor: '#d4d9e1' },
                                '&:hover fieldset': { borderColor: '#0068ff' },
                                '&.Mui-focused fieldset': { borderColor: '#0068ff' },
                            },
                        }}
                    />
                    <Typography fontSize={11} color="#7589a3" textAlign="right" sx={{ mb: 2 }}>
                        {(formData.bio?.length || 0)}/101
                    </Typography>

                    {/* Gender + Birthday row */}
                    <Box sx={{ display: 'flex', gap: 1.5, mb: 2 }}>
                        <FormControl fullWidth size="small">
                            <InputLabel sx={{ fontSize: 13 }}>Giới tính</InputLabel>
                            <Select
                                value={formData.gender}
                                label="Giới tính"
                                onChange={(e) => handleChange('gender', e.target.value)}
                                sx={{
                                    borderRadius: 1.5,
                                    fontSize: 14,
                                    '& fieldset': { borderColor: '#d4d9e1' },
                                    '&:hover fieldset': { borderColor: '#0068ff' },
                                    '&.Mui-focused fieldset': { borderColor: '#0068ff' },
                                }}
                            >
                                <MenuItem value="MALE">
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <MaleIcon sx={{ color: '#0068ff', fontSize: 18 }} /> Nam
                                    </Box>
                                </MenuItem>
                                <MenuItem value="FEMALE">
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <FemaleIcon sx={{ color: '#e91e8c', fontSize: 18 }} /> Nữ
                                    </Box>
                                </MenuItem>
                                <MenuItem value="OTHER">
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <TransgenderIcon sx={{ color: '#7589a3', fontSize: 18 }} /> Khác
                                    </Box>
                                </MenuItem>
                            </Select>
                        </FormControl>
                        <TextField
                            label="Ngày sinh"
                            type="date"
                            value={formData.birthday}
                            onChange={(e) => handleChange('birthday', e.target.value)}
                            fullWidth
                            size="small"
                            slotProps={{ inputLabel: { shrink: true } }}
                            sx={{
                                '& .MuiOutlinedInput-root': {
                                    borderRadius: 1.5,
                                    fontSize: 14,
                                    '& fieldset': { borderColor: '#d4d9e1' },
                                    '&:hover fieldset': { borderColor: '#0068ff' },
                                    '&.Mui-focused fieldset': { borderColor: '#0068ff' },
                                },
                                '& .MuiInputLabel-root': { fontSize: 13 },
                            }}
                        />
                    </Box>

                    {/* Phone */}
                    <TextField
                        label="Số điện thoại"
                        value={formData.phone}
                        onChange={(e) => handleChange('phone', e.target.value)}
                        fullWidth
                        size="small"
                        sx={{
                            mb: 2,
                            '& .MuiOutlinedInput-root': {
                                borderRadius: 1.5,
                                fontSize: 14,
                                '& fieldset': { borderColor: '#d4d9e1' },
                                '&:hover fieldset': { borderColor: '#0068ff' },
                                '&.Mui-focused fieldset': { borderColor: '#0068ff' },
                            },
                            '& .MuiInputLabel-root': { fontSize: 13 },
                        }}
                    />

                    {/* Address */}
                    <Typography fontSize={13} fontWeight={600} color="#081c36" sx={{ mb: 1 }}>
                        Địa chỉ
                    </Typography>
                    {formData.addresses && formData.addresses.length > 0 ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, mb: 1.5 }}>
                            {formData.addresses.map((addr, idx) => (
                                <Box
                                    key={idx}
                                    sx={{
                                        p: 1.25,
                                        bgcolor: '#f0f4f8',
                                        borderRadius: 1.5,
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                    }}
                                >
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, flex: 1 }}>
                                        <HomeIcon sx={{ color: '#7589a3', fontSize: 18, flexShrink: 0 }} />
                                        <Typography fontSize={13} color="#081c36" noWrap>
                                            {addr.ward?.name}, {addr.district?.name}, {addr.province?.name}
                                        </Typography>
                                    </Box>
                                    <IconButton
                                        size="small"
                                        onClick={() => {
                                            const newAddresses = formData.addresses?.filter((_, i) => i !== idx) || [];
                                            handleChange('addresses', newAddresses);
                                        }}
                                        sx={{ color: '#7589a3', ml: 0.5 }}
                                    >
                                        <CloseIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                </Box>
                            ))}
                        </Box>
                    ) : (
                        <Typography color="#7589a3" fontSize={13} sx={{ mb: 1.5 }}>
                            Chưa có địa chỉ nào
                        </Typography>
                    )}
                    <Button
                        fullWidth
                        variant="outlined"
                        startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                        sx={{
                            color: '#0068ff',
                            borderColor: '#d4d9e1',
                            textTransform: 'none',
                            fontSize: 13,
                            borderRadius: 1.5,
                            py: 0.75,
                            '&:hover': { borderColor: '#0068ff', bgcolor: '#e5efff' },
                        }}
                        onClick={() => setAddressPickerOpen(true)}
                    >
                        Thêm địa chỉ
                    </Button>
                </Box>
            </DialogContent>

            <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid #e4e6eb', gap: 1 }}>
                <Button
                    onClick={onClose}
                    sx={{
                        textTransform: 'none',
                        color: '#081c36',
                        fontWeight: 600,
                        fontSize: 13,
                        borderRadius: 1.5,
                        px: 2.5,
                        '&:hover': { bgcolor: '#f0f2f5' },
                    }}
                >
                    Hủy
                </Button>
                <Button
                    variant="contained"
                    onClick={handleSave}
                    disabled={loading}
                    sx={{
                        textTransform: 'none',
                        bgcolor: '#0068ff',
                        fontWeight: 600,
                        fontSize: 13,
                        borderRadius: 1.5,
                        px: 2.5,
                        boxShadow: 'none',
                        '&:hover': { bgcolor: '#0052cc', boxShadow: 'none' },
                        '&:disabled': { bgcolor: '#c4cdd5' },
                    }}
                >
                    {loading ? <CircularProgress size={18} sx={{ color: 'white' }} /> : 'Cập nhật'}
                </Button>
            </DialogActions>

            {/* Address Picker Modal */}
            <AddressPickerModal
                open={addressPickerOpen}
                onClose={() => setAddressPickerOpen(false)}
                onSave={(newAddress: AddressType) => {
                    const newAddresses = [...(formData.addresses || []), newAddress];
                    handleChange('addresses', newAddresses);
                }}
            />
        </Dialog>
    );
}
