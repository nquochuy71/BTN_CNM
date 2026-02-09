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
        const response = await axiosInstance.post<UploadResult>(
            "/cloudinary/upload",
            formData,
            {
                headers: { "Content-Type": "multipart/form-data" },
            },
        );
        return response.data;
    },
    async uploadMultiple(files: File[]): Promise<{
        data: UploadResult[];
        string: string;
        status: number;
    }> {
        const formData = new FormData();
        files.forEach((file) => formData.append("files", file));

        const response = await axiosInstance.post<{
            data: UploadResult[];
            string: string;
            status: number;
        }>("/cloudinary/upload-multiple", formData, {
            headers: { "Content-Type": "multipart/form-data" },
        });
        return response.data;
    },
};
