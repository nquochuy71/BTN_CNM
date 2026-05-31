import axiosInstance from "@/config/axios";

export type MediaUploadPurpose = "chat" | "avatar" | "background" | "post";

export interface MediaUploadResult {
    url: string;
    publicId: string;
    fileName: string;
    fileSize: number;
    mediaType: "IMAGE" | "VIDEO" | "RAW";
    purpose: MediaUploadPurpose;
}

export const mediaUploadService = {
    async uploadFile(
        file: File,
        purpose: MediaUploadPurpose,
    ): Promise<MediaUploadResult> {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("purpose", purpose);

        const response = await axiosInstance.post("/media/upload", formData, {
            headers: { "Content-Type": "multipart/form-data" },
            params: { purpose },
        });

        const result = response.data;
        return result?.data ?? result;
    },

    async uploadMultiple(
        files: File[],
        purpose: MediaUploadPurpose,
    ): Promise<MediaUploadResult[]> {
        const formData = new FormData();
        files.forEach((file) => formData.append("files", file));
        formData.append("purpose", purpose);

        const response = await axiosInstance.post(
            "/media/upload-multiple",
            formData,
            {
                headers: { "Content-Type": "multipart/form-data" },
                params: { purpose },
            },
        );

        const result = response.data;
        const data = result?.data ?? result;
        return Array.isArray(data) ? data : [data];
    },
};
