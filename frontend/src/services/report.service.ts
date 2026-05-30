import axios from "@/config/axios";
import { APIResponse } from "@/types/common";

export type ReportCategory =
  | "SPAM"
  | "HARASSMENT"
  | "HATE_SPEECH"
  | "VIOLENCE"
  | "NUDITY"
  | "FALSE_INFO"
  | "SCAM"
  | "COPYRIGHT"
  | "IMPERSONATION"
  | "OTHER";

export type ReportTargetType = "POST" | "COMMENT" | "USER" | "STORY";

export interface CreateReportPayload {
  targetType: ReportTargetType;
  targetId: string;
  category: ReportCategory;
  reason: string;
  evidence?: string[];
  targetOwnerId?: string;
}

export const REPORT_CATEGORY_LABELS: Record<ReportCategory, string> = {
  SPAM: "Spam",
  HARASSMENT: "Quấy rối",
  HATE_SPEECH: "Ngôn từ thù ghét",
  VIOLENCE: "Bạo lực",
  NUDITY: "Nội dung khiêu dâm",
  FALSE_INFO: "Thông tin sai lệch",
  SCAM: "Lừa đảo",
  COPYRIGHT: "Vi phạm bản quyền",
  IMPERSONATION: "Mạo danh",
  OTHER: "Khác",
};

class ReportService {
  async createReport(payload: CreateReportPayload): Promise<any> {
    const response = await axios.post<APIResponse<any>>("/report", payload);
    return response.data.data;
  }
}

export const reportService = new ReportService();
