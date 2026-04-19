import React, { useState } from 'react';
import { Form, Input, Button, Card, Typography, Alert, Space } from 'antd';
import { LockOutlined, UserOutlined, SafetyOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';

const { Title, Text } = Typography;

const LoginPage: React.FC = () => {
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const { login, isLoading } = useAuthStore();
  const navigate = useNavigate();

  const onFinish = async (values: { username: string; password: string }) => {
    setError('');
    setShake(false);
    try {
      await login(values.username, values.password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
      setShake(true);
      // Tự động tắt hiệu ứng rung sau 500ms
      setTimeout(() => setShake(false), 500);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0F172A 0%, #172554 50%, #1E40AF 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      position: 'relative',
      overflow: 'hidden'
    }}>
      {/* Thêm keyframes cho hiệu ứng rung */}
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-8px); }
          75% { transform: translateX(8px); }
        }
        .shake-animation {
          animation: shake 0.4s ease-in-out;
        }
      `}</style>

      {/* Background pattern */}
      <div style={{
        position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none',
      }}>
        {[...Array(6)].map((_, i) => (
          <div key={i} style={{
            position: 'absolute',
            borderRadius: '50%',
            background: 'rgba(37,99,235,0.08)',
            width: `${200 + i * 100}px`,
            height: `${200 + i * 100}px`,
            top: `${10 + i * 15}%`,
            left: `${-5 + i * 18}%`,
          }} />
        ))}
      </div>

      <Card
        className={shake ? 'shake-animation' : ''}
        style={{
          width: 420,
          borderRadius: 16,
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
          border: '1px solid rgba(255,255,255,0.1)',
          background: 'rgba(255,255,255,0.97)',
          backdropFilter: 'blur(20px)',
          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
        styles={{ body: { padding: '40px 36px' } }}
      >

        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 16,
            background: 'linear-gradient(135deg, #2563EB, #1E40AF)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: 16, boxShadow: '0 8px 16px rgba(37,99,235,0.3)',
          }}>
            <SafetyOutlined style={{ fontSize: 32, color: '#fff' }} />
          </div>
          <Title level={3} style={{ margin: 0, color: '#0F172A', fontWeight: 700 }}>
            Zalo Admin
          </Title>
          <Text style={{ color: '#64748B', fontSize: 14 }}>
            Hệ thống quản trị nội dung
          </Text>
        </div>

        {error && (
          <Alert
            type="error"
            message={error}
            showIcon
            style={{ marginBottom: 20, borderRadius: 8 }}
          />
        )}

        <Form layout="vertical" onFinish={onFinish} size="large">
          <Form.Item
            name="username"
            label={<span style={{ fontWeight: 500, color: '#374151' }}>Tài khoản</span>}
            rules={[{ required: true, message: 'Vui lòng nhập tài khoản' }]}
          >
            <Input
              prefix={<UserOutlined style={{ color: '#94A3B8' }} />}
              placeholder="Số điện thoại hoặc username"
              style={{ borderRadius: 8 }}
            />
          </Form.Item>

          <Form.Item
            name="password"
            label={<span style={{ fontWeight: 500, color: '#374151' }}>Mật khẩu</span>}
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#94A3B8' }} />}
              placeholder="Nhập mật khẩu"
              style={{ borderRadius: 8 }}
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0, marginTop: 8 }}>
            <Button
              type="primary"
              htmlType="submit"
              block
              loading={isLoading}
              style={{
                height: 46, borderRadius: 8, fontWeight: 600, fontSize: 15,
                background: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)',
                border: 'none', boxShadow: '0 4px 12px rgba(37,99,235,0.35)',
              }}
            >
              Đăng nhập
            </Button>
          </Form.Item>
        </Form>

        <div style={{ textAlign: 'center', marginTop: 20 }}>
          <Text style={{ color: '#94A3B8', fontSize: 12 }}>
            Chỉ dành cho Quản trị viên hệ thống
          </Text>
        </div>
      </Card>
    </div>
  );
};

export default LoginPage;
