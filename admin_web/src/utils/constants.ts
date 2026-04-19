export const ROLE_LABELS: Record<string, string> = {
  USER: 'Người dùng',
  ADMIN: 'Quản trị viên',
  BOT: 'Bot',
};

export const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  DEACTIVE: 'Không hoạt động',
};

export const PRIVACY_LABELS: Record<string, string> = {
  PUBLIC: 'Công khai',
  FRIEND: 'Bạn bè',
  PRIVATE: 'Chỉ mình tôi',
};

export const POST_TYPE_LABELS: Record<string, string> = {
  POST: 'Bài viết',
  LIVESTREAM: 'Livestream',
  SHARE: 'Chia sẻ',
};

export const REPORT_CATEGORY_LABELS: Record<string, string> = {
  SPAM: 'Spam',
  HARASSMENT: 'Quấy rối',
  HATE_SPEECH: 'Phát ngôn thù ghét',
  VIOLENCE: 'Bạo lực',
  NUDITY: 'Nội dung khiêu dâm',
  FALSE_INFO: 'Thông tin sai lệch',
  SCAM: 'Lừa đảo',
  COPYRIGHT: 'Vi phạm bản quyền',
  IMPERSONATION: 'Mạo danh',
  OTHER: 'Khác',
};

export const REPORT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ xử lý',
  REVIEWING: 'Đang xem xét',
  RESOLVED: 'Đã xử lý',
  REJECTED: 'Đã từ chối',
  ESCALATED: 'Đã leo thang',
};

export const REPORT_PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  HIGH: 'Cao',
  CRITICAL: 'Nghiêm trọng',
};

export const REPORT_PRIORITY_COLORS: Record<string, string> = {
  LOW: 'green',
  MEDIUM: 'gold',
  HIGH: 'orange',
  CRITICAL: 'red',
};

export const RESOLUTION_ACTION_LABELS: Record<string, string> = {
  WARN: 'Cảnh cáo',
  HIDE_CONTENT: 'Ẩn nội dung',
  DELETE_CONTENT: 'Xóa nội dung',
  BLOCK_USER: 'Khóa tài khoản',
  DELETE_USER: 'Xóa tài khoản',
  DISMISS: 'Bỏ qua báo cáo',
};

export const ADMIN_ACTION_LABELS: Record<string, string> = {
  WARN_USER: 'Cảnh cáo người dùng',
  BLOCK_USER: 'Khóa tài khoản',
  UNBLOCK_USER: 'Mở khóa tài khoản',
  DELETE_USER: 'Xóa tài khoản',
  RESTRICT_USER: 'Hạn chế tài khoản',
  HIDE_POST: 'Ẩn bài viết',
  RESTORE_POST: 'Khôi phục bài viết',
  DELETE_POST: 'Xóa bài viết',
  TOGGLE_POST_INTERACTIONS: 'Thay đổi tương tác bài viết',
  DELETE_COMMENT: 'Xóa bình luận',
  RESOLVE_REPORT: 'Xử lý báo cáo',
  REJECT_REPORT: 'Từ chối báo cáo',
  ESCALATE_REPORT: 'Leo thang báo cáo',
  UPDATE_SETTINGS: 'Cập nhật cài đặt',
};

export const VIOLATION_LEVELS = [
  { level: 1, label: 'Mức 1 - Cảnh cáo', color: '#94A3B8', action: 'Cảnh cáo bằng thông báo' },
  { level: 2, label: 'Mức 2 - Hạn chế', color: '#F59E0B', action: 'Hạn chế đăng bài 3 ngày' },
  { level: 3, label: 'Mức 3 - Khóa tạm', color: '#F97316', action: 'Khóa tài khoản 7 ngày' },
  { level: 4, label: 'Mức 4 - Khóa dài', color: '#DC2626', action: 'Khóa tài khoản 30 ngày' },
  { level: 5, label: 'Mức 5 - Xóa TK', color: '#7C3AED', action: 'Xóa tài khoản vĩnh viễn' },
];
