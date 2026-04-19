import axiosClient from './axiosClient';

export interface ThemeDto {
  _id?: string;
  name: string;
  icon: string;
  background: string;

  isGlobal?: boolean;
}

export const themeApi = {
  getGlobalThemes: () => axiosClient.get('/theme/global'),

  createTheme: (data: ThemeDto) => axiosClient.post('/theme', data),

  updateTheme: (id: string, data: Partial<ThemeDto>) =>
    axiosClient.patch(`/theme/${id}`, data),

  deleteTheme: (id: string) => axiosClient.delete(`/theme/${id}`),

  uploadBackground: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return axiosClient.post('/media/upload?purpose=background', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
};
