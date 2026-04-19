import axiosClient from './axiosClient';

export const authApi = {
  login: (data: { username: string; password: string }) =>
    axiosClient.post('/auth/login', { 
      phone: data.username, 
      password: data.password, 
      platform: 'web' 
    }),

  logout: () => axiosClient.post('/auth/logout', { platform: 'web' }),

  getProfile: () => axiosClient.get('/auth/profile'),

  refreshToken: (sessionId: string) =>
    axiosClient.post('/auth/refresh-token', { sessionId, platform: 'web' }),
};
