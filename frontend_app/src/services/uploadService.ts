import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

class UploadService extends BaseService<any> {
    constructor() {
        super('/cloudinary');
    }

    // Xóa ảnh trên Cloudinary
    // Backend: POST /cloudinary/delete
    async deleteMedia(mediaIds: string[]) {
        const response = await axiosClient.post(`${this.endpoint}/delete`, { 
            media: mediaIds.map(id => ({ public_id: id, resource_type: 'image' })) 
        });
        return response.data;
    }

    // Lưu ý: Upload ảnh thường dùng Multer hoặc gọi trực tiếp API upload 
    // chứ không nằm trong BaseService CRUD chuẩn.
}

export const uploadService = new UploadService();
