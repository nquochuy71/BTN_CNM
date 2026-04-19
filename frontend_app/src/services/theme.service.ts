import axiosInstance from '@/src/api/axiosClient';
import { ChatTheme } from '@/src/constants/chatThemes';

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
      console.log('[ThemeService] Creating custom theme with data:', JSON.stringify(data));
      const response = await axiosInstance.post('/theme', { ...data, isGlobal: false });
      console.log('[ThemeService] Create theme response:', JSON.stringify(response.data));
      
      // Backend NestJS có thể trả về document Mongoose trực tiếp hoặc wrap trong { data: ... }
      const rawData = response.data;
      const t = rawData?.data || rawData;
      
      if (!t || !t._id) {
        console.error('[ThemeService] Invalid response - no _id found:', rawData);
        return null;
      }

      const result: ChatTheme = {
        id: t._id,
        name: t.name,
        icon: t.icon,
        background: t.background,
      };
      console.log('[ThemeService] Created theme successfully:', result);
      return result;
    } catch (error: any) {
      console.error('[ThemeService] Error creating custom theme:', error?.response?.data || error?.message || error);
      throw error; // Re-throw so the caller can show proper error message
    }
  },
};
