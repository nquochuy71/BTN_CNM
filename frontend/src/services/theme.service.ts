import axiosInstance from '@/config/axios';
import { ChatTheme } from '@/constants/chatThemes';

export const themeService = {
  getMyThemes: async (): Promise<ChatTheme[]> => {
    try {
      const response = await axiosInstance.get('/theme/my-themes');
      const rawData = response.data;
      const themesArray = Array.isArray(rawData) ? rawData : (rawData?.data || []);
      return themesArray.map((t: any) => ({
        id: t._id,
        name: t.name,
        icon: t.icon,
        background: t.background,
        previewImage: undefined,
      }));
    } catch (error) {
      console.error('Error fetching themes:', error);
      return [];
    }
  },

  getGlobalThemes: async (): Promise<ChatTheme[]> => {
    try {
      const response = await axiosInstance.get('/theme/global');
      const rawData = response.data;
      const themesArray = Array.isArray(rawData) ? rawData : (rawData?.data || []);
      return themesArray.map((t: any) => ({
        id: t._id,
        name: t.name,
        icon: t.icon,
        background: t.background,
        previewImage: undefined,
      }));
    } catch (error) {
      console.error('Error fetching global themes:', error);
      return [];
    }
  },

  getAllAvailableThemes: async (): Promise<ChatTheme[]> => {
    try {
      // getMyThemes already returns both global + personal themes (via backend $or query)
      // No need to call getGlobalThemes separately (would cause duplicates)
      return await themeService.getMyThemes();
    } catch (error) {
      return [];
    }
  },
  createCustomTheme: async (data: Omit<ChatTheme, 'id'>): Promise<ChatTheme | null> => {
    try {
      const response = await axiosInstance.post('/theme', { ...data, isGlobal: false });
      const rawData = response.data;
      const t = rawData?.data || rawData;
      return {
        id: t._id,
        name: t.name,
        icon: t.icon,
        background: t.background,
      };
    } catch (error) {
      console.error('Error creating custom theme:', error);
      return null;
    }
  },
};
