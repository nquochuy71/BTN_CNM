import { Platform } from "react-native";
import axiosClient from "../api/axiosClient";

export type ChatUploadResult = {
  url: string;
  publicId: string;
  fileName: string;
  fileSize: number;
  mediaType: "IMAGE" | "VIDEO" | "RAW";
};

export type ChatUploadFile = {
  uri: string;
  name: string;
  type: string;
};

class ChatUploadService {
  private readonly endpoint = "/chat";

  private normalizeUploadUri(uri: string): string {
    if (!uri) return uri;

    // Android sometimes returns absolute paths without scheme.
    // Prepend file:// to avoid RN XHR multipart failures.
    if (Platform.OS === "android" && uri.startsWith("/")) {
      return `file://${uri}`;
    }

    return uri;
  }

  private toFormDataFile(file: ChatUploadFile) {
    return {
      uri: this.normalizeUploadUri(file.uri),
      name: file.name,
      type: file.type,
    } as any;
  }

  async uploadSingleFile(file: ChatUploadFile): Promise<ChatUploadResult> {
    const formData = new FormData();
    formData.append("file", this.toFormDataFile(file));

    const response = await axiosClient.post(
      `${this.endpoint}/upload`,
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 180000,
      },
    );

    const payload = response?.data ?? response;
    return payload as ChatUploadResult;
  }

  async uploadMultipleFiles(
    files: ChatUploadFile[],
  ): Promise<ChatUploadResult[]> {
    if (!files || files.length === 0) {
      return [];
    }

    if (files.length === 1) {
      const uploaded = await this.uploadSingleFile(files[0]);
      return [uploaded];
    }

    const formData = new FormData();
    files.forEach((file) => {
      formData.append("files", this.toFormDataFile(file));
    });

    try {
      const response = await axiosClient.post(
        `${this.endpoint}/upload-multiple`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 180000,
        },
      );

      const payload = response?.data ?? response;
      if (Array.isArray(payload)) {
        return payload as ChatUploadResult[];
      }

      return payload ? [payload as ChatUploadResult] : [];
    } catch {
      // Fallback: upload sequentially to reduce request size and avoid batch multipart instability.
      if (files.length === 1) {
        const uploaded = await this.uploadSingleFile(files[0]);
        return [uploaded];
      }

      const uploadResults: ChatUploadResult[] = [];
      for (const file of files) {
        const uploaded = await this.uploadSingleFile(file);
        uploadResults.push(uploaded);
      }

      return uploadResults;
    }
  }
}

export const chatUploadService = new ChatUploadService();
