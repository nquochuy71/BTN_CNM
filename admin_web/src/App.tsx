import React, { useEffect } from 'react';
import {
  BrowserRouter as Router, Routes, Route, Navigate, useNavigate,
} from 'react-router-dom';
import { ConfigProvider, App as AntApp } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { adminTheme } from './theme/themeConfig';
import { useAuthStore } from './stores/authStore';

// Layouts
import AdminLayout from './components/Layout/AdminLayout';

// Pages
import LoginPage from './pages/Login';
import ReportListPage from './pages/Reports/ReportList';
import ThemeListPage from './pages/Themes/ThemeList';

// Auth guard component
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, fetchProfile } = useAuthStore();

  useEffect(() => {
    if (isAuthenticated) {
      fetchProfile();
    }
  }, []);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/themes" replace />} />
        <Route path="reports" element={<ReportListPage />} />
        <Route path="themes" element={<ThemeListPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/themes" replace />} />
    </Routes>
  );
};

import { ProConfigProvider, viVNIntl } from '@ant-design/pro-components';

function App() {
  return (
    <ConfigProvider
      locale={viVN}
      theme={adminTheme}
    >
      <ProConfigProvider intl={viVNIntl}>
        <AntApp>
          <Router>
            <AppRoutes />
          </Router>
        </AntApp>
      </ProConfigProvider>
    </ConfigProvider>
  );
}

export default App;
