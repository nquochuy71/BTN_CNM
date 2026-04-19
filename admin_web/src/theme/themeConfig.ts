import { theme } from 'antd';
import type { ThemeConfig } from 'antd';

export const adminTheme: ThemeConfig = {
  token: {
    colorPrimary: '#2563EB',
    colorSuccess: '#16A34A',
    colorWarning: '#F59E0B',
    colorError: '#E11D48',
    colorInfo: '#0EA5E9',
    colorBgBase: '#F8FAFC',
    colorTextBase: '#0F172A',
    borderRadius: 8,
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    fontSize: 14,
    lineHeight: 1.6,
    colorBorder: '#E2E8F0',
    boxShadow: '0 1px 3px 0 rgba(0,0,0,.1), 0 1px 2px -1px rgba(0,0,0,.1)',
    boxShadowSecondary: '0 4px 6px -1px rgba(0,0,0,.1), 0 2px 4px -2px rgba(0,0,0,.1)',
  },
  components: {
    Layout: {
      siderBg: '#0F172A',
      headerBg: '#ffffff',
      bodyBg: '#F8FAFC',
    },
    Menu: {
      darkItemBg: '#0F172A',
      darkSubMenuItemBg: '#1E293B',
      darkItemSelectedBg: '#2563EB',
      darkItemColor: '#94A3B8',
      darkItemHoverColor: '#ffffff',
      darkItemSelectedColor: '#ffffff',
    },
    Table: {
      headerBg: '#F1F5F9',
      rowHoverBg: '#EFF6FF',
      borderColor: '#E2E8F0',
    },
    Card: {
      paddingLG: 20,
    },
    Button: {
      borderRadius: 6,
    },
    Modal: {
      borderRadiusLG: 12,
    },
    Badge: {
      colorBgContainer: '#ffffff',
    },
    Tag: {
      borderRadius: 6,
    },
    Statistic: {
      titleFontSize: 13,
      contentFontSize: 28,
    },
  },
  algorithm: theme.defaultAlgorithm,
};
