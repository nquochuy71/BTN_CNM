import React, { useState } from 'react';
import { ProLayout, type MenuDataItem } from '@ant-design/pro-components';
import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  WarningOutlined, LogoutOutlined, BellOutlined, 
  SafetyOutlined, FormatPainterOutlined,
} from '@ant-design/icons';
import { Avatar, Badge, Button, Dropdown, Space, Typography } from 'antd';
import { useAuthStore } from '../../stores/authStore';
import { getFullName, getAvatarUrl } from '../../utils/formatters';

const { Text } = Typography;

const menuItems: MenuDataItem[] = [
  {
    path: '/themes',
    name: 'Quản lý theme',
    icon: <FormatPainterOutlined />,
  },
  {
    path: '/reports',
    name: 'Báo cáo bài viết',
    icon: <WarningOutlined />,
  },
];

const AdminLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const userMenuItems = [
    {
      key: 'profile',
      label: (
        <Space direction="vertical" style={{ padding: '4px 0' }}>
          <Text strong>{getFullName(user || {})}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{user?.phone}</Text>
        </Space>
      ),
      disabled: true,
    },
    { type: 'divider' as const },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: 'Đăng xuất',
      danger: true,
      onClick: handleLogout,
    },
  ];

  return (
    <ProLayout
      title="Zalo Admin"
      logo={
        <div style={{
          width: 32, height: 32, borderRadius: 8,
          background: 'linear-gradient(135deg, #2563EB, #1D4ED8)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <SafetyOutlined style={{ color: '#fff', fontSize: 18 }} />
        </div>
      }
      menuDataRender={() => menuItems}
      location={{ pathname: location.pathname }}
      onMenuHeaderClick={() => navigate('/themes')}
      menuItemRender={(item, dom) => (
        <Link to={item.path || '/'} style={{ color: 'inherit' }}>{dom}</Link>
      )}
      layout="side"
      navTheme="realDark"
      colorPrimary="#2563EB"
      fixSiderbar
      fixedHeader
      siderWidth={220}
      headerContentRender={() => (
        <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 16, paddingRight: 16 }}>
          <Badge count={5} size="small">
            <Button
              shape="circle"
              icon={<BellOutlined />}
              style={{ border: '1px solid #E2E8F0' }}
            />
          </Badge>

          <Dropdown menu={{ items: userMenuItems }} trigger={['click']} placement="bottomRight">
            <Space style={{ cursor: 'pointer' }}>
              <Avatar src={getAvatarUrl(user?.avatar)} size={34} />
              <div style={{ lineHeight: 1.3 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#0F172A' }}>
                  {getFullName(user || {})}
                </div>
                <div style={{ fontSize: 11, color: '#64748B' }}>Quản trị viên</div>
              </div>
            </Space>
          </Dropdown>
        </div>
      )}
      token={{
        sider: {
          colorMenuBackground: '#0F172A',
          colorTextMenu: '#94A3B8',
          colorTextMenuSelected: '#ffffff',
          colorBgMenuItemSelected: '#2563EB',
          colorTextMenuTitle: '#ffffff',
          colorMenuItemDivider: '#1E293B',
        },
        header: {
          colorBgHeader: '#ffffff',
          colorTextMenu: '#0F172A',
          heightLayoutHeader: 60,
        },
        pageContainer: {
          colorBgPageContainer: '#F8FAFC',
        },
      }}
      style={{ minHeight: '100vh' }}
      contentStyle={{ padding: '24px' }}
    >
      <Outlet />
    </ProLayout>
  );
};

export default AdminLayout;
