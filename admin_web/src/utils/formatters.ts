import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';

dayjs.extend(relativeTime);
dayjs.locale('vi');

export const formatDate = (date: string | Date, format = 'DD/MM/YYYY HH:mm') =>
  dayjs(date).locale('vi').format(format);

export const formatRelativeTime = (date: string | Date) => dayjs(date).locale('vi').fromNow();

export const formatDateShort = (date: string | Date) => dayjs(date).locale('vi').format('DD/MM/YYYY');

export const getFullName = (user: { firstName?: string; lastName?: string; username?: string }) => {
  if (user.firstName || user.lastName) {
    return `${user.firstName || ''} ${user.lastName || ''}`.trim();
  }
  return user.username || 'Không rõ';
};

export const truncate = (str: string, maxLen = 100) =>
  str?.length > maxLen ? str.substring(0, maxLen) + '...' : str;

export const getAvatarUrl = (avatar?: string) =>
  avatar || `https://ui-avatars.com/api/?name=User&background=2563EB&color=fff&size=40`;

export const formatDuration = (days?: number | null): string => {
  if (!days) return 'Vĩnh viễn';
  if (days === 1) return '1 ngày';
  if (days === 7) return '1 tuần';
  if (days === 30) return '1 tháng';
  if (days === 365) return '1 năm';
  return `${days} ngày`;
};

export const getViolationLevel = (count: number): { color: string; label: string } => {
  if (count === 0) return { color: 'default', label: 'Chưa vi phạm' };
  if (count === 1) return { color: 'blue', label: 'Mức 1' };
  if (count === 2) return { color: 'gold', label: 'Mức 2' };
  if (count === 3) return { color: 'orange', label: 'Mức 3' };
  if (count === 4) return { color: 'volcano', label: 'Mức 4' };
  return { color: 'red', label: 'Mức 5+' };
};
