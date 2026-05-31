import axiosInstance from "@/config/axios";
import { deleteMedia } from "@/services/media.service";

export interface MediaUploadResult {
  url: string;
  publicId: string;
  mediaType: "IMAGE" | "VIDEO";
  width?: number;
  height?: number;
  duration?: number;
}

interface ApiMediaUploadResult {
  url: string;
  publicId: string;
  mediaType: "IMAGE" | "VIDEO" | "RAW";
  width?: number;
  height?: number;
  duration?: number;
}

const getMediaType = (file: File): "IMAGE" | "VIDEO" => {
  return file.type.startsWith("video/") ? "VIDEO" : "IMAGE";
};

const unwrapResponse = <T>(responseData: any): T => responseData?.data ?? responseData;

export const UploadMediaFiles = async function (
  fileList: Array<File>,
  onProgress?: (progress: number) => void
): Promise<Array<MediaUploadResult>> {
  const totalFiles = fileList.length;
  if (totalFiles === 0) {
    return [];
  }

  const formData = new FormData();
  fileList.forEach((file) => formData.append("files", file));
  formData.append("purpose", "post");

  const response = await axiosInstance.post("/media/upload-multiple", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    params: { purpose: "post" },
    timeout: 180000,
  });

  const data = unwrapResponse<ApiMediaUploadResult[] | ApiMediaUploadResult>(response.data);
  const results = Array.isArray(data) ? data : [data];

  if (onProgress) {
    onProgress(100);
  }

  return results.map((result, index) => ({
    url: result.url,
    publicId: result.publicId,
    mediaType: result.mediaType === "VIDEO" ? "VIDEO" : getMediaType(fileList[index]),
    width: result.width,
    height: result.height,
    duration: result.duration,
  }));
};

export const UploadMediaFile = async function (
  file: File
): Promise<MediaUploadResult> {
  const [result] = await UploadMediaFiles([file]);
  return result;
};

export const DeleteMedia = async function (
  publicId: string,
  mediaType: "IMAGE" | "VIDEO" = "IMAGE"
): Promise<boolean> {
  const response = await deleteMedia([{ publicId, mediaType }]);
  return response.success;
};

export const DeleteMediaFiles = async function (
  mediaItems: Array<{ publicId: string; mediaType: "IMAGE" | "VIDEO" }>
): Promise<boolean[]> {
  const response = await deleteMedia(mediaItems);
  const resultMap = new Map(response.results.map((item) => [item.publicId, item.success]));
  return mediaItems.map((item) => resultMap.get(item.publicId) ?? false);
};

export const UploadImages = async function (
  fileList: Array<File>
): Promise<Array<string>> {
  const results = await UploadMediaFiles(fileList);
  return results.map((r) => r.url);
};

export const UploadImage = async function (img: File): Promise<string> {
  const result = await UploadMediaFile(img);
  return result.url;
};
