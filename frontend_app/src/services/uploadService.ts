import axiosClient from '../api/axiosClient';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { BaseService } from './baseService';

export type UploadPurpose = 'chat' | 'avatar' | 'background' | 'post';

export type MediaUploadResult = {
    url: string;
    publicId: string;
    fileName: string;
    fileSize: number;
    mediaType: 'IMAGE' | 'VIDEO';
    purpose?: UploadPurpose;
};

export type LocalUploadFile = {
    uri: string;
    name: string;
    type: string;
};

class UploadService extends BaseService<any> {
    constructor() {
        super('/media');
    }

    private normalizeUploadUri(uri: string): string {
        if (!uri) return uri;
        if (Platform.OS === 'android' && uri.startsWith('/')) {
            return `file://${uri}`;
        }
        return uri;
    }

    private inferMediaType(input: any): 'IMAGE' | 'VIDEO' {
        const rawType = String(input?.mediaType || '').toUpperCase();
        if (rawType === 'VIDEO') return 'VIDEO';
        if (rawType === 'IMAGE') return 'IMAGE';

        const mime = String(input?.mimeType || input?.mimetype || '').toLowerCase();
        if (mime.startsWith('video/')) return 'VIDEO';

        const name = String(input?.fileName || input?.name || '').toLowerCase();
        if (/\.(mp4|mov|avi|mkv|webm|m4v|3gp)$/.test(name)) return 'VIDEO';

        return 'IMAGE';
    }

    private normalizeUploadResult(payload: any): MediaUploadResult {
        const source = payload?.data ?? payload;
        if (!source?.url) {
            throw new Error('Upload response missing url');
        }

        return {
            url: String(source.url),
            publicId: String(source.publicId || source.public_id || ''),
            fileName: String(source.fileName || source.originalname || source.name || `upload-${Date.now()}`),
            fileSize: Number(source.fileSize || source.size || 0),
            mediaType: this.inferMediaType(source),
            purpose: source.purpose,
        };
    }

    private normalizeUploadResults(payload: any): MediaUploadResult[] {
        const source = payload?.data ?? payload;
        if (Array.isArray(source)) {
            return source.map((item) => this.normalizeUploadResult(item));
        }
        if (!source) return [];
        return [this.normalizeUploadResult(source)];
    }

    private isNetworkError(error: any): boolean {
        if (!error || error?.response) return false;

        const code = String(error?.code || '').toUpperCase();
        const message = String(error?.message || '').toLowerCase();

        return (
            code === 'ERR_NETWORK' ||
            message.includes('network error') ||
            message.includes('network request failed') ||
            message.includes('timeout')
        );
    }

    private async uploadWithFetchFallback(
        path: '/upload' | '/upload-multiple',
        files: LocalUploadFile[],
        fieldName: 'file' | 'files',
        purpose: UploadPurpose,
    ): Promise<MediaUploadResult[]> {
        const baseURL = String(axiosClient.defaults.baseURL || '').replace(/\/$/, '');
        if (!baseURL) {
            throw new Error('Upload fallback base URL unavailable');
        }

        const endpoint = `${baseURL}${this.endpoint}${path}?purpose=${encodeURIComponent(purpose)}`;
        const token = await SecureStore.getItemAsync('access_token');

        const formData = new FormData();
        files.forEach((file) => {
            formData.append(fieldName, {
                uri: this.normalizeUploadUri(file.uri),
                name: file.name,
                type: file.type,
            } as any);
        });
        formData.append('purpose', purpose);

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            body: formData,
        });

        const rawText = await response.text();
        let payload: any = null;
        try {
            payload = rawText ? JSON.parse(rawText) : null;
        } catch {
            payload = rawText;
        }

        if (!response.ok) {
            const error: any = new Error(
                (payload && typeof payload === 'object' && (payload.message || payload.error)) ||
                `Upload failed with status ${response.status}`
            );
            error.response = { status: response.status, data: payload };
            throw error;
        }

        return this.normalizeUploadResults(payload);
    }

    // Legacy cleanup route for Cloudinary objects that may still exist.
    async deleteMedia(mediaIds: string[]) {
        const response = await axiosClient.post(`/cloudinary/delete`, {
            media: mediaIds.map(id => ({ publicId: id, mediaType: 'IMAGE' })) 
        });
        return response.data;
    }

    async uploadSingleFile(
        file: LocalUploadFile,
        purpose: UploadPurpose = 'post'
    ): Promise<MediaUploadResult> {
        const formData = new FormData();
        const normalizedUri = this.normalizeUploadUri(file.uri);
        formData.append('file', {
            uri: normalizedUri,
            name: file.name,
            type: file.type,
        } as any);
        formData.append('purpose', purpose);

        try {
            const response = await axiosClient.post(
                `${this.endpoint}/upload?purpose=${purpose}`,
                formData,
                { timeout: 180000 },
            );

            const results = this.normalizeUploadResults(response);
            if (results.length === 0) {
                throw new Error('Empty upload response');
            }

            return results[0];
        } catch (error: any) {
            if (this.isNetworkError(error)) {
                const fallbackResults = await this.uploadWithFetchFallback('/upload', [file], 'file', purpose);
                if (fallbackResults.length > 0) {
                    return fallbackResults[0];
                }
                throw new Error('Empty fallback upload response');
            }
            throw error;
        }
    }

    async uploadMultipleFiles(
        files: LocalUploadFile[],
        purpose: UploadPurpose = 'post'
    ): Promise<MediaUploadResult[]> {
        if (!files || files.length === 0) {
            return [];
        }

        if (files.length === 1) {
            const single = await this.uploadSingleFile(files[0], purpose);
            return [single];
        }

        if (Platform.OS === 'android') {
            const sequentialResults: MediaUploadResult[] = [];
            for (const file of files) {
                const uploaded = await this.uploadSingleFile(file, purpose);
                sequentialResults.push(uploaded);
            }
            return sequentialResults;
        }

        const formData = new FormData();
        files.forEach((file) => {
            formData.append('files', {
                uri: this.normalizeUploadUri(file.uri),
                name: file.name,
                type: file.type,
            } as any);
        });
        formData.append('purpose', purpose);

        try {
            const response = await axiosClient.post(
                `${this.endpoint}/upload-multiple?purpose=${purpose}`,
                formData,
                { timeout: 180000 },
            );

            return this.normalizeUploadResults(response);
        } catch (error: any) {
            if (this.isNetworkError(error)) {
                try {
                    const fallbackResults = await this.uploadWithFetchFallback('/upload-multiple', files, 'files', purpose);
                    if (fallbackResults.length > 0) {
                        return fallbackResults;
                    }
                } catch {
                    // Continue to sequential fallback below.
                }
            }

            const sequentialResults: MediaUploadResult[] = [];
            for (const file of files) {
                const uploaded = await this.uploadSingleFile(file, purpose);
                sequentialResults.push(uploaded);
            }
            return sequentialResults;
        }
    }

    async uploadProfileImage(
        file: LocalUploadFile,
        target: 'avatar' | 'background'
    ): Promise<MediaUploadResult> {
        return this.uploadSingleFile(file, target);
    }

    // Lưu ý: Upload ảnh thường dùng Multer hoặc gọi trực tiếp API upload 
    // chứ không nằm trong BaseService CRUD chuẩn.
}

export const uploadService = new UploadService();
