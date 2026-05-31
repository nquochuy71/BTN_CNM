import axios from "@/config/axios";

export interface DeleteMediaItem {
  publicId: string;
  mediaType: "IMAGE" | "VIDEO" | "RAW";
}

export interface DeleteMediaResponse {
  success: boolean;
  message?: string;
  results: Array<{
    publicId: string;
    success: boolean;
  }>;
}

export interface UploadMediaResult {
  url: string;
  publicId: string;
  mediaType: "IMAGE" | "VIDEO" | "RAW";
  fileName: string;
  fileSize: number;
}

export interface UploadMediaResponse {
  success: boolean;
  message?: string;
  error?: string;
  results: UploadMediaResult[];
}

export const deleteMedia = async (
  media: DeleteMediaItem[],
): Promise<DeleteMediaResponse> => {
  if (!media || media.length === 0) {
    return { success: true, message: "No media to delete", results: [] };
  }

  try {
    const response = await axios.post<DeleteMediaResponse>("/media/delete", {
      media,
    });
    const result = response.data as any;
    return result?.data ?? result;
  } catch (error) {
    console.error("Failed to delete media from S3:", error);
    return {
      success: false,
      message: "Failed to delete media",
      results: media.map((m) => ({ publicId: m.publicId, success: false })),
    };
  }
};

export const uploadChatMedia = async (
  files: File[],
): Promise<UploadMediaResponse> => {
  if (!files || files.length === 0) {
    return { success: true, message: "No files to upload", results: [] };
  }

  try {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("files", file);
    });
    formData.append("purpose", "chat");

    const response = await axios.post("/media/upload-multiple", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      params: { purpose: "chat" },
      timeout: 180000,
    });

    const data = response.data?.data || response.data;
    const results = Array.isArray(data) ? data : [data];
    return {
      success: true,
      results,
    };
  } catch (error) {
    console.error("Failed to upload media:", error);
    return {
      success: false,
      error: "Upload failed",
      results: [],
    };
  }
};
