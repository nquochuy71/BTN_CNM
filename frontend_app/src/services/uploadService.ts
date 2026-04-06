import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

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
        formData.append('file', {
            uri: file.uri,
            name: file.name,
            type: file.type,
        } as any);
        formData.append('purpose', purpose);

        const response = await axiosClient.post(`${this.endpoint}/upload?purpose=${purpose}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });

        return response?.data || response;
    }

    async uploadMultipleFiles(
        files: LocalUploadFile[],
        purpose: UploadPurpose = 'post'
    ): Promise<MediaUploadResult[]> {
        const formData = new FormData();
        files.forEach((file) => {
            formData.append('files', {
                uri: file.uri,
                name: file.name,
                type: file.type,
            } as any);
        });
        formData.append('purpose', purpose);

        const response = await axiosClient.post(`${this.endpoint}/upload-multiple?purpose=${purpose}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });

        return response?.data || response || [];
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
