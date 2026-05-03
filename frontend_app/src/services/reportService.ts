import axiosClient from '../api/axiosClient';

export type ReportCategory =
  | 'SPAM'
  | 'HARASSMENT'
  | 'HATE_SPEECH'
  | 'VIOLENCE'
  | 'NUDITY'
  | 'FALSE_INFO'
  | 'SCAM'
  | 'COPYRIGHT'
  | 'IMPERSONATION'
  | 'OTHER';

export type ReportTargetType = 'POST' | 'COMMENT' | 'USER' | 'STORY';

export interface CreateReportPayload {
  targetType: ReportTargetType;
  targetId: string;
  category: ReportCategory;
  reason: string;
  evidence?: string[];
  targetOwnerId?: string;
}

export const REPORT_CATEGORIES: { value: ReportCategory; label: string }[] = [
  { value: 'SPAM', label: 'Spam' },
  { value: 'HARASSMENT', label: 'Quấy rối' },
  { value: 'HATE_SPEECH', label: 'Ngôn từ thù ghét' },
  { value: 'VIOLENCE', label: 'Bạo lực' },
  { value: 'NUDITY', label: 'Nội dung khiêu dâm' },
  { value: 'FALSE_INFO', label: 'Thông tin sai lệch' },
  { value: 'SCAM', label: 'Lừa đảo' },
  { value: 'COPYRIGHT', label: 'Vi phạm bản quyền' },
  { value: 'IMPERSONATION', label: 'Mạo danh' },
  { value: 'OTHER', label: 'Khác' },
];

export const createReport = async (payload: CreateReportPayload) => {
  const response = await axiosClient.post('/report', payload);
  return response.data;
};
