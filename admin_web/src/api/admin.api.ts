import axiosClient from './axiosClient';

export const adminApi = {
  // Reports
  getReports: (params: any) => axiosClient.get('/admin/reports', { params }),
  getReportDetail: (id: string) => axiosClient.get(`/admin/reports/${id}`),
  getReportStatusCounts: () => axiosClient.get('/admin/reports/status-counts'),
  reviewReport: (id: string) => axiosClient.patch(`/admin/reports/${id}/review`),
  resolveReport: (id: string, data: any) => axiosClient.post(`/admin/reports/${id}/resolve`, data),
  rejectReport: (id: string, reason: string) =>
    axiosClient.post(`/admin/reports/${id}/reject`, { reason }),
  escalateReport: (id: string, reason: string) =>
    axiosClient.post(`/admin/reports/${id}/escalate`, { reason }),
};
