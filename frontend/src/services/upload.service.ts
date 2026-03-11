import axiosInstance from "@/config/axios";

export interface UploadResult {
    url: string;
    fileName: string;
    fileSize: number;
    mediaType: "IMAGE" | "VIDEO" | "RAW";
}

export const uploadService = {
    async uploadFile(file: File): Promise<UploadResult> {
        const formData = new FormData();
        formData.append("file", file);

        // Backend baseURL đã bao gồm /api/v1 nên chỉ cần /cloudinary/upload
        const response = await axiosInstance.post(
            "/cloudinary/upload",
            formData,
            {
                headers: { "Content-Type": "multipart/form-data" },
            },
        );
        // Backend TransformInterceptor wraps response: { statusCode, message, data, timestamp }
        // Extract actual data from wrapper
        const result = response.data;
        return result?.data ?? result;
    },
    async uploadMultiple(files: File[]): Promise<{
        data: UploadResult[];
        string: string;
        status: number;
    }> {
        const formData = new FormData();
        files.forEach((file) => formData.append("files", file));

        const response = await axiosInstance.post(
            "/cloudinary/upload-multiple",
            formData,
            {
                headers: { "Content-Type": "multipart/form-data" },
            },
        );
        // Backend TransformInterceptor wraps response: { statusCode, message, data, timestamp }
        const result = response.data;
        return result?.data ?? result;
    },
};
