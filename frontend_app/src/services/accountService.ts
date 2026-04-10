import axiosClient from '../api/axiosClient';
import { BaseService } from './baseService';

export type AccountGender = 'MALE' | 'FEMALE' | 'OTHER';

export type AccountAddress = {
    _id?: string;
    label: string;
    province: {
        code: number;
        name: string;
    };
    district: {
        code: number;
        name: string;
    };
    ward: {
        code: number;
        name: string;
    };
    detailAddress: string;
    isDefault: boolean;
};

export type UpdateAccountDto = {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    avatar?: string;
    background?: string;
    gender?: AccountGender;
    birthday?: string;
    addresses?: AccountAddress[];
    bio?: string;
};

export type AccountSettings = {
    showActivityStatus: boolean;
    isActive: boolean;
    isSelfBlocked: boolean;
    selfBlockExpireAt?: string | null;
    selfProfileBlocked: boolean;
};

export type ChangePasswordDto = {
    oldPassword: string;
    newPassword: string;
};

class AccountService extends BaseService<any> {
    constructor() {
        super('/account');
    }

    async getOne(userId: string) {
        const response = await axiosClient.get(`${this.endpoint}/${userId}`);
        return response.data?.data || response.data;
    }

    async getProfile() {
        const response = await axiosClient.get(`${this.endpoint}/profile`);
        return response.data?.data || response.data;
    }

    async updateProfile(data: UpdateAccountDto) {
        const response = await axiosClient.put(`${this.endpoint}/profile`, data);
        return response.data?.data || response.data;
    }

    async getProfileByUsername(username: string) {
        const response = await axiosClient.get(`${this.endpoint}/profile/${username}`);
        return response.data?.data || response.data;
    }

    async getSettings(): Promise<AccountSettings> {
        const response = await axiosClient.get(`${this.endpoint}/settings`);
        return response.data?.data || response.data || response;
    }

    async getBlockedUsers() {
        try {
            // Prefer relationship module endpoint to avoid /account/:id route collisions.
            const response = await axiosClient.get('/relationship/blocked-users');
            return response.data?.data || response.data || response;
        } catch (error: any) {
            const status = error?.response?.status;

            // Legacy fallback if relationship endpoint is not exposed.
            if (status === 404 || status === 405) {
                const response = await axiosClient.get(`${this.endpoint}/blocked-users`);
                return response.data?.data || response.data || response;
            }

            throw error;
        }
    }

    async changePassword(payload: ChangePasswordDto) {
        try {
            const response = await axiosClient.post(`${this.endpoint}/change-password`, payload);
            return response.data?.data || response.data || response;
        } catch (error: any) {
            const status = error?.response?.status;

            // Fallback to auth module when account endpoint is unavailable.
            if (status === 404 || status === 405) {
                try {
                    const response = await axiosClient.put('/auth/change-password', payload);
                    return response.data?.data || response.data || response;
                } catch (fallbackError: any) {
                    const fallbackStatus = fallbackError?.response?.status;

                    if (fallbackStatus === 404 || fallbackStatus === 405) {
                        const notSupportedError = new Error('Backend chưa hỗ trợ endpoint đổi mật khẩu.');
                        (notSupportedError as any).code = 'CHANGE_PASSWORD_NOT_SUPPORTED';
                        throw notSupportedError;
                    }

                    throw fallbackError;
                }
            }

            throw error;
        }
    }

    async toggleActivityStatus(show: boolean) {
        const response = await axiosClient.patch(`${this.endpoint}/settings/activity-status`, { show });
        return response.data?.data || response.data || response;
    }

    async selfBlockAccount() {
        const response = await axiosClient.post(`${this.endpoint}/settings/self-block`);
        return response.data?.data || response.data || response;
    }

    async unblockSelfAccount() {
        const response = await axiosClient.delete(`${this.endpoint}/settings/self-block`);
        return response.data?.data || response.data || response;
    }

    async toggleProfileBlock(block: boolean) {
        const response = await axiosClient.patch(`${this.endpoint}/settings/profile-block`, { block });
        return response.data?.data || response.data || response;
    }
}

export const accountService = new AccountService();
