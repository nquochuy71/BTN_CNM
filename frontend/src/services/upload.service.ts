import axiosInstance from "@/config/axios";

export interface UploadResult {
  url: string;
  publicId: string;
  fileName: string;
  fileSize: number;
  mediaType: "IMAGE" | "VIDEO" | "RAW";
}

export const uploadService = {
  async uploadFile(file: File): Promise<UploadResult> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("purpose", "chat");

    const response = await axiosInstance.post("/media/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      params: { purpose: "chat" },
    });
    // Backend TransformInterceptor wraps response: { statusCode, message, data, timestamp }
    // Extract actual data from wrapper
    const result = response.data;
    return result?.data ?? result;
  },
  async uploadMultiple(files: File[]): Promise<UploadResult[]> {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    formData.append("purpose", "chat");

    const response = await axiosInstance.post(
      "/media/upload-multiple",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        params: { purpose: "chat" },
      },
    );
    // Backend TransformInterceptor wraps response: { statusCode, message, data, timestamp }
    const result = response.data;
    const data = result?.data ?? result;
    // Normalize: always return an array
    return Array.isArray(data) ? data : [data];
  },
};
