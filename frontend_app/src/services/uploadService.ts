import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

export type CloudinaryUploadResult = {
    url: string;
    publicId: string;
    fileName: string;
    fileSize: number;
    mediaType: 'IMAGE' | 'VIDEO' | 'RAW';
};

export type LocalUploadFile = {
    uri: string;
    name: string;
    type: string;
};

class UploadService extends BaseService<any> {
    constructor() {
        super('/cloudinary');
    }

    // Xóa ảnh trên Cloudinary
    // Backend: POST /cloudinary/delete
    async deleteMedia(mediaIds: string[]) {
        const response = await axiosClient.post(`${this.endpoint}/delete`, { 
            media: mediaIds.map(id => ({ publicId: id, mediaType: 'IMAGE' })) 
        });
        return response.data;
    }

    async uploadSingleFile(file: LocalUploadFile): Promise<CloudinaryUploadResult> {
        const formData = new FormData();
        formData.append('file', {
            uri: file.uri,
            name: file.name,
            type: file.type,
        } as any);

        const response = await axiosClient.post(`${this.endpoint}/upload`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });

        return response?.data || response;
    }

    async uploadMultipleFiles(files: LocalUploadFile[]): Promise<CloudinaryUploadResult[]> {
        const formData = new FormData();
        files.forEach((file) => {
            formData.append('files', {
                uri: file.uri,
                name: file.name,
                type: file.type,
            } as any);
        });

        const response = await axiosClient.post(`${this.endpoint}/upload-multiple`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });

        return response?.data || response || [];
    }

    // Lưu ý: Upload ảnh thường dùng Multer hoặc gọi trực tiếp API upload 
    // chứ không nằm trong BaseService CRUD chuẩn.
}

export const uploadService = new UploadService();
